'use client';

import React, { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { notifyAuthSessionUpdated } from '@/lib/auth-events';
import { PopIn } from '@/components/ui/MotionPrimitives';
import { LiquidButton } from '@/components/ui/LiquidButton';

const ADMIN_REMEMBERED_USERNAME_KEY = 'btech-corner-admin-username';
const EMPTY_SUBSCRIBE = () => () => {};

function readSavedAdminUsername(): string {
  try {
    return localStorage.getItem(ADMIN_REMEMBERED_USERNAME_KEY) || '';
  } catch {
    return '';
  }
}

export function AdminLoginForm() {
  const router = useRouter();
  const savedUsername = useSyncExternalStore(
    EMPTY_SUBSCRIBE,
    readSavedAdminUsername,
    () => '',
  );

  const [usernameOverride, setUsernameOverride] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [rememberOverride, setRememberOverride] = useState<boolean | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const username = usernameOverride ?? savedUsername;
  const rememberUsername = rememberOverride ?? Boolean(savedUsername);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotUsername, setForgotUsername] = useState('');
  const [forgotSending, setForgotSending] = useState(false);
  const [forgotFeedback, setForgotFeedback] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username,
          password,
          rememberMe: true,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        redirectTo?: string;
        error?: string;
      };

      if (!res.ok || !json.success) {
        setErrorMsg(json.error || 'Invalid administrator credentials.');
        return;
      }

      try {
        // Remember username ONLY — never persist passwords or secrets in browser storage
        if (rememberUsername && username.trim()) {
          localStorage.setItem(ADMIN_REMEMBERED_USERNAME_KEY, username.trim().toUpperCase());
        } else {
          localStorage.removeItem(ADMIN_REMEMBERED_USERNAME_KEY);
        }
      } catch {
        // Ignore storage errors
      }

      notifyAuthSessionUpdated();
      router.push(json.redirectTo || '/admin');
      router.refresh();
    } catch {
      setErrorMsg('Unable to reach server authentication endpoint.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotSending(true);
    setForgotFeedback(null);
    try {
      const res = await fetch('/api/admin/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: forgotUsername || username }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      setForgotFeedback(
        json.message ||
          json.error ||
          'Check configured administrator recovery email or reset via server credentials.',
      );
    } finally {
      setForgotSending(false);
    }
  };

  return (
    <PopIn immediate scale={0.97} className="liquid-card w-full p-7 sm:p-10">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--glass-stroke)] pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.16em] uppercase text-[var(--accent)]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Super Admin Access</span>
          </span>
          <h1 className="mt-3 font-serif text-3xl font-medium text-[var(--text-primary)]">
            Control Center Sign-In
          </h1>
        </div>
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--glass-stroke-accent)] bg-[var(--accent-soft)] text-[var(--accent)]">
          <Lock className="h-5 w-5" aria-hidden="true" />
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="animate-error-shake mb-5 flex items-start gap-2.5 rounded-2xl border border-red-500/35 bg-red-500/10 p-4 text-xs leading-relaxed text-red-700 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="admin-username"
            className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]"
          >
            Administrator Username
          </label>
          <input
            id="admin-username"
            type="text"
            autoComplete="username"
            required
            value={username}
            onChange={(e) => setUsernameOverride(e.target.value)}
            placeholder="e.g. SHIVANSHU"
            className="liquid-input h-11 px-3.5 font-mono text-sm uppercase"
          />
        </div>

        <div>
          <label
            htmlFor="admin-password"
            className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="admin-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter administrator password"
              className="liquid-input h-11 pr-11 pl-3.5 text-sm"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={rememberUsername}
              onChange={(e) => setRememberOverride(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--accent)]"
            />
            <span>Remember username</span>
          </label>

          <button
            type="button"
            onClick={() => {
              setForgotOpen((prev) => !prev);
              setForgotUsername(username);
            }}
            className="text-xs font-medium text-[var(--accent)] hover:underline"
          >
            Forgot admin password?
          </button>
        </div>

        <LiquidButton
          type="submit"
          variant="primary"
          size="lg"
          loading={submitting}
          className="mt-2 w-full rounded-full"
        >
          <span>{submitting ? 'Verifying Role & Session...' : 'Enter Control Center'}</span>
          {!submitting && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
        </LiquidButton>
      </form>

      {forgotOpen && (
        <div className="mt-5 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
            <KeyRound className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            <span>Administrator Password Recovery</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
            Triggers a Supabase recovery email when a verified recovery email is linked to the
            administrator account (for initial local bootstrap accounts, update{' '}
            <code className="font-mono">ADMIN_BOOTSTRAP_EMAIL</code> or reset via Admin Settings
            once signed in).
          </p>

          <form onSubmit={handleForgotSubmit} className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={forgotUsername}
              onChange={(e) => setForgotUsername(e.target.value)}
              placeholder="Admin username"
              className="liquid-input h-9 flex-1 px-3 font-mono text-xs uppercase"
            />
            <LiquidButton
              type="submit"
              variant="secondary"
              size="sm"
              loading={forgotSending}
              className="rounded-full"
            >
              Send Recovery Link
            </LiquidButton>
          </form>

          {forgotFeedback && (
            <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-[var(--text-primary)]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
              <span>{forgotFeedback}</span>
            </p>
          )}
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--glass-stroke)] pt-5 text-xs text-[var(--text-secondary)]">
        <span>Verified strictly server-side via Supabase Auth.</span>
        <Link href="/login" className="font-semibold text-[var(--accent)] hover:underline">
          Student Sign-In →
        </Link>
      </div>
    </PopIn>
  );
}
