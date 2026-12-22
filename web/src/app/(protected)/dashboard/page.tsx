import Link from "next/link";
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  Circle,
  Code2,
  FileText,
  Globe,
  MessageSquare,
  Mic,
  UserCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { DOMAINS, type Domain, type Profile, type SessionSetup } from "@/types/database";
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
  { description: string; icon: React.ComponentType<{ className?: string }> }
> = {
  DSA: {
    description: "Arrays, trees, graphs, dynamic programming, and complexity.",
    icon: Code2,
  },
  "Web Development": {
    description: "HTTP, React, Next.js, security, databases, and performance.",
    icon: Globe,
  },
  "AI/ML": {
    description: "ML fundamentals, evaluation, Transformers, RAG, and MLOps.",
    icon: Brain,
  },
  HR: {
    description: "Behavioral STAR stories, teamwork, ownership, and tradeoffs.",
    icon: MessageSquare,
  },
};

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
        .limit(3),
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
    { label: "Full name", done: Boolean(profile?.full_name?.trim()) },
    { label: "College name", done: Boolean(profile?.college?.trim()) },
    { label: "Academic year", done: Boolean(profile?.year?.trim()) },
    { label: "At least one skill", done: Boolean(profile?.skills?.length) },
    { label: "Private PDF resume", done: Boolean(profile?.resume_path) },
  ];
  const completedCount = checklist.filter((item) => item.done).length;

  const domainCounts = DOMAINS.reduce<Record<Domain, number>>(
    (acc, domain) => {
      acc[domain] = 0;
      return acc;
    },
    { DSA: 0, "Web Development": 0, "AI/ML": 0, HR: 0 },
  );

  for (const row of questionsData ?? []) {
    if (row.domain in domainCounts) {
      domainCounts[row.domain as Domain] += 1;
    }
  }

  return (
    <div className="space-y-8">
      {/* Hero / Start Interview CTA */}
      <section className="rounded-2xl border border-border bg-card p-6 shadow-xs sm:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-2xl space-y-2">
            <Badge variant="secondary">Phase 1 Ready</Badge>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome back, {displayName}
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              Choose whether you want to practice as an Interviewee (P1) or
              Interviewer (P2), pick a domain and difficulty, test your camera
              and mic, and get ready for a session.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row md:shrink-0">
            <Button size="lg" asChild className="w-full sm:w-auto">
              <Link href="/setup">
                <Mic className="h-4 w-4" />
                Start interview
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Profile Readiness + Recent Setups */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
            <div>
              <CardTitle className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-primary" />
                Profile completeness
              </CardTitle>
              <CardDescription className="mt-1">
                {completedCount} of {checklist.length} details added
              </CardDescription>
            </div>
            <Badge variant={completedCount === checklist.length ? "success" : "warning"}>
              {completedCount === checklist.length ? "Complete" : "In progress"}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="space-y-2.5 text-sm">
              {checklist.map((item) => (
                <li key={item.label} className="flex items-center gap-2.5">
                  {item.done ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-muted-foreground/50" />
                  )}
                  <span
                    className={
                      item.done ? "text-foreground" : "text-muted-foreground"
                    }
                  >
                    {item.label}
                  </span>
                </li>
              ))}
            </ul>

            <Button variant="outline" asChild className="w-full sm:w-auto">
              <Link href="/profile">
                <FileText className="h-4 w-4" />
                {completedCount === checklist.length
                  ? "Edit profile & resume"
                  : "Complete your profile"}
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent session setups</CardTitle>
            <CardDescription>
              Your latest saved interview configurations and consent logs.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {recentSetups.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-muted/40 p-6 text-center">
                <p className="text-sm font-medium text-foreground">
                  No interview setups saved yet
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Click &ldquo;Start interview&rdquo; to pick your role, domain,
                  level, and run your camera and mic check.
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {recentSetups.map((setup) => (
                  <li
                    key={setup.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3.5 py-2.5 text-sm"
                  >
                    <div className="space-y-0.5">
                      <p className="font-medium text-foreground">
                        {setup.domain} &middot; {setup.level}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Role:{" "}
                        {setup.role === "P1"
                          ? "Interviewee (P1)"
                          : "Interviewer (P2)"}{" "}
                        &middot;{" "}
                        {new Date(setup.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <Badge variant="success">Consent recorded</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Practice Domains */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Practice domains
          </h2>
          <p className="text-sm text-muted-foreground">
            Sample bank covers Easy (10 pts), Medium (20 pts), and Hard (30
            pts). Model answers remain hidden from browsers on the server.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {DOMAINS.map((domain) => {
            const { description, icon: Icon } = DOMAIN_META[domain];
            return (
              <Card key={domain} className="flex flex-col justify-between">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                      <Icon className="h-4 w-4" />
                    </span>
                    <Badge variant="outline">
                      {domainCounts[domain]} questions
                    </Badge>
                  </div>
                  <CardTitle className="pt-3 text-base">{domain}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {description}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
