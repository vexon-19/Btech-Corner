import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Briefcase } from 'lucide-react';
import { ContextualGuestAccess } from '@/components/auth/ContextualGuestAccess';
import { ProfileUnavailableNotice } from '@/components/auth/ProfileUnavailableNotice';
import { getApprovedOpportunities } from '@/lib/events-opportunities';
import { getAuthSessionState } from '@/lib/supabase/session';
import { OpportunitiesClient } from '@/features/events/OpportunitiesClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Opportunities — Internships & Student Programmes',
  description:
    'Discover moderated engineering internships, fellowships, student programmes, and career opportunities across India.',
};

export default async function OpportunitiesPage() {
  const sessionState = await getAuthSessionState();
  if (sessionState.status === 'unauthenticated') {
    return <ContextualGuestAccess variant="opportunities" nextPath="/opportunities" />;
  }
  if (sessionState.status === 'profile_unavailable') {
    return <ProfileUnavailableNotice retryHref="/opportunities" />;
  }
  if (sessionState.status === 'needs_onboarding') {
    redirect('/onboarding?next=%2Fopportunities');
  }

  const auth = sessionState.context;
  const data = await getApprovedOpportunities();

  return (
    <section className="relative min-h-[82vh] overflow-hidden border-b border-[var(--glass-stroke)] py-6 sm:py-12 lg:py-16">
      <div className="mx-auto max-w-[1380px] space-y-5 px-4 sm:space-y-8 sm:px-8 lg:px-12">
        <div className="border-b border-[var(--glass-stroke)] pb-4 sm:pb-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-xs font-medium tracking-[0.1em] uppercase text-[var(--accent)] sm:px-3.5 sm:text-[11px] sm:tracking-[0.16em]">
            <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Career &amp; Growth</span>
          </span>
          <h1 className="mt-2.5 font-serif text-[26px] leading-tight font-medium tracking-tight text-[var(--text-primary)] sm:mt-4 sm:text-5xl">
            Internships &amp; Opportunities
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:mt-2.5">
            Verified internships, fellowships, and programmes for engineering students across India.
          </p>
        </div>

        <OpportunitiesClient
          initialItems={data.items}
          isAuthenticated={Boolean(auth)}
          schemaMissing={data.schemaMissing}
        />
      </div>
    </section>
  );
}
