'use client';

import React, { useEffect, useState } from 'react';
import { Bug } from 'lucide-react';
import { BugReportForm } from '@/components/support/BugReportForm';
import { cn } from '@/lib/utils';

export function ReportBugButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Report a Bug"
        className={cn(
          'group inline-flex items-center gap-2 rounded-full border border-[var(--glass-stroke-accent)] bg-[var(--glass-surface-strong)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] shadow-[var(--glass-highlight),0_6px_18px_-8px_rgba(16,27,53,0.16)] backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] hover:shadow-[var(--glass-highlight),var(--glass-shadow-hover)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] motion-reduce:transition-none',
          className,
        )}
      >
        <Bug
          className="h-3.5 w-3.5 shrink-0 text-[var(--accent)] transition-transform duration-200 group-hover:scale-110"
          aria-hidden="true"
        />
        <span>Report a Bug</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Report a Bug"
          className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="liquid-panel-strong max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6 shadow-2xl sm:p-7">
            <BugReportForm mode="modal" onClose={() => setOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
