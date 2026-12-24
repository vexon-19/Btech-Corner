import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Lock, ShieldCheck } from 'lucide-react';
import { ProfileUnavailableNotice } from '@/components/auth/ProfileUnavailableNotice';
import { isAdminRole } from '@/lib/admin-auth';
import { getAuthSessionState } from '@/lib/supabase/session';
import { AdminAccessDeniedCard } from '@/features/admin/AdminAccessDeniedCard';
import { AdminLoginForm } from '@/features/admin/AdminLoginForm';
import { SITE_CONFIG } from '@/config/site';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin Sign-In',
  description: 'Restricted BTech Corner Super Admin and Administrator authentication portal.',
};

export default async function AdminLoginPage() {
  const sessionState = await getAuthSessionState();
  if (sessionState.status === 'profile_unavailable') {
    return <ProfileUnavailableNotice retryHref="/admin/login" />;
  }
  if (sessionState.status === 'ready' && isAdminRole(sessionState.context.profile.role)) {
    redirect('/admin');
  }

  const nonAdminGate =
    sessionState.status === 'ready'
      ? {
          userName: sessionState.context.profile.fullName,
          roleLabel:
            sessionState.context.profile.role === 'moderator' ? 'Moderator' : 'Student',
          dashboardHref:
            sessionState.context.profile.role === 'moderator' ? '/moderator' : '/dashboard',
        }
      : sessionState.status === 'needs_onboarding'
        ? {
            userName: sessionState.fullName || sessionState.email,
            roleLabel: 'Student (Onboarding Pending)',
            dashboardHref: '/onboarding',
          }
        : null;

  return (
    <section className="relative flex min-h-[82vh] items-center overflow-hidden border-b border-[var(--glass-stroke)] py-14 lg:py-20">
      <div className="mx-auto grid w-full max-w-[1200px] grid-cols-1 items-center gap-10 px-5 sm:px-8 lg:grid-cols-12 lg:px-12">
        <div className="space-y-5 lg:col-span-5">
          <span className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{SITE_CONFIG.brandName} · Restricted Portal</span>
          </span>

          <h2 className="font-serif text-4xl leading-tight font-medium tracking-tight text-[var(--text-primary)] sm:text-5xl">
            Platform Governance &amp; Security Control.
          </h2>

          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            Centralized oversight across student verifications, academic resource moderation,
            community safety, reports triage, announcements, and append-only administrative audit
            logs.
          </p>

          <div className="liquid-panel space-y-2.5 p-5 text-xs text-[var(--text-secondary)]">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[var(--accent)]">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Security Architecture</span>
            </div>
            <p>
              Credentials verify strictly through Supabase Auth password hashing. Student accounts
              cannot escalate privileges or bypass server-enforced Row Level Security.
            </p>
          </div>
        </div>

        <div className="lg:col-span-7">
          {nonAdminGate ? (
            <AdminAccessDeniedCard
              userName={nonAdminGate.userName}
              roleLabel={nonAdminGate.roleLabel}
              dashboardHref={nonAdminGate.dashboardHref}
            />
          ) : (
            <AdminLoginForm />
          )}
        </div>
      </div>
    </section>
  );
}
