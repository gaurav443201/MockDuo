import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { consumeDailyAiSessionSlot } from "@/lib/ai/openai-server";
import { drawNextQuestionForSession } from "@/lib/interview/session-server";
import {
  DOMAINS,
  LEVELS,
  type Domain,
  type Level,
} from "@/types/database";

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
      queueId?: string;
      domain?: Domain;
      level?: Level;
    } | null;

    const admin = createAdminClient();

    // If user already has an active AI session, reuse it rather than consuming another slot.
    const { data: existingAi } = await admin
      .from("interview_sessions")
      .select("id")
      .eq("p1_id", user.id)
      .eq("session_mode", "ai")
      .eq("status", "active")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingAi?.id) {
      if (body?.queueId) {
        await admin
          .from("match_queue")
          .update({ status: "cancelled", updated_at: new Date().toISOString() })
          .eq("id", body.queueId)
          .eq("user_id", user.id)
          .eq("status", "waiting");
      }
      return NextResponse.json({
        sessionId: existingAi.id,
        reused: true,
      });
    }

    let domain: Domain | undefined = body?.domain;
    let level: Level | undefined = body?.level;
    let transcriptionConsent = false;

    if (body?.queueId) {
      const { data: queueRow } = await admin
        .from("match_queue")
        .select("id, domain, level, setup_id")
        .eq("id", body.queueId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (queueRow) {
        domain = queueRow.domain as Domain;
        level = queueRow.level as Level;
        if (queueRow.setup_id) {
          const { data: setupRow } = await admin
            .from("session_setups")
            .select("transcription_consent")
            .eq("id", queueRow.setup_id)
            .maybeSingle();
          transcriptionConsent = Boolean(setupRow?.transcription_consent);
        }
      }
    }

    if (!domain || !DOMAINS.includes(domain) || !level || !LEVELS.includes(level)) {
      const { data: latestSetup } = await admin
        .from("session_setups")
        .select("domain, level, transcription_consent")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (latestSetup) {
        domain = (domain && DOMAINS.includes(domain)
          ? domain
          : latestSetup.domain) as Domain;
        level = (level && LEVELS.includes(level)
          ? level
          : latestSetup.level) as Level;
        transcriptionConsent =
          transcriptionConsent || Boolean(latestSetup.transcription_consent);
      }
    }

    if (!domain || !DOMAINS.includes(domain) || !level || !LEVELS.includes(level)) {
      return NextResponse.json(
        { error: "Select a valid domain and level in Setup first." },
        { status: 400 },
      );
    }

    // Enforce 3 new AI interviews/day & 50-call daily safety cap BEFORE creating a new session.
    const slot = await consumeDailyAiSessionSlot(user.id);
    if (!slot.allowed) {
      const msg =
        slot.blockReason === "call_cap_reached"
          ? `Daily AI safety cap (${slot.callCap} AI calls) reached for today. You can still match with a human interviewer or try again tomorrow.`
          : `Daily AI interview limit reached (${slot.sessionsUsed}/${slot.sessionLimit} new AI interviews today). You can stay in the queue for a human peer or try AI again tomorrow.`;

      return NextResponse.json(
        {
          error: msg,
          limitReached: true,
          sessionsUsed: slot.sessionsUsed,
          sessionLimit: slot.sessionLimit,
          callsUsed: slot.callsUsed,
          callCap: slot.callCap,
        },
        { status: 429 },
      );
    }

    // Cancel any active queue entry for this user cleanly
    await admin
      .from("match_queue")
      .update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .eq("status", "waiting");

    const aiRoomKey = `mockduo-ai-${crypto.randomUUID().replace(/-/g, "")}`;
    const { data: sessionRow, error: sessionErr } = await admin
      .from("interview_sessions")
      .insert({
        session_mode: "ai",
        p1_id: user.id,
        p2_id: null,
        domain,
        level,
        livekit_room_name: aiRoomKey,
        status: "active",
        p1_transcription_consent: transcriptionConsent,
      })
      .select("id")
      .single();

    if (sessionErr || !sessionRow) {
      return NextResponse.json(
        { error: sessionErr?.message || "Could not start AI interview session." },
        { status: 500 },
      );
    }

    await drawNextQuestionForSession({
      sessionId: sessionRow.id,
      domain,
      level,
      defaultLanguage: "javascript",
    });

    return NextResponse.json({
      sessionId: sessionRow.id,
      sessionsUsed: slot.sessionsUsed,
      sessionLimit: slot.sessionLimit,
      callsUsed: slot.callsUsed,
      callCap: slot.callCap,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to start AI interview.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
