"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Flag,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import {
  DOMAINS,
  LEVELS,
  type Domain,
  type Level,
  type QuestionType,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn, formatDateTimeUtc } from "@/lib/utils";

interface AdminQuestionItem {
  id: string;
  domain: Domain;
  level: Level;
  topic: string;
  type: QuestionType;
  prompt: string;
  model_answer: string;
  hints: string[];
}

interface AdminUserItem {
  id: string;
  email: string | null;
  full_name: string;
  college: string;
  year: string;
  hide_leaderboard_name: boolean;
  is_admin: boolean;
  is_suspended: boolean;
  interviewee_count: number;
  interviewer_count: number;
  created_at: string;
}

interface AdminFlagQuestion {
  id: string;
  question_order: number;
  prompt: string;
  model_answer_snapshot: string;
  p1_transcript: string;
  mark: string | null;
  ai_mark: string | null;
}

interface AdminFlagItem {
  id: string;
  session_id: string;
  p1_name: string;
  p2_name: string;
  domain: Domain;
  level: Level;
  total_questions: number;
  two_level_gap_count: number;
  differing_count: number;
  flag_reasons: string[];
  status: "open" | "reviewed" | "dismissed";
  admin_note: string;
  created_at: string;
  questions: AdminFlagQuestion[];
}

