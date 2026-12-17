import type { RefObject } from 'react';
import {
  AlertCircle,
  ArrowRight,
  History,
  Redo2,
  RefreshCw,
  Send,
  Square,
  Undo2,
  Zap,
} from 'lucide-react';
import type { AppVersion, QuotaInfo, SpeculativeCandidate } from '../lib/types';

interface ControlRailProps {
  composerRef: RefObject<HTMLTextAreaElement | null>;
  prompt: string;
  onPromptChange: (value: string) => void;
  onSubmitPrompt: () => void;
  onCancelBuild: () => void;
  isBuilding: boolean;
  errorMessage: string | null;
  onDismissError: () => void;
  apiKeyConfigured: boolean;
  quota: QuotaInfo | null;
  candidates: [SpeculativeCandidate, SpeculativeCandidate];
  onApplyCandidate: (candidate: SpeculativeCandidate) => void;
  onFillPromptFromCandidate: (promptText: string) => void;
  onRefreshSpeculations: () => void;
  isSpeculating: boolean;
  versions: AppVersion[];
  activeIndex: number;
  onSelectVersion: (index: number) => void;
  onUndo: () => void;
  onRedo: () => void;
}

function formatShortModel(model: string): string {
  const segments = model.split('/');
  return segments[segments.length - 1] || model;
}

