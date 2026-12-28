import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { SessionSetup } from "@/types/database";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const queueId = request.nextUrl.searchParams.get("queueId");
    if (!queueId) {
      return NextResponse.json(
        { error: "Missing queueId query parameter." },
        { status: 400 },
      );
    }

    const admin = createAdminClient();
    const { data, error } = await admin.rpc("poll_and_match_queue", {
      p_queue_id: queueId,
      p_user_id: user.id,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const row = Array.isArray(data) ? data[0] : data;
    return NextResponse.json({
      matched: Boolean(row?.matched),
      status: row?.status ?? "not_found",
      sessionId: row?.session_id ?? null,
      waitingOppositeCount: row?.waiting_opposite_count ?? 0,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to check queue status.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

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
      setupId?: string;
    } | null;
    const setupId = body?.setupId?.trim();

    if (!setupId) {
      return NextResponse.json(
        { error: "Missing setupId." },
        { status: 400 },
      );
    }

    const { data: setupData, error: setupErr } = await supabase
      .from("session_setups")
      .select("*")
      .eq("id", setupId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (setupErr || !setupData) {
      return NextResponse.json(
        { error: "Interview setup not found." },
        { status: 404 },
      );
    }

    const setup = setupData as SessionSetup;
    if (!setup.transcription_consent) {
      return NextResponse.json(
        { error: "Transcription consent is required before joining the queue." },
        { status: 400 },
      );
    }

    const admin = createAdminClient();
    const { data, error } = await admin.rpc("join_and_match_queue", {
      p_user_id: user.id,
      p_setup_id: setup.id,
      p_role: setup.role,
      p_domain: setup.domain,
      p_level: setup.level,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const row = Array.isArray(data) ? data[0] : data;
    return NextResponse.json({
      matched: Boolean(row?.matched),
      queueId: row?.queue_id ?? null,
      sessionId: row?.session_id ?? null,
      role: setup.role,
      domain: setup.domain,
      level: setup.level,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to join waiting queue.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const queueId = request.nextUrl.searchParams.get("queueId");
    const admin = createAdminClient();

    let query = admin
      .from("match_queue")
      .update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .eq("status", "waiting");

    if (queueId) {
      query = query.eq("id", queueId);
    }

    const { error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to leave queue.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
