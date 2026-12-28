import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  computePointsEarned,
  loadAuthorizedSession,
} from "@/lib/interview/session-server";
import {
  QUESTION_MARKS,
  type Level,
  type QuestionMark,
} from "@/types/database";

interface RouteParams {
  params: Promise<{ id: string }>;
}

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

    const { session, role } = authSession;
    if (role !== "P2") {
      return NextResponse.json(
        { error: "Only the interviewer (P2) can mark answers." },
        { status: 403 },
      );
    }

    if (session.status !== "active" && session.status !== "paused_disconnect") {
      return NextResponse.json(
        { error: "This interview session has already ended." },
        { status: 409 },
      );
    }

    const body = (await request.json().catch(() => null)) as {
      sessionQuestionId?: string;
      mark?: QuestionMark;
      privateNote?: string;
    } | null;

    const sessionQuestionId = body?.sessionQuestionId?.trim();
    const mark = body?.mark;

    if (!sessionQuestionId) {
      return NextResponse.json(
        { error: "Missing sessionQuestionId." },
        { status: 400 },
      );
    }

    if (mark && !QUESTION_MARKS.includes(mark)) {
      return NextResponse.json({ error: "Invalid mark." }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: questionRow } = await admin
      .from("session_questions")
      .select("*")
      .eq("id", sessionQuestionId)
      .eq("session_id", session.id)
      .maybeSingle();

    if (!questionRow) {
      return NextResponse.json(
        { error: "Question not found in this session." },
        { status: 404 },
      );
    }

    const updateFields: Record<string, string | number | null> = {};

    if (typeof body?.privateNote === "string") {
      updateFields.private_note = body.privateNote;
    }

    if (mark) {
      updateFields.mark = mark;
      updateFields.points_earned = computePointsEarned(
        questionRow.level as Level,
        mark,
      );
      updateFields.marked_at = new Date().toISOString();
    }

    if (Object.keys(updateFields).length === 0) {
      return NextResponse.json({ question: questionRow });
    }

    const { data: updated, error: updateErr } = await admin
      .from("session_questions")
      .update(updateFields)
      .eq("id", questionRow.id)
      .select("*")
      .single();

    if (updateErr || !updated) {
      return NextResponse.json(
        { error: updateErr?.message || "Failed to save mark." },
        { status: 500 },
      );
    }

    return NextResponse.json({ question: updated });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save mark.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
