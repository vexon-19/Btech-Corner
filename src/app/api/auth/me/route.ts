import { NextResponse } from 'next/server';
import { getActiveRepAssignment } from '@/lib/college-reps';
import {
  AUTH_NO_STORE_HEADERS,
  buildSyncedSsrCookies,
  clearAllAuthCookies,
  setSessionCookies,
  shouldUseSecureCookie,
} from '@/lib/supabase/cookies';
import {
  getAuthSessionState,
  getRoleRedirectPath,
  resolveServerAuthUserDetailed,
} from '@/lib/supabase/session';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { resolution, cookies: allCookies, rememberMe } = await resolveServerAuthUserDetailed();
  const secure = shouldUseSecureCookie(request);

  if (resolution.status === 'transient_error') {
    return NextResponse.json(
      { error: 'Temporarily unable to verify session.' },
      { status: 503, headers: AUTH_NO_STORE_HEADERS },
    );
  }

  if (resolution.status !== 'authenticated') {
    const res = NextResponse.json(
      { isAuthenticated: false, needsOnboarding: false },
      { headers: AUTH_NO_STORE_HEADERS },
    );
    if (resolution.status === 'invalid') {
      clearAllAuthCookies(res, allCookies, { secure });
    }
    return res;
  }

  const { user, accessToken, refreshedSession } = resolution.result;

  const attachRefreshedCookies = async (res: NextResponse) => {
    if (!refreshedSession) return res;
    const syncedSsr = await buildSyncedSsrCookies(allCookies, refreshedSession, rememberMe, secure);
    for (const c of syncedSsr) {
      res.cookies.set(c.name, c.value, c.options);
    }
    setSessionCookies(res, refreshedSession, rememberMe, { secure });
    return res;
  };

  const state = await getAuthSessionState({ user, accessToken });
  if (state.status === 'profile_unavailable') {
    const res = NextResponse.json(
      { error: 'Temporarily unable to load academic profile.' },
      { status: 503, headers: AUTH_NO_STORE_HEADERS },
    );
    return attachRefreshedCookies(res);
  }
  if (state.status === 'unauthenticated') {
    const res = NextResponse.json(
      { isAuthenticated: false, needsOnboarding: false },
      { headers: AUTH_NO_STORE_HEADERS },
    );
    return attachRefreshedCookies(res);
  }

  if (state.status === 'needs_onboarding') {
    const res = NextResponse.json(
      {
        isAuthenticated: true,
        needsOnboarding: true,
        user: {
          id: state.userId,
          fullName: state.fullName || state.email,
          email: state.email,
          avatarUrl: state.avatarUrl,
          collegeName: 'Complete Profile Setup',
          collegeShortName: 'Setup Required',
          dashboardPath: '/onboarding',
        },
      },
      { headers: AUTH_NO_STORE_HEADERS },
    );
    return attachRefreshedCookies(res);
  }

  const ctx = state.context;
  const repAssignment = await getActiveRepAssignment(ctx);

  const res = NextResponse.json(
    {
      isAuthenticated: true,
      needsOnboarding: false,
      user: {
        id: ctx.userId,
        fullName: ctx.profile.fullName,
        email: ctx.email,
        avatarUrl: ctx.profile.avatarUrl,
        role: ctx.profile.role,
        isVerifiedSuperAdmin: ctx.profile.role === 'super_admin' && !ctx.profile.isSuspended,
        isCollegeRep: Boolean(repAssignment),
        repCollegeName: repAssignment?.collegeShortName ?? undefined,
        repBranchName: repAssignment?.branchName ?? null,
        dashboardPath: getRoleRedirectPath(ctx.profile.role),
        profilePath: '/profile',
        collegeName: ctx.college.name,
        collegeShortName: ctx.college.shortName,
        branchName: ctx.branch.name,
        semesterLabel: ctx.semester.label,
      },
      preferences: ctx.preferences,
    },
    { headers: AUTH_NO_STORE_HEADERS },
  );
  return attachRefreshedCookies(res);
}
