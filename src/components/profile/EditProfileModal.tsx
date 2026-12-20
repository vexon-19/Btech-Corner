'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Loader2, Lock, Save, X } from 'lucide-react';
import { z } from 'zod';
import { notifyAuthSessionUpdated } from '@/lib/auth-events';
import { privacySettingsSchema } from '@/lib/validations/auth';
import { AvatarManagerControl } from '@/components/profile/AvatarManagerControl';
import { TagChipInput } from '@/features/auth/StudentIdentityFields';

type ProfileEditFormValues = z.infer<typeof privacySettingsSchema>;

interface EditProfileModalProps {
  open: boolean;
  onClose: () => void;
  initialFullName: string;
  initialUsername?: string | null;
  initialAvatarUrl: string | null;
  initialBio: string;
  initialSkills?: string[];
  initialInterests?: string[];
  initialVisibility: {
    showCollegePublicly: boolean;
    showBranchPublicly: boolean;
    showSemesterPublicly: boolean;
  };
  academicSummary: {
    collegeName: string;
    branchName: string;
    semesterLabel: string;
    academicYear: number;
  };
  onProfileSaved: (next: {
    fullName: string;
    username?: string | null;
    avatarUrl: string | null;
    bio: string;
    skills?: string[];
    interests?: string[];
    showCollegePublicly: boolean;
    showBranchPublicly: boolean;
    showSemesterPublicly: boolean;
  }) => void;
  onToast: (message: string) => void;
}

export function EditProfileModal(props: EditProfileModalProps) {
  return (
    <AnimatePresence>
      {props.open && <EditProfileModalBody key="open" {...props} />}
    </AnimatePresence>
  );
}

