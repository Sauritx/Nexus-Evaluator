import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import type { IAIEvaluatorProvider, SubjectiveEvaluationInput, SubjectiveEvaluationOutput } from './provider.ts';
import type { EvaluatedQuestion, QuestionStatus } from '../../src/shared/types.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  const baseUrl = process.env.GOOGLE_GEMINI_BASE_URL?.replace(/\/$/, '');
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      ...(baseUrl ? { baseUrl } : {}),
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function toInlinePart(doc: { buffer: Buffer; mimeType: string }) {
  const normalizedMime = doc.mimeType === 'image/jpg' ? 'image/jpeg' : doc.mimeType;
  return {
    inlineData: {
      mimeType: normalizedMime,
      data: doc.buffer.toString('base64'),
    },
  };
}

function normalizeQuestionResult(raw: any): EvaluatedQuestion {
  const maxMarks = Math.max(0.5, Number(raw.maxMarks) || 1);
  let marksAwarded = Number(raw.marksAwarded);
  if (!Number.isFinite(marksAwarded) || marksAwarded < 0) marksAwarded = 0;
  if (marksAwarded > maxMarks) marksAwarded = maxMarks;
  marksAwarded = Math.round(marksAwarded * 4) / 4; // Quarter-mark precision

  const allowedStatuses: QuestionStatus[] = ['correct', 'partial', 'incorrect', 'skipped'];
  let status: QuestionStatus = allowedStatuses.includes(raw.status) ? raw.status : 'partial';

  if (status === 'skipped') {
    marksAwarded = 0;
  } else if (marksAwarded >= maxMarks) {
    status = 'correct';
  } else if (marksAwarded === 0) {
    status = 'incorrect';
  } else {
    status = 'partial';
  }

  const confidenceScore = Math.min(1, Math.max(0, Number(raw.confidenceScore) || 0.85));
  const needsReview = Boolean(raw.needsReview) || confidenceScore < 0.65;

  return {
    questionNumber: String(raw.questionNumber ?? 'Q').slice(0, 32),
    questionText: String(raw.questionText ?? 'Extracted Question').slice(0, 2000),
    studentAnswer: String(raw.studentAnswer ?? (status === 'skipped' ? 'Not attempted' : '')).slice(0, 4000),
    expectedAnswer: String(raw.expectedAnswer ?? '').slice(0, 3000),
    maxMarks,
    marksAwarded,
    status,
    explanation: String(raw.explanation ?? '').slice(0, 2000),
    needsReview,
    reviewReason: needsReview ? String(raw.reviewReason || 'Uncertain handwriting or ambiguous response requires teacher verification.').slice(0, 400) : undefined,
    confidenceScore,
    manualOverride: false,
  };
}

export class GeminiEvaluatorProvider implements IAIEvaluatorProvider {
  readonly providerName = 'gemini-4-hydrogen';

