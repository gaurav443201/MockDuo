import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  Award,
  Brain,
  CheckCircle2,
  Clock,
  Code2,
  FileText,
  Globe,
  Lock,
  MessageSquare,
  Mic,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  Video,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SupabaseConfigBanner } from "@/components/supabase-config-banner";

export const dynamic = "force-dynamic";

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Build your student profile",
    description:
      "Add your college, graduation year, skills, and upload your PDF resume to private storage.",
    icon: FileText,
  },
  {
    step: "02",
    title: "Pick role, domain & level",
    description:
      "Choose Interviewee (P1) or Interviewer (P2) per session across DSA, Web Dev, AI/ML, or HR.",
    icon: UserCheck,
  },
  {
    step: "03",
    title: "Test mic & camera locally",
    description:
      "Verify your webcam preview and live mic input meter, then confirm transcription consent.",
    icon: Video,
  },
  {
    step: "04",
    title: "Practise & review readiness",
    description:
      "Practice face-to-face with peers or AI (coming in Phases 2–3) with topic-level scoring.",
    icon: Award,
  },
];

const DOMAIN_CARDS = [
  {
    name: "DSA",
    subtitle: "30 curated prompts",
    topics: "Arrays, Trees, Graphs, Dynamic Programming, Heaps",
    accent: "bg-indigo-50 text-indigo-600 border-indigo-200",
    icon: Code2,
  },
  {
    name: "Web Development",
    subtitle: "30 curated prompts",
    topics: "HTTP, React, Next.js, Security, Postgres, Performance",
    accent: "bg-sky-50 text-sky-600 border-sky-200",
    icon: Globe,
  },
  {
    name: "AI / ML",
    subtitle: "30 curated prompts",
    topics: "ML Basics, Evaluation, Transformers, RAG, Production ML",
    accent: "bg-violet-50 text-violet-600 border-violet-200",
    icon: Brain,
  },
  {
    name: "HR & Behavioral",
    subtitle: "30 curated prompts",
    topics: "STAR Stories, Ownership, Conflict, Ambiguity, Ethics",
    accent: "bg-emerald-50 text-emerald-600 border-emerald-200",
    icon: MessageSquare,
  },
];

