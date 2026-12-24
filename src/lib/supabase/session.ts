import { cookies } from 'next/headers';
import type { AccentColor, ThemeMode } from '@/types';
import type {
  AuthenticatedContext,
  BranchOption,
  CollegeOption,
  DashboardAnnouncementItem,
  DashboardDiscussionItem,
  DashboardNotificationItem,
  DashboardResourceItem,
  PeerStudentSummary,
  SemesterOption,
  StudentDashboardData,
  StudentPrivateDetails,
  StudentProfile,
  UserRole,
} from '@/types/auth';
import { resolveSuspensionExpiryIfNeeded } from '@/lib/security-monitor';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import {
  REMEMBER_COOKIE,
  resolveFromCookiesDetailed,
  type DetailedAuthResolution,
  type SimpleCookie,
} from '@/lib/supabase/cookies';
import { supabaseRestRequest, type SupabaseAuthUser, type SupabaseRestResult } from '@/lib/supabase/rest';
import { getUserInitials } from '@/lib/utils';

export {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  REMEMBER_COOKIE,
  clearSessionCookies,
  getRoleRedirectPath,
  resolveVerifiedToken,
  setSessionCookies,
} from '@/lib/supabase/cookies';

interface DbProfileBaseRow {
  id: string;
  full_name: string;
  username?: string | null;
  avatar_url: string | null;
  cover_image_url?: string | null;
  bio: string;
  college_id: string;
  university_id?: string | null;
  college_name_raw?: string | null;
  college_verification_status?: 'unverified' | 'matched' | 'verified';
  branch_id: string;
  semester_id: number;
  academic_year: number;
  course_type?: string;
  degree_name?: string;
  department_name?: string;
  graduation_year?: number | null;
  country?: string;
  state_name?: string | null;
  city_name?: string | null;
  skills?: string[] | null;
  interests?: string[] | null;
  role: UserRole;
  show_college_publicly: boolean;
  show_branch_publicly: boolean;
  show_semester_publicly: boolean;
  email_verified: boolean;
  is_verified?: boolean;
  verified_method?: string | null;
  verified_at?: string | null;
  followers_count?: number;
  following_count?: number;
  is_suspended: boolean;
  suspension_reason?: string | null;
  suspended_until?: string | null;
  created_at: string;
}

interface DbCollegeRow {
  id: string;
  code: string;
  name: string;
  short_name: string;
  city: string;
  state: string;
  country?: string;
  university_id?: string | null;
  website_url?: string | null;
  logo_url?: string | null;
  college_type?: string;
  description?: string;
}

interface DbUniversitySummaryRow {
  id: string;
  name: string;
  short_name: string;
}

interface DbBranchRow {
  id: string;
  college_id: string;
  code: string;
  name: string;
  short_name: string;
  total_semesters: number;
}

interface DbSemesterRow {
  id: number;
  number: number;
  label: string;
}

interface DbProfileJoinedRow extends DbProfileBaseRow {
  colleges: DbCollegeRow | null;
  branches: DbBranchRow | null;
  semesters: DbSemesterRow | null;
  universities?: DbUniversitySummaryRow | null;
}

const PROFILE_BASE_SELECT =
  'id,full_name,username,avatar_url,cover_image_url,bio,college_id,university_id,college_name_raw,college_verification_status,branch_id,semester_id,academic_year,course_type,degree_name,department_name,graduation_year,country,state_name,city_name,skills,interests,role,show_college_publicly,show_branch_publicly,show_semester_publicly,email_verified,is_verified,verified_method,verified_at,followers_count,following_count,is_suspended,suspension_reason,suspended_until,created_at';

const PROFILE_LEGACY_SELECT =
  'id,full_name,avatar_url,bio,college_id,branch_id,semester_id,academic_year,role,show_college_publicly,show_branch_publicly,show_semester_publicly,email_verified,is_suspended,created_at';

interface DbPrivateRow {
  user_id: string;
  email: string;
  contact_number: string | null;
  enrollment_number: string | null;
}

interface DbPreferencesRow {
  theme_mode: ThemeMode;
  accent_color: AccentColor;
  notify_follows?: boolean;
  notify_engagement?: boolean;
  notify_teams?: boolean;
  notify_college?: boolean;
  notify_events?: boolean;
}

export type AuthSessionState =
  | { status: 'unauthenticated' }
  | {
    status: 'profile_unavailable';
    userId: string;
    email: string;
    accessToken: string;
    error: string;
  }
  | {
    status: 'needs_onboarding';
    userId: string;
    email: string;
    fullName: string;
    avatarUrl: string | null;
    provider: string;
    accessToken: string;
  }
  | { status: 'ready'; context: AuthenticatedContext };

