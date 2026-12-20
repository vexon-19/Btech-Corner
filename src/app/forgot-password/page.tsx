import type { Metadata } from 'next';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { ForgotPasswordForm } from '@/features/auth/ForgotPasswordForm';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Forgot Password',
  description: 'Request a password recovery link for your BTech Corner account.',
};

export default function ForgotPasswordPage() {
  return (
    <section className="relative min-h-[70vh] overflow-hidden border-b border-[var(--glass-stroke)] py-16 lg:py-24">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 left-1/4 h-80 w-80 rounded-full bg-[var(--ambient-sky)] blur-3xl opacity-80" />
      </div>

      <div className="relative mx-auto max-w-[540px] px-5 sm:px-8">
        <span className="inline-flex items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
          Account Recovery
        </span>
        <h1 className="mt-4 font-serif text-4xl font-medium tracking-tight text-[var(--text-primary)]">
          Reset your password
        </h1>
        <p className="mt-3 mb-8 text-sm leading-relaxed text-[var(--text-secondary)]">
          Enter your registered email address and we will send a secure verification link to set a
          new password.
        </p>

        <ForgotPasswordForm supabaseConfigured={isSupabaseConfigured()} />
      </div>
    </section>
  );
}
