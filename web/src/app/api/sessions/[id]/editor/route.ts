import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadAuthorizedSession } from "@/lib/interview/session-server";
import { CODE_LANGUAGES, type CodeLanguage } from "@/types/database";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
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
    if (session.status !== "active" && session.status !== "paused_disconnect") {
      return NextResponse.json(
        { error: "Session has already ended." },
        { status: 409 },
      );
    }

    const body = (await request.json().catch(() => null)) as {
      isCodeEditorOpen?: boolean;
      codeLanguage?: CodeLanguage;
    } | null;

    const updateFields: Record<string, boolean | string> = {};

    if (typeof body?.isCodeEditorOpen === "boolean") {
      const canToggleAi = role === "P1" && session.session_mode === "ai";
      if (role !== "P2" && !canToggleAi) {
        return NextResponse.json(
          { error: "Only the interviewer (P2) can open or close the editor." },
          { status: 403 },
        );
      }
      updateFields.is_code_editor_open = body.isCodeEditorOpen;
    }

    if (body?.codeLanguage && CODE_LANGUAGES.includes(body.codeLanguage)) {
      updateFields.code_language = body.codeLanguage;
    }

    if (Object.keys(updateFields).length === 0) {
      return NextResponse.json({
        isCodeEditorOpen: session.is_code_editor_open,
        codeLanguage: session.code_language,
      });
    }

    const admin = createAdminClient();
    const { data, error } = await admin
      .from("interview_sessions")
      .update(updateFields)
      .eq("id", session.id)
      .select("is_code_editor_open, code_language")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || "Could not update editor state." },
        { status: 500 },
      );
    }

    return NextResponse.json({
      isCodeEditorOpen: data.is_code_editor_open,
      codeLanguage: data.code_language,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update code editor.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
