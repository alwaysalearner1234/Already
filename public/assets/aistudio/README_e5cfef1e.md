# Already

Your next change, ready before you ask.

Already is a public try-it page for a coding helper. You describe a change to a small web app, and Already rewrites the app with Fireworks Nexus Auto and shows the result in a live preview.

This is version 1. Next, Already will guess your two most likely next changes and build them in the background, so they're ready the moment you ask.

## Run it locally

You need Node.js 24 or newer.

```
npm install
copy .env.example .env
```

On macOS or Linux, use `cp` instead of `copy`. Open `.env` and set `FIREWORKS_API_KEY` to your Fireworks or Nexus key. Then start the server:

```
npm start
```

Open http://localhost:3000.

On Windows, if PowerShell says running scripts is disabled, use Command Prompt or type `npm.cmd` instead of `npm`.

- `npm run dev` restarts the server when you change code in `src`. Changes in `public` show up when you refresh the page.
- `npm run typecheck` checks the TypeScript.

## Settings

| Variable | Default | What it does |
|---|---|---|
| `FIREWORKS_API_KEY` | required | Key for the Fireworks API. When you deploy, use a service-account key from Nexus Settings → API Keys, because sign-in keys expire after 7 days. |
| `MODEL` | `auto` | Model ID. `auto` is Nexus Auto, which picks a model for each request. |
| `FIREWORKS_BASE_URL` | `https://api.fireworks.ai/inference/v1` | OpenAI-compatible API base URL. |
| `REASONING_EFFORT` | not sent | `low`, `medium` or `high`, for models that reason before answering. |
| `MAX_OUTPUT_TOKENS` | `16384` | The longest reply the model may write. |
| `LIMIT_PER_VISITOR` | `10` | Changes per visitor per day. |
| `LIMIT_PER_IP` | `30` | Changes per IP address per day. |
| `LIMIT_PER_DAY` | `300` | Changes per day for all visitors together. |
| `PORT` | `3000` | Port to listen on. |
| `HOST` | `0.0.0.0` | Address to listen on. |
| `TRUST_PROXY` | off | Set to `1` when the app runs behind one proxy, such as Render's, so limits use the visitor's real IP address. |

Limits are counted in memory. They reset at midnight UTC and whenever the server restarts, so run a single instance.

## Deploy on Render

1. Push this folder to a GitHub repository.
2. In Render, create a Web Service from that repository.
3. Set the build command to `npm install` and the start command to `npm start`.
4. Add the environment variables `FIREWORKS_API_KEY` and `TRUST_PROXY=1`.

Any host that runs a normal Node server works. A change can take up to 90 seconds, so the host must allow requests that long.

## How it stays safe

- The API key stays on the server. The browser never sees it.
- The model's code runs in a sandboxed iframe with its own opaque origin and a Content Security Policy that blocks all network access. It can't read this page, its cookies or other sites.
- Request bodies are size-limited, model calls stop after 90 seconds, and every visitor has a daily cap without needing an account.
- The server logs only timing, the model name and token counts. It doesn't log requests, files or IP addresses.

## How it works

- `src/server.ts` serves the page and the API, and applies the limits.
- `src/model.ts` sends the current file and the request to the model. It pulls the summary and the updated file out of the reply, and retries once if the reply isn't in the right format.
- `src/limits.ts` counts changes per visitor, per IP address and per day.
- `public/app.js` keeps the app and its history in the browser, so the server stores nothing.
- `samples/todo.html` is the app visitors start from.

## Built with

Kiro wrote this first version. Changes run on Fireworks Nexus Auto.
