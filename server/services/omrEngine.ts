import type { EvaluatedQuestion, QuestionStatus } from '../../src/shared/types.ts';

export interface OmrBubbleDetectionInput {
  questionNumber: number;
  selectedOption: string; // 'A'|'B'|'C'|'D'|'E'|'NONE'|'AMBIGUOUS'|'MULTIPLE'
  status: 'marked' | 'unmarked' | 'ambiguous';
  confidence: number;
  reason?: string;
  bubbleScores?: Record<string, number>;
}

export interface OmrScoringConfig {
  answerKey: string[];
  marksPerCorrect: number;
  negativeMarking: number;
}

export function scoreOmrDeterministically(
  detections: OmrBubbleDetectionInput[],
  config: OmrScoringConfig
) {
  const detectionMap = new Map<number, OmrBubbleDetectionInput>();
  for (const d of detections) {
    detectionMap.set(d.questionNumber, d);
  }

  const questions: EvaluatedQuestion[] = [];
  let correctCount = 0;
  let incorrectCount = 0;
  let skippedCount = 0;
  let flaggedCount = 0;
  let rawScore = 0;

  for (let i = 0; i < config.answerKey.length; i++) {
    const qNum = i + 1;
    const correctOpt = String(config.answerKey[i] ?? 'A').toUpperCase();
    const det = detectionMap.get(qNum);

    const selectedOpt = det ? String(det.selectedOption || 'NONE').toUpperCase() : 'NONE';
    const detStatus = det?.status ?? 'unmarked';

    let status: QuestionStatus = 'skipped';
    let marksAwarded = 0;
    let needsReview = false;
    let reviewReason: string | undefined;
    let explanation = '';

    if (detStatus === 'ambiguous' || selectedOpt === 'AMBIGUOUS' || selectedOpt === 'MULTIPLE') {
      status = 'ambiguous';
      marksAwarded = 0;
      needsReview = true;
      flaggedCount += 1;
      reviewReason = det?.reason || (selectedOpt === 'MULTIPLE'
        ? 'Multiple bubbles detected for this question. Requires manual verification.'
        : 'Faint or smudged bubble mark detected. Not guessed automatically.');
      explanation = `${reviewReason} Expected answer key: Option ${correctOpt}.`;
    } else if (detStatus === 'unmarked' || selectedOpt === 'NONE' || selectedOpt === '') {
      status = 'skipped';
      marksAwarded = 0;
      skippedCount += 1;
      explanation = `No bubble marked. Expected answer key: Option ${correctOpt}.`;
    } else if (selectedOpt === correctOpt) {
      status = 'correct';
      marksAwarded = config.marksPerCorrect;
      rawScore += config.marksPerCorrect;
      correctCount += 1;
      explanation = `Marked Option ${selectedOpt} matches the answer key (+${config.marksPerCorrect} marks).`;
    } else {
      status = 'incorrect';
      marksAwarded = 0;
      rawScore -= config.negativeMarking;
      incorrectCount += 1;
      explanation = config.negativeMarking > 0
        ? `Marked Option ${selectedOpt}, expected Option ${correctOpt} (-${config.negativeMarking} negative marking applied to total).`
        : `Marked Option ${selectedOpt}, expected Option ${correctOpt} (0 marks).`;
    }

    questions.push({
      questionNumber: `Q${qNum}`,
      questionText: `OMR Item ${qNum}`,
      studentAnswer: selectedOpt === 'NONE' ? 'Unmarked' : selectedOpt,
      expectedAnswer: `Option ${correctOpt}`,
      maxMarks: config.marksPerCorrect,
      marksAwarded,
      status,
      explanation,
      needsReview,
      reviewReason,
      confidenceScore: det?.confidence ?? 0.9,
      selectedOption: selectedOpt,
      correctOption: correctOpt,
      bubbleScores: det?.bubbleScores,
      manualOverride: false,
    });
  }

  const maxMarks = Math.round(config.answerKey.length * config.marksPerCorrect * 100) / 100;
  const obtainedMarks = Math.max(0, Math.min(maxMarks, Math.round(rawScore * 100) / 100));
  const percentage = maxMarks > 0 ? Math.round((obtainedMarks / maxMarks) * 1000) / 10 : 0;

  return {
    questions,
    maxMarks,
    obtainedMarks,
    percentage,
    correctCount,
    partialCount: 0,
    incorrectCount,
    skippedCount,
    flaggedCount,
    status: flaggedCount > 0 ? ('needs_review' as const) : ('completed' as const),
  };
}
