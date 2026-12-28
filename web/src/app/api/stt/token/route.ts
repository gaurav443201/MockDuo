import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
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
        { error: "Session not found." },
        { status: 404 },
      );
    }

    const { session, role } = authSession;
    if (role !== "P1") {
      return NextResponse.json(
        { error: "Only the interviewee (P1) transcribes speech." },
        { status: 403 },
      );
    }

    if (!session.p1_transcription_consent) {
      return NextResponse.json(
        { error: "Consent is required before starting transcription." },
        { status: 403 },
      );
    }

    const deepgramKey = process.env.DEEPGRAM_API_KEY?.trim();
    if (!deepgramKey || deepgramKey.includes("your-deepgram-api-key")) {
      return NextResponse.json({ provider: "web-speech" });
    }

    const grantResponse = await fetch("https://api.deepgram.com/v1/auth/grant", {
      method: "POST",
      headers: {
        Authorization: `Token ${deepgramKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ttl_seconds: 30 }),
    });

    if (!grantResponse.ok) {
      return NextResponse.json({
        provider: "web-speech",
        notice: "Deepgram grant failed; falling back to browser speech API.",
      });
    }

    const grantData = (await grantResponse.json()) as {
      access_token?: string;
      expires_in?: number;
    };

    if (!grantData.access_token) {
      return NextResponse.json({ provider: "web-speech" });
    }

    return NextResponse.json({
      provider: "deepgram",
      accessToken: grantData.access_token,
      expiresIn: grantData.expires_in ?? 30,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to initialize transcription.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
