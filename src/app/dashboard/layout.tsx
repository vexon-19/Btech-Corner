import React from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { ProfileUnavailableNotice } from '@/components/auth/ProfileUnavailableNotice';
import { getAuthSessionState } from '@/lib/supabase/session';
import { DashboardThemeSync } from '@/components/dashboard/DashboardThemeSync';
import { DashboardShell } from '@/components/dashboard/DashboardShell';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessionState = await getAuthSessionState();

  if (sessionState.status === 'unauthenticated') {
    redirect('/login?next=/dashboard');
  }

  if (sessionState.status === 'profile_unavailable') {
    return <ProfileUnavailableNotice retryHref="/dashboard" />;
  }

  if (sessionState.status === 'needs_onboarding') {
    redirect('/onboarding');
  }

  const context = sessionState.context;

  if (context.profile.isSuspended) {
    const expiryLabel = context.profile.suspendedUntil
      ? new Intl.DateTimeFormat('en-IN', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date(context.profile.suspendedUntil))
      : null;

    return (
      <section className="relative flex min-h-[70vh] items-center justify-center overflow-hidden border-b border-[var(--glass-stroke)] px-4 py-10 sm:px-5 sm:py-20">
        <div className="liquid-card max-w-md p-8 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-red-500" aria-hidden="true" />
          <h1 className="mt-4 font-serif text-2xl font-medium text-[var(--text-primary)]">
            Account Suspended
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Your BTech Corner account is currently suspended from dashboard and upload actions.
          </p>
          {context.profile.suspensionReason && (
            <p className="mt-3 rounded-xl border border-red-500/30 bg-red-500/8 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              <strong className="font-semibold">Reason:</strong> {context.profile.suspensionReason}
            </p>
          )}
          <p className="mt-2 font-mono text-[11px] text-[var(--text-muted)]">
            {expiryLabel ? `Scheduled review / expiry: ${expiryLabel}` : 'Duration: Indefinite (pending administrator review)'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/contact"
              className="inline-flex h-10 items-center rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-6 text-xs font-semibold tracking-wider uppercase text-[var(--accent-foreground)] shadow-[0_8px_20px_-6px_var(--accent-glow)]"
            >
              Contact Support
            </Link>
            <Link
              href="/report-bug"
              className="inline-flex h-10 items-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-5 text-xs font-semibold uppercase text-[var(--text-primary)]"
            >
              Submit Appeal / Issue
            </Link>
          </div>
        </div>
      </section>
    );
  }

  if (!context.profile.emailVerified) {
    redirect('/login');
  }

  return (
    <>
      <DashboardThemeSync preferences={context.preferences} />
      <DashboardShell context={context}>{children}</DashboardShell>
    </>
  );
}
