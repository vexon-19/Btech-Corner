import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Lock, Shield, Sparkles } from 'lucide-react';
import { sanitizeInternalRedirectPath } from '@/lib/safe-redirect';
import { getAcademicCatalog } from '@/lib/academics';
import { getUniversitiesList } from '@/lib/universities';
import { isSupabaseAdminConfigured, isSupabaseConfigured } from '@/lib/supabase/config';
import { getEnabledOAuthProviders } from '@/lib/supabase/oauth';
import { ProfileUnavailableNotice } from '@/components/auth/ProfileUnavailableNotice';
import { getAuthSessionState } from '@/lib/supabase/session';
import { RegisterForm } from '@/features/auth/RegisterForm';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Get Started — Join India’s Engineering Student Community',
  description:
    'Register for BTech Corner across any engineering college in India to connect with peers, join teams, and unlock your Study Hub.',
};

interface RegisterPageProps {
  searchParams: Promise<{
    next?: string;
    oauth_error?: string;
    error_description?: string;
    error?: string;
  }>;
}

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const [sessionState, params] = await Promise.all([
    getAuthSessionState(),
    searchParams,
  ]);
  const safeNext = params.next
    ? sanitizeInternalRedirectPath(params.next, '')
    : '';
  if (sessionState.status === 'profile_unavailable') {
    return <ProfileUnavailableNotice retryHref={safeNext || '/'} />;
  }
  if (sessionState.status === 'needs_onboarding') {
    redirect(safeNext ? `/onboarding?next=${encodeURIComponent(safeNext)}` : '/onboarding');
  }
  if (sessionState.status === 'ready') {
    redirect(safeNext || '/');
  }

  const [catalog, universitiesData, enabledProviders] = await Promise.all([
    getAcademicCatalog(),
    getUniversitiesList(),
    getEnabledOAuthProviders(),
  ]);
  const supabaseConfigured = isSupabaseConfigured();
  const adminConfigured = isSupabaseAdminConfigured();

  const oauthError =
    params.oauth_error || params.error_description || params.error || undefined;

  return (
    <section className="relative overflow-x-clip border-b border-[var(--glass-stroke)] py-6 sm:py-14 lg:py-20">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 -left-16 h-96 w-96 rounded-full bg-[var(--ambient-sky)] blur-3xl opacity-80" />
        <div className="absolute top-1/2 right-0 h-80 w-80 rounded-full bg-[var(--ambient-violet)] blur-3xl opacity-75" />
      </div>

      <div className="relative mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 items-start gap-5 sm:gap-10 lg:grid-cols-12 lg:gap-14">
          {/* Left Editorial Onboarding Narrative */}
          <div className="lg:col-span-5 lg:sticky lg:top-28">
            <span className="inline-flex items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-xs font-medium tracking-[0.1em] uppercase text-[var(--accent)] sm:px-3.5 sm:text-[11px] sm:tracking-[0.16em]">
              All-India Engineering Network
            </span>
            <h1 className="mt-3 font-serif text-[26px] leading-[1.15] font-medium tracking-tight text-[var(--text-primary)] sm:mt-4 sm:text-5xl sm:leading-[1.1]">
              Join BTech Corner.
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)] sm:mt-4 sm:text-base">
              Register from any B.Tech, B.E., Diploma, or M.Tech college across India.
            </p>

            <div className="mt-8 hidden space-y-4 lg:block">
              <div className="liquid-card flex items-start gap-3.5 p-4">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Lock className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Strict Privacy Protection
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Enrollment numbers and mobile numbers are strictly private—used only to prevent
                    duplicate registrations within the same college.
                  </p>
                </div>
              </div>

              <div className="liquid-card flex items-start gap-3.5 p-4">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Shield className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Pan-India College &amp; Course Directory
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Supports B.Tech, B.E., Diploma, and M.Tech students across 28 States and 8 Union
                    Territories ({catalog.source === 'supabase' ? 'Live Database' : 'Configurable Seed'}).
                  </p>
                </div>
              </div>

              <div className="liquid-card flex items-start gap-3.5 p-4">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Instant OAuth Verification
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Sign up with Google or GitHub for verified identity, then link your
                    college, branch, and semester in one quick step.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Form */}
          <div className="lg:col-span-7">
            <RegisterForm
              catalog={catalog}
              universities={universitiesData.universities}
              supabaseConfigured={supabaseConfigured}
              adminConfigured={adminConfigured}
              enabledProviders={enabledProviders}
              oauthError={oauthError}
              nextPath={safeNext || undefined}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
