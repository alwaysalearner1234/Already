import { Download } from 'lucide-react';

interface TopBarProps {
  onFocusStudio: () => void;
  onOpenDiff: () => void;
  onOpenSandbox: () => void;
  onResetStarter: () => void;
  onExportHtml: () => void;
}

export function TopBar({
  onFocusStudio,
  onOpenDiff,
  onOpenSandbox,
  onResetStarter,
  onExportHtml,
}: TopBarProps) {
  return (
    <header className="h-14 shrink-0 border-b border-white/8 bg-[#090D16] px-6 flex items-center justify-between gap-8">
      {/* Zone 1: Single-line brand wordmark */}
      <a
        href="#studio"
        onClick={(e) => {
          e.preventDefault();
          onFocusStudio();
        }}
        className="font-display text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F97316] rounded"
      >
        Already
      </a>

      {/* Zone 2: Concise single-line navigation links */}
      <nav className="hidden sm:flex items-center gap-6 text-sm font-medium text-slate-400">
        <button
          type="button"
          onClick={onFocusStudio}
          className="hover:text-slate-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F97316] rounded"
        >
          Studio
        </button>
        <button
          type="button"
          onClick={onOpenDiff}
          className="hover:text-slate-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F97316] rounded"
        >
          Compare Diff
        </button>
        <button
          type="button"
          onClick={onOpenSandbox}
          className="hover:text-slate-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F97316] rounded"
        >
          Sandbox Policy
        </button>
        <button
          type="button"
          onClick={onResetStarter}
          className="hover:text-slate-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F97316] rounded"
        >
          Reset Starter
        </button>
      </nav>

      {/* Zone 3: Single primary action */}
      <div className="shrink-0">
        <button
          type="button"
          onClick={onExportHtml}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F97316]"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          Export HTML
        </button>
      </div>
    </header>
  );
}
