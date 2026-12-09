import { USAGE_LIMITS } from '../config.ts';
import { incrementUserUsage } from '../usageStore.ts';
import {
  validateUploadedDocument,
  validateUploadedDocumentGroup,
  type UploadedDoc,
} from './documentValidator.ts';
import { GeminiEvaluatorProvider, detectExistingOmrWithVision } from '../ai/geminiEvaluator.ts';
import { scoreOmrDeterministically, type OmrBubbleDetectionInput } from './omrEngine.ts';
import type { ClassLevel, EducationBoard } from '../../src/shared/types.ts';

const evaluatorProvider = new GeminiEvaluatorProvider();

export interface SubjectiveEvaluationRequest {
  uid: string;
  examName: string;
  board: EducationBoard;
  className: ClassLevel;
  subject: string;
  maxMarks: number;
  durationMinutes?: number;
  referenceNotes?: string;
  qpFiles: UploadedDoc[];
  asFiles: UploadedDoc[];
  msFiles: UploadedDoc[];
  refFiles: UploadedDoc[];
}

export async function runSubjectiveEvaluationCore(
  params: SubjectiveEvaluationRequest,
  emit: (payload: Record<string, unknown>) => void
): Promise<void> {
  const {
    uid,
    examName,
    board,
    className,
    subject,
    maxMarks,
    durationMinutes,
    referenceNotes,
    qpFiles,
    asFiles,
    msFiles,
    refFiles,
  } = params;

  emit({ stage: 'validating', message: 'Validating document formats, file sizes, and page counts' });

  const questionPaperMeta = await validateUploadedDocumentGroup(
    qpFiles,
    USAGE_LIMITS.maxSubjectivePages,
    'Question Paper'
  );

  const answerSheetMeta = await validateUploadedDocumentGroup(
    asFiles,
    USAGE_LIMITS.maxSubjectivePages,
    'Answer Sheet'
  );

  let markingSchemeMeta;
  if (msFiles.length > 0) {
    markingSchemeMeta = await validateUploadedDocumentGroup(
      msFiles,
      USAGE_LIMITS.maxSubjectivePages,
      'Marking Scheme'
    );
  }

  if (refFiles.length > 0) {
    await validateUploadedDocumentGroup(
      refFiles,
      USAGE_LIMITS.maxSubjectivePages,
      'Reference Material'
    );
  }

  const aiResult = await evaluatorProvider.evaluateSubjectivePaper(
    {
      examName,
      board,
      className,
      subject,
      maxMarks,
      durationMinutes,
      questionPapers: qpFiles,
      answerSheets: asFiles,
      markingSchemes: msFiles.length > 0 ? msFiles : undefined,
      referenceMaterials: refFiles.length > 0 ? refFiles : undefined,
      referenceNotes,
    },
    (stage, message) => emit({ stage, message })
  );

  const sumExtractedMax = aiResult.questions.reduce((acc, q) => acc + q.maxMarks, 0);
  const effectiveMax = sumExtractedMax > 0 ? Math.round(sumExtractedMax * 100) / 100 : maxMarks;
  const rawObtained = aiResult.questions.reduce((acc, q) => acc + q.marksAwarded, 0);
  const obtainedMarks = Math.min(effectiveMax, Math.round(rawObtained * 100) / 100);
  const percentage = effectiveMax > 0 ? Math.round((obtainedMarks / effectiveMax) * 1000) / 10 : 0;

  const correctCount = aiResult.questions.filter((q) => q.status === 'correct').length;
  const partialCount = aiResult.questions.filter((q) => q.status === 'partial').length;
  const incorrectCount = aiResult.questions.filter((q) => q.status === 'incorrect').length;
  const skippedCount = aiResult.questions.filter((q) => q.status === 'skipped').length;
  const flaggedCount = aiResult.questions.filter((q) => q.needsReview).length;

  const updatedUsage = incrementUserUsage(uid, 'subjective');

  const evaluationPayload = {
    type: 'subjective' as const,
    examName: examName.slice(0, 160),
    board,
    className,
    subject: subject.slice(0, 80),
    ...(durationMinutes && Number.isFinite(durationMinutes)
      ? { durationMinutes: Math.round(durationMinutes) }
      : {}),
    maxMarks: effectiveMax,
    obtainedMarks,
    percentage,
    status: flaggedCount > 0 ? ('needs_review' as const) : ('completed' as const),
    sourcesUsed: aiResult.sourcesUsed,
    summaryFeedback: aiResult.summaryFeedback,
    areasForImprovement: aiResult.areasForImprovement,
    questionPaperMeta,
    answerSheetMeta,
    ...(markingSchemeMeta ? { markingSchemeMeta } : {}),
    questions: aiResult.questions,
    flaggedCount,
    correctCount,
    partialCount,
    incorrectCount,
    skippedCount,
  };

  emit({
    stage: 'complete',
    message: 'Evaluation report ready',
    evaluation: evaluationPayload,
    usage: updatedUsage,
  });
}

