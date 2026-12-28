import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BookOpen,
  Bot,
  CheckCircle2,
  Code2,
  Lightbulb,
  Mic,
  ShieldCheck,
  SkipForward,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabaseEnv } from "@/lib/supabase/env";
import {
  finalizeSession,
  loadAuthorizedSession,
  type DbSessionQuestionRow,
} from "@/lib/interview/session-server";
import type {
  InterviewerRating,
  QuestionMark,
  ResultBand,
} from "@/types/database";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DisputeMarkButton } from "@/components/dispute-mark-button";
import {
  InterviewerCommentCard,
  RateInterviewerCard,
  SavePdfButton,
} from "@/components/report-actions";

interface ReportPageProps {
  params: Promise<{ sessionId: string }>;
}

const BAND_VARIANTS: Record<ResultBand, "destructive" | "warning" | "success"> =
  {
    "Needs work": "destructive",
    "Almost ready": "warning",
    "Interview ready": "success",
  };

const MARK_LABELS: Record<QuestionMark, string> = {
  correct: "Correct",
  partial: "Partially correct",
  wrong: "Wrong",
  skipped: "Skipped",
};

const MARK_VARIANTS: Record<
  QuestionMark,
  "success" | "warning" | "destructive" | "secondary"
> = {
  correct: "success",
  partial: "warning",
  wrong: "destructive",
  skipped: "secondary",
};

