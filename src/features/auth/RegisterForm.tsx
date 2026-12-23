'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowUpRight,
  AtSign,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  MailCheck,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  COURSE_DEGREE_TYPES,
  DEFAULT_DEGREE_NAME_BY_COURSE,
  ENGINEERING_BRANCH_PRESETS,
} from '@/data/india-directory';
import { deduplicateBranches } from '@/lib/branch-utils';
import type { AcademicCatalog } from '@/types/auth';
import type { UniversityOption } from '@/lib/universities';
import {
  registerSchema,
  type RegisterFormInput,
  type RegisterFormValues,
} from '@/lib/validations/auth';
import { SetupStatusBanner } from '@/components/auth/SetupStatusBanner';
import { SocialAuthButtons } from '@/components/auth/SocialAuthButtons';
import { NationwideCollegeSelector } from '@/features/auth/NationwideCollegeSelector';
import {
  TagChipInput,
  UsernameStatusIndicator,
  useUsernameCheck,
} from '@/features/auth/StudentIdentityFields';
import type { EnabledOAuthProviders } from '@/lib/supabase/oauth';
import { sanitizeInternalRedirectPath } from '@/lib/safe-redirect';
import { cn } from '@/lib/utils';
import { LiquidButton, LiquidLinkButton } from '@/components/ui/LiquidButton';
import { PopIn } from '@/components/ui/MotionPrimitives';

interface RegisterFormProps {
  catalog: AcademicCatalog;
  universities: UniversityOption[];
  supabaseConfigured: boolean;
  adminConfigured: boolean;
  enabledProviders: EnabledOAuthProviders;
  oauthError?: string;
  nextPath?: string;
}

const SKILL_SUGGESTIONS = ['React', 'Next.js', 'Python', 'C++', 'Java', 'Cybersecurity', 'AI/ML', 'Embedded'] as const;
const INTEREST_SUGGESTIONS = ['Hackathons', 'Open Source', 'Internships', 'Robotics', 'Research', 'Startups'] as const;

