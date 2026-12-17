export interface ModelTelemetry {
  model: string;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface RewriteResult {
  summary: string;
  html: string;
  telemetry: ModelTelemetry;
}

export interface PredictedChange {
  title: string;
  prompt: string;
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface FireworksResponse {
  model?: string;
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  error?: {
    message?: string;
  };
}

const REQUEST_TIMEOUT_MS = 90_000;

function getFireworksConfig() {
  const apiKey = (process.env.FIREWORKS_API_KEY ?? '').trim();
  const baseUrl = (process.env.FIREWORKS_BASE_URL ?? 'https://api.fireworks.ai/inference/v1').replace(/\/+$/, '');
  const model = (process.env.MODEL ?? 'auto').trim() || 'auto';
  const maxOutputTokens = Number.parseInt(process.env.MAX_OUTPUT_TOKENS ?? '16384', 10) || 16384;
  const reasoningEffort = (process.env.REASONING_EFFORT ?? '').trim();

  return {
    apiKey,
    baseUrl,
    model,
    maxOutputTokens,
    reasoningEffort,
  };
}

async function callFireworksChat(options: {
  messages: ChatMessage[];
  maxTokens: number;
  temperature: number;
  signal?: AbortSignal;
}): Promise<{ content: string; telemetry: ModelTelemetry }> {
  const cfg = getFireworksConfig();
  if (!cfg.apiKey) {
    throw new Error('FIREWORKS_API_KEY is not configured on the server.');
  }

  const timeoutController = new AbortController();
  const timer = setTimeout(() => timeoutController.abort(new Error('Model request timed out after 90 seconds.')), REQUEST_TIMEOUT_MS);

  const combinedSignal = options.signal
    ? AbortSignal.any([options.signal, timeoutController.signal])
    : timeoutController.signal;

  const startedAt = Date.now();
  try {
    const body: Record<string, unknown> = {
      model: cfg.model,
      messages: options.messages,
      max_tokens: Math.min(options.maxTokens, cfg.maxOutputTokens),
      temperature: options.temperature,
    };

    if (cfg.reasoningEffort === 'low' || cfg.reasoningEffort === 'medium' || cfg.reasoningEffort === 'high') {
      body.reasoning_effort = cfg.reasoningEffort;
    }

    const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: combinedSignal,
    });

    const latencyMs = Date.now() - startedAt;
    const rawText = await res.text();
    let parsed: FireworksResponse = {};
    try {
      parsed = JSON.parse(rawText) as FireworksResponse;
    } catch {
      if (!res.ok) {
        throw new Error(`Fireworks API returned HTTP ${res.status}.`);
      }
      throw new Error('Fireworks API returned invalid JSON.');
    }

    if (!res.ok) {
      const apiMsg = parsed.error?.message || `HTTP ${res.status}`;
      throw new Error(`Fireworks API error: ${apiMsg}`);
    }

    const content = parsed.choices?.[0]?.message?.content ?? '';
    const routedModel = parsed.model || cfg.model;
    const promptTokens = parsed.usage?.prompt_tokens ?? 0;
    const completionTokens = parsed.usage?.completion_tokens ?? 0;
    const totalTokens = parsed.usage?.total_tokens ?? promptTokens + completionTokens;

    console.info(
      `[already] model=${routedModel} latency=${latencyMs}ms prompt_tokens=${promptTokens} completion_tokens=${completionTokens} total_tokens=${totalTokens}`,
    );

    if (!content.trim()) {
      throw new Error('Model returned an empty response.');
    }

    return {
      content,
      telemetry: {
        model: routedModel,
        latencyMs,
        promptTokens,
        completionTokens,
        totalTokens,
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

function extractSummaryAndHtml(raw: string): { summary: string; html: string } | null {
  const summaryMatch = raw.match(/<summary>([\s\S]*?)<\/summary>/i);
  const summary = summaryMatch
    ? summaryMatch[1].trim().replace(/\s+/g, ' ')
    : '';

  let html = '';
  const htmlTagMatch = raw.match(/<html_file>([\s\S]*?)<\/html_file>/i);
  if (htmlTagMatch) {
    html = htmlTagMatch[1].trim();
  } else {
    const fencedMatch = raw.match(/```(?:html)?\s*([\s\S]*?)```/i);
    if (fencedMatch) {
      html = fencedMatch[1].trim();
    } else {
      const docMatch = raw.match(/(<!doctype\s+html[\s\S]*<\/html>|<html[\s\S]*<\/html>)/i);
      if (docMatch) {
        html = docMatch[1].trim();
      }
    }
  }

  // Strip stray markdown fences if wrapped inside <html_file>
  html = html.replace(/^```(?:html)?\s*/i, '').replace(/\s*```$/i, '').trim();

  const lower = html.toLowerCase();
  const looksValid =
    html.length >= 120 &&
    (lower.includes('<!doctype html') || lower.includes('<html')) &&
    lower.includes('<body') &&
    lower.includes('</html>');

  if (!looksValid) {
    return null;
  }

  return {
    summary: summary || 'Applied the requested update to the application.',
    html,
  };
}

function mergeTelemetry(a: ModelTelemetry, b: ModelTelemetry): ModelTelemetry {
  return {
    model: b.model,
    latencyMs: a.latencyMs + b.latencyMs,
    promptTokens: a.promptTokens + b.promptTokens,
    completionTokens: a.completionTokens + b.completionTokens,
    totalTokens: a.totalTokens + b.totalTokens,
  };
}

export async function rewriteApp(options: {
  currentHtml: string;
  prompt: string;
  recentSummaries?: string[];
  signal?: AbortSignal;
}): Promise<RewriteResult> {
  const cfg = getFireworksConfig();
  const historyContext =
    options.recentSummaries && options.recentSummaries.length > 0
      ? `Recent changes applied so far:\n${options.recentSummaries.map((s, i) => `${i + 1}. ${s}`).join('\n')}`
      : 'This is the first edit to the starter app.';

  const systemPrompt = `You are Already, an expert frontend engineer updating a single-file HTML5 web application.

CRITICAL CONSTRAINTS:
1. The output runs inside a strictly sandboxed iframe with a Content Security Policy that blocks ALL network calls, external scripts, external stylesheets, external images, and external fonts.
2. Therefore, your HTML file MUST be 100% self-contained: put all CSS inside <style> and all JavaScript inside <script>. Never reference external CDNs, fonts, or image URLs.
3. Preserve existing working functionality and data structures unless the user asks to change or replace them.
4. Keep the UI crisp, responsive, accessible, and free of console errors.
5. Do NOT use alert(), confirm(), or prompt() dialogs. Use inline UI feedback instead.

RESPONSE FORMAT (STRICT):
Return ONLY these two XML-style blocks and nothing else:
<summary>1-2 concise sentences describing what changed.</summary>
<html_file>
<!doctype html>
...complete updated HTML5 document...
</html>
</html_file>`;

  const userPrompt = `${historyContext}

Requested change:
${options.prompt}

Current HTML file:
\`\`\`html
${options.currentHtml}
\`\`\``;

  const firstAttempt = await callFireworksChat({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    maxTokens: cfg.maxOutputTokens,
    temperature: 0.25,
    signal: options.signal,
  });

  const parsedFirst = extractSummaryAndHtml(firstAttempt.content);
  if (parsedFirst) {
    return {
      summary: parsedFirst.summary,
      html: parsedFirst.html,
      telemetry: firstAttempt.telemetry,
    };
  }

  // Retry once if format wasn't valid HTML
  const retryAttempt = await callFireworksChat({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
      { role: 'assistant', content: firstAttempt.content.slice(0, 4000) },
      {
        role: 'user',
        content:
          'Your previous reply did not contain a complete valid HTML document inside <html_file>...</html_file>. Return ONLY <summary>...</summary> and the complete valid <html_file><!doctype html>...</html></html_file>.',
      },
    ],
    maxTokens: cfg.maxOutputTokens,
    temperature: 0.15,
    signal: options.signal,
  });

  const parsedRetry = extractSummaryAndHtml(retryAttempt.content);
  const combinedTelemetry = mergeTelemetry(firstAttempt.telemetry, retryAttempt.telemetry);

  if (!parsedRetry) {
    throw new Error('Model did not return a valid single-file HTML document after retry.');
  }

  return {
    summary: parsedRetry.summary,
    html: parsedRetry.html,
    telemetry: combinedTelemetry,
  };
}

export async function predictNextChanges(options: {
  currentHtml: string;
  recentSummaries?: string[];
  signal?: AbortSignal;
}): Promise<{ predictions: [PredictedChange, PredictedChange]; telemetry: ModelTelemetry }> {
  const recentText =
    options.recentSummaries && options.recentSummaries.length > 0
      ? `Already completed edits:\n${options.recentSummaries.map((s, i) => `${i + 1}. ${s}`).join('\n')}`
      : 'No edits applied yet.';

  const systemPrompt = `You predict what a developer or product builder will ask to change next on a single-file HTML web app.

Return strictly valid JSON matching this schema and nothing else:
{
  "suggestions": [
    {
      "title": "Short 3-5 word label",
      "prompt": "Clear, specific 1-2 sentence instruction to implement this next change."
    },
    {
      "title": "Short 3-5 word label",
      "prompt": "Clear, specific 1-2 sentence instruction to implement this next change."
    }
  ]
}

Rules:
- Provide EXACTLY 2 distinct, genuinely useful next steps tailored to the current app's actual UI and features.
- Make one suggestion focus on a practical interactive feature/workflow upgrade, and the other on visual polish, layout, or data utility.
- Never repeat edits already completed.
- Remember the app runs offline in a sandboxed iframe (no external APIs or CDNs).`;

  const userPrompt = `${recentText}

Current HTML app:
\`\`\`html
${options.currentHtml.slice(0, 24_000)}
\`\`\``;

  const result = await callFireworksChat({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    maxTokens: 2500,
    temperature: 0.45,
    signal: options.signal,
  });

  const cleaned = result.content
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('Could not parse speculative predictions JSON.');
  }

  let parsed: { suggestions?: Array<{ title?: unknown; prompt?: unknown }> };
  try {
    parsed = JSON.parse(jsonMatch[0]) as { suggestions?: Array<{ title?: unknown; prompt?: unknown }> };
  } catch {
    throw new Error('Invalid JSON returned for speculative predictions.');
  }

  const list = Array.isArray(parsed.suggestions) ? parsed.suggestions : [];
  const valid = list
    .filter((item) => typeof item?.title === 'string' && typeof item?.prompt === 'string')
    .map((item) => ({
      title: String(item.title).trim().slice(0, 64),
      prompt: String(item.prompt).trim().slice(0, 400),
    }))
    .filter((item) => item.title.length > 0 && item.prompt.length > 0);

  if (valid.length < 2) {
    throw new Error('Model returned fewer than 2 valid next-change predictions.');
  }

  return {
    predictions: [valid[0], valid[1]],
    telemetry: result.telemetry,
  };
}

export function isApiKeyConfigured(): boolean {
  return Boolean((process.env.FIREWORKS_API_KEY ?? '').trim());
}

export function getConfiguredModelName(): string {
  return (process.env.MODEL ?? 'auto').trim() || 'auto';
}
