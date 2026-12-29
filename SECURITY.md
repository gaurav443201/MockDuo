# MockDuo Security Policy

## Report a vulnerability

Use the repository's private reporting form for suspected vulnerabilities in the MockDuo website, API routes, database policies, or code: [Report a vulnerability privately](https://github.com/gaurav443201/MockDuo/security/advisories/new).

If private vulnerability reporting is not enabled on a private repository, contact the repository maintainer directly through GitHub rather than opening a public issue.

When reporting a vulnerability, please include:
- The affected page or API route (for example, `/api/sessions/[id]/mark` or `/room/[sessionId]`), commit hash if known, steps to reproduce, and potential impact.
- Test using your own account and synthetic test data only.
- **Never** include real student resumes, API keys, service role tokens, session cookies, or private transcripts in screenshots or logs.

---

## Supported versions

Security reports apply to the current MockDuo deployment at `https://main.d14j06mwv12uqj.amplifyapp.com` and code on the default `main` branch.

---

## Core Security & Privacy Architecture

MockDuo handles real-time audio/video rooms, candidate PDF resumes, and interview question banks, and enforces these baseline protections:

1. **Zero Model Answer / Mark Leakage to Candidates:**
   - Question prompts live in `public.questions`, while model answers and hints live in `public.question_secrets` with client access revoked.
   - Live session questions and marks live in `public.session_questions` with `REVOKE ALL` for `PUBLIC`, `anon`, and `authenticated` roles; only verified Next.js server routes using `SUPABASE_SERVICE_ROLE_KEY` access them, withholding model answers and marks from Interviewee (`P1`) browsers until session completion.
2. **Row Level Security (RLS):**
   - RLS is enabled across Supabase tables (`profiles`, `questions`, `question_secrets`, `session_setups`, `interview_sessions`, `match_queue`, `session_questions`, `interview_reports`, `code_run_logs`, `ai_usage_logs`, `interviewer_ratings`, `mark_flags`).
3. **Private Resumes & PII Redaction:**
   - PDF resumes are stored in a private Supabase Storage bucket (`resumes`, `public = false`), capped at 5 MB, and verified on upload via `%PDF` header bytes.
   - Matched Interviewers (`P2`) only receive short-lived signed URLs during an active interview, and personal contact info (email, phone, address) is stripped before resume text is sent to AI prompts.
4. **Sandboxed Code Execution:**
   - Candidate code never runs on the MockDuo Next.js server. Code submissions execute remotely through OnlineCompiler.io's Judge0-compatible sandbox API with daily per-user limits and zero user PII in execution payloads.
5. **Consent & Secret Hygiene:**
   - Explicit consent is required before live speech transcription runs; video/audio streams are never saved.
   - All privileged credentials (`SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, `LIVEKIT_API_SECRET`, `DEEPGRAM_API_KEY`, `CODE_RUNNER_API_KEY`) stay strictly server-side in `.env.local` or AWS Secrets and are never exposed to the browser.
