"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Editor, { loader, type OnMount } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import * as Y from "yjs";
import { MonacoBinding } from "y-monaco";
import { useLocalParticipant, useRoomContext } from "@livekit/components-react";
import { RoomEvent } from "livekit-client";
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  Loader2,
  Play,
  RotateCcw,
  Terminal,
  XCircle,
} from "lucide-react";
import {
  CODE_LANGUAGES,
  type CodeLanguage,
  type CodeRunSummary,
  type CodeTestCase,
  type SessionRole,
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
import { cn } from "@/lib/utils";

// Configure @monaco-editor/react to use the installed monaco-editor package
// locally in the browser rather than fetching from an external CDN.
if (typeof window !== "undefined") {
  const win = window as unknown as {
    MonacoEnvironment?: {
      getWorker: (workerId: string, label: string) => Worker;
    };
  };

  win.MonacoEnvironment = {
    getWorker(_workerId: string, label: string) {
      if (label === "typescript" || label === "javascript") {
        return new Worker(
          new URL(
            "monaco-editor/language/typescript/ts.worker.js",
            import.meta.url,
          ),
          { type: "module" },
        );
      }
      return new Worker(
        new URL(
          "monaco-editor/editor/editor.worker.js",
          import.meta.url,
        ),
        { type: "module" },
      );
    },
  };

  loader.config({ monaco });
}

const LANGUAGE_LABELS: Record<CodeLanguage, string> = {
  javascript: "JavaScript (Node.js)",
  typescript: "TypeScript",
  python: "Python 3",
  cpp: "C++ (GCC)",
  java: "Java (OpenJDK)",
};

const DEFAULT_FALLBACK_CODE: Record<CodeLanguage, string> = {
  javascript: `// Write JavaScript here\nconsole.log("Hello MockDuo");\n`,
  typescript: `// Write TypeScript here\nconst msg: string = "Hello MockDuo";\nconsole.log(msg);\n`,
  python: `# Write Python 3 here\nprint("Hello MockDuo")\n`,
  cpp: `#include <iostream>\nusing namespace std;\n\nint main() {\n    cout << "Hello MockDuo" << endl;\n    return 0;\n}\n`,
  java: `public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello MockDuo");\n    }\n}\n`,
};

const SYNC_REQUEST = 1;
const SYNC_UPDATE = 2;

function wrapPacket(typeByte: number, body?: Uint8Array): Uint8Array {
  const len = body ? body.length : 0;
  const out = new Uint8Array(1 + len);
  out[0] = typeByte;
  if (body) {
    out.set(body, 1);
  }
  return out;
}

export interface SharedCodeEditorProps {
  enableLiveKitSync?: boolean;
  sessionId: string;
  sessionQuestionId: string | null;
  viewerRole: SessionRole;
  language: CodeLanguage;
  starterCodeMap?: Partial<Record<CodeLanguage, string>>;
  testCases?: CodeTestCase[];
  initialCode?: string;
  initialRunSummary?: CodeRunSummary | null;
  onCodeChange?: (code: string) => void;
  onLanguageChange: (lang: CodeLanguage) => Promise<void>;
  onCloseEditor?: () => Promise<void>;
}

interface SyncAdapter {
  bindRoomSync: (params: {
    ydoc: Y.Doc;
    yText: Y.Text;
    onRemoteRunSummary: (summary: CodeRunSummary) => void;
  }) => () => void;
  publishUpdate: (update: Uint8Array) => void;
  publishRunSummary: (summary: CodeRunSummary) => Promise<void>;
}

export default function SharedCodeEditor(props: SharedCodeEditorProps) {
  if (props.enableLiveKitSync === false) {
    return <StandaloneCodeEditor {...props} />;
  }
  return <PeerCodeEditor {...props} />;
}

function PeerCodeEditor(props: SharedCodeEditorProps) {
  const room = useRoomContext();
  const { localParticipant } = useLocalParticipant();

  const sendYjsPacket = useCallback(
    async (packet: Uint8Array) => {
      try {
        await localParticipant.publishData(
          packet as Uint8Array<ArrayBuffer>,
          {
            reliable: true,
            topic: "yjs-code",
          },
        );
      } catch {
        // Ignore transient publish failure
      }
    },
    [localParticipant],
  );

  const syncAdapter: SyncAdapter = {
    bindRoomSync: ({ ydoc, yText, onRemoteRunSummary }) => {
      const handleDataReceived = (
        payload: Uint8Array,
        _participant?: unknown,
        _kind?: unknown,
        topic?: string,
      ) => {
        if (topic === "yjs-code" && payload.length > 0) {
          const msgType = payload[0];
          if (msgType === SYNC_REQUEST) {
            if (yText.length > 0) {
              const fullState = Y.encodeStateAsUpdate(ydoc);
              void sendYjsPacket(wrapPacket(SYNC_UPDATE, fullState));
            }
            return;
          }
          if (msgType === SYNC_UPDATE) {
            Y.applyUpdate(ydoc, payload.subarray(1), "remote");
            return;
          }
        }

        if (topic === "code-run-result") {
          try {
            const decoded = JSON.parse(
              new TextDecoder().decode(payload),
            ) as CodeRunSummary;
            onRemoteRunSummary(decoded);
          } catch {
            // Ignore malformed packet
          }
        }
      };

      room.on(RoomEvent.DataReceived, handleDataReceived);
      void sendYjsPacket(wrapPacket(SYNC_REQUEST));

      return () => {
        room.off(RoomEvent.DataReceived, handleDataReceived);
      };
    },
    publishUpdate: (update) => {
      void sendYjsPacket(wrapPacket(SYNC_UPDATE, update));
    },
    publishRunSummary: async (summary) => {
      try {
        const bytes = new TextEncoder().encode(JSON.stringify(summary));
        await localParticipant.publishData(bytes, {
          reliable: true,
          topic: "code-run-result",
        });
      } catch {
        // Ignore broadcast error
      }
    },
  };

  return <CodeEditorSurface {...props} isPeerSync syncAdapter={syncAdapter} />;
}

function StandaloneCodeEditor(props: SharedCodeEditorProps) {
  return <CodeEditorSurface {...props} isPeerSync={false} />;
}

interface CodeEditorSurfaceProps extends SharedCodeEditorProps {
  isPeerSync: boolean;
  syncAdapter?: SyncAdapter;
}

function CodeEditorSurface({
  isPeerSync,
  syncAdapter,
  sessionId,
  sessionQuestionId,
  viewerRole,
  language,
  starterCodeMap,
  testCases = [],
  initialCode = "",
  initialRunSummary = null,
  onCodeChange,
  onLanguageChange,
  onCloseEditor,
}: CodeEditorSurfaceProps) {
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const ydocRef = useRef<Y.Doc | null>(null);
  const bindingRef = useRef<MonacoBinding | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncAdapterRef = useRef(syncAdapter);
  const onCodeChangeRef = useRef(onCodeChange);
  useEffect(() => {
    syncAdapterRef.current = syncAdapter;
    onCodeChangeRef.current = onCodeChange;
  });

  const [editorReady, setEditorReady] = useState(false);
  const [running, setRunning] = useState(false);
  const [savingCode, setSavingCode] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [limitReached, setLimitReached] = useState(false);
  const [usedToday, setUsedToday] = useState<number | null>(null);
  const [dailyLimit, setDailyLimit] = useState<number>(15);
  const [customStdin, setCustomStdin] = useState("");
  const [useCustomStdin, setUseCustomStdin] = useState(false);
  const [runSummary, setRunSummary] = useState<CodeRunSummary | null>(
    initialRunSummary,
  );

  const docKey = sessionQuestionId ? `code-${sessionQuestionId}` : "code-scratch";

  const persistCodeSnapshot = useCallback(
    async (codeText: string, lang: CodeLanguage) => {
      if (!sessionQuestionId) return;
      setSavingCode(true);
      try {
        await fetch("/api/code/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            sessionQuestionId,
            code: codeText,
            language: lang,
          }),
        });
      } finally {
        setSavingCode(false);
      }
    },
    [sessionId, sessionQuestionId],
  );

  // Load current daily run usage on mount
  useEffect(() => {
    let active = true;
    async function loadUsage() {
      try {
        const res = await fetch("/api/code/run", { cache: "no-store" });
        const data = (await res.json().catch(() => null)) as {
          usedToday?: number;
          dailyLimit?: number;
        } | null;
        if (active && res.ok && data) {
          setUsedToday(data.usedToday ?? 0);
          setDailyLimit(data.dailyLimit ?? 15);
          if ((data.usedToday ?? 0) >= (data.dailyLimit ?? 15)) {
            setLimitReached(true);
          }
        }
      } catch {
        // Ignore usage lookup error
      }
    }
    void loadUsage();
    return () => {
      active = false;
    };
  }, []);

  // Initialize Y.Doc + MonacoBinding (+ optional LiveKit Yjs sync)
  useEffect(() => {
    if (!editorReady || !editorRef.current) return;
    const editor = editorRef.current;
    const model = editor.getModel();
    if (!model) return;

    const ydoc = new Y.Doc();
    ydocRef.current = ydoc;
    const yText = ydoc.getText(docKey);

    const binding = new MonacoBinding(yText, model, new Set([editor]), null);
    bindingRef.current = binding;

    const handleDocUpdate = (update: Uint8Array, origin: unknown) => {
      onCodeChangeRef.current?.(yText.toString());

      if (origin === "remote") return;
      syncAdapterRef.current?.publishUpdate(update);

      // Debounce persisting P1's latest code to Postgres
      if (viewerRole === "P1" && sessionQuestionId) {
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => {
          void persistCodeSnapshot(yText.toString(), language);
        }, 2000);
      }
    };

    ydoc.on("update", handleDocUpdate);

    const unbindRoom = syncAdapterRef.current?.bindRoomSync({
      ydoc,
      yText,
      onRemoteRunSummary: (summary) => setRunSummary(summary),
    });

    // Seed starter or previously saved code on P1 if still empty after sync handshake
    const seedTimer = setTimeout(
      () => {
        if (viewerRole === "P1" && yText.length === 0) {
          const seedText =
            initialCode ||
            starterCodeMap?.[language] ||
            DEFAULT_FALLBACK_CODE[language];
          ydoc.transact(() => {
            yText.insert(0, seedText);
          }, "seed");
          onCodeChangeRef.current?.(seedText);
        }
      },
      isPeerSync ? 550 : 80,
    );

    return () => {
      clearTimeout(seedTimer);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      unbindRoom?.();
      ydoc.off("update", handleDocUpdate);
      binding.destroy();
      ydoc.destroy();
      bindingRef.current = null;
      ydocRef.current = null;
    };
  }, [
    docKey,
    editorReady,
    initialCode,
    isPeerSync,
    language,
    persistCodeSnapshot,
    sessionQuestionId,
    starterCodeMap,
    viewerRole,
  ]);

  const handleEditorMount: OnMount = (editorInstance) => {
    editorRef.current = editorInstance;
    setEditorReady(true);
  };

  function handleResetToStarter() {
    const ydoc = ydocRef.current;
    if (!ydoc) return;
    const yText = ydoc.getText(docKey);
    const template =
      starterCodeMap?.[language] || DEFAULT_FALLBACK_CODE[language];
    ydoc.transact(() => {
      if (yText.length > 0) {
        yText.delete(0, yText.length);
      }
      yText.insert(0, template);
    }, "reset");
  }

  async function handleRunCode() {
    const ydoc = ydocRef.current;
    const codeText = ydoc
      ? ydoc.getText(docKey).toString()
      : editorRef.current?.getValue() ?? "";

    setRunError(null);
    setRunning(true);

    try {
      const res = await fetch("/api/code/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          sessionQuestionId,
          language,
          sourceCode: codeText,
          customStdin: useCustomStdin ? customStdin : "",
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        summary?: CodeRunSummary;
        usedToday?: number;
        dailyLimit?: number;
        limitReached?: boolean;
        busy?: boolean;
        error?: string;
      } | null;

      if (typeof data?.usedToday === "number") setUsedToday(data.usedToday);
      if (typeof data?.dailyLimit === "number") setDailyLimit(data.dailyLimit);

      if (!res.ok || !data?.summary) {
        if (data?.limitReached) {
          setLimitReached(true);
        }
        setRunError(
          res.status === 429 && data?.busy
            ? "Busy, try again"
            : data?.error || "Failed to execute code.",
        );
        return;
      }

      setRunSummary(data.summary);
      await syncAdapterRef.current?.publishRunSummary(data.summary);
    } catch {
      setRunError("Network error while executing code.");
    } finally {
      setRunning(false);
    }
  }

  const remainingRuns =
    usedToday !== null ? Math.max(0, dailyLimit - usedToday) : null;

  return (
    <Card className="overflow-hidden border-primary/25">
      <CardHeader className="border-b border-border bg-muted/30 py-3.5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Code2 className="h-4 w-4" />
            </span>
            <div>
              <CardTitle className="text-base">
                {isPeerSync
                  ? "Shared Code Editor (Live Yjs Sync)"
                  : "Code Editor"}
              </CardTitle>
              <CardDescription className="text-xs">
                {viewerRole === "P2"
                  ? "Watching P1 type live. Executed on an outside sandbox service (OnlineCompiler.io / Judge0)."
                  : isPeerSync
                    ? "P2 sees your code live. Executed on an outside sandbox service (OnlineCompiler.io / Judge0; only code and test input are sent, never your name or email)."
                    : "Executed on an outside sandbox service (OnlineCompiler.io / Judge0) with 2s CPU / 128 MB limits; only code and test input are sent, never your name or email."}
              </CardDescription>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {remainingRuns !== null && (
              <Badge variant={limitReached ? "warning" : "outline"}>
                {remainingRuns}/{dailyLimit} runs left today
              </Badge>
            )}
            {savingCode && (
              <Badge variant="secondary">Saving code...</Badge>
            )}
            {viewerRole === "P2" && onCloseEditor && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onCloseEditor}
              >
                Hide Editor
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 p-4 sm:p-5">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={language}
              onChange={(e) =>
                void onLanguageChange(e.target.value as CodeLanguage)
              }
              aria-label="Code language"
              className="h-9 rounded-md border border-input bg-background px-3 text-sm font-medium"
            >
              {CODE_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {LANGUAGE_LABELS[lang]}
                </option>
              ))}
            </select>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleResetToStarter}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Starter template
            </Button>

            {testCases.length > 0 && (
              <Button
                type="button"
                variant={useCustomStdin ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setUseCustomStdin((prev) => !prev)}
              >
                <Terminal className="h-3.5 w-3.5" />
                {useCustomStdin ? "Use Test Cases" : "Custom Input"}
              </Button>
            )}
          </div>

          <Button
            type="button"
            size="sm"
            onClick={handleRunCode}
            disabled={running || limitReached}
          >
            {running ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            {running ? "Running..." : "Run Code"}
          </Button>
        </div>

        {runError && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{runError}</AlertDescription>
          </Alert>
        )}

        {/* Monaco Editor */}
        <div className="overflow-hidden rounded-xl border border-border bg-slate-950">
          <Editor
            height="340px"
            language={language === "cpp" ? "cpp" : language}
            theme="vs-dark"
            onMount={handleEditorMount}
            options={{
              minimap: { enabled: false },
              fontSize: 14,
              tabSize: 2,
              automaticLayout: true,
              scrollBeyondLastLine: false,
              wordWrap: "on",
            }}
          />
        </div>

        {(useCustomStdin || testCases.length === 0) && (
          <div className="space-y-1.5">
            <label
              htmlFor="custom-stdin"
              className="text-xs font-medium text-muted-foreground"
            >
              Standard Input (stdin)
            </label>
            <textarea
              id="custom-stdin"
              rows={2}
              value={customStdin}
              onChange={(e) => setCustomStdin(e.target.value)}
              placeholder="Optional input passed to stdin when clicking Run..."
              className="w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        )}

        {testCases.length > 0 && !useCustomStdin && (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Test Cases ({testCases.length})
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              {testCases.map((tc) => {
                const res = runSummary?.testResults.find((r) => r.id === tc.id);
                return (
                  <div
                    key={tc.id}
                    className={cn(
                      "rounded-lg border p-3 text-xs",
                      res
                        ? res.passed
                          ? "border-emerald-200 bg-emerald-50/50"
                          : "border-destructive/30 bg-destructive/5"
                        : "border-border bg-muted/20",
                    )}
                  >
                    <div className="flex items-center justify-between gap-1 font-semibold">
                      <span>{tc.label}</span>
                      {res &&
                        (res.passed ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <XCircle className="h-4 w-4 text-destructive" />
                        ))}
                    </div>
                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                      Input: <code>{tc.stdin.replace(/\n/g, " | ")}</code>
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Expected: <code>{tc.expected_output}</code>
                    </p>
                    {res && (
                      <p className="mt-1 font-mono text-[11px] text-foreground">
                        Got: <code>{res.actualOutput.trim() || "(empty)"}</code>
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {runSummary && (
          <div className="space-y-2 rounded-xl border border-border bg-muted/25 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge
                  variant={
                    runSummary.totalCount > 0 &&
                    runSummary.passedCount === runSummary.totalCount
                      ? "success"
                      : "secondary"
                  }
                >
                  {runSummary.statusLabel}
                </Badge>
              </div>
              <span className="text-muted-foreground">
                {runSummary.timeSeconds ? `${runSummary.timeSeconds}s` : "—"}
                {" · "}
                {runSummary.memoryKb ? `${runSummary.memoryKb} KB` : "—"}
              </span>
            </div>

            {runSummary.compileOutput && (
              <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-rose-300">
                {runSummary.compileOutput}
              </pre>
            )}

            {runSummary.stderr && (
              <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-amber-300">
                {runSummary.stderr}
              </pre>
            )}

            {runSummary.stdout && (
              <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-emerald-300">
                {runSummary.stdout}
              </pre>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