export async function runOmrEvaluationCore(params: {
  uid: string;
  file: UploadedDoc;
  examName: string;
  board: EducationBoard;
  className: ClassLevel;
  subject: string;
  mode: string;
  omrTemplateId?: string;
  marksPerCorrect: number;
  negativeMarking: number;
  optionsPerQuestion: 4 | 5;
  answerKey: string[];
  rawDetectionsJson?: string;
}) {
  const {
    uid,
    file,
    examName,
    board,
    className,
    subject,
    mode,
    omrTemplateId,
    marksPerCorrect,
    negativeMarking,
    optionsPerQuestion,
    answerKey,
    rawDetectionsJson,
  } = params;

  const sheetMeta = await validateUploadedDocument(
    file,
    USAGE_LIMITS.maxOmrPages,
    'OMR Sheet'
  );

  let detections: OmrBubbleDetectionInput[] = [];
  let sourcesUsed: string[] = [];

  if (mode === 'custom' && rawDetectionsJson) {
    try {
      detections = JSON.parse(rawDetectionsJson);
      sourcesUsed = ['Nexus OMR Fiducial Bubble Detection (Computer Vision)', 'Template Answer Key'];
    } catch {
      detections = [];
    }
  }

  if (detections.length === 0) {
    detections = await detectExistingOmrWithVision(
      { buffer: file.buffer, mimeType: file.mimeType },
      answerKey.length,
      optionsPerQuestion
    );
    sourcesUsed = ['OMR Optical Bubble Vision Inspection', 'Configured Answer Key'];
  }

  const scored = scoreOmrDeterministically(detections, {
    answerKey,
    marksPerCorrect,
    negativeMarking,
  });

  const areasForImprovement: string[] = [];
  if (scored.flaggedCount > 0) {
    areasForImprovement.push(
      `${scored.flaggedCount} response(s) flagged as ambiguous or multi-marked—review scanned preview manually.`
    );
  }
  if (scored.incorrectCount > 0) {
    areasForImprovement.push(
      `${scored.incorrectCount} incorrect response(s) detected against the answer key.`
    );
  }
  if (scored.skippedCount > 0) {
    areasForImprovement.push(`${scored.skippedCount} question(s) left unmarked.`);
  }

  const updatedUsage = incrementUserUsage(uid, 'omr');

  const evaluationPayload = {
    type: 'omr' as const,
    examName,
    board,
    className,
    subject,
    maxMarks: scored.maxMarks,
    obtainedMarks: scored.obtainedMarks,
    percentage: scored.percentage,
    status: scored.status,
    sourcesUsed,
    summaryFeedback: `OMR scan evaluated ${answerKey.length} items: ${scored.correctCount} correct, ${scored.incorrectCount} incorrect, ${scored.skippedCount} unmarked, and ${scored.flaggedCount} flagged for manual review.`,
    areasForImprovement,
    answerSheetMeta: sheetMeta,
    ...(omrTemplateId ? { omrTemplateId } : {}),
    questions: scored.questions,
    flaggedCount: scored.flaggedCount,
    correctCount: scored.correctCount,
    partialCount: 0,
    incorrectCount: scored.incorrectCount,
    skippedCount: scored.skippedCount,
  };

  return { evaluation: evaluationPayload, usage: updatedUsage };
}
