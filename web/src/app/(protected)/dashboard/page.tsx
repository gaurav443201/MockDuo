import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Brain,
  Camera,
  CheckCircle2,
  Circle,
  Code2,
  FileText,
  Globe,
  GraduationCap,
  Layers,
  MessageSquare,
  Mic,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import {
  DOMAINS,
  type Domain,
  type Level,
  type Profile,
  type SessionSetup,
} from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const DOMAIN_META: Record<
  Domain,
  {
    description: string;
    accent: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  DSA: {
    description: "Arrays, trees, graphs, dynamic programming, and complexity.",
    accent: "bg-indigo-50 text-indigo-600 border-indigo-200",
    icon: Code2,
  },
  "Web Development": {
    description: "HTTP, React, Next.js, security, databases, and performance.",
    accent: "bg-sky-50 text-sky-600 border-sky-200",
    icon: Globe,
  },
  "AI/ML": {
    description: "ML fundamentals, evaluation, Transformers, RAG, and MLOps.",
    accent: "bg-violet-50 text-violet-600 border-violet-200",
    icon: Brain,
  },
  HR: {
    description: "Behavioral STAR stories, teamwork, ownership, and tradeoffs.",
    accent: "bg-emerald-50 text-emerald-600 border-emerald-200",
    icon: MessageSquare,
  },
};

type DomainLevelCounts = Record<Domain, Record<Level, number>>;

