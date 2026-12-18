# Already

**Your next change, ready before you ask.**

Already is a speculative AI coding studio built for the **Fireworks Ultra-fast Buildathon** and powered by **Fireworks Nexus Auto** (`model: "auto"`). You describe a change to a live single-file web application in plain English—and while you review the result, Already predicts your two most likely next edits and pre-builds both in parallel in the background so you can apply either one instantaneously.

---

## Why Already?

When iterating on UIs with AI coding tools, every prompt forces a stop-and-wait pause that breaks creative flow. Already flips that idle review time into useful compute:

1. **Predict** — After every version change, Already sends the current HTML and recent edit summaries to Nexus Auto to propose two distinct, high-value next steps (one workflow upgrade, one polish or utility upgrade).
2. **Pre-build in Parallel** — Both predictions are compiled into full, self-contained HTML5 documents concurrently over a Server-Sent Events (SSE) stream. Each **Ready Before You Ask** card flips to ready independently the moment its build completes.
3. **Apply in 0ms** — Click either ready card to swap the live preview immediately with zero network wait. A fresh pair of speculative edits immediately begins building for the new version.
4. **Stay Safe Against Races** — Every speculative job is tagged with its `baseVersionId` and aborted whenever you submit a custom edit, switch versions, or undo/redo—so stale background completions never overwrite newer work.

---

## Features

- **Speculative Next-Change Cards** — Two background-built suggestions stream directly into the left control rail with live status (`Predicting edit...` → `Pre-building...` → `Ready · Instant`), routed model metadata, build latency, and token counts.
- **Custom Prompt Editing** — Type any natural-language change (`Cmd/Ctrl + Enter` to submit) to edit the active version live, or click **Edit prompt** on a building suggestion to tweak it before applying.
- **Strict Sandboxed Live Preview** — Generated apps run inside `sandbox="allow-scripts"` with an injected Content Security Policy (`default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:;`) blocking outbound network requests and parent-origin access. Toggle between **Desktop**, **Tablet (768px)**, and **Mobile (390px)** viewports or reload the frame anytime.
- **Version History Timeline** — Every starter, live, and pre-built version persists in browser `localStorage`. Step backward or forward with **Undo / Redo**, jump to any prior snapshot, or branch cleanly from an earlier version.
- **Code Inspector & Diff Viewer** — View numbered source HTML with one-click copy, compare any version against its predecessor in **Side-by-Side** or **Unified** diff mode (powered by an in-browser LCS diff engine with `+`/`-` line counts), and download any version as a standalone `.html` file.
- **Real Model & Token Telemetry** — Displays the *actual* underlying model selected by Fireworks Nexus Auto, whether the version was a **Starter Template**, **Live Build**, or **Instant · Pre-built** apply, latency (both original build time and `0ms` apply time for pre-built edits), and prompt/completion/total token usage.
- **Zero-Account Rate Limiting** — Protects the shared Fireworks API key with in-memory UTC daily limits per visitor, per IP address, and globally across the instance.

---

## Architecture

```
┌──────────────────────────────────────────────────────────────────────────┐
│ Browser Studio (React 19 + Vite + Tailwind CSS v4)                       │
│  ┌───────────────────────────────┐  ┌──────────────────────────────────┐ │
│  │ Left Control Rail             │  │ Right Stage Pane                 │ │
│  │ • Prompt Composer             │  │ • Preview | Code | Diff          │ │
│  │ • 2× Ready Before You Ask     │  │ • Desktop / Tablet / Mobile      │ │
│  │   Speculative Cards (SSE)     │  │ • Real Nexus Auto Telemetry Bar  │ │
│  │ • Version History Timeline    │  │ • Sandboxed iframe (srcDoc+CSP)  │ │
│  │   (localStorage + Undo/Redo)  │  │ • One-click Copy & Export HTML   │ │
│  └───────────────┬───────────────┘  └────────────────┬─────────────────┘ │
└──────────────────┼───────────────────────────────────┼───────────────────┘
                   │ HTTP JSON / SSE                   │
                   ▼                                   │
┌──────────────────────────────────────────────────────┴───────────────────┐
│ Shared Express API (src/server/app.ts)                                   │
│  • Local Dev & Self-Hosted: server.ts (+ Vite middleware / static dist)  │
│  • Vercel Serverless: api/index.ts (routed via vercel.json)              │
│  • Controls: Payload size caps, 90s timeouts, UTC daily rate limits      │
│    ├── GET  /api/health     -> API readiness & visitor/daily quota       │
│    ├── POST /api/change     -> Single HTML rewrite + automatic retry     │
│    └── POST /api/speculate  -> SSE: predict 2 edits, build in parallel   │
└──────────────────────────────────┬───────────────────────────────────────┘
                                   │ Authorization: Bearer $FIREWORKS_API_KEY
                                   ▼
┌──────────────────────────────────────────────────────────────────────────┐
│ Fireworks AI Inference API (https://api.fireworks.ai/inference/v1)       │
│  • Nexus Auto ("auto") -> dynamically routes each request per turn       │
│  • Returns actual routed model ID + prompt/completion/total token usage  │
└──────────────────────────────────────────────────────────────────────────┘
```

