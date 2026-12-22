import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CheckCircle2, ShieldCheck, Users, Video } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SupabaseConfigBanner } from "@/components/supabase-config-banner";

export const dynamic = "force-dynamic";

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
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 font-semibold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
              M
            </span>
            <span className="text-lg">MockDuo</span>
          </Link>
          <div className="flex items-center gap-2 sm:gap-3">
            <Button variant="ghost" asChild>
              <Link href="/login">Log in</Link>
            </Button>
            <Button asChild>
              <Link href="/signup">Sign up</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-20">
        {!isConfigured && (
          <div className="mb-8">
            <SupabaseConfigBanner />
          </div>
        )}

        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
            Built for college students &amp; freshers (18+)
          </span>
          <h1 className="mt-5 text-3xl font-bold tracking-tight text-foreground sm:text-5xl">
            Practice realistic mock interviews with peers or AI
          </h1>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
            Switch between Interviewee and Interviewer across DSA, Web
            Development, AI/ML, and HR. Set up your profile, upload your resume
            privately, and test your camera and mic before every session.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Button size="lg" asChild>
              <Link href="/signup">
                Create free account
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/login">Log in to Dashboard</Link>
            </Button>
          </div>
        </div>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Card>
            <CardContent className="p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <Users className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-base font-semibold">
                Two Roles, Four Domains
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                Practice as Interviewee (P1) or Interviewer (P2) across DSA, Web
                Development, AI/ML, and HR at Easy, Medium, or Hard levels.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <Video className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-base font-semibold">
                Device Check &amp; Consent First
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                Test your webcam and microphone live before entering a room.
                Video is never saved, and transcription starts only with your
                explicit consent.
              </p>
            </CardContent>
          </Card>

          <Card className="sm:col-span-2 lg:col-span-1">
            <CardContent className="p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-base font-semibold">
                Private Resumes &amp; Fair Bank
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                Your PDF resume stays in private storage, and model answers stay
                locked on the server so every practice session stays genuine.
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            120 curated questions across 4 domains
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            Private PDF resume storage
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            Row Level Security on every table
          </span>
        </div>
      </main>
    </div>
  );
}