  async evaluateSubjectivePaper(
    input: SubjectiveEvaluationInput,
    onProgress?: (stage: 'reading' | 'identifying' | 'matching' | 'grading' | 'preparing', message: string) => void
  ): Promise<SubjectiveEvaluationOutput> {
    const ai = getGeminiClient();

    onProgress?.('reading', 'Reading question paper pages, answer sheets, and attached references');

    const hasOfficialScheme = Boolean(input.markingSchemes && input.markingSchemes.length > 0);
    const hasReferenceDoc = Boolean(input.referenceMaterials && input.referenceMaterials.length > 0);
    const hasReferenceNotes = Boolean(input.referenceNotes?.trim());

    const declaredSources: string[] = [];
    if (hasOfficialScheme) declaredSources.push('Uploaded Official Marking Scheme');
    if (hasReferenceDoc || hasReferenceNotes) declaredSources.push('Uploaded Teacher Reference Material');
    declaredSources.push(`${input.board} ${input.className} ${input.subject} Curriculum Standards`);
    declaredSources.push('AI Subject Knowledge');

    const allDocs = [
      ...input.questionPapers,
      ...input.answerSheets,
      ...(input.markingSchemes ?? []),
      ...(input.referenceMaterials ?? []),
    ];
    const totalRawBytes = allDocs.reduce((sum, d) => sum + d.buffer.length, 0);
    const useGeminiFilesApi = totalRawBytes > 12 * 1024 * 1024;
    const uploadedGeminiFileNames: string[] = [];

    const toDocPart = async (doc: { buffer: Buffer; mimeType: string }) => {
      if (!useGeminiFilesApi) {
        return toInlinePart(doc);
      }
      const normalizedMime = doc.mimeType === 'image/jpg' ? 'image/jpeg' : doc.mimeType;
      const blob = new Blob([new Uint8Array(doc.buffer)], { type: normalizedMime });
      const uploaded = await ai.files.upload({
        file: blob,
        config: { mimeType: normalizedMime },
      });
      if (uploaded.name) {
        uploadedGeminiFileNames.push(uploaded.name);
      }
      if (!uploaded.uri) {
        return toInlinePart(doc);
      }
      return {
        fileData: {
          fileUri: uploaded.uri,
          mimeType: uploaded.mimeType || normalizedMime,
        },
      };
    };

    const parts: any[] = [
      {
        text: `You are Nexus Evaluator, a rigorous, fair, and transparent academic examiner specializing in ${input.board} (${input.className}) ${input.subject}.
Examination Name: ${input.examName}
Declared Maximum Marks: ${input.maxMarks}

Attached Documents:
1. Question Paper (${input.questionPapers.length} file(s): ${input.questionPapers.map((d) => d.originalName).join(', ')})
2. Student Answer Sheet (${input.answerSheets.length} file(s): ${input.answerSheets.map((d) => d.originalName).join(', ')})
${hasOfficialScheme ? `3. Official Marking Scheme (${input.markingSchemes!.length} file(s))` : ''}
${hasReferenceDoc ? `4. Reference Material (${input.referenceMaterials!.length} file(s))` : ''}
${hasReferenceNotes ? `\nAdditional Reference Notes from Educator:\n${input.referenceNotes!.trim()}` : ''}

STRICT EVALUATION RULES:
1. Extract every individual question and sub-question across ALL pages of the Question Paper (e.g., "1", "2(a)", "2(b)").
2. Read the student's handwritten or typed answers across ALL pages of the Answer Sheet carefully and match each answer to its corresponding question—even if answered out of sequence or split across pages.
3. Grade strictly against the Official Marking Scheme if attached; otherwise use Uploaded Reference Material and ${input.board} ${input.className} subject rubric.
4. NEVER award full marks solely because keywords appear; verify conceptual accuracy, logical steps, units, diagrams/formulas referenced, and completeness.
5. Accept scientifically and academically equivalent answers and valid alternative wording.
6. NEVER invent facts or pretend an answer was verified against an official marking scheme when none was provided.
7. Clearly distinguish between "skipped" (question not attempted at all) and "incorrect" (attempted by student, earns 0 marks).
8. NEVER award more than a question's maxMarks or less than 0.
9. Set needsReview = true and explain why in reviewReason whenever handwriting is illegible, cut off, ambiguous, or confidenceScore < 0.70.
10. Provide a clear, constructive explanation for the marks awarded or deducted on every question.`,
      },
    ];

    try {
      parts.push({ text: `--- QUESTION PAPER (${input.questionPapers.length} FILE(S)) ---` });
      for (let i = 0; i < input.questionPapers.length; i++) {
        parts.push({ text: `[Question Paper File ${i + 1}: ${input.questionPapers[i].originalName}]` });
        parts.push(await toDocPart(input.questionPapers[i]));
      }

      parts.push({ text: `--- STUDENT ANSWER SHEET (${input.answerSheets.length} FILE(S)) ---` });
      for (let i = 0; i < input.answerSheets.length; i++) {
        parts.push({ text: `[Answer Sheet File ${i + 1}: ${input.answerSheets[i].originalName}]` });
        parts.push(await toDocPart(input.answerSheets[i]));
      }

      if (input.markingSchemes && input.markingSchemes.length > 0) {
        parts.push({ text: `--- OFFICIAL MARKING SCHEME (${input.markingSchemes.length} FILE(S)) ---` });
        for (let i = 0; i < input.markingSchemes.length; i++) {
          parts.push({ text: `[Marking Scheme File ${i + 1}: ${input.markingSchemes[i].originalName}]` });
          parts.push(await toDocPart(input.markingSchemes[i]));
        }
      }

      if (input.referenceMaterials && input.referenceMaterials.length > 0) {
        parts.push({ text: `--- REFERENCE MATERIAL (${input.referenceMaterials.length} FILE(S)) ---` });
        for (let i = 0; i < input.referenceMaterials.length; i++) {
          parts.push({ text: `[Reference File ${i + 1}: ${input.referenceMaterials[i].originalName}]` });
          parts.push(await toDocPart(input.referenceMaterials[i]));
        }
      }

      onProgress?.('identifying', 'Identifying questions, sub-questions, and marking rubric weights');

      const totalDocCount = allDocs.length;
      const isNetlifyServerless = Boolean(process.env.NETLIFY || process.env.NETLIFY_BLOBS_CONTEXT);
      const selectedThinkingLevel =
        totalDocCount > 10 || (isNetlifyServerless && totalDocCount > 4)
          ? ThinkingLevel.LOW
          : ThinkingLevel.MEDIUM;

      let response;
      try {
        response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts },
          config: {
            thinkingConfig: {
              thinkingLevel: selectedThinkingLevel,
            },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      questionNumber: { type: Type.STRING, description: 'Question or sub-question label, e.g., Q1, Q2(a)' },
                      questionText: { type: Type.STRING, description: 'Extracted question prompt from the question paper' },
                      studentAnswer: { type: Type.STRING, description: 'Transcribed student answer or "Not attempted"' },
                      expectedAnswer: { type: Type.STRING, description: 'Key expected points or model answer' },
                      maxMarks: { type: Type.NUMBER, description: 'Maximum marks assigned to this question' },
                      marksAwarded: { type: Type.NUMBER, description: 'Marks awarded between 0 and maxMarks' },
                      status: { type: Type.STRING, description: 'One of: correct, partial, incorrect, skipped' },
                      explanation: { type: Type.STRING, description: 'Transparent justification for awarded/deducted marks' },
                      needsReview: { type: Type.BOOLEAN, description: 'True if handwriting is unclear or grading uncertain' },
                      reviewReason: { type: Type.STRING, description: 'Reason why manual review is recommended' },
                      confidenceScore: { type: Type.NUMBER, description: 'Confidence between 0 and 1' },
                    },
                    required: [
                      'questionNumber',
                      'questionText',
                      'studentAnswer',
                      'expectedAnswer',
                      'maxMarks',
                      'marksAwarded',
                      'status',
                      'explanation',
                      'needsReview',
                      'confidenceScore',
                    ],
                  },
                },
                summaryFeedback: { type: Type.STRING, description: 'Overall performance summary and diagnostic notes' },
                areasForImprovement: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: '3 to 6 specific conceptual or presentation areas to improve',
                },
              },
              required: ['questions', 'summaryFeedback', 'areasForImprovement'],
            },
          },
        });
      } catch (apiErr: any) {
        const rawMsg = apiErr instanceof Error ? apiErr.message : String(apiErr);
        if (rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('429')) {
          throw new Error('AI evaluation service is temporarily busy (rate limit). Please wait a moment and retry.');
        }
        if (rawMsg.includes('too large') || rawMsg.includes('exceeds') || rawMsg.includes('413')) {
          throw new Error('Combined document payload exceeds the AI engine limit. Please upload fewer or lower-resolution pages.');
        }
        throw new Error(`AI evaluation error: ${rawMsg}`);
      }

      onProgress?.('grading', 'Validating awarded marks and rubric constraints');

      const rawText = response.text?.trim();
      if (!rawText) {
        throw new Error('Evaluation model returned an empty response. Please verify the uploaded files are legible.');
      }

      let parsed: any;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        throw new Error('Failed to parse structured evaluation output from AI engine.');
      }

      const rawQuestions: any[] = Array.isArray(parsed.questions) ? parsed.questions : [];
      if (rawQuestions.length === 0) {
        throw new Error('No questions could be extracted from the uploaded question paper. Please check file clarity.');
      }

      onProgress?.('preparing', 'Compiling question-wise report and improvement insights');

      const normalizedQuestions = rawQuestions.slice(0, 150).map(normalizeQuestionResult);

      return {
        questions: normalizedQuestions,
        sourcesUsed: declaredSources,
        summaryFeedback: String(parsed.summaryFeedback || 'Evaluation completed successfully.').slice(0, 4000),
        areasForImprovement: Array.isArray(parsed.areasForImprovement)
          ? parsed.areasForImprovement.slice(0, 15).map((s: any) => String(s).slice(0, 300))
          : [],
      };
    } finally {
      if (uploadedGeminiFileNames.length > 0) {
        await Promise.allSettled(
          uploadedGeminiFileNames.map((name) => ai.files.delete({ name }))
        );
      }
    }
  }
}