export default async function DashboardPage() {
  if (!getSupabaseEnv().isConfigured) {
    return null;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const [{ data: profileData }, { data: setupsData }, { data: questionsData }] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase
        .from("session_setups")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(5),
      supabase.from("questions").select("domain, level"),
    ]);

  const profile = profileData as Profile | null;
  const recentSetups = (setupsData ?? []) as SessionSetup[];

  const displayName =
    profile?.full_name?.trim() ||
    (typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : "") ||
    user.email?.split("@")[0] ||
    "there";

  const checklist = [
    { label: "Full name added", done: Boolean(profile?.full_name?.trim()) },
    { label: "College or university", done: Boolean(profile?.college?.trim()) },
    { label: "Academic year / status", done: Boolean(profile?.year?.trim()) },
    { label: "Skills added", done: Boolean(profile?.skills?.length) },
    { label: "Private PDF resume", done: Boolean(profile?.resume_path) },
  ];
  const completedCount = checklist.filter((item) => item.done).length;
  const completionPct = Math.round((completedCount / checklist.length) * 100);

  const counts: DomainLevelCounts = {
    DSA: { Easy: 0, Medium: 0, Hard: 0 },
    "Web Development": { Easy: 0, Medium: 0, Hard: 0 },
    "AI/ML": { Easy: 0, Medium: 0, Hard: 0 },
    HR: { Easy: 0, Medium: 0, Hard: 0 },
  };

  let totalQuestions = 0;
  for (const row of questionsData ?? []) {
    const d = row.domain as Domain;
    const l = row.level as Level;
    if (d in counts && l in counts[d]) {
      counts[d][l] += 1;
      totalQuestions += 1;
    }
  }

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="bg-hero-grid overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-7">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default">Phase 1 · Workspace</Badge>
              {profile?.college && (
                <Badge variant="outline" className="bg-card">
                  <GraduationCap className="h-3.5 w-3.5 text-primary" />
                  {profile.college}
                  {profile.year ? ` · ${profile.year}` : ""}
                </Badge>
              )}
            </div>

            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome back, {displayName}
            </h1>

            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              Pick whether you want to practice as an{" "}
              <strong className="font-medium text-foreground">
                Interviewee (P1)
              </strong>{" "}
              or{" "}
              <strong className="font-medium text-foreground">
                Interviewer (P2)
              </strong>
              , test your camera and microphone, and lock in your session setup.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row lg:shrink-0">
            <Button size="lg" asChild className="shadow-sm">
              <Link href="/setup">
                <Mic className="h-4 w-4" />
                Start interview
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild className="bg-card">
              <Link href="/profile">
                <FileText className="h-4 w-4" />
                Edit profile
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Quick Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="flex h-full flex-col">
          <CardContent className="flex flex-1 flex-col justify-between gap-3 p-5 sm:p-6">
            <div>
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Profile readiness
                </p>
                <UserCheck className="h-4 w-4 text-primary" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold">{completionPct}%</span>
                <span className="text-xs text-muted-foreground">
                  ({completedCount}/{checklist.length} items)
                </span>
              </div>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${completionPct}%` }}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="flex h-full flex-col">
          <CardContent className="flex flex-1 flex-col justify-between gap-3 p-5 sm:p-6">
            <div>
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Question bank
                </p>
                <BookOpen className="h-4 w-4 text-primary" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold">{totalQuestions}</span>
                <span className="text-xs text-muted-foreground">
                  prompts across {DOMAINS.length} domains
                </span>
              </div>
            </div>
            <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              Model answers hidden from browser
            </p>
          </CardContent>
        </Card>

        <Card className="flex h-full flex-col">
          <CardContent className="flex flex-1 flex-col justify-between gap-3 p-5 sm:p-6">
            <div>
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Saved setups
                </p>
                <Layers className="h-4 w-4 text-primary" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold">{recentSetups.length}</span>
                <span className="text-xs text-muted-foreground">
                  recent configurations
                </span>
              </div>
            </div>
            <p className="truncate text-xs text-muted-foreground">
              {recentSetups[0]
                ? `Latest: ${recentSetups[0].domain} (${recentSetups[0].level})`
                : "Run your first setup to test devices"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Checklist + Recent Setups */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="flex h-full flex-col">
          <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
            <div>
              <CardTitle>Student profile checklist</CardTitle>
              <CardDescription className="mt-1">
                Complete your profile so matched interviewers can view your
                skills and resume in Phase 2.
              </CardDescription>
            </div>
            <Badge
              variant={
                completedCount === checklist.length ? "success" : "warning"
              }
            >
              {completedCount === checklist.length
                ? "All set"
                : `${checklist.length - completedCount} left`}
            </Badge>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-between gap-4">
            <ul className="divide-y divide-border rounded-xl border border-border bg-muted/20">
              {checklist.map((item) => (
                <li
                  key={item.label}
                  className="flex items-center justify-between px-4 py-2.5 text-sm"
                >
                  <span className="flex items-center gap-2.5">
                    {item.done ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0 text-muted-foreground/45" />
                    )}
                    <span
                      className={
                        item.done
                          ? "font-medium text-foreground"
                          : "text-muted-foreground"
                      }
                    >
                      {item.label}
                    </span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {item.done ? "Done" : "Pending"}
                  </span>
                </li>
              ))}
            </ul>

            <Button variant="outline" asChild className="w-full sm:w-fit">
              <Link href="/profile">
                <FileText className="h-4 w-4" />
                {completedCount === checklist.length
                  ? "Manage profile & resume"
                  : "Complete profile now"}
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="flex h-full flex-col">
          <CardHeader>
            <CardTitle>Recent interview setups</CardTitle>
            <CardDescription>
              Saved role, domain, device test status, and consent history.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col">
            {recentSetups.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/30 px-6 py-8 text-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-accent-foreground">
                  <Mic className="h-5 w-5" />
                </span>
                <p className="mt-3 text-sm font-semibold text-foreground">
                  No setups saved yet
                </p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
                  Head to the Setup page to choose your role, domain, and
                  test your camera and microphone.
                </p>
                <Button size="sm" asChild className="mt-4">
                  <Link href="/setup">Open Setup</Link>
                </Button>
              </div>
            ) : (
              <ul className="space-y-3">
                {recentSetups.slice(0, 4).map((setup) => (
                  <li
                    key={setup.id}
                    className="flex flex-col justify-between gap-2.5 rounded-xl border border-border bg-muted/15 px-4 py-3 text-sm sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">
                          {setup.role === "P1"
                            ? "Interviewee (P1)"
                            : "Interviewer (P2)"}
                        </Badge>
                        <span className="font-semibold text-foreground">
                          {setup.domain}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          &middot; {setup.level}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {new Date(setup.created_at).toLocaleString()}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={setup.camera_checked ? "success" : "outline"}
                        className="text-[11px]"
                      >
                        <Camera className="h-3 w-3" />
                        {setup.camera_checked ? "Cam OK" : "Cam skipped"}
                      </Badge>
                      <Badge
                        variant={setup.mic_checked ? "success" : "outline"}
                        className="text-[11px]"
                      >
                        <Mic className="h-3 w-3" />
                        {setup.mic_checked ? "Mic OK" : "Mic skipped"}
                      </Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Practice Domains Grid */}
      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-xl font-bold tracking-tight">
              Choose a practice domain
            </h2>
            <p className="text-sm text-muted-foreground">
              Click any track below to jump directly into Setup with that domain
              pre-selected.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {DOMAINS.map((domain) => {
            const { description, accent, icon: Icon } = DOMAIN_META[domain];
            const domainCount = counts[domain];
            const totalForDomain =
              domainCount.Easy + domainCount.Medium + domainCount.Hard;

            return (
              <Card
                key={domain}
                className="flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:shadow-sm"
              >
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-xl border ${accent}`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <Badge variant="outline">{totalForDomain} questions</Badge>
                  </div>
                  <CardTitle className="pt-3 text-base">{domain}</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {description}
                    </p>
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      <span className="rounded-md bg-muted px-2 py-0.5 font-medium text-muted-foreground">
                        {domainCount.Easy} Easy
                      </span>
                      <span className="rounded-md bg-muted px-2 py-0.5 font-medium text-muted-foreground">
                        {domainCount.Medium} Med
                      </span>
                      <span className="rounded-md bg-muted px-2 py-0.5 font-medium text-muted-foreground">
                        {domainCount.Hard} Hard
                      </span>
                    </div>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    asChild
                    className="w-full justify-between"
                  >
                    <Link
                      href={`/setup?domain=${encodeURIComponent(domain)}`}
                    >
                      <span>Select {domain}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
