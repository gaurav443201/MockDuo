"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Bot,
  Clock,
  Loader2,
  Sparkles,
  Users,
  XCircle,
} from "lucide-react";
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

interface WaitingRoomProps {
  queueId: string;
  role: "P1" | "P2";
  domain: string;
  level: string;
}

export function WaitingRoom({
  queueId,
  role,
  domain,
  level,
}: WaitingRoomProps) {
  const router = useRouter();
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [oppositeCount, setOppositeCount] = useState(0);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [startingAi, setStartingAi] = useState(false);
  const [aiUsage, setAiUsage] = useState<{
    sessionsUsed: number;
    sessionLimit: number;
    openAiConfigured: boolean;
  } | null>(null);
  const [cancelling, setCancelling] = useState(false);

  // Elapsed wait timer (counts up every second)
  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Load daily AI quota for P1
  useEffect(() => {
    if (role !== "P1") return;
    let active = true;
    async function loadUsage() {
      try {
        const res = await fetch("/api/ai/usage", { cache: "no-store" });
        const data = (await res.json().catch(() => null)) as {
          sessionsUsed?: number;
          sessionLimit?: number;
          openAiConfigured?: boolean;
        } | null;
        if (active && res.ok && data) {
          setAiUsage({
            sessionsUsed: data.sessionsUsed ?? 0,
            sessionLimit: data.sessionLimit ?? 3,
            openAiConfigured: Boolean(data.openAiConfigured),
          });
        }
      } catch {
        // Ignore transient usage fetch error
      }
    }
    void loadUsage();
    return () => {
      active = false;
    };
  }, [role]);

  // Poll atomic matcher every 2.5 seconds
  useEffect(() => {
    if (!queueId || startingAi) return;
    let active = true;

    async function pollMatch() {
      try {
        const res = await fetch(
          `/api/queue?queueId=${encodeURIComponent(queueId)}`,
          { cache: "no-store" },
        );
        const data = (await res.json().catch(() => null)) as {
          matched?: boolean;
          status?: string;
          sessionId?: string;
          waitingOppositeCount?: number;
          error?: string;
        } | null;

        if (!active || !res.ok || !data) return;

        if (data.matched && data.sessionId) {
          router.replace(`/room/${data.sessionId}`);
          return;
        }

        if (data.status === "cancelled" || data.status === "not_found") {
          setStatusError(
            "You left the queue. Return to Setup to join a new match.",
          );
          return;
        }

        setOppositeCount(data.waitingOppositeCount ?? 0);
      } catch {
        // Transient network hiccup; next poll will retry.
      }
    }

    void pollMatch();
    const interval = setInterval(pollMatch, 2500);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [queueId, router, startingAi]);

  async function handleStartAiInterview() {
    setAiError(null);
    setStartingAi(true);
    try {
      const res = await fetch("/api/ai/session/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ queueId, domain, level }),
      });

      const data = (await res.json().catch(() => null)) as {
        sessionId?: string;
        error?: string;
        sessionsUsed?: number;
        sessionLimit?: number;
      } | null;

      if (!res.ok || !data?.sessionId) {
        if (typeof data?.sessionsUsed === "number") {
          setAiUsage((prev) => ({
            sessionsUsed: data.sessionsUsed ?? prev?.sessionsUsed ?? 3,
            sessionLimit: data.sessionLimit ?? prev?.sessionLimit ?? 3,
            openAiConfigured: prev?.openAiConfigured ?? true,
          }));
        }
        setAiError(data?.error || "Could not start AI interview right now.");
        setStartingAi(false);
        return;
      }

      router.replace(`/room/${data.sessionId}`);
    } catch {
      setAiError("Network error while starting AI interview.");
      setStartingAi(false);
    }
  }

  async function handleCancel() {
    setCancelling(true);
    try {
      await fetch(`/api/queue?queueId=${encodeURIComponent(queueId)}`, {
        method: "DELETE",
      });
      router.push("/setup");
    } finally {
      setCancelling(false);
    }
  }

  const remainingToAiOffer = Math.max(0, 60 - elapsedSeconds);
  const sixtySecondsReached = elapsedSeconds >= 60;
  const mins = String(Math.floor(elapsedSeconds / 60)).padStart(2, "0");
  const secs = String(elapsedSeconds % 60).padStart(2, "0");
  const aiSessionsRemaining = aiUsage
    ? Math.max(0, aiUsage.sessionLimit - aiUsage.sessionsUsed)
    : null;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="default">
              {role === "P1" ? "Interviewee (P1)" : "Interviewer (P2)"}
            </Badge>
            <div className="flex items-center gap-2">
              <Badge variant="outline">{domain}</Badge>
              <Badge variant="secondary">{level}</Badge>
            </div>
          </div>
          <CardTitle className="pt-2 text-2xl">
            Looking for your{" "}
            {role === "P1" ? "Interviewer (P2)" : "Interviewee (P1)"}
          </CardTitle>
          <CardDescription>
            Keep this tab open. We pair the longest-waiting P1 and P2 in{" "}
            <strong>{domain}</strong> ({level}) automatically.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          {statusError && (
            <Alert variant="warning">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{statusError}</AlertDescription>
            </Alert>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-muted/30 p-4">
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                <Clock className="h-3.5 w-3.5 text-primary" />
                Time in queue
              </div>
              <p className="mt-2 font-mono text-3xl font-bold tracking-tight">
                {mins}:{secs}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {role === "P1"
                  ? sixtySecondsReached
                    ? "60 seconds reached — switch to AI anytime below"
                    : `60s peer wait check in ${remainingToAiOffer}s (or start AI now)`
                  : "Waiting for an interviewee in this slot"}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-4">
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                <Users className="h-3.5 w-3.5 text-primary" />
                Matching status
              </div>
              <div className="mt-2 flex items-center gap-2">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                <span className="text-base font-semibold">Searching...</span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {oppositeCount === 0
                  ? `No ${role === "P1" ? "P2 interviewers" : "P1 interviewees"} waiting in this slot right now`
                  : `${oppositeCount} matching peer(s) in queue`}
              </p>
            </div>
          </div>

          {/* Instant / 60-second AI Interview option for P1 */}
          {role === "P1" && (
            <div
              className={`space-y-3 rounded-xl border p-4 transition-colors ${
                sixtySecondsReached
                  ? "border-primary/50 bg-accent/70 shadow-xs"
                  : "border-primary/25 bg-accent/40"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bot className="h-5 w-5 text-primary" />
                  <span className="font-semibold text-foreground">
                    {sixtySecondsReached
                      ? "No interviewer matched yet — start your AI Interview"
                      : "Want to practice right away? Start AI Interview"}
                  </span>
                </div>
                {aiUsage && (
                  <Badge
                    variant={
                      aiSessionsRemaining === 0 ? "warning" : "success"
                    }
                  >
                    {aiSessionsRemaining}/{aiUsage.sessionLimit} AI left today
                  </Badge>
                )}
              </div>

              <p className="text-xs leading-relaxed text-muted-foreground">
                MockDuo AI reads each question aloud, listens to your spoken
                answer, asks one targeted follow-up, evaluates meaning (not
                English fluency or accent), and prepares a full study report.
              </p>

              {aiError && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Cannot start AI Interview</AlertTitle>
                  <AlertDescription>{aiError}</AlertDescription>
                </Alert>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={handleStartAiInterview}
                  disabled={startingAi || aiSessionsRemaining === 0}
                >
                  {startingAi ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  {startingAi ? "Starting AI Interview..." : "Start AI Interview"}
                </Button>
                <span className="text-[11px] text-muted-foreground">
                  Limit: {aiUsage?.sessionLimit ?? 3} AI interviews/day (active
                  interviews always finish safely).
                </span>
              </div>
            </div>
          )}

          <div className="flex flex-col-reverse gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="outline"
              onClick={handleCancel}
              disabled={cancelling || startingAi}
            >
              <XCircle className="h-4 w-4" />
              {cancelling ? "Leaving queue..." : "Cancel & return to Setup"}
            </Button>
            <Button variant="ghost" asChild>
              <Link href="/dashboard">Back to Dashboard</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
