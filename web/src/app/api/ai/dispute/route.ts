import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  OpenAiConfigError,
  recheckDisputedAnswer,
} from "@/lib/ai/openai-server";
import {
  computePointsEarned,
  loadAuthorizedSession,
  recomputeReportAfterDispute,
  type DbSessionQuestionRow,
} from "@/lib/interview/session-server";
import type { QuestionMark } from "@/types/database";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json().catch(() => null)) as {
      sessionId?: string;
      sessionQuestionId?: string;
      reason?: string;
    } | null;

    const sessionId = body?.sessionId?.trim();
    const sessionQuestionId = body?.sessionQuestionId?.trim();
    const reason = body?.reason?.trim() ?? "";

    if (!sessionId || !sessionQuestionId) {
      return NextResponse.json(
        { error: "Missing sessionId or sessionQuestionId." },
        { status: 400 },
      );
    }

    if (reason.length < 8) {
      return NextResponse.json(
        { error: "Please write at least 8 characters explaining why you dispute this mark." },
        { status: 400 },
      );
    }

    if (reason.length > 600) {
      return NextResponse.json(
        { error: "Dispute reason must be under 600 characters." },
        { status: 400 },
      );
    }

    const authSession = await loadAuthorizedSession(sessionId, user.id);
    if (!authSession) {
      return NextResponse.json(
        { error: "Interview session not found." },
        { status: 404 },
      );
    }

    const { session, role } = authSession;
    if (session.session_mode !== "ai" || role !== "P1") {
      return NextResponse.json(
        { error: "Only P1 in an AI interview can dispute an AI mark." },
        { status: 403 },
      );
    }

    if (session.status !== "completed") {
      return NextResponse.json(
        { error: "Marks can only be disputed on a completed report." },
        { status: 409 },
      );
    }

    const admin = createAdminClient();
    const { data: qData } = await admin
      .from("session_questions")
      .select("*")
      .eq("id", sessionQuestionId)
      .eq("session_id", sessionId)
      .maybeSingle();

    if (!qData) {
      return NextResponse.json(
        { error: "Question not found in this report." },
        { status: 404 },
      );
    }

    const q = qData as DbSessionQuestionRow;
    if (q.dispute_status !== "none") {
      return NextResponse.json(
        { error: "This question has already been disputed and reviewed." },
        { status: 409 },
      );
    }

    const previousMark: QuestionMark = q.mark ?? "skipped";
    const { feedback, resolutionNote } = await recheckDisputedAnswer({
      userId: user.id,
      previousMark,
      disputeReason: reason,
      input: {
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
      },
    });

    const newPoints = computePointsEarned(q.level, feedback.mark);
    const nowIso = new Date().toISOString();

    const { error: updateErr } = await admin
      .from("session_questions")
      .update({
        mark: feedback.mark,
        ai_mark: feedback.mark,
        ai_feedback: feedback,
        points_earned: newPoints,
        dispute_status: "resolved",
        dispute_reason: reason,
        dispute_resolution: resolutionNote,
        disputed_at: nowIso,
        marked_at: nowIso,
      })
      .eq("id", q.id);

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    const updatedReport = await recomputeReportAfterDispute(session.id);

    return NextResponse.json({
      ok: true,
      mark: feedback.mark,
      pointsEarned: newPoints,
      resolutionNote,
      report: updatedReport,
    });
  } catch (err) {
    if (err instanceof OpenAiConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    const message =
      err instanceof Error ? err.message : "Failed to submit dispute.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
