import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadAuthorizedSession } from "@/lib/interview/session-server";

interface RouteParams {
  params: Promise<{ id: string }>;
}

const DISCONNECT_THRESHOLD_MS = 25 * 1000;
const INITIAL_JOIN_GRACE_MS = 35 * 1000;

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

    const body = (await request.json().catch(() => null)) as {
      peerDisconnected?: boolean;
    } | null;

    const { session, role } = authSession;
    if (session.status === "completed" || session.status === "abandoned") {
      return NextResponse.json({ status: session.status });
    }

    const admin = createAdminClient();
    const now = new Date();
    const nowIso = now.toISOString();

    // AI interviews only have P1; keep session active without disconnect holds.
    if (session.session_mode === "ai") {
      await admin
        .from("interview_sessions")
        .update({ p1_last_seen_at: nowIso })
        .eq("id", session.id);
      return NextResponse.json({ status: "active" });
    }

    const updatePayload: Record<string, string | null> =
      role === "P1"
        ? { p1_last_seen_at: nowIso }
        : { p2_last_seen_at: nowIso };

    // If the disconnected participant rejoined within the 2-minute hold, resume immediately.
    if (
      session.status === "paused_disconnect" &&
      session.disconnected_user_id === user.id
    ) {
      updatePayload.status = "active";
      updatePayload.disconnected_user_id = null;
      updatePayload.disconnect_hold_until = null;

      await admin
        .from("interview_sessions")
        .update(updatePayload)
        .eq("id", session.id);

      return NextResponse.json({
        status: "active",
        disconnectedUserId: null,
        disconnectHoldUntil: null,
      });
    }

    const otherUserId = role === "P1" ? session.p2_id : session.p1_id;
    const otherLastSeenMs = new Date(
      role === "P1" ? session.p2_last_seen_at : session.p1_last_seen_at,
    ).getTime();
    const startedMs = new Date(session.started_at).getTime();

    const peerTimedOut =
      now.getTime() - startedMs > INITIAL_JOIN_GRACE_MS &&
      now.getTime() - otherLastSeenMs > DISCONNECT_THRESHOLD_MS;

    if (
      session.status === "active" &&
      (body?.peerDisconnected || peerTimedOut)
    ) {
      const holdUntil = new Date(now.getTime() + 2 * 60 * 1000).toISOString();
      updatePayload.status = "paused_disconnect";
      updatePayload.disconnected_user_id = otherUserId;
      updatePayload.disconnect_hold_until = holdUntil;

      await admin
        .from("interview_sessions")
        .update(updatePayload)
        .eq("id", session.id);

      return NextResponse.json({
        status: "paused_disconnect",
        disconnectedUserId: otherUserId,
        disconnectHoldUntil: holdUntil,
      });
    }

    await admin
      .from("interview_sessions")
      .update(updatePayload)
      .eq("id", session.id);

    return NextResponse.json({
      status: session.status,
      disconnectedUserId: session.disconnected_user_id,
      disconnectHoldUntil: session.disconnect_hold_until,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Heartbeat failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