export async function resolveServerAuthUserDetailed(): Promise<{
  resolution: DetailedAuthResolution;
  cookies: SimpleCookie[];
  rememberMe: boolean;
}> {
  const cookieStore = await cookies();
  const allCookies = cookieStore.getAll().map((c) => ({ name: c.name, value: c.value }));
  const rememberMe = cookieStore.get(REMEMBER_COOKIE)?.value !== '0';

  if (!isSupabaseConfigured()) {
    return { resolution: { status: 'no_credentials' }, cookies: allCookies, rememberMe };
  }

  const resolution = await resolveFromCookiesDetailed(allCookies, 30);
  return { resolution, cookies: allCookies, rememberMe };
}

export async function resolveServerAuthUser(): Promise<{
  user: SupabaseAuthUser;
  accessToken: string;
} | null> {
  const { resolution } = await resolveServerAuthUserDetailed();
  if (resolution.status !== 'authenticated') return null;
  return { user: resolution.result.user, accessToken: resolution.result.accessToken };
}

function resolveCollegeOption(
  collegeId: string,
  joined: DbCollegeRow | null,
): CollegeOption {
  if (joined) {
    return {
      id: joined.id,
      code: joined.code,
      name: joined.name,
      shortName: joined.short_name,
      city: joined.city,
      state: joined.state,
      country: joined.country ?? 'India',
      universityId: joined.university_id ?? null,
      websiteUrl: joined.website_url ?? null,
      logoUrl: joined.logo_url ?? null,
      collegeType: joined.college_type ?? 'Engineering Institute',
      description: joined.description ?? '',
    };
  }

  if (process.env.NODE_ENV === 'development') {
    console.warn(
      `[BTech Corner session] College record (${collegeId}) missing, inactive, or denied; using fallback metadata.`,
    );
  }

  return {
    id: collegeId,
    code: 'UNAVAILABLE',
    name: 'Registered Institution (Unavailable)',
    shortName: 'Registered Campus',
    city: '',
    state: '',
  };
}

function resolveBranchOption(
  branchId: string,
  collegeId: string,
  joined: DbBranchRow | null,
): BranchOption {
  if (joined) {
    return {
      id: joined.id,
      collegeId: joined.college_id,
      code: joined.code,
      name: joined.name,
      shortName: joined.short_name,
      totalSemesters: joined.total_semesters,
    };
  }

  if (process.env.NODE_ENV === 'development') {
    console.warn(
      `[BTech Corner session] Branch record (${branchId}) missing, inactive, or denied; using fallback metadata.`,
    );
  }

  return {
    id: branchId,
    collegeId,
    code: 'UNAVAILABLE',
    name: 'Registered Branch',
    shortName: 'Branch',
    totalSemesters: 8,
  };
}

function resolveSemesterOption(
  semesterId: number,
  joined: DbSemesterRow | null,
): SemesterOption {
  if (joined) {
    return {
      id: joined.id,
      number: joined.number,
      label: joined.label,
    };
  }

  if (process.env.NODE_ENV === 'development') {
    console.warn(
      `[BTech Corner session] Semester record (${semesterId}) missing, inactive, or denied; using fallback label.`,
    );
  }

  return {
    id: semesterId,
    number: semesterId,
    label: `Semester ${semesterId}`,
  };
}

export const DEFAULT_USER_PREFERENCES: AuthenticatedContext['preferences'] = {
  mode: 'light',
  accent: 'blue',
  notifications: {
    follows: true,
    engagement: true,
    teams: true,
    college: true,
    events: true,
  },
};

const PREFERENCES_FETCH_TIMEOUT_MS = 3_500;
const PREFERENCES_SESSION_WAIT_BUDGET_MS = 3_500;
const PREFERENCES_LOG_THROTTLE_MS = 60_000;
let lastPreferencesErrorLogAt = 0;
let lastPreferencesErrorKey = '';

function logPreferencesFailureThrottled(payload: {
  status: number;
  code: string | null;
  details: string | null;
  hint: string | null;
  message: string;
}) {
  if (process.env.NODE_ENV !== 'development') return;
  const now = Date.now();
  const key = `${payload.status}:${payload.code ?? 'none'}`;
  if (key === lastPreferencesErrorKey && now - lastPreferencesErrorLogAt < PREFERENCES_LOG_THROTTLE_MS) {
    return;
  }
  lastPreferencesErrorKey = key;
  lastPreferencesErrorLogAt = now;
  console.warn(
    `[BTech Corner user_preferences degraded] ${JSON.stringify({
      table: 'user_preferences',
      ...payload,
    })}`,
  );
}

