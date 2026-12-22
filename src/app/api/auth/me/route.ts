import { NextResponse } from 'next/server';
import { getActiveRepAssignment } from '@/lib/college-reps';
import { AUTH_NO_STORE_HEADERS } from '@/lib/supabase/cookies';
import { getAuthSessionState, getRoleRedirectPath } from '@/lib/supabase/session';

export const dynamic = 'force-dynamic';

export async function GET() {
  const state = await getAuthSessionState();
  if (state.status === 'unauthenticated') {
    return NextResponse.json(
      { isAuthenticated: false, needsOnboarding: false },
      { headers: AUTH_NO_STORE_HEADERS },
    );
  }

  if (state.status === 'needs_onboarding') {
    return NextResponse.json(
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
  }

  const ctx = state.context;
  const repAssignment = await getActiveRepAssignment(ctx);

  return NextResponse.json(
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
}
