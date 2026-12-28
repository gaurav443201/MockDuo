import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadAuthorizedSession } from "@/lib/interview/session-server";
import {
  Judge0ConfigError,
  Judge0RateLimitError,
  executeInJudge0,
  getJudge0Config,
} from "@/lib/judge0/client";
import {
  CODE_LANGUAGES,
  type CodeLanguage,
  type CodeRunSummary,
  type CodeTestCase,
  type CodeTestCaseResult,
} from "@/types/database";

function getDailyRunLimit(): number {
  const raw = Number(process.env.DAILY_CODE_RUN_LIMIT);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 15;
}

function normalizeOutput(value: string): string {
  return value.replace(/\r\n/g, "\n").trim();
}

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createAdminClient();
    const today = new Date().toISOString().slice(0, 10);
    const { data } = await admin
      .from("code_run_logs")
      .select("run_count")
      .eq("user_id", user.id)
      .eq("run_date", today)
      .maybeSingle();

    return NextResponse.json({
      usedToday: data?.run_count ?? 0,
      dailyLimit: getDailyRunLimit(),
      judge0Configured: getJudge0Config().isConfigured,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load run usage.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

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
      sessionQuestionId?: string | null;
      language?: CodeLanguage;
      sourceCode?: string;
      customStdin?: string;
    } | null;

    const sessionId = body?.sessionId?.trim();
    const language = body?.language;
    const sourceCode = body?.sourceCode ?? "";

    if (!sessionId) {
      return NextResponse.json(
        { error: "Missing sessionId." },
        { status: 400 },
      );
    }

    if (!language || !CODE_LANGUAGES.includes(language)) {
      return NextResponse.json(
        { error: "Unsupported language selected." },
        { status: 400 },
      );
    }

    if (!sourceCode.trim()) {
      return NextResponse.json(
        { error: "Write some code before clicking Run." },
        { status: 400 },
      );
    }

    if (sourceCode.length > 50000) {
      return NextResponse.json(
        { error: "Source code exceeds 50,000 characters." },
        { status: 400 },
      );
    }

    const authSession = await loadAuthorizedSession(sessionId, user.id);
    if (!authSession) {
      return NextResponse.json(
        { error: "Interview session not found." },
        { status: 404 },
      );
    }

    const { session } = authSession;
    if (session.status !== "active" && session.status !== "paused_disconnect") {
      return NextResponse.json(
        { error: "This interview session has already ended." },
        { status: 409 },
      );
    }

    if (!getJudge0Config().isConfigured) {
      return NextResponse.json(
        {
          error:
            "Code runner is not configured yet. Add CODE_RUNNER_URL and CODE_RUNNER_API_KEY in .env.local.",
        },
        { status: 503 },
      );
    }

    const admin = createAdminClient();
    const dailyLimit = getDailyRunLimit();

    const { data: limitRows, error: limitErr } = await admin.rpc(
      "consume_daily_code_run",
      {
        p_user_id: user.id,
        p_limit: dailyLimit,
      },
    );

    if (limitErr) {
      return NextResponse.json({ error: limitErr.message }, { status: 500 });
    }

    const limitRow = (
      Array.isArray(limitRows) ? limitRows[0] : limitRows
    ) as {
      allowed: boolean;
      used_today: number;
      daily_limit: number;
    } | null;

    if (!limitRow?.allowed) {
      return NextResponse.json(
        {
          error: `Daily code run limit reached (${limitRow?.used_today ?? dailyLimit}/${dailyLimit} runs used today). Try again tomorrow.`,
          limitReached: true,
          usedToday: limitRow?.used_today ?? dailyLimit,
          dailyLimit: limitRow?.daily_limit ?? dailyLimit,
        },
        { status: 429 },
      );
    }

    let testCases: CodeTestCase[] = [];
    let targetQuestionId: string | null = body?.sessionQuestionId?.trim() || null;

    if (targetQuestionId) {
      const { data: qRow } = await admin
        .from("session_questions")
        .select("id, test_cases_snapshot")
        .eq("id", targetQuestionId)
        .eq("session_id", session.id)
        .maybeSingle();

      if (qRow && Array.isArray(qRow.test_cases_snapshot)) {
        testCases = qRow.test_cases_snapshot as CodeTestCase[];
      } else {
        targetQuestionId = null;
      }
    }

    const customStdin = body?.customStdin ?? "";
    const testResults: CodeTestCaseResult[] = [];
    let summary: CodeRunSummary;

    if (testCases.length > 0 && !customStdin.trim()) {
      let passedCount = 0;
      let lastStatus = "Accepted";
      let lastStdout = "";
      let lastStderr = "";
      let lastCompile = "";
      let maxTime: string | null = null;
      let maxMemory: number | null = null;

      for (const tc of testCases) {
        const res = await executeInJudge0({
          sourceCode,
          language,
          stdin: tc.stdin,
        });

        const actual = normalizeOutput(res.stdout);
        const expected = normalizeOutput(tc.expected_output);
        const passed =
          res.statusId === 3 &&
          !res.compileOutput &&
          !res.stderr &&
          actual === expected;

        if (passed) passedCount += 1;

        lastStatus = res.statusDescription;
        lastStdout = res.stdout;
        lastStderr = res.stderr;
        lastCompile = res.compileOutput;
        if (res.timeSeconds) maxTime = res.timeSeconds;
        if (
          typeof res.memoryKb === "number" &&
          (maxMemory === null || res.memoryKb > maxMemory)
        ) {
          maxMemory = res.memoryKb;
        }

        testResults.push({
          id: tc.id,
          label: tc.label,
          stdin: tc.stdin,
          expectedOutput: tc.expected_output,
          actualOutput: res.stdout,
          passed,
          statusDescription: res.statusDescription,
          timeSeconds: res.timeSeconds,
          memoryKb: res.memoryKb,
          stderr: res.stderr || null,
          compileOutput: res.compileOutput || null,
        });

        // Stop early on compilation error so remaining test cases aren't wasted.
        if (res.statusId === 6) break;
      }

      summary = {
        language,
        passedCount,
        totalCount: testCases.length,
        statusLabel:
          passedCount === testCases.length
            ? `All ${testCases.length} test cases passed`
            : `${passedCount}/${testCases.length} test cases passed (${lastStatus})`,
        stdout: lastStdout,
        stderr: lastStderr,
        compileOutput: lastCompile,
        timeSeconds: maxTime,
        memoryKb: maxMemory,
        testResults,
        updatedAt: new Date().toISOString(),
      };
    } else {
      const singleRes = await executeInJudge0({
        sourceCode,
        language,
        stdin: customStdin,
      });

      summary = {
        language,
        passedCount: singleRes.statusId === 3 ? 1 : 0,
        totalCount: 0,
        statusLabel: singleRes.statusDescription,
        stdout: singleRes.stdout,
        stderr: singleRes.stderr,
        compileOutput: singleRes.compileOutput,
        timeSeconds: singleRes.timeSeconds,
        memoryKb: singleRes.memoryKb,
        testResults: [],
        updatedAt: new Date().toISOString(),
      };
    }

    if (targetQuestionId) {
      await admin
        .from("session_questions")
        .update({
          p1_code: sourceCode,
          code_language: language,
          code_test_summary: summary,
        })
        .eq("id", targetQuestionId)
        .eq("session_id", session.id);
    }

    return NextResponse.json({
      summary,
      usedToday: limitRow.used_today,
      dailyLimit: limitRow.daily_limit,
    });
  } catch (err) {
    if (err instanceof Judge0RateLimitError) {
      return NextResponse.json(
        { error: "Busy, try again", busy: true },
        { status: 429 },
      );
    }
    if (err instanceof Judge0ConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    const message =
      err instanceof Error ? err.message : "Code execution failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