function formatLatency(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function ControlRail({
  composerRef,
  prompt,
  onPromptChange,
  onSubmitPrompt,
  onCancelBuild,
  isBuilding,
  errorMessage,
  onDismissError,
  apiKeyConfigured,
  quota,
  candidates,
  onApplyCandidate,
  onFillPromptFromCandidate,
  onRefreshSpeculations,
  isSpeculating,
  versions,
  activeIndex,
  onSelectVersion,
  onUndo,
  onRedo,
}: ControlRailProps) {
  const canUndo = activeIndex > 0;
  const canRedo = activeIndex < versions.length - 1;
  const quotaDepleted = quota !== null && quota.visitorRemaining <= 0;

  return (
    <aside className="w-full lg:w-[420px] xl:w-[448px] shrink-0 border-b lg:border-b-0 lg:border-r border-white/8 bg-[#0C121E] flex flex-col lg:h-full overflow-hidden">
      {/* Section 1: Prompt Composer */}
      <section className="p-5 border-b border-white/8 shrink-0">
        <div className="flex items-baseline justify-between gap-4 mb-2.5">
          <label htmlFor="prompt-composer" className="font-display text-sm font-semibold text-slate-100">
            Describe a change
          </label>
          {quota && (
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              {quota.visitorRemaining} / {quota.visitorLimit} left today
            </span>
          )}
        </div>

        <textarea
          ref={composerRef}
          id="prompt-composer"
          rows={3}
          value={prompt}
          onChange={(e) => onPromptChange(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              if (!isBuilding && prompt.trim() && apiKeyConfigured && !quotaDepleted) {
                onSubmitPrompt();
              }
            }
          }}
          placeholder="Add priority labels, dark mode toggle, keyboard shortcuts, or drag-to-reorder..."
          disabled={isBuilding}
          className="w-full resize-none rounded-lg border border-white/10 bg-[#111827] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#F97316] focus:outline-none disabled:opacity-60"
        />

        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500">Cmd/Ctrl + Enter to apply</span>
          <div className="flex items-center gap-2">
            {isBuilding ? (
              <button
                type="button"
                onClick={onCancelBuild}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-white/8 hover:bg-white/12 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" aria-hidden="true" />
                Cancel
              </button>
            ) : (
              <button
                type="button"
                onClick={onSubmitPrompt}
                disabled={!prompt.trim() || !apiKeyConfigured || quotaDepleted}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F97316]"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                Apply Change
              </button>
            )}
          </div>
        </div>

        {!apiKeyConfigured && (
          <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-950/25 px-3.5 py-2.5 text-xs text-amber-200 leading-relaxed">
            Server secret <code className="font-mono text-amber-100">FIREWORKS_API_KEY</code> is not set yet. Add it in
            Secrets to enable live Nexus Auto builds and background predictions.
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mt-3 flex items-start justify-between gap-3 rounded-lg border border-red-500/30 bg-red-950/30 px-3.5 py-2.5 text-xs text-red-200"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="leading-relaxed">{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={onDismissError}
              className="text-red-300 hover:text-white shrink-0 font-medium cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}
      </section>

      {/* Section 2: Ready Before You Ask (Speculative Next Changes) */}
      <section className="p-5 border-b border-white/8 shrink-0">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">Ready Before You Ask</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Two predicted next changes pre-built in the background
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshSpeculations}
            disabled={!apiKeyConfigured || isBuilding}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSpeculating ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
        </div>

        <div className="space-y-2.5">
          {candidates.map((cand) => {
            if (cand.status === 'idle' || cand.status === 'predicting') {
              return (
                <div
                  key={cand.slot}
                  className="rounded-lg border border-white/8 bg-[#111827] px-3.5 py-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="h-3.5 w-36 rounded bg-white/8" />
                    <span className="text-[11px] font-medium text-slate-400">
                      {apiKeyConfigured ? 'Predicting edit...' : 'Awaiting API key'}
                    </span>
                  </div>
                  <div className="mt-2 h-3 w-full rounded bg-white/5" />
                </div>
              );
            }

            if (cand.status === 'error') {
              return (
                <div
                  key={cand.slot}
                  className="rounded-lg border border-red-500/25 bg-[#111827] px-3.5 py-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-200 truncate">
                      {cand.title || `Suggestion ${cand.slot + 1}`}
                    </span>
                    <span className="text-[11px] font-medium text-red-400 shrink-0">Failed</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400 line-clamp-2">{cand.error || 'Could not pre-build.'}</p>
                </div>
              );
            }

            if (cand.status === 'building') {
              return (
                <div
                  key={cand.slot}
                  className="rounded-lg border border-white/10 bg-[#111827] px-3.5 py-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-100 truncate">{cand.title}</span>
                    <span className="text-[11px] font-medium text-amber-400 shrink-0">Pre-building...</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400 line-clamp-2 leading-relaxed">{cand.prompt}</p>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                    <span>Running on Nexus Auto</span>
                    <button
                      type="button"
                      onClick={() => onFillPromptFromCandidate(cand.prompt)}
                      className="text-slate-300 hover:text-white underline underline-offset-2 cursor-pointer"
                    >
                      Edit prompt
                    </button>
                  </div>
                </div>
              );
            }

            // Ready state: instant 0ms apply!
            return (
              <button
                key={cand.slot}
                type="button"
                onClick={() => onApplyCandidate(cand)}
                disabled={isBuilding}
                className="w-full text-left rounded-lg border border-emerald-500/35 bg-[#111827] hover:bg-[#151E30] hover:border-emerald-400/60 px-3.5 py-3 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 group"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100 truncate">{cand.title}</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 shrink-0">
                    <Zap className="w-3 h-3" aria-hidden="true" />
                    Ready · Instant
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-300 line-clamp-2 leading-relaxed">
                  {cand.summary || cand.prompt}
                </p>
                {cand.telemetry && (
                  <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-400 font-mono tabular-nums">
                    <span className="truncate">
                      {formatShortModel(cand.telemetry.model)} · {formatLatency(cand.telemetry.latencyMs)} ·{' '}
                      {cand.telemetry.totalTokens.toLocaleString()} tok
                    </span>
                    <span className="inline-flex items-center gap-1 font-sans font-medium text-emerald-300 group-hover:translate-x-0.5 transition-transform shrink-0">
                      Apply <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 3: Version History Timeline */}
      <section className="flex-1 min-h-[220px] flex flex-col overflow-hidden">
        <div className="px-5 py-3 border-b border-white/8 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-slate-400" aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold text-slate-100">Version History</h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">({versions.length})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo || isBuilding}
              title="Undo to previous version"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
              Undo
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo || isBuilding}
              title="Redo next version"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
              Redo
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/6">
          {[...versions].reverse().map((ver) => {
            const actualIndex = versions.findIndex((v) => v.id === ver.id);
            const isActive = actualIndex === activeIndex;
            const sourceLabel =
              ver.telemetry.source === 'starter'
                ? 'Starter'
                : ver.telemetry.source === 'prebuilt'
                  ? 'Instant'
                  : 'Live';

            return (
              <button
                key={ver.id}
                type="button"
                onClick={() => onSelectVersion(actualIndex)}
                disabled={isBuilding}
                className={`w-full text-left px-5 py-3 transition-colors cursor-pointer disabled:opacity-60 ${
                  isActive ? 'bg-[#162032]' : 'hover:bg-white/[0.03]'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className={`text-xs font-semibold truncate ${isActive ? 'text-[#F97316]' : 'text-slate-200'}`}>
                    v{ver.index} · {ver.title}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                    {sourceLabel} · {formatTime(ver.createdAt)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400 line-clamp-2 leading-relaxed">{ver.summary}</p>
              </button>
            );
          })}
        </div>
      </section>
    </aside>
  );
}
