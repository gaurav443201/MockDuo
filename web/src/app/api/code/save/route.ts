import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadAuthorizedSession } from "@/lib/interview/session-server";
import { CODE_LANGUAGES, type CodeLanguage } from "@/types/database";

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
      sessionQuestionId?: string;
      code?: string;
      language?: CodeLanguage;
    } | null;

    const sessionId = body?.sessionId?.trim();
    const sessionQuestionId = body?.sessionQuestionId?.trim();

    if (!sessionId || !sessionQuestionId) {
      return NextResponse.json(
        { error: "Missing sessionId or sessionQuestionId." },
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

    if (
      authSession.session.status !== "active" &&
      authSession.session.status !== "paused_disconnect"
    ) {
      return NextResponse.json(
        { error: "Session has already ended." },
        { status: 409 },
      );
    }

    const language: CodeLanguage =
      body?.language && CODE_LANGUAGES.includes(body.language)
        ? body.language
        : authSession.session.code_language;

    const admin = createAdminClient();
    const { error } = await admin
      .from("session_questions")
      .update({
        p1_code: (body?.code ?? "").slice(0, 50000),
        code_language: language,
      })
      .eq("id", sessionQuestionId)
      .eq("session_id", sessionId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save code snapshot.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
