import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  LEVEL_POINTS,
  loadAuthorizedSession,
} from "@/lib/interview/session-server";
import {
  LEVELS,
  type CodeLanguage,
  type CodeTestCase,
  type Level,
  type QuestionType,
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
        { error: "Only the interviewer (P2) can ask questions." },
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
      questionId?: string;
      customPrompt?: string;
      topic?: string;
      level?: Level;
      modelAnswer?: string;
      hints?: string[];
    } | null;

    const admin = createAdminClient();

    const { data: lastRow } = await admin
      .from("session_questions")
      .select("question_order")
      .eq("session_id", session.id)
      .order("question_order", { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextOrder = (lastRow?.question_order ?? 0) + 1;

    let sourceQuestionId: string | null = null;
    let prompt = "";
    let topic = "Custom";
    let questionLevel: Level = session.level;
    let questionType: QuestionType = "spoken";
    let starterCode: Partial<Record<CodeLanguage, string>> = {};
    let testCases: CodeTestCase[] = [];
    let modelAnswer = "";
    let hints: string[] = [];

    if (body?.questionId) {
      const { data: bankQ } = await admin
        .from("questions")
        .select("id, domain, level, topic, type, prompt, starter_code, test_cases")
        .eq("id", body.questionId)
        .maybeSingle();

      if (!bankQ) {
        return NextResponse.json(
          { error: "Selected question not found." },
          { status: 404 },
        );
      }

      const { data: secretQ } = await admin
        .from("question_secrets")
        .select("model_answer, hints")
        .eq("question_id", bankQ.id)
        .maybeSingle();

      sourceQuestionId = bankQ.id;
      prompt = bankQ.prompt;
      topic = bankQ.topic;
      questionLevel = bankQ.level as Level;
      questionType = ((bankQ.type as QuestionType) || "spoken") as QuestionType;
      starterCode =
        (bankQ.starter_code as Partial<Record<CodeLanguage, string>>) ?? {};
      testCases = (bankQ.test_cases as CodeTestCase[]) ?? [];
      modelAnswer = secretQ?.model_answer ?? "";
      hints = secretQ?.hints ?? [];
    } else {
      const customPrompt = body?.customPrompt?.trim() ?? "";
      if (customPrompt.length < 5) {
        return NextResponse.json(
          { error: "Please enter a question (at least 5 characters)." },
          { status: 400 },
        );
      }

      prompt = customPrompt;
      topic = body?.topic?.trim() || "Custom Question";
      questionLevel = LEVELS.includes(body?.level as Level)
        ? (body?.level as Level)
        : session.level;
      modelAnswer =
        body?.modelAnswer?.trim() ||
        "Custom question asked by the interviewer (no preset model answer).";
      hints = Array.isArray(body?.hints)
        ? body.hints
            .filter((h): h is string => typeof h === "string" && Boolean(h.trim()))
            .slice(0, 6)
        : [];
    }

    const { data: inserted, error: insertErr } = await admin
      .from("session_questions")
      .insert({
        session_id: session.id,
        question_order: nextOrder,
        source_question_id: sourceQuestionId,
        domain: session.domain,
        level: questionLevel,
        topic,
        question_type: questionType,
        prompt,
        starter_code_snapshot: starterCode,
        test_cases_snapshot: testCases,
        model_answer_snapshot: modelAnswer,
        hints_snapshot: hints,
        code_language: session.code_language || "javascript",
        points_possible: LEVEL_POINTS[questionLevel],
      })
      .select("*")
      .single();

    if (insertErr || !inserted) {
      return NextResponse.json(
        { error: insertErr?.message || "Could not ask question." },
        { status: 500 },
      );
    }

    // Automatically open the shared Monaco code editor when P2 asks a coding problem.
    if (questionType === "code" && !session.is_code_editor_open) {
      await admin
        .from("interview_sessions")
        .update({ is_code_editor_open: true })
        .eq("id", session.id);
    }

    return NextResponse.json({ question: inserted });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to send question.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
