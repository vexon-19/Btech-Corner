import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAcademicCatalog } from '@/lib/academics';
import { sanitizeInternalRedirectPath } from '@/lib/safe-redirect';
import { getUniversitiesList } from '@/lib/universities';
import { ProfileUnavailableNotice } from '@/components/auth/ProfileUnavailableNotice';
import { getAuthSessionState } from '@/lib/supabase/session';
import { OnboardingForm } from '@/features/auth/OnboardingForm';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Complete Academic Profile',
  description:
    'Link your verified Google or GitHub account to your college, branch, and semester.',
};

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const [state, params] = await Promise.all([getAuthSessionState(), searchParams]);
  const safeNext = params.next
    ? sanitizeInternalRedirectPath(params.next, '')
    : '';

  if (state.status === 'unauthenticated') {
    redirect(safeNext ? `/login?next=${encodeURIComponent(safeNext)}` : '/login');
  }

  if (state.status === 'profile_unavailable') {
    return <ProfileUnavailableNotice retryHref={safeNext ? `/onboarding?next=${encodeURIComponent(safeNext)}` : '/onboarding'} />;
  }

  if (state.status === 'ready') {
    redirect(safeNext || '/');
  }

  const [catalog, universitiesData] = await Promise.all([
    getAcademicCatalog(),
    getUniversitiesList(),
  ]);

  return (
    <section className="relative min-h-[75vh] overflow-hidden border-b border-[var(--glass-stroke)] py-14 lg:py-20">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 left-1/4 h-80 w-80 rounded-full bg-[var(--ambient-sky)] blur-3xl opacity-80" />
        <div className="absolute -bottom-24 right-1/4 h-80 w-80 rounded-full bg-[var(--ambient-violet)] blur-3xl opacity-75" />
      </div>

      <div className="relative mx-auto max-w-[820px] px-5 sm:px-8">
        <span className="inline-flex items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
          One-Time Academic Setup
        </span>
        <h1 className="mt-4 font-serif text-4xl font-medium tracking-tight text-[var(--text-primary)] sm:text-5xl">
          Complete your student profile
        </h1>
        <p className="mt-3 mb-8 text-sm leading-relaxed text-[var(--text-secondary)]">
          Your email is verified. Select your college, branch, and semester below so BTech Corner
          can scope your dashboard, notes, and discussions automatically.
        </p>

        <OnboardingForm
          email={state.email}
          defaultFullName={state.fullName}
          provider={state.provider}
          catalog={catalog}
          universities={universitiesData.universities}
          nextPath={safeNext || undefined}
        />
      </div>
    </section>
  );
}
