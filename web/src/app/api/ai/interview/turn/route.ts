import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  evaluateInterviewAnswer,
  generateFollowUpQuestion,
} from "@/lib/ai/openai-server";
import {
  computePointsEarned,
  drawNextQuestionForSession,
  finalizeSession,
  loadAuthorizedSession,
  type DbSessionQuestionRow,
} from "@/lib/interview/session-server";
import { computeSpeechMetrics } from "@/lib/interview/speech-metrics";
import {
  CODE_LANGUAGES,
  type ActiveP1QuestionView,
  type CodeLanguage,
  type SpeechMetrics,
} from "@/types/database";

const TARGET_AI_QUESTIONS = 5;

function toP1QuestionView(q: DbSessionQuestionRow): ActiveP1QuestionView {
  return {
    id: q.id,
    question_order: q.question_order,
    domain: q.domain,
    level: q.level,
    topic: q.topic,
    question_type: q.question_type || "spoken",
    prompt: q.prompt,
    follow_up_prompt: q.follow_up_prompt || "",
    follow_up_asked_at: q.follow_up_asked_at ?? null,
    p1_transcript: q.p1_transcript || "",
    follow_up_transcript: q.follow_up_transcript || "",
    starter_code_snapshot: q.starter_code_snapshot ?? {},
    test_cases_snapshot: q.test_cases_snapshot ?? [],
    p1_code: q.p1_code ?? "",
    code_language: q.code_language || "javascript",
    code_test_summary: q.code_test_summary ?? null,
    asked_at: q.asked_at,
  };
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
      sessionQuestionId?: string;
      stage?: "main" | "followup" | "skip" | "finish";
      transcriptText?: string;
      speakingSeconds?: number;
      longPauseCount?: number;
      longPauseSeconds?: number;
      codeText?: string;
      codeLanguage?: CodeLanguage;
    } | null;

    const sessionId = body?.sessionId?.trim();
    const stage = body?.stage;
    if (!sessionId || !stage) {
      return NextResponse.json(
        { error: "Missing sessionId or stage." },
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

    const { session, role } = authSession;
    if (session.session_mode !== "ai" || role !== "P1") {
      return NextResponse.json(
        { error: "This action is only available in your active AI interview." },
        { status: 403 },
      );
    }

    if (session.status === "completed") {
      return NextResponse.json({
        completed: true,
        reportUrl: `/reports/${session.id}`,
      });
    }

    const admin = createAdminClient();
    const { data: questionsData } = await admin
      .from("session_questions")
      .select("*")
      .eq("session_id", session.id)
      .order("question_order", { ascending: true });

    const allQuestions = (questionsData ?? []) as DbSessionQuestionRow[];
    const targetQ =
      allQuestions.find((q) => q.id === body?.sessionQuestionId) ??
      allQuestions[allQuestions.length - 1];

    const speakingSeconds = Number(body?.speakingSeconds ?? 0) || 0;
    const longPauseCount = Number(body?.longPauseCount ?? 0) || 0;
    const longPauseSeconds = Number(body?.longPauseSeconds ?? 0) || 0;
    const submittedCode =
      typeof body?.codeText === "string"
        ? body.codeText.slice(0, 50000)
        : undefined;
    const codeLang =
      body?.codeLanguage && CODE_LANGUAGES.includes(body.codeLanguage)
        ? body.codeLanguage
        : undefined;

    if (stage === "finish") {
      if (targetQ) {
        const draft = body?.transcriptText?.trim() ?? "";
        const fieldPatch: Record<string, unknown> = {};
        if (targetQ.follow_up_asked_at) {
          const nextFollowUp = draft || targetQ.follow_up_transcript || "";
          fieldPatch.follow_up_transcript = nextFollowUp;
          fieldPatch.speech_metrics = computeSpeechMetrics(
            `${targetQ.p1_transcript} ${nextFollowUp}`.trim(),
            targetQ.speech_metrics as SpeechMetrics | null,
            { speakingSeconds, longPauseCount, longPauseSeconds, segmentsCount: draft ? 1 : 0 },
          );
        } else if (draft) {
          fieldPatch.p1_transcript = draft;
          fieldPatch.speech_metrics = computeSpeechMetrics(
            draft,
            targetQ.speech_metrics as SpeechMetrics | null,
            { speakingSeconds, longPauseCount, longPauseSeconds, segmentsCount: 1 },
          );
        }
        if (typeof submittedCode === "string") fieldPatch.p1_code = submittedCode;
        if (codeLang) fieldPatch.code_language = codeLang;
        if (Object.keys(fieldPatch).length > 0) {
          await admin
            .from("session_questions")
            .update(fieldPatch)
            .eq("id", targetQ.id);
        }
      }

      await finalizeSession(session.id);
      return NextResponse.json({
        completed: true,
        reportUrl: `/reports/${session.id}`,
      });
    }

    if (!targetQ) {
      return NextResponse.json(
        { error: "No active question found in session." },
        { status: 404 },
      );
    }

    if (stage === "main") {
      const mainText =
        typeof body?.transcriptText === "string"
          ? body.transcriptText.trim()
          : targetQ.p1_transcript;
      const latestCode =
        typeof submittedCode === "string" ? submittedCode : targetQ.p1_code;
      const latestLang = codeLang ?? targetQ.code_language;

      const updatedMetrics = computeSpeechMetrics(
        `${mainText} ${targetQ.follow_up_transcript || ""}`.trim(),
        targetQ.speech_metrics as SpeechMetrics | null,
        {
          speakingSeconds,
          longPauseCount,
          longPauseSeconds,
          segmentsCount: mainText ? 1 : 0,
        },
      );

      await admin
        .from("session_questions")
        .update({
          p1_transcript: mainText,
          p1_code: latestCode,
          code_language: latestLang,
          speech_metrics: updatedMetrics,
        })
        .eq("id", targetQ.id);

      const { followUp } = await generateFollowUpQuestion({
        userId: user.id,
        domain: targetQ.domain,
        level: targetQ.level,
        questionType: targetQ.question_type || "spoken",
        questionPrompt: targetQ.prompt,
        hints: targetQ.hints_snapshot ?? [],
        candidateTranscript: mainText,
        candidateCode: latestCode,
        codeTestSummary: targetQ.code_test_summary,
      });

      const followUpAskedAt = new Date().toISOString();
      await admin
        .from("session_questions")
        .update({
          follow_up_prompt: followUp,
          follow_up_asked_at: followUpAskedAt,
        })
        .eq("id", targetQ.id);

      // Never return marks or model answers to P1 here.
      return NextResponse.json({
        ok: true,
        followUpPrompt: followUp,
        followUpAskedAt,
      });
    }

    if (stage === "followup") {
      const followUpText =
        typeof body?.transcriptText === "string"
          ? body.transcriptText.trim()
          : targetQ.follow_up_transcript;
      const latestCode =
        typeof submittedCode === "string" ? submittedCode : targetQ.p1_code;
      const latestLang = codeLang ?? targetQ.code_language;

      const updatedMetrics = computeSpeechMetrics(
        `${targetQ.p1_transcript} ${followUpText}`.trim(),
        targetQ.speech_metrics as SpeechMetrics | null,
        {
          speakingSeconds,
          longPauseCount,
          longPauseSeconds,
          segmentsCount: followUpText ? 1 : 0,
        },
      );

      // Store answer privately & mark on the server without revealing mark to P1 yet.
      const { feedback } = await evaluateInterviewAnswer(user.id, {
        domain: targetQ.domain,
        level: targetQ.level,
        topic: targetQ.topic,
        questionType: targetQ.question_type || "spoken",
        questionPrompt: targetQ.prompt,
        modelAnswer: targetQ.model_answer_snapshot,
        hints: targetQ.hints_snapshot ?? [],
        candidateTranscript: targetQ.p1_transcript ?? "",
        followUpPrompt: targetQ.follow_up_prompt ?? "",
        followUpTranscript: followUpText,
        candidateCode: latestCode,
        codeLanguage: latestLang,
        codeTestSummary: targetQ.code_test_summary,
      });

      await admin
        .from("session_questions")
        .update({
          follow_up_transcript: followUpText,
          p1_code: latestCode,
          code_language: latestLang,
          speech_metrics: updatedMetrics,
          mark: feedback.mark,
          ai_mark: feedback.mark,
          ai_feedback: feedback,
          points_earned: computePointsEarned(targetQ.level, feedback.mark),
          marked_at: new Date().toISOString(),
        })
        .eq("id", targetQ.id);

      if (allQuestions.length >= TARGET_AI_QUESTIONS) {
        await finalizeSession(session.id);
        return NextResponse.json({
          completed: true,
          reportUrl: `/reports/${session.id}`,
        });
      }

      const { question: nextQ, resumeWarning } =
        await drawNextQuestionForSession({
          sessionId: session.id,
          domain: session.domain,
          level: session.level,
          defaultLanguage: latestLang || session.code_language || "javascript",
          includeResumeCheckForUserId: session.p1_id,
        });

      if (!nextQ) {
        await finalizeSession(session.id);
        return NextResponse.json({
          completed: true,
          reportUrl: `/reports/${session.id}`,
          resumeWarning,
        });
      }

      return NextResponse.json({
        completed: false,
        nextQuestion: toP1QuestionView(nextQ),
        resumeWarning,
      });
    }

    if (stage === "skip") {
      await admin
        .from("session_questions")
        .update({
          mark: "skipped",
          ai_mark: "skipped",
          points_earned: 0,
          marked_at: new Date().toISOString(),
        })
        .eq("id", targetQ.id);

      if (allQuestions.length >= TARGET_AI_QUESTIONS) {
        await finalizeSession(session.id);
        return NextResponse.json({
          completed: true,
          reportUrl: `/reports/${session.id}`,
        });
      }

      const { question: nextQ, resumeWarning } =
        await drawNextQuestionForSession({
          sessionId: session.id,
          domain: session.domain,
          level: session.level,
          defaultLanguage: session.code_language || "javascript",
          includeResumeCheckForUserId: session.p1_id,
        });

      if (!nextQ) {
        await finalizeSession(session.id);
        return NextResponse.json({
          completed: true,
          reportUrl: `/reports/${session.id}`,
          resumeWarning,
        });
      }

      return NextResponse.json({
        completed: false,
        nextQuestion: toP1QuestionView(nextQ),
        resumeWarning,
      });
    }

    return NextResponse.json({ error: "Invalid turn stage." }, { status: 400 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to process AI interview turn.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
