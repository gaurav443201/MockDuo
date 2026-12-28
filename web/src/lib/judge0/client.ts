import "server-only";
import type { CodeLanguage } from "@/types/database";

const DEFAULT_CODE_RUNNER_URL = "https://api.onlinecompiler.io/api/judge0";

// Standard Judge0 CE v1.13.x language IDs
export const JUDGE0_CLASSIC_LANGUAGE_IDS: Record<CodeLanguage, number> = {
  cpp: 54,
  java: 62,
  javascript: 63,
  python: 71,
  typescript: 74,
};

// OnlineCompiler.io / Judge0 modern runtime IDs (from GET /api/judge0/languages)
export const ONLINECOMPILER_LANGUAGE_IDS: Record<CodeLanguage, number> = {
  cpp: 105, // C++ (GCC 15)
  java: 91, // Java (OpenJDK 25)
  javascript: 102, // JavaScript (Node.js 24)
  python: 113, // Python (3.14)
  typescript: 101, // TypeScript (Deno 2)
};

// Strict execution limits enforced on every sandbox submission
const CPU_TIME_LIMIT_SECONDS = 2;
const WALL_TIME_LIMIT_SECONDS = 5;
const MEMORY_LIMIT_KB = 128000; // 128 MB

export class Judge0ConfigError extends Error {}
export class Judge0RateLimitError extends Error {}

export interface Judge0RunInput {
  sourceCode: string;
  language: CodeLanguage;
  stdin?: string;
}

export interface Judge0RunResult {
  statusId: number;
  statusDescription: string;
  stdout: string;
  stderr: string;
  compileOutput: string;
  timeSeconds: string | null;
  memoryKb: number | null;
}

interface Judge0ApiResponse {
  token?: string;
  stdout?: string | null;
  stderr?: string | null;
  compile_output?: string | null;
  message?: string | null;
  time?: string | null;
  memory?: number | null;
  status?: {
    id: number;
    description: string;
  };
}

interface Judge0LanguageItem {
  id: number;
  name: string;
}

const languageCache = new Map<
  string,
  { expiresAt: number; map: Record<CodeLanguage, number> }
>();

function encodeBase64(text: string): string {
  return Buffer.from(text, "utf8").toString("base64");
}

function decodeBase64(value?: string | null): string {
  if (!value) return "";
  try {
    return Buffer.from(value, "base64").toString("utf8");
  } catch {
    return value;
  }
}

export function getJudge0Config() {
  const apiUrl = (
    process.env.CODE_RUNNER_URL?.trim() ||
    process.env.JUDGE0_API_URL?.trim() ||
    DEFAULT_CODE_RUNNER_URL
  ).replace(/\/+$/, "");

  const apiKey =
    process.env.CODE_RUNNER_API_KEY?.trim() ||
    process.env.JUDGE0_API_KEY?.trim() ||
    process.env.JUDGE0_AUTH_TOKEN?.trim() ||
    "";

  const apiHost = process.env.JUDGE0_API_HOST?.trim() || "";
  const isRapidApi = apiUrl.includes("rapidapi.com");
  const isOnlineCompiler = apiUrl.includes("onlinecompiler.io");
  const hasRealKey = Boolean(
    apiKey &&
      !apiKey.includes("your-rapidapi-key") &&
      !apiKey.includes("your-onlinecompiler-api-key"),
  );

  // RapidAPI and OnlineCompiler require an API key; self-hosted Judge0 can run open or with X-Auth-Token.
  const isConfigured =
    isRapidApi || isOnlineCompiler ? hasRealKey : Boolean(apiUrl);

  return {
    apiUrl,
    apiKey,
    apiHost: apiHost || (isRapidApi ? "judge0-ce.p.rapidapi.com" : ""),
    isRapidApi,
    isOnlineCompiler,
    isConfigured,
  };
}

