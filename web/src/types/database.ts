export const DOMAINS = ["DSA", "Web Development", "AI/ML", "HR"] as const;
export type Domain = (typeof DOMAINS)[number];

export const LEVELS = ["Easy", "Medium", "Hard"] as const;
export type Level = (typeof LEVELS)[number];

export const ROLES = ["P1", "P2"] as const;
export type SessionRole = (typeof ROLES)[number];

export const ACADEMIC_YEARS = [
  "1st Year",
  "2nd Year",
  "3rd Year",
  "4th Year",
  "Final Year (5th Year / Dual)",
  "Recent Graduate / Fresher",
] as const;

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
  prompt: string;
  created_at: string;
}