export default async function HomePage() {
  const { isConfigured } = getSupabaseEnv();

  if (isConfigured) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      redirect("/dashboard");
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-border/80 bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 font-bold">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="text-lg tracking-tight">MockDuo</span>
          </Link>

          <nav
            className="hidden items-center gap-6 text-sm font-medium text-muted-foreground md:flex"
            aria-label="Landing sections"
          >
            <a href="#how-it-works" className="hover:text-foreground transition-colors">
              How it works
            </a>
            <a href="#domains" className="hover:text-foreground transition-colors">
              Domains
            </a>
            <a href="#scoring" className="hover:text-foreground transition-colors">
              Scoring &amp; Privacy
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link href="/login">Log in</Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/signup">
                Get started
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        {!isConfigured && (
          <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
            <SupabaseConfigBanner />
          </div>
        )}

        {/* Hero Section */}
        <section className="bg-hero-grid border-b border-border/70">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:py-16">
            <div className="grid items-center gap-10 lg:grid-cols-12">
              <div className="space-y-6 text-center lg:col-span-6 lg:text-left">
                <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-foreground">
                  <Users className="h-3.5 w-3.5" />
                  Built for college students &amp; freshers (18+)
                </div>

                <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-5xl sm:leading-[1.12]">
                  Practice realistic mock interviews{" "}
                  <span className="text-primary">face-to-face</span> or with AI
                </h1>

                <p className="mx-auto max-w-xl text-base leading-relaxed text-muted-foreground lg:mx-0 sm:text-lg">
                  One account lets you practice as both{" "}
                  <strong className="font-semibold text-foreground">
                    Interviewee (P1)
                  </strong>{" "}
                  and{" "}
                  <strong className="font-semibold text-foreground">
                    Interviewer (P2)
                  </strong>
                  . Prepare across DSA, Web Development, AI/ML, and HR with
                  private resumes and server-protected model answers.
                </p>

                <div className="flex flex-col justify-center gap-3 pt-1 sm:flex-row lg:justify-start">
                  <Button size="lg" asChild className="shadow-sm">
                    <Link href="/signup">
                      Create free account
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                  <Button size="lg" variant="outline" asChild className="bg-card">
                    <Link href="/login">Log in to Dashboard</Link>
                  </Button>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pt-2 text-xs text-muted-foreground lg:justify-start">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    120 curated questions
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Private PDF resume vault
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Row Level Security enabled
                  </span>
                </div>
              </div>

              {/* Product Preview Card */}
              <div className="lg:col-span-6">
                <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-lg">
                  <div className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                      <span className="ml-2 text-xs font-medium text-muted-foreground">
                        Session Setup &amp; Room Preview
                      </span>
                    </div>
                    <Badge variant="success" className="text-[11px]">
                      <Lock className="h-3 w-3" />
                      Model answers hidden
                    </Badge>
                  </div>

                  <div className="space-y-4 p-5">
                    {/* Role Switcher Mock */}
                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/60 p-1.5">
                      <div className="rounded-lg bg-card px-3 py-2 text-center shadow-2xs">
                        <p className="text-xs font-semibold text-foreground">
                          Interviewee (P1)
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Answers &amp; gets report
                        </p>
                      </div>
                      <div className="rounded-lg px-3 py-2 text-center">
                        <p className="text-xs font-semibold text-muted-foreground">
                          Interviewer (P2)
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Asks &amp; grades replies
                        </p>
                      </div>
                    </div>

                    {/* Question Preview */}
                    <div className="rounded-xl border border-border bg-background p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="default">DSA</Badge>
                          <Badge variant="outline">Medium · 20 pts</Badge>
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <Clock className="h-3.5 w-3.5" />
                          60s match or AI
                        </span>
                      </div>
                      <p className="mt-3 text-sm font-medium leading-relaxed text-foreground">
                        &ldquo;How do you design an LRU Cache supporting O(1)
                        get and put operations?&rdquo;
                      </p>
                      <div className="mt-3 flex items-center justify-between rounded-lg border border-dashed border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                          Model answer protected by RLS on server
                        </span>
                        <span className="font-medium text-primary">Phase 1 Live</span>
                      </div>
                    </div>

                    {/* Camera/Mic Status Strip */}
                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="rounded-lg border border-border bg-card px-2.5 py-2">
                        <Video className="mx-auto h-4 w-4 text-primary" />
                        <p className="mt-1 font-medium">Cam Test</p>
                      </div>
                      <div className="rounded-lg border border-border bg-card px-2.5 py-2">
                        <Mic className="mx-auto h-4 w-4 text-emerald-600" />
                        <p className="mt-1 font-medium">Live Mic Meter</p>
                      </div>
                      <div className="rounded-lg border border-border bg-card px-2.5 py-2">
                        <FileText className="mx-auto h-4 w-4 text-primary" />
                        <p className="mt-1 font-medium">Private PDF</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <div className="max-w-2xl">
            <Badge variant="secondary">Workflow</Badge>
            <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
              From sign-up to interview readiness in four clear steps
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
              Phase 1 gets your account, private resume, device test, and
              question bank ready before live matching launches in Phase 2.
            </p>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map(({ step, title, description, icon: Icon }) => (
              <Card
                key={step}
                className="relative flex h-full flex-col overflow-hidden transition-shadow hover:shadow-sm"
              >
                <CardContent className="flex flex-1 flex-col p-6">
                  <div className="flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="text-xs font-bold tracking-wider text-muted-foreground/70">
                      STEP {step}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    {description}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Domains */}
        <section id="domains" className="border-y border-border bg-card/60">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <Badge variant="secondary">Question Bank</Badge>
                <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
                  Four core tracks with 30 questions each
                </h2>
                <p className="mt-2 text-sm text-muted-foreground sm:text-base">
                  10 Easy, 10 Medium, and 10 Hard questions per domain — 120
                  total curated for campus placements and fresher roles.
                </p>
              </div>
              <Button variant="outline" asChild>
                <Link href="/signup">
                  Explore after sign-up
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {DOMAIN_CARDS.map(({ name, subtitle, topics, accent, icon: Icon }) => (
                <Card
                  key={name}
                  className="flex h-full flex-col transition-all hover:-translate-y-0.5 hover:shadow-sm"
                >
                  <CardContent className="flex flex-1 flex-col p-6">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-xl border ${accent}`}
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                      <Badge variant="outline">{subtitle}</Badge>
                    </div>
                    <h3 className="mt-4 text-base font-semibold">{name}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                      {topics}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Scoring & Privacy */}
        <section id="scoring" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardContent className="p-6 sm:p-8">
                <Badge variant="secondary">Transparent Scoring</Badge>
                <h3 className="mt-3 text-xl font-bold tracking-tight">
                  Weighted points &amp; readiness bands
                </h3>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  Every question has clear stakes. Partial credit earns half;
                  skipped or wrong answers earn 0.
                </p>

                <div className="mt-5 grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl border border-border bg-muted/30 p-3">
                    <p className="text-xs font-medium text-muted-foreground">Easy</p>
                    <p className="mt-1 text-lg font-bold text-foreground">10 pts</p>
                  </div>
                  <div className="rounded-xl border border-border bg-muted/30 p-3">
                    <p className="text-xs font-medium text-muted-foreground">Medium</p>
                    <p className="mt-1 text-lg font-bold text-foreground">20 pts</p>
                  </div>
                  <div className="rounded-xl border border-border bg-muted/30 p-3">
                    <p className="text-xs font-medium text-muted-foreground">Hard</p>
                    <p className="mt-1 text-lg font-bold text-foreground">30 pts</p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 text-xs">
                  <Badge variant="outline">Below 50%: Needs work</Badge>
                  <Badge variant="warning">50–74%: Almost ready</Badge>
                  <Badge variant="success">75%+: Interview ready</Badge>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6 sm:p-8">
                <Badge variant="secondary">Privacy &amp; Fair Practice</Badge>
                <h3 className="mt-3 text-xl font-bold tracking-tight">
                  Locked down by default
                </h3>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  Built with student privacy and fair assessment from day one.
                </p>

                <ul className="mt-5 space-y-3 text-sm">
                  <li className="flex items-start gap-2.5">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>
                      <strong>No leaked model answers:</strong> stored in a
                      locked table blocked from browser clients via Row Level
                      Security.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>
                      <strong>Private resumes:</strong> PDFs live in a private
                      bucket accessed only through short-lived signed links.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>
                      <strong>Consent first:</strong> video stays live-only and
                      is never saved; transcription requires explicit consent.
                    </span>
                  </li>
                </ul>
              </CardContent>
            </Card>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-center text-xs text-muted-foreground sm:flex-row sm:px-6 sm:text-left">
          <div className="flex items-center gap-2 font-medium text-foreground">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            MockDuo — Interview practice for students &amp; freshers (18+)
          </div>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-foreground">
              Log in
            </Link>
            <Link href="/signup" className="hover:text-foreground">
              Create account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
