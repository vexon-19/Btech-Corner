'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { LiquidButton } from '@/components/ui/LiquidButton';

export default function AdminPanelError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[BTech Corner Admin Boundary]', error.digest || error.message);
  }, [error]);

  return (
    <div className="liquid-card p-8 text-center sm:p-10">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-red-500/35 bg-red-500/12 text-red-600 dark:text-red-400">
        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h2 className="mt-4 font-serif text-2xl font-medium text-[var(--text-primary)]">
        Unable to load this admin section
      </h2>
      <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
        A temporary database or network issue interrupted loading. Your data and permissions remain
        unchanged. Try again or return to the overview dashboard.
      </p>
      {error.digest && (
        <p className="mt-2 font-mono text-[10px] text-[var(--text-muted)]">
          Reference: {error.digest}
        </p>
      )}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <LiquidButton variant="primary" size="sm" onClick={reset} className="rounded-full">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Retry Section</span>
        </LiquidButton>
        <Link
          href="/admin"
          className="inline-flex h-9 items-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
        >
          Back to Overview
        </Link>
      </div>
    </div>
  );
}