export interface UserPreferencesLoadResult {
  preferences: AuthenticatedContext['preferences'];
  status: 'loaded' | 'unavailable';
  error: string | null;
  code: string | null;
}

/**
 * Fetches the authenticated user's own preferences using their JWT (strict RLS).
 * Uses bounded GET retries for transient timeouts and never throws or invalidates
 * the session — falls back cleanly to DEFAULT_USER_PREFERENCES on failure.
 */
export async function fetchUserPreferencesSafe(
  userId: string,
  accessToken: string,
  options: { timeoutMs?: number; maxRetries?: number; retryBaseDelayMs?: number } = {},
): Promise<UserPreferencesLoadResult> {
  const timeoutMs = options.timeoutMs ?? PREFERENCES_FETCH_TIMEOUT_MS;
  const maxRetries = options.maxRetries ?? 2;
  const retryBaseDelayMs = options.retryBaseDelayMs ?? 200;

  let prefsRes = await supabaseRestRequest<DbPreferencesRow[]>(
    `/user_preferences?user_id=eq.${encodeURIComponent(userId)}&select=theme_mode,accent_color,notify_follows,notify_engagement,notify_teams,notify_college,notify_events`,
    {
      accessToken,
      expectedErrorCodes: ['42703', 'PGRST204'],
      timeoutMs,
      maxRetries,
      retryBaseDelayMs,
      suppressErrorLog: true,
    },
  );

  // Schema fallback strictly for missing 0014 notification columns (not timeouts/401/403)
  if (prefsRes.error && (prefsRes.code === '42703' || prefsRes.code === 'PGRST204')) {
    prefsRes = await supabaseRestRequest<DbPreferencesRow[]>(
      `/user_preferences?user_id=eq.${encodeURIComponent(userId)}&select=theme_mode,accent_color`,
      {
        accessToken,
        timeoutMs,
        maxRetries,
        retryBaseDelayMs,
        suppressErrorLog: true,
      },
    );
  }

  if (prefsRes.error) {
    logPreferencesFailureThrottled({
      status: prefsRes.status,
      code: prefsRes.code ?? null,
      details: prefsRes.details ?? null,
      hint: prefsRes.hint ?? null,
      message: prefsRes.error,
    });
    return {
      preferences: DEFAULT_USER_PREFERENCES,
      status: 'unavailable',
      error: prefsRes.error,
      code: prefsRes.code ?? null,
    };
  }

  const prefRow = prefsRes.data?.[0];
  return {
    preferences: {
      mode: prefRow?.theme_mode ?? DEFAULT_USER_PREFERENCES.mode,
      accent: prefRow?.accent_color ?? DEFAULT_USER_PREFERENCES.accent,
      notifications: {
        follows: prefRow?.notify_follows ?? true,
        engagement: prefRow?.notify_engagement ?? true,
        teams: prefRow?.notify_teams ?? true,
        college: prefRow?.notify_college ?? true,
        events: prefRow?.notify_events ?? true,
      },
    },
    status: 'loaded',
    error: null,
    code: null,
  };
}

