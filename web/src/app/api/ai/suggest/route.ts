import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { evaluateInterviewAnswer } from "@/lib/ai/openai-server";
import {
  loadAuthorizedSession,
  type DbSessionQuestionRow,
} from "@/lib/interview/session-server";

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
    } | null;

    const sessionId = body?.sessionId?.trim();
    const sessionQuestionId = body?.sessionQuestionId?.trim();
    if (!sessionId || !sessionQuestionId) {
      return NextResponse.json(
        { error: "Missing sessionId or sessionQuestionId." },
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

    // Strictly P2-only: AI only suggests in human interviews, and P2 decides the mark.
    if (authSession.role !== "P2" || authSession.session.session_mode !== "peer") {
      return NextResponse.json(
        { error: "Only the human interviewer (P2) can request an AI mark suggestion." },
        { status: 403 },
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
        { error: "Question not found in session." },
        { status: 404 },
      );
    }

    const q = qData as DbSessionQuestionRow;

    const { feedback } = await evaluateInterviewAnswer(user.id, {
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

    // Save ONLY ai_mark & ai_feedback; leave P2's final `mark` untouched.
    const { error: updateErr } = await admin
      .from("session_questions")
      .update({
        ai_mark: feedback.mark,
        ai_feedback: feedback,
      })
      .eq("id", q.id);

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    return NextResponse.json({ aiFeedback: feedback });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate AI suggestion.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
