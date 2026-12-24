import { redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import {
  DEFAULT_REP_PERMISSIONS,
  normalizeRepPermissions,
  REP_PERMISSION_KEYS,
  REP_PERMISSION_LABELS,
  type RepPermissionKey,
  type RepPermissionsMap,
} from '@/lib/college-rep-permissions';
import { isSuperAdminRole } from '@/lib/roles';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthSessionState } from '@/lib/supabase/session';
import type { AuthenticatedContext } from '@/types/auth';

export {
  DEFAULT_REP_PERMISSIONS,
  normalizeRepPermissions,
  REP_PERMISSION_KEYS,
  REP_PERMISSION_LABELS,
  type RepPermissionKey,
  type RepPermissionsMap,
};

export interface ActiveCollegeRepAssignment {
  id: string;
  userId: string;
  collegeId: string;
  collegeName: string;
  collegeShortName: string;
  branchId: string | null;
  branchName: string | null;
  title: string;
  permissions: RepPermissionsMap;
  assignedAt: string;
}

export interface RepAuthContext {
  auth: AuthenticatedContext;
  isSuperAdmin: boolean;
  assignment: ActiveCollegeRepAssignment | null;
  effectiveCollegeId: string;
  effectiveBranchId: string | null;
  permissions: RepPermissionsMap;
}

export interface VerifiedRepBadgeInfo {
  userId: string;
  collegeId: string;
  branchId: string | null;
  title: string;
}

interface RawRepAssignmentRow {
  id: string;
  user_id: string;
  college_id: string;
  branch_id: string | null;
  title: string;
  is_active: boolean;
  permissions?: unknown;
  created_at: string;
  colleges?: { name?: string; short_name?: string } | null;
  branches?: { name?: string } | null;
}

/**
 * Loads the authenticated user's live active College Representative assignment
 * directly from Postgres (never trusts client state or editable profile fields).
 */
export async function getActiveRepAssignment(
  ctx: AuthenticatedContext | null,
): Promise<ActiveCollegeRepAssignment | null> {
  if (!ctx || ctx.profile.isSuspended) return null;

  const res = await supabaseRestRequest<RawRepAssignmentRow[]>(
    `/college_representatives?user_id=eq.${encodeURIComponent(ctx.userId)}&is_active=eq.true&select=id,user_id,college_id,branch_id,title,is_active,permissions,created_at,colleges(name,short_name),branches(name)&limit=1`,
    {
      useServiceRole: isSupabaseAdminConfigured(),
      accessToken: !isSupabaseAdminConfigured() ? ctx.accessToken : undefined,
      expectedErrorCodes: ['42P01', 'PGRST205', '42703', 'PGRST204'],
    },
  );

  const row = res.data?.[0];
  if (!row || !row.is_active) return null;

  return {
    id: row.id,
    userId: row.user_id,
    collegeId: row.college_id,
    collegeName: row.colleges?.name || ctx.college.name,
    collegeShortName: row.colleges?.short_name || ctx.college.shortName,
    branchId: row.branch_id ?? null,
    branchName: row.branches?.name ?? null,
    title: row.title || 'Verified College Representative',
    permissions: normalizeRepPermissions(row.permissions),
    assignedAt: row.created_at,
  };
}

export function hasRepPermission(
  repCtx: RepAuthContext,
  permission: RepPermissionKey,
  targetCollegeId: string | null,
  targetBranchId?: string | null,
): boolean {
  if (repCtx.isSuperAdmin) return true;
  if (!repCtx.assignment || !targetCollegeId) return false;
  if (repCtx.assignment.collegeId !== targetCollegeId) return false;
  if (
    repCtx.assignment.branchId !== null &&
    targetBranchId !== undefined &&
    targetBranchId !== repCtx.assignment.branchId
  ) {
    return false;
  }
  return Boolean(repCtx.permissions[permission]);
}

const ALL_TRUE_PERMISSIONS: RepPermissionsMap = {
  resource_review: true,
  resource_approve: true,
  event_create: true,
  event_manage: true,
  college_content_moderate: true,
  college_announcements: true,
  college_analytics: true,
};

