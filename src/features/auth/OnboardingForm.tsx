'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AtSign, Lock, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  COURSE_DEGREE_TYPES,
  DEFAULT_DEGREE_NAME_BY_COURSE,
  ENGINEERING_BRANCH_PRESETS,
} from '@/data/india-directory';
import { deduplicateBranches } from '@/lib/branch-utils';
import type { AcademicCatalog } from '@/types/auth';
import type { UniversityOption } from '@/lib/universities';
import {
  onboardingSchema,
  type OnboardingFormInput,
  type OnboardingFormValues,
} from '@/lib/validations/auth';
import { cn } from '@/lib/utils';
import { notifyAuthSessionUpdated } from '@/lib/auth-events';
import { sanitizeInternalRedirectPath } from '@/lib/safe-redirect';
import { NationwideCollegeSelector } from '@/features/auth/NationwideCollegeSelector';
import {
  TagChipInput,
  UsernameStatusIndicator,
  useUsernameCheck,
} from '@/features/auth/StudentIdentityFields';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { PopIn } from '@/components/ui/MotionPrimitives';

interface OnboardingFormProps {
  email: string;
  defaultFullName: string;
  provider: string;
  catalog: AcademicCatalog;
  universities: UniversityOption[];
  nextPath?: string;
}

const SKILL_SUGGESTIONS = ['React', 'Python', 'C++', 'Java', 'Cybersecurity', 'AI/ML'] as const;
const INTEREST_SUGGESTIONS = ['Hackathons', 'Open Source', 'Internships', 'Research'] as const;

