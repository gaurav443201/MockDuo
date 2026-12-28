import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  evaluateInterviewAnswer,
  generateResumeQuestions,
  generateStudyPlan,
} from "@/lib/ai/openai-server";
import { loadRedactedResumeForUser } from "@/lib/interview/resume-server";
import { aggregateReportSpeakingFeedback } from "@/lib/interview/speech-metrics";
import type {
  AiFeedback,
  CodeLanguage,
  CodeRunSummary,
  CodeTestCase,
  DisputeStatus,
  Domain,
  InterviewReportSummary,
  Level,
  QuestionMark,
  QuestionType,
  ReportSpeakingFeedback,
  ResultBand,
  SessionMode,
  SessionRole,
  SessionStatus,
  SpeechMetrics,
} from "@/types/database";

export const LEVEL_POINTS: Record<Level, number> = {
  Easy: 10,
  Medium: 20,
  Hard: 30,
};

export interface DbSessionRow {
  id: string;
  session_mode: SessionMode;
  p1_id: string;
  p2_id: string | null;
  domain: Domain;
  level: Level;
  livekit_room_name: string;
  status: SessionStatus;
  p1_transcription_consent: boolean;
  is_code_editor_open: boolean;
  code_language: CodeLanguage;
  p1_last_seen_at: string;
  p2_last_seen_at: string;
  disconnected_user_id: string | null;
  disconnect_hold_until: string | null;
  interviewer_comment?: string;
  started_at: string;
  ended_at: string | null;
}

export interface DbSessionQuestionRow {
  id: string;
  session_id: string;
  question_order: number;
  source_question_id: string | null;
  domain: Domain;
  level: Level;
  topic: string;
  question_type: QuestionType;
  prompt: string;
  follow_up_prompt: string;
  follow_up_transcript: string;
  follow_up_asked_at: string | null;
  starter_code_snapshot: Partial<Record<CodeLanguage, string>>;
  test_cases_snapshot: CodeTestCase[];
  model_answer_snapshot: string;
  hints_snapshot: string[];
  p1_transcript: string;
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
  disputed_at: string | null;
  asked_at: string;
  marked_at: string | null;
}

export function computePointsEarned(level: Level, mark: QuestionMark): number {
  const maxPoints = LEVEL_POINTS[level];
  if (mark === "correct") return maxPoints;
  if (mark === "partial") return Math.floor(maxPoints / 2);
  return 0;
}

export function computeResultBand(score: number): ResultBand {
  if (score < 50) return "Needs work";
  if (score < 75) return "Almost ready";
  return "Interview ready";
}

export function getViewerRole(
  session: DbSessionRow,
  userId: string,
): SessionRole | null {
  if (session.p1_id === userId) return "P1";
  if (session.p2_id && session.p2_id === userId) return "P2";
  return null;
}

export function computeStrongAndWeakTopics(
  questions: DbSessionQuestionRow[],
): { strongTopics: string[]; weakTopics: string[] } {
  const bucket = new Map<string, { earned: number; possible: number }>();

  for (const q of questions) {
    const topicLabel = (q.ai_feedback?.topic || q.topic || "General").trim();
    const possible = q.points_possible || LEVEL_POINTS[q.level];
    const finalMark: QuestionMark = q.mark ?? "skipped";
    const earned =
      q.mark === null ? 0 : computePointsEarned(q.level, finalMark);

    const prev = bucket.get(topicLabel) ?? { earned: 0, possible: 0 };
    prev.earned += earned;
    prev.possible += possible;
    bucket.set(topicLabel, prev);
  }

  const strong: Array<{ topic: string; ratio: number }> = [];
  const weak: Array<{ topic: string; ratio: number }> = [];

  for (const [topic, stats] of bucket.entries()) {
    const ratio = stats.possible > 0 ? stats.earned / stats.possible : 0;
    if (ratio >= 0.7) {
      strong.push({ topic, ratio });
    } else {
      weak.push({ topic, ratio });
    }
  }

  strong.sort((a, b) => b.ratio - a.ratio);
  weak.sort((a, b) => a.ratio - b.ratio);

  return {
    strongTopics: strong.map((item) => item.topic),
    weakTopics: weak.map((item) => item.topic),
  };
}

