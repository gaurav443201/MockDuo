"use client";

import { useCallback, useState } from "react";
import { Award, Bot, Loader2, Shield, Trophy, Users } from "lucide-react";
import {
  DOMAINS,
  type Domain,
  type LeaderboardIntervieweeEntry,
  type LeaderboardInterviewerEntry,
  type SessionMode,
} from "@/types/database";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface LeaderboardsViewProps {
  initialInterviewees: LeaderboardIntervieweeEntry[];
  initialInterviewers: LeaderboardInterviewerEntry[];
  colleges: string[];
}

export function LeaderboardsView({
  initialInterviewees,
  initialInterviewers,
  colleges: initialColleges,
}: LeaderboardsViewProps) {
  const [domain, setDomain] = useState<"All" | Domain>("All");
  const [period, setPeriod] = useState<"week" | "month">("month");
  const [college, setCollege] = useState<string>("All");
  const [mode, setMode] = useState<"All" | SessionMode>("All");

  const [interviewees, setInterviewees] =
    useState<LeaderboardIntervieweeEntry[]>(initialInterviewees);
  const [interviewers, setInterviewers] =
    useState<LeaderboardInterviewerEntry[]>(initialInterviewers);
  const [colleges, setColleges] = useState<string[]>(initialColleges);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchBoards = useCallback(
    async (next: {
      domain: "All" | Domain;
      period: "week" | "month";
      college: string;
      mode: "All" | SessionMode;
    }) => {
      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams({
          domain: next.domain,
          period: next.period,
          college: next.college,
          mode: next.mode,
        });
        const res = await fetch(`/api/leaderboards?${qs.toString()}`, {
          cache: "no-store",
        });
        const data = (await res.json().catch(() => null)) as {
          interviewees?: LeaderboardIntervieweeEntry[];
          interviewers?: LeaderboardInterviewerEntry[];
          colleges?: string[];
          error?: string;
        } | null;

        if (!res.ok || !data) {
          setError(data?.error || "Could not refresh leaderboards.");
          return;
        }

        setInterviewees(data.interviewees ?? []);
        setInterviewers(data.interviewers ?? []);
        if (data.colleges) setColleges(data.colleges);
      } catch {
        setError("Network error loading leaderboards.");
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const handleFilterChange = useCallback(
    (next: {
      domain?: "All" | Domain;
      period?: "week" | "month";
      college?: string;
      mode?: "All" | SessionMode;
    }) => {
      const updated = {
        domain: next.domain ?? domain,
        period: next.period ?? period,
        college: next.college ?? college,
        mode: next.mode ?? mode,
      };
      setDomain(updated.domain);
      setPeriod(updated.period);
      setCollege(updated.college);
      setMode(updated.mode);
      void fetchBoards(updated);
    },
    [college, domain, fetchBoards, mode, period],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight sm:text-3xl">
            <Trophy className="h-6 w-6 text-primary" />
            Leaderboards
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Same P1–P2 pair counts once per week. Users who hide their name
            appear as <strong>Anonymous Student</strong> without college.
          </p>
        </div>
        {loading && (
          <Badge variant="outline" className="w-fit gap-1.5">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Updating...
          </Badge>
        )}
      </div>

      {/* Filters Bar */}
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4 sm:p-5">
          <div className="space-y-1.5">
            <label
              htmlFor="lb-period"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Time Period
            </label>
            <div className="flex gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={period === "week" ? "default" : "outline"}
                onClick={() => handleFilterChange({ period: "week" })}
                className="flex-1"
              >
                This Week
              </Button>
              <Button
                type="button"
                size="sm"
                variant={period === "month" ? "default" : "outline"}
                onClick={() => handleFilterChange({ period: "month" })}
                className="flex-1"
              >
                This Month
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="lb-domain"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Domain
            </label>
            <select
              id="lb-domain"
              value={domain}
              onChange={(e) =>
                handleFilterChange({ domain: e.target.value as "All" | Domain })
              }
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="All">All Domains</option>
              {DOMAINS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="lb-college"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              College
            </label>
            <select
              id="lb-college"
              value={college}
              onChange={(e) => handleFilterChange({ college: e.target.value })}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="All">All Colleges</option>
              {colleges.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="lb-mode"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Interviewees Filter
            </label>
            <select
              id="lb-mode"
              value={mode}
              onChange={(e) =>
                handleFilterChange({
                  mode: e.target.value as "All" | SessionMode,
                })
              }
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="All">Human &amp; AI</option>
              <option value="peer">Human Peer Only</option>
              <option value="ai">AI Interview Only</option>
            </select>
          </div>
        </CardContent>
      </Card>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Side-by-Side Leaderboards */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Top Interviewees */}
        <Card className="flex flex-col">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Award className="h-5 w-5 text-primary" />
                Top Interviewees
              </CardTitle>
              <Badge variant="outline">Min 5 interviews</Badge>
            </div>
            <CardDescription>
              Average of last 10 qualifying scores (Medium &times; 1.25, Hard
              &times; 1.5, capped at 100).
            </CardDescription>
          </CardHeader>

          <CardContent className="flex-1 space-y-2.5">
            {interviewees.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-muted/20 p-8 text-center text-sm text-muted-foreground">
                <Bot className="mx-auto h-6 w-6 text-muted-foreground/60" />
                <p className="mt-2 font-medium text-foreground">
                  No qualifying interviewees in this filter yet
                </p>
                <p className="mt-1 text-xs">
                  Students need at least 5 qualifying sessions (&ge; 5
                  questions each) to rank here.
                </p>
              </div>
            ) : (
              interviewees.map((row) => (
                <div
                  key={row.userKey}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/15 px-3.5 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                      #{row.rank}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {row.displayName}
                        </p>
                        {row.isSelf && (
                          <Badge variant="default" className="text-[10px]">
                            You
                          </Badge>
                        )}
                        {row.isAnonymous && (
                          <Badge variant="outline" className="text-[10px]">
                            Hidden
                          </Badge>
                        )}
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {row.college || "College hidden/unlisted"} &middot;{" "}
                        {row.windowSessionsCount} interview(s)
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="text-base font-bold text-foreground">
                      {row.weightedAverage}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      raw avg {row.rawAverage}%
                    </p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Top Interviewers */}
        <Card className="flex flex-col">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Users className="h-5 w-5 text-primary" />
                Top Interviewers
              </CardTitle>
              <Badge variant="outline">Min 5 rated</Badge>
            </div>
            <CardDescription>
              60% P1 star rating + 30% agreement with AI check + 10% sessions
              done (full at 20).
            </CardDescription>
          </CardHeader>

          <CardContent className="flex-1 space-y-2.5">
            {interviewers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-muted/20 p-8 text-center text-sm text-muted-foreground">
                <Shield className="mx-auto h-6 w-6 text-muted-foreground/60" />
                <p className="mt-2 font-medium text-foreground">
                  No qualifying interviewers in this filter yet
                </p>
                <p className="mt-1 text-xs">
                  Interviewers need at least 5 rated human interviews to appear
                  on this board.
                </p>
              </div>
            ) : (
              interviewers.map((row) => (
                <div
                  key={row.userKey}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/15 px-3.5 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                      #{row.rank}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {row.displayName}
                        </p>
                        {row.isSelf && (
                          <Badge variant="default" className="text-[10px]">
                            You
                          </Badge>
                        )}
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {row.college || "College hidden/unlisted"} &middot;{" "}
                        {row.avgRating}/5&#9733; ({row.ratedSessionsCount}{" "}
                        rated) &middot; AI agree {row.aiAgreementPct}%
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="text-base font-bold text-foreground">
                      {row.compositeScore}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {row.totalSessionsCount} session(s)
                    </p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
