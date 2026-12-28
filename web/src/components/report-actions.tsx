"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Loader2,
  MessageSquare,
  Printer,
  Send,
  Star,
} from "lucide-react";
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
import { cn } from "@/lib/utils";
import type { InterviewerRating, SessionRole } from "@/types/database";

export function SavePdfButton() {
  return (
    <Button
      type="button"
      variant="default"
      onClick={() => window.print()}
      className="print:hidden"
    >
      <Printer className="h-4 w-4" />
      Save as PDF
    </Button>
  );
}

interface InterviewerCommentCardProps {
  sessionId: string;
  role: SessionRole;
  p2Name: string;
  initialComment: string;
}

export function InterviewerCommentCard({
  sessionId,
  role,
  p2Name,
  initialComment,
}: InterviewerCommentCardProps) {
  const router = useRouter();
  const [comment, setComment] = useState(initialComment);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (role === "P1") {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MessageSquare className="h-4 w-4 text-primary" />
            Interviewer Comment
          </CardTitle>
          <CardDescription>
            Overall feedback shared by {p2Name}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {initialComment.trim() ? (
            <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
              {initialComment}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              {p2Name} did not add an overall summary comment for this session.
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  async function handleSaveComment(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedNotice(false);
    setSaving(true);

    try {
      const res = await fetch(`/api/reports/${sessionId}/comment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comment }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        setError(data?.error || "Could not save comment.");
        return;
      }
      setSavedNotice(true);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="print-avoid-break">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <MessageSquare className="h-4 w-4 text-primary" />
          Interviewer Comment (Visible to P1)
        </CardTitle>
        <CardDescription>
          Write helpful overall feedback for the candidate&apos;s report.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSaveComment} className="space-y-3">
          <textarea
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share strengths, communication notes, and next practice advice..."
            maxLength={1200}
            className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          {error && (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </Alert>
          )}
          {savedNotice && (
            <Alert variant="success">
              <CheckCircle2 className="h-4 w-4" />
              <AlertDescription className="text-xs">
                Interviewer comment saved on report.
              </AlertDescription>
            </Alert>
          )}
          <Button type="submit" size="sm" disabled={saving} className="print:hidden">
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            {saving ? "Saving..." : "Save Comment"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

interface RateInterviewerCardProps {
  sessionId: string;
  p2Name: string;
  existingRating: InterviewerRating | null;
}

export function RateInterviewerCard({
  sessionId,
  p2Name,
  existingRating,
}: RateInterviewerCardProps) {
  const router = useRouter();
  const [stars, setStars] = useState<number>(existingRating?.stars ?? 0);
  const [comment, setComment] = useState(existingRating?.comment ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedRating, setSavedRating] = useState<InterviewerRating | null>(
    existingRating,
  );

  if (savedRating) {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
              Interviewer Rating Submitted
            </CardTitle>
            <Badge variant="success">{savedRating.stars} / 5 Stars</Badge>
          </div>
          <CardDescription>Your rating for {p2Name}.</CardDescription>
        </CardHeader>
        {savedRating.comment && (
          <CardContent>
            <p className="text-sm text-foreground">{savedRating.comment}</p>
          </CardContent>
        )}
      </Card>
    );
  }

  async function handleSubmitRating(e: React.FormEvent) {
    e.preventDefault();
    if (stars < 1 || stars > 5) {
      setError("Please select 1 to 5 stars.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/reports/${sessionId}/rate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stars, comment }),
      });
      const data = (await res.json().catch(() => null)) as {
        rating?: InterviewerRating;
        error?: string;
      } | null;
      if (!res.ok || !data?.rating) {
        setError(data?.error || "Could not submit rating.");
        return;
      }
      setSavedRating(data.rating);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="print:hidden">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Star className="h-4 w-4 text-primary" />
          Rate Interviewer ({p2Name})
        </CardTitle>
        <CardDescription>
          Helps calculate interviewer rankings (60% rating weight).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmitRating} className="space-y-3">
          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setStars(value)}
                aria-label={`Rate ${value} out of 5 stars`}
                className="rounded-md p-1 transition-transform hover:scale-110 cursor-pointer"
              >
                <Star
                  className={cn(
                    "h-6 w-6",
                    value <= stars
                      ? "fill-amber-400 text-amber-500"
                      : "text-muted-foreground/40",
                  )}
                />
              </button>
            ))}
            {stars > 0 && (
              <span className="ml-2 text-xs font-medium text-muted-foreground">
                {stars} / 5
              </span>
            )}
          </div>

          <textarea
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Optional feedback about pacing, clarity, or follow-ups..."
            maxLength={600}
            className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />

          {error && (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </Alert>
          )}

          <Button type="submit" size="sm" disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Submit Rating
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
