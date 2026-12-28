"use client";

import { useCallback, useState } from "react";
import { AlertCircle, CheckCircle2, Flag, Loader2, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { DisputeStatus, QuestionMark } from "@/types/database";

interface DisputeMarkButtonProps {
  sessionId: string;
  sessionQuestionId: string;
  currentMark: QuestionMark;
  disputeStatus: DisputeStatus;
  disputeReason: string;
  disputeResolution: string;
}

export function DisputeMarkButton({
  sessionId,
  sessionQuestionId,
  currentMark,
  disputeStatus,
  disputeReason,
  disputeResolution,
}: DisputeMarkButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedResolution, setSubmittedResolution] = useState<{
    status: DisputeStatus;
    reason: string;
    resolution: string;
    mark: QuestionMark;
  } | null>(null);

  const localResolution = submittedResolution ?? {
    status: disputeStatus,
    reason: disputeReason,
    resolution: disputeResolution,
    mark: currentMark,
  };

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);
      setSubmitting(true);

      try {
        const res = await fetch("/api/ai/dispute", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            sessionQuestionId,
            reason,
          }),
        });

        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          mark?: QuestionMark;
          resolutionNote?: string;
          error?: string;
        } | null;

        if (!res.ok || !data?.ok) {
          setError(data?.error || "Could not submit mark dispute.");
          return;
        }

        setSubmittedResolution({
          status: "resolved",
          reason,
          resolution: data.resolutionNote || "Dispute reviewed.",
          mark: data.mark ?? currentMark,
        });
        setOpen(false);
        router.refresh();
      } catch {
        setError("Network error while submitting dispute.");
      } finally {
        setSubmitting(false);
      }
    },
    [currentMark, reason, router, sessionId, sessionQuestionId],
  );

  if (localResolution.status !== "none") {
    return (
      <div className="space-y-1 rounded-lg border border-primary/25 bg-accent/35 p-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="gap-1">
            <CheckCircle2 className="h-3 w-3 text-primary" />
            Dispute Reviewed ({localResolution.mark})
          </Badge>
        </div>
        {localResolution.reason && (
          <p className="text-muted-foreground">
            <strong>Your dispute:</strong> {localResolution.reason}
          </p>
        )}
        {localResolution.resolution && (
          <p className="text-foreground">
            <strong>AI Review Note:</strong> {localResolution.resolution}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2 pt-1">
      {!open ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setOpen(true)}
          className="text-xs text-muted-foreground hover:text-foreground"
        >
          <Flag className="h-3.5 w-3.5" />
          Dispute AI mark
        </Button>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="space-y-2.5 rounded-lg border border-border bg-muted/25 p-3"
        >
          <label
            htmlFor={`dispute-${sessionQuestionId}`}
            className="block text-xs font-medium text-foreground"
          >
            Explain why your answer or code deserves a different mark:
          </label>
          <textarea
            id={`dispute-${sessionQuestionId}`}
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. In my follow-up I explained the O(n) hash map solution and edge case handling..."
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            required
            minLength={8}
            maxLength={600}
          />
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </Alert>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" size="sm" disabled={submitting}>
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              {submitting ? "Re-checking..." : "Submit Dispute"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={submitting}
              onClick={() => {
                setOpen(false);
                setError(null);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
