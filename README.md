# MockDuo

Real-Time Peer & AI Mock Interview Practice Platform for College Students & Freshers (18+)

[![Live Demo](https://img.shields.io/badge/LIVE_DEMO-AMPLIFY_HOSTING-2563eb?style=for-the-badge&logo=awsamplify&logoColor=white)](https://main.d14j06mwv12uqj.amplifyapp.com)
[![Next.js](https://img.shields.io/badge/NEXT.JS-16.5-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TYPESCRIPT-6.0-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/TAILWIND_CSS-v4-06b6d4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/SUPABASE-POSTGRES_%2B_RLS-3ecf8e?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![LiveKit](https://img.shields.io/badge/LIVEKIT-WEBRTC-111827?style=for-the-badge)](https://livekit.io/)
[![License](https://img.shields.io/badge/LICENSE-MIT-16a34a?style=for-the-badge)](LICENSE)

---

## 1. Problem Statement

College students and freshers preparing for technical and HR interviews face four major gaps:

- **Lack of realistic two-sided practice:** Practicing alone in front of a mirror does not simulate live pressure, follow-up questions, or coding under observation—and few students get experience acting as an **Interviewer (`P2`)** to understand how answers are judged.
- **Unsafe or delayed coding rounds:** Sharing static code snippets in chat loses real-time collaboration and safe sandboxed test-case execution (`Two Sum`, stdin/stdout checks, time/memory limits).
- **Empty waiting rooms:** Peer-to-peer practice stalls when no human partner is online in the same domain (`DSA`, `Web Development`, `AI/ML`, `HR`) and difficulty (`Easy`, `Medium`, `Hard`).
- **Unstructured feedback:** Without clear transcripts, topic-level gap detection, readiness scoring, and speaking metrics (pace, filler words, pauses), students finish mock interviews without knowing what to study next.

---

## 2. Solution & User Roles

**MockDuo** lets a single verified account switch freely between **Interviewee (`P1`)** and **Interviewer (`P2`)** for every session across **DSA**, **Web Development**, **AI/ML**, and **HR** (124 curated prompts and coding challenges).

- **Setup, Consent & Queue (`P1` / `P2`):** Verify camera and mic before joining, confirm transcription consent, and enter an atomic FIFO domain + difficulty queue (never pairing a user with themselves). If no human match joins within **60 seconds** (or anytime earlier), `P1` can launch an **AI Interview** immediately.
- **Live Peer Room (`LiveKit` + `Deepgram Nova-3`):**
  - **Both (`P1` & `P2`):** Low-latency WebRTC video/audio, participant names, session timer, current question, and shared live code editor when opened.
  - **Interviewer (`P2`) only:** Question bank with model answers and hints, custom question input, live speech-to-text transcript of `P1`'s answers, private notes, short-lived view of `P1`'s resume, and per-question marking (`Skip`, `Correct`, `Partial`, `Wrong`) with optional AI answer suggestions.
- **Live Shared Coding Round (`Monaco` + `Yjs` + `OnlineCompiler.io`):** `P2` opens the editor for both screens simultaneously, watches `P1` type in real time via Yjs CRDT sync over LiveKit DataChannels, and runs Python, JavaScript, TypeScript, C++, or Java in an external sandbox against test cases.
- **AI Interviewer (`OpenAI` + Browser Speech):** Reads questions aloud (`speechSynthesis` + on-screen text), listens via Deepgram/Web Speech, generates a targeted follow-up question, grades semantic meaning (`correct | partial | wrong | skipped`), supports mark disputes, and generates personalized resume questions (`unpdf` with PII redacted).
- **Post-Interview Report & Readiness Score:**
  - Scoring: Easy = `10` pts, Medium = `20` pts, Hard = `30` pts (Partial = half, Wrong/Skipped = `0`), evaluated once 5+ questions are answered (`<50%` Needs work, `50–74%` Almost ready, `75%+` Interview ready).
  - Includes strong/weak topics, personalized study plan, speaking pace/filler/pause analytics, interviewer rating/comment, printable **Save as PDF**, and a dashboard Readiness Progress Graph.
- **Dual Leaderboards & Server-Verified `/admin`:** Side-by-side **Top Interviewees** and **Top Interviewers** boards with domain/college/period filters, 1-pair-per-week anti-boosting, optional anonymous display (`Anonymous Student`), automatic mark-discrepancy flagging, and server-verified admin moderation.

---

## 3. System Architecture & Tech Stack

| Layer | Technology | Role in MockDuo |
| :--- | :--- | :--- |
| **Framework & UI** | Next.js `16.5`, React `19`, TypeScript `6.0`, Tailwind CSS `v4`, Radix UI | App Router SSR + API routes (`/api/*`), `src/proxy.ts` auth guard, responsive dashboard |
| **Auth, DB & Storage** | Supabase (`@supabase/ssr`, PostgreSQL, RLS, Storage) | Email auth + verification, transactional queue RPCs, private `resumes` bucket |
| **Real-Time Media & Sync** | LiveKit WebRTC (`livekit-client`, `livekit-server-sdk`), Yjs + Monaco | Video/audio rooms, server-minted role tokens, real-time collaborative editor sync |
| **Speech-to-Text** | Deepgram Nova-3 *(short-lived tokens)* + Chrome/Edge fallback | Live transcription shown only to `P2` (or captured for `P1`'s AI turn) |
| **AI Evaluation & PDF** | OpenAI Responses API (`OPENAI_MODEL`), `unpdf` | Semantic answer checking, follow-ups, study advice, PII-redacted resume parsing |
| **Code Execution** | OnlineCompiler.io *(Judge0-compatible REST API)* | External sandboxed execution for Python, JS, TS, C++, Java with daily limits |
| **Hosting** | AWS Amplify Hosting (`WEB_COMPUTE`) | SSR deployment via root [`amplify.yml`](amplify.yml) (see [`DEPLOY.md`](DEPLOY.md)) |

---

## 4. Security & Privacy Architecture

- **Zero Browser Leakage of Model Answers:** `public.question_secrets` and `public.session_questions` revoke `PUBLIC`, `anon`, and `authenticated` privileges. `P1`'s browser never receives model answers, hints, or live marks while an interview is active.
- **Row Level Security (RLS):** Enabled on every Supabase table (`profiles`, `questions`, `question_secrets`, `session_setups`, `interview_sessions`, `match_queue`, `session_questions`, `interview_reports`, `code_run_logs`, `ai_usage_logs`, `interviewer_ratings`, `mark_flags`).
- **Private Resumes:** Stored in a private `resumes` bucket (`<= 5 MB`, `%PDF` header validated), served only via short-lived signed URLs to a matched `P2`, with email/phone/address redacted before AI processing.
- **Server-Only Credentials:** `SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, `LIVEKIT_API_SECRET`, `DEEPGRAM_API_KEY`, and `CODE_RUNNER_API_KEY` remain strictly in `.env.local` (gitignored) or AWS secrets. See [`SECURITY.md`](SECURITY.md) for full details.

---

## 5. Repository Structure

```text
MockDuo/
├── amplify.yml              # AWS Amplify monorepo SSR build spec (appRoot: web)
├── DEPLOY.md                # Beginner-friendly AWS Amplify deployment guide
├── SECURITY.md              # Vulnerability disclosure & security architecture
├── ACCESSIBILITY.md         # Accessibility practices & reporting guidelines
├── LICENSE                  # MIT License
└── web/                     # Next.js 16 + TypeScript + Tailwind CSS v4 application
    ├── AGENTS.md            # Engineering rules and architecture invariants
    ├── src/
    │   ├── app/             # Auth routes, protected pages (/dashboard, /setup, /room, /admin), and /api/*
    │   ├── components/      # Video room, Yjs Monaco editor, AI interviewer, charts, leaderboards
    │   └── lib/             # Supabase SSR/admin clients, OpenAI, LiveKit, OnlineCompiler/Judge0, unpdf
    └── supabase/            # Ordered SQL schemas & question seeds (001 through 006)
```

---

## 6. Local Development & Deployment

### Prerequisites
- Node.js `>= 20.9` (Node `22` recommended)
- Accounts/keys for Supabase, LiveKit Cloud, OpenAI, Deepgram, and OnlineCompiler.io (or Judge0)

### Quick Start
1. **Configure Environment:** Copy `web/.env.example` to `web/.env.local` and fill in your credentials (never commit `.env.local`).
2. **Initialize Supabase Database:** Run scripts `web/supabase/001_schema.sql` through `006_growth_admin_schema.sql` in order in the Supabase SQL Editor.
3. **Install & Run:**
   ```bash
   cd web
   npm install
   npm run dev
   ```
4. **Verify Production Build:**
   ```bash
   cd web
   npm run typecheck && npm run lint && npm run build
   ```

For live cloud deployment steps on **AWS Amplify Hosting**, read [`DEPLOY.md`](DEPLOY.md).