export async function requireCollegeRepPageContext(): Promise<RepAuthContext> {
  const sessionState = await getAuthSessionState();
  if (sessionState.status === 'unauthenticated') {
    redirect('/login?next=%2Frep&reason=auth_required');
  }
  if (sessionState.status === 'profile_unavailable') {
    redirect('/dashboard');
  }
  if (sessionState.status === 'needs_onboarding') {
    redirect('/onboarding');
  }

  const auth = sessionState.context;
  if (auth.profile.isSuspended) {
    redirect('/login?error=suspended');
  }

  const isSuper = isSuperAdminRole(auth.profile.role);
  const assignment = await getActiveRepAssignment(auth);

  if (!isSuper && !assignment) {
    redirect('/dashboard?error=rep_access_denied');
  }

  return {
    auth,
    isSuperAdmin: isSuper,
    assignment,
    effectiveCollegeId: assignment?.collegeId ?? auth.college.id,
    effectiveBranchId: assignment ? assignment.branchId : null,
    permissions: isSuper ? ALL_TRUE_PERMISSIONS : assignment!.permissions,
  };
}

export async function requireCollegeRepApiContext(
  requiredPermission?: RepPermissionKey,
): Promise<{ ok: true; repCtx: RepAuthContext } | { ok: false; response: NextResponse }> {
  const sessionState = await getAuthSessionState();
  if (sessionState.status === 'unauthenticated') {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Sign in to access College Representative controls.', code: 'AUTH_REQUIRED' },
        { status: 401, headers: { 'Cache-Control': 'private, no-store' } },
      ),
    };
  }
  if (sessionState.status === 'profile_unavailable') {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Temporarily unable to verify account profile.' },
        { status: 503, headers: { 'Cache-Control': 'private, no-store' } },
      ),
    };
  }
  if (sessionState.status === 'needs_onboarding') {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Complete profile setup first.' }, { status: 403 }),
    };
  }

  const auth = sessionState.context;
  if (auth.profile.isSuspended) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Account is suspended.' }, { status: 403 }),
    };
  }

  const isSuper = isSuperAdminRole(auth.profile.role);
  const assignment = await getActiveRepAssignment(auth);

  if (!isSuper && !assignment) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Active College Representative privileges required.' },
        { status: 403 },
      ),
    };
  }

  const permissions = isSuper ? ALL_TRUE_PERMISSIONS : assignment!.permissions;
  if (requiredPermission && !isSuper && !permissions[requiredPermission]) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Missing required permission: ${REP_PERMISSION_LABELS[requiredPermission].label}.`,
        },
        { status: 403 },
      ),
    };
  }

  return {
    ok: true,
    repCtx: {
      auth,
      isSuperAdmin: isSuper,
      assignment,
      effectiveCollegeId: assignment?.collegeId ?? auth.college.id,
      effectiveBranchId: assignment ? assignment.branchId : null,
      permissions,
    },
  };
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Batch lookup of active Verified College Representative badges strictly from
 * the database RPC/table (never from user-editable profile fields).
 */
export async function getVerifiedRepBadgeMap(
  userIds: (string | null | undefined)[],
  accessToken?: string,
): Promise<Map<string, VerifiedRepBadgeInfo>> {
  const map = new Map<string, VerifiedRepBadgeInfo>();
  const uniqueIds = Array.from(
    new Set(userIds.filter((id): id is string => Boolean(id && UUID_REGEX.test(id)))),
  );
  if (uniqueIds.length === 0) return map;

  if (isSupabaseAdminConfigured()) {
    const res = await supabaseRestRequest<
      { user_id: string; college_id: string; branch_id: string | null; title: string }[]
    >('/rpc/get_verified_college_rep_badges', {
      method: 'POST',
      useServiceRole: true,
      expectedErrorCodes: ['PGRST202', '42883', '42P01'],
      body: { p_user_ids: uniqueIds },
    });
    for (const row of res.data ?? []) {
      map.set(row.user_id, {
        userId: row.user_id,
        collegeId: row.college_id,
        branchId: row.branch_id ?? null,
        title: row.title || 'Verified College Representative',
      });
    }
    return map;
  }

  if (!accessToken) return map;
  const res = await supabaseRestRequest<
    { user_id: string; college_id: string; branch_id: string | null; title: string }[]
  >('/rpc/get_verified_college_rep_badges', {
    method: 'POST',
    accessToken,
    expectedErrorCodes: ['PGRST202', '42883', '42P01'],
    body: { p_user_ids: uniqueIds },
  });
  for (const row of res.data ?? []) {
    map.set(row.user_id, {
      userId: row.user_id,
      collegeId: row.college_id,
      branchId: row.branch_id ?? null,
      title: row.title || 'Verified College Representative',
    });
  }
  return map;
}