export async function drawNextQuestionForSession(params: {
  sessionId: string;
  domain: Domain;
  level: Level;
  defaultLanguage: CodeLanguage;
  includeResumeCheckForUserId?: string;
}): Promise<{
  question: DbSessionQuestionRow | null;
  resumeWarning: string | null;
}> {
  const admin = createAdminClient();
  let resumeWarning: string | null = null;

  const { data: askedRows } = await admin
    .from("session_questions")
    .select("source_question_id, question_order, question_type")
    .eq("session_id", params.sessionId)
    .order("question_order", { ascending: true });

  const askedIds = new Set(
    (askedRows ?? [])
      .map((r) => r.source_question_id)
      .filter((id): id is string => Boolean(id)),
  );
  const nextOrder =
    askedRows && askedRows.length > 0
      ? Math.max(...askedRows.map((r) => r.question_order)) + 1
      : 1;
  const alreadyHasCode = (askedRows ?? []).some(
    (r) => r.question_type === "code",
  );

  // On Question 2 of an AI interview, try drawing a question tailored from P1's redacted PDF resume.
  if (params.includeResumeCheckForUserId && nextOrder === 2) {
    const resume = await loadRedactedResumeForUser(
      params.includeResumeCheckForUserId,
    );
    if (resume.warning) {
      resumeWarning = resume.warning;
    }

    const contextText =
      resume.redactedText ||
      (resume.skills.length > 0
        ? `Candidate listed skills: ${resume.skills.join(", ")}`
        : null);

    if (contextText) {
      const generated = await generateResumeQuestions({
        userId: params.includeResumeCheckForUserId,
        domain: params.domain,
        level: params.level,
        redactedResumeText: contextText,
        skills: resume.skills,
        count: 1,
      });

      const first = generated[0];
      if (first) {
        const { data: insertedResumeQ, error: insertResumeErr } = await admin
          .from("session_questions")
          .insert({
            session_id: params.sessionId,
            question_order: nextOrder,
            source_question_id: null,
            domain: params.domain,
            level: params.level,
            topic: `Resume · ${first.topic || "Projects & Skills"}`,
            question_type: "spoken",
            prompt: first.prompt,
            starter_code_snapshot: {},
            test_cases_snapshot: [],
            model_answer_snapshot: first.model_answer,
            hints_snapshot: first.hints ?? [],
            code_language: params.defaultLanguage || "javascript",
            points_possible: LEVEL_POINTS[params.level],
          })
          .select("*")
          .single();

        if (!insertResumeErr && insertedResumeQ) {
          return {
            question: insertedResumeQ as DbSessionQuestionRow,
            resumeWarning,
          };
        }
      }
    }
  }

  const { data: allDomainQuestions } = await admin
    .from("questions")
    .select("id, domain, level, topic, type, prompt, starter_code, test_cases")
    .eq("domain", params.domain);

  const unused = (allDomainQuestions ?? []).filter((q) => !askedIds.has(q.id));
  if (unused.length === 0) {
    return { question: null, resumeWarning };
  }

  // For DSA AI interviews, include a coding question around question 3+ if none asked yet.
  const wantCodeNow =
    params.domain === "DSA" && !alreadyHasCode && nextOrder >= 3;

  const exactLevelMatches = unused.filter((q) => q.level === params.level);
  const codeExact = exactLevelMatches.filter((q) => q.type === "code");
  const codeAny = unused.filter((q) => q.type === "code");

  let pool = exactLevelMatches.length > 0 ? exactLevelMatches : unused;
  if (wantCodeNow) {
    if (codeExact.length > 0) {
      pool = codeExact;
    } else if (codeAny.length > 0) {
      pool = codeAny;
    }
  } else if (params.domain === "DSA" && nextOrder === 1) {
    const spokenFirst = pool.filter((q) => q.type !== "code");
    if (spokenFirst.length > 0) {
      pool = spokenFirst;
    }
  }

  const chosen = pool[Math.floor(Math.random() * pool.length)];

  const { data: secretQ } = await admin
    .from("question_secrets")
    .select("model_answer, hints")
    .eq("question_id", chosen.id)
    .maybeSingle();

  const questionLevel = (chosen.level as Level) || params.level;
  const questionType = ((chosen.type as QuestionType) || "spoken") as QuestionType;

  const { data: inserted, error: insertErr } = await admin
    .from("session_questions")
    .insert({
      session_id: params.sessionId,
      question_order: nextOrder,
      source_question_id: chosen.id,
      domain: params.domain,
      level: questionLevel,
      topic: chosen.topic || "General",
      question_type: questionType,
      prompt: chosen.prompt,
      starter_code_snapshot:
        (chosen.starter_code as Partial<Record<CodeLanguage, string>>) ?? {},
      test_cases_snapshot: (chosen.test_cases as CodeTestCase[]) ?? [],
      model_answer_snapshot: secretQ?.model_answer ?? "",
      hints_snapshot: (secretQ?.hints as string[]) ?? [],
      code_language: params.defaultLanguage || "javascript",
      points_possible: LEVEL_POINTS[questionLevel],
    })
    .select("*")
    .single();

  if (insertErr || !inserted) {
    throw new Error(insertErr?.message || "Could not draw next question.");
  }

  // Open Monaco code editor automatically when drawing a coding question.
  if (questionType === "code") {
    await admin
      .from("interview_sessions")
      .update({ is_code_editor_open: true })
      .eq("id", params.sessionId);
  }

  return { question: inserted as DbSessionQuestionRow, resumeWarning };
}

