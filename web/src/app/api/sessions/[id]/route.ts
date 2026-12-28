import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  finalizeSession,
  loadAuthorizedSession,
  type DbSessionQuestionRow,
} from "@/lib/interview/session-server";
import type {
  ActiveP1QuestionView,
  ActiveP2QuestionView,
  InterviewSessionSummary,
} from "@/types/database";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const authSession = await loadAuthorizedSession(id, user.id);
    if (!authSession) {
      return NextResponse.json(
        { error: "Interview session not found." },
        { status: 404 },
      );
    }

    const { session, role } = authSession;
    const admin = createAdminClient();

    const profileIds = session.p2_id
      ? [session.p1_id, session.p2_id]
      : [session.p1_id];

    const [{ data: profilesData }, { data: questionsData }, { data: reportData }] =
      await Promise.all([
        admin
          .from("profiles")
          .select("id, full_name, resume_path")
          .in("id", profileIds),
        admin
          .from("session_questions")
          .select("*")
          .eq("session_id", session.id)
          .order("question_order", { ascending: true }),
        session.status === "completed"
          ? admin
              .from("interview_reports")
              .select("*")
              .eq("session_id", session.id)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

    const p1Profile = (profilesData ?? []).find((p) => p.id === session.p1_id);
    const p2Profile = session.p2_id
      ? (profilesData ?? []).find((p) => p.id === session.p2_id)
      : undefined;

    const summary: InterviewSessionSummary = {
      id: session.id,
      sessionMode: session.session_mode === "ai" ? "ai" : "peer",
      domain: session.domain,
      level: session.level,
      status: session.status,
      viewerRole: role,
      p1Name: p1Profile?.full_name?.trim() || "Interviewee (P1)",
      p2Name:
        session.session_mode === "ai"
          ? "MockDuo AI"
          : p2Profile?.full_name?.trim() || "Interviewer (P2)",
      p1HasResume: Boolean(p1Profile?.resume_path),
      p1TranscriptionConsent: session.p1_transcription_consent,
      isCodeEditorOpen: Boolean(session.is_code_editor_open),
      codeLanguage: session.code_language || "javascript",
      disconnectedUserId: session.disconnected_user_id,
      disconnectHoldUntil: session.disconnect_hold_until,
      interviewerComment: session.interviewer_comment ?? "",
      startedAt: session.started_at,
      endedAt: session.ended_at,
    };

    const allQuestions = (questionsData ?? []) as DbSessionQuestionRow[];

    if (role === "P1") {
      // NEVER send model answers, hints, marks, or private notes to P1 during an interview.
      const latest = allQuestions[allQuestions.length - 1];
      const currentQuestion: ActiveP1QuestionView | null = latest
        ? {
            id: latest.id,
            question_order: latest.question_order,
            domain: latest.domain,
            level: latest.level,
            topic: latest.topic,
            question_type: latest.question_type || "spoken",
            prompt: latest.prompt,
            starter_code_snapshot: latest.starter_code_snapshot ?? {},
            test_cases_snapshot: latest.test_cases_snapshot ?? [],
            p1_code: latest.p1_code ?? "",
            code_language: latest.code_language || "javascript",
            code_test_summary: latest.code_test_summary ?? null,
            asked_at: latest.asked_at,
            ...(session.session_mode === "ai"
              ? {
                  follow_up_prompt: latest.follow_up_prompt || "",
                  follow_up_asked_at: latest.follow_up_asked_at ?? null,
                  p1_transcript: latest.p1_transcript || "",
                  follow_up_transcript: latest.follow_up_transcript || "",
                }
              : {}),
          }
        : null;

      return NextResponse.json({
        session: summary,
        currentQuestion,
        questions: null,
        report: session.status === "completed" ? reportData : null,
      });
    }

    const p2Questions: ActiveP2QuestionView[] = allQuestions.map((q) => ({
      id: q.id,
      question_order: q.question_order,
      domain: q.domain,
      level: q.level,
      topic: q.topic,
      question_type: q.question_type || "spoken",
      prompt: q.prompt,
      starter_code_snapshot: q.starter_code_snapshot ?? {},
      test_cases_snapshot: q.test_cases_snapshot ?? [],
      asked_at: q.asked_at,
      source_question_id: q.source_question_id,
      model_answer_snapshot: q.model_answer_snapshot,
      hints_snapshot: q.hints_snapshot ?? [],
      p1_transcript: q.p1_transcript,
      follow_up_prompt: q.follow_up_prompt ?? "",
      follow_up_transcript: q.follow_up_transcript ?? "",
      p1_code: q.p1_code ?? "",
      code_language: q.code_language || "javascript",
      code_test_summary: q.code_test_summary ?? null,
      mark: q.mark,
      ai_mark: q.ai_mark ?? null,
      ai_feedback: q.ai_feedback ?? null,
      speech_metrics: q.speech_metrics ?? null,
      points_earned: q.points_earned,
      points_possible: q.points_possible,
      private_note: q.private_note,
      dispute_status: q.dispute_status ?? "none",
      dispute_reason: q.dispute_reason ?? "",
      dispute_resolution: q.dispute_resolution ?? "",
      marked_at: q.marked_at,
    }));

    return NextResponse.json({
      session: summary,
      currentQuestion: null,
      questions: p2Questions,
      report: session.status === "completed" ? reportData : null,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load interview session.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const authSession = await loadAuthorizedSession(id, user.id);
    if (!authSession) {
      return NextResponse.json(
        { error: "Interview session not found." },
        { status: 404 },
      );
    }

    const body = (await request.json().catch(() => null)) as {
      action?: "consent" | "revoke_consent" | "leave" | "end" | "save_comment";
      interviewerComment?: string;
    } | null;

    const action = body?.action;
    const { session, role } = authSession;
    const admin = createAdminClient();

    if (action === "consent" || action === "revoke_consent") {
      if (role !== "P1") {
        return NextResponse.json(
          { error: "Only the interviewee grants speech transcription consent." },
          { status: 403 },
        );
      }

      const { error } = await admin
        .from("interview_sessions")
        .update({ p1_transcription_consent: action === "consent" })
        .eq("id", session.id);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({
        ok: true,
        p1TranscriptionConsent: action === "consent",
      });
    }

    if (action === "leave") {
      if (session.status === "completed" || session.status === "abandoned") {
        return NextResponse.json({ ok: true, status: session.status });
      }

      // Hold the room for 2 minutes so the participant can rejoin if accidental/disconnect.
      const holdUntil = new Date(Date.now() + 2 * 60 * 1000).toISOString();
      const { error } = await admin
        .from("interview_sessions")
        .update({
          status: "paused_disconnect",
          disconnected_user_id: user.id,
          disconnect_hold_until: holdUntil,
        })
        .eq("id", session.id);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({
        ok: true,
        status: "paused_disconnect",
        disconnectHoldUntil: holdUntil,
      });
    }

    if (action === "save_comment") {
      if (role !== "P2" || session.session_mode !== "peer") {
        return NextResponse.json(
          { error: "Only the human interviewer (P2) can add a comment." },
          { status: 403 },
        );
      }

      const comment = (body?.interviewerComment ?? "").trim().slice(0, 1200);
      const { error } = await admin
        .from("interview_sessions")
        .update({ interviewer_comment: comment })
        .eq("id", session.id);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true, interviewerComment: comment });
    }

    if (action === "end") {
      const canEndAi = role === "P1" && session.session_mode === "ai";
      if (role !== "P2" && !canEndAi) {
        return NextResponse.json(
          { error: "Only the interviewer (P2) can end the meeting." },
          { status: 403 },
        );
      }

      if (role === "P2" && typeof body?.interviewerComment === "string") {
        await admin
          .from("interview_sessions")
          .update({
            interviewer_comment: body.interviewerComment.trim().slice(0, 1200),
          })
          .eq("id", session.id);
      }

      const report = await finalizeSession(session.id);
      return NextResponse.json({
        ok: true,
        status: "completed",
        report,
      });
    }

    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update session.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
