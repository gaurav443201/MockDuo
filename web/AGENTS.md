# MockDuo

## Product
An interview practice website for college students and freshers (18+).
One account can be Interviewee (P1) or Interviewer (P2), chosen per session.
Domains: DSA, Web Development, AI/ML, HR.

## Flow
Sign up or log in > choose role, domain, level > waiting queue > live room.
If no interviewer is found in 60 seconds, or P1 presses "AI Interview",
P1 gets an AI interview. Then report, then leaderboards.

## Live room
Both: video, mic and camera controls, timer, both names, current question.
P1: upload resume, code editor when opened, Leave meeting.
P2: model answer and hints, question bank, custom question, P1's resume,
live transcript, open code editor, End meeting, and after each question
Skip / Correct / Partial / Wrong with a private note.

## Report for P1
Readiness score, every question, P1's answer, model answer, mark,
skipped questions, strong and weak topics, study advice, speaking pace
and filler words, interviewer comment, rate the interviewer, PDF download.

## Scoring
Easy 10, Medium 20, Hard 30. Partial = half. Wrong or skipped = 0.
Score = earned / possible x 100. Minimum 5 questions.
Below 50: Needs work. 50-74: Almost ready. 75+: Interview ready.

## Leaderboards (two, side by side)
Interviewees: average of last 10 scores (Medium x1.25, Hard x1.5), min 5.
Interviewers: 60% P1 rating, 30% agreement with AI, 10% sessions (full at 20).
The same pair counts once a week.

## Stack
Next.js, TypeScript, Tailwind, shadcn/ui, Supabase, LiveKit,
Monaco with Yjs, Judge0 / OnlineCompiler.io.

## Rules you must follow
- Never send model answers or marks to P1's browser during an interview.
- Enable Row Level Security on every Supabase table.
- Keep secret keys on the server, in .env.local. Never commit that file.
- Run student code only in Judge0 or OnlineCompiler.io, never on our own server.
- Ask consent before transcribing. Do not save video.
- Build one phase at a time. Ask before adding a new package.
- Explain changes in simple English and tell me how to test them.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