export async function getAuthSessionState(preResolved?: {
  user: SupabaseAuthUser;
  accessToken: string;
}): Promise<AuthSessionState> {
  const active = preResolved ?? (await resolveServerAuthUser());
  if (!active) {
    return { status: 'unauthenticated' };
  }

  const activeUser = active.user;
  const activeToken = active.accessToken;

  const userId = activeUser.id;

  // Start preferences independently so a slow/failing user_preferences query never
  // blocks or fails authentication/profile resolution.
  const prefsPromise: Promise<UserPreferencesLoadResult> = fetchUserPreferencesSafe(
    userId,
    activeToken,
  );

  const [initialProfileRes, privateRes] = await Promise.all([
    supabaseRestRequest<DbProfileJoinedRow[]>(
      `/profiles?id=eq.${encodeURIComponent(userId)}&select=${PROFILE_BASE_SELECT},colleges(id,code,name,short_name,city,state,country,university_id,website_url,logo_url,college_type,description),branches(id,college_id,code,name,short_name,total_semesters),semesters(id,number,label),universities!profiles_university_id_fkey(id,name,short_name)`,
      { accessToken: activeToken, expectedErrorCodes: ['42703', 'PGRST204', 'PGRST200'] },
    ),
    supabaseRestRequest<DbPrivateRow[]>(
      `/student_private_details?user_id=eq.${encodeURIComponent(userId)}&select=user_id,email,contact_number,enrollment_number`,
      { accessToken: activeToken },
    ),
  ]);

  let profileRes = initialProfileRes;

  if (
    profileRes.error &&
    (profileRes.code === '42703' || profileRes.code === 'PGRST204' || profileRes.code === 'PGRST200')
  ) {
    profileRes = await supabaseRestRequest<DbProfileJoinedRow[]>(
      `/profiles?id=eq.${encodeURIComponent(userId)}&select=${PROFILE_BASE_SELECT},colleges(id,code,name,short_name,city,state,country,website_url,logo_url,college_type,description),branches(id,college_id,code,name,short_name,total_semesters),semesters(id,number,label)`,
      { accessToken: activeToken, expectedErrorCodes: ['42703', 'PGRST204'] },
    );
  }

  if (profileRes.error && (profileRes.code === '42703' || profileRes.code === 'PGRST204')) {
    profileRes = await supabaseRestRequest<DbProfileJoinedRow[]>(
      `/profiles?id=eq.${encodeURIComponent(userId)}&select=${PROFILE_LEGACY_SELECT},colleges(id,code,name,short_name,city,state),branches(id,college_id,code,name,short_name,total_semesters),semesters(id,number,label)`,
      { accessToken: activeToken },
    );
  }

  if (process.env.NODE_ENV === 'development' && privateRes.error) {
    console.error(
      `[BTech Corner getAuthSessionState private details error] ${JSON.stringify({
        table: 'student_private_details',
        status: privateRes.status,
        code: privateRes.code ?? null,
        details: privateRes.details ?? null,
        hint: privateRes.hint ?? null,
        message: privateRes.error,
      })}`,
    );
  }

  let row: DbProfileJoinedRow | undefined = profileRes.data?.[0];

  if (profileRes.error) {
    if (process.env.NODE_ENV === 'development') {
      console.error(
        `[BTech Corner getAuthSessionState profile query error] ${JSON.stringify({
          table: 'profiles',
          status: profileRes.status,
          code: profileRes.code ?? null,
          details: profileRes.details ?? null,
          hint: profileRes.hint ?? null,
          message: profileRes.error,
        })}`,
      );
    }

    // If the FK-embedded catalog join fails (e.g., relation permission error before migration
    // is applied), fall back to reading the base profile row and catalog records separately
    // under the user's authenticated JWT so RLS remains strictly enforced.
    let baseRes = await supabaseRestRequest<DbProfileBaseRow[]>(
      `/profiles?id=eq.${encodeURIComponent(userId)}&select=${PROFILE_BASE_SELECT}`,
      { accessToken: activeToken, expectedErrorCodes: ['42703', 'PGRST204'] },
    );
    if (baseRes.error && (baseRes.code === '42703' || baseRes.code === 'PGRST204')) {
      baseRes = await supabaseRestRequest<DbProfileBaseRow[]>(
        `/profiles?id=eq.${encodeURIComponent(userId)}&select=${PROFILE_LEGACY_SELECT}`,
        { accessToken: activeToken },
      );
    }

    if (baseRes.error) {
      console.error(
        `[BTech Corner getAuthSessionState base profile fallback error] ${JSON.stringify({
          table: 'profiles',
          status: baseRes.status,
          code: baseRes.code ?? null,
          details: baseRes.details ?? null,
          hint: baseRes.hint ?? null,
          message: baseRes.error,
        })}`,
      );
      // Do not treat a verified Auth session as logged out when profile lookup fails.
      return {
        status: 'profile_unavailable',
        userId,
        email: activeUser.email ?? '',
        accessToken: activeToken,
        error: baseRes.error,
      };
    }

    const baseRow = baseRes.data?.[0];
    if (baseRow) {
      const [collegeRes, branchRes, semesterRes] = await Promise.all([
        supabaseRestRequest<DbCollegeRow[]>(
          `/colleges?id=eq.${encodeURIComponent(baseRow.college_id)}&select=id,code,name,short_name,city,state`,
          { accessToken: activeToken },
        ),
        supabaseRestRequest<DbBranchRow[]>(
          `/branches?id=eq.${encodeURIComponent(baseRow.branch_id)}&select=id,college_id,code,name,short_name,total_semesters`,
          { accessToken: activeToken },
        ),
        supabaseRestRequest<DbSemesterRow[]>(
          `/semesters?id=eq.${baseRow.semester_id}&select=id,number,label`,
          { accessToken: activeToken },
        ),
      ]);

      if (process.env.NODE_ENV === 'development') {
        for (const [tbl, res] of [
          ['colleges', collegeRes],
          ['branches', branchRes],
          ['semesters', semesterRes],
        ] as const) {
          if (res.error) {
            console.error(
              `[BTech Corner getAuthSessionState fallback catalog error] ${JSON.stringify({
                table: tbl,
                status: res.status,
                code: res.code ?? null,
                details: res.details ?? null,
                hint: res.hint ?? null,
                message: res.error,
              })}`,
            );
          }
        }
      }

      row = {
        ...baseRow,
        colleges: collegeRes.data?.[0] ?? null,
        branches: branchRes.data?.[0] ?? null,
        semesters: semesterRes.data?.[0] ?? null,
      };
    }
  }

  if (!row) {
    const meta = activeUser.user_metadata ?? {};
    const rawName =
      (typeof meta.full_name === 'string' && meta.full_name) ||
      (typeof meta.name === 'string' && meta.name) ||
      (typeof meta.user_name === 'string' && meta.user_name) ||
      '';
    const rawAvatar =
      (typeof meta.avatar_url === 'string' && meta.avatar_url) ||
      (typeof meta.picture === 'string' && meta.picture) ||
      null;

    return {
      status: 'needs_onboarding',
      userId,
      email: activeUser.email ?? '',
      fullName: rawName,
      avatarUrl: rawAvatar,
      provider: activeUser.app_metadata?.provider || 'oauth',
      accessToken: activeToken,
    };
  }

  const autoRestored = await resolveSuspensionExpiryIfNeeded({
    userId,
    isSuspended: row.is_suspended,
    suspendedUntil: row.suspended_until ?? null,
    reason: row.suspension_reason ?? null,
  });

  const resolvedUniversityId = row.university_id ?? row.colleges?.university_id ?? null;
  let resolvedUniversityName: string | null = row.universities?.name
    ? row.universities.short_name && row.universities.short_name !== row.universities.name
      ? `${row.universities.name} (${row.universities.short_name})`
      : row.universities.name
    : null;

  if (!resolvedUniversityName && resolvedUniversityId) {
    const univLookup = await supabaseRestRequest<DbUniversitySummaryRow[]>(
      `/universities?id=eq.${encodeURIComponent(resolvedUniversityId)}&select=id,name,short_name&limit=1`,
      { accessToken: activeToken, expectedErrorCodes: ['42P01', 'PGRST205'] },
    );
    const uRow = univLookup.data?.[0];
    if (uRow?.name) {
      resolvedUniversityName =
        uRow.short_name && uRow.short_name !== uRow.name
          ? `${uRow.name} (${uRow.short_name})`
          : uRow.name;
    }
  }

  const profile: StudentProfile = {
    id: row.id,
    fullName: row.full_name,
    username: row.username ?? null,
    avatarUrl: row.avatar_url,
    coverImageUrl: row.cover_image_url ?? null,
    bio: row.bio,
    collegeId: row.college_id,
    universityId: row.university_id ?? null,
    universityName: resolvedUniversityName,
    collegeNameRaw: row.college_name_raw ?? null,
    collegeVerificationStatus: row.college_verification_status ?? 'verified',
    branchId: row.branch_id,
    semesterId: row.semester_id,
    academicYear: row.academic_year,
    courseType: row.course_type ?? 'B.Tech',
    degreeName: row.degree_name ?? 'Bachelor of Technology',
    departmentName: row.department_name ?? '',
    graduationYear: row.graduation_year ?? null,
    country: row.country ?? 'India',
    stateName: row.state_name ?? null,
    cityName: row.city_name ?? null,
    skills: Array.isArray(row.skills) ? row.skills : [],
    interests: Array.isArray(row.interests) ? row.interests : [],
    role: row.role,
    showCollegePublicly: row.show_college_publicly,
    showBranchPublicly: row.show_branch_publicly,
    showSemesterPublicly: row.show_semester_publicly,
    emailVerified: Boolean(activeUser.email_confirmed_at) || row.email_verified,
    isVerified: Boolean(row.is_verified),
    verifiedMethod: row.verified_method ?? null,
    verifiedAt: row.verified_at ?? null,
    followersCount: row.followers_count ?? 0,
    followingCount: row.following_count ?? 0,
    isSuspended: autoRestored ? false : row.is_suspended,
    suspensionReason: autoRestored ? null : row.suspension_reason ?? null,
    suspendedUntil: autoRestored ? null : row.suspended_until ?? null,
    createdAt: row.created_at,
  };

  const college = resolveCollegeOption(row.college_id, row.colleges);
  const branch = resolveBranchOption(row.branch_id, row.college_id, row.branches);
  const semester = resolveSemesterOption(row.semester_id, row.semesters);

  const privateRow = privateRes.data?.[0];
  const privateDetails: StudentPrivateDetails | null = privateRow
    ? {
      userId: privateRow.user_id,
      email: privateRow.email,
      contactNumber: privateRow.contact_number ?? null,
      enrollmentNumber: privateRow.enrollment_number ?? null,
    }
    : null;

  let budgetTimer: ReturnType<typeof setTimeout> | undefined;
  const prefsOutcome: UserPreferencesLoadResult = await Promise.race([
    prefsPromise,
    new Promise<UserPreferencesLoadResult>((resolve) => {
      budgetTimer = setTimeout(
        () =>
          resolve({
            preferences: DEFAULT_USER_PREFERENCES,
            status: 'unavailable',
            error: 'Preferences request timed out; using defaults.',
            code: 'UND_ERR_CONNECT_TIMEOUT',
          }),
        PREFERENCES_SESSION_WAIT_BUDGET_MS,
      );
    }),
  ]).finally(() => {
    if (budgetTimer) clearTimeout(budgetTimer);
  });

  return {
    status: 'ready',
    context: {
      userId,
      email: activeUser.email ?? privateRow?.email ?? '',
      emailConfirmedAt: activeUser.email_confirmed_at ?? null,
      accessToken: activeToken,
      profile,
      college,
      branch,
      semester,
      privateDetails,
      preferences: prefsOutcome.preferences,
      preferencesStatus: prefsOutcome.status,
      preferencesError: prefsOutcome.error,
    },
  };
}

