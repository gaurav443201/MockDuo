import type { ReportSpeakingFeedback, SpeechMetrics } from "@/types/database";

const FILLER_DETECTORS: Array<{ label: string; pattern: RegExp }> = [
  { label: "um", pattern: /\b(?:um+|umm+)\b/gi },
  { label: "uh", pattern: /\b(?:uh+|uhh+)\b/gi },
  { label: "er", pattern: /\b(?:er+|erm+)\b/gi },
  { label: "ah", pattern: /\bah+\b/gi },
  { label: "basically", pattern: /\bbasically\b/gi },
  { label: "actually", pattern: /\bactually\b/gi },
  { label: "literally", pattern: /\bliterally\b/gi },
  { label: "you know", pattern: /\byou know\b/gi },
  { label: "i mean", pattern: /\bi mean\b/gi },
  { label: "kind of", pattern: /\bkind of\b/gi },
  { label: "sort of", pattern: /\bsort of\b/gi },
  {
    label: "like",
    pattern:
      /(?:,\s*|\b(?:um+|uh+|you know|i mean)\s+|^)like(?=\s*,|\s+(?:um+|uh+|you know|i mean|basically|actually)\b)/gi,
  },
];

export interface TimingDelta {
  speakingSeconds?: number;
  longPauseCount?: number;
  longPauseSeconds?: number;
  segmentsCount?: number;
}

export function countFillers(text: string): {
  totalFillers: number;
  breakdown: Record<string, number>;
} {
  const breakdown: Record<string, number> = {};
  let totalFillers = 0;

  if (!text.trim()) {
    return { totalFillers: 0, breakdown };
  }

  for (const detector of FILLER_DETECTORS) {
    const matches = text.match(detector.pattern);
    const count = matches ? matches.length : 0;
    if (count > 0) {
      breakdown[detector.label] = (breakdown[detector.label] ?? 0) + count;
      totalFillers += count;
    }
  }

  return { totalFillers, breakdown };
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function computeSpeechMetrics(
  fullTranscript: string,
  existing?: SpeechMetrics | null,
  delta?: TimingDelta,
): SpeechMetrics {
  const wordCount = countWords(fullTranscript);
  const { totalFillers, breakdown } = countFillers(fullTranscript);

  const prevSpeaking = Math.max(0, existing?.speaking_seconds ?? 0);
  const addSpeaking = Math.max(0, Number(delta?.speakingSeconds ?? 0) || 0);
  const speakingSeconds = Math.round((prevSpeaking + addSpeaking) * 10) / 10;

  const prevPauses = Math.max(0, existing?.long_pause_count ?? 0);
  const addPauses = Math.max(0, Math.floor(Number(delta?.longPauseCount ?? 0) || 0));
  const longPauseCount = prevPauses + addPauses;

  const prevPauseSecs = Math.max(0, existing?.long_pause_seconds ?? 0);
  const addPauseSecs = Math.max(0, Number(delta?.longPauseSeconds ?? 0) || 0);
  const longPauseSeconds = Math.round((prevPauseSecs + addPauseSecs) * 10) / 10;

  const prevSegments = Math.max(0, existing?.segments_count ?? 0);
  const addSegments = Math.max(
    0,
    Math.floor(Number(delta?.segmentsCount ?? 0) || 0),
  );
  const segmentsCount = prevSegments + addSegments;

  const wpm =
    wordCount >= 3 && speakingSeconds >= 3
      ? Math.min(350, Math.max(20, Math.round((wordCount / speakingSeconds) * 60)))
      : null;

  return {
    word_count: wordCount,
    speaking_seconds: speakingSeconds,
    wpm,
    total_fillers: totalFillers,
    filler_breakdown: breakdown,
    long_pause_count: longPauseCount,
    long_pause_seconds: longPauseSeconds,
    segments_count: segmentsCount,
  };
}

export function aggregateReportSpeakingFeedback(
  questions: Array<{
    speech_metrics?: SpeechMetrics | null;
    p1_transcript?: string | null;
    follow_up_transcript?: string | null;
  }>,
): ReportSpeakingFeedback {
  let totalWords = 0;
  let totalSpeakingSeconds = 0;
  let totalFillers = 0;
  let longPauseCount = 0;
  let longPauseSeconds = 0;
  const fillerBreakdown: Record<string, number> = {};

  for (const q of questions) {
    const combinedText = `${q.p1_transcript ?? ""} ${q.follow_up_transcript ?? ""}`.trim();
    const metrics =
      q.speech_metrics ??
      (combinedText ? computeSpeechMetrics(combinedText) : null);

    if (!metrics) continue;

    const wordsHere =
      metrics.word_count > 0 ? metrics.word_count : countWords(combinedText);
    totalWords += wordsHere;
    totalSpeakingSeconds += Math.max(0, metrics.speaking_seconds || 0);
    longPauseCount += Math.max(0, metrics.long_pause_count || 0);
    longPauseSeconds += Math.max(0, metrics.long_pause_seconds || 0);

    const fillersHere =
      metrics.total_fillers > 0 || Object.keys(metrics.filler_breakdown || {}).length > 0
        ? {
            totalFillers: metrics.total_fillers,
            breakdown: metrics.filler_breakdown ?? {},
          }
        : countFillers(combinedText);

    totalFillers += fillersHere.totalFillers;
    for (const [word, count] of Object.entries(fillersHere.breakdown)) {
      fillerBreakdown[word] = (fillerBreakdown[word] ?? 0) + count;
    }
  }

  const roundedSpeakingSecs = Math.round(totalSpeakingSeconds);
  const roundedPauseSecs = Math.round(longPauseSeconds);
  const wpm =
    totalWords >= 5 && totalSpeakingSeconds >= 5
      ? Math.min(350, Math.max(20, Math.round((totalWords / totalSpeakingSeconds) * 60)))
      : null;

  return {
    wpm,
    total_words: totalWords,
    total_speaking_seconds: roundedSpeakingSecs,
    total_fillers: totalFillers,
    filler_breakdown: fillerBreakdown,
    long_pause_count: longPauseCount,
    long_pause_seconds: roundedPauseSecs,
  };
}