function isTwoLevelMarkGap(p2Mark: QuestionMark, aiMark: QuestionMark): boolean {
  const isZeroSide = (m: QuestionMark) => m === "wrong" || m === "skipped";
  return (
    (p2Mark === "correct" && isZeroSide(aiMark)) ||
    (isZeroSide(p2Mark) && aiMark === "correct")
  );
}

/**
 * Flags a completed peer session for admin review if:
 * 1) 2 or more answers have a 2-level gap (correct vs wrong/skipped), OR
 * 2) More than half of compared marks differ from the AI mark.
 * Strictly informational for admin review — never applies an automatic penalty.
 */
export async function detectAndRecordMarkFlags(
  session: DbSessionRow,
  questions: DbSessionQuestionRow[],
): Promise<void> {
  if (session.session_mode !== "peer" || !session.p2_id) {
    return;
  }

  const comparable = questions.filter((q) => q.ai_mark !== null);
  if (comparable.length === 0) {
    return;
  }

  let twoLevelGapCount = 0;
  let differingCount = 0;

  for (const q of comparable) {
    const p2Mark: QuestionMark = q.mark ?? "skipped";
    const aiMark: QuestionMark = q.ai_mark as QuestionMark;
    if (p2Mark !== aiMark) {
      differingCount += 1;
    }
    if (isTwoLevelMarkGap(p2Mark, aiMark)) {
      twoLevelGapCount += 1;
    }
  }

  const reasons: string[] = [];
  if (twoLevelGapCount >= 2) {
    reasons.push(
      `${twoLevelGapCount} answers have a 2-level gap between P2 mark and AI mark`,
    );
  }
  if (differingCount * 2 > comparable.length) {
    reasons.push(
      `More than half of marks differ from AI (${differingCount}/${comparable.length})`,
    );
  }

  if (reasons.length === 0) {
    return;
  }

  const admin = createAdminClient();
  await admin.from("mark_flags").upsert(
    {
      session_id: session.id,
      p1_id: session.p1_id,
      p2_id: session.p2_id,
      domain: session.domain,
      level: session.level,
      total_questions: comparable.length,
      two_level_gap_count: twoLevelGapCount,
      differing_count: differingCount,
      flag_reasons: reasons,
    },
    { onConflict: "session_id" },
  );
}

