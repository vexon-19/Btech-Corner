'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { z } from 'zod';
import { resetPasswordSchema } from '@/lib/validations/auth';
import { cn } from '@/lib/utils';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { PopIn } from '@/components/ui/MotionPrimitives';

type ResetValues = z.infer<typeof resetPasswordSchema>;

export function ResetPasswordForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const onSubmit = async (values: ResetValues) => {
    setServerError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setServerError(json.error || 'Could not update password.');
        return;
      }
      setSuccessMsg(json.message || 'Password updated. Redirecting to dashboard...');
      setTimeout(() => {
        router.push('/dashboard');
        router.refresh();
      }, 900);
    } catch {
      setServerError('Network error occurred. Please try again.');
    }
  };

  const inputClass = 'liquid-input mt-1.5 h-11 w-full px-3.5 text-sm';

  return (
    <PopIn immediate scale={0.96} className="liquid-panel-strong p-6 sm:p-9">
      {serverError && (
        <div
          role="alert"
          className="animate-error-shake mb-5 rounded-2xl border border-red-500/35 bg-red-500/10 p-3.5 text-xs text-red-700 backdrop-blur-md dark:text-red-300"
        >
          {serverError}
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="mb-5 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3.5 text-xs text-[var(--text-primary)]"
        >
          {successMsg}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        <div>
          <label htmlFor="new-password" className="block text-xs font-medium text-[var(--text-primary)]">
            New Password
          </label>
          <div className="relative">
            <input
              id="new-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Minimum 8 characters"
              {...register('password')}
              className={cn(inputClass, 'pr-10')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute top-1.5 right-0 flex h-11 w-10 items-center justify-center text-[var(--text-secondary)]"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && (
            <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.password.message}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="confirm-new-password"
            className="block text-xs font-medium text-[var(--text-primary)]"
          >
            Confirm New Password
          </label>
          <input
            id="confirm-new-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Re-enter password"
            {...register('confirmPassword')}
            className={inputClass}
          />
          {errors.confirmPassword && (
            <p className="mt-1 text-xs text-red-600 dark:text-red-400">
              {errors.confirmPassword.message}
            </p>
          )}
        </div>

        <LiquidButton
          type="submit"
          variant="primary"
          size="md"
          loading={isSubmitting}
          className="w-full rounded-2xl"
        >
          {!isSubmitting && <KeyRound className="h-4 w-4" aria-hidden="true" />}
          <span>{isSubmitting ? 'Updating...' : 'Update Password'}</span>
        </LiquidButton>
      </form>

      <div className="mt-6 border-t border-[var(--glass-stroke)] pt-5 text-xs text-[var(--text-secondary)]">
        <Link href="/login" className="font-medium text-[var(--accent)] hover:underline">
          Return to Login
        </Link>
      </div>
    </PopIn>
  );
}
