import { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Eye,
  GitCompare,
  Monitor,
  RotateCw,
  Smartphone,
  Tablet,
} from 'lucide-react';
import { computeLineDiff } from '../lib/diff';
import { injectSandboxCsp } from '../lib/sandbox';
import type { AppVersion, ViewMode, ViewportSize } from '../lib/types';

interface StagePaneProps {
  activeVersion: AppVersion;
  previousVersion: AppVersion | null;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  viewport: ViewportSize;
  onViewportChange: (size: ViewportSize) => void;
  isBuilding: boolean;
}

function formatShortModel(model: string): string {
  const parts = model.split('/');
  return parts[parts.length - 1] || model;
}

function formatLatency(ms: number): string {
  if (ms === 0) return '0ms';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

export function StagePane({
  activeVersion,
  previousVersion,
  viewMode,
  onViewModeChange,
  viewport,
  onViewportChange,
  isBuilding,
}: StagePaneProps) {
  const [reloadTick, setReloadTick] = useState(0);
  const [copied, setCopied] = useState(false);
  const [diffLayout, setDiffLayout] = useState<'split' | 'unified'>('split');

  const sandboxedHtml = useMemo(() => injectSandboxCsp(activeVersion.html), [activeVersion.html]);

  const diffResult = useMemo(() => {
    if (!previousVersion) return null;
    return computeLineDiff(previousVersion.html, activeVersion.html);
  }, [previousVersion, activeVersion.html]);

  const codeLines = useMemo(() => activeVersion.html.replace(/\r\n/g, '\n').split('\n'), [activeVersion.html]);

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(activeVersion.html);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted frames
    }
  }

  const sourceLabel =
    activeVersion.telemetry.source === 'starter'
      ? 'Starter Template'
      : activeVersion.telemetry.source === 'prebuilt'
        ? 'Instant · Pre-built'
        : 'Live Build';

  const frameWidthClass =
    viewport === 'desktop'
      ? 'w-full'
      : viewport === 'tablet'
        ? 'w-full max-w-[768px]'
        : 'w-full max-w-[390px]';

  return (
    <main className="flex-1 min-w-0 flex flex-col bg-[#090D16] lg:h-full overflow-hidden">
      {/* Toolbar */}
      <div className="px-5 py-2.5 border-b border-white/8 bg-[#0D1422] flex flex-wrap items-center justify-between gap-3 shrink-0">
        {/* Segmented mode switcher */}
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#090D16] border border-white/8">
          <button
            type="button"
            onClick={() => onViewModeChange('preview')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'preview' ? 'bg-[#1E293B] text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            Preview
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('code')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'code' ? 'bg-[#1E293B] text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
            Code
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('diff')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'diff' ? 'bg-[#1E293B] text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5" aria-hidden="true" />
            Diff
          </button>
        </div>

        {/* Context controls for active view */}
        <div className="flex items-center gap-2">
          {viewMode === 'preview' && (
            <>
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#090D16] border border-white/8">
                <button
                  type="button"
                  onClick={() => onViewportChange('desktop')}
                  title="Desktop viewport"
                  aria-label="Desktop viewport"
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    viewport === 'desktop' ? 'bg-[#1E293B] text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onViewportChange('tablet')}
                  title="Tablet viewport (768px)"
                  aria-label="Tablet viewport"
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    viewport === 'tablet' ? 'bg-[#1E293B] text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Tablet className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onViewportChange('mobile')}
                  title="Mobile viewport (390px)"
                  aria-label="Mobile viewport"
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    viewport === 'mobile' ? 'bg-[#1E293B] text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setReloadTick((t) => t + 1)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                Reload
              </button>
            </>
          )}

          {viewMode === 'code' && (
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/5 hover:bg-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copy HTML
                </>
              )}
            </button>
          )}

          {viewMode === 'diff' && diffResult && (
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono tabular-nums text-slate-400">
                <span className="text-emerald-400">+{diffResult.addedCount}</span>{' '}
                <span className="text-red-400">-{diffResult.removedCount}</span>
              </span>
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#090D16] border border-white/8">
                <button
                  type="button"
                  onClick={() => setDiffLayout('split')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    diffLayout === 'split' ? 'bg-[#1E293B] text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Side-by-Side
                </button>
                <button
                  type="button"
                  onClick={() => setDiffLayout('unified')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    diffLayout === 'unified' ? 'bg-[#1E293B] text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Unified
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Real Model Timing & Token Telemetry Bar (unboxed inline metadata) */}
      <div className="px-5 py-2 border-b border-white/8 bg-[#0A0F1A] flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono tabular-nums text-slate-400 shrink-0">
        <span className="text-slate-200 font-medium">v{activeVersion.index}</span>
        <span aria-hidden="true">·</span>
        <span
          className={
            activeVersion.telemetry.source === 'prebuilt'
              ? 'text-emerald-400'
              : activeVersion.telemetry.source === 'live'
                ? 'text-amber-300'
                : 'text-slate-400'
          }
        >
          {sourceLabel}
        </span>
        <span aria-hidden="true">·</span>
        <span title={activeVersion.telemetry.model}>
          Model: {formatShortModel(activeVersion.telemetry.model)}
        </span>
        {activeVersion.telemetry.source !== 'starter' && (
          <>
            <span aria-hidden="true">·</span>
            <span>
              {activeVersion.telemetry.source === 'prebuilt'
                ? `Apply: 0ms (built in ${formatLatency(activeVersion.telemetry.latencyMs)})`
                : `Latency: ${formatLatency(activeVersion.telemetry.latencyMs)}`}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Tokens: {activeVersion.telemetry.totalTokens.toLocaleString()} (
              {activeVersion.telemetry.promptTokens.toLocaleString()} in /{' '}
              {activeVersion.telemetry.completionTokens.toLocaleString()} out)
            </span>
          </>
        )}
      </div>

      {/* Stage Viewport */}
      <div className="flex-1 min-h-[420px] relative overflow-hidden">
        {viewMode === 'preview' && (
          <div className="w-full h-full p-4 md:p-6 flex justify-center items-stretch overflow-auto bg-[#070A12]">
            <div className={`${frameWidthClass} h-full min-h-[460px] transition-[max-width] duration-200 flex flex-col`}>
              <iframe
                key={`${activeVersion.id}-${reloadTick}`}
                title={`Preview of ${activeVersion.title}`}
                sandbox="allow-scripts"
                srcDoc={sandboxedHtml}
                className="w-full flex-1 bg-white rounded-lg border border-white/10"
              />
            </div>

            {isBuilding && (
              <div className="absolute top-4 right-6 rounded-lg border border-white/12 bg-[#111827]/95 px-3.5 py-2 text-xs text-slate-200 shadow-lg flex items-center gap-2">
                <RotateCw className="w-3.5 h-3.5 animate-spin text-[#F97316]" aria-hidden="true" />
                Building updated app with Nexus Auto...
              </div>
            )}
          </div>
        )}

        {viewMode === 'code' && (
          <div className="w-full h-full overflow-auto bg-[#090D16] p-4">
            <table className="w-full border-collapse font-mono text-xs leading-5">
              <tbody>
                {codeLines.map((line, i) => (
                  <tr key={i} className="hover:bg-white/[0.03]">
                    <td className="w-12 select-none pr-4 text-right text-slate-600 align-top tabular-nums">
                      {i + 1}
                    </td>
                    <td className="text-slate-200 whitespace-pre-wrap break-all">{line || ' '}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {viewMode === 'diff' && (
          <div className="w-full h-full overflow-auto bg-[#090D16]">
            {!previousVersion || !diffResult ? (
              <div className="h-full flex flex-col items-center justify-center p-8 text-center">
                <GitCompare className="w-8 h-8 text-slate-600 mb-3" aria-hidden="true" />
                <h3 className="font-display text-base font-semibold text-slate-200">
                  No earlier version to compare yet
                </h3>
                <p className="mt-1.5 max-w-md text-sm text-slate-400">
                  Apply a custom change or click a pre-built suggestion on the left to inspect the exact line-by-line
                  HTML diff against v1.
                </p>
                <button
                  type="button"
                  onClick={() => onViewModeChange('preview')}
                  className="mt-4 px-4 py-2 text-xs font-semibold text-slate-200 bg-white/8 hover:bg-white/12 rounded-lg transition-colors cursor-pointer"
                >
                  Back to Preview
                </button>
              </div>
            ) : diffLayout === 'split' ? (
              <div className="min-w-[780px] font-mono text-xs leading-5">
                <div className="grid grid-cols-2 border-b border-white/8 bg-[#0D1422] text-slate-400 sticky top-0 z-10">
                  <div className="px-4 py-2 border-r border-white/8">
                    v{previousVersion.index} · {previousVersion.title}
                  </div>
                  <div className="px-4 py-2">
                    v{activeVersion.index} · {activeVersion.title}
                  </div>
                </div>
                {diffResult.rows.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-2 border-b border-white/[0.03]">
                    <div
                      className={`flex border-r border-white/8 px-2 py-0.5 ${
                        row.left.type === 'removed'
                          ? 'bg-red-950/35 text-red-200'
                          : row.left.type === 'empty'
                            ? 'bg-white/[0.015]'
                            : 'text-slate-300'
                      }`}
                    >
                      <span className="w-10 shrink-0 select-none pr-3 text-right text-slate-600 tabular-nums">
                        {row.left.lineNum ?? ''}
                      </span>
                      <span className="whitespace-pre-wrap break-all">{row.left.text || ' '}</span>
                    </div>
                    <div
                      className={`flex px-2 py-0.5 ${
                        row.right.type === 'added'
                          ? 'bg-emerald-950/35 text-emerald-200'
                          : row.right.type === 'empty'
                            ? 'bg-white/[0.015]'
                            : 'text-slate-300'
                      }`}
                    >
                      <span className="w-10 shrink-0 select-none pr-3 text-right text-slate-600 tabular-nums">
                        {row.right.lineNum ?? ''}
                      </span>
                      <span className="whitespace-pre-wrap break-all">{row.right.text || ' '}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="font-mono text-xs leading-5">
                {diffResult.lines.map((line, idx) => (
                  <div
                    key={idx}
                    className={`flex px-3 py-0.5 border-b border-white/[0.03] ${
                      line.type === 'added'
                        ? 'bg-emerald-950/35 text-emerald-200'
                        : line.type === 'removed'
                          ? 'bg-red-950/35 text-red-200'
                          : 'text-slate-300'
                    }`}
                  >
                    <span className="w-10 shrink-0 select-none pr-2 text-right text-slate-600 tabular-nums">
                      {line.oldLineNum ?? ''}
                    </span>
                    <span className="w-10 shrink-0 select-none pr-3 text-right text-slate-600 tabular-nums">
                      {line.newLineNum ?? ''}
                    </span>
                    <span className="w-4 shrink-0 select-none font-bold">
                      {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}
                    </span>
                    <span className="whitespace-pre-wrap break-all">{line.text || ' '}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