export function RegisterForm({
  catalog,
  universities,
  supabaseConfigured,
  adminConfigured,
  enabledProviders,
  oauthError,
  nextPath,
}: RegisterFormProps) {
  const safeNext = sanitizeInternalRedirectPath(nextPath, '');
  const loginHref = safeNext ? `/login?next=${encodeURIComponent(safeNext)}` : '/login';
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(oauthError ?? null);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);
  const [verificationRequired, setVerificationRequired] = useState(true);
  const [resendState, setResendState] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);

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
  } = useForm<RegisterFormInput, unknown, RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      username: '',
      email: '',
      contactNumber: '',
      password: '',
      confirmPassword: '',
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
      avatarDataUrl: null,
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
  const passwordValue = useWatch({ control, name: 'password' }) || '';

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

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setAvatarError(null);
    const file = e.target.files?.[0];
    if (!file) {
      setAvatarPreview(null);
      setValue('avatarDataUrl', null);
      return;
    }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setAvatarError('Profile picture must be PNG, JPEG, or WebP.');
      return;
    }
    if (file.size > 1_400_000) {
      setAvatarError('Please choose a photo under 1.4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      setAvatarPreview(result);
      setValue('avatarDataUrl', result);
    };
    reader.readAsDataURL(file);
  };

  const handleUniversitySelected = (univId: string) => {
    setValue('universityId', univId, { shouldValidate: true });
  };

  const handleCollegeSelected = (colId: string, colName: string) => {
    setValue('collegeId', colId, { shouldValidate: false });
    setValue('collegeName', colName, { shouldValidate: Boolean(colName) });
  };

  const passwordRules = [
    { label: '8+ characters', met: passwordValue.length >= 8 },
    { label: 'Uppercase letter', met: /[A-Z]/.test(passwordValue) },
    { label: 'Lowercase letter', met: /[a-z]/.test(passwordValue) },
    { label: 'Number', met: /[0-9]/.test(passwordValue) },
  ];

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);

    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });

      const payload = (await response.json()) as {
        success?: boolean;
        error?: string;
        email?: string;
        requiresEmailVerification?: boolean;
        fieldErrors?: Record<string, string[]>;
      };

      if (!response.ok) {
        if (payload.fieldErrors) {
          for (const [key, msgs] of Object.entries(payload.fieldErrors)) {
            if (msgs?.[0]) {
              setError(key as keyof RegisterFormInput, { message: msgs[0] });
            }
          }
        }
        setServerError(payload.error || 'Could not complete registration.');
        return;
      }

      setRegisteredEmail(payload.email ?? values.email);
      setVerificationRequired(payload.requiresEmailVerification ?? true);
    } catch {
      setServerError('Network error occurred during registration. Please try again.');
    }
  };

  const handleResendVerification = async () => {
    if (!registeredEmail) return;
    setResending(true);
    setResendState(null);
    try {
      const res = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: registeredEmail }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      setResendState(res.ok ? json.message || 'Verification link resent.' : json.error || 'Unable to resend email.');
    } catch {
      setResendState('Unable to reach verification service.');
    } finally {
      setResending(false);
    }
  };

  if (registeredEmail) {
    return (
      <PopIn immediate scale={0.95} className="liquid-panel-strong p-5 sm:p-10">
        <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
          <MailCheck className="h-5 w-5" aria-hidden="true" />
        </div>
        <h2 className="mt-5 font-serif text-3xl font-medium text-[var(--text-primary)]">
          {verificationRequired ? 'Verify your email to activate access' : 'Registration complete'}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          {verificationRequired ? (
            <>
              We sent an account verification link to{' '}
              <span className="font-semibold text-[var(--text-primary)]">{registeredEmail}</span>.
              Please confirm your email address before signing into your branch dashboard.
            </>
          ) : (
            <>
              Your account for{' '}
              <span className="font-semibold text-[var(--text-primary)]">{registeredEmail}</span>{' '}
              has been created. You can sign in immediately.
            </>
          )}
        </p>

        {resendState && (
          <p className="mt-4 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-4 py-3 text-xs text-[var(--text-primary)]">
            {resendState}
          </p>
        )}

        <div className="mt-8 flex flex-wrap gap-3">
          <LiquidLinkButton href={loginHref} variant="pill" size="md">
            <span>Proceed to Login</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </LiquidLinkButton>
          {verificationRequired && (
            <LiquidButton
              type="button"
              variant="secondary"
              size="md"
              loading={resending}
              onClick={handleResendVerification}
              className="rounded-full"
            >
              {resending ? 'Sending...' : 'Resend Verification Email'}
            </LiquidButton>
          )}
        </div>
      </PopIn>
    );
  }

  const inputClass = 'liquid-input mt-1.5 h-11 w-full px-3.5 text-sm';

  return (
    <PopIn immediate scale={0.96} className="liquid-panel-strong p-6 sm:p-9">
      <SetupStatusBanner
        supabaseConfigured={supabaseConfigured}
        adminConfigured={adminConfigured}
        requireAdmin
      />

      {serverError && (
        <div
          role="alert"
          className="animate-error-shake mb-6 rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-700 backdrop-blur-md dark:text-red-300"
        >
          {serverError}
        </div>
      )}

      <div className="mb-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-[10px] font-semibold tracking-[0.18em] uppercase text-[var(--accent)]">
            Express Sign Up With
          </p>
          <span className="text-[11px] text-[var(--text-secondary)]">
            Followed by quick branch onboarding
          </span>
        </div>

        <SocialAuthButtons
          mode="register"
          nextPath={safeNext || undefined}
          enabledProviders={enabledProviders}
          disabled={!supabaseConfigured}
        />

        <div className="relative flex items-center py-2">
          <div className="flex-grow border-t border-[var(--glass-stroke)]" />
          <span className="mx-3 shrink-0 font-mono text-[10px] tracking-[0.18em] uppercase text-[var(--text-muted)]">
            Or register with email
          </span>
          <div className="flex-grow border-t border-[var(--glass-stroke)]" />
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-8">
        {/* Section A: Personal Details */}
        <div>
          <div className="mb-4 flex items-center justify-between border-b border-[var(--border-default)] pb-2.5">
            <h2 className="font-mono text-[11px] font-semibold tracking-[0.18em] uppercase text-[var(--accent)]">
              01 / Personal Identity
            </h2>
            <span className="text-[11px] text-[var(--text-muted)]">Required profile details</span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Optional Profile Picture */}
            <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3.5 sm:col-span-2">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)]">
                {avatarPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatarPreview} alt="Avatar preview" className="h-full w-full object-cover" />
                ) : (
                  <Camera className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <label htmlFor="avatarUpload" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Profile Picture <span className="font-mono text-[10px] text-[var(--text-muted)]">(Optional · PNG/JPG/WebP)</span>
                </label>
                <input
                  id="avatarUpload"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleAvatarChange}
                  className="mt-1.5 block w-full text-xs text-[var(--text-secondary)] file:mr-3 file:rounded-full file:border file:border-[var(--glass-stroke)] file:bg-[var(--glass-surface)] file:px-3 file:py-1 file:text-xs file:font-medium file:text-[var(--text-primary)]"
                />
                {avatarError && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{avatarError}</p>}
              </div>
            </div>

            <div>
              <label htmlFor="fullName" className="block text-xs font-medium text-[var(--text-primary)]">
                Full Name
              </label>
              <input
                id="fullName"
                type="text"
                autoComplete="name"
                placeholder="e.g. Aarav Verma"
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
                <label htmlFor="username" className="block text-xs font-medium text-[var(--text-primary)]">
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
                  id="username"
                  type="text"
                  autoComplete="username"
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
              <label htmlFor="email" className="block text-xs font-medium text-[var(--text-primary)]">
                Email Address
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="student@example.com"
                {...register('email')}
                className={inputClass}
              />
              {errors.email && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="contactNumber" className="block text-xs font-medium text-[var(--text-primary)]">
                Contact Number{' '}
                <span className="font-mono text-[10px] text-[var(--text-muted)]">(Optional · Private)</span>
              </label>
              <input
                id="contactNumber"
                type="tel"
                autoComplete="tel"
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

            <div>
              <label htmlFor="password" className="block text-xs font-medium text-[var(--text-primary)]">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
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
                  className="absolute top-1.5 right-0 flex h-11 w-10 items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.password.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="confirmPassword"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                Confirm Password
              </label>
              <div className="relative">
                <input
                  id="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Re-enter password"
                  {...register('confirmPassword')}
                  className={cn(inputClass, 'pr-10')}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  className="absolute top-1.5 right-0 flex h-11 w-10 items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.confirmPassword && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-3 sm:col-span-2">
              {passwordRules.map((rule) => (
                <span
                  key={rule.label}
                  className={cn(
                    'inline-flex items-center gap-1.5 font-mono text-[10px] tracking-wide uppercase',
                    rule.met ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]',
                  )}
                >
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  <span>{rule.label}</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Section B: Location & Indian College Directory */}
        <div>
          <div className="mb-4 flex items-center justify-between border-b border-[var(--border-default)] pb-2.5">
            <h2 className="font-mono text-[11px] font-semibold tracking-[0.18em] uppercase text-[var(--accent)]">
              02 / Location &amp; Institution
            </h2>
            <span className="text-[11px] text-[var(--text-muted)]">
              Open to all Indian engineering colleges
            </span>
          </div>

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

          {isUsingFallbackCatalog && supabaseConfigured && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
              <span>
                Using fallback college data because live college records could not be loaded yet.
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

        {/* Section C: Academic Program & Profile Intro */}
        <div>
          <div className="mb-4 flex items-center justify-between border-b border-[var(--border-default)] pb-2.5">
            <h2 className="font-mono text-[11px] font-semibold tracking-[0.18em] uppercase text-[var(--accent)]">
              03 / Academic Details &amp; Interests
            </h2>
            <span className="text-[11px] text-[var(--text-muted)]">
              Powers My College Feed &amp; Study Hub
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="courseType" className="block text-xs font-medium text-[var(--text-primary)]">
                Course / Degree Type
              </label>
              <select
                id="courseType"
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
              <label htmlFor="degreeName" className="block text-xs font-medium text-[var(--text-primary)]">
                Degree Title
              </label>
              <input
                id="degreeName"
                type="text"
                placeholder="Bachelor of Technology"
                {...register('degreeName')}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="branchId" className="block text-xs font-medium text-[var(--text-primary)]">
                Engineering Branch / Stream
              </label>
              <select
                id="branchId"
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
                {filteredBranches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
              {errors.branchId && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.branchId.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="departmentName" className="block text-xs font-medium text-[var(--text-primary)]">
                Department
              </label>
              <input
                id="departmentName"
                type="text"
                list="department-presets"
                placeholder="Computer Science & Engineering"
                {...register('departmentName')}
                className={inputClass}
              />
              <datalist id="department-presets">
                {ENGINEERING_BRANCH_PRESETS.map((dept) => (
                  <option key={dept.code} value={dept.name} />
                ))}
              </datalist>
            </div>

            <div>
              <label
                htmlFor="academicYear"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                Current Academic Year
              </label>
              <select id="academicYear" {...register('academicYear')} className={inputClass}>
                <option value={1}>1st Year</option>
                <option value={2}>2nd Year</option>
                <option value={3}>3rd Year</option>
                <option value={4}>4th Year</option>
                <option value={5}>5th Year</option>
              </select>
              {errors.academicYear && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.academicYear.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="currentSemester"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                Current Semester
              </label>
              <select id="currentSemester" {...register('currentSemester')} className={inputClass}>
                {liveCatalog.semesters.map((sem) => (
                  <option key={sem.id} value={sem.number}>
                    {sem.label}
                  </option>
                ))}
              </select>
              {errors.currentSemester && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.currentSemester.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="graduationYear"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                Expected Graduation Year
              </label>
              <input
                id="graduationYear"
                type="number"
                min={2020}
                max={2036}
                {...register('graduationYear')}
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="enrollmentNumber"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                Roll / Enrollment Number{' '}
                <span className="font-mono text-[10px] text-[var(--text-muted)]">(Optional · Private)</span>
              </label>
              <input
                id="enrollmentNumber"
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

            <div className="sm:col-span-2">
              <TagChipInput
                id="skills-input"
                label="Skills"
                placeholder="Type a skill and press Enter (e.g. Python, React, VLSI)"
                values={skillsValue}
                onChange={(next) => setValue('skills', next)}
                suggestions={SKILL_SUGGESTIONS}
              />
            </div>

            <div className="sm:col-span-2">
              <TagChipInput
                id="interests-input"
                label="Interests"
                placeholder="Type an interest and press Enter (e.g. Hackathons, AI)"
                values={interestsValue}
                onChange={(next) => setValue('interests', next)}
                suggestions={INTEREST_SUGGESTIONS}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="bio" className="block text-xs font-medium text-[var(--text-primary)]">
                Short Introduction{' '}
                <span className="font-mono text-[10px] text-[var(--text-muted)]">(Optional · Visible on /@username)</span>
              </label>
              <textarea
                id="bio"
                rows={2}
                placeholder="Building full-stack tools & preparing for SIH..."
                {...register('bio')}
                className="liquid-input mt-1.5 w-full px-3.5 py-2.5 text-sm"
              />
              {errors.bio && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.bio.message}</p>
              )}
            </div>
          </div>
        </div>

        {/* Section C: Privacy Controls */}
        <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-5">
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            <div className="space-y-3">
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Public Profile Visibility Controls
                </p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Your enrollment number and contact number are stored in a separate private table
                  and are never visible to classmates or public visitors.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <label className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    {...register('showCollegePublicly')}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                  <span>Show college publicly</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    {...register('showBranchPublicly')}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                  <span>Show branch publicly</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    {...register('showSemesterPublicly')}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                  <span>Show semester publicly</span>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Submit */}
        <div className="flex flex-col justify-between gap-4 border-t border-[var(--glass-stroke)] pt-6 sm:flex-row sm:items-center">
          <p className="text-xs text-[var(--text-secondary)]">
            Already registered?{' '}
            <Link href={loginHref} className="font-semibold text-[var(--accent)] hover:underline">
              Sign in here
            </Link>
          </p>

          <LiquidButton
            type="submit"
            variant="primary"
            size="lg"
            loading={isSubmitting}
            className="rounded-2xl"
          >
            {!isSubmitting && <ShieldCheck className="h-4 w-4" aria-hidden="true" />}
            <span>{isSubmitting ? 'Creating Account...' : 'Create Student Account'}</span>
          </LiquidButton>
        </div>
      </form>
    </PopIn>
  );
}
