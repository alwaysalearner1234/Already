import { useCallback, useEffect, useRef, useState } from 'react';
import { ControlRail } from './components/ControlRail';
import { SandboxModal } from './components/SandboxModal';
import { StagePane } from './components/StagePane';
import { TopBar } from './components/TopBar';
import { createStarterVersion } from './lib/starterApp';
import type {
  AppVersion,
  QuotaInfo,
  SpeculativeCandidate,
  Telemetry,
  ViewMode,
  ViewportSize,
} from './lib/types';

const STORAGE_KEY_WORKSPACE = 'already_workspace_v2';
const STORAGE_KEY_VISITOR = 'already_visitor_id';

function getOrCreateVisitorId(): string {
  try {
    const existing = localStorage.getItem(STORAGE_KEY_VISITOR);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `v_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(STORAGE_KEY_VISITOR, generated);
    return generated;
  } catch {
    return 'local-visitor';
  }
}

function loadSavedWorkspace(): { versions: AppVersion[]; activeIndex: number } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_WORKSPACE);
    if (raw) {
      const parsed = JSON.parse(raw) as { versions?: AppVersion[]; activeIndex?: number };
      if (Array.isArray(parsed.versions) && parsed.versions.length > 0) {
        const clampedIndex = Math.max(
          0,
          Math.min(typeof parsed.activeIndex === 'number' ? parsed.activeIndex : parsed.versions.length - 1, parsed.versions.length - 1),
        );
        return { versions: parsed.versions, activeIndex: clampedIndex };
      }
    }
  } catch {
    // Ignore corrupt localStorage and fall back to starter
  }
  return { versions: [createStarterVersion()], activeIndex: 0 };
}

function makeIdleCandidates(baseVersionId: string): [SpeculativeCandidate, SpeculativeCandidate] {
  return [
    { slot: 0, baseVersionId, status: 'idle', title: '', prompt: '' },
    { slot: 1, baseVersionId, status: 'idle', title: '', prompt: '' },
  ];
}

function makeTitleFromPrompt(prompt: string): string {
  const words = prompt.trim().replace(/\s+/g, ' ').split(' ').slice(0, 6);
  const joined = words.join(' ');
  return joined.length < prompt.trim().length ? `${joined}…` : joined;
}

export default function App() {
  const [visitorId] = useState<string>(() => getOrCreateVisitorId());
  const [workspace, setWorkspace] = useState<{ versions: AppVersion[]; activeIndex: number }>(() =>
    loadSavedWorkspace(),
  );
  const [prompt, setPrompt] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('preview');
  const [viewport, setViewport] = useState<ViewportSize>('desktop');
  const [sandboxOpen, setSandboxOpen] = useState(false);

  const [apiKeyConfigured, setApiKeyConfigured] = useState(true);
  const [quota, setQuota] = useState<QuotaInfo | null>(null);
  const [isBuilding, setIsBuilding] = useState(false);
  const [isSpeculating, setIsSpeculating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const activeVersion = workspace.versions[workspace.activeIndex];
  const previousVersion = workspace.activeIndex > 0 ? workspace.versions[workspace.activeIndex - 1] : null;

  const [candidates, setCandidates] = useState<[SpeculativeCandidate, SpeculativeCandidate]>(() =>
    makeIdleCandidates(activeVersion.id),
  );

  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const buildAbortRef = useRef<AbortController | null>(null);
  const specAbortRef = useRef<AbortController | null>(null);
  const activeVersionIdRef = useRef<string>(activeVersion.id);
  activeVersionIdRef.current = activeVersion.id;

  // Persist workspace versions and active index
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_WORKSPACE, JSON.stringify(workspace));
    } catch {
      // Ignore storage quota errors
    }
  }, [workspace]);

  // Fetch server health and daily quota on mount
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/health?visitorId=${encodeURIComponent(visitorId)}`)
      .then((res) => res.json())
      .then((data: { apiKeyConfigured?: boolean; quota?: QuotaInfo }) => {
        if (cancelled) return;
        setApiKeyConfigured(Boolean(data.apiKeyConfigured));
        if (data.quota) setQuota(data.quota);
      })
      .catch(() => {
        // Ignore transient startup checks
      });
    return () => {
      cancelled = true;
    };
  }, [visitorId]);

  const startSpeculation = useCallback(
    async (targetVersion: AppVersion, historyUpToTarget: AppVersion[]) => {
      specAbortRef.current?.abort();

      if (!apiKeyConfigured) {
        setCandidates(makeIdleCandidates(targetVersion.id));
        setIsSpeculating(false);
        return;
      }

      const controller = new AbortController();
      specAbortRef.current = controller;
      setIsSpeculating(true);
      setCandidates([
        { slot: 0, baseVersionId: targetVersion.id, status: 'predicting', title: '', prompt: '' },
        { slot: 1, baseVersionId: targetVersion.id, status: 'predicting', title: '', prompt: '' },
      ]);

      try {
        const res = await fetch('/api/speculate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            visitorId,
            baseVersionId: targetVersion.id,
            html: targetVersion.html,
            recentSummaries: historyUpToTarget.slice(-5).map((v) => v.summary),
          }),
        });

        if (!res.ok) {
          const errPayload = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errPayload.error || `Prediction request failed (${res.status})`);
        }

        if (!res.body) {
          throw new Error('Streaming response unavailable.');
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        const handleSseBlock = (block: string) => {
          const lines = block.split('\n');
          let eventName = 'message';
          let dataStr = '';

          for (const line of lines) {
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataStr += line.slice(5).trim();
            }
          }

          if (!dataStr) return;
          const payload = JSON.parse(dataStr) as Record<string, unknown>;
          if (payload.baseVersionId && payload.baseVersionId !== activeVersionIdRef.current) {
            return;
          }

          if (eventName === 'predictions') {
            const preds = payload.predictions as Array<{ slot: 0 | 1; title: string; prompt: string }>;
            if (Array.isArray(preds) && preds.length >= 2) {
              setCandidates([
                {
                  slot: 0,
                  baseVersionId: targetVersion.id,
                  status: 'building',
                  title: preds[0].title,
                  prompt: preds[0].prompt,
                },
                {
                  slot: 1,
                  baseVersionId: targetVersion.id,
                  status: 'building',
                  title: preds[1].title,
                  prompt: preds[1].prompt,
                },
              ]);
            }
          } else if (eventName === 'candidate_ready') {
            const slot = payload.slot as 0 | 1;
            setCandidates((prev) => {
              const next: [SpeculativeCandidate, SpeculativeCandidate] = [prev[0], prev[1]];
              next[slot] = {
                slot,
                baseVersionId: targetVersion.id,
                status: 'ready',
                title: String(payload.title || prev[slot].title),
                prompt: String(payload.prompt || prev[slot].prompt),
                summary: String(payload.summary || ''),
                html: String(payload.html || ''),
                telemetry: payload.telemetry as Omit<Telemetry, 'source'>,
              };
              return next;
            });
          } else if (eventName === 'candidate_error') {
            const slot = payload.slot as 0 | 1;
            setCandidates((prev) => {
              const next: [SpeculativeCandidate, SpeculativeCandidate] = [prev[0], prev[1]];
              next[slot] = {
                ...prev[slot],
                status: 'error',
                error: String(payload.error || 'Failed to pre-build suggestion.'),
              };
              return next;
            });
          } else if (eventName === 'speculate_error') {
            const msg = String(payload.error || 'Could not predict next changes.');
            setCandidates([
              { slot: 0, baseVersionId: targetVersion.id, status: 'error', title: 'Prediction unavailable', prompt: '', error: msg },
              { slot: 1, baseVersionId: targetVersion.id, status: 'error', title: 'Prediction unavailable', prompt: '', error: msg },
            ]);
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let splitIdx = buffer.indexOf('\n\n');
          while (splitIdx !== -1) {
            const block = buffer.slice(0, splitIdx).trim();
            buffer = buffer.slice(splitIdx + 2);
            if (block) {
              handleSseBlock(block);
            }
            splitIdx = buffer.indexOf('\n\n');
          }
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        const msg = err instanceof Error ? err.message : 'Could not predict next changes.';
        setCandidates([
          { slot: 0, baseVersionId: targetVersion.id, status: 'error', title: 'Prediction unavailable', prompt: '', error: msg },
          { slot: 1, baseVersionId: targetVersion.id, status: 'error', title: 'Prediction unavailable', prompt: '', error: msg },
        ]);
      } finally {
        if (specAbortRef.current === controller) {
          setIsSpeculating(false);
        }
      }
    },
    [apiKeyConfigured, visitorId],
  );

  // Trigger speculative background pre-builds whenever the active version changes
  useEffect(() => {
    const historyUpToTarget = workspace.versions.slice(0, workspace.activeIndex + 1);
    void startSpeculation(activeVersion, historyUpToTarget);
    return () => {
      specAbortRef.current?.abort();
    };
  }, [activeVersion.id, apiKeyConfigured]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSubmitPrompt() {
    const trimmed = prompt.trim();
    if (!trimmed || isBuilding) return;

    specAbortRef.current?.abort();
    buildAbortRef.current?.abort();
    const controller = new AbortController();
    buildAbortRef.current = controller;

    setErrorMessage(null);
    setIsBuilding(true);

    try {
      const historyUpToActive = workspace.versions.slice(0, workspace.activeIndex + 1);
      const res = await fetch('/api/change', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          visitorId,
          prompt: trimmed,
          html: activeVersion.html,
          recentSummaries: historyUpToActive.slice(-5).map((v) => v.summary),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        summary?: string;
        html?: string;
        telemetry?: Omit<Telemetry, 'source'>;
        quota?: QuotaInfo;
        error?: string;
      };

      if (data.quota) {
        setQuota(data.quota);
      }

      if (!res.ok || !data.html || !data.telemetry) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }

      const nextIndex = historyUpToActive.length + 1;
      const newVersion: AppVersion = {
        id: `v${nextIndex}-${Date.now()}`,
        index: nextIndex,
        title: makeTitleFromPrompt(trimmed),
        summary: data.summary || 'Updated the application.',
        prompt: trimmed,
        html: data.html,
        createdAt: new Date().toISOString(),
        telemetry: {
          ...data.telemetry,
          source: 'live',
        },
      };

      setWorkspace({
        versions: [...historyUpToActive, newVersion],
        activeIndex: historyUpToActive.length,
      });
      setPrompt('');
    } catch (err) {
      if (controller.signal.aborted) return;
      setErrorMessage(err instanceof Error ? err.message : 'Failed to apply change.');
    } finally {
      if (buildAbortRef.current === controller) {
        setIsBuilding(false);
      }
    }
  }

  function handleCancelBuild() {
    buildAbortRef.current?.abort();
    setIsBuilding(false);
  }

  function handleApplyCandidate(cand: SpeculativeCandidate) {
    if (cand.status !== 'ready' || !cand.html || !cand.telemetry || isBuilding) return;

    specAbortRef.current?.abort();
    setErrorMessage(null);

    const historyUpToActive = workspace.versions.slice(0, workspace.activeIndex + 1);
    const nextIndex = historyUpToActive.length + 1;
    const promoted: AppVersion = {
      id: `v${nextIndex}-${Date.now()}`,
      index: nextIndex,
      title: cand.title,
      summary: cand.summary || cand.prompt,
      prompt: cand.prompt,
      html: cand.html,
      createdAt: new Date().toISOString(),
      telemetry: {
        ...cand.telemetry,
        source: 'prebuilt',
      },
    };

    setWorkspace({
      versions: [...historyUpToActive, promoted],
      activeIndex: historyUpToActive.length,
    });
  }

  function handleResetStarter() {
    buildAbortRef.current?.abort();
    specAbortRef.current?.abort();
    setIsBuilding(false);
    setErrorMessage(null);
    setPrompt('');
    setViewMode('preview');
    setWorkspace({ versions: [createStarterVersion()], activeIndex: 0 });
  }

  function handleExportHtml() {
    const blob = new Blob([activeVersion.html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `already-app-v${activeVersion.index}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#090D16] text-slate-100">
      <TopBar
        onFocusStudio={() => {
          setViewMode('preview');
          composerRef.current?.focus();
        }}
        onOpenDiff={() => setViewMode('diff')}
        onOpenSandbox={() => setSandboxOpen(true)}
        onResetStarter={handleResetStarter}
        onExportHtml={handleExportHtml}
      />

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        <ControlRail
          composerRef={composerRef}
          prompt={prompt}
          onPromptChange={setPrompt}
          onSubmitPrompt={handleSubmitPrompt}
          onCancelBuild={handleCancelBuild}
          isBuilding={isBuilding}
          errorMessage={errorMessage}
          onDismissError={() => setErrorMessage(null)}
          apiKeyConfigured={apiKeyConfigured}
          quota={quota}
          candidates={candidates}
          onApplyCandidate={handleApplyCandidate}
          onFillPromptFromCandidate={(text) => {
            setPrompt(text);
            composerRef.current?.focus();
          }}
          onRefreshSpeculations={() => {
            const historyUpToTarget = workspace.versions.slice(0, workspace.activeIndex + 1);
            void startSpeculation(activeVersion, historyUpToTarget);
          }}
          isSpeculating={isSpeculating}
          versions={workspace.versions}
          activeIndex={workspace.activeIndex}
          onSelectVersion={(idx) => setWorkspace((prev) => ({ ...prev, activeIndex: idx }))}
          onUndo={() =>
            setWorkspace((prev) => ({
              ...prev,
              activeIndex: Math.max(0, prev.activeIndex - 1),
            }))
          }
          onRedo={() =>
            setWorkspace((prev) => ({
              ...prev,
              activeIndex: Math.min(prev.versions.length - 1, prev.activeIndex + 1),
            }))
          }
        />

        <StagePane
          activeVersion={activeVersion}
          previousVersion={previousVersion}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          viewport={viewport}
          onViewportChange={setViewport}
          isBuilding={isBuilding}
        />
      </div>

      <SandboxModal open={sandboxOpen} onClose={() => setSandboxOpen(false)} />
    </div>
  );
}
