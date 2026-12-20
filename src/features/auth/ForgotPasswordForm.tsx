'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Mail } from 'lucide-react';
import { forgotPasswordSchema } from '@/lib/validations/auth';
import { z } from 'zod';
import { SetupStatusBanner } from '@/components/auth/SetupStatusBanner';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { PopIn } from '@/components/ui/MotionPrimitives';

type ForgotFormValues = z.infer<typeof forgotPasswordSchema>;

export function ForgotPasswordForm({ supabaseConfigured }: { supabaseConfigured: boolean }) {
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: ForgotFormValues) => {
    setStatusMessage(null);
    setErrorMessage(null);

    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setErrorMessage(json.error || 'Could not initiate password reset.');
        return;
      }
      setStatusMessage(
        json.message ||
          'If an account matches that email address, a password reset link has been sent.',
      );
    } catch {
      setErrorMessage('Network error while requesting password reset.');
    }
  };

  return (
    <PopIn immediate scale={0.96} className="liquid-panel-strong p-6 sm:p-9">
      <SetupStatusBanner supabaseConfigured={supabaseConfigured} />

      {errorMessage && (
        <div
          role="alert"
          className="animate-error-shake mb-5 rounded-2xl border border-red-500/35 bg-red-500/10 p-3.5 text-xs text-red-700 backdrop-blur-md dark:text-red-300"
        >
          {errorMessage}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="mb-5 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4 text-xs leading-relaxed text-[var(--text-primary)]"
        >
          {statusMessage}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        <div>
          <label
            htmlFor="forgot-email"
            className="block text-xs font-medium text-[var(--text-primary)]"
          >
            Registered Email Address
          </label>
          <input
            id="forgot-email"
            type="email"
            autoComplete="email"
            placeholder="student@example.com"
            {...register('email')}
            className="liquid-input mt-1.5 h-11 w-full px-3.5 text-sm"
          />
          {errors.email && (
            <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.email.message}</p>
          )}
        </div>

        <LiquidButton
          type="submit"
          variant="primary"
          size="md"
          loading={isSubmitting}
          className="w-full rounded-2xl"
        >
          {!isSubmitting && <Mail className="h-4 w-4" aria-hidden="true" />}
          <span>{isSubmitting ? 'Sending Link...' : 'Send Reset Link'}</span>
        </LiquidButton>
      </form>

      <div className="mt-6 border-t border-[var(--glass-stroke)] pt-5">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Login</span>
        </Link>
      </div>
    </PopIn>
  );
}
