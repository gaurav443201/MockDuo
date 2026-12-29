# MockDuo Accessibility Statement

## Commitment

MockDuo is built for college students and freshers practicing peer and AI interviews, and aims to make interview preparation usable across desktop and mobile devices with assistive technologies, keyboard navigation, and screen-reader semantics.

We use semantic HTML, accessible UI primitives (`@radix-ui/react-*`), responsive Tailwind CSS v4 layouts, and text fallbacks alongside audio features whenever practical.

---

## Accessibility Practices in MockDuo

- **Readable Question Prompts Alongside Voice:** Every question asked aloud in AI Interview mode (`speechSynthesis`) is also displayed directly as readable text, allowing deaf or hard-of-hearing candidates and noisy environments to participate fully.
- **Live Speech-to-Text Support:** Spoken answers are transcribed via Deepgram Nova-3 / browser speech recognition fallback and preserved as written text in post-interview reports.
- **Keyboard-Friendly Components:** Forms, selects, dialogs, and checkboxes rely on Radix UI primitives with focus management and keyboard support.
- **Accessible Charts & Tables:** The Readiness Progress SVG graph includes semantic `role="img"` and `aria-label` descriptions, and reports include clean print styling (`Save as PDF`).
- **Clear Status Feedback:** Loading spinners, error alerts, connection status badges, and daily usage limit messages use explicit descriptive text rather than color alone.

---

## Known Limitations

- **Monaco Code Editor Keyboard Navigation:** While Monaco Editor includes built-in accessibility support (`F1` command palette / screen-reader mode), pressing `Tab` inserts indentation by default unless the user toggles tab-focus mode (`Ctrl+M` on Windows/Linux).
- **Real-Time Video / Mic Features:** Live peer rooms require WebRTC audio/video permissions, though candidates can still view written questions and use the shared code editor if camera hardware is unavailable.

---

## Reporting Accessibility Barriers

If you encounter an accessibility issue while using MockDuo (such as missing labels, contrast issues, mobile overflow, or keyboard traps), please open an issue in the repository with:
- The page route (for example, `/setup`, `/room/[sessionId]`, or `/reports/[sessionId]`)
- Your browser, operating system, and assistive technology (if applicable)
- A brief description of what prevented access
