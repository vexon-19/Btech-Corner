import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SITE_CONFIG } from '@/config/site';
import { sanitizeInternalRedirectPath } from '@/lib/safe-redirect';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { getEnabledOAuthProviders } from '@/lib/supabase/oauth';
import { ProfileUnavailableNotice } from '@/components/auth/ProfileUnavailableNotice';
import { getAuthSessionState } from '@/lib/supabase/session';
import { LoginForm } from '@/features/auth/LoginForm';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Login',
  description:
    'Sign in to your BTech Corner workspace with email or Google and GitHub.',
};

interface LoginPageProps {
  searchParams: Promise<{
    next?: string;
    reason?: string;
    oauth_error?: string;
    error_description?: string;
    error?: string;
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const [sessionState, params, enabledProviders] = await Promise.all([
    getAuthSessionState(),
    searchParams,
    getEnabledOAuthProviders(),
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

  const supabaseConfigured = isSupabaseConfigured();

  const oauthError =
    params.oauth_error || params.error_description || params.error || undefined;
  const authRequiredNotice = params.reason === 'auth_required' || Boolean(safeNext);

  return (
    <section className="relative min-h-[75vh] overflow-hidden border-b border-[var(--glass-stroke)] py-6 sm:py-16 lg:py-24">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 -left-16 h-96 w-96 rounded-full bg-[var(--ambient-sky)] blur-3xl opacity-80" />
        <div className="absolute bottom-0 right-0 h-80 w-80 rounded-full bg-[var(--ambient-violet)] blur-3xl opacity-75" />
      </div>

      <div className="relative mx-auto max-w-[1160px] px-4 sm:px-8">
        <div className="grid grid-cols-1 items-center gap-5 sm:gap-10 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-5">
            <span className="inline-flex items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-xs font-medium tracking-[0.1em] uppercase text-[var(--accent)] sm:px-3.5 sm:text-[11px] sm:tracking-[0.16em]">
              {SITE_CONFIG.brandName} · Sign In
            </span>
            <h1 className="mt-3 font-serif text-[26px] leading-[1.15] font-medium tracking-tight text-[var(--text-primary)] sm:mt-4 sm:text-5xl sm:leading-[1.1]">
              Welcome back.
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)] sm:mt-4 sm:text-base">
              Sign in with Google, GitHub, or your student email.
            </p>

            <div className="liquid-card mt-8 hidden p-5 lg:block">
              <p className="font-mono text-[11px] tracking-[0.16em] uppercase text-[var(--accent)]">
                Role-Based Routing
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                Student, moderator, and administrator privileges are verified strictly on the
                server and cannot be altered from client settings.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7">
            <LoginForm
              supabaseConfigured={supabaseConfigured}
              enabledProviders={enabledProviders}
              nextPath={params.next}
              oauthError={oauthError}
              authRequiredNotice={authRequiredNotice}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
