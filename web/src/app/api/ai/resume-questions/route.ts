import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateResumeQuestions } from "@/lib/ai/openai-server";
import { loadRedactedResumeForUser } from "@/lib/interview/resume-server";
import { loadAuthorizedSession } from "@/lib/interview/session-server";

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
    } | null;

    const sessionId = body?.sessionId?.trim();
    if (!sessionId) {
      return NextResponse.json(
        { error: "Missing sessionId." },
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
    // Strictly P2-only: model answers for generated resume questions must NEVER be sent to P1.
    if (role !== "P2" || session.session_mode !== "peer") {
      return NextResponse.json(
        {
          error:
            "Only the matched interviewer (P2) can generate resume-based questions.",
        },
        { status: 403 },
      );
    }

    const resume = await loadRedactedResumeForUser(session.p1_id);
    if (!resume.hasResume && resume.skills.length === 0) {
      return NextResponse.json({
        questions: [],
        warning:
          "Candidate has not uploaded a PDF resume or listed skills yet.",
      });
    }

    if (resume.warning && !resume.redactedText && resume.skills.length === 0) {
      return NextResponse.json({
        questions: [],
        warning: resume.warning,
      });
    }

    const contextText =
      resume.redactedText ||
      `Candidate skills (resume PDF unavailable/scanned): ${resume.skills.join(", ")}`;

    const generated = await generateResumeQuestions({
      userId: user.id,
      domain: session.domain,
      level: session.level,
      redactedResumeText: contextText,
      skills: resume.skills,
      count: 3,
    });

    if (generated.length === 0) {
      return NextResponse.json({
        questions: [],
        warning:
          resume.warning ||
          "Could not generate resume questions right now (check OpenAI key or daily AI call limit).",
      });
    }

    return NextResponse.json({
      questions: generated,
      warning: resume.warning,
      redactedForAi: Boolean(resume.redactedText),
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Failed to generate resume questions.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