export async function getAuthenticatedContext(): Promise<AuthenticatedContext | null> {
  const state = await getAuthSessionState();
  return state.status === 'ready' ? state.context : null;
}

interface DbResourceRow {
  id: string;
  title: string;
  description: string;
  subject_name: string;
  download_count: number;
  helpful_count: number;
  created_at: string;
  resource_categories: { name: string } | null;
  semesters: { label: string } | null;
}

interface DbBookmarkRow {
  resources: DbResourceRow | null;
}

interface DbRecentRow {
  resources: DbResourceRow | null;
}

interface DbUploaderStatsRow {
  status: string;
  helpful_count: number;
}

interface DbDiscussionRow {
  id: string;
  title: string;
  body: string;
  reply_count: number;
  is_cross_branch: boolean;
  created_at: string;
}

interface DbAnnouncementRow {
  id: string;
  title: string;
  body: string;
  branch_id: string | null;
  published_at: string;
}

interface DbNotificationRow {
  id: string;
  title: string;
  body: string;
  link_href: string | null;
  is_read: boolean;
  created_at: string;
}

interface DbPeerFlatRow {
  id: string;
  full_name: string;
  avatar_url: string | null;
  bio: string | null;
  semester_id: number;
  show_college_publicly: boolean;
  show_branch_publicly: boolean;
  show_semester_publicly: boolean;
}

