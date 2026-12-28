import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadAuthorizedSession } from "@/lib/interview/session-server";

interface RouteParams {
  params: Promise<{ sessionId: string }>;
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { sessionId } = await params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const authSession = await loadAuthorizedSession(sessionId, user.id);
    if (!authSession) {
      return NextResponse.json(
        { error: "Interview session not found." },
        { status: 404 },
      );
    }

    const { session, role } = authSession;
    if (session.session_mode !== "peer" || !session.p2_id) {
      return NextResponse.json(
        { error: "Only human peer interviews can be rated." },
        { status: 400 },
      );
    }

    if (role !== "P1") {
      return NextResponse.json(
        { error: "Only the interviewee (P1) can rate the interviewer." },
        { status: 403 },
      );
    }

    if (session.status !== "completed") {
      return NextResponse.json(
        { error: "You can rate the interviewer once the interview finishes." },
        { status: 409 },
      );
    }

    const body = (await request.json().catch(() => null)) as {
      stars?: number;
      comment?: string;
    } | null;

    const stars = Math.floor(Number(body?.stars));
    if (!Number.isFinite(stars) || stars < 1 || stars > 5) {
      return NextResponse.json(
        { error: "Please choose a rating between 1 and 5 stars." },
        { status: 400 },
      );
    }

    const comment = (body?.comment ?? "").trim().slice(0, 600);
    const admin = createAdminClient();

    const { data: existing } = await admin
      .from("interviewer_ratings")
      .select("id")
      .eq("session_id", session.id)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        { error: "You have already rated this interviewer session." },
        { status: 409 },
      );
    }

    const { data: inserted, error } = await admin
      .from("interviewer_ratings")
      .insert({
        session_id: session.id,
        p1_id: session.p1_id,
        p2_id: session.p2_id,
        domain: session.domain,
        stars,
        comment,
      })
      .select("*")
      .single();

    if (error || !inserted) {
      return NextResponse.json(
        { error: error?.message || "Could not save rating." },
        { status: 500 },
      );
    }

    return NextResponse.json({ rating: inserted });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to submit rating.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
