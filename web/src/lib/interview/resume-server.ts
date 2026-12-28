import "server-only";
import { extractText, getDocumentProxy } from "unpdf";
import { createAdminClient } from "@/lib/supabase/admin";

const MIN_SELECTABLE_TEXT_CHARS = 60;
const MAX_RESUME_CHARS_FOR_AI = 6000;

export class ScannedPdfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScannedPdfError";
  }
}

/**
 * Strips emails, phone numbers (10+ digits), and street/postal addresses
 * from resume text BEFORE sending it to any AI model.
 */
export function redactResumePii(rawText: string): string {
  let text = rawText.replace(/\r\n/g, "\n");

  // 1. Email addresses
  text = text.replace(
    /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
    "[EMAIL REMOVED]",
  );

  // 2. Phone numbers (only strip candidates with >= 10 digits so years/GPAs stay intact)
  text = text.replace(
    /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?\d{3,5}[\s.-]?\d{3,5}|\b\d{10,12}\b)/g,
    (candidate) => {
      const digitCount = candidate.replace(/\D/g, "").length;
      return digitCount >= 10 ? "[PHONE REMOVED]" : candidate;
    },
  );

  // 3. Explicit address header lines
  text = text.replace(
    /^(?:address|residence|home\s+address|permanent\s+address|current\s+address|mailing\s+address)\s*[:\-].*$/gim,
    "[ADDRESS REMOVED]",
  );

  // 4. Street / locality lines
  text = text.replace(
    /\b\d{1,5}[A-Za-z]?(?:[-/]\d{1,4})?,?\s+[A-Za-z0-9\s.'-]{2,45}\b(?:Street|St|Avenue|Ave|Road|Rd|Lane|Ln|Drive|Dr|Boulevard|Blvd|Nagar|Colony|Vihar|Enclave|Sector|Phase|Block|Apartments?|Apt|Flat|Floor|Layout|Cross|Main)\b[^\n]*/gi,
    "[ADDRESS REMOVED]",
  );

  // 5. Postal / PIN / ZIP codes paired with label or city line
  text = text.replace(
    /\b(?:pin|pincode|postal\s*code|zip(?:\s*code)?)\s*[:#\-]?\s*\d{5,6}\b/gi,
    "[ADDRESS REMOVED]",
  );

  // Collapse excess whitespace cleanly
  text = text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();

  if (text.length > MAX_RESUME_CHARS_FOR_AI) {
    text = text.slice(0, MAX_RESUME_CHARS_FOR_AI);
  }

  return text;
}

export async function extractRedactedResumeTextFromBuffer(
  pdfBytes: ArrayBuffer | Uint8Array,
): Promise<{ redactedText: string; totalPages: number }> {
  const bytes =
    pdfBytes instanceof Uint8Array ? pdfBytes : new Uint8Array(pdfBytes);

  const pdf = await getDocumentProxy(bytes);
  const { text, totalPages } = await extractText(pdf, { mergePages: true });
  const raw = typeof text === "string" ? text : "";

  const meaningfulChars = raw.replace(/\s+/g, "").length;
  if (meaningfulChars < MIN_SELECTABLE_TEXT_CHARS) {
    throw new ScannedPdfError(
      "This PDF appears to be a scanned or image-only document with no readable text. Please export a selectable-text PDF from Word, Google Docs, or LaTeX so resume-based questions can read your projects and skills.",
    );
  }

  return {
    redactedText: redactResumePii(raw),
    totalPages,
  };
}

export async function loadRedactedResumeForUser(userId: string): Promise<{
  hasResume: boolean;
  redactedText: string | null;
  skills: string[];
  warning: string | null;
}> {
  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("resume_path, skills")
    .eq("id", userId)
    .maybeSingle();

  const skills = Array.isArray(profile?.skills)
    ? (profile.skills as string[])
    : [];

  if (!profile?.resume_path) {
    return {
      hasResume: false,
      redactedText: null,
      skills,
      warning: null,
    };
  }

  const { data: fileBlob, error: downloadErr } = await admin.storage
    .from("resumes")
    .download(profile.resume_path);

  if (downloadErr || !fileBlob) {
    return {
      hasResume: true,
      redactedText: null,
      skills,
      warning: "Could not download stored PDF resume right now.",
    };
  }

  try {
    const buffer = await fileBlob.arrayBuffer();
    const { redactedText } = await extractRedactedResumeTextFromBuffer(buffer);
    return {
      hasResume: true,
      redactedText,
      skills,
      warning: null,
    };
  } catch (err) {
    if (err instanceof ScannedPdfError) {
      return {
        hasResume: true,
        redactedText: null,
        skills,
        warning: err.message,
      };
    }
    return {
      hasResume: true,
      redactedText: null,
      skills,
      warning:
        "Could not extract selectable text from the uploaded resume PDF.",
    };
  }
}
