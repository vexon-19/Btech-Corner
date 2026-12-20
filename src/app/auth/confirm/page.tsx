'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { LiquidLinkButton } from '@/components/ui/LiquidButton';

function AuthConfirmContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
  const [message, setMessage] = useState('Verifying your authentication link...');

  useEffect(() => {
    let active = true;

    const runVerification = async () => {
      const errorDesc = searchParams.get('error_description') || searchParams.get('error');
      if (errorDesc) {
        if (active) {
          setStatus('error');
          setMessage(errorDesc);
        }
        return;
      }

      const tokenHash = searchParams.get('token_hash');
      const type = searchParams.get('type');
      const next = searchParams.get('next') || undefined;

      if (tokenHash && type) {
        try {
          const res = await fetch('/api/auth/verify-token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tokenHash, type, next }),
          });
          const json = (await res.json()) as { redirectTo?: string; error?: string };
          if (!active) return;

          if (!res.ok) {
            setStatus('error');
            setMessage(json.error || 'Verification link has expired or is invalid.');
            return;
          }

          setStatus('success');
          setMessage('Email verified! Redirecting to your workspace...');
          setTimeout(() => {
            router.push(json.redirectTo || '/dashboard');
            router.refresh();
          }, 700);
        } catch {
          if (active) {
            setStatus('error');
            setMessage('Unable to verify link due to a network error.');
          }
        }
        return;
      }

      // Handle hash fragment redirect (#access_token=...&refresh_token=...)
      if (typeof window !== 'undefined' && window.location.hash) {
        const hashParams = new URLSearchParams(window.location.hash.slice(1));
        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token');
        const hashType = hashParams.get('type');

        if (accessToken && refreshToken) {
          try {
            const targetNext = hashType === 'recovery' ? '/reset-password' : next;
            const res = await fetch('/api/auth/session', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ accessToken, refreshToken, next: targetNext }),
            });
            const json = (await res.json()) as { redirectTo?: string; error?: string };
            if (!active) return;

            if (!res.ok) {
              setStatus('error');
              setMessage(json.error || 'Could not establish verified session.');
              return;
            }

            setStatus('success');
            setMessage('Verification confirmed! Redirecting...');
            setTimeout(() => {
              router.push(json.redirectTo || '/dashboard');
              router.refresh();
            }, 700);
          } catch {
            if (active) {
              setStatus('error');
              setMessage('Unable to establish session.');
            }
          }
          return;
        }
      }

      if (active) {
        setStatus('error');
        setMessage('No valid verification token was found in this link.');
      }
    };

    runVerification();
    return () => {
      active = false;
    };
  }, [router, searchParams]);

  return (
    <div className="liquid-card mx-auto max-w-lg p-8 text-center sm:p-10">
      <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
        {status === 'verifying' && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
        {status === 'success' && <CheckCircle2 className="h-5 w-5" aria-hidden="true" />}
        {status === 'error' && <AlertCircle className="h-5 w-5 text-red-500" aria-hidden="true" />}
      </div>

      <h1 className="font-serif text-3xl font-medium text-[var(--text-primary)]">
        {status === 'verifying'
          ? 'Confirming Account'
          : status === 'success'
            ? 'Verified'
            : 'Verification Failed'}
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">{message}</p>

      {status === 'error' && (
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <LiquidLinkButton href="/login" variant="pill" size="md">
            Go to Login
          </LiquidLinkButton>
          <LiquidLinkButton href="/register" variant="secondary" size="md" className="rounded-full">
            Register Again
          </LiquidLinkButton>
        </div>
      )}
    </div>
  );
}

export default function AuthConfirmPage() {
  return (
    <section className="relative flex min-h-[70vh] items-center justify-center overflow-hidden border-b border-[var(--glass-stroke)] px-5 py-20">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 left-1/3 h-80 w-80 rounded-full bg-[var(--ambient-sky)] blur-3xl opacity-80" />
      </div>
      <Suspense
        fallback={
          <div className="liquid-card p-10 text-sm text-[var(--text-secondary)]">
            Checking verification status...
          </div>
        }
      >
        <AuthConfirmContent />
      </Suspense>
    </section>
  );
}
