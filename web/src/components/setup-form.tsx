"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Brain,
  CheckCircle2,
  Code2,
  Globe,
  Loader2,
  MessageSquare,
  ShieldAlert,
  UserCheck,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  DOMAINS,
  LEVELS,
  type Domain,
  type Level,
  type SessionRole,
} from "@/types/database";
import { MediaTest, type MediaTestStatus } from "@/components/media-test";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface SetupFormProps {
  userId: string;
  initialDomain?: Domain;
}

const ROLE_OPTIONS: {
  value: SessionRole;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    value: "P1",
    title: "Interviewee (P1)",
    subtitle:
      "Answer questions live, write code when opened, and receive a readiness report.",
    icon: UserCheck,
  },
  {
    value: "P2",
    title: "Interviewer (P2)",
    subtitle:
      "Pick questions, see model answers privately in the room, and grade replies.",
    icon: Users,
  },
];

const DOMAIN_ICONS: Record<
  Domain,
  React.ComponentType<{ className?: string }>
> = {
  DSA: Code2,
  "Web Development": Globe,
  "AI/ML": Brain,
  HR: MessageSquare,
};

const LEVEL_POINTS: Record<Level, string> = {
  Easy: "10 pts / question",
  Medium: "20 pts / question",
  Hard: "30 pts / question",
};