function EditProfileModalBody({
  onClose,
  initialFullName,
  initialUsername,
  initialAvatarUrl,
  initialBio,
  initialSkills = [],
  initialInterests = [],
  initialVisibility,
  academicSummary,
  onProfileSaved,
  onToast,
}: EditProfileModalProps) {
  const router = useRouter();
  const prefersReduced = useReducedMotion();
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [skills, setSkills] = useState<string[]>(initialSkills);
  const [interests, setInterests] = useState<string[]>(initialInterests);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ProfileEditFormValues>({
    resolver: zodResolver(privacySettingsSchema),
    defaultValues: {
      fullName: initialFullName,
      username: initialUsername ?? '',
      bio: initialBio,
      showCollegePublicly: initialVisibility.showCollegePublicly,
      showBranchPublicly: initialVisibility.showBranchPublicly,
      showSemesterPublicly: initialVisibility.showSemesterPublicly,
    },
  });

  const bioValue = useWatch({ control, name: 'bio' }) ?? '';
  const watchedFullName = useWatch({ control, name: 'fullName' }) ?? initialFullName;

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const onSubmit = async (values: ProfileEditFormValues) => {
    setServerError(null);
    const cleanedName = values.fullName?.trim() || initialFullName;
    try {
      const res = await fetch('/api/profile/privacy', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: cleanedName,
          username: values.username?.trim() || undefined,
          bio: values.bio,
          skills,
          interests,
          showCollegePublicly: values.showCollegePublicly,
          showBranchPublicly: values.showBranchPublicly,
          showSemesterPublicly: values.showSemesterPublicly,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        settings?: { username?: string | null };
      };
      if (!res.ok) {
        setServerError(json.error || 'Could not update profile.');
        return;
      }

      onProfileSaved({
        fullName: cleanedName,
        username: json.settings?.username ?? values.username?.trim() ?? initialUsername ?? null,
        avatarUrl,
        bio: values.bio,
        skills,
        interests,
        showCollegePublicly: values.showCollegePublicly,
        showBranchPublicly: values.showBranchPublicly,
        showSemesterPublicly: values.showSemesterPublicly,
      });
      notifyAuthSessionUpdated();
      onToast('Profile details updated.');
      router.refresh();
      onClose();
    } catch {
      setServerError('Network error while saving profile changes.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-profile-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
    >
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#101B35]/55 backdrop-blur-sm"
          />

          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="liquid-panel-strong relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border-[var(--glass-stroke-accent)] shadow-[var(--glass-highlight),var(--glass-shadow-hover)]"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-6 py-4 backdrop-blur-[var(--glass-blur-nav)]">
              <div>
                <p className="font-mono text-[10px] tracking-[0.18em] uppercase text-[var(--accent)]">
                  Student Identity
                </p>
                <h2
                  id="edit-profile-modal-title"
                  className="font-serif text-xl font-medium text-[var(--text-primary)]"
                >
                  Edit Profile & Visibility
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close edit profile dialog"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-6 p-6">
              <AvatarManagerControl
                fullName={watchedFullName}
                currentAvatarUrl={avatarUrl}
                onAvatarUpdated={(nextUrl) => {
                  setAvatarUrl(nextUrl);
                  onProfileSaved({
                    fullName: watchedFullName,
                    avatarUrl: nextUrl,
                    bio: bioValue,
                    showCollegePublicly: initialVisibility.showCollegePublicly,
                    showBranchPublicly: initialVisibility.showBranchPublicly,
                    showSemesterPublicly: initialVisibility.showSemesterPublicly,
                  });
                }}
                onToast={onToast}
              />

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
                {serverError && (
                  <p
                    role="alert"
                    className="animate-error-shake rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300"
                  >
                    {serverError}
                  </p>
                )}

                <div>
                  <label
                    htmlFor="edit-profile-fullname"
                    className="block text-xs font-semibold text-[var(--text-primary)]"
                  >
                    Full Name
                  </label>
                  <input
                    id="edit-profile-fullname"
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
                  <label
                    htmlFor="edit-profile-username"
                    className="block text-xs font-semibold text-[var(--text-primary)]"
                  >
                    Public Username (@handle)
                  </label>
                  <input
                    id="edit-profile-username"
                    type="text"
                    placeholder="aarav_cse"
                    {...register('username')}
                    className="liquid-input mt-1.5 h-11 w-full px-3.5 text-sm lowercase"
                  />
                  {errors.username && (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                      {errors.username.message}
                    </p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="edit-profile-bio"
                      className="block text-xs font-semibold text-[var(--text-primary)]"
                    >
                      Bio
                    </label>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      {bioValue.length}/280
                    </span>
                  </div>
                  <textarea
                    id="edit-profile-bio"
                    rows={3}
                    placeholder="Share your engineering focus, favorite subjects, or goals..."
                    {...register('bio')}
                    className="liquid-input mt-1.5 w-full p-3.5 text-sm"
                  />
                  {errors.bio && (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                      {errors.bio.message}
                    </p>
                  )}
                </div>

                <TagChipInput
                  id="edit-skills"
                  label="Skills"
                  placeholder="Add skill & press Enter"
                  values={skills}
                  onChange={setSkills}
                />

                <TagChipInput
                  id="edit-interests"
                  label="Interests"
                  placeholder="Add interest & press Enter"
                  values={interests}
                  onChange={setInterests}
                />

                {/* Locked Academic Context (Read-Only) */}
                <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                    <Lock className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                    <span>Verified Academic Context</span>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                    College and branch are locked to prevent unauthorized branch switching.
                  </p>
                  <div className="mt-3 grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-3">
                    <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3 py-2">
                      <span className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                        College
                      </span>
                      <span className="mt-0.5 block truncate font-medium text-[var(--text-primary)]">
                        {academicSummary.collegeName}
                      </span>
                    </div>
                    <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3 py-2">
                      <span className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                        Branch
                      </span>
                      <span className="mt-0.5 block truncate font-medium text-[var(--text-primary)]">
                        {academicSummary.branchName}
                      </span>
                    </div>
                    <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3 py-2">
                      <span className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                        Semester & Year
                      </span>
                      <span className="mt-0.5 block truncate font-medium text-[var(--text-primary)]">
                        {academicSummary.semesterLabel} · Year {academicSummary.academicYear}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Public Visibility Controls */}
                <div className="space-y-2.5 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Public Profile Visibility
                  </p>
                  <label className="flex items-center gap-2.5 text-xs text-[var(--text-primary)]">
                    <input
                      type="checkbox"
                      {...register('showCollegePublicly')}
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                    <span>Show my college name to verified branch peers</span>
                  </label>
                  <label className="flex items-center gap-2.5 text-xs text-[var(--text-primary)]">
                    <input
                      type="checkbox"
                      {...register('showBranchPublicly')}
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                    <span>Show my engineering branch to verified peers</span>
                  </label>
                  <label className="flex items-center gap-2.5 text-xs text-[var(--text-primary)]">
                    <input
                      type="checkbox"
                      {...register('showSemesterPublicly')}
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                    <span>Show my current semester publicly</span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--glass-stroke)] pt-4">
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex h-10 items-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface)] px-4 text-xs font-medium text-[var(--text-secondary)] transition-all hover:text-[var(--text-primary)] active:scale-[0.965]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex h-10 items-center gap-2 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-5 text-xs font-semibold text-[var(--accent-foreground)] shadow-[0_8px_20px_-6px_var(--accent-glow)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-8px_var(--accent-glow)] active:scale-[0.965] disabled:opacity-60"
                  >
                    {isSubmitting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{isSubmitting ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
        </div>
  );
}
