import Link from "next/link";
import { CheckCircle2, Lock, Sparkles, Users, Video } from "lucide-react";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { SupabaseConfigBanner } from "@/components/supabase-config-banner";

export const dynamic = "force-dynamic";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isConfigured } = getSupabaseEnv();

  return (
    <div className="bg-hero-grid flex min-h-screen flex-col justify-center px-4 py-8 sm:px-6">
      <div className="mx-auto w-full max-w-5xl">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          {/* Left desktop info panel */}
          <div className="hidden space-y-6 lg:col-span-6 lg:block">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 font-bold text-foreground"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
                <Sparkles className="h-5 w-5" />
              </span>
              <span className="text-2xl tracking-tight">MockDuo</span>
            </Link>

            <div className="space-y-3">
              <h1 className="text-3xl font-bold tracking-tight text-foreground">
                Realistic peer &amp; AI mock interviews for students and freshers
              </h1>
              <p className="text-base leading-relaxed text-muted-foreground">
                Practise answering tough questions as Interviewee (P1) or sharpen
                evaluation skills as Interviewer (P2) — all from one account.
              </p>
            </div>

            <div className="space-y-3.5 rounded-2xl border border-border bg-card/85 p-5 shadow-xs backdrop-blur-xs">
              <div className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                  <Users className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    4 Tracks · 120 Curated Questions
                  </p>
                  <p className="text-xs text-muted-foreground">
                    DSA, Web Development, AI/ML, and HR across Easy, Medium, and
                    Hard levels.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                  <Video className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Built-in Camera &amp; Mic Pre-Check
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Test audio and video locally before every session; video is
                    never saved.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                  <Lock className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Private PDF Resumes &amp; Protected Bank
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Row Level Security keeps resumes private and model answers
                    off the browser.
                  </p>
                </div>
              </div>
            </div>

            <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Open to college students and freshers aged 18+.
            </p>
          </div>

          {/* Right auth card column */}
          <div className="mx-auto w-full max-w-md space-y-5 lg:col-span-6">
            <div className="text-center lg:hidden">
              <Link
                href="/"
                className="inline-flex items-center gap-2.5 font-bold text-foreground"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
                  <Sparkles className="h-4 w-4" />
                </span>
                <span className="text-xl tracking-tight">MockDuo</span>
              </Link>
            </div>

            {!isConfigured && <SupabaseConfigBanner />}

            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