export default async function ReportPage({ params }: ReportPageProps) {
  if (!getSupabaseEnv().isConfigured) {
    return null;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { sessionId } = await params;
  const authSession = await loadAuthorizedSession(sessionId, user.id);

  if (!authSession) {
    redirect("/dashboard");
  }

  const { session, role } = authSession;

  // Never allow viewing the report (or model answers) before the interview completes.
  if (session.status === "active" || session.status === "paused_disconnect") {
    redirect(`/room/${sessionId}`);
  }

  const report = await finalizeSession(sessionId);
  const admin = createAdminClient();
  const isAiSession = session.session_mode === "ai";
  const profileIds = session.p2_id
    ? [session.p1_id, session.p2_id]
    : [session.p1_id];

  const [{ data: questionsData }, { data: profilesData }, { data: ratingData }] =
    await Promise.all([
      admin
        .from("session_questions")
        .select("*")
        .eq("session_id", sessionId)
        .order("question_order", { ascending: true }),
      admin.from("profiles").select("id, full_name").in("id", profileIds),
      !isAiSession
        ? admin
            .from("interviewer_ratings")
            .select("*")
            .eq("session_id", sessionId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

  const existingRating = (ratingData ?? null) as InterviewerRating | null;

  const questions = (questionsData ?? []) as DbSessionQuestionRow[];
  const skippedQuestions = questions.filter((q) => q.mark === "skipped");

  const p1Name =
    (profilesData ?? [])
      .find((p) => p.id === session.p1_id)
      ?.full_name?.trim() || "Interviewee (P1)";
  const p2Name = isAiSession
    ? "MockDuo AI"
    : (profilesData ?? [])
        .find((p) => p.id === session.p2_id)
        ?.full_name?.trim() || "Interviewer (P2)";

  const bandVariant = BAND_VARIANTS[report.result_band];
  const speaking = report.speaking_feedback;
  const fillerEntries = Object.entries(speaking?.filler_breakdown ?? {}).sort(
    (a, b) => b[1] - a[1],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Interview Report
            </h1>
            {isAiSession && (
              <Badge variant="default" className="gap-1">
                <Bot className="h-3.5 w-3.5" />
                AI Interview
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {session.domain} &middot; {session.level} &middot; P1: {p1Name}{" "}
            &middot; {isAiSession ? "Interviewer: MockDuo AI" : `P2: ${p2Name}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <SavePdfButton />
          <Button variant="outline" asChild>
            <Link href="/dashboard">
              <ArrowLeft className="h-4 w-4" />
              Back to Dashboard
            </Link>
          </Button>
        </div>
      </div>

      {/* Score Overview */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Readiness Score
              </p>
              <Award className="h-4 w-4 text-primary" />
            </div>
            <p className="mt-2 text-3xl font-bold">{report.readiness_score}%</p>
            <div className="mt-3">
              <Badge
                variant={
                  bandVariant === "destructive" ? "outline" : bandVariant
                }
                className={
                  bandVariant === "destructive"
                    ? "border-destructive/40 bg-destructive/10 text-destructive"
                    : ""
                }
              >
                {report.result_band}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Points Earned
              </p>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-3xl font-bold">
              {report.points_earned}{" "}
              <span className="text-base font-normal text-muted-foreground">
                / {report.points_possible}
              </span>
            </p>
            <p className="mt-3 text-xs text-muted-foreground">
              Across {report.total_questions} question(s)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Skipped Questions
              </p>
              <SkipForward className="h-4 w-4 text-muted-foreground" />
            </div>
            <p className="mt-2 text-3xl font-bold">{report.skipped_count}</p>
            <p className="mt-3 text-xs text-muted-foreground">
              {report.skipped_count === 0
                ? "Great effort — zero skipped"
                : "Review skipped items below"}
            </p>
          </CardContent>
        </Card>
      </div>

      {!report.meets_min_questions && (
        <Alert variant="warning">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Fewer than 5 questions asked</AlertTitle>
          <AlertDescription>
            This session covered {report.total_questions} question(s). MockDuo
            requires at least 5 questions for an official readiness score.
          </AlertDescription>
        </Alert>
      )}

      {/* Topics, Speaking Feedback & Personalized Study Plan */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Weak & Strong Topics + Study Plan */}
        <Card className="flex flex-col">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="h-4 w-4 text-primary" />
              Topics &amp; Personalized Study Plan
            </CardTitle>
            <CardDescription>
              Built from technical meaning covered in your answers and missed
              points.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Strong Topics
              </p>
              {report.strong_topics && report.strong_topics.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {report.strong_topics.map((t) => (
                    <Badge key={t} variant="success">
                      {t}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No topics above 70% yet — keep practicing!
                </p>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Weak Topics to Focus On
              </p>
              {report.weak_topics && report.weak_topics.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {report.weak_topics.map((t) => (
                    <Badge key={t} variant="warning">
                      {t}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-emerald-700">
                  No weak topics flagged in this session!
                </p>
              )}
            </div>

            <div className="space-y-1.5 rounded-xl border border-border bg-muted/25 p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-foreground">
                <BookOpen className="h-3.5 w-3.5 text-primary" />
                Next Study Steps
              </p>
              <p className="whitespace-pre-line text-xs leading-relaxed text-foreground sm:text-sm">
                {report.study_plan ||
                  "Revisit the model answers below and practice explaining each key point out loud."}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Speaking Feedback (Audio/Transcript ONLY — zero face/emotion/eye-contact scoring) */}
        <Card className="flex flex-col">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Mic className="h-4 w-4 text-primary" />
              Speaking &amp; Delivery Feedback
            </CardTitle>
            <CardDescription>
              Pace, filler words, and long pauses (&ge; 4s) from your spoken
              transcript.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-border bg-muted/25 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Speaking Pace
                </p>
                <p className="mt-1 text-xl font-bold">
                  {speaking?.wpm ? `${speaking.wpm}` : "—"}
                  {speaking?.wpm && (
                    <span className="ml-1 text-xs font-normal text-muted-foreground">
                      WPM
                    </span>
                  )}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {speaking?.wpm
                    ? speaking.wpm < 105
                      ? "Calm / slower"
                      : speaking.wpm > 165
                        ? "Fast — pause briefly"
                        : "Balanced pace (110–160)"
                    : `${speaking?.total_words ?? 0} words captured`}
                </p>
              </div>

              <div className="rounded-xl border border-border bg-muted/25 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Filler Words
                </p>
                <p className="mt-1 text-xl font-bold">
                  {speaking?.total_fillers ?? 0}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  um, uh, basically, etc.
                </p>
              </div>

              <div className="rounded-xl border border-border bg-muted/25 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Long Pauses
                </p>
                <p className="mt-1 text-xl font-bold">
                  {speaking?.long_pause_count ?? 0}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {speaking?.long_pause_seconds
                    ? `${speaking.long_pause_seconds}s paused (>=4s)`
                    : "Gaps >= 4s while speaking"}
                </p>
              </div>
            </div>

            {fillerEntries.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Detected Filler Breakdown
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {fillerEntries.map(([word, count]) => (
                    <Badge key={word} variant="outline" className="text-xs">
                      &ldquo;{word}&rdquo; &times; {count}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 text-xs text-emerald-950">
              <p className="flex items-center gap-1.5 font-semibold text-emerald-900">
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
                Audio &amp; Transcript Only
              </p>
              <p className="mt-1 leading-relaxed">
                Video is never stored. Faces, emotions, and eye contact are
                never analyzed or scored, and technical marks do not penalize
                English fluency or accent.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Skipped Questions Summary */}
      {skippedQuestions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Skipped Questions ({skippedQuestions.length})
            </CardTitle>
            <CardDescription>
              Revisit these topics before your next practice session.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {skippedQuestions.map((q) => (
              <div
                key={q.id}
                className="rounded-xl border border-border bg-muted/25 p-4 text-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">#{q.question_order}</Badge>
                  <Badge variant="secondary">{q.topic}</Badge>
                  <Badge variant="outline">{q.level}</Badge>
                </div>
                <p className="mt-2 font-medium text-foreground">{q.prompt}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Peer Interviewer Comment & P1 Rating */}
      {!isAiSession && (
        <div className="grid gap-4 lg:grid-cols-2">
          <InterviewerCommentCard
            sessionId={sessionId}
            role={role}
            p2Name={p2Name}
            initialComment={
              report.interviewer_comment ?? session.interviewer_comment ?? ""
            }
          />
          {role === "P1" && (
            <RateInterviewerCard
              sessionId={sessionId}
              p2Name={p2Name}
              existingRating={existingRating}
            />
          )}
        </div>
      )}

      {/* Every Question Detailed Breakdown */}
      <Card>
        <CardHeader>
          <CardTitle>Question-by-Question Review</CardTitle>
          <CardDescription>
            Your recorded answers alongside model answers, covered/missed
            points, and marks.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {questions.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No questions were asked during this session.
            </p>
          ) : (
            questions.map((q) => {
              const mark: QuestionMark = q.mark ?? "skipped";
              const variant = MARK_VARIANTS[mark];
              const aiFeedback = q.ai_feedback;
              return (
                <div
                  key={q.id}
                  className="space-y-3 rounded-xl border border-border p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">Q{q.question_order}</Badge>
                      <Badge variant="secondary">
                        {aiFeedback?.topic || q.topic}
                      </Badge>
                      <Badge variant="outline">{q.level}</Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!isAiSession && q.ai_mark && q.ai_mark !== mark && (
                        <Badge variant="outline" className="text-[11px]">
                          AI Check Suggested: {MARK_LABELS[q.ai_mark]}
                        </Badge>
                      )}
                      <Badge
                        variant={
                          variant === "destructive" ? "outline" : variant
                        }
                        className={
                          variant === "destructive"
                            ? "border-destructive/40 bg-destructive/10 text-destructive"
                            : ""
                        }
                      >
                        {MARK_LABELS[mark]}
                      </Badge>
                      <span className="text-xs font-semibold text-muted-foreground">
                        {q.points_earned} / {q.points_possible} pts
                      </span>
                    </div>
                  </div>

                  <p className="text-sm font-semibold leading-relaxed text-foreground sm:text-base">
                    {q.prompt}
                  </p>

                  {q.follow_up_prompt?.trim() && (
                    <div className="rounded-lg border border-primary/25 bg-accent/35 p-3 text-xs space-y-1">
                      <p className="font-semibold text-foreground">
                        Follow-up Asked: {q.follow_up_prompt}
                      </p>
                      <p className="text-muted-foreground">
                        <strong>{p1Name}&apos;s Follow-up Reply:</strong>{" "}
                        {q.follow_up_transcript?.trim() ||
                          "No follow-up reply recorded."}
                      </p>
                    </div>
                  )}

                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="rounded-lg border border-border bg-muted/25 p-3.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {p1Name}&apos;s Answer (Transcript)
                      </p>
                      <p className="mt-1.5 text-sm leading-relaxed text-foreground">
                        {q.p1_transcript.trim()
                          ? q.p1_transcript
                          : "No spoken transcript recorded for this question."}
                      </p>
                    </div>

                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                        Model Answer
                      </p>
                      <p className="mt-1.5 text-sm leading-relaxed text-emerald-950">
                        {q.model_answer_snapshot ||
                          "No preset model answer recorded."}
                      </p>
                    </div>
                  </div>

                  {aiFeedback && (
                    <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-foreground">
                          <Sparkles className="h-3.5 w-3.5 text-primary" />
                          AI Answer Breakdown
                        </span>
                        {!isAiSession && (
                          <span className="text-[11px] text-muted-foreground">
                            In peer interviews, P2&apos;s mark is final
                          </span>
                        )}
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <p className="font-semibold text-emerald-800">
                            Covered Points
                          </p>
                          {aiFeedback.covered_points.length > 0 ? (
                            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-foreground">
                              {aiFeedback.covered_points.map((pt, i) => (
                                <li key={`${q.id}-cov-${i}`}>{pt}</li>
                              ))}
                            </ul>
                          ) : (
                            <p className="mt-1 text-muted-foreground">
                              None noted.
                            </p>
                          )}
                        </div>

                        <div>
                          <p className="font-semibold text-amber-800">
                            Missed Points
                          </p>
                          {aiFeedback.missed_points.length > 0 ? (
                            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-foreground">
                              {aiFeedback.missed_points.map((pt, i) => (
                                <li key={`${q.id}-mis-${i}`}>{pt}</li>
                              ))}
                            </ul>
                          ) : (
                            <p className="mt-1 text-emerald-700">
                              All key points covered!
                            </p>
                          )}
                        </div>
                      </div>

                      {aiFeedback.tip && (
                        <p className="flex items-start gap-1.5 pt-1 text-foreground">
                          <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                          <span>
                            <strong>Tip:</strong> {aiFeedback.tip}
                          </span>
                        </p>
                      )}
                    </div>
                  )}

                  {(q.p1_code?.trim() || q.code_test_summary) && (
                    <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-foreground">
                          <Code2 className="h-3.5 w-3.5 text-primary" />
                          Submitted Code ({q.code_language || "code"})
                        </span>
                        {q.code_test_summary && (
                          <Badge
                            variant={
                              q.code_test_summary.totalCount > 0 &&
                              q.code_test_summary.passedCount ===
                                q.code_test_summary.totalCount
                                ? "success"
                                : "secondary"
                            }
                          >
                            {q.code_test_summary.statusLabel}
                          </Badge>
                        )}
                      </div>
                      {q.p1_code?.trim() && (
                        <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-slate-100">
                          {q.p1_code}
                        </pre>
                      )}
                    </div>
                  )}

                  {role === "P2" && q.private_note.trim() && (
                    <div className="rounded-lg border border-dashed border-border bg-muted/20 p-3 text-xs text-muted-foreground">
                      <strong>Your Private Note (P2 Only):</strong>{" "}
                      {q.private_note}
                    </div>
                  )}

                  {isAiSession && role === "P1" && (
                    <DisputeMarkButton
                      sessionId={sessionId}
                      sessionQuestionId={q.id}
                      currentMark={mark}
                      disputeStatus={q.dispute_status ?? "none"}
                      disputeReason={q.dispute_reason ?? ""}
                      disputeResolution={q.dispute_resolution ?? ""}
                    />
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