### How Fireworks Nexus Auto Is Used

All LLM calls go through the OpenAI-compatible Fireworks endpoint (`POST {FIREWORKS_BASE_URL}/chat/completions`) using `MODEL=auto` by default:

- **Prediction (`predictNextChanges`)** asks for strictly structured JSON containing 2 tailored next edits (`title` + `prompt`) based on the current HTML and recent summaries, with a 2,500-token ceiling so reasoning-capable models have headroom before outputting JSON.
- **Rewriting (`rewriteApp`)** enforces strict self-contained HTML output (inline CSS & JS, no external CDNs, no `alert()`/`confirm()`/`prompt()`) wrapped in `<summary>` and `<html_file>` blocks. If a response is malformed or incomplete, the backend automatically retries once and combines the real token/latency telemetry from both calls.
- **Routing Transparency** — The server reads `response.model` (the actual underlying model Nexus Auto chose for that turn, such as a fast flash/reasoning model) and surfaces it directly in the studio UI.

---

## Local Quickstart

### Prerequisites
- Node.js 22+ (for `npm run dev` with `tsx`) or Node.js 24+ (for native TypeScript execution with `npm start`)
- A Fireworks / Nexus API key (`FIREWORKS_API_KEY`)

### Setup

```bash
# 1. Install dependencies
npm install

# 2. Copy the environment template and add your key
cp .env.example .env
# Edit .env and set FIREWORKS_API_KEY=...

# 3. Start the full-stack dev server (Express API + Vite on port 3000)
npm run dev
```

Open `http://localhost:3000`.

### Available Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Starts Express + Vite middleware on port 3000 via `tsx server.ts` |
| `npm run build` | Builds the production frontend bundle into `dist/` |
| `npm run start` | Runs the production server (`node server.ts`) |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`) |
| `npm run preview` | Previews the built static `dist/` output via Vite |
| `npm run clean` | Removes `dist` and `server.js` |

---

## Environment Variables

Copy `.env.example` to `.env` for local runs. Never commit `.env` to version control.

| Variable | Default | Description |
| --- | --- | --- |
| `FIREWORKS_API_KEY` | *(required)* | Server-side API key for Fireworks / Nexus. Never exposed to the browser. |
| `MODEL` | `auto` | Model ID sent to Fireworks. `auto` enables **Nexus Auto** dynamic routing. |
| `FIREWORKS_BASE_URL` | `https://api.fireworks.ai/inference/v1` | OpenAI-compatible inference base URL. |
| `MAX_OUTPUT_TOKENS` | `16384` | Maximum output tokens allowed per rewrite request. |
| `REASONING_EFFORT` | *(not sent)* | Optional: `low`, `medium`, or `high` for reasoning models. |
| `LIMIT_PER_VISITOR` | `10` | Maximum custom changes per visitor per UTC day. |
| `LIMIT_PER_IP` | `30` | Maximum custom changes per IP address per UTC day. |
| `LIMIT_PER_DAY` | `300` | Maximum custom changes globally per UTC day. |
| `TRUST_PROXY` | `0` | Set to `1` behind a single reverse proxy (automatically enabled when `VERCEL=1`). |
| `PORT` | `3000` | Port for `server.ts`. |
| `HOST` | `0.0.0.0` | Host interface for `server.ts`. |

