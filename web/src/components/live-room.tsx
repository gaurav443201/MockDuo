"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  LiveKitRoom,
  RoomAudioRenderer,
  VideoTrack,
  isTrackReference,
  useConnectionState,
  useLocalParticipant,
  useRemoteParticipants,
  useRoomContext,
  useTracks,
} from "@livekit/components-react";
import { ConnectionState, RoomEvent, Track } from "livekit-client";
import {
  AlertCircle,
  BookOpen,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Code2,
  FileText,
  Loader2,
  Mic,
  MicOff,
  PauseCircle,
  PhoneOff,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  User,
} from "lucide-react";
import type {
  ActiveP1QuestionView,
  ActiveP2QuestionView,
  CodeLanguage,
  InterviewSessionSummary,
  Level,
  P2BankQuestion,
  QuestionMark,
  ResumeGeneratedQuestion,
} from "@/types/database";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const SharedCodeEditor = dynamic(
  () => import("@/components/shared-code-editor"),
  {
    ssr: false,
    loading: () => (
      <Card>
        <CardContent className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading collaborative code editor...
        </CardContent>
      </Card>
    ),
  },
);

interface LiveRoomProps {
  sessionId: string;
  userId: string;
}

interface TokenPayload {
  token: string;
  serverUrl: string;
  roomName: string;
  role: "P1" | "P2";
}

interface SessionStatePayload {
  session: InterviewSessionSummary;
  currentQuestion: ActiveP1QuestionView | null;
  questions: ActiveP2QuestionView[] | null;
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

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = String(Math.floor(safe / 60)).padStart(2, "0");
  const secs = String(safe % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

export function LiveRoom({ sessionId, userId }: LiveRoomProps) {
  const router = useRouter();
  const [tokenInfo, setTokenInfo] = useState<TokenPayload | null>(null);
  const [sessionState, setSessionState] = useState<SessionStatePayload | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    const res = await fetch(`/api/sessions/${sessionId}`, {
      cache: "no-store",
    });
    const data = (await res.json().catch(() => null)) as
      | (SessionStatePayload & { error?: string })
      | null;

    if (!res.ok || !data?.session) {
      throw new Error(data?.error || "Could not load interview session.");
    }

    if (data.session.status === "completed") {
      router.replace(`/reports/${sessionId}`);
      return null;
    }

    setSessionState({
      session: data.session,
      currentQuestion: data.currentQuestion,
      questions: data.questions,
    });
    return data;
  }, [router, sessionId]);

  useEffect(() => {
    let cancelled = false;

    async function initRoom() {
      try {
        const [sessionRes, tokenRes] = await Promise.all([
          fetch(`/api/sessions/${sessionId}`, { cache: "no-store" }),
          fetch("/api/livekit/token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId }),
          }),
        ]);

        const sessionData = (await sessionRes.json().catch(() => null)) as
          | (SessionStatePayload & { error?: string })
          | null;

        if (!sessionRes.ok || !sessionData?.session) {
          throw new Error(
            sessionData?.error || "Could not load interview session.",
          );
        }

        if (sessionData.session.status === "completed") {
          router.replace(`/reports/${sessionId}`);
          return;
        }

        const tokenData = (await tokenRes.json().catch(() => null)) as
          | (TokenPayload & { error?: string })
          | null;

        if (!tokenRes.ok || !tokenData?.token) {
          throw new Error(
            tokenData?.error || "Could not obtain LiveKit room token.",
          );
        }

        if (!cancelled) {
          setSessionState({
            session: sessionData.session,
            currentQuestion: sessionData.currentQuestion,
            questions: sessionData.questions,
          });
          setTokenInfo(tokenData);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : "Failed to initialize room.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void initRoom();
    return () => {
      cancelled = true;
    };
  }, [router, sessionId]);

  if (loading) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center gap-3 py-16">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">
            Connecting to your live interview room...
          </p>
        </CardContent>
      </Card>
    );
  }

