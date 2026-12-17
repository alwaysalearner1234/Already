import { ShieldCheck, X } from 'lucide-react';
import { useEffect } from 'react';
import { SANDBOX_CSP_POLICY } from '../lib/sandbox';

interface SandboxModalProps {
  open: boolean;
  onClose: () => void;
}

export function SandboxModal({ open, onClose }: SandboxModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sandbox-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-white/10 bg-[#111827] p-6 text-slate-200 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
            <h2 id="sandbox-modal-title" className="font-display text-lg font-semibold text-slate-100">
              Preview Sandbox Isolation
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sandbox policy dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          Every generated application runs inside an isolated iframe with an opaque origin and a locked-down Content
          Security Policy. It cannot access the studio page, cookies, local storage, or external networks.
        </p>

        <div className="mt-4 space-y-3 text-xs text-slate-300">
          <div className="rounded-lg border border-white/8 bg-[#090D16] p-3">
            <div className="font-medium text-slate-400 mb-1">Iframe Sandbox Attribute</div>
            <code className="font-mono text-emerald-300">sandbox=&quot;allow-scripts&quot;</code>
          </div>
          <div className="rounded-lg border border-white/8 bg-[#090D16] p-3">
            <div className="font-medium text-slate-400 mb-1">Injected Content Security Policy</div>
            <code className="font-mono text-slate-200 break-all leading-relaxed">{SANDBOX_CSP_POLICY}</code>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-100 bg-white/8 hover:bg-white/12 rounded-lg transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
