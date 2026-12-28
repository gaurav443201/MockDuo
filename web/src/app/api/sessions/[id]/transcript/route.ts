import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadAuthorizedSession } from "@/lib/interview/session-server";
import { computeSpeechMetrics } from "@/lib/interview/speech-metrics";
import type { SpeechMetrics } from "@/types/database";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, { params }: RouteParams) {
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
        { error: "Session not found." },
        { status: 404 },
      );
    }

    const { session, role } = authSession;
    if (role !== "P1") {
      return NextResponse.json(
        { error: "Only the interviewee submits speech transcript." },
        { status: 403 },
      );
    }

    if (!session.p1_transcription_consent) {
      return NextResponse.json(
        { error: "Transcription consent is required before saving transcripts." },
        { status: 403 },
      );
    }

    if (session.status !== "active") {
      return NextResponse.json(
        { error: "Session is not active." },
        { status: 409 },
      );
    }

    const body = (await request.json().catch(() => null)) as {
      sessionQuestionId?: string;
      text?: string;
      field?: "main" | "followup";
      speakingSeconds?: number;
      longPauseCount?: number;
      longPauseSeconds?: number;
    } | null;

    const text = body?.text?.trim() ?? "";
    const speakingSeconds = Number(body?.speakingSeconds ?? 0) || 0;
    const longPauseCount = Number(body?.longPauseCount ?? 0) || 0;
    const longPauseSeconds = Number(body?.longPauseSeconds ?? 0) || 0;

    if (!text && speakingSeconds <= 0 && longPauseCount <= 0) {
      return NextResponse.json({ ok: true });
    }

    const admin = createAdminClient();
    let targetQuestionId = body?.sessionQuestionId?.trim();

    if (!targetQuestionId) {
      const { data: latest } = await admin
        .from("session_questions")
        .select("id")
        .eq("session_id", session.id)
        .order("question_order", { ascending: false })
        .limit(1)
        .maybeSingle();

      targetQuestionId = latest?.id;
    }

    if (!targetQuestionId) {
      return NextResponse.json({ ok: true });
    }

    const { data: existing } = await admin
      .from("session_questions")
      .select("id, p1_transcript, follow_up_transcript, speech_metrics")
      .eq("id", targetQuestionId)
      .eq("session_id", session.id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json(
        { error: "Active question not found." },
        { status: 404 },
      );
    }

    const targetField = body?.field === "followup" ? "followup" : "main";
    let nextMain = existing.p1_transcript || "";
    let nextFollowUp = existing.follow_up_transcript || "";

    if (text) {
      if (targetField === "followup") {
        nextFollowUp = nextFollowUp ? `${nextFollowUp} ${text}`.trim() : text;
      } else {
        nextMain = nextMain ? `${nextMain} ${text}`.trim() : text;
      }
    }

    const combinedText = `${nextMain} ${nextFollowUp}`.trim();
    const updatedMetrics = computeSpeechMetrics(
      combinedText,
      (existing.speech_metrics as SpeechMetrics | null) ?? null,
      {
        speakingSeconds,
        longPauseCount,
        longPauseSeconds,
        segmentsCount: text ? 1 : 0,
      },
    );

    const { error: updateErr } = await admin
      .from("session_questions")
      .update({
        p1_transcript: nextMain,
        follow_up_transcript: nextFollowUp,
        speech_metrics: updatedMetrics,
      })
      .eq("id", existing.id);

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save transcript.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
