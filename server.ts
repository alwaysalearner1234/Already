import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  consumeChangeQuota,
  consumeSpeculationQuota,
  getQuotaStatus,
} from './src/server/limits.ts';
import {
  getConfiguredModelName,
  isApiKeyConfigured,
  predictNextChanges,
  rewriteApp,
} from './src/server/model.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MAX_HTML_LENGTH = 250_000;
const MAX_PROMPT_LENGTH = 2_000;

function sanitizeVisitorId(raw: unknown): string {
  if (typeof raw !== 'string') return 'anonymous';
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || 'anonymous';
}

function sanitizeSummaries(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim().slice(0, 240))
    .filter(Boolean)
    .slice(-6);
}

function getClientIp(req: express.Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

async function startServer() {
  const app = express();

  if (process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true') {
    app.set('trust proxy', 1);
  }

  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (req, res) => {
    const visitorId = sanitizeVisitorId(req.query.visitorId);
    const quota = getQuotaStatus(visitorId, getClientIp(req));
    res.json({
      ok: true,
      apiKeyConfigured: isApiKeyConfigured(),
      configuredModel: getConfiguredModelName(),
      quota,
    });
  });

  app.post('/api/change', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const visitorId = sanitizeVisitorId(body.visitorId);
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const html = typeof body.html === 'string' ? body.html : '';
    const recentSummaries = sanitizeSummaries(body.recentSummaries);
    const ip = getClientIp(req);

    if (!prompt || prompt.length > MAX_PROMPT_LENGTH) {
      res.status(400).json({ error: `Prompt must be between 1 and ${MAX_PROMPT_LENGTH} characters.` });
      return;
    }

    if (!html || html.length > MAX_HTML_LENGTH) {
      res.status(400).json({ error: 'Current HTML payload is missing or exceeds the 250KB limit.' });
      return;
    }

    if (!isApiKeyConfigured()) {
      res.status(503).json({
        error: 'FIREWORKS_API_KEY is not configured on the server. Add it in Secrets to enable live Nexus Auto edits.',
        quota: getQuotaStatus(visitorId, ip),
      });
      return;
    }

    const quotaCheck = consumeChangeQuota(visitorId, ip);
    if (!quotaCheck.allowed) {
      res.status(429).json({
        error: quotaCheck.reason,
        quota: quotaCheck.quota,
      });
      return;
    }

    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        controller.abort(new Error('Client disconnected'));
      }
    });

    try {
      const result = await rewriteApp({
        currentHtml: html,
        prompt,
        recentSummaries,
        signal: controller.signal,
      });

      res.json({
        summary: result.summary,
        html: result.html,
        telemetry: result.telemetry,
        quota: quotaCheck.quota,
      });
    } catch (err) {
      if (controller.signal.aborted && res.writableEnded) {
        return;
      }
      const message = err instanceof Error ? err.message : 'Failed to generate update.';
      console.error(`[already] change error: ${message}`);
      res.status(502).json({
        error: message,
        quota: quotaCheck.quota,
      });
    }
  });

  app.post('/api/speculate', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const visitorId = sanitizeVisitorId(body.visitorId);
    const baseVersionId = typeof body.baseVersionId === 'string' ? body.baseVersionId.slice(0, 80) : '';
    const html = typeof body.html === 'string' ? body.html : '';
    const recentSummaries = sanitizeSummaries(body.recentSummaries);
    const ip = getClientIp(req);

    if (!baseVersionId || !html || html.length > MAX_HTML_LENGTH) {
      res.status(400).json({ error: 'Invalid speculation payload.' });
      return;
    }

    if (!isApiKeyConfigured()) {
      res.status(503).json({
        error: 'FIREWORKS_API_KEY is not configured on the server.',
      });
      return;
    }

    const specCheck = consumeSpeculationQuota(visitorId, ip);
    if (!specCheck.allowed) {
      res.status(429).json({ error: specCheck.reason });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(': connected\n\n');

    const controller = new AbortController();
    let closed = false;

    res.on('close', () => {
      if (!res.writableEnded) {
        closed = true;
        controller.abort(new Error('Speculation superseded or client closed'));
      }
    });

    const sendEvent = (event: string, data: unknown) => {
      if (closed || res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const { predictions } = await predictNextChanges({
        currentHtml: html,
        recentSummaries,
        signal: controller.signal,
      });

      if (closed) return;

      sendEvent('predictions', {
        baseVersionId,
        predictions: predictions.map((p, slot) => ({
          slot,
          title: p.title,
          prompt: p.prompt,
        })),
      });

      await Promise.allSettled(
        predictions.map(async (prediction, slot) => {
          if (closed) return;
          try {
            const built = await rewriteApp({
              currentHtml: html,
              prompt: prediction.prompt,
              recentSummaries,
              signal: controller.signal,
            });
            if (closed) return;
            sendEvent('candidate_ready', {
              slot,
              baseVersionId,
              title: prediction.title,
              prompt: prediction.prompt,
              summary: built.summary,
              html: built.html,
              telemetry: built.telemetry,
            });
          } catch (err) {
            if (closed) return;
            const message = err instanceof Error ? err.message : 'Failed to pre-build suggestion.';
            sendEvent('candidate_error', {
              slot,
              baseVersionId,
              error: message,
            });
          }
        }),
      );

      sendEvent('done', { baseVersionId });
      if (!res.writableEnded) {
        res.end();
      }
    } catch (err) {
      if (!closed) {
        const message = err instanceof Error ? err.message : 'Prediction failed.';
        sendEvent('speculate_error', { baseVersionId, error: message });
        if (!res.writableEnded) {
          res.end();
        }
      }
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const port = Number.parseInt(process.env.PORT ?? '3000', 10) || 3000;
  const host = process.env.HOST || '0.0.0.0';

  app.listen(port, host, () => {
    console.info(`[already] server listening on http://${host}:${port}`);
  });
}

startServer().catch((err) => {
  console.error('[already] failed to start server:', err);
  process.exit(1);
});