export function OnboardingForm({
  email,
  defaultFullName,
  provider,
  catalog,
  universities,
  nextPath,
}: OnboardingFormProps) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const defaultCollege = catalog.colleges[0];
  const defaultBranches = deduplicateBranches(catalog.branches, {
    collegeId: defaultCollege?.id,
  });

  const {
    register,
    handleSubmit,
    control,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<OnboardingFormInput, unknown, OnboardingFormValues>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      fullName: defaultFullName,
      username: '',
      contactNumber: '',
      country: 'India',
      stateName: '',
      cityName: '',
      universityId: '',
      collegeName: '',
      collegeId: '',
      courseType: 'B.Tech',
      degreeName: DEFAULT_DEGREE_NAME_BY_COURSE['B.Tech'],
      departmentName: defaultBranches[0]?.name ?? 'Computer Science & Engineering',
      enrollmentNumber: '',
      branchId: defaultBranches[0]?.id ?? '',
      branchCode: defaultBranches[0]?.code ?? 'CSE',
      academicYear: 1,
      graduationYear: new Date().getFullYear() + 3,
      currentSemester: 1,
      skills: [],
      interests: [],
      bio: '',
      showCollegePublicly: true,
      showBranchPublicly: true,
      showSemesterPublicly: false,
    },
  });

  const selectedCollegeId = useWatch({ control, name: 'collegeId' }) || '';
  const selectedUniversityId = useWatch({ control, name: 'universityId' }) || '';
  const collegeNameValue = useWatch({ control, name: 'collegeName' }) || '';
  const stateName = useWatch({ control, name: 'stateName' }) || '';
  const cityName = useWatch({ control, name: 'cityName' }) || '';
  const usernameValue = useWatch({ control, name: 'username' }) || '';
  const skillsValue = useWatch({ control, name: 'skills' }) || [];
  const interestsValue = useWatch({ control, name: 'interests' }) || [];

  const usernameStatus = useUsernameCheck(usernameValue);

  const [liveCatalog, setLiveCatalog] = useState<AcademicCatalog>(catalog);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isUsingFallbackCatalog = liveCatalog.source === 'default-seed';

  const refreshCatalog = async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch('/api/academics/options', { cache: 'no-store' });
      if (!res.ok) return;
      const next = (await res.json()) as AcademicCatalog;
      if (Array.isArray(next.colleges) && next.colleges.length > 0) {
        setLiveCatalog(next);
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  const filteredBranches = useMemo(
    () =>
      deduplicateBranches(liveCatalog.branches, {
        collegeId: selectedCollegeId || undefined,
      }),
    [liveCatalog.branches, selectedCollegeId],
  );

  const handleUniversitySelected = (univId: string) => {
    setValue('universityId', univId, { shouldValidate: true });
  };

  const handleCollegeSelected = (colId: string, colName: string) => {
    setValue('collegeId', colId, { shouldValidate: false });
    setValue('collegeName', colName, { shouldValidate: Boolean(colName) });
  };

  const onSubmit = async (values: OnboardingFormValues) => {
    setServerError(null);
    try {
      const res = await fetch('/api/auth/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const json = (await res.json()) as {
        success?: boolean;
        redirectTo?: string;
        error?: string;
        fieldErrors?: Record<string, string[]>;
      };

      if (!res.ok) {
        if (json.fieldErrors) {
          for (const [k, msgs] of Object.entries(json.fieldErrors)) {
            if (msgs?.[0]) {
              setError(k as keyof OnboardingFormInput, { message: msgs[0] });
            }
          }
        }
        setServerError(json.error || 'Could not save academic profile.');
        return;
      }

      const safeNext = sanitizeInternalRedirectPath(nextPath, '');
      notifyAuthSessionUpdated();
      router.push(safeNext || json.redirectTo || '/');
      router.refresh();
    } catch {
      setServerError('Network error occurred while completing setup.');
    }
  };

  const handleSwitchAccount = async () => {
    setSigningOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      router.push('/login');
      router.refresh();
    }
  };

  const inputClass = 'liquid-input mt-1.5 h-11 w-full px-3.5 text-sm';

  return (
    <PopIn immediate scale={0.96} className="liquid-panel-strong p-6 sm:p-9">
      {/* Verified OAuth Identity Header */}
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4">
        <div>
          <p className="font-mono text-[10px] font-semibold tracking-[0.16em] uppercase text-[var(--accent)]">
            Verified via {provider}
          </p>
          <p className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">{email}</p>
        </div>
        <LiquidButton
          type="button"
          variant="secondary"
          size="sm"
          loading={signingOut}
          onClick={handleSwitchAccount}
          className="rounded-full"
        >
          {!signingOut && <LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
          <span>{signingOut ? 'Signing out...' : 'Use Another Account'}</span>
        </LiquidButton>
      </div>

      {serverError && (
        <div
          role="alert"
          className="animate-error-shake mb-6 rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-700 backdrop-blur-md dark:text-red-300"
        >
          {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="onboard-name" className="block text-xs font-medium text-[var(--text-primary)]">
              Full Name
            </label>
            <input
              id="onboard-name"
              type="text"
              placeholder="Your full name"
              {...register('fullName')}
              className={inputClass}
            />
            {errors.fullName && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                {errors.fullName.message}
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="onboard-username" className="block text-xs font-medium text-[var(--text-primary)]">
                Unique Username
              </label>
              <UsernameStatusIndicator status={usernameStatus} />
            </div>
            <div className="relative">
              <AtSign
                className="pointer-events-none absolute top-[55%] left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                id="onboard-username"
                type="text"
                placeholder="aarav_cse"
                {...register('username')}
                className={cn(inputClass, 'pl-9 lowercase')}
              />
            </div>
            {errors.username && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                {errors.username.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="onboard-contact"
              className="block text-xs font-medium text-[var(--text-primary)]"
            >
              Contact Number{' '}
              <span className="font-mono text-[10px] text-[var(--text-muted)]">(Optional · Private)</span>
            </label>
            <input
              id="onboard-contact"
              type="tel"
              placeholder="10-digit mobile number"
              {...register('contactNumber')}
              className={inputClass}
            />
            {errors.contactNumber && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                {errors.contactNumber.message}
              </p>
            )}
          </div>

          <div className="sm:col-span-2">
            <NationwideCollegeSelector
              universities={universities}
              states={liveCatalog.states}
              stateName={stateName}
              cityName={cityName}
              selectedUniversityId={selectedUniversityId}
              selectedCollegeId={selectedCollegeId}
              collegeName={collegeNameValue}
              onChangeState={(next) => setValue('stateName', next, { shouldValidate: Boolean(next) })}
              onChangeCity={(next) => setValue('cityName', next, { shouldValidate: Boolean(next) })}
              onSelectUniversity={handleUniversitySelected}
              onSelectCollege={handleCollegeSelected}
              onChangeCollegeName={(next) => setValue('collegeName', next, { shouldValidate: Boolean(next) })}
              universityError={errors.universityId?.message}
              collegeNameError={errors.collegeName?.message}
              stateError={errors.stateName?.message}
              cityError={errors.cityName?.message}
            />
            {isUsingFallbackCatalog && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
                <span>
                  Live college catalog did not load from Supabase yet. Reload before submitting.
                </span>
                <button
                  type="button"
                  disabled={isRefreshing}
                  onClick={() => void refreshCatalog()}
                  className="inline-flex items-center gap-1 font-semibold underline disabled:opacity-60"
                >
                  <RefreshCw className={cn('h-3 w-3', isRefreshing && 'animate-spin')} aria-hidden="true" />
                  <span>{isRefreshing ? 'Refreshing...' : 'Reload colleges'}</span>
                </button>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="onboard-course" className="block text-xs font-medium text-[var(--text-primary)]">
              Course / Degree Type
            </label>
            <select
              id="onboard-course"
              {...register('courseType', {
                onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
                  const nextCourse = e.target.value as keyof typeof DEFAULT_DEGREE_NAME_BY_COURSE;
                  setValue(
                    'degreeName',
                    DEFAULT_DEGREE_NAME_BY_COURSE[nextCourse] ?? nextCourse,
                  );
                },
              })}
              className={inputClass}
            >
              {COURSE_DEGREE_TYPES.map((course) => (
                <option key={course} value={course}>
                  {course}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="onboard-degree" className="block text-xs font-medium text-[var(--text-primary)]">
              Degree Name
            </label>
            <input
              id="onboard-degree"
              type="text"
              placeholder="Bachelor of Technology"
              {...register('degreeName')}
              className={inputClass}
            />
          </div>

          <div>
            <label
              htmlFor="onboard-branch"
              className="block text-xs font-medium text-[var(--text-primary)]"
            >
              Engineering Branch
            </label>
            <select
              id="onboard-branch"
              {...register('branchId', {
                onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
                  const match = filteredBranches.find((b) => b.id === e.target.value);
                  if (match) {
                    setValue('departmentName', match.name);
                    setValue('branchCode', match.code);
                  }
                },
              })}
              className={inputClass}
            >
              {filteredBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="onboard-dept" className="block text-xs font-medium text-[var(--text-primary)]">
              Department
            </label>
            <input
              id="onboard-dept"
              type="text"
              list="onboard-dept-presets"
              placeholder="Computer Science & Engineering"
              {...register('departmentName')}
              className={inputClass}
            />
            <datalist id="onboard-dept-presets">
              {ENGINEERING_BRANCH_PRESETS.map((dept) => (
                <option key={dept.code} value={dept.name} />
              ))}
            </datalist>
          </div>

          <div>
            <label
              htmlFor="onboard-enrollment"
              className="block text-xs font-medium text-[var(--text-primary)]"
            >
              Roll / Enrollment Number{' '}
              <span className="font-mono text-[10px] text-[var(--text-muted)]">(Optional · Private)</span>
            </label>
            <input
              id="onboard-enrollment"
              type="text"
              placeholder="e.g. 0808CY241001"
              {...register('enrollmentNumber')}
              className={cn(inputClass, 'uppercase')}
            />
            {errors.enrollmentNumber && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                {errors.enrollmentNumber.message}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="onboard-year" className="block text-xs font-medium text-[var(--text-primary)]">
              Current Academic Year
            </label>
            <select id="onboard-year" {...register('academicYear')} className={inputClass}>
              <option value={1}>1st Year</option>
              <option value={2}>2nd Year</option>
              <option value={3}>3rd Year</option>
              <option value={4}>4th Year</option>
              <option value={5}>5th Year</option>
            </select>
          </div>

          <div>
            <label htmlFor="onboard-sem" className="block text-xs font-medium text-[var(--text-primary)]">
              Current Semester
            </label>
            <select id="onboard-sem" {...register('currentSemester')} className={inputClass}>
              {liveCatalog.semesters.map((s) => (
                <option key={s.id} value={s.number}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="onboard-grad" className="block text-xs font-medium text-[var(--text-primary)]">
              Graduation Year
            </label>
            <input
              id="onboard-grad"
              type="number"
              min={2020}
              max={2036}
              {...register('graduationYear')}
              className={inputClass}
            />
          </div>

          <div className="sm:col-span-2">
            <TagChipInput
              id="onboard-skills"
              label="Skills"
              placeholder="Type a skill and press Enter"
              values={skillsValue}
              onChange={(next) => setValue('skills', next)}
              suggestions={SKILL_SUGGESTIONS}
            />
          </div>

          <div className="sm:col-span-2">
            <TagChipInput
              id="onboard-interests"
              label="Interests"
              placeholder="Type an interest and press Enter"
              values={interestsValue}
              onChange={(next) => setValue('interests', next)}
              suggestions={INTEREST_SUGGESTIONS}
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="onboard-bio" className="block text-xs font-medium text-[var(--text-primary)]">
              Short Introduction
            </label>
            <textarea
              id="onboard-bio"
              rows={2}
              placeholder="Tell peers about your engineering focus..."
              {...register('bio')}
              className="liquid-input mt-1.5 w-full px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Public Profile Visibility (Enrollment & phone stay strictly private)
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    {...register('showCollegePublicly')}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                  <span>Show college</span>
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    {...register('showBranchPublicly')}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                  <span>Show branch</span>
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    {...register('showSemesterPublicly')}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                  <span>Show semester</span>
                </label>
              </div>
            </div>
          </div>
        </div>

        <LiquidButton
          type="submit"
          variant="primary"
          size="lg"
          loading={isSubmitting}
          className="w-full rounded-2xl"
        >
          {!isSubmitting && <ShieldCheck className="h-4 w-4" aria-hidden="true" />}
          <span>{isSubmitting ? 'Saving Academic Profile...' : 'Complete Setup & Go Home'}</span>
        </LiquidButton>
      </form>
    </PopIn>
  );
}