function buildJudge0Headers(
  config = getJudge0Config(),
): Record<string, string> {
  if (!config.isConfigured) {
    throw new Judge0ConfigError(
      "Code runner is not configured yet. Add CODE_RUNNER_URL and CODE_RUNNER_API_KEY in .env.local.",
    );
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (config.isRapidApi) {
    headers["x-rapidapi-key"] = config.apiKey;
    headers["x-rapidapi-host"] = config.apiHost;
  } else if (config.isOnlineCompiler) {
    headers.Authorization = config.apiKey.startsWith("Bearer ")
      ? config.apiKey
      : `Bearer ${config.apiKey}`;
  } else if (config.apiKey) {
    headers["X-Auth-Token"] = config.apiKey;
  }

  return headers;
}

function matchLanguagesFromCatalog(
  items: Judge0LanguageItem[],
  fallback: Record<CodeLanguage, number>,
): Record<CodeLanguage, number> {
  const findBest = (patterns: RegExp[]): number | undefined => {
    for (const pat of patterns) {
      const hit = items.find((item) => pat.test(item.name));
      if (hit) return hit.id;
    }
    return undefined;
  };

  return {
    python:
      findBest([/^Python\s*\(3/i, /^Python/i]) ?? fallback.python,
    javascript:
      findBest([/^JavaScript\s*\(Node/i, /^JavaScript/i]) ??
      fallback.javascript,
    typescript:
      findBest([/^TypeScript/i]) ?? fallback.typescript,
    cpp:
      findBest([/^C\+\+\s*\(GCC/i, /^C\+\+/i]) ?? fallback.cpp,
    java:
      findBest([/^Java\s*\(OpenJDK/i, /^Java\b/i]) ?? fallback.java,
  };
}

async function resolveLanguageId(
  language: CodeLanguage,
  config: ReturnType<typeof getJudge0Config>,
  headers: Record<string, string>,
): Promise<number> {
  const fallback = config.isOnlineCompiler
    ? ONLINECOMPILER_LANGUAGE_IDS
    : JUDGE0_CLASSIC_LANGUAGE_IDS;

  const cached = languageCache.get(config.apiUrl);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.map[language] ?? fallback[language];
  }

  try {
    const res = await fetch(`${config.apiUrl}/languages`, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });

    if (res.ok) {
      const items = (await res.json().catch(() => null)) as
        | Judge0LanguageItem[]
        | null;
      if (Array.isArray(items) && items.length > 0) {
        const mapped = matchLanguagesFromCatalog(items, fallback);
        languageCache.set(config.apiUrl, {
          expiresAt: Date.now() + 10 * 60 * 1000,
          map: mapped,
        });
        return mapped[language];
      }
    }
  } catch {
    // Fallback cleanly to known provider ID map
  }

  return fallback[language];
}

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function executeInJudge0({
  sourceCode,
  language,
  stdin = "",
}: Judge0RunInput): Promise<Judge0RunResult> {
  const config = getJudge0Config();
  const headers = buildJudge0Headers(config);
  const languageId = await resolveLanguageId(language, config, headers);

  // Privacy: send ONLY language ID, source code, stdin, and resource limits (never user names or emails).
  const createRes = await fetch(
    `${config.apiUrl}/submissions?base64_encoded=true&wait=true`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        language_id: languageId,
        source_code: encodeBase64(sourceCode),
        stdin: encodeBase64(stdin),
        cpu_time_limit: CPU_TIME_LIMIT_SECONDS,
        wall_time_limit: WALL_TIME_LIMIT_SECONDS,
        memory_limit: MEMORY_LIMIT_KB,
      }),
      signal: AbortSignal.timeout(20000),
      cache: "no-store",
    },
  );

  if (createRes.status === 429) {
    throw new Judge0RateLimitError("Busy, try again");
  }

  if (createRes.status === 401 || createRes.status === 403) {
    throw new Judge0ConfigError(
      "Code runner authentication failed. Check CODE_RUNNER_API_KEY in .env.local.",
    );
  }

  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => "");
    throw new Error(
      `Code runner request failed (${createRes.status}): ${errText.slice(0, 200)}`,
    );
  }

  let data = (await createRes.json()) as Judge0ApiResponse;

  // Poll briefly if runner returned In Queue (1) or Processing (2)
  let attempts = 0;
  while (data.token && (data.status?.id ?? 0) <= 2 && attempts < 8) {
    attempts += 1;
    await sleep(750);
    const pollRes = await fetch(
      `${config.apiUrl}/submissions/${data.token}?base64_encoded=true`,
      {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(10000),
        cache: "no-store",
      },
    );

    if (pollRes.status === 429) {
      throw new Judge0RateLimitError("Busy, try again");
    }

    if (pollRes.ok) {
      data = (await pollRes.json()) as Judge0ApiResponse;
    }
  }

  return {
    statusId: data.status?.id ?? 0,
    statusDescription: data.status?.description ?? "Unknown",
    stdout: decodeBase64(data.stdout),
    stderr: decodeBase64(data.stderr) || decodeBase64(data.message),
    compileOutput: decodeBase64(data.compile_output),
    timeSeconds: data.time ?? null,
    memoryKb: data.memory ?? null,
  };
}
