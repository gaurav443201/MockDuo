import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadAuthorizedSession } from "@/lib/interview/session-server";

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
        { error: "Session not found." },
        { status: 404 },
      );
    }

    const { session, role } = authSession;
    if (role !== "P2") {
      return NextResponse.json(
        { error: "Only the interviewer can preview P1's resume here." },
        { status: 403 },
      );
    }

    if (session.status !== "active" && session.status !== "paused_disconnect") {
      return NextResponse.json(
        { error: "Resume preview expires once the interview ends." },
        { status: 403 },
      );
    }

    const admin = createAdminClient();
    const { data: p1Profile } = await admin
      .from("profiles")
      .select("resume_path")
      .eq("id", session.p1_id)
      .maybeSingle();

    if (!p1Profile?.resume_path) {
      return NextResponse.json(
        { error: "Candidate has not uploaded a resume yet." },
        { status: 404 },
      );
    }

    // Generate a 60-second short-lived signed URL on the server and proxy inline
    // so P2 never receives a reusable storage link or download prompt.
    const { data: signedData, error: signedErr } = await admin.storage
      .from("resumes")
      .createSignedUrl(p1Profile.resume_path, 60);

    if (signedErr || !signedData?.signedUrl) {
      return NextResponse.json(
        { error: "Could not access candidate resume." },
        { status: 500 },
      );
    }

    const pdfResponse = await fetch(signedData.signedUrl, {
      cache: "no-store",
    });

    if (!pdfResponse.ok) {
      return NextResponse.json(
        { error: "Failed to fetch resume PDF." },
        { status: 502 },
      );
    }

    const pdfBuffer = await pdfResponse.arrayBuffer();

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="candidate-resume.pdf"',
        "Cache-Control": "no-store, private, max-age=0",
        "X-Frame-Options": "SAMEORIGIN",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load resume.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