export function SetupForm({ userId, initialDomain }: SetupFormProps) {
  const [role, setRole] = useState<SessionRole>("P1");
  const [domain, setDomain] = useState<Domain>(initialDomain ?? "DSA");
  const [level, setLevel] = useState<Level>("Easy");
  const [mediaStatus, setMediaStatus] = useState<MediaTestStatus>({
    cameraChecked: false,
    micChecked: false,
  });
  const [consent, setConsent] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedSetupId, setSavedSetupId] = useState<string | null>(null);

  const handleMediaStatusChange = useCallback((status: MediaTestStatus) => {
    setMediaStatus(status);
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!consent) {
      setError(
        "Please provide transcription and privacy consent before continuing.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { data, error: insertError } = await supabase
        .from("session_setups")
        .insert({
          user_id: userId,
          role,
          domain,
          level,
          camera_checked: mediaStatus.cameraChecked,
          mic_checked: mediaStatus.micChecked,
          transcription_consent: true,
          consented_at: new Date().toISOString(),
        })
        .select("id")
        .single();

      if (insertError) {
        setError(insertError.message);
        return;
      }

      setSavedSetupId(data.id);
    } catch {
      setError("Could not save your interview setup. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (savedSetupId) {
    return (
      <Card className="mx-auto max-w-2xl">
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div>
              <CardTitle>Interview setup saved</CardTitle>
              <CardDescription>
                Your preferences, hardware status, and consent are recorded.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-3 rounded-xl border border-border bg-muted/30 p-4 text-sm sm:grid-cols-2">
            <div>
              <span className="text-xs text-muted-foreground">Role</span>
              <p className="font-semibold">
                {role === "P1" ? "Interviewee (P1)" : "Interviewer (P2)"}
              </p>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">
                Domain &amp; Level
              </span>
              <p className="font-semibold">
                {domain} &middot; {level}
              </p>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">
                Camera / Mic Check
              </span>
              <p className="font-semibold">
                Camera: {mediaStatus.cameraChecked ? "Verified" : "Not checked"}
                {" · "}
                Mic: {mediaStatus.micChecked ? "Verified" : "Not checked"}
              </p>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">
                Transcription Consent
              </span>
              <p className="font-semibold text-emerald-700">Confirmed</p>
            </div>
          </div>

          <Alert>
            <AlertTitle>Phase 1 complete</AlertTitle>
            <AlertDescription>
              Waiting room matching (60-second peer queue / AI fallback) and
              the live video room will connect here in Phase 2.
            </AlertDescription>
          </Alert>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild>
              <Link href="/dashboard">
                Back to Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setSavedSetupId(null)}
            >
              Configure another setup
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Main configuration steps */}
        <div className="space-y-6 lg:col-span-8">
          {/* 1. Role */}
          <Card>
            <CardHeader>
              <CardTitle>1. Choose your role for this session</CardTitle>
              <CardDescription>
                One account works for both roles — pick per session.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2">
                {ROLE_OPTIONS.map(({ value, title, subtitle, icon: Icon }) => {
                  const selected = role === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setRole(value)}
                      aria-pressed={selected}
                      className={cn(
                        "flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-all cursor-pointer",
                        selected
                          ? "border-primary bg-accent/60 ring-2 ring-primary/20 shadow-xs"
                          : "border-border bg-card hover:bg-muted/40",
                      )}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-background text-primary">
                          <Icon className="h-4 w-4" />
                        </span>
                        {selected && <Badge>Selected</Badge>}
                      </div>
                      <span className="pt-1 text-base font-semibold">
                        {title}
                      </span>
                      <span className="text-xs leading-relaxed text-muted-foreground">
                        {subtitle}
                      </span>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* 2. Domain & Level */}
          <Card>
            <CardHeader>
              <CardTitle>2. Choose domain &amp; difficulty</CardTitle>
              <CardDescription>
                Questions and scoring points adjust to your selected track and
                difficulty.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2.5">
                <p className="text-sm font-medium leading-none">Domain</p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {DOMAINS.map((item) => {
                    const selected = domain === item;
                    const Icon = DOMAIN_ICONS[item];
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setDomain(item)}
                        aria-pressed={selected}
                        className={cn(
                          "flex items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition-all cursor-pointer",
                          selected
                            ? "border-primary bg-primary text-primary-foreground shadow-xs"
                            : "border-border bg-background text-foreground hover:bg-muted",
                        )}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-sm font-medium leading-none">
                  Difficulty level
                </p>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {LEVELS.map((item) => {
                    const selected = level === item;
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setLevel(item)}
                        aria-pressed={selected}
                        className={cn(
                          "flex flex-col items-start rounded-xl border px-4 py-3 text-left transition-all cursor-pointer",
                          selected
                            ? "border-primary bg-accent/60 ring-2 ring-primary/20"
                            : "border-border bg-background hover:bg-muted/50",
                        )}
                      >
                        <span className="text-sm font-semibold">{item}</span>
                        <span className="text-xs text-muted-foreground">
                          {LEVEL_POINTS[item]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 3. Camera & Mic Test */}
          <Card>
            <CardHeader>
              <CardTitle>3. Camera &amp; microphone test</CardTitle>
              <CardDescription>
                Verify your webcam preview and speak to see the microphone
                equalizer respond.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MediaTest onStatusChange={handleMediaStatusChange} />
            </CardContent>
          </Card>

          {/* 4. Consent */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-primary" />
                4. Transcription &amp; privacy consent
              </CardTitle>
              <CardDescription>
                Required before entering an interview room.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 p-4">
                <Checkbox
                  id="setup-consent"
                  checked={consent}
                  onCheckedChange={(checked) => setConsent(checked === true)}
                  className="mt-0.5"
                />
                <Label
                  htmlFor="setup-consent"
                  className="text-sm font-normal leading-relaxed text-foreground cursor-pointer"
                >
                  I consent to live audio transcription during the interview for
                  scoring and generating my feedback report. I understand video
                  is streamed live only and is never recorded or saved.
                </Label>
              </div>

              <div className="flex flex-col-reverse gap-3 sm:flex-row lg:hidden">
                <Button variant="ghost" asChild className="w-full sm:w-auto">
                  <Link href="/dashboard">Cancel</Link>
                </Button>
                <Button
                  type="submit"
                  size="lg"
                  disabled={submitting || !consent}
                  className="w-full"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submitting ? "Saving setup..." : "Save setup & continue"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right sticky summary sidebar (desktop) */}
        <div className="lg:col-span-4 lg:sticky lg:top-24">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Session summary</CardTitle>
              <CardDescription>
                Review your selections before saving.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <dl className="divide-y divide-border rounded-xl border border-border bg-muted/20 text-sm">
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <dt className="text-muted-foreground">Role</dt>
                  <dd className="font-semibold">
                    {role === "P1" ? "Interviewee (P1)" : "Interviewer (P2)"}
                  </dd>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <dt className="text-muted-foreground">Domain</dt>
                  <dd className="font-semibold">{domain}</dd>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <dt className="text-muted-foreground">Level</dt>
                  <dd className="font-semibold">
                    {level} ({LEVEL_POINTS[level].replace(" / question", "")})
                  </dd>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <dt className="text-muted-foreground">Camera test</dt>
                  <dd>
                    <Badge
                      variant={mediaStatus.cameraChecked ? "success" : "outline"}
                      className="text-[11px]"
                    >
                      {mediaStatus.cameraChecked ? "Verified" : "Pending"}
                    </Badge>
                  </dd>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <dt className="text-muted-foreground">Mic test</dt>
                  <dd>
                    <Badge
                      variant={mediaStatus.micChecked ? "success" : "outline"}
                      className="text-[11px]"
                    >
                      {mediaStatus.micChecked ? "Verified" : "Pending"}
                    </Badge>
                  </dd>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <dt className="text-muted-foreground">Consent</dt>
                  <dd>
                    <Badge
                      variant={consent ? "success" : "warning"}
                      className="text-[11px]"
                    >
                      {consent ? "Confirmed" : "Required"}
                    </Badge>
                  </dd>
                </div>
              </dl>

              <div className="hidden space-y-2 lg:block">
                <Button
                  type="submit"
                  size="lg"
                  disabled={submitting || !consent}
                  className="w-full"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submitting ? "Saving setup..." : "Save setup & continue"}
                </Button>
                <Button variant="ghost" asChild className="w-full">
                  <Link href="/dashboard">Back to Dashboard</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </form>
  );
}
