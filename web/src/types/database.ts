export const DOMAINS = ["DSA", "Web Development", "AI/ML", "HR"] as const;
export type Domain = (typeof DOMAINS)[number];

export const LEVELS = ["Easy", "Medium", "Hard"] as const;
export type Level = (typeof LEVELS)[number];

export const ROLES = ["P1", "P2"] as const;
export type SessionRole = (typeof ROLES)[number];

export const SESSION_MODES = ["peer", "ai"] as const;
export type SessionMode = (typeof SESSION_MODES)[number];

export const QUESTION_MARKS = ["correct", "partial", "wrong", "skipped"] as const;
export type QuestionMark = (typeof QUESTION_MARKS)[number];

export type DisputeStatus = "none" | "disputed" | "resolved";

export const CODE_LANGUAGES = [
  "javascript",
  "typescript",
  "python",
  "cpp",
  "java",
] as const;
export type CodeLanguage = (typeof CODE_LANGUAGES)[number];

export type QuestionType = "spoken" | "code";

export type SessionStatus =
  | "active"
  | "paused_disconnect"
  | "completed"
  | "abandoned";

export type ResultBand = "Needs work" | "Almost ready" | "Interview ready";

export const ACADEMIC_YEARS = [
  "1st Year",
  "2nd Year",
  "3rd Year",
  "4th Year",
  "Final Year (5th Year / Dual)",
  "Recent Graduate / Fresher",
] as const;

export interface CodeTestCase {
  id: string;
  label: string;
  stdin: string;
  expected_output: string;
}

export interface CodeTestCaseResult {
  id: string;
  label: string;
  stdin: string;
  expectedOutput: string;
  actualOutput: string;
  passed: boolean;
  statusDescription: string;
  timeSeconds: string | null;
  memoryKb: number | null;
  stderr: string | null;
  compileOutput: string | null;
}

export interface CodeRunSummary {
  language: CodeLanguage;
  passedCount: number;
  totalCount: number;
  statusLabel: string;
  stdout: string;
  stderr: string;
  compileOutput: string;
  timeSeconds: string | null;
  memoryKb: number | null;
  testResults: CodeTestCaseResult[];
  updatedAt: string;
}

export interface AiFeedback {
  mark: QuestionMark;
  covered_points: string[];
  missed_points: string[];
  tip: string;
  topic: string;
  checked_at: string;
  fallback_used?: boolean;
}

export interface SpeechMetrics {
  word_count: number;
  speaking_seconds: number;
  wpm: number | null;
  total_fillers: number;
  filler_breakdown: Record<string, number>;
  long_pause_count: number;
  long_pause_seconds: number;
  segments_count: number;
}

export interface ReportSpeakingFeedback {
  wpm: number | null;
  total_words: number;
  total_speaking_seconds: number;
  total_fillers: number;
  filler_breakdown: Record<string, number>;
  long_pause_count: number;
  long_pause_seconds: number;
}

export interface Profile {
  id: string;
  email: string | null;
  full_name: string;
  college: string;
  year: string;
  skills: string[];
  resume_path: string | null;
  resume_filename: string | null;
  resume_updated_at: string | null;
  is_adult_confirmed: boolean;
  hide_leaderboard_name?: boolean;
  is_admin?: boolean;
  is_suspended?: boolean;
  created_at: string;
  updated_at: string;
}

export interface SessionSetup {
  id: string;
  user_id: string;
  role: SessionRole;
  domain: Domain;
  level: Level;
  camera_checked: boolean;
  mic_checked: boolean;
  transcription_consent: boolean;
  consented_at: string | null;
  created_at: string;
}

export interface PublicQuestion {
  id: string;
  domain: Domain;
  level: Level;
  topic: string;
  type: QuestionType;
  prompt: string;
  starter_code?: Partial<Record<CodeLanguage, string>>;
  test_cases?: CodeTestCase[];
  created_at: string;
}

