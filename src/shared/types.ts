export type UserRole = 'student' | 'teacher' | 'institution';
export type EducationBoard = 'CBSE' | 'BSEB' | 'ICSE' | 'State Board' | 'Other';
export type ClassLevel = 'Class 9' | 'Class 10' | 'Class 11' | 'Class 12' | 'College';
export type ThemePreference = 'light' | 'dark' | 'system';

export type EvaluationType = 'subjective' | 'omr';
export type EvaluationStatus = 'completed' | 'needs_review' | 'failed';
export type QuestionStatus = 'correct' | 'partial' | 'incorrect' | 'skipped' | 'ambiguous';

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  defaultBoard: EducationBoard;
  defaultClass: ClassLevel;
  themePreference: ThemePreference;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FileMeta {
  name: string;
  type: string;
  size: number;
  pageCount: number;
}

export interface EvaluatedQuestion {
  questionNumber: string;
  questionText: string;
  studentAnswer: string;
  expectedAnswer: string;
  maxMarks: number;
  marksAwarded: number;
  status: QuestionStatus;
  explanation: string;
  needsReview: boolean;
  reviewReason?: string;
  confidenceScore?: number;
  manualOverride?: boolean;
  // OMR specific metadata
  selectedOption?: string;
  correctOption?: string;
  bubbleScores?: Record<string, number>;
}

export interface EvaluationRecord {
  id: string;
  userId: string;
  type: EvaluationType;
  examName: string;
  board: EducationBoard;
  className: ClassLevel;
  subject: string;
  durationMinutes?: number;
  maxMarks: number;
  obtainedMarks: number;
  percentage: number;
  status: EvaluationStatus;
  sourcesUsed: string[];
  summaryFeedback: string;
  areasForImprovement: string[];
  questionPaperMeta?: FileMeta;
  answerSheetMeta?: FileMeta;
  markingSchemeMeta?: FileMeta;
  questions: EvaluatedQuestion[];
  omrTemplateId?: string;
  flaggedCount: number;
  correctCount: number;
  partialCount: number;
  incorrectCount: number;
  skippedCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLogEntry {
  id?: string;
  userId: string;
  evaluationId: string;
  questionNumber: string;
  previousMarks: number;
  newMarks: number;
  reason: string;
  createdAt?: unknown;
}

export interface OmrTemplate {
  id: string;
  userId: string;
  sheetCode: string;
  title: string;
  board: EducationBoard;
  className: ClassLevel;
  subject: string;
  questionCount: number;
  optionsPerQuestion: 4 | 5;
  marksPerCorrect: number;
  negativeMarking: number;
  answerKey: string[];
  createdAt?: unknown;
}

export interface UsageLimitsConfig {
  subjectiveMonthlyLimit: number | null;
  omrMonthlyLimit: number | null;
  unlimited?: boolean;
  maxSubjectivePages: number;
  maxOmrPages: number;
  maxFileSizeBytes: number;
}

export interface UsageSummary {
  monthKey: string;
  subjectiveUsed: number;
  omrUsed: number;
  limits: UsageLimitsConfig;
}

export interface EvaluationProgressEvent {
  stage: 'validating' | 'reading' | 'identifying' | 'matching' | 'grading' | 'preparing' | 'complete' | 'error';
  message: string;
  detail?: string;
}