export function AdminPanel({ currentAdminId }: { currentAdminId: string }) {
  const [tab, setTab] = useState<"flags" | "questions" | "users">("flags");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Flags state
  const [flags, setFlags] = useState<AdminFlagItem[]>([]);
  const [loadingFlags, setLoadingFlags] = useState(true);
  const [flagNotes, setFlagNotes] = useState<Record<string, string>>({});
  const [savingFlagId, setSavingFlagId] = useState<string | null>(null);

  // Questions state
  const [questions, setQuestions] = useState<AdminQuestionItem[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [qDomainFilter, setQDomainFilter] = useState<"All" | Domain>("All");
  const [qSearch, setQSearch] = useState("");
  const [newDomain, setNewDomain] = useState<Domain>("DSA");
  const [newLevel, setNewLevel] = useState<Level>("Easy");
  const [newType, setNewType] = useState<QuestionType>("spoken");
  const [newTopic, setNewTopic] = useState("");
  const [newPrompt, setNewPrompt] = useState("");
  const [newModelAnswer, setNewModelAnswer] = useState("");
  const [newHints, setNewHints] = useState("");
  const [savingQuestion, setSavingQuestion] = useState(false);

  // Users state
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [togglingUserId, setTogglingUserId] = useState<string | null>(null);

  const loadFlags = useCallback(async () => {
    setLoadingFlags(true);
    try {
      const res = await fetch("/api/admin/flags", { cache: "no-store" });
      const data = (await res.json().catch(() => null)) as {
        flags?: AdminFlagItem[];
        error?: string;
      } | null;
      if (!res.ok) throw new Error(data?.error || "Could not load flags.");
      setFlags(data?.flags ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load flags.");
    } finally {
      setLoadingFlags(false);
    }
  }, []);

  const loadQuestions = useCallback(
    async (domainOverride?: "All" | Domain) => {
      const targetDomain = domainOverride ?? qDomainFilter;
      setLoadingQuestions(true);
      try {
        const res = await fetch(
          `/api/admin/questions?domain=${encodeURIComponent(targetDomain)}`,
          { cache: "no-store" },
        );
        const data = (await res.json().catch(() => null)) as {
          questions?: AdminQuestionItem[];
          error?: string;
        } | null;
        if (!res.ok) throw new Error(data?.error || "Could not load questions.");
        setQuestions(data?.questions ?? []);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load questions.",
        );
      } finally {
        setLoadingQuestions(false);
      }
    },
    [qDomainFilter],
  );

  const loadUsers = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" });
      const data = (await res.json().catch(() => null)) as {
        users?: AdminUserItem[];
        error?: string;
      } | null;
      if (!res.ok) throw new Error(data?.error || "Could not load users.");
      setUsers(data?.users ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users.");
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/flags", { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json().catch(() => null)) as {
          flags?: AdminFlagItem[];
          error?: string;
        } | null;
        if (!res.ok) throw new Error(data?.error || "Could not load flags.");
        return data?.flags ?? [];
      })
      .then((list) => {
        if (active) setFlags(list);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load flags.");
        }
      })
      .finally(() => {
        if (active) setLoadingFlags(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleUpdateFlag(
    flagId: string,
    status: "reviewed" | "dismissed",
  ) {
    setError(null);
    setSuccess(null);
    setSavingFlagId(flagId);
    try {
      const res = await fetch("/api/admin/flags", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          flagId,
          status,
          adminNote: flagNotes[flagId] ?? "",
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        setError(data?.error || "Failed to update flag.");
        return;
      }
      setSuccess(`Flag marked as ${status}.`);
      await loadFlags();
    } finally {
      setSavingFlagId(null);
    }
  }

  async function handleCreateQuestion(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSavingQuestion(true);
    try {
      const hintsArray = newHints
        .split(/\r?\n|,/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch("/api/admin/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          domain: newDomain,
          level: newLevel,
          type: newType,
          topic: newTopic,
          prompt: newPrompt,
          modelAnswer: newModelAnswer,
          hints: hintsArray,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        setError(data?.error || "Could not create question.");
        return;
      }
      setNewTopic("");
      setNewPrompt("");
      setNewModelAnswer("");
      setNewHints("");
      setSuccess("Question added to database.");
      await loadQuestions();
    } finally {
      setSavingQuestion(false);
    }
  }

  async function handleDeleteQuestion(id: string) {
    setError(null);
    setSuccess(null);
    const res = await fetch(`/api/admin/questions?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      setError(data?.error || "Could not delete question.");
      return;
    }
    setSuccess("Question deleted.");
    await loadQuestions();
  }

  async function handleToggleUserSuspension(
    userId: string,
    nextSuspended: boolean,
  ) {
    setError(null);
    setSuccess(null);
    setTogglingUserId(userId);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, isSuspended: nextSuspended }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        setError(data?.error || "Could not update user status.");
        return;
      }
      setSuccess(nextSuspended ? "User suspended." : "User reactivated.");
      await loadUsers();
    } finally {
      setTogglingUserId(null);
    }
  }

  const filteredQuestions = questions.filter((q) => {
    const s = qSearch.trim().toLowerCase();
    if (!s) return true;
    return (
      q.topic.toLowerCase().includes(s) ||
      q.prompt.toLowerCase().includes(s)
    );
  });

  const openFlagsCount = flags.filter((f) => f.status === "open").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Admin Panel
            </h1>
            <Badge variant="default" className="gap-1">
              <ShieldCheck className="h-3.5 w-3.5" />
              Server Verified
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage mark discrepancy flags, curated question bank, and user
            moderation.
          </p>
        </div>

        <div className="flex gap-1.5 rounded-xl border border-border bg-card p-1">
          <button
            type="button"
            onClick={() => {
              setTab("flags");
              void loadFlags();
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold sm:text-sm cursor-pointer",
              tab === "flags"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted",
            )}
          >
            <Flag className="h-3.5 w-3.5" />
            Flags ({openFlagsCount} open)
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("questions");
              void loadQuestions();
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold sm:text-sm cursor-pointer",
              tab === "questions"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted",
            )}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Questions
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("users");
              void loadUsers();
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold sm:text-sm cursor-pointer",
              tab === "users"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted",
            )}
          >
            <Users className="h-3.5 w-3.5" />
            Users
          </button>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {success && (
        <Alert variant="success">
          <CheckCircle2 className="h-4 w-4" />
          <AlertDescription>{success}</AlertDescription>
        </Alert>
      )}

      {/* TAB 1: FLAGS */}
      {tab === "flags" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Mark Discrepancy Flags (Admin Review Only)
            </CardTitle>
            <CardDescription>
              Sessions are flagged automatically when &ge; 2 answers have a
              2-level gap (correct vs wrong/skipped) or &gt; 50% of marks
              differ from AI. Flags apply zero automatic penalty.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loadingFlags ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
              </div>
            ) : flags.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                No mark discrepancy flags have been triggered yet.
              </p>
            ) : (
              flags.map((flag) => (
                <div
                  key={flag.id}
                  className="space-y-3 rounded-xl border border-border p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          flag.status === "open"
                            ? "warning"
                            : flag.status === "reviewed"
                              ? "success"
                              : "secondary"
                        }
                      >
                        {flag.status}
                      </Badge>
                      <Badge variant="outline">{flag.domain}</Badge>
                      <Badge variant="secondary">{flag.level}</Badge>
                      <span className="text-xs text-muted-foreground">
                        P2: <strong>{flag.p2_name}</strong> &middot; P1:{" "}
                        <strong>{flag.p1_name}</strong>
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {formatDateTimeUtc(flag.created_at)}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {flag.flag_reasons.map((reason, idx) => (
                      <Badge
                        key={`${flag.id}-r-${idx}`}
                        variant="outline"
                        className="border-amber-300 bg-amber-50 text-amber-900"
                      >
                        {reason}
                      </Badge>
                    ))}
                  </div>

                  {flag.questions.length > 0 && (
                    <details className="rounded-lg border border-border bg-muted/20 p-3 text-xs">
                      <summary className="cursor-pointer font-semibold text-primary">
                        Inspect {flag.questions.length} question(s): P2 Mark vs
                        AI Mark
                      </summary>
                      <div className="mt-3 space-y-2.5">
                        {flag.questions.map((q) => (
                          <div
                            key={q.id}
                            className="rounded-lg border border-border bg-background p-2.5 space-y-1"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold">
                                Q{q.question_order}: {q.prompt}
                              </span>
                              <div className="flex gap-1.5">
                                <Badge variant="outline">
                                  P2: {q.mark || "skipped"}
                                </Badge>
                                <Badge variant="secondary">
                                  AI: {q.ai_mark || "—"}
                                </Badge>
                              </div>
                            </div>
                            <p className="text-muted-foreground">
                              <strong>P1 Transcript:</strong>{" "}
                              {q.p1_transcript || "(empty)"}
                            </p>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <Input
                      placeholder="Optional admin review note..."
                      value={flagNotes[flag.id] ?? flag.admin_note ?? ""}
                      onChange={(e) =>
                        setFlagNotes((prev) => ({
                          ...prev,
                          [flag.id]: e.target.value,
                        }))
                      }
                      className="flex-1"
                    />
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={savingFlagId === flag.id}
                        onClick={() => handleUpdateFlag(flag.id, "reviewed")}
                      >
                        Mark Reviewed
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={savingFlagId === flag.id}
                        onClick={() => handleUpdateFlag(flag.id, "dismissed")}
                      >
                        Dismiss
                      </Button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 2: QUESTIONS */}
      {tab === "questions" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Add New Question</CardTitle>
              <CardDescription>
                Prompt goes to `questions`; model answer and hints go into
                server-only `question_secrets`.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateQuestion} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="space-y-1">
                    <Label>Domain</Label>
                    <select
                      value={newDomain}
                      onChange={(e) => setNewDomain(e.target.value as Domain)}
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    >
                      {DOMAINS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Level</Label>
                    <select
                      value={newLevel}
                      onChange={(e) => setNewLevel(e.target.value as Level)}
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    >
                      {LEVELS.map((l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Type</Label>
                    <select
                      value={newType}
                      onChange={(e) =>
                        setNewType(e.target.value as QuestionType)
                      }
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    >
                      <option value="spoken">Spoken</option>
                      <option value="code">Coding</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Topic</Label>
                    <Input
                      value={newTopic}
                      onChange={(e) => setNewTopic(e.target.value)}
                      placeholder="e.g., Dynamic Programming"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label>Question Prompt</Label>
                  <textarea
                    rows={2}
                    value={newPrompt}
                    onChange={(e) => setNewPrompt(e.target.value)}
                    placeholder="Enter question text..."
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <Label>Model Answer (Server Only)</Label>
                  <textarea
                    rows={3}
                    value={newModelAnswer}
                    onChange={(e) => setNewModelAnswer(e.target.value)}
                    placeholder="Reference answer used by P2 & AI Check..."
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <Label>Hints (comma or newline separated)</Label>
                  <Input
                    value={newHints}
                    onChange={(e) => setNewHints(e.target.value)}
                    placeholder="Hint 1, Hint 2"
                  />
                </div>

                <Button type="submit" disabled={savingQuestion}>
                  {savingQuestion ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  Add Question
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base">
                  Question Bank ({filteredQuestions.length})
                </CardTitle>
                <div className="flex flex-wrap gap-2">
                  <Input
                    placeholder="Filter topic or prompt..."
                    value={qSearch}
                    onChange={(e) => setQSearch(e.target.value)}
                    className="w-52"
                  />
                  <select
                    value={qDomainFilter}
                    onChange={(e) => {
                      const nextDomain = e.target.value as "All" | Domain;
                      setQDomainFilter(nextDomain);
                      void loadQuestions(nextDomain);
                    }}
                    className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="All">All Domains</option>
                    {DOMAINS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </CardHeader>
            <CardContent className="max-h-[560px] space-y-3 overflow-y-auto">
              {loadingQuestions ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                </div>
              ) : (
                filteredQuestions.map((q) => (
                  <div
                    key={q.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-border p-3.5 sm:flex-row sm:items-start"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline">{q.domain}</Badge>
                        <Badge variant="secondary">{q.level}</Badge>
                        <Badge variant="outline">{q.topic}</Badge>
                        {q.type === "code" && <Badge>Code</Badge>}
                      </div>
                      <p className="text-sm font-medium text-foreground">
                        {q.prompt}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        <strong>Model Answer:</strong> {q.model_answer}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteQuestion(q.id)}
                      className="shrink-0 text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: USERS */}
      {tab === "users" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Registered Students ({users.length})
            </CardTitle>
            <CardDescription>
              Moderate accounts or inspect activity counts. Suspension takes
              effect immediately on protected routes.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {loadingUsers ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
              </div>
            ) : (
              users.map((u) => (
                <div
                  key={u.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-border p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">
                        {u.full_name || "Unnamed User"}
                      </span>
                      {u.is_admin && <Badge variant="default">Admin</Badge>}
                      {u.is_suspended && (
                        <Badge
                          variant="outline"
                          className="border-destructive/40 bg-destructive/10 text-destructive"
                        >
                          Suspended
                        </Badge>
                      )}
                      {u.hide_leaderboard_name && (
                        <Badge variant="secondary">Hidden Name</Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {u.email || "No email"} &middot;{" "}
                      {u.college || "No college"} &middot;{" "}
                      {u.interviewee_count} as P1 &middot; {u.interviewer_count}{" "}
                      as P2
                    </p>
                  </div>

                  {u.id !== currentAdminId && (
                    <Button
                      type="button"
                      size="sm"
                      variant={u.is_suspended ? "outline" : "destructive"}
                      disabled={togglingUserId === u.id}
                      onClick={() =>
                        handleToggleUserSuspension(u.id, !u.is_suspended)
                      }
                    >
                      {u.is_suspended ? "Reactivate" : "Suspend User"}
                    </Button>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
