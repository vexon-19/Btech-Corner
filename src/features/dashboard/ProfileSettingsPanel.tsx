'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Loader2,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Save,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
} from 'lucide-react';
import { z } from 'zod';
import type { AuthenticatedContext } from '@/types/auth';
import { ACCENT_OPTIONS, THEME_MODES } from '@/config/theme';
import { notifyAuthSessionUpdated } from '@/lib/auth-events';
import { privacySettingsSchema } from '@/lib/validations/auth';
import { useThemePreferences } from '@/hooks/useThemePreferences';
import { AvatarManagerControl } from '@/components/profile/AvatarManagerControl';
import { cn } from '@/lib/utils';

type SettingsFormValues = z.infer<typeof privacySettingsSchema>;

function formatDateUtc(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Active Account';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function ProfileSettingsPanel({ context }: { context: AuthenticatedContext }) {
  const prefersReduced = useReducedMotion();
  const router = useRouter();
  const { mode, accent, resolvedTheme, animatedDarkBg, setMode, setAccent, setAnimatedDarkBg } =
    useThemePreferences();
  const [avatarUrl, setAvatarUrl] = useState<string | null>(context.profile.avatarUrl);
  const [themeFeedback, setThemeFeedback] = useState<string | null>(null);
  const [privacyFeedback, setPrivacyFeedback] = useState<string | null>(null);
  const [privacyError, setPrivacyError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<SettingsFormValues>({
    resolver: zodResolver(privacySettingsSchema),
    defaultValues: {
      fullName: context.profile.fullName,
      bio: context.profile.bio,
      showCollegePublicly: context.profile.showCollegePublicly,
      showBranchPublicly: context.profile.showBranchPublicly,
      showSemesterPublicly: context.profile.showSemesterPublicly,
    },
  });

  const watchedFullName = useWatch({ control, name: 'fullName' }) ?? context.profile.fullName;
  const bioValue = useWatch({ control, name: 'bio' }) ?? '';

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3800);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const handleModeSelect = (nextMode: (typeof THEME_MODES)[number]['id']) => {
    setMode(nextMode);
    setThemeFeedback('Appearance mode saved and synced across sessions.');
    setToastMessage(`Switched theme to ${nextMode}.`);
  };

  const handleAccentSelect = (nextAccent: (typeof ACCENT_OPTIONS)[number]['id']) => {
    setAccent(nextAccent);
    setThemeFeedback('Accent color saved and synced to your account.');
    setToastMessage(`Updated accent color to ${nextAccent}.`);
  };

  const onSaveProfile = async (values: SettingsFormValues) => {
    setPrivacyFeedback(null);
    setPrivacyError(null);
    const cleanedName = values.fullName?.trim() || context.profile.fullName;
    try {
      const res = await fetch('/api/profile/privacy', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: cleanedName,
          bio: values.bio,
          showCollegePublicly: values.showCollegePublicly,
          showBranchPublicly: values.showBranchPublicly,
          showSemesterPublicly: values.showSemesterPublicly,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setPrivacyError(json.error || 'Could not update personal details and privacy settings.');
        return;
      }

      notifyAuthSessionUpdated();
      setPrivacyFeedback('Personal details and public visibility settings saved.');
      setToastMessage('Account settings updated.');
      router.refresh();
    } catch {
      setPrivacyError('Network error while saving settings.');
    }
  };

  const handleLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      notifyAuthSessionUpdated();
      router.push('/login');
      router.refresh();
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Strip */}
      <div className="liquid-panel-strong flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center sm:p-8">
        <div>
          <p className="font-mono text-[11px] tracking-[0.18em] uppercase text-[var(--accent)]">
            Account Settings
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-medium text-[var(--text-primary)]">
            Profile, Privacy & Preferences
          </h1>
          <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
            Update your identity details, manage profile visibility, and customize appearance
            preferences saved to your account.
          </p>
        </div>

        <Link
          href="/profile"
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-4 text-xs font-semibold text-[var(--text-primary)] transition-all hover:border-[var(--accent)] hover:text-[var(--accent)]"
        >
          <User className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
          <span>View My Profile</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {/* Section 1 & 2: Personal Information, Avatar & Profile Visibility */}
      <section className="liquid-panel-strong p-6 sm:p-8">
        <div className="flex items-center gap-2.5 border-b border-[var(--glass-stroke)] pb-4">
          <ShieldCheck className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
            Personal Information & Profile Visibility
          </h2>
        </div>

        <div className="mt-5">
          <AvatarManagerControl
            fullName={watchedFullName}
            currentAvatarUrl={avatarUrl}
            onAvatarUpdated={(nextUrl) => setAvatarUrl(nextUrl)}
            onToast={(msg) => setToastMessage(msg)}
          />
        </div>

        {privacyError && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300"
          >
            {privacyError}
          </p>
        )}
        {privacyFeedback && (
          <p
            role="status"
            className="mt-4 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-2.5 text-xs text-[var(--text-primary)]"
          >
            {privacyFeedback}
          </p>
        )}

        <form onSubmit={handleSubmit(onSaveProfile)} className="mt-6 space-y-5">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-fullname"
                className="block text-xs font-semibold text-[var(--text-primary)]"
              >
                Full Name
              </label>
              <input
                id="settings-fullname"
                type="text"
                {...register('fullName')}
                className="liquid-input mt-1.5 h-11 w-full px-3.5 text-sm"
              />
              {errors.fullName && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.fullName.message}
                </p>
              )}
            </div>

            <div>
              <span className="block text-xs font-semibold text-[var(--text-primary)]">
                Verified Institution & Branch (Locked)
              </span>
              <div className="mt-1.5 flex h-11 items-center gap-2 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3.5 text-xs text-[var(--text-secondary)]">
                <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                <span className="truncate">
                  {context.college.shortName} · {context.branch.name} · {context.semester.label}
                </span>
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="profile-bio"
                className="block text-xs font-semibold text-[var(--text-primary)]"
              >
                Academic Bio (Optional, visible to verified peers)
              </label>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                {bioValue.length}/240
              </span>
            </div>
            <textarea
              id="profile-bio"
              rows={3}
              placeholder="Share your engineering interests or study focus..."
              {...register('bio')}
              className="liquid-input mt-1.5 w-full p-3.5 text-sm"
            />
            {errors.bio && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.bio.message}</p>
            )}
          </div>

          <div className="space-y-2.5 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              Public Profile Visibility Controls
            </p>
            <label className="flex items-center gap-2.5 text-xs text-[var(--text-primary)]">
              <input
                type="checkbox"
                {...register('showCollegePublicly')}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              <span>Permit displaying my college name publicly</span>
            </label>
            <label className="flex items-center gap-2.5 text-xs text-[var(--text-primary)]">
              <input
                type="checkbox"
                {...register('showBranchPublicly')}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              <span>Permit displaying my branch publicly</span>
            </label>
            <label className="flex items-center gap-2.5 text-xs text-[var(--text-primary)]">
              <input
                type="checkbox"
                {...register('showSemesterPublicly')}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              <span>Permit displaying my current semester publicly</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-5 text-xs font-semibold tracking-wider uppercase text-[var(--accent-foreground)] shadow-[0_8px_20px_-6px_var(--accent-glow)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-8px_var(--accent-glow)] active:scale-[0.965] disabled:opacity-60"
          >
            {isSubmitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isSubmitting ? 'Saving...' : 'Save Personal & Privacy Settings'}</span>
          </button>
        </form>
      </section>

      {/* Section 3: Theme & Accent Color Selector */}
      <section className="liquid-panel-strong p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--glass-stroke)] pb-4">
          <div className="flex items-center gap-2.5">
            <Palette className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
              Theme & Accent Preferences
            </h2>
          </div>
          <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-0.5 font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--accent)]">
            Account Synced
          </span>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
          Customize your workspace surface mode and accent signature. Changes apply across the
          entire platform and persist across page reloads and subsequent logins.
        </p>

        {themeFeedback && (
          <p className="mt-4 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-2.5 text-xs text-[var(--text-primary)]">
            {themeFeedback}
          </p>
        )}

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div>
            <p className="mb-3 font-mono text-[11px] font-semibold tracking-[0.16em] uppercase text-[var(--text-secondary)]">
              Theme Mode
            </p>
            <div className="space-y-2">
              {THEME_MODES.map((item) => {
                const Icon = item.id === 'light' ? Sun : item.id === 'dark' ? Moon : Monitor;
                const active = mode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleModeSelect(item.id)}
                    className={cn(
                      'flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors',
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--glass-surface-strong)]',
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <Icon
                        className={cn(
                          'h-4 w-4',
                          active ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]',
                        )}
                        aria-hidden="true"
                      />
                      <span>
                        <span className="block text-xs font-semibold text-[var(--text-primary)]">
                          {item.label}
                        </span>
                        <span className="block text-[11px] text-[var(--text-secondary)]">
                          {item.description}
                        </span>
                      </span>
                    </span>
                    {active && <Check className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-3 font-mono text-[11px] font-semibold tracking-[0.16em] uppercase text-[var(--text-secondary)]">
              Accent Signature
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ACCENT_OPTIONS.map((item) => {
                const active = accent === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleAccentSelect(item.id)}
                    className={cn(
                      'flex items-center justify-between rounded-xl border px-4 py-3.5 text-left transition-colors',
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--glass-surface-strong)]',
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        className="h-3.5 w-3.5 rounded-full"
                        style={{ backgroundColor: item.swatchHex }}
                        aria-hidden="true"
                      />
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {item.label}
                      </span>
                    </span>
                    {active && <Check className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Appearance Animated Wave Backdrop Setting */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Animated Liquid Wave Backdrop
              </p>
              <p className="mt-1 max-w-xl text-xs leading-relaxed text-[var(--text-secondary)]">
                Light Mode renders flowing pastel sky-blue, azure, and periwinkle waves behind
                frosted glass surfaces. Dark Mode displays flowing royal-blue and indigo waves over
                pitch-black OLED surfaces (toggleable here), and automatically pauses when tabs
                are hidden or reduced motion is enabled. Currently:{' '}
                <strong className="text-[var(--text-primary)]">
                  {resolvedTheme === 'dark'
                    ? animatedDarkBg
                      ? 'Dark OLED Waves Active'
                      : 'Paused (Solid Dark)'
                    : animatedDarkBg
                      ? 'Light Pastel Waves Active (Dark Waves Ready)'
                      : 'Light Pastel Waves Active (Dark Solid)'}
                </strong>
                .
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={animatedDarkBg}
            aria-label="Toggle animated liquid wave background for dark theme"
            onClick={() => {
              const next = !animatedDarkBg;
              setAnimatedDarkBg(next);
              setThemeFeedback(
                next
                  ? 'Animated liquid wave backdrop enabled for Dark Theme.'
                  : 'Dark Theme set to solid surface mode.',
              );
              setToastMessage(
                next ? 'Dark wave backdrop enabled.' : 'Dark wave backdrop turned off.',
              );
            }}
            className={cn(
              'relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border p-0.5 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]',
              animatedDarkBg
                ? 'border-[var(--accent)] bg-[var(--accent)]'
                : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)]',
            )}
          >
            <span
              className={cn(
                'pointer-events-none inline-block h-5.5 w-5.5 rounded-full bg-white shadow-sm transition-transform duration-200',
                animatedDarkBg ? 'translate-x-5' : 'translate-x-0',
              )}
            />
          </button>
        </div>
      </section>

      {/* Section 4: Account Information, Private Identity & Session Logout */}
      <section className="liquid-panel-strong p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--glass-stroke)] pb-4">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="font-serif text-xl font-medium text-[var(--text-primary)]">
              Account Information & Session
            </h2>
          </div>
          <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-emerald-700 dark:text-emerald-300">
            Joined {formatDateUtc(context.profile.createdAt)}
          </span>
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
            <dt className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Email</dt>
            <dd className="mt-1 truncate font-medium text-[var(--text-primary)]">{context.email}</dd>
          </div>
          <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
            <dt className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
              Account Role
            </dt>
            <dd className="mt-1 font-medium capitalize text-[var(--text-primary)]">
              {context.profile.role.replace('_', ' ')}
            </dd>
          </div>
          <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
            <dt className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
              Enrollment Number (Private)
            </dt>
            <dd className="mt-1 font-mono font-medium text-[var(--text-primary)]">
              {context.privateDetails?.enrollmentNumber ?? 'Protected'}
            </dd>
          </div>
          <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
            <dt className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
              Contact Number (Private)
            </dt>
            <dd className="mt-1 font-mono font-medium text-[var(--text-primary)]">
              {context.privateDetails?.contactNumber ?? 'Protected'}
            </dd>
          </div>
        </dl>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--glass-stroke)] pt-5">
          <p className="text-xs text-[var(--text-secondary)]">
            Signed in as <span className="font-semibold text-[var(--text-primary)]">{context.email}</span>
          </p>
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleLogout()}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-5 text-xs font-semibold text-red-600 transition-all duration-200 hover:-translate-y-0.5 hover:bg-red-500/15 active:scale-[0.965] disabled:opacity-60 dark:text-red-400"
          >
            {signingOut ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{signingOut ? 'Signing out...' : 'Logout from Account'}</span>
          </button>
        </div>
      </section>

      <AnimatePresence>
        {toastMessage && (
          <motion.div
            role="status"
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.95 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="liquid-glass-strong fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-medium text-[var(--text-primary)]"
          >
            <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