function mapResourceRow(row: DbResourceRow): DashboardResourceItem {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? '',
    subjectName: row.subject_name ?? '',
    categoryName: row.resource_categories?.name ?? 'Study Resource',
    semesterLabel: row.semesters?.label ?? '',
    downloadCount: row.download_count ?? 0,
    helpfulCount: row.helpful_count ?? 0,
    createdAt: row.created_at,
  };
}

export async function getStudentDashboardData(
  ctx: AuthenticatedContext,
): Promise<StudentDashboardData> {
  const token = ctx.accessToken;
  const collegeId = encodeURIComponent(ctx.college.id);
  const branchId = encodeURIComponent(ctx.branch.id);
  const userId = encodeURIComponent(ctx.userId);

  function unwrapSettled<T>(
    label: string,
    settled: PromiseSettledResult<SupabaseRestResult<T>>,
  ): SupabaseRestResult<T> {
    if (settled.status === 'fulfilled') return settled.value;
    const msg =
      settled.reason instanceof Error
        ? settled.reason.message
        : `Unexpected failure loading ${label}.`;
    return {
      data: null,
      error: msg,
      code: 'UNEXPECTED_ERROR',
      details: null,
      hint: null,
      status: 500,
    };
  }

  const [
    latestSettled,
    recentSettled,
    bookmarksSettled,
    myUploadsSettled,
    discussionsSettled,
    announcementsSettled,
    notificationsSettled,
    peersSettled,
  ] = await Promise.allSettled([
    supabaseRestRequest<DbResourceRow[]>(
      `/resources?status=eq.approved&college_id=eq.${collegeId}&or=(branch_id.eq.${branchId},is_college_wide.eq.true)&order=created_at.desc&limit=6&select=id,title,description,subject_name,download_count,helpful_count,created_at,resource_categories(name),semesters(label)`,
      { accessToken: token },
    ),
    supabaseRestRequest<DbRecentRow[]>(
      `/recently_viewed_resources?user_id=eq.${userId}&order=viewed_at.desc&limit=5&select=resources(id,title,description,subject_name,download_count,helpful_count,created_at,resource_categories(name),semesters(label))`,
      { accessToken: token },
    ),
    supabaseRestRequest<DbBookmarkRow[]>(
      `/bookmarks?user_id=eq.${userId}&order=created_at.desc&limit=5&select=resources(id,title,description,subject_name,download_count,helpful_count,created_at,resource_categories(name),semesters(label))`,
      { accessToken: token },
    ),
    supabaseRestRequest<DbUploaderStatsRow[]>(
      `/resources?uploader_id=eq.${userId}&select=status,helpful_count`,
      { accessToken: token },
    ),
    supabaseRestRequest<DbDiscussionRow[]>(
      `/discussions?college_id=eq.${collegeId}&or=(branch_id.eq.${branchId},is_cross_branch.eq.true)&order=created_at.desc&limit=5&select=id,title,body,reply_count,is_cross_branch,created_at`,
      { accessToken: token },
    ),
    supabaseRestRequest<DbAnnouncementRow[]>(
      `/announcements?is_published=eq.true&college_id=eq.${collegeId}&or=(branch_id.eq.${branchId},branch_id.is.null)&order=published_at.desc&limit=5&select=id,title,body,branch_id,published_at`,
      { accessToken: token },
    ),
    supabaseRestRequest<DbNotificationRow[]>(
      `/notifications?user_id=eq.${userId}&dismissed_at=is.null&order=created_at.desc&limit=6&select=id,title,body,link_href,is_read,created_at`,
      { accessToken: token },
    ),
    // Read-only STABLE SECURITY DEFINER RPC (safe to retry transiently via retryableRead: true).
    supabaseRestRequest<
      {
        id: string;
        full_name: string;
        username?: string | null;
        avatar_url: string | null;
        bio: string | null;
        college_label: string | null;
        branch_label: string | null;
        semester_label: string | null;
        is_verified?: boolean;
      }[]
    >('/rpc/get_same_branch_peers', {
      method: 'POST',
      accessToken: token,
      retryableRead: true,
      maxRetries: 2,
      timeoutMs: 8_000,
      expectedErrorCodes: ['PGRST202', '42883'],
      body: { p_limit: 24 },
    }),
  ]);

  const latestRes = unwrapSettled('resources', latestSettled);
  const recentRes = unwrapSettled('recently_viewed_resources', recentSettled);
  const bookmarksRes = unwrapSettled('bookmarks', bookmarksSettled);
  const myUploadsRes = unwrapSettled('my_uploads', myUploadsSettled);
  const discussionsRes = unwrapSettled('discussions', discussionsSettled);
  const announcementsRes = unwrapSettled('announcements', announcementsSettled);
  const notificationsRes = unwrapSettled('notifications', notificationsSettled);
  const peersRes = unwrapSettled('peers', peersSettled);

  let branchPeers: PeerStudentSummary[] = [];
  let peersStatus: 'loaded' | 'unavailable' = 'loaded';
  let peersError: string | null = null;
  let peersFallbackRes: SupabaseRestResult<DbPeerFlatRow[]> | null = null;

  if (!peersRes.error && peersRes.data) {
    // Deduplicate strictly by peer UUID while preserving RPC ordering
    const seenIds = new Set<string>();
    for (const peer of peersRes.data) {
      if (!peer.id || seenIds.has(peer.id)) continue;
      seenIds.add(peer.id);
      branchPeers.push({
        id: peer.id,
        fullName: peer.full_name,
        username: peer.username ?? null,
        initials: getUserInitials(peer.full_name),
        avatarUrl: peer.avatar_url ?? null,
        bio: peer.bio ?? '',
        collegeLabel: peer.college_label ?? null,
        branchLabel: peer.branch_label ?? null,
        semesterLabel: peer.semester_label ?? null,
        isVerified: Boolean(peer.is_verified),
      });
    }
  } else if (peersRes.code === 'PGRST202' || peersRes.code === '42883') {
    // Fallback ONLY when migration 0015 RPC does not exist — never bypass RLS with
    // service_role on network timeouts, 401, or 403 errors.
    peersFallbackRes = await supabaseRestRequest<DbPeerFlatRow[]>(
      `/profiles?college_id=eq.${collegeId}&branch_id=eq.${branchId}&id=neq.${userId}&is_suspended=eq.false&order=created_at.desc&limit=24&select=id,full_name,avatar_url,bio,semester_id,show_college_publicly,show_branch_publicly,show_semester_publicly`,
      { useServiceRole: true },
    );
    if (!peersFallbackRes.error && peersFallbackRes.data) {
      branchPeers = peersFallbackRes.data.map((peer) => ({
        id: peer.id,
        fullName: peer.full_name,
        initials: getUserInitials(peer.full_name),
        avatarUrl: peer.avatar_url ?? null,
        bio: peer.bio ?? '',
        collegeLabel: peer.show_college_publicly ? ctx.college.shortName : null,
        branchLabel: peer.show_branch_publicly ? ctx.branch.name : null,
        semesterLabel: peer.show_semester_publicly ? `Semester ${peer.semester_id}` : null,
      }));
    } else {
      peersStatus = 'unavailable';
      peersError = peersFallbackRes.error || 'Peer recommendations are temporarily unavailable.';
    }
  } else {
    peersStatus = 'unavailable';
    peersError =
      peersRes.status === 401 || peersRes.status === 403
        ? 'You do not currently have permission to view branch peer recommendations.'
        : 'Classmate recommendations are temporarily unavailable due to a connection issue.';
  }

  if (process.env.NODE_ENV === 'development') {
    const dashboardResults: { table: string; res: SupabaseRestResult<unknown> }[] = [
      { table: 'resources', res: latestRes },
      { table: 'recently_viewed_resources', res: recentRes },
      { table: 'bookmarks', res: bookmarksRes },
      { table: 'my_uploads', res: myUploadsRes },
      { table: 'discussions', res: discussionsRes },
      { table: 'announcements', res: announcementsRes },
      { table: 'notifications', res: notificationsRes },
      { table: 'peers', res: peersFallbackRes ?? peersRes },
    ];

    for (const { table, res } of dashboardResults) {
      if (res.error) {
        console.warn(
          `[BTech Corner getStudentDashboardData query fallback] ${JSON.stringify({
            table,
            status: res.status,
            code: res.code,
            details: res.details,
            hint: res.hint,
            message: res.error,
          })}`,
        );
      }
    }
  }

  const uploads = myUploadsRes.data ?? [];
  const approvedUploads = uploads.filter((u) => u.status === 'approved');
  const pendingUploads = uploads.filter((u) => u.status === 'pending_review');
  const helpfulVotes = approvedUploads.reduce((sum, item) => sum + (item.helpful_count || 0), 0);

  const latestResources: DashboardResourceItem[] = (latestRes.data ?? []).map(mapResourceRow);
  const recentlyViewed: DashboardResourceItem[] = (recentRes.data ?? [])
    .map((item) => item.resources)
    .filter((r): r is DbResourceRow => Boolean(r))
    .map(mapResourceRow);
  const bookmarks: DashboardResourceItem[] = (bookmarksRes.data ?? [])
    .map((item) => item.resources)
    .filter((r): r is DbResourceRow => Boolean(r))
    .map(mapResourceRow);

  const discussions: DashboardDiscussionItem[] = (discussionsRes.data ?? []).map((d) => ({
    id: d.id,
    title: d.title,
    body: d.body ?? '',
    replyCount: d.reply_count ?? 0,
    isCrossBranch: Boolean(d.is_cross_branch),
    createdAt: d.created_at,
  }));

  const announcements: DashboardAnnouncementItem[] = (announcementsRes.data ?? []).map((a) => ({
    id: a.id,
    title: a.title,
    body: a.body ?? '',
    isCollegeWide: a.branch_id === null,
    publishedAt: a.published_at,
  }));

  const notifications: DashboardNotificationItem[] = (notificationsRes.data ?? []).map((n) => ({
    id: n.id,
    title: n.title,
    body: n.body ?? '',
    linkHref: n.link_href ?? null,
    isRead: Boolean(n.is_read),
    createdAt: n.created_at,
  }));

  return {
    latestResources,
    recentlyViewed,
    bookmarks,
    contributions: {
      approvedCount: approvedUploads.length,
      pendingCount: pendingUploads.length,
      helpfulVotes,
    },
    discussions,
    announcements,
    notifications,
    branchPeers,
    peersStatus,
    peersError,
  };
}