export async function detectExistingOmrWithVision(
  file: { buffer: Buffer; mimeType: string },
  questionCount: number,
  optionsPerQuestion: number
): Promise<Array<{ questionNumber: number; selectedOption: string; status: 'marked' | 'unmarked' | 'ambiguous'; confidence: number; reason?: string }>> {
  const ai = getGeminiClient();
  const optionLabels = optionsPerQuestion === 5 ? 'A, B, C, D, E' : 'A, B, C, D';

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          text: `Inspect this scanned OMR answer sheet carefully for Questions 1 to ${questionCount} (options: ${optionLabels}).
CRITICAL RULES:
- For each question, identify which bubble(s) are filled.
- NEVER silently guess an ambiguous, faint, half-erased, or double-marked bubble!
- If two or more bubbles are marked, set status = "ambiguous" and selectedOption = "MULTIPLE", with reason explaining which options are marked.
- If a mark is faint, smudge, or unclear, set status = "ambiguous" and selectedOption = "AMBIGUOUS".
- If no bubble is marked, set status = "unmarked" and selectedOption = "NONE".
- Otherwise set status = "marked" and selectedOption to the single letter (${optionLabels}).`,
        },
        toInlinePart(file),
      ],
    },
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            questionNumber: { type: Type.INTEGER },
            selectedOption: { type: Type.STRING },
            status: { type: Type.STRING },
            confidence: { type: Type.NUMBER },
            reason: { type: Type.STRING },
          },
          required: ['questionNumber', 'selectedOption', 'status', 'confidence'],
        },
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '[]').trim());
  return Array.isArray(parsed) ? parsed : [];
}
