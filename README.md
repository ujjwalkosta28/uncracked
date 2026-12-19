<div align="center">
  <img src="public/icons/icon128.png" alt="Uncracked Logo" width="84" />
  <h1>Uncracked</h1>
  <p><strong>A strictly no-code LeetCode mistake tracker &amp; conceptual revision coach.</strong></p>
  <p>Stop copy-pasting failed submissions into AI chats. Capture deep, revise in seconds — without ever getting spoon-fed code.</p>
</div>

---

## Why Uncracked?

Most LeetCode AI tools optimize for **getting the green checkmark fast** — which kills real DSA learning.

**Uncracked** is built around the opposite philosophy:
- **Zero copy-pasting:** Silently captures every real submission on LeetCode (verdict, language, failing test case, and error).
- **Strictly NO code:** A 3-layer guardrail (strict system prompts, structured JSON schemas, and an output code-block stripper) ensures hints, analysis, and follow-up chats never dump solution code — even if you ask for it.
- **No accidental spoilers:** While stuck, you only get 2 progressive vague hints. Full conceptual analysis stays locked until you solve the problem (`Accepted`) — or confirm a manual *"Give up & Unlock Analysis"*.
- **Capture deep, display tiny:** Each mistake shows a 1-line **Rule to remember** by default, with the full explanation tucked behind **`Read why`**. Mark mistakes **`Got it ✓`** as you master them so your review list shrinks.

---

## Features

- **Automatic Submission Capture** — Hooks `fetch`, `XMLHttpRequest`, and LeetCode's GraphQL `submissionDetails` query with auto-retry. Auto-injects into already-open LeetCode tabs without manual reloads.
- **Stuck Mode (Hints 1 & 2)** — Level 1 gives a very vague nudge; Level 2 points toward the broken invariant or edge condition. Zero code, zero pseudocode.
- **Dual Unlock Modes**
  - **Auto-unlock** when you hit `Accepted`.
  - **Manual unlock** via a two-step *"Give up & Unlock Analysis"* confirmation.
- **Structured Mistake Categories** — `Conceptual Gap`, `Logic`, `Edge Case`, `Syntax`, and `Complexity`.
- **10-Second Revision Cards** — Scannable tag + title + 1-line rule, **`Read why`** toggle for deeper details, and **`Mark fixed` / `Got it ✓`** mastery tracking.
- **Follow-up Chat (No Code)** — Ask conceptual follow-ups right beneath any unlocked analysis; each problem keeps its own thread.
- **60-Second Cheat Sheet & Per-Problem Exports**
  - Download a single problem's complete notes (`<slug>-uncracked-notes.md`) including failing attempt summaries, hints, analysis, and follow-up Q&A — *no source code*.
  - Download a one-line-per-mistake **60-Second Cheat Sheet** from the **Insights** tab.
- **Clean, Clutter-Free List** — Problems only appear after you actually submit an attempt (just browsing never fills your list).
- **LeetCode-Matched Dark UI** — Blends seamlessly into the LeetCode workspace (`#1a1a1a` / `#262626` / `#ffa116`). Falls back to a floating popup window in standalone Brave/Chromium Web App windows.
- **100% Client-Side & Free ($0/month)** — Bring Your Own Key (Groq, Gemini, OpenAI, or local Ollama). No backend, no account required.

---

## Architecture

```text
LeetCode Tab (MAIN world)        Background Service Worker         Browser Local Storage
─────────────────────────        ─────────────────────────         ─────────────────────
interceptor.ts                   index.ts (coordinator)            IndexedDB (uncracked_db)
  ├─ fetch / XHR hooks             ├─ caches metadata until submit   ├─ problems
  ├─ GraphQL submissionDetails     ├─ gates Hint vs Analysis         ├─ attempts
  └─ auto-retry & URL watcher      ├─ ai.ts (OpenAI-compatible)      ├─ hints
         │                         ├─ prompts.ts (strict no-code)    ├─ analyses
         ▼                         └─ guardrails.ts (strips code)    └─ chats
content.ts (bridge) ───────────────────────────────────────────► Side Panel UI (React)
                                                                     ├─ QuestionList
                                                                     ├─ QuestionView (+ Chat)
                                                                     ├─ InsightsView (+ Cheat Sheet)
                                                                     └─ SettingsView (BYOK)
```

---

## Quick Install (20 seconds — no coding tools needed)

1. Go to the [**Releases**](https://github.com/ujjwalkosta28/uncracked/releases/latest) page and download **`uncracked-vX.Y.Z.zip`**.
2. Unzip the file to a folder on your computer.
3. Open `chrome://extensions` (or `brave://extensions` / `edge://extensions`).
4. Turn on **Developer mode** (top-right toggle).
5. Click **Load unpacked** and select the unzipped folder.
6. Click the **Uncracked** icon → open **Settings** (gear icon) and add your free API key (see table below).

### Build from Source *(Optional — for developers)*
```bash
git clone https://github.com/ujjwalkosta28/uncracked.git
cd uncracked
npm install
npm run build
```
Then load the generated **`dist/`** folder unpacked.

### Add Your AI Provider Key (BYOK)
Click the **Uncracked** icon → open **Settings** (gear icon):

| Provider | Recommended Model | Notes |
| :--- | :--- | :--- |
| **Groq** *(recommended)* | `openai/gpt-oss-120b` | Free tier, ultra-fast (~1–2s responses) |
| **Google Gemini** | `gemini-3.8-flash` (or `gemini-2.5-flash`) | Free tier via Google AI Studio |
| **OpenAI** | `gpt-4o-mini` | Paid API key |
| **Ollama** *(100% local)* | `qwen2.5-coder:7b` | Free & offline, no API key needed |

Hit **Save Settings**, open any LeetCode problem, and submit an attempt!

---

## Development

```bash
npm run test        # Run Vitest unit tests (guardrails, prompts, exports)
npm run test:watch  # Watch mode
npm run build       # Type-check with TypeScript + bundle into dist/
npm run dev         # Rebuild dist/ on file changes
```

---

## Privacy

- **Zero backend:** Uncracked has no server, no analytics, and no user accounts.
- **Local-only data:** All problems, attempts, hints, conceptual notes, and follow-up chats live inside your browser's `IndexedDB`.
- **Local-only API key:** Your key is stored in `chrome.storage.local` and sent only to the AI endpoint you configure.

---

## Contributing

Contributions are welcome! Whether it's improving prompt guardrails, adding keyboard shortcuts, supporting more platforms (e.g., Codeforces, GeeksforGeeks), or polishing the UI — feel free to open an issue or PR.

## License

[MIT](LICENSE)
