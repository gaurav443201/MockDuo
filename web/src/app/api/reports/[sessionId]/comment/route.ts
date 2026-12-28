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
    if (role !== "P2" || session.session_mode !== "peer") {
      return NextResponse.json(
        { error: "Only the human interviewer (P2) can add this comment." },
        { status: 403 },
      );
    }

    const body = (await request.json().catch(() => null)) as {
      comment?: string;
    } | null;

    const comment = (body?.comment ?? "").trim().slice(0, 1200);
    const admin = createAdminClient();

    const [{ error: sessErr }, { error: repErr }] = await Promise.all([
      admin
        .from("interview_sessions")
        .update({ interviewer_comment: comment })
        .eq("id", session.id),
      admin
        .from("interview_reports")
        .update({ interviewer_comment: comment })
        .eq("session_id", session.id),
    ]);

    if (sessErr || repErr) {
      return NextResponse.json(
        { error: sessErr?.message || repErr?.message || "Save failed." },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true, comment });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save interviewer comment.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
