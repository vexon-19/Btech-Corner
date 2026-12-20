'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowUpRight, Eye, EyeOff, LogIn, MailWarning } from 'lucide-react';
import type { AccentColor, ThemeMode } from '@/types';
import { loginSchema, type LoginFormInput, type LoginFormValues } from '@/lib/validations/auth';
import { sanitizeInternalRedirectPath } from '@/lib/safe-redirect';
import { notifyAuthSessionUpdated } from '@/lib/auth-events';
import { useThemePreferences } from '@/hooks/useThemePreferences';
import { SetupStatusBanner } from '@/components/auth/SetupStatusBanner';
import { SocialAuthButtons } from '@/components/auth/SocialAuthButtons';
import type { EnabledOAuthProviders } from '@/lib/supabase/oauth';
import { cn } from '@/lib/utils';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { PopIn } from '@/components/ui/MotionPrimitives';

interface LoginFormProps {
  supabaseConfigured: boolean;
  enabledProviders: EnabledOAuthProviders;
  nextPath?: string;
  oauthError?: string;
  authRequiredNotice?: boolean;
}

export function LoginForm({
  supabaseConfigured,
  enabledProviders,
  nextPath,
  oauthError,
  authRequiredNotice = false,
}: LoginFormProps) {
  const router = useRouter();
  const { applyAccountPreferences } = useThemePreferences();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(oauthError ?? null);
  const [suspensionInfo, setSuspensionInfo] = useState<{
    reason: string | null;
    until: string | null;
  } | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormInput, unknown, LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
      rememberMe: true,
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    setSuspensionInfo(null);
    setUnverifiedEmail(null);
    setResendMessage(null);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });

      const payload = (await response.json()) as {
        success?: boolean;
        code?: string;
        error?: string;
        suspensionReason?: string | null;
        suspendedUntil?: string | null;
        redirectTo?: string;
        preferences?: { mode: ThemeMode; accent: AccentColor };
      };

      if (!response.ok) {
        if (payload.code === 'EMAIL_NOT_VERIFIED') {
          setUnverifiedEmail(values.email);
        }
        if (payload.code === 'SUSPENDED') {
          setSuspensionInfo({
            reason: payload.suspensionReason ?? null,
            until: payload.suspendedUntil ?? null,
          });
        }
        setServerError(payload.error || 'Unable to sign in. Please verify your credentials.');
        return;
      }

      if (payload.preferences) {
        applyAccountPreferences(payload.preferences);
      }

      const safeNext = sanitizeInternalRedirectPath(nextPath, '');
      const target = safeNext || payload.redirectTo || '/dashboard';

      notifyAuthSessionUpdated();
      router.push(target);
      router.refresh();
    } catch {
      setServerError('Network error while signing in. Please try again.');
    }
  };

  const handleResend = async () => {
    const emailToVerify = unverifiedEmail || getValues('email');
    if (!emailToVerify) return;
    setResending(true);
    setResendMessage(null);
    try {
      const res = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailToVerify }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      setResendMessage(res.ok ? json.message || 'Verification email sent.' : json.error || 'Failed to resend.');
    } catch {
      setResendMessage('Unable to resend verification email right now.');
    } finally {
      setResending(false);
    }
  };

  const inputClass = 'liquid-input mt-1.5 h-11 w-full px-3.5 text-sm';

  return (
    <PopIn immediate scale={0.96} className="liquid-panel-strong p-6 sm:p-9">
      <SetupStatusBanner supabaseConfigured={supabaseConfigured} />

      {authRequiredNotice && (
        <div
          role="status"
          className="mb-5 flex items-center gap-2.5 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3 text-xs font-medium text-[var(--accent)]"
        >
          <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Sign in to access this feature.</span>
        </div>
      )}

      {serverError && (
        <div
          role="alert"
          className="animate-error-shake mb-6 rounded-2xl border border-red-500/35 bg-red-500/10 p-4 text-xs leading-relaxed text-red-700 backdrop-blur-md dark:text-red-300"
        >
          <p className="font-medium">{serverError}</p>
          {suspensionInfo && (
            <div className="mt-2.5 space-y-1 border-t border-red-500/20 pt-2.5 text-[11px]">
              {suspensionInfo.reason && (
                <p>
                  <strong className="font-semibold">Recorded reason:</strong> {suspensionInfo.reason}
                </p>
              )}
              <p className="font-mono">
                {suspensionInfo.until
                  ? `Scheduled expiry: ${new Date(suspensionInfo.until).toLocaleString('en-IN')}`
                  : 'Duration: Indefinite (administrator review required)'}
              </p>
            </div>
          )}
          {unverifiedEmail && (
            <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-red-500/20 pt-3">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                <MailWarning className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Verification pending for {unverifiedEmail}</span>
              </span>
              <button
                type="button"
                disabled={resending}
                onClick={handleResend}
                className="rounded-full border border-current px-3 py-1 font-mono text-[10px] tracking-wider uppercase hover:opacity-80 disabled:opacity-50"
              >
                {resending ? 'Sending...' : 'Resend Verification'}
              </button>
            </div>
          )}
      {resendMessage && <p className="mt-2 font-mono text-[11px]">{resendMessage}</p>}
        </div>
      )}

      <div className="mb-6 space-y-4">
        <p className="font-mono text-[10px] font-semibold tracking-[0.18em] uppercase text-[var(--text-secondary)]">
          Quick Sign In With
        </p>
        <SocialAuthButtons
          mode="login"
          nextPath={nextPath}
          enabledProviders={enabledProviders}
          disabled={!supabaseConfigured}
        />

        <div className="relative flex items-center py-2">
          <div className="flex-grow border-t border-[var(--glass-stroke)]" />
          <span className="mx-3 shrink-0 font-mono text-[10px] tracking-[0.18em] uppercase text-[var(--text-muted)]">
            Or with email & password
          </span>
          <div className="flex-grow border-t border-[var(--glass-stroke)]" />
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        <div>
          <label htmlFor="login-email" className="block text-xs font-medium text-[var(--text-primary)]">
            Email Address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="student@example.com"
            {...register('email')}
            className={inputClass}
          />
          {errors.email && (
            <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.email.message}</p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="login-password"
              className="block text-xs font-medium text-[var(--text-primary)]"
            >
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              {...register('password')}
              className={cn(inputClass, 'pr-10')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute top-1.5 right-0 flex h-11 w-10 items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && (
            <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.password.message}</p>
          )}
        </div>

        <label className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)]">
          <input
            type="checkbox"
            {...register('rememberMe')}
            className="h-4 w-4 accent-[var(--accent)]"
          />
          <span>Keep me signed in securely on this device</span>
        </label>

        <LiquidButton
          type="submit"
          variant="primary"
          size="lg"
          loading={isSubmitting}
          className="w-full rounded-2xl"
        >
          {!isSubmitting && <LogIn className="h-4 w-4" aria-hidden="true" />}
          <span>{isSubmitting ? 'Signing In...' : 'Sign In to Workspace'}</span>
        </LiquidButton>
      </form>

      <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--glass-stroke)] pt-6 text-xs text-[var(--text-secondary)]">
        <span>New to BTech Corner?</span>
        <Link
          href={
            nextPath && sanitizeInternalRedirectPath(nextPath, '')
              ? `/register?next=${encodeURIComponent(sanitizeInternalRedirectPath(nextPath, ''))}`
              : '/register'
          }
          className="group inline-flex items-center gap-1.5 font-semibold text-[var(--accent)] hover:underline"
        >
          <span>Create Student Account</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </PopIn>
  );
}