export interface P2BankQuestion extends PublicQuestion {
  model_answer: string;
  hints: string[];
}

export interface InterviewSessionSummary {
  id: string;
  sessionMode: SessionMode;
  domain: Domain;
  level: Level;
  status: SessionStatus;
  viewerRole: SessionRole;
  p1Name: string;
  p2Name: string;
  p1HasResume: boolean;
  p1TranscriptionConsent: boolean;
  isCodeEditorOpen: boolean;
  codeLanguage: CodeLanguage;
  disconnectedUserId: string | null;
  disconnectHoldUntil: string | null;
  interviewerComment?: string;
  startedAt: string;
  endedAt: string | null;
}

export interface ActiveP1QuestionView {
  id: string;
  question_order: number;
  domain: Domain;
  level: Level;
  topic: string;
  question_type: QuestionType;
  prompt: string;
  follow_up_prompt?: string;
  follow_up_asked_at?: string | null;
  p1_transcript?: string;
  follow_up_transcript?: string;
  starter_code_snapshot: Partial<Record<CodeLanguage, string>>;
  test_cases_snapshot: CodeTestCase[];
  p1_code?: string;
  code_language?: CodeLanguage;
  code_test_summary?: CodeRunSummary | null;
  asked_at: string;
}

export interface ActiveP2QuestionView extends ActiveP1QuestionView {
  source_question_id: string | null;
  model_answer_snapshot: string;
  hints_snapshot: string[];
  p1_transcript: string;
  follow_up_prompt: string;
  follow_up_transcript: string;
  p1_code: string;
  code_language: CodeLanguage;
  code_test_summary: CodeRunSummary | null;
  mark: QuestionMark | null;
  ai_mark: QuestionMark | null;
  ai_feedback: AiFeedback | null;
  speech_metrics: SpeechMetrics | null;
  points_earned: number;
  points_possible: number;
  private_note: string;
  dispute_status: DisputeStatus;
  dispute_reason: string;
  dispute_resolution: string;
  marked_at: string | null;
}

export interface InterviewReportSummary {
  id: string;
  session_id: string;
  session_mode: SessionMode;
  p1_id: string;
  p2_id: string | null;
  domain: Domain;
  level: Level;
  total_questions: number;
  skipped_count: number;
  points_earned: number;
  points_possible: number;
  readiness_score: number;
  result_band: ResultBand;
  meets_min_questions: boolean;
  strong_topics: string[];
  weak_topics: string[];
  study_plan: string;
  speaking_feedback: ReportSpeakingFeedback | null;
  interviewer_comment?: string;
  created_at: string;
}

export interface InterviewerRating {
  id: string;
  session_id: string;
  p1_id: string;
  p2_id: string;
  domain: Domain;
  stars: number;
  comment: string;
  created_at: string;
}

export interface MarkFlagRecord {
  id: string;
  session_id: string;
  p1_id: string;
  p2_id: string;
  domain: Domain;
  level: Level;
  total_questions: number;
  two_level_gap_count: number;
  differing_count: number;
  flag_reasons: string[];
  status: "open" | "reviewed" | "dismissed";
  admin_note: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface LeaderboardIntervieweeEntry {
  rank: number;
  userKey: string;
  displayName: string;
  college: string;
  isAnonymous: boolean;
  isSelf: boolean;
  weightedAverage: number;
  rawAverage: number;
  qualifyingCount: number;
  windowSessionsCount: number;
}

export interface LeaderboardInterviewerEntry {
  rank: number;
  userKey: string;
  displayName: string;
  college: string;
  isAnonymous: boolean;
  isSelf: boolean;
  compositeScore: number;
  avgRating: number;
  ratingPct: number;
  aiAgreementPct: number;
  sessionsPct: number;
  ratedSessionsCount: number;
  totalSessionsCount: number;
}

export interface ResumeGeneratedQuestion {
  prompt: string;
  topic: string;
  model_answer: string;
  hints: string[];
}