> **Note:** Speculation rounds use a separate higher internal daily budget (`max(limit × 3, 25)` per visitor) so background predictions stay responsive without immediately consuming your manual edit quota. Limits are stored in memory and reset at midnight UTC or on server restart.

---

## API Reference

| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/health?visitorId=...` | `GET` | Returns `{ ok, apiKeyConfigured, configuredModel, quota }`. |
| `/api/change` | `POST` | Rewrites `html` using `prompt` and `recentSummaries`. Returns `{ summary, html, telemetry, quota }`. |
| `/api/speculate` | `POST` | Streams SSE events (`predictions`, `candidate_ready`, `candidate_error`, `speculate_error`, `done`) for the active `baseVersionId`. |

---

## Security & Safety

- **Secret Isolation** — `FIREWORKS_API_KEY` stays strictly in server-side `process.env`; it is never bundled into the client or returned in API responses.
- **Sandboxed Execution** — Every preview renders via `srcDoc` inside `<iframe sandbox="allow-scripts">` with any existing CSP meta tags stripped and replaced by:
  ```text
  default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:;
  ```
- **Input & Resource Bounds** — Express enforces a `512kb` JSON body limit, prompts are capped at `2,000` characters, HTML payloads at `250,000` characters, visitor IDs are sanitized, and outbound Fireworks calls abort after `90` seconds or immediately if the client disconnects.
- **Minimal Logging** — Server logs record only timing, routed model ID, token counts, and error messages—never user prompts, generated HTML, API keys, or IP addresses.

---

## Deployment

### Vercel
This repository includes `vercel.json` and `api/index.ts` wired to the shared Express app (`src/server/app.ts`):
1. Import the repository into Vercel.
2. Add `FIREWORKS_API_KEY` (and any optional overrides) under **Project Settings → Environment Variables**.
3. Deploy. Vercel runs `npm run build`, serves `dist/` as static files, and routes `/api/*` to `api/index.ts`.

> **Timeout Note:** Custom edits and parallel SSE speculation can take 15–90 seconds depending on the routed model and app size. Make sure your hosting tier allows sufficiently long serverless/request timeouts.

### Single-Instance Node Hosts (Render, Railway, Fly.io, Cloud Run)
1. Build command: `npm install && npm run build`
2. Start command: `npm start` (with `NODE_ENV=production`)
3. Set `FIREWORKS_API_KEY` and `TRUST_PROXY=1`.

---

## Project Structure

```text
.
├── api/
│   └── index.ts              # Vercel serverless entrypoint exporting Express app
├── src/
│   ├── components/
│   │   ├── ControlRail.tsx   # Prompt composer, speculative cards, version timeline
│   │   ├── SandboxModal.tsx  # Active iframe sandbox & CSP disclosure dialog
│   │   ├── StagePane.tsx     # Preview, Code, Diff views & telemetry strip
│   │   └── TopBar.tsx        # Studio navigation & HTML export action
│   ├── lib/
│   │   ├── diff.ts           # LCS line-by-line & side-by-side HTML diff engine
│   │   ├── sandbox.ts        # CSP stripping & strict sandbox policy injection
│   │   ├── starterApp.ts     # Self-contained Focus Queue starter app (v1)
│   │   └── types.ts          # Shared frontend TypeScript types
│   ├── server/
│   │   ├── app.ts            # Shared Express routes (/health, /change, /speculate)
│   │   ├── limits.ts         # In-memory UTC daily quota enforcement
│   │   └── model.ts          # Fireworks Nexus Auto client, parsing & retry logic
│   ├── App.tsx               # Root studio state, SSE orchestration & localStorage
│   ├── index.css             # Tailwind v4 theme & typography tokens
│   └── main.tsx              # React DOM mount
├── server.ts                 # Local dev (Vite middleware) & production Node server
├── vercel.json               # Vercel build & /api/* rewrite configuration
├── .env.example              # Safe environment variable template
└── package.json              # Scripts & dependencies
```

---

## Roadmap

- Multiple selectable starter app templates (e.g., Kanban board, Habit tracker, Pomodoro timer).
- Speculative prediction depth & cost controls per session.
- Optional cloud persistence for sharing versioned app snapshots.
