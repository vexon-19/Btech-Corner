import React from 'react';
import Link from 'next/link';
import { RefreshCw } from 'lucide-react';

interface ProfileUnavailableNoticeProps {
  retryHref: string;
}

/**
 * Rendered when a user holds a valid Supabase Auth session, but profile lookup
 * is temporarily unavailable (e.g., network timeout or transient DB outage).
 * Preserves the session and avoids redirecting signed-in users back to /login.
 */
export function ProfileUnavailableNotice({ retryHref }: ProfileUnavailableNoticeProps) {
  return (
    <section className="flex min-h-[60vh] items-center justify-center px-4 py-12 sm:px-6">
      <div className="liquid-card max-w-md space-y-4 p-7 text-center sm:p-8">
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-300">
          <RefreshCw className="h-5 w-5" aria-hidden="true" />
        </span>
        <h1 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
          Profile temporarily unavailable
        </h1>
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
          You are still signed in, but we could not load your academic profile right now. Please
          try again in a moment.
        </p>
        <div className="flex flex-wrap justify-center gap-2.5 pt-2">
          <Link
            href={retryHref}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-foreground)] transition-opacity hover:opacity-90"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry</span>
          </Link>
          <Link
            href="/"
            className="inline-flex h-10 items-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-5 text-xs font-semibold text-[var(--text-primary)]"
          >
            Go Home
          </Link>
        </div>
      </div>
    </section>
  );
}
