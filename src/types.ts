export type QuestionType = 'multiple_choice' | 'checkbox' | 'dropdown' | 'short_answer' | 'paragraph';

export interface Question {
  id: string;
  text: string;
  description?: string;
  type?: QuestionType;
  entryId?: string;
  required?: boolean;
  options: string[];
  submitOptions?: string[]; // exact raw option values required by Google Form /formResponse
  correctAnswer: number; // index 0-n, or -1 if ungraded / non-single-choice
  correctAnswers?: number[]; // indices for checkbox answer keys
  correctAnswerTexts?: string[]; // accepted answers for short_answer keys
  points: number;
  imageUrl?: string;
}

export interface AntiCheatSettings {
  fullscreen: boolean;
  blockRightClick: boolean;
  blockCopyPaste: boolean;
  detectTabSwitch: boolean;
  maxTabSwitches: number;
  requireTeacherApprovalOnLimit?: boolean;
  teacherUnlockCode?: string;
  keepAwake: boolean;
  shuffleQuestions: boolean;
  oneQuestionPerPage: boolean;
}

export type ViolationApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface ViolationApprovalRequest {
  id: string;
  examId: string;
  examTitle: string;
  studentName: string;
  studentId: string;
  studentClass: string;
  violations: number;
  maxViolations: number;
  answeredCount: number;
  totalQuestions: number;
  status: ViolationApprovalStatus;
  createdAt: string;
  decidedAt?: string;
  teacherNote?: string;
}

export interface GoogleFormIdentityFields {
  nameEntryId?: string;
  nisEntryId?: string;
  classEntryId?: string;
  classOptions?: string[];
  tokenEntryId?: string;
}

export interface Exam {
  id: string;
  title: string;
  subject: string;
  className: string;
  durationMinutes: number;
  token: string;
  googleFormUrl: string;
  googleFormEditUrl?: string;
  googleSheetUrl: string;
  googleSheetWebhookUrl?: string;
  formActionUrl?: string;
  formFbzx?: string;
  collectsEmail?: boolean;
  sectionCount?: number;
  identityFields?: GoogleFormIdentityFields;
  syncedFormUrl?: string;
  lastSyncedAt?: string;
  passingScore: number;
  antiCheat: AntiCheatSettings;
  questions: Question[];
  createdAt: string;
}

export type AnswerValue = number | string | number[];

export interface StudentSubmission {
  id: string;
  examId: string;
  studentName: string;
  studentId: string;
  studentClass: string;
  score: number;
  maxScore: number;
  percentage: number;
  hasAnswerKeys: boolean;
  correctCount: number;
  gradedCount: number;
  answeredCount: number;
  totalQuestions: number;
  timeSpentSeconds: number;
  tabSwitches: number;
  submittedAt: string;
  answers: Record<string, AnswerValue>;
  googleFormSubmitted?: boolean;
  googleFormSubmitMessage?: string;
  googleSheetSubmitted?: boolean;
  googleSheetSubmitMessage?: string;
}