  if (loadError || !tokenInfo || !sessionState) {
    return (
      <Card className="mx-auto max-w-xl">
        <CardHeader>
          <CardTitle>Could not enter room</CardTitle>
          <CardDescription>
            Check your environment configuration or session status.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              {loadError || "Room connection could not be established."}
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
    <LiveKitRoom
      serverUrl={tokenInfo.serverUrl}
      token={tokenInfo.token}
      audio={true}
      video={true}
      connect={true}
      onError={(err) => setLoadError(err.message)}
    >
      <RoomAudioRenderer />
      <RoomWorkspace
        sessionId={sessionId}
        userId={userId}
        sessionState={sessionState}
        onRefreshSession={refreshSession}
      />
    </LiveKitRoom>
  );
}

interface RoomWorkspaceProps {
  sessionId: string;
  userId: string;
  sessionState: SessionStatePayload;
  onRefreshSession: () => Promise<SessionStatePayload | null>;
}

function RoomWorkspace({
  sessionId,
  userId,
  sessionState,
  onRefreshSession,
}: RoomWorkspaceProps) {
  const router = useRouter();
  const room = useRoomContext();
  const connectionState = useConnectionState();
  const { localParticipant } = useLocalParticipant();
  const remoteParticipants = useRemoteParticipants();
  const cameraTracks = useTracks(
    [{ source: Track.Source.Camera, withPlaceholder: true }],
    { onlySubscribed: false },
  );

  const { session } = sessionState;
  const isP2 = session.viewerRole === "P2";

  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [actionError, setActionError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [ending, setEnding] = useState(false);

  // Live transcription state (P1 captures, P2 displays)
  const [sttActive, setSttActive] = useState(false);
  const [sttProviderLabel, setSttProviderLabel] = useState<string | null>(null);
  const [sttError, setSttError] = useState<string | null>(null);
  const [liveInterim, setLiveInterim] = useState<{
    questionId: string | null;
    text: string;
  }>({ questionId: null, text: "" });
  const [liveFinal, setLiveFinal] = useState<{
    questionId: string | null;
    text: string;
  }>({ questionId: null, text: "" });

  const wsRef = useRef<WebSocket | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const sttStoppingRef = useRef(false);

  // P2 interviewer workspace state
  const [p2Tab, setP2Tab] = useState<"grade" | "bank" | "resume">("grade");
  const [bankQuestions, setBankQuestions] = useState<P2BankQuestion[]>([]);
  const [bankFilterLevel, setBankFilterLevel] = useState<"All" | Level>("All");
  const [bankSearch, setBankSearch] = useState("");
  const [loadingBank, setLoadingBank] = useState(false);
  const [customPrompt, setCustomPrompt] = useState("");
  const [customTopic, setCustomTopic] = useState("Custom");
  const [customLevel, setCustomLevel] = useState<Level>(session.level);
  const [customModelAnswer, setCustomModelAnswer] = useState("");
  const [askingQuestion, setAskingQuestion] = useState(false);
  const [savingMark, setSavingMark] = useState(false);
  const [requestingAiSuggestion, setRequestingAiSuggestion] = useState(false);
  const [resumeQuestions, setResumeQuestions] = useState<
    ResumeGeneratedQuestion[]
  >([]);
  const [generatingResumeQs, setGeneratingResumeQs] = useState(false);
  const [resumeGenWarning, setResumeGenWarning] = useState<string | null>(null);
  const [interviewerCommentDraft, setInterviewerCommentDraft] = useState<string>(
    session.interviewerComment ?? "",
  );
  const [savingComment, setSavingComment] = useState(false);
  const [commentSaved, setCommentSaved] = useState(false);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const lastP1SpeechChunkAtRef = useRef<number | null>(null);

  const currentP2Question = useMemo(() => {
    const list = sessionState.questions ?? [];
    return list.length > 0 ? list[list.length - 1] : null;
  }, [sessionState.questions]);

  const activeQuestionId = isP2
    ? currentP2Question?.id ?? null
    : sessionState.currentQuestion?.id ?? null;

  const activeQuestionIdRef = useRef<string | null>(activeQuestionId);
  useEffect(() => {
    activeQuestionIdRef.current = activeQuestionId;
    lastP1SpeechChunkAtRef.current = null;
  }, [activeQuestionId]);

  const remoteIdentityRef = useRef<string | null>(null);
  useEffect(() => {
    remoteIdentityRef.current = remoteParticipants[0]?.identity ?? null;
  }, [remoteParticipants]);

  // 1-second UI clock for elapsed timer & 2-minute disconnect countdown
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Poll session state + send heartbeat every 5 seconds
  useEffect(() => {
    let active = true;

    async function syncLoop() {
      try {
        await fetch(`/api/sessions/${sessionId}/heartbeat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        if (active) {
          await onRefreshSession();
        }
      } catch {
        // Retry next tick
      }
    }

    const interval = setInterval(syncLoop, 5000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [onRefreshSession, sessionId]);

  // Trigger disconnect hold if browser tab closes unexpectedly
  useEffect(() => {
    function handlePageHide() {
      const payload = JSON.stringify({ action: "leave" });
      void fetch(`/api/sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      });
    }

    window.addEventListener("pagehide", handlePageHide);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [sessionId]);

  // Listen for LiveKit peer connect/disconnect + targeted data packets
  useEffect(() => {
    const decoder = new TextDecoder();

    function handleParticipantDisconnected() {
      void fetch(`/api/sessions/${sessionId}/heartbeat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ peerDisconnected: true }),
      }).then(() => onRefreshSession());
    }

    function handleParticipantConnected() {
      void fetch(`/api/sessions/${sessionId}/heartbeat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }).then(() => onRefreshSession());
    }

    function handleDataReceived(
      payload: Uint8Array,
      _participant?: unknown,
      _kind?: unknown,
      topic?: string,
    ) {
      try {
        const parsed = JSON.parse(decoder.decode(payload)) as {
          type?: string;
          text?: string;
          isFinal?: boolean;
        };

        if (topic === "session-sync") {
          void onRefreshSession();
          return;
        }

        // Only P2 renders P1's live transcript packets.
        if (topic === "p1-transcript" && isP2) {
          const text = parsed.text?.trim() ?? "";
          if (!text) return;
          const qId = activeQuestionIdRef.current;
          if (parsed.isFinal) {
            setLiveFinal((prev) => ({
              questionId: qId,
              text:
                prev.questionId === qId ? `${prev.text} ${text}`.trim() : text,
            }));
            setLiveInterim({ questionId: qId, text: "" });
          } else {
            setLiveInterim({ questionId: qId, text });
          }
        }
      } catch {
        // Ignore malformed packet
      }
    }

    room.on(RoomEvent.ParticipantDisconnected, handleParticipantDisconnected);
    room.on(RoomEvent.ParticipantConnected, handleParticipantConnected);
    room.on(RoomEvent.DataReceived, handleDataReceived);

    return () => {
      room.off(
        RoomEvent.ParticipantDisconnected,
        handleParticipantDisconnected,
      );
      room.off(RoomEvent.ParticipantConnected, handleParticipantConnected);
      room.off(RoomEvent.DataReceived, handleDataReceived);
    };
  }, [isP2, onRefreshSession, room, sessionId]);

  // Load P2 Question Bank once for interviewer
  useEffect(() => {
    if (!isP2) return;
    let active = true;
    async function loadBank() {
      setLoadingBank(true);
      try {
        const res = await fetch(`/api/sessions/${sessionId}/bank`, {
          cache: "no-store",
        });
        const data = (await res.json().catch(() => null)) as {
          questions?: P2BankQuestion[];
        } | null;
        if (active && res.ok && data?.questions) {
          setBankQuestions(data.questions);
        }
      } finally {
        if (active) setLoadingBank(false);
      }
    }
    void loadBank();
    return () => {
      active = false;
    };
  }, [isP2, sessionId]);

  const notifyPeerSync = useCallback(
    async (type: string) => {
      try {
        const encoded = new TextEncoder().encode(JSON.stringify({ type }));
        await localParticipant.publishData(encoded, {
          reliable: true,
          topic: "session-sync",
        });
      } catch {
        // Fallback poll will still sync
      }
    },
    [localParticipant],
  );

  const sendTranscriptToP2 = useCallback(
    async (text: string, isFinal: boolean) => {
      const cleaned = text.trim();
      if (!cleaned) return;

      // Send live speech text strictly to P2 (never broadcast back to P1)
      const p2Identity = remoteIdentityRef.current;
      if (p2Identity) {
        try {
          const encoded = new TextEncoder().encode(
            JSON.stringify({ text: cleaned, isFinal }),
          );
          await localParticipant.publishData(encoded, {
            reliable: isFinal,
            topic: "p1-transcript",
            destinationIdentities: [p2Identity],
          });
        } catch {
          // Persisted call below ensures P2 still receives finalized lines
        }
      }

      if (isFinal) {
        const now = Date.now();
        let speakingSeconds = 0;
        let longPauseCount = 0;
        let longPauseSeconds = 0;

        if (lastP1SpeechChunkAtRef.current !== null) {
          const gapSecs = (now - lastP1SpeechChunkAtRef.current) / 1000;
          if (gapSecs >= 4) {
            longPauseCount = 1;
            longPauseSeconds = Math.round(gapSecs * 10) / 10;
          } else {
            speakingSeconds = Math.round(Math.min(20, Math.max(0.5, gapSecs)) * 10) / 10;
          }
        } else {
          // Estimate duration from word count for the opening finalized chunk
          const words = cleaned.split(/\s+/).filter(Boolean).length;
          speakingSeconds = Math.round(Math.max(1.5, words / 2.2) * 10) / 10;
        }
        lastP1SpeechChunkAtRef.current = now;

        await fetch(`/api/sessions/${sessionId}/transcript`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionQuestionId: activeQuestionIdRef.current,
            text: cleaned,
            speakingSeconds,
            longPauseCount,
            longPauseSeconds,
          }),
        });
        await notifyPeerSync("transcript_saved");
      }
    },
    [localParticipant, notifyPeerSync, sessionId],
  );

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

  useEffect(() => {
    return () => {
      stopTranscription();
    };
  }, [stopTranscription]);

  const startWebSpeechFallback = useCallback(() => {
    const speechWindow = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SpeechRec =
      speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;

    if (!SpeechRec) {
      setSttError(
        "Live transcription needs Chrome/Edge or a DEEPGRAM_API_KEY configured on the server.",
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

      if (interim.trim()) {
        void sendTranscriptToP2(interim, false);
      }
      if (finalChunk.trim()) {
        void sendTranscriptToP2(finalChunk, true);
      }
    };

    recognition.onerror = () => {
      if (!sttStoppingRef.current) {
        setSttError(
          "Browser speech recognition stopped. Click Enable Transcription to restart.",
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
    setSttProviderLabel("Chrome / Edge Speech Fallback");
  }, [sendTranscriptToP2]);

  async function handleEnableTranscription() {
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
        setSttError(errData?.error || "Could not record transcription consent.");
        return;
      }

      await onRefreshSession();

      const sttRes = await fetch("/api/stt/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });

      const sttData = (await sttRes.json().catch(() => null)) as {
        provider?: "deepgram" | "web-speech";
        accessToken?: string;
        error?: string;
      } | null;

      if (!sttRes.ok || !sttData) {
        setSttError(sttData?.error || "Could not start speech transcription.");
        return;
      }

      if (sttData.provider === "deepgram" && sttData.accessToken) {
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
            if (evt.data.size > 0 && socket.readyState === WebSocket.OPEN) {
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
              void sendTranscriptToP2(text, Boolean(parsed.is_final));
            }
          } catch {
            // Ignore non-transcript control frames
          }
        };

        socket.onerror = () => {
          stopTranscription();
          setSttError(
            "Deepgram connection error; switching to browser speech fallback.",
          );
          sttStoppingRef.current = false;
          startWebSpeechFallback();
        };

        socket.onclose = () => {
          if (!sttStoppingRef.current) {
            stopTranscription();
          }
        };
        return;
      }

      startWebSpeechFallback();
    } catch {
      setSttError("Could not access microphone for transcription.");
      stopTranscription();
    }
  }

  async function toggleMic() {
    const next = !micEnabled;
    await localParticipant.setMicrophoneEnabled(next);
    setMicEnabled(next);
  }

  async function toggleCamera() {
    const next = !camEnabled;
    await localParticipant.setCameraEnabled(next);
    setCamEnabled(next);
  }

  async function handleLeaveMeeting() {
    setLeaving(true);
    stopTranscription();
    try {
      await fetch(`/api/sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "leave" }),
      });
      await notifyPeerSync("peer_left");
      await room.disconnect();
      router.push("/dashboard");
    } finally {
      setLeaving(false);
    }
  }

  async function handleEndMeeting() {
    setEnding(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "end",
          interviewerComment: interviewerCommentDraft,
        }),
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setActionError(err?.error || "Could not end the meeting.");
        return;
      }

      await notifyPeerSync("session_ended");
      await room.disconnect();
      router.push(`/reports/${sessionId}`);
    } finally {
      setEnding(false);
    }
  }

  async function handleAskBankQuestion(questionId: string) {
    setAskingQuestion(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/sessions/${sessionId}/question`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        setActionError(data?.error || "Could not ask question.");
        return;
      }
      await onRefreshSession();
      await notifyPeerSync("question_updated");
      setP2Tab("grade");
    } finally {
      setAskingQuestion(false);
    }
  }

  async function handleAskCustomQuestion(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (customPrompt.trim().length < 5) {
      setActionError("Please enter a custom question (at least 5 characters).");
      return;
    }

    setAskingQuestion(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/sessions/${sessionId}/question`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customPrompt: customPrompt.trim(),
          topic: customTopic.trim() || "Custom",
          level: customLevel,
          modelAnswer: customModelAnswer.trim(),
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        setActionError(data?.error || "Could not send custom question.");
        return;
      }

      setCustomPrompt("");
      setCustomModelAnswer("");
      await onRefreshSession();
      await notifyPeerSync("question_updated");
      setP2Tab("grade");
    } finally {
      setAskingQuestion(false);
    }
  }

  const currentPrivateNote = currentP2Question
    ? (noteDrafts[currentP2Question.id] ?? currentP2Question.private_note ?? "")
    : "";

  async function handleGenerateResumeQuestions() {
    setGeneratingResumeQs(true);
    setResumeGenWarning(null);
    setActionError(null);
    try {
      const res = await fetch("/api/ai/resume-questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
      const data = (await res.json().catch(() => null)) as {
        questions?: ResumeGeneratedQuestion[];
        warning?: string | null;
        error?: string;
      } | null;
      if (!res.ok) {
        setActionError(data?.error || "Could not generate resume questions.");
        return;
      }
      setResumeQuestions(data?.questions ?? []);
      if (data?.warning) {
        setResumeGenWarning(data.warning);
      }
    } finally {
      setGeneratingResumeQs(false);
    }
  }

  async function handleAskResumeQuestion(q: ResumeGeneratedQuestion) {
    setAskingQuestion(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/sessions/${sessionId}/question`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customPrompt: q.prompt,
          topic: q.topic || "Resume",
          level: session.level,
          modelAnswer: q.model_answer,
          hints: q.hints,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        setActionError(data?.error || "Could not ask resume question.");
        return;
      }
      await onRefreshSession();
      await notifyPeerSync("question_updated");
      setP2Tab("grade");
    } finally {
      setAskingQuestion(false);
    }
  }

  async function handleSaveInterviewerComment() {
    setSavingComment(true);
    setCommentSaved(false);
    setActionError(null);
    try {
      const res = await fetch(`/api/sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_comment",
          interviewerComment: interviewerCommentDraft,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setActionError(err?.error || "Could not save overall comment.");
        return;
      }
      setCommentSaved(true);
    } finally {
      setSavingComment(false);
    }
  }

  async function handleRequestAiSuggestion() {
    if (!currentP2Question) return;
    setRequestingAiSuggestion(true);
    setActionError(null);
    try {
      const res = await fetch("/api/ai/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          sessionQuestionId: currentP2Question.id,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        setActionError(data?.error || "Could not get AI mark suggestion.");
        return;
      }
      await onRefreshSession();
    } finally {
      setRequestingAiSuggestion(false);
    }
  }

  async function handleSaveMark(mark?: QuestionMark) {
    if (!currentP2Question) return;
    setSavingMark(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/sessions/${sessionId}/mark`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionQuestionId: currentP2Question.id,
          mark,
          privateNote: currentPrivateNote,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        setActionError(data?.error || "Could not save grade.");
        return;
      }
      await onRefreshSession();
    } finally {
      setSavingMark(false);
    }
  }

  async function handleToggleCodeEditor(nextOpen: boolean) {
    setActionError(null);
    const res = await fetch(`/api/sessions/${sessionId}/editor`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isCodeEditorOpen: nextOpen }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      setActionError(err?.error || "Could not toggle code editor.");
      return;
    }
    await onRefreshSession();
    await notifyPeerSync("editor_toggled");
  }

  async function handleEditorLanguageChange(lang: CodeLanguage) {
    const res = await fetch(`/api/sessions/${sessionId}/editor`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ codeLanguage: lang }),
    });
    if (res.ok) {
      await onRefreshSession();
      await notifyPeerSync("editor_language");
    }
  }

  const elapsedSeconds = Math.floor(
    (nowMs - new Date(session.startedAt).getTime()) / 1000,
  );

  const holdSecondsLeft =
    session.status === "paused_disconnect" && session.disconnectHoldUntil
      ? Math.max(
          0,
          Math.ceil(
            (new Date(session.disconnectHoldUntil).getTime() - nowMs) / 1000,
          ),
        )
      : null;

  const filteredBank = bankQuestions.filter((q) => {
    const matchesLevel =
      bankFilterLevel === "All" || q.level === bankFilterLevel;
    const term = bankSearch.trim().toLowerCase();
    const matchesTerm =
      !term ||
      q.prompt.toLowerCase().includes(term) ||
      q.topic.toLowerCase().includes(term);
    return matchesLevel && matchesTerm;
  });

  const dbTranscript = currentP2Question?.p1_transcript?.trim() || "";
  const optimisticFinal =
    liveFinal.questionId === activeQuestionId ? liveFinal.text.trim() : "";
  const combinedP2Transcript =
    dbTranscript.length >= optimisticFinal.length
      ? dbTranscript
      : optimisticFinal;
  const liveInterimText =
    liveInterim.questionId === activeQuestionId ? liveInterim.text : "";

  return (
    <div className="space-y-5">
      {/* Top Room Header Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-4 shadow-xs lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant="default">
            {isP2 ? "You: Interviewer (P2)" : "You: Interviewee (P1)"}
          </Badge>
          <Badge variant="outline">{session.domain}</Badge>
          <Badge variant="secondary">{session.level}</Badge>

          <span className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-2.5 py-1 font-mono text-xs font-semibold">
            <Clock className="h-3.5 w-3.5 text-primary" />
            {formatDuration(elapsedSeconds)}
          </span>

          <Badge
            variant={
              connectionState === ConnectionState.Connected
                ? "success"
                : "warning"
            }
          >
            {connectionState === ConnectionState.Connected
              ? "Live Connected"
              : "Connecting..."}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 text-xs text-muted-foreground">
            <strong className="text-foreground">P1:</strong> {session.p1Name}
            {" · "}
            <strong className="text-foreground">P2:</strong> {session.p2Name}
          </span>

          <Button
            type="button"
            variant={micEnabled ? "outline" : "destructive"}
            size="sm"
            onClick={toggleMic}
          >
            {micEnabled ? (
              <Mic className="h-4 w-4" />
            ) : (
              <MicOff className="h-4 w-4" />
            )}
            {micEnabled ? "Mute" : "Unmute"}
          </Button>

          <Button
            type="button"
            variant={camEnabled ? "outline" : "destructive"}
            size="sm"
            onClick={toggleCamera}
          >
            {camEnabled ? (
              <Camera className="h-4 w-4" />
            ) : (
              <CameraOff className="h-4 w-4" />
            )}
            {camEnabled ? "Cam On" : "Cam Off"}
          </Button>

          {isP2 && (
            <Button
              type="button"
              variant={session.isCodeEditorOpen ? "default" : "outline"}
              size="sm"
              onClick={() =>
                void handleToggleCodeEditor(!session.isCodeEditorOpen)
              }
            >
              <Code2 className="h-4 w-4" />
              {session.isCodeEditorOpen ? "Close Code Editor" : "Open Code Editor"}
            </Button>
          )}

          {!isP2 ? (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={handleLeaveMeeting}
              disabled={leaving}
            >
              <PhoneOff className="h-4 w-4" />
              {leaving ? "Leaving..." : "Leave meeting"}
            </Button>
          ) : (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={handleEndMeeting}
              disabled={ending}
            >
              <PhoneOff className="h-4 w-4" />
              {ending ? "Ending..." : "End meeting"}
            </Button>
          )}
        </div>
      </div>

      {/* 2-Minute Disconnect Hold Banner */}
      {session.status === "paused_disconnect" && holdSecondsLeft !== null && (
        <Alert variant="warning">
          <PauseCircle className="h-4 w-4" />
          <AlertTitle>
            {session.disconnectedUserId === userId
              ? "Reconnecting your session..."
              : "Peer disconnected — holding room for 2 minutes"}
          </AlertTitle>
          <AlertDescription>
            Time remaining to reconnect:{" "}
            <strong className="font-mono">
              {formatDuration(holdSecondsLeft)}
            </strong>
            . If they do not return in time, the completed questions will be
            saved to the final report automatically.
          </AlertDescription>
        </Alert>
      )}

      {actionError && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      )}

      {/* Main Split: Video + Role Cockpit */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Video Tiles + P1 Question/Consent */}
        <div
          className={cn(
            "space-y-5",
            isP2 ? "lg:col-span-5" : "lg:col-span-12",
          )}
        >
          <div
            className={cn(
              "grid gap-4",
              isP2 ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-1" : "grid-cols-1 md:grid-cols-2",
            )}
          >
            {cameraTracks.map((trackRef) => {
              const isLocal = trackRef.participant.isLocal;
              const hasActiveVideo =
                isTrackReference(trackRef) && !trackRef.publication.isMuted;

              let tileRoleLabel = "";
              try {
                const parsed = JSON.parse(
                  trackRef.participant.metadata || "{}",
                ) as { role?: string };
                if (parsed.role) tileRoleLabel = parsed.role;
              } catch {
                // Ignore metadata parse errors
              }

              return (
                <div
                  key={trackRef.participant.identity}
                  className="relative aspect-video overflow-hidden rounded-2xl border border-border bg-slate-950 shadow-sm"
                >
                  {hasActiveVideo ? (
                    <VideoTrack
                      trackRef={trackRef}
                      className={cn(
                        "h-full w-full object-cover",
                        isLocal && "-scale-x-100",
                      )}
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-2 bg-slate-900 text-slate-300">
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-800">
                        <User className="h-6 w-6" />
                      </span>
                      <p className="text-sm font-medium">
                        {trackRef.participant.name || "Participant"}
                      </p>
                      <p className="text-xs text-slate-400">Camera off</p>
                    </div>
                  )}

                  <div className="absolute bottom-3 left-3 flex items-center gap-2">
                    <span className="rounded-md bg-slate-900/80 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-xs">
                      {trackRef.participant.name || "Participant"}
                      {isLocal ? " (You)" : ""}
                    </span>
                    {tileRoleLabel && (
                      <Badge variant="secondary" className="text-[11px]">
                        {tileRoleLabel}
                      </Badge>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* P1 View: Current Question + Speech Consent (NEVER model answers or marks) */}
          {!isP2 && (
            <div className="grid gap-5 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-base">Current Question</CardTitle>
                    {sessionState.currentQuestion && (
                      <Badge variant="outline">
                        #{sessionState.currentQuestion.question_order} &middot;{" "}
                        {sessionState.currentQuestion.topic}
                      </Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  {sessionState.currentQuestion ? (
                    <p className="text-base font-medium leading-relaxed text-foreground">
                      {sessionState.currentQuestion.prompt}
                    </p>
                  ) : (
                    <div className="rounded-xl border border-dashed border-border bg-muted/30 p-6 text-center text-sm text-muted-foreground">
                      Waiting for {session.p2Name} to ask the first question...
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <ShieldAlert className="h-4 w-4 text-primary" />
                      Voice Transcription
                    </CardTitle>
                    <Badge variant={sttActive ? "success" : "outline"}>
                      {sttActive
                        ? sttProviderLabel || "Active"
                        : "Off (consent needed)"}
                    </Badge>
                  </div>
                  <CardDescription>
                    An outside speech-to-text service (Deepgram, or Chrome/Edge
                    fallback) processes your mic speech and sends the text only
                    to your interviewer and final report.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {sttError && (
                    <Alert variant="warning">
                      <AlertCircle className="h-4 w-4" />
                      <AlertDescription>{sttError}</AlertDescription>
                    </Alert>
                  )}

                  {!sttActive ? (
                    <Button
                      type="button"
                      onClick={handleEnableTranscription}
                      className="w-full sm:w-auto"
                    >
                      <Mic className="h-4 w-4" />
                      I consent — Enable transcription
                    </Button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" />
                        Streaming speech to interviewer only
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={stopTranscription}
                      >
                        Stop transcription
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </div>

        {/* P2 Interviewer Cockpit */}
        {isP2 && (
          <div className="space-y-4 lg:col-span-7">
            {/* Tabs */}
            <div className="flex flex-wrap gap-2 rounded-xl border border-border bg-card p-1.5">
              <button
                type="button"
                onClick={() => setP2Tab("grade")}
                className={cn(
                  "flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:text-sm cursor-pointer",
                  p2Tab === "grade"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted",
                )}
              >
                Current &amp; Grade
              </button>
              <button
                type="button"
                onClick={() => setP2Tab("bank")}
                className={cn(
                  "flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:text-sm cursor-pointer",
                  p2Tab === "bank"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted",
                )}
              >
                Question Bank ({bankQuestions.length})
              </button>
              <button
                type="button"
                onClick={() => setP2Tab("resume")}
                className={cn(
                  "flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:text-sm cursor-pointer",
                  p2Tab === "resume"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted",
                )}
              >
                P1 Resume
              </button>
            </div>

            {/* Tab 1: Current Question, Model Answer, Live Transcript & Marking */}
            {p2Tab === "grade" && (
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-base">
                      {currentP2Question
                        ? `Question #${currentP2Question.question_order}`
                        : "No active question yet"}
                    </CardTitle>
                    {currentP2Question && (
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">
                          {currentP2Question.topic}
                        </Badge>
                        <Badge variant="secondary">
                          {currentP2Question.level} &middot;{" "}
                          {currentP2Question.points_possible} pts
                        </Badge>
                      </div>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="space-y-5">
                  {!currentP2Question ? (
                    <div className="rounded-xl border border-dashed border-border bg-muted/30 p-8 text-center">
                      <BookOpen className="mx-auto h-7 w-7 text-primary" />
                      <p className="mt-3 text-sm font-semibold">
                        Ask your first question
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Open the Question Bank tab to pick a curated question
                        (with model answer) or write a custom one.
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setP2Tab("bank")}
                        className="mt-4"
                      >
                        Browse Question Bank
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="rounded-xl border border-border bg-muted/20 p-4">
                        <p className="text-sm font-semibold leading-relaxed text-foreground">
                          {currentP2Question.prompt}
                        </p>
                      </div>

                      {/* Model Answer & Hints (P2 only) */}
                      <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                          Model Answer (P2 Only)
                        </p>
                        <p className="text-sm leading-relaxed text-emerald-950">
                          {currentP2Question.model_answer_snapshot ||
                            "No preset model answer for this custom question."}
                        </p>
                        {currentP2Question.hints_snapshot.length > 0 && (
                          <div className="pt-2">
                            <p className="text-xs font-semibold text-emerald-800">
                              Hints:
                            </p>
                            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-emerald-900">
                              {currentP2Question.hints_snapshot.map((hint) => (
                                <li key={hint}>{hint}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      {/* Live Transcript of P1 */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                            Live Transcript of {session.p1Name}
                          </Label>
                          <Badge variant="outline" className="text-[11px]">
                            P2 View Only
                          </Badge>
                        </div>
                        <div className="min-h-[88px] rounded-xl border border-border bg-background p-3.5 text-sm leading-relaxed">
                          {combinedP2Transcript || liveInterimText ? (
                            <p>
                              <span>{combinedP2Transcript}</span>{" "}
                              {liveInterimText && (
                                <span className="text-muted-foreground italic">
                                  {liveInterimText}
                                </span>
                              )}
                            </p>
                          ) : (
                            <p className="text-xs text-muted-foreground">
                              Waiting for P1 to enable transcription and speak...
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Private Note */}
                      <div className="space-y-2">
                        <Label htmlFor="p2-private-note">
                          Private note (only visible to you)
                        </Label>
                        <textarea
                          id="p2-private-note"
                          rows={2}
                          value={currentPrivateNote}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            setNoteDrafts((prev) => ({
                              ...prev,
                              [currentP2Question.id]: nextVal,
                            }));
                          }}
                          placeholder="Jot quick feedback for yourself..."
                          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </div>

                      {/* AI Suggestion (P2 only — P2 decides final mark) */}
                      <div className="space-y-2 rounded-xl border border-primary/25 bg-accent/35 p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-foreground">
                            <Sparkles className="h-3.5 w-3.5 text-primary" />
                            AI Answer Check Suggestion (You Decide)
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={requestingAiSuggestion}
                            onClick={handleRequestAiSuggestion}
                          >
                            {requestingAiSuggestion ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5" />
                            )}
                            {requestingAiSuggestion
                              ? "Checking..."
                              : currentP2Question.ai_feedback
                                ? "Refresh AI Suggestion"
                                : "Get AI Suggestion"}
                          </Button>
                        </div>

                        {currentP2Question.ai_feedback ? (
                          <div className="space-y-1.5 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="outline">
                                Suggested mark:{" "}
                                {currentP2Question.ai_feedback.mark}
                              </Badge>
                              <Badge variant="secondary">
                                Topic: {currentP2Question.ai_feedback.topic}
                              </Badge>
                            </div>
                            {currentP2Question.ai_feedback.covered_points
                              .length > 0 && (
                              <p className="text-emerald-800">
                                <strong>Covered:</strong>{" "}
                                {currentP2Question.ai_feedback.covered_points.join(
                                  " · ",
                                )}
                              </p>
                            )}
                            {currentP2Question.ai_feedback.missed_points
                              .length > 0 && (
                              <p className="text-amber-800">
                                <strong>Missed:</strong>{" "}
                                {currentP2Question.ai_feedback.missed_points.join(
                                  " · ",
                                )}
                              </p>
                            )}
                            <p className="text-muted-foreground">
                              <strong>Tip:</strong>{" "}
                              {currentP2Question.ai_feedback.tip}
                            </p>
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            Optional: compare P1&apos;s answer against the model
                            answer with AI. Your manual mark below is always
                            final.
                          </p>
                        )}
                      </div>

                      {/* Marking Buttons */}
                      <div className="space-y-2.5 border-t border-border pt-4">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>Mark this answer:</span>
                          {currentP2Question.mark && (
                            <Badge variant="success">
                              Marked: {currentP2Question.mark} (
                              {currentP2Question.points_earned}/
                              {currentP2Question.points_possible} pts)
                            </Badge>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          <Button
                            type="button"
                            size="sm"
                            disabled={savingMark}
                            variant={
                              currentP2Question.mark === "correct"
                                ? "default"
                                : "outline"
                            }
                            onClick={() => handleSaveMark("correct")}
                            className="border-emerald-300"
                          >
                            Correct
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={savingMark}
                            variant={
                              currentP2Question.mark === "partial"
                                ? "default"
                                : "outline"
                            }
                            onClick={() => handleSaveMark("partial")}
                          >
                            Partially correct
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={savingMark}
                            variant={
                              currentP2Question.mark === "wrong"
                                ? "destructive"
                                : "outline"
                            }
                            onClick={() => handleSaveMark("wrong")}
                          >
                            Wrong
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={savingMark}
                            variant={
                              currentP2Question.mark === "skipped"
                                ? "secondary"
                                : "outline"
                            }
                            onClick={() => handleSaveMark("skipped")}
                          >
                            Skip
                          </Button>
                        </div>

                        <div className="flex justify-end pt-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setP2Tab("bank")}
                          >
                            <Plus className="h-4 w-4" />
                            Pick next question
                          </Button>
                        </div>
                      </div>
                    </>
                  )}

                  {/* Overall Interviewer Comment (Public to P1 on report) */}
                  <div className="space-y-2 border-t border-border pt-4">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="p2-public-comment">
                        Overall Interviewer Comment (shown on {session.p1Name}
                        &apos;s report)
                      </Label>
                      {commentSaved && (
                        <Badge variant="success" className="text-[11px]">
                          Saved
                        </Badge>
                      )}
                    </div>
                    <textarea
                      id="p2-public-comment"
                      rows={2}
                      value={interviewerCommentDraft}
                      onChange={(e) => {
                        setInterviewerCommentDraft(e.target.value);
                        setCommentSaved(false);
                      }}
                      placeholder="Write overall summary feedback for the candidate's final report (also saved when you click End Meeting)..."
                      maxLength={1200}
                      className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={savingComment}
                      onClick={handleSaveInterviewerComment}
                    >
                      {savingComment ? "Saving comment..." : "Save Comment"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Tab 2: Question Bank & Custom Question */}
            {p2Tab === "bank" && (
              <div className="space-y-4">
                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle className="text-base">
                          Questions Based on {session.p1Name}&apos;s Resume
                        </CardTitle>
                        <CardDescription>
                          Reads {session.p1Name}&apos;s resume on the server
                          (email, phone &amp; address redacted) to craft
                          tailored questions.
                        </CardDescription>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        disabled={generatingResumeQs}
                        onClick={handleGenerateResumeQuestions}
                      >
                        {generatingResumeQs ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Sparkles className="h-4 w-4" />
                        )}
                        {generatingResumeQs
                          ? "Generating..."
                          : "Generate Resume Questions"}
                      </Button>
                    </div>
                  </CardHeader>
                  {(resumeGenWarning || resumeQuestions.length > 0) && (
                    <CardContent className="space-y-3">
                      {resumeGenWarning && (
                        <Alert variant="warning">
                          <AlertCircle className="h-4 w-4" />
                          <AlertDescription className="text-xs leading-relaxed">
                            {resumeGenWarning}
                          </AlertDescription>
                        </Alert>
                      )}
                      {resumeQuestions.map((rq, idx) => (
                        <div
                          key={`rq-${idx}`}
                          className="space-y-2 rounded-xl border border-primary/25 bg-accent/25 p-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <Badge variant="outline">Resume</Badge>
                              <Badge variant="secondary">{rq.topic}</Badge>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              disabled={askingQuestion}
                              onClick={() => handleAskResumeQuestion(rq)}
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                              Ask
                            </Button>
                          </div>
                          <p className="text-sm font-medium text-foreground">
                            {rq.prompt}
                          </p>
                          <details className="text-xs text-muted-foreground">
                            <summary className="cursor-pointer font-medium text-primary">
                              Preview suggested model answer
                            </summary>
                            <p className="mt-1.5 leading-relaxed text-foreground/90">
                              {rq.model_answer}
                            </p>
                          </details>
                        </div>
                      ))}
                    </CardContent>
                  )}
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">
                      Ask a custom question
                    </CardTitle>
                    <CardDescription>
                      Write your own prompt for {session.p1Name}.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <form
                      onSubmit={handleAskCustomQuestion}
                      className="space-y-3"
                    >
                      <Input
                        placeholder="Type your interview question..."
                        value={customPrompt}
                        onChange={(e) => setCustomPrompt(e.target.value)}
                      />
                      <div className="grid gap-2 sm:grid-cols-2">
                        <Input
                          placeholder="Topic (e.g., Trees, Hooks)"
                          value={customTopic}
                          onChange={(e) => setCustomTopic(e.target.value)}
                        />
                        <select
                          value={customLevel}
                          onChange={(e) =>
                            setCustomLevel(e.target.value as Level)
                          }
                          aria-label="Custom question difficulty"
                          className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                        >
                          <option value="Easy">Easy (10 pts)</option>
                          <option value="Medium">Medium (20 pts)</option>
                          <option value="Hard">Hard (30 pts)</option>
                        </select>
                      </div>
                      <Input
                        placeholder="Optional reference answer for the final report..."
                        value={customModelAnswer}
                        onChange={(e) => setCustomModelAnswer(e.target.value)}
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={askingQuestion}
                      >
                        <Send className="h-4 w-4" />
                        Ask custom question
                      </Button>
                    </form>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">
                      {session.domain} Question Bank
                    </CardTitle>
                    <div className="flex flex-col gap-2 pt-2 sm:flex-row">
                      <Input
                        placeholder="Search topic or prompt..."
                        value={bankSearch}
                        onChange={(e) => setBankSearch(e.target.value)}
                      />
                      <div className="flex gap-1.5">
                        {(["All", "Easy", "Medium", "Hard"] as const).map(
                          (lvl) => (
                            <Button
                              key={lvl}
                              type="button"
                              size="sm"
                              variant={
                                bankFilterLevel === lvl ? "default" : "outline"
                              }
                              onClick={() => setBankFilterLevel(lvl)}
                            >
                              {lvl}
                            </Button>
                          ),
                        )}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="max-h-[460px] space-y-3 overflow-y-auto">
                    {loadingBank ? (
                      <div className="flex items-center justify-center py-8">
                        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                      </div>
                    ) : (
                      filteredBank.map((q) => (
                        <div
                          key={q.id}
                          className="space-y-2 rounded-xl border border-border p-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              {q.type === "code" && (
                                <Badge variant="default">Coding</Badge>
                              )}
                              <Badge variant="outline">{q.topic}</Badge>
                              <Badge variant="secondary">{q.level}</Badge>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              disabled={askingQuestion}
                              onClick={() => handleAskBankQuestion(q.id)}
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                              Ask
                            </Button>
                          </div>
                          <p className="text-sm font-medium text-foreground">
                            {q.prompt}
                          </p>
                          <details className="text-xs text-muted-foreground">
                            <summary className="cursor-pointer font-medium text-primary">
                              Preview model answer
                            </summary>
                            <p className="mt-1.5 leading-relaxed text-foreground/90">
                              {q.model_answer}
                            </p>
                          </details>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Tab 3: Candidate Resume (P2 only, short-lived link, no download button) */}
            {p2Tab === "resume" && (
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">
                        {session.p1Name}&apos;s Resume
                      </CardTitle>
                      <CardDescription>
                        View-only during the active interview. Expires
                        immediately when the session ends.
                      </CardDescription>
                    </div>
                    <Badge variant="secondary">View only</Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  {session.p1HasResume ? (
                    <iframe
                      src={`/api/sessions/${session.id}/p1-resume#toolbar=0&navpanes=0`}
                      title="Candidate Resume PDF"
                      className="h-[520px] w-full rounded-xl border border-border bg-white"
                    />
                  ) : (
                    <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
                      <FileText className="mx-auto h-7 w-7 text-muted-foreground/60" />
                      <p className="mt-2 font-medium text-foreground">
                        No resume uploaded
                      </p>
                      <p className="mt-1 text-xs">
                        {session.p1Name} has not uploaded a PDF resume on their
                        profile yet.
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>

      {/* Shared Monaco + Yjs Collaborative Code Editor (opens for both when P2 enables it) */}
      {session.isCodeEditorOpen && (
        <SharedCodeEditor
          key={activeQuestionId ?? "scratch"}
          sessionId={session.id}
          sessionQuestionId={activeQuestionId}
          viewerRole={session.viewerRole}
          language={session.codeLanguage}
          starterCodeMap={
            isP2
              ? currentP2Question?.starter_code_snapshot
              : sessionState.currentQuestion?.starter_code_snapshot
          }
          testCases={
            isP2
              ? currentP2Question?.test_cases_snapshot
              : sessionState.currentQuestion?.test_cases_snapshot
          }
          initialCode={
            isP2
              ? currentP2Question?.p1_code
              : sessionState.currentQuestion?.p1_code
          }
          initialRunSummary={
            isP2 ? currentP2Question?.code_test_summary : null
          }
          onLanguageChange={handleEditorLanguageChange}
          onCloseEditor={
            isP2 ? () => handleToggleCodeEditor(false) : undefined
          }
        />
      )}
    </div>
  );
}
