import { NextResponse, type NextRequest } from "next/server";
import { AccessToken } from "livekit-server-sdk";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadAuthorizedSession } from "@/lib/interview/session-server";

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
    } | null;
    const sessionId = body?.sessionId?.trim();

    if (!sessionId) {
      return NextResponse.json(
        { error: "Missing sessionId." },
        { status: 400 },
      );
    }

    const authSession = await loadAuthorizedSession(sessionId, user.id);
    if (!authSession) {
      return NextResponse.json(
        { error: "Session not found or access denied." },
        { status: 404 },
      );
    }

    const { session, role } = authSession;
    if (session.status !== "active" && session.status !== "paused_disconnect") {
      return NextResponse.json(
        { error: "This interview session has already ended." },
        { status: 409 },
      );
    }

    const livekitUrl = process.env.LIVEKIT_URL?.trim();
    const apiKey = process.env.LIVEKIT_API_KEY?.trim();
    const apiSecret = process.env.LIVEKIT_API_SECRET?.trim();

    if (
      !livekitUrl ||
      !apiKey ||
      !apiSecret ||
      livekitUrl.includes("your-project")
    ) {
      return NextResponse.json(
        {
          error:
            "LiveKit keys (LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET) are not configured in .env.local.",
        },
        { status: 503 },
      );
    }

    const admin = createAdminClient();
    const { data: profile } = await admin
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .maybeSingle();

    const displayName =
      profile?.full_name?.trim() ||
      (typeof user.user_metadata?.full_name === "string"
        ? user.user_metadata.full_name
        : "") ||
      (role === "P1" ? "Interviewee (P1)" : "Interviewer (P2)");

    const token = new AccessToken(apiKey, apiSecret, {
      identity: user.id,
      name: displayName,
      metadata: JSON.stringify({ role }),
      ttl: "2h",
    });

    token.addGrant({
      roomJoin: true,
      room: session.livekit_room_name,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    return NextResponse.json({
      token: await token.toJwt(),
      serverUrl: livekitUrl,
      roomName: session.livekit_room_name,
      role,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not generate LiveKit token.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