export async function finalizeSession(
  sessionId: string,
): Promise<InterviewReportSummary> {
  const admin = createAdminClient();

  const { data: sessionData, error: sessionErr } = await admin
    .from("interview_sessions")
    .select("*")
    .eq("id", sessionId)
    .single();

  if (sessionErr || !sessionData) {
    throw new Error("Interview session not found.");
  }

  const session = sessionData as DbSessionRow;
  const sessionMode: SessionMode =
    session.session_mode === "ai" ? "ai" : "peer";

  const { data: existingReport } = await admin
    .from("interview_reports")
    .select("*")
    .eq("session_id", sessionId)
    .maybeSingle();

  if (existingReport) {
    if (session.status !== "completed") {
      await admin
        .from("interview_sessions")
        .update({
          status: "completed",
          ended_at: session.ended_at ?? new Date().toISOString(),
          disconnected_user_id: null,
          disconnect_hold_until: null,
        })
        .eq("id", sessionId);
    }
    return existingReport as InterviewReportSummary;
  }

  const { data: rawQuestions } = await admin
    .from("session_questions")
    .select("*")
    .eq("session_id", sessionId)
    .order("question_order", { ascending: true });

  let questions = (rawQuestions ?? []) as DbSessionQuestionRow[];
  const nowIso = new Date().toISOString();

  // Grade any unanswered/unmarked asked questions appropriately by mode.
  for (const q of questions) {
    const hasAttempt =
      Boolean(q.p1_transcript?.trim()) ||
      Boolean(q.follow_up_transcript?.trim()) ||
      Boolean(q.p1_code?.trim());

    if (sessionMode === "ai" && q.mark === null) {
      if (hasAttempt) {
        const { feedback } = await evaluateInterviewAnswer(session.p1_id, {
          domain: q.domain,
          level: q.level,
          topic: q.topic,
          questionType: q.question_type || "spoken",
          questionPrompt: q.prompt,
          modelAnswer: q.model_answer_snapshot,
          hints: q.hints_snapshot ?? [],
          candidateTranscript: q.p1_transcript ?? "",
          followUpPrompt: q.follow_up_prompt ?? "",
          followUpTranscript: q.follow_up_transcript ?? "",
          candidateCode: q.p1_code ?? "",
          codeLanguage: q.code_language,
          codeTestSummary: q.code_test_summary,
        });
        await admin
          .from("session_questions")
          .update({
            mark: feedback.mark,
            ai_mark: feedback.mark,
            ai_feedback: feedback,
            points_earned: computePointsEarned(q.level, feedback.mark),
            marked_at: nowIso,
          })
          .eq("id", q.id);
      } else {
        await admin
          .from("session_questions")
          .update({
            mark: "skipped",
            ai_mark: "skipped",
            points_earned: 0,
            marked_at: nowIso,
          })
          .eq("id", q.id);
      }
      continue;
    }

    if (sessionMode === "peer") {
      // In human interviews, P2's mark is final; unmarked asked questions default to skipped.
      const patch: Record<string, unknown> = {};
      if (q.mark === null) {
        patch.mark = "skipped";
        patch.points_earned = 0;
        patch.marked_at = nowIso;
      }

      // Generate AI suggestion/insights for report if not yet evaluated and P1 answered.
      if (!q.ai_feedback && hasAttempt) {
        const { feedback } = await evaluateInterviewAnswer(session.p1_id, {
          domain: q.domain,
          level: q.level,
          topic: q.topic,
          questionType: q.question_type || "spoken",
          questionPrompt: q.prompt,
          modelAnswer: q.model_answer_snapshot,
          hints: q.hints_snapshot ?? [],
          candidateTranscript: q.p1_transcript ?? "",
          followUpPrompt: q.follow_up_prompt ?? "",
          followUpTranscript: q.follow_up_transcript ?? "",
          candidateCode: q.p1_code ?? "",
          codeLanguage: q.code_language,
          codeTestSummary: q.code_test_summary,
        });
        patch.ai_mark = feedback.mark;
        patch.ai_feedback = feedback;
      }

      if (Object.keys(patch).length > 0) {
        await admin.from("session_questions").update(patch).eq("id", q.id);
      }
    }
  }

  const { data: refreshedQuestions } = await admin
    .from("session_questions")
    .select("*")
    .eq("session_id", sessionId)
    .order("question_order", { ascending: true });

  questions = (refreshedQuestions ?? []) as DbSessionQuestionRow[];

  let totalEarned = 0;
  let totalPossible = 0;
  let skippedCount = 0;

  for (const q of questions) {
    const finalMark: QuestionMark = q.mark ?? "skipped";
    const possible = q.points_possible || LEVEL_POINTS[q.level];
    const earned =
      q.mark === null ? 0 : computePointsEarned(q.level, finalMark);

    totalPossible += possible;
    totalEarned += earned;
    if (finalMark === "skipped") {
      skippedCount += 1;
    }
  }

  const readinessScore =
    totalPossible > 0 ? Math.round((totalEarned / totalPossible) * 100) : 0;
  const resultBand = computeResultBand(readinessScore);
  const meetsMinQuestions = questions.length >= 5;
  const { strongTopics, weakTopics } = computeStrongAndWeakTopics(questions);
  const speakingFeedback: ReportSpeakingFeedback =
    aggregateReportSpeakingFeedback(questions);

  const studyPlan = await generateStudyPlan({
    userId: session.p1_id,
    domain: session.domain,
    level: session.level,
    readinessScore,
    weakTopics,
    strongTopics,
    questionItems: questions.map((q) => ({
      topic: q.ai_feedback?.topic || q.topic,
      level: q.level,
      mark: q.mark ?? "skipped",
      missedPoints: q.ai_feedback?.missed_points ?? [],
      tip: q.ai_feedback?.tip ?? "",
    })),
  });

  await admin
    .from("interview_sessions")
    .update({
      status: "completed",
      ended_at: session.ended_at ?? nowIso,
      disconnected_user_id: null,
      disconnect_hold_until: null,
    })
    .eq("id", sessionId);

  // Flag large P2 vs AI discrepancies for admin review (no auto-penalty).
  await detectAndRecordMarkFlags(session, questions);

  const { data: insertedReport, error: reportErr } = await admin
    .from("interview_reports")
    .upsert(
      {
        session_id: session.id,
        session_mode: sessionMode,
        p1_id: session.p1_id,
        p2_id: sessionMode === "ai" ? null : session.p2_id,
        domain: session.domain,
        level: session.level,
        total_questions: questions.length,
        skipped_count: skippedCount,
        points_earned: totalEarned,
        points_possible: totalPossible,
        readiness_score: readinessScore,
        result_band: resultBand,
        meets_min_questions: meetsMinQuestions,
        strong_topics: strongTopics,
        weak_topics: weakTopics,
        study_plan: studyPlan,
        speaking_feedback: speakingFeedback,
        interviewer_comment: session.interviewer_comment ?? "",
      },
      { onConflict: "session_id" },
    )
    .select("*")
    .single();

  if (reportErr || !insertedReport) {
    throw new Error(reportErr?.message || "Could not create report.");
  }

  return insertedReport as InterviewReportSummary;
}

