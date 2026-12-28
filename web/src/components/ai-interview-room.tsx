"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Bot,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Code2,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  RotateCcw,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import type {
  ActiveP1QuestionView,
  CodeLanguage,
  InterviewSessionSummary,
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
import { Label } from "@/components/ui/label";

const SharedCodeEditor = dynamic(
  () => import("@/components/shared-code-editor"),
  {
    ssr: false,
    loading: () => (
      <Card>
        <CardContent className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading code editor...
        </CardContent>
      </Card>
    ),
  },
);

interface AiInterviewRoomProps {
  sessionId: string;
}

interface SessionStatePayload {
  session: InterviewSessionSummary;
  currentQuestion: ActiveP1QuestionView | null;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

const TARGET_QUESTIONS = 5;
const LONG_PAUSE_THRESHOLD_MS = 4000;

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = String(Math.floor(safe / 60)).padStart(2, "0");
  const secs = String(safe % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

export function AiInterviewRoom({ sessionId }: AiInterviewRoomProps) {
  const router = useRouter();
  const [session, setSession] = useState<InterviewSessionSummary | null>(null);
  const [question, setQuestion] = useState<ActiveP1QuestionView | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Turn answer drafts & stage
  const [mainTranscript, setMainTranscript] = useState("");
  const [followUpTranscript, setFollowUpTranscript] = useState("");
  const [interimText, setInterimText] = useState("");
  const [codeDraft, setCodeDraft] = useState("");
  const [codeLanguage, setCodeLanguage] = useState<CodeLanguage>("javascript");
  const [showCodeEditor, setShowCodeEditor] = useState(false);

  // Voice output (browser window.speechSynthesis ONLY)
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [ttsSpeaking, setTtsSpeaking] = useState(false);
  const ttsSupported = useSyncExternalStore(
    () => () => {},
    () => typeof window !== "undefined" && "speechSynthesis" in window,
    () => false,
  );

  // Speech capture & timing telemetry (for WPM + long pauses >= 4s, NO emotion/face scoring)
  const [sttActive, setSttActive] = useState(false);
  const [sttProviderLabel, setSttProviderLabel] = useState<string | null>(null);
  const [sttError, setSttError] = useState<string | null>(null);
  const [micMuted, setMicMuted] = useState(false);

  // Optional local camera mirror (never uploaded, never scored)
  const [localCamOn, setLocalCamOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);

  // Turn submission state
  const [submittingTurn, setSubmittingTurn] = useState(false);
  const [turnError, setTurnError] = useState<string | null>(null);
  const [resumeWarning, setResumeWarning] = useState<string | null>(null);

  // Refs for STT + speech metrics
  const wsRef = useRef<WebSocket | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const sttStoppingRef = useRef(false);
  const micMutedRef = useRef(false);
  const questionIdRef = useRef<string | null>(null);
  const inFollowUpRef = useRef(false);
  const lastSpokenPromptKeyRef = useRef<string>("");

  // Per-stage speech metrics counters (sent on turn submit, then reset)
  const stageSpeakingStartedAtRef = useRef<number | null>(null);
  const lastSpeechActivityAtRef = useRef<number | null>(null);
  const stageSpeakingSecsRef = useRef<number>(0);
  const stageLongPausesRef = useRef<number>(0);
  const stageLongPauseSecsRef = useRef<number>(0);

  const isFollowUpStage = Boolean(question?.follow_up_asked_at);

  useEffect(() => {
    inFollowUpRef.current = isFollowUpStage;
  }, [isFollowUpStage]);

  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  useEffect(() => {
    questionIdRef.current = question?.id ?? null;
  }, [question?.id]);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const resetStageSpeechTimers = useCallback(() => {
    stageSpeakingStartedAtRef.current = null;
    lastSpeechActivityAtRef.current = null;
    stageSpeakingSecsRef.current = 0;
    stageLongPausesRef.current = 0;
    stageLongPauseSecsRef.current = 0;
  }, []);

  const collectStageSpeechStats = useCallback(() => {
    const now = Date.now();
    if (
      stageSpeakingStartedAtRef.current !== null &&
      lastSpeechActivityAtRef.current !== null
    ) {
      const spanSecs = Math.max(
        0,
        (Math.min(now, lastSpeechActivityAtRef.current + 1500) -
          stageSpeakingStartedAtRef.current) /
          1000,
      );
      stageSpeakingSecsRef.current = Math.max(
        stageSpeakingSecsRef.current,
        spanSecs,
      );
    }

    const payload = {
      speakingSeconds: Math.round(stageSpeakingSecsRef.current * 10) / 10,
      longPauseCount: stageLongPausesRef.current,
      longPauseSeconds: Math.round(stageLongPauseSecsRef.current * 10) / 10,
    };
    resetStageSpeechTimers();
    return payload;
  }, [resetStageSpeechTimers]);

  const recordSpeechActivity = useCallback(() => {
    const now = Date.now();
    if (stageSpeakingStartedAtRef.current === null) {
      stageSpeakingStartedAtRef.current = now;
    }
    if (lastSpeechActivityAtRef.current !== null) {
      const gapMs = now - lastSpeechActivityAtRef.current;
      if (gapMs >= LONG_PAUSE_THRESHOLD_MS) {
        stageLongPausesRef.current += 1;
        stageLongPauseSecsRef.current += gapMs / 1000;
      }
    }
    lastSpeechActivityAtRef.current = now;
  }, []);

  const stopSpeakingAudio = useCallback(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    setTtsSpeaking(false);
  }, []);

  const speakText = useCallback(
    (text: string) => {
      if (
        typeof window === "undefined" ||
        !("speechSynthesis" in window) ||
        !voiceEnabled ||
        !text.trim()
      ) {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "en-US";
        utterance.rate = 1;
        utterance.onstart = () => setTtsSpeaking(true);
        utterance.onend = () => setTtsSpeaking(false);
        utterance.onerror = () => setTtsSpeaking(false);
        window.speechSynthesis.speak(utterance);
      } catch {
        setTtsSpeaking(false);
      }
    },
    [voiceEnabled],
  );

  // Sync active question fields into UI
  const applyLoadedQuestion = useCallback((q: ActiveP1QuestionView | null) => {
    setQuestion(q);
    if (!q) return;
    setMainTranscript(q.p1_transcript || "");
    setFollowUpTranscript(q.follow_up_transcript || "");
    setInterimText("");
    setCodeLanguage(q.code_language || "javascript");
    setCodeDraft(q.p1_code || "");
    setShowCodeEditor(q.question_type === "code");
  }, []);

  // Initial session load
  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const res = await fetch(`/api/sessions/${sessionId}`, {
          cache: "no-store",
        });
        const data = (await res.json().catch(() => null)) as
          | (SessionStatePayload & { error?: string })
          | null;

        if (!res.ok || !data?.session) {
          throw new Error(data?.error || "Could not load AI interview session.");
        }

        if (data.session.status === "completed") {
          router.replace(`/reports/${sessionId}`);
          return;
        }

        if (!cancelled) {
          setSession(data.session);
          setCodeLanguage(data.session.codeLanguage || "javascript");
          setShowCodeEditor(
            data.session.isCodeEditorOpen ||
              data.currentQuestion?.question_type === "code",
          );
          applyLoadedQuestion(data.currentQuestion);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Failed to initialize AI interview.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [applyLoadedQuestion, router, sessionId]);

  // Speak new question or follow-up prompt aloud automatically when enabled
  useEffect(() => {
    if (!question || !voiceEnabled || !ttsSupported) return;
    const key = question.follow_up_asked_at
      ? `${question.id}:followup:${question.follow_up_prompt}`
      : `${question.id}:main`;
    if (lastSpokenPromptKeyRef.current === key) return;

    lastSpokenPromptKeyRef.current = key;
    const toSpeak = question.follow_up_asked_at
      ? `Follow up question: ${question.follow_up_prompt}`
      : `Question ${question.question_order}: ${question.prompt}`;
    speakText(toSpeak);
  }, [question, speakText, ttsSupported, voiceEnabled]);

  // Heartbeat keep-alive
  useEffect(() => {
    const interval = setInterval(() => {
      void fetch(`/api/sessions/${sessionId}/heartbeat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
    }, 10000);
    return () => clearInterval(interval);
  }, [sessionId]);

  const stopTranscription = useCallback(() => {
    sttStoppingRef.current = true;
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    recorderRef.current = null;

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.close();
    }
    wsRef.current = null;

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      recognitionRef.current = null;
    }

    setSttActive(false);
    setSttProviderLabel(null);
  }, []);

  const stopLocalCamera = useCallback(() => {
    if (videoStreamRef.current) {
      videoStreamRef.current.getTracks().forEach((t) => t.stop());
      videoStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setLocalCamOn(false);
  }, []);

  useEffect(() => {
    return () => {
      stopTranscription();
      stopSpeakingAudio();
      stopLocalCamera();
    };
  }, [stopLocalCamera, stopSpeakingAudio, stopTranscription]);

  const appendSpokenSegment = useCallback(
    (text: string, isFinal: boolean) => {
      const cleaned = text.trim();
      if (!cleaned || micMutedRef.current) return;
      recordSpeechActivity();

      if (!isFinal) {
        setInterimText(cleaned);
        return;
      }

      setInterimText("");
      const isFollowUp = inFollowUpRef.current;
      if (isFollowUp) {
        setFollowUpTranscript((prev) =>
          prev ? `${prev} ${cleaned}`.trim() : cleaned,
        );
      } else {
        setMainTranscript((prev) =>
          prev ? `${prev} ${cleaned}`.trim() : cleaned,
        );
      }

      // Auto-persist finalized speech chunks in case browser reloads
      void fetch(`/api/sessions/${sessionId}/transcript`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionQuestionId: questionIdRef.current,
          text: cleaned,
          field: isFollowUp ? "followup" : "main",
        }),
      });
    },
    [recordSpeechActivity, sessionId],
  );

  const startWebSpeechFallback = useCallback(() => {
    const speechWindow = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SpeechRec =
      speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;

    if (!SpeechRec) {
      setSttError(
        "Voice transcription is unavailable in this browser. Use Chrome/Edge for mic dictation or type your response in the answer box below.",
      );
      setSttActive(false);
      return;
    }

    const recognition = new SpeechRec();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    recognition.onresult = (event) => {
      let interim = "";
      let finalChunk = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const transcript = event.results[i][0]?.transcript ?? "";
        if (event.results[i].isFinal) {
          finalChunk += `${transcript} `;
        } else {
          interim += transcript;
        }
      }
      if (interim.trim()) appendSpokenSegment(interim, false);
      if (finalChunk.trim()) appendSpokenSegment(finalChunk, true);
    };

    recognition.onerror = () => {
      if (!sttStoppingRef.current) {
        setSttError(
          "Mic dictation paused. Click Enable Voice Mic to resume, or type below.",
        );
      }
      setSttActive(false);
    };

    recognition.onend = () => {
      if (!sttStoppingRef.current && recognitionRef.current === recognition) {
        try {
          recognition.start();
        } catch {
          setSttActive(false);
        }
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
    setSttActive(true);
    setSttProviderLabel("Browser Web Speech");
  }, [appendSpokenSegment]);

  async function handleEnableVoiceMic() {
    setSttError(null);
    sttStoppingRef.current = false;

    try {
      const consentRes = await fetch(`/api/sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "consent" }),
      });

      if (!consentRes.ok) {
        const errData = (await consentRes.json().catch(() => null)) as {
          error?: string;
        } | null;
        setSttError(errData?.error || "Could not save transcription consent.");
        return;
      }

      setSession((prev) =>
        prev ? { ...prev, p1TranscriptionConsent: true } : prev,
      );

      // Re-trigger reading current prompt on this explicit user gesture
      if (question && voiceEnabled) {
        const promptNow = question.follow_up_asked_at
          ? `Follow up question: ${question.follow_up_prompt}`
          : `Question ${question.question_order}: ${question.prompt}`;
        speakText(promptNow);
      }

      const sttRes = await fetch("/api/stt/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });

      const sttData = (await sttRes.json().catch(() => null)) as {
        provider?: "deepgram" | "web-speech";
        accessToken?: string;
      } | null;

      if (sttRes.ok && sttData?.provider === "deepgram" && sttData.accessToken) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
        });
        micStreamRef.current = stream;

        const wsUrl =
          "wss://api.deepgram.com/v1/listen?model=nova-3&interim_results=true&smart_format=true";
        const socket = new WebSocket(wsUrl, ["bearer", sttData.accessToken]);
        wsRef.current = socket;

        socket.onopen = () => {
          const recorder = new MediaRecorder(stream, {
            mimeType: MediaRecorder.isTypeSupported("audio/webm")
              ? "audio/webm"
              : "",
          });
          recorderRef.current = recorder;

          recorder.addEventListener("dataavailable", (evt) => {
            if (
              evt.data.size > 0 &&
              socket.readyState === WebSocket.OPEN &&
              !micMutedRef.current
            ) {
              socket.send(evt.data);
            }
          });
          recorder.start(250);
          setSttActive(true);
          setSttProviderLabel("Deepgram Nova-3");
        };

        socket.onmessage = (message) => {
          try {
            const parsed = JSON.parse(message.data as string) as {
              is_final?: boolean;
              channel?: { alternatives?: { transcript?: string }[] };
            };
            const text = parsed.channel?.alternatives?.[0]?.transcript ?? "";
            if (text.trim()) {
              appendSpokenSegment(text, Boolean(parsed.is_final));
            }
          } catch {
            // Ignore non-transcript packets
          }
        };

        socket.onerror = () => {
          stopTranscription();
          startWebSpeechFallback();
        };
      } else {
        startWebSpeechFallback();
      }
    } catch {
      startWebSpeechFallback();
    }
  }

  async function toggleLocalCamera() {
    if (localCamOn) {
      stopLocalCamera();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      videoStreamRef.current = stream;
      setLocalCamOn(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch {
      setSttError("Camera permission denied or no webcam detected.");
    }
  }

  async function handleLanguageChange(lang: CodeLanguage) {
    setCodeLanguage(lang);
    await fetch(`/api/sessions/${sessionId}/editor`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ codeLanguage: lang }),
    });
  }

  async function handleSubmitMainAnswer() {
    if (!question) return;
    setTurnError(null);
    setSubmittingTurn(true);
    stopSpeakingAudio();

    try {
      const stats = collectStageSpeechStats();
      const res = await fetch("/api/ai/interview/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          sessionQuestionId: question.id,
          stage: "main",
          transcriptText: mainTranscript,
          speakingSeconds: stats.speakingSeconds,
          longPauseCount: stats.longPauseCount,
          longPauseSeconds: stats.longPauseSeconds,
          codeText: codeDraft,
          codeLanguage,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        followUpPrompt?: string;
        followUpAskedAt?: string;
        error?: string;
      } | null;

      if (!res.ok || !data?.followUpPrompt) {
        setTurnError(data?.error || "Could not submit your answer.");
        return;
      }

      setQuestion((prev) =>
        prev
          ? {
              ...prev,
              p1_transcript: mainTranscript,
              follow_up_prompt: data.followUpPrompt,
              follow_up_asked_at:
                data.followUpAskedAt || new Date().toISOString(),
            }
          : prev,
      );
      setInterimText("");
    } catch {
      setTurnError("Network error while generating AI follow-up.");
    } finally {
      setSubmittingTurn(false);
    }
  }

  async function handleFinishFollowUp() {
    if (!question) return;
    setTurnError(null);
    setSubmittingTurn(true);
    stopSpeakingAudio();

    try {
      const stats = collectStageSpeechStats();
      const res = await fetch("/api/ai/interview/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          sessionQuestionId: question.id,
          stage: "followup",
          transcriptText: followUpTranscript,
          speakingSeconds: stats.speakingSeconds,
          longPauseCount: stats.longPauseCount,
          longPauseSeconds: stats.longPauseSeconds,
          codeText: codeDraft,
          codeLanguage,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        completed?: boolean;
        reportUrl?: string;
        nextQuestion?: ActiveP1QuestionView;
        resumeWarning?: string | null;
        error?: string;
      } | null;

      if (!res.ok || !data) {
        setTurnError(data?.error || "Could not advance to next question.");
        return;
      }

      if (data.resumeWarning) {
        setResumeWarning(data.resumeWarning);
      }

      if (data.completed) {
        stopTranscription();
        stopLocalCamera();
        router.replace(data.reportUrl || `/reports/${sessionId}`);
        return;
      }

      if (data.nextQuestion) {
        resetStageSpeechTimers();
        applyLoadedQuestion(data.nextQuestion);
      }
    } catch {
      setTurnError("Network error while advancing interview.");
    } finally {
      setSubmittingTurn(false);
    }
  }

  async function handleSkipQuestion() {
    if (!question) return;
    setTurnError(null);
    setSubmittingTurn(true);
    stopSpeakingAudio();
    resetStageSpeechTimers();

    try {
      const res = await fetch("/api/ai/interview/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          sessionQuestionId: question.id,
          stage: "skip",
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        completed?: boolean;
        reportUrl?: string;
        nextQuestion?: ActiveP1QuestionView;
        resumeWarning?: string | null;
        error?: string;
      } | null;

      if (!res.ok || !data) {
        setTurnError(data?.error || "Could not skip question.");
        return;
      }

      if (data.resumeWarning) {
        setResumeWarning(data.resumeWarning);
      }

      if (data.completed) {
        stopTranscription();
        stopLocalCamera();
        router.replace(data.reportUrl || `/reports/${sessionId}`);
        return;
      }

      if (data.nextQuestion) {
        applyLoadedQuestion(data.nextQuestion);
      }
    } catch {
      setTurnError("Network error while skipping question.");
    } finally {
      setSubmittingTurn(false);
    }
  }

  async function handleEndInterviewNow() {
    setTurnError(null);
    setSubmittingTurn(true);
    stopSpeakingAudio();

    try {
      const stats = collectStageSpeechStats();
      const draft = isFollowUpStage ? followUpTranscript : mainTranscript;
      const res = await fetch("/api/ai/interview/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          sessionQuestionId: question?.id,
          stage: "finish",
          transcriptText: draft,
          speakingSeconds: stats.speakingSeconds,
          longPauseCount: stats.longPauseCount,
          longPauseSeconds: stats.longPauseSeconds,
          codeText: codeDraft,
          codeLanguage,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        completed?: boolean;
        reportUrl?: string;
        error?: string;
      } | null;

      if (!res.ok) {
        setTurnError(data?.error || "Could not finalize interview.");
        setSubmittingTurn(false);
        return;
      }

      stopTranscription();
      stopLocalCamera();
      router.replace(data?.reportUrl || `/reports/${sessionId}`);
    } catch {
      setTurnError("Network error while ending interview.");
      setSubmittingTurn(false);
    }
  }

  const elapsedSeconds = useMemo(() => {
    if (!session) return 0;
    return Math.floor(
      (nowMs - new Date(session.startedAt).getTime()) / 1000,
    );
  }, [nowMs, session]);

  if (loading) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center gap-3 py-16">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">
            Starting your AI interview room...
          </p>
        </CardContent>
      </Card>
    );
  }

  if (loadError || !session) {
    return (
      <Card className="mx-auto max-w-xl">
        <CardHeader>
          <CardTitle>Could not open AI interview</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              {loadError || "AI session unavailable."}
            </AlertDescription>
          </Alert>
          <Button variant="outline" onClick={() => router.push("/dashboard")}>
            Back to Dashboard
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <Card>
        <CardContent className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default" className="gap-1.5">
              <Bot className="h-3.5 w-3.5" />
              MockDuo AI Interview
            </Badge>
            <Badge variant="outline">{session.domain}</Badge>
            <Badge variant="secondary">{session.level}</Badge>
            {question && (
              <Badge variant="outline">
                Question {question.question_order} of {TARGET_QUESTIONS}
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-3 py-1.5 font-mono text-sm font-semibold">
              <Clock className="h-4 w-4 text-primary" />
              {formatDuration(elapsedSeconds)}
            </div>

            {ttsSupported && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (voiceEnabled) {
                    stopSpeakingAudio();
                    setVoiceEnabled(false);
                  } else {
                    setVoiceEnabled(true);
                  }
                }}
              >
                {voiceEnabled ? (
                  <Volume2 className="h-4 w-4 text-primary" />
                ) : (
                  <VolumeX className="h-4 w-4 text-muted-foreground" />
                )}
                {voiceEnabled ? "Voice On" : "Voice Muted"}
              </Button>
            )}

            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={submittingTurn}
              onClick={handleEndInterviewNow}
            >
              <PhoneOff className="h-4 w-4" />
              End Interview
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left column: AI Interviewer Card, Voice/Consent Controls & Self Mirror */}
        <div className="space-y-4 lg:col-span-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center justify-between text-base">
                <span className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" />
                  MockDuo AI Interviewer
                </span>
                {ttsSpeaking && (
                  <Badge variant="success">Speaking aloud...</Badge>
                )}
              </CardTitle>
              <CardDescription>
                Asks questions aloud, listens, asks one follow-up, and grades
                meaning cleanly after the session.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 text-xs text-emerald-950">
                <p className="flex items-center gap-1.5 font-semibold text-emerald-900">
                  <ShieldCheck className="h-4 w-4 text-emerald-700" />
                  Fairness &amp; Privacy Guarantee
                </p>
                <p className="mt-1 leading-relaxed">
                  Judges technical meaning only — not English grammar or accent.
                  Video is never saved, and faces, emotions, or eye contact are{" "}
                  <strong>never scored</strong>.
                </p>
              </div>

              {/* Mic & STT Controls */}
              {!sttActive ? (
                <div className="space-y-2 rounded-xl border border-primary/25 bg-accent/35 p-3">
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    By starting voice transcription, your speech is processed via{" "}
                    <strong>Chrome/Edge Web Speech or Deepgram</strong> and sent
                    as text to OpenAI on our server.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleEnableVoiceMic}
                    className="w-full"
                  >
                    <Mic className="h-4 w-4" />
                    {session.p1TranscriptionConsent
                      ? "Start Voice Microphone"
                      : "I Consent — Enable Voice Mic"}
                  </Button>
                </div>
              ) : (
                <div className="space-y-2 rounded-xl border border-border bg-muted/25 p-3">
                  <div className="flex items-center justify-between">
                    <Badge variant="success" className="gap-1">
                      <CheckCircle2 className="h-3 w-3" />
                      Listening ({sttProviderLabel})
                    </Badge>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant={micMuted ? "destructive" : "outline"}
                      size="sm"
                      className="flex-1"
                      onClick={() => setMicMuted((prev) => !prev)}
                    >
                      {micMuted ? (
                        <MicOff className="h-4 w-4" />
                      ) : (
                        <Mic className="h-4 w-4" />
                      )}
                      {micMuted ? "Mic Muted" : "Mute Mic"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={stopTranscription}
                    >
                      Stop
                    </Button>
                  </div>
                </div>
              )}

              {sttError && (
                <Alert variant="warning">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription className="text-xs">
                    {sttError}
                  </AlertDescription>
                </Alert>
              )}

              {/* Optional Local Camera Mirror */}
              <div className="space-y-2 border-t border-border pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">
                    Self Camera Preview (local only)
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={toggleLocalCamera}
                  >
                    {localCamOn ? (
                      <CameraOff className="h-3.5 w-3.5" />
                    ) : (
                      <Camera className="h-3.5 w-3.5" />
                    )}
                    {localCamOn ? "Hide Cam" : "Show Cam"}
                  </Button>
                </div>
                {localCamOn && (
                  <div className="overflow-hidden rounded-xl border border-border bg-slate-950 aspect-video">
                    <video
                      ref={videoRef}
                      autoPlay
                      muted
                      playsInline
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right column: Active Question, Follow-up, Answer Transcript & Coding Editor */}
        <div className="space-y-4 lg:col-span-8">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-lg">
                  {question
                    ? `Question #${question.question_order}`
                    : "Loading Question..."}
                </CardTitle>
                {question && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{question.topic}</Badge>
                    <Badge variant="secondary">{question.level}</Badge>
                    <Badge
                      variant={isFollowUpStage ? "warning" : "default"}
                    >
                      {isFollowUpStage ? "Stage 2: Follow-up" : "Stage 1: Answer"}
                    </Badge>
                  </div>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-5">
              {resumeWarning && (
                <Alert variant="warning">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription className="text-xs leading-relaxed">
                    {resumeWarning}
                  </AlertDescription>
                </Alert>
              )}

              {question && (
                <>
                  {/* Main Question Text + Replay Speech Button */}
                  <div className="space-y-2 rounded-xl border border-border bg-muted/25 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-base font-semibold leading-relaxed text-foreground">
                        {question.prompt}
                      </p>
                      {ttsSupported && voiceEnabled && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="shrink-0"
                          onClick={() =>
                            speakText(
                              `Question ${question.question_order}: ${question.prompt}`,
                            )
                          }
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Read Aloud
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Follow-up Question Card (Appears cleanly in Stage 2) */}
                  {isFollowUpStage && question.follow_up_prompt && (
                    <div className="space-y-2 rounded-xl border border-primary/40 bg-accent/55 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge variant="default" className="gap-1">
                          <Bot className="h-3 w-3" />
                          AI Follow-up Question
                        </Badge>
                        {ttsSupported && voiceEnabled && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              speakText(
                                `Follow up question: ${question.follow_up_prompt}`,
                              )
                            }
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Replay Follow-up
                          </Button>
                        )}
                      </div>
                      <p className="text-sm font-semibold leading-relaxed text-foreground sm:text-base">
                        {question.follow_up_prompt}
                      </p>
                    </div>
                  )}

                  {/* Main Answer Transcript / Editable Box */}
                  {!isFollowUpStage ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Label htmlFor="ai-main-answer">
                          Your Spoken Answer (dictated live or typed fallback)
                        </Label>
                        {session.domain === "DSA" &&
                          question.question_type !== "code" && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setShowCodeEditor((prev) => !prev)
                              }
                            >
                              <Code2 className="h-3.5 w-3.5" />
                              {showCodeEditor
                                ? "Hide Code Scratchpad"
                                : "Open Code Editor"}
                            </Button>
                          )}
                      </div>
                      <textarea
                        id="ai-main-answer"
                        rows={5}
                        value={mainTranscript}
                        onChange={(e) => setMainTranscript(e.target.value)}
                        placeholder={
                          sttActive
                            ? "Speak into your microphone — your words appear here..."
                            : "Enable your Voice Mic on the left or type your explanation here..."
                        }
                        className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                      {interimText && (
                        <p className="text-xs italic text-muted-foreground">
                          Listening: {interimText}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {mainTranscript.trim() && (
                        <div className="rounded-lg border border-border bg-muted/20 p-3 text-xs text-muted-foreground">
                          <strong className="text-foreground">
                            Your Initial Answer:
                          </strong>{" "}
                          {mainTranscript}
                        </div>
                      )}
                      <div className="space-y-2">
                        <Label htmlFor="ai-followup-answer">
                          Your Follow-up Answer (dictated live or typed)
                        </Label>
                        <textarea
                          id="ai-followup-answer"
                          rows={4}
                          value={followUpTranscript}
                          onChange={(e) =>
                            setFollowUpTranscript(e.target.value)
                          }
                          placeholder={
                            sttActive
                              ? "Answer the follow-up question aloud..."
                              : "Type or dictate your follow-up answer here..."
                          }
                          className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                        {interimText && (
                          <p className="text-xs italic text-muted-foreground">
                            Listening: {interimText}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {turnError && (
                    <Alert variant="destructive">
                      <AlertCircle className="h-4 w-4" />
                      <AlertDescription>{turnError}</AlertDescription>
                    </Alert>
                  )}

                  {/* Stage Action Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={submittingTurn}
                      onClick={handleSkipQuestion}
                    >
                      <SkipForward className="h-4 w-4" />
                      Skip Question
                    </Button>

                    {!isFollowUpStage ? (
                      <Button
                        type="button"
                        disabled={submittingTurn}
                        onClick={handleSubmitMainAnswer}
                      >
                        {submittingTurn ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Sparkles className="h-4 w-4" />
                        )}
                        {submittingTurn
                          ? "AI thinking of follow-up..."
                          : "Submit Answer → Follow-up"}
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        disabled={submittingTurn}
                        onClick={handleFinishFollowUp}
                      >
                        {submittingTurn ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4" />
                        )}
                        {submittingTurn
                          ? "Saving & continuing..."
                          : question.question_order >= TARGET_QUESTIONS
                            ? "Finish Interview & View Report"
                            : "Finish Answer → Next Question"}
                      </Button>
                    )}
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* Coding Editor for AI Coding Questions */}
          {question && showCodeEditor && (
            <SharedCodeEditor
              enableLiveKitSync={false}
              sessionId={sessionId}
              sessionQuestionId={question.id}
              viewerRole="P1"
              language={codeLanguage}
              starterCodeMap={question.starter_code_snapshot}
              testCases={question.test_cases_snapshot}
              initialCode={question.p1_code || ""}
              initialRunSummary={question.code_test_summary || null}
              onCodeChange={(code) => setCodeDraft(code)}
              onLanguageChange={handleLanguageChange}
            />
          )}
        </div>
      </div>
    </div>
  );
}
