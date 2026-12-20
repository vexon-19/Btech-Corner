import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Briefcase } from 'lucide-react';
import { ContextualGuestAccess } from '@/components/auth/ContextualGuestAccess';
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
  if (sessionState.status === 'needs_onboarding') {
    redirect('/onboarding?next=%2Fopportunities');
  }

  const auth = sessionState.context;
  const data = await getApprovedOpportunities();

  return (
    <section className="relative min-h-[82vh] overflow-hidden border-b border-[var(--glass-stroke)] py-12 lg:py-16">
      <div className="mx-auto max-w-[1380px] space-y-8 px-5 sm:px-8 lg:px-12">
        <div className="border-b border-[var(--glass-stroke)] pb-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
            <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Career &amp; Growth</span>
          </span>
          <h1 className="mt-4 font-serif text-4xl font-medium tracking-tight text-[var(--text-primary)] sm:text-5xl">
            Internships, Fellowships &amp; Opportunities
          </h1>
          <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
            Verified opportunities curated for B.Tech, B.E., Diploma, and M.Tech students across
            India. Submissions are reviewed before publishing.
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