export async function recomputeReportAfterDispute(
  sessionId: string,
): Promise<InterviewReportSummary> {
  const admin = createAdminClient();
  const { data: questionsData } = await admin
    .from("session_questions")
    .select("*")
    .eq("session_id", sessionId)
    .order("question_order", { ascending: true });

  const questions = (questionsData ?? []) as DbSessionQuestionRow[];

  let totalEarned = 0;
  let totalPossible = 0;
  let skippedCount = 0;

  for (const q of questions) {
    const finalMark: QuestionMark = q.mark ?? "skipped";
    const possible = q.points_possible || LEVEL_POINTS[q.level];
    const earned =
      q.mark === null ? 0 : computePointsEarned(q.level, finalMark);

    totalPossible += possible;
    totalEarned += earned;
    if (finalMark === "skipped") {
      skippedCount += 1;
    }
  }

  const readinessScore =
    totalPossible > 0 ? Math.round((totalEarned / totalPossible) * 100) : 0;
  const resultBand = computeResultBand(readinessScore);
  const { strongTopics, weakTopics } = computeStrongAndWeakTopics(questions);
  const speakingFeedback = aggregateReportSpeakingFeedback(questions);

  const { data: updated, error } = await admin
    .from("interview_reports")
    .update({
      total_questions: questions.length,
      skipped_count: skippedCount,
      points_earned: totalEarned,
      points_possible: totalPossible,
      readiness_score: readinessScore,
      result_band: resultBand,
      meets_min_questions: questions.length >= 5,
      strong_topics: strongTopics,
      weak_topics: weakTopics,
      speaking_feedback: speakingFeedback,
    })
    .eq("session_id", sessionId)
    .select("*")
    .single();

  if (error || !updated) {
    throw new Error(error?.message || "Failed to update report scores.");
  }

  return updated as InterviewReportSummary;
}

export async function loadAuthorizedSession(
  sessionId: string,
  userId: string,
): Promise<{ session: DbSessionRow; role: SessionRole } | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("interview_sessions")
    .select("*")
    .eq("id", sessionId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  let session = data as DbSessionRow;
  const role = getViewerRole(session, userId);
  if (!role) {
    return null;
  }

  // Finalize automatically once the 2-minute disconnect hold expires.
  if (
    session.status === "paused_disconnect" &&
    session.disconnect_hold_until &&
    new Date(session.disconnect_hold_until).getTime() <= Date.now()
  ) {
    await finalizeSession(session.id);
    const { data: refreshed } = await admin
      .from("interview_sessions")
      .select("*")
      .eq("id", session.id)
      .single();
    if (refreshed) {
      session = refreshed as DbSessionRow;
    }
  }

  return { session, role };
}
