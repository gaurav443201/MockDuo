import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadAuthorizedSession } from "@/lib/interview/session-server";
import type {
  CodeLanguage,
  CodeTestCase,
  Domain,
  Level,
  P2BankQuestion,
  QuestionType,
} from "@/types/database";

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
        { error: "Question bank answers are restricted to the interviewer (P2)." },
        { status: 403 },
      );
    }

    const admin = createAdminClient();
    const { data: questionsData, error: qErr } = await admin
      .from("questions")
      .select(
        "id, domain, level, topic, type, prompt, starter_code, test_cases, created_at",
      )
      .eq("domain", session.domain);

    if (qErr) {
      return NextResponse.json({ error: qErr.message }, { status: 500 });
    }

    const questionIds = (questionsData ?? []).map((q) => q.id);
    const { data: secretsData, error: sErr } = questionIds.length
      ? await admin
          .from("question_secrets")
          .select("question_id, model_answer, hints")
          .in("question_id", questionIds)
      : { data: [], error: null };

    if (sErr) {
      return NextResponse.json({ error: sErr.message }, { status: 500 });
    }

    const secretByQuestionId = new Map(
      (secretsData ?? []).map((s) => [s.question_id, s]),
    );

    const order: Record<Level, number> = { Easy: 1, Medium: 2, Hard: 3 };

    const bankQuestions: P2BankQuestion[] = (questionsData ?? [])
      .map((q) => {
        const secret = secretByQuestionId.get(q.id);
        return {
          id: q.id as string,
          domain: q.domain as Domain,
          level: q.level as Level,
          topic: q.topic as string,
          type: ((q.type as QuestionType) || "spoken") as QuestionType,
          prompt: q.prompt as string,
          starter_code:
            (q.starter_code as Partial<Record<CodeLanguage, string>>) ?? {},
          test_cases: (q.test_cases as CodeTestCase[]) ?? [],
          created_at: q.created_at as string,
          model_answer: (secret?.model_answer as string | undefined) ?? "",
          hints: (secret?.hints as string[] | undefined) ?? [],
        };
      })
      .sort((a, b) => {
        // Put coding questions and the session's selected level first.
        if (a.type !== b.type) return a.type === "code" ? -1 : 1;
        if (a.level === session.level && b.level !== session.level) return -1;
        if (b.level === session.level && a.level !== session.level) return 1;
        return order[a.level] - order[b.level];
      });

    return NextResponse.json({ questions: bankQuestions });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load question bank.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
