import type { ClassLevel, EducationBoard, EvaluatedQuestion } from '../../src/shared/types.ts';
import type { UploadedDoc } from '../services/documentValidator.ts';

export interface SubjectiveEvaluationInput {
  examName: string;
  board: EducationBoard;
  className: ClassLevel;
  subject: string;
  maxMarks: number;
  durationMinutes?: number;
  questionPapers: UploadedDoc[];
  answerSheets: UploadedDoc[];
  markingSchemes?: UploadedDoc[];
  referenceMaterials?: UploadedDoc[];
  referenceNotes?: string;
}

export interface SubjectiveEvaluationOutput {
  questions: EvaluatedQuestion[];
  sourcesUsed: string[];
  summaryFeedback: string;
  areasForImprovement: string[];
}

export interface IAIEvaluatorProvider {
  readonly providerName: string;
  evaluateSubjectivePaper(
    input: SubjectiveEvaluationInput,
    onProgress?: (stage: 'reading' | 'identifying' | 'matching' | 'grading' | 'preparing', message: string) => void
  ): Promise<SubjectiveEvaluationOutput>;
}
