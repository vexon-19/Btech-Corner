import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminApiContext } from '@/lib/admin-auth';
import { recordAdminAuditLog } from '@/lib/admin-data';
import {
  DEFAULT_REP_PERMISSIONS,
  normalizeRepPermissions,
  REP_PERMISSION_KEYS,
} from '@/lib/college-reps';
import { getSupabaseConfig } from '@/lib/supabase/config';
import { fetchAllSupabaseRows, supabaseRestRequest } from '@/lib/supabase/rest';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store, no-cache, must-revalidate' };

const permissionsSchema = z
  .object({
    resource_review: z.boolean().default(true),
    resource_approve: z.boolean().default(true),
    event_create: z.boolean().default(true),
    event_manage: z.boolean().default(true),
    college_content_moderate: z.boolean().default(false),
    college_announcements: z.boolean().default(true),
    college_analytics: z.boolean().default(true),
  })
  .partial();

const appointSchema = z.object({
  userId: z.string().uuid(),
  collegeId: z.string().uuid(),
  branchId: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(2).max(80).default('Official College Representative'),
  notes: z.string().trim().max(400).optional().default(''),
  permissions: permissionsSchema.optional(),
});

const patchRepSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('update'),
    repId: z.string().uuid(),
    collegeId: z.string().uuid().optional(),
    branchId: z.string().uuid().optional().nullable(),
    title: z.string().trim().min(2).max(80).optional(),
    notes: z.string().trim().max(400).optional(),
    permissions: permissionsSchema.optional(),
    reason: z.string().trim().max(300).optional().default('Permissions updated by Super Admin'),
  }),
  z.object({
    action: z.literal('revoke'),
    repId: z.string().uuid(),
    reason: z.string().trim().min(3, 'Provide a revocation reason.').max(300),
  }),
]);

async function loadAuthEmailMap(): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const cfg = getSupabaseConfig();
  if (!cfg || !cfg.serviceRoleKey) return map;
  try {
    const adminClient = createClient(cfg.url, cfg.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const perPage = 200;
    for (let page = 1; page <= 15; page += 1) {
      const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage });
      if (error || !data?.users?.length) break;
      for (const u of data.users) {
        if (u.id && u.email) map.set(u.id, u.email);
      }
      if (data.users.length < perPage) break;
    }
  } catch {
    // Non-fatal fallback: omit emails if Auth admin endpoint unavailable
  }
  return map;
}

export async function GET(request: Request) {
  const auth = await requireAdminApiContext({ requireSuperAdmin: true });
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get('q') ?? '').trim().toLowerCase();
  const collegeFilter = searchParams.get('collegeId') ?? '';
  const universityFilter = searchParams.get('universityId') ?? '';
  const branchFilter = searchParams.get('branchId') ?? '';
  const branchIdsFilter = (searchParams.get('branchIds') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const roleFilter = searchParams.get('role') ?? '';

  const [repsRes, profilesRes, collegesRes, universitiesRes, branchesRes, auditRes, emailMap] =
    await Promise.all([
      supabaseRestRequest<Record<string, unknown>[]>(
        '/college_representatives?order=is_active.desc,created_at.desc&limit=500&select=id,college_id,branch_id,user_id,title,permissions,notes,is_active,assigned_by,created_at,updated_at,revoked_at,revoked_by,revoke_reason,colleges(id,name,short_name),branches(id,name,short_name),profiles!college_representatives_user_id_fkey(id,full_name,username,role,is_verified,college_name_raw,university_id)',
        { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
      ),
      fetchAllSupabaseRows<{
        id: string;
        full_name: string;
        username: string | null;
        role: string;
        is_verified: boolean;
        is_suspended: boolean;
        college_id: string;
        college_name_raw: string | null;
        university_id: string | null;
        branch_id: string;
        colleges: { id: string; name: string; short_name: string } | null;
        branches: { id: string; name: string; short_name: string } | null;
        universities: { id: string; name: string; short_name: string } | null;
      }>(
        '/profiles?order=created_at.desc&select=id,full_name,username,role,is_verified,is_suspended,college_id,college_name_raw,university_id,branch_id,colleges(id,name,short_name),branches(id,name,short_name),universities(id,name,short_name)',
        { useServiceRole: true, maxPages: 5, expectedErrorCodes: ['42703', 'PGRST204', 'PGRST200'] },
      ),
      fetchAllSupabaseRows<{ id: string; name: string; short_name: string; is_active: boolean }>(
        '/colleges?is_active=eq.true&order=name.asc&select=id,name,short_name,is_active',
        { useServiceRole: true, maxPages: 5 },
      ),
      fetchAllSupabaseRows<{ id: string; name: string; short_name: string }>(
        '/universities?is_active=eq.true&order=name.asc&select=id,name,short_name',
        { useServiceRole: true, maxPages: 5, expectedErrorCodes: ['42P01', 'PGRST205'] },
      ),
      fetchAllSupabaseRows<{ id: string; college_id: string; name: string; short_name: string }>(
        '/branches?is_active=eq.true&order=name.asc&select=id,college_id,name,short_name',
        { useServiceRole: true, maxPages: 5 },
      ),
      supabaseRestRequest<
        {
          id: string;
          actor_id: string | null;
          action: string;
          target_id: string | null;
          reason: string | null;
          metadata: Record<string, unknown> | null;
          created_at: string;
        }[]
      >(
        '/admin_audit_logs?or=(action.like.college_rep.*,action.like.rep.*)&order=created_at.desc&limit=100&select=id,actor_id,action,target_id,reason,metadata,created_at',
        { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
      ),
      loadAuthEmailMap(),
    ]);

  const reps = repsRes.data ?? [];
  const activeRepByUser = new Map<string, string>();
  for (const r of reps) {
    if (r.is_active === true && typeof r.user_id === 'string' && typeof r.id === 'string') {
      activeRepByUser.set(r.user_id, r.id);
    }
  }

  let candidateList = (profilesRes.data ?? []).map((p) => {
    const email = emailMap.get(p.id) ?? null;
    return {
      id: p.id,
      fullName: p.full_name,
      username: p.username ?? null,
      email,
      role: p.role,
      isVerified: Boolean(p.is_verified),
      isSuspended: Boolean(p.is_suspended),
      collegeId: p.college_id,
      collegeName: p.college_name_raw?.trim() || p.colleges?.name || 'Unassigned College',
      collegeShortName: p.colleges?.short_name || p.college_name_raw || 'Campus',
      universityId: p.university_id ?? null,
      universityName: p.universities?.name ?? null,
      branchId: p.branch_id,
      branchName: p.branches?.name || 'Branch',
      activeRepId: activeRepByUser.get(p.id) ?? null,
    };
  });

  if (collegeFilter) candidateList = candidateList.filter((u) => u.collegeId === collegeFilter);
  if (universityFilter) {
    candidateList = candidateList.filter((u) => u.universityId === universityFilter);
  }
  if (branchIdsFilter.length > 0) {
    const allowed = new Set(branchIdsFilter);
    candidateList = candidateList.filter((u) => allowed.has(u.branchId));
  } else if (branchFilter) {
    candidateList = candidateList.filter((u) => u.branchId === branchFilter);
  }
  if (roleFilter) candidateList = candidateList.filter((u) => u.role === roleFilter);
  if (q) {
    candidateList = candidateList.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        (u.username?.toLowerCase().includes(q) ?? false) ||
        (u.email?.toLowerCase().includes(q) ?? false) ||
        u.collegeName.toLowerCase().includes(q),
    );
  }

  return NextResponse.json(
    {
      representatives: reps,
      candidates: candidateList.slice(0, 120),
      colleges: collegesRes.data ?? [],
      universities: universitiesRes.data ?? [],
      branches: branchesRes.data ?? [],
      auditHistory: auditRes.data ?? [],
    },
    { headers: NO_STORE_HEADERS },
  );
}

export async function POST(request: Request) {
  const auth = await requireAdminApiContext({ requireSuperAdmin: true });
  if (!auth.ok) return auth.response;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  const parsed = appointSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Check appointment fields.' },
      { status: 400 },
    );
  }

  const { userId, collegeId, branchId, title, notes, permissions } = parsed.data;
  const cleanBranchId = branchId || null;

  const [profileRes, collegeRes, existingActiveRes] = await Promise.all([
    supabaseRestRequest<{ id: string; full_name: string; username: string | null; is_suspended: boolean }[]>(
      `/profiles?id=eq.${encodeURIComponent(userId)}&select=id,full_name,username,is_suspended&limit=1`,
      { useServiceRole: true },
    ),
    supabaseRestRequest<{ id: string; name: string; short_name: string; is_active: boolean }[]>(
      `/colleges?id=eq.${encodeURIComponent(collegeId)}&select=id,name,short_name,is_active&limit=1`,
      { useServiceRole: true },
    ),
    supabaseRestRequest<{ id: string; college_id: string }[]>(
      `/college_representatives?user_id=eq.${encodeURIComponent(userId)}&is_active=eq.true&select=id,college_id&limit=1`,
      { useServiceRole: true },
    ),
  ]);

  const student = profileRes.data?.[0];
  if (!student) {
    return NextResponse.json({ error: 'Registered student account not found.' }, { status: 404 });
  }
  if (student.is_suspended) {
    return NextResponse.json(
      { error: 'Suspended accounts cannot be appointed as College Representatives.' },
      { status: 400 },
    );
  }

  const college = collegeRes.data?.[0];
  if (!college || !college.is_active) {
    return NextResponse.json({ error: 'Select an active verified college.' }, { status: 400 });
  }

  if (cleanBranchId) {
    const brRes = await supabaseRestRequest<{ id: string; college_id: string }[]>(
      `/branches?id=eq.${encodeURIComponent(cleanBranchId)}&college_id=eq.${encodeURIComponent(collegeId)}&select=id,college_id&limit=1`,
      { useServiceRole: true },
    );
    if (!brRes.data?.[0]) {
      return NextResponse.json(
        { error: 'Selected branch does not belong to the chosen college.' },
        { status: 400 },
      );
    }
  }

  if (existingActiveRes.data?.[0]) {
    return NextResponse.json(
      { error: 'This student already holds an active College Representative assignment. Edit or revoke it first.' },
      { status: 409 },
    );
  }

  const mergedPermissions = {
    ...DEFAULT_REP_PERMISSIONS,
    ...(permissions ?? {}),
  };

  // Reuse existing row for (college_id, user_id) if previously revoked, otherwise insert fresh row
  const priorSameCollege = await supabaseRestRequest<{ id: string }[]>(
    `/college_representatives?college_id=eq.${encodeURIComponent(collegeId)}&user_id=eq.${encodeURIComponent(userId)}&select=id&limit=1`,
    { useServiceRole: true },
  );

  const upsertRes = priorSameCollege.data?.[0]
    ? await supabaseRestRequest<{ id: string }[]>(
        `/college_representatives?id=eq.${encodeURIComponent(priorSameCollege.data[0].id)}&select=id`,
        {
          method: 'PATCH',
          useServiceRole: true,
          prefer: 'return=representation',
          body: {
            branch_id: cleanBranchId,
            title,
            notes: notes || null,
            permissions: mergedPermissions,
            is_active: true,
            assigned_by: auth.ctx.userId,
            revoked_at: null,
            revoked_by: null,
            revoke_reason: null,
            updated_at: new Date().toISOString(),
          },
        },
      )
    : await supabaseRestRequest<{ id: string }[]>('/college_representatives', {
        method: 'POST',
        useServiceRole: true,
        prefer: 'return=representation',
        body: {
          college_id: collegeId,
          branch_id: cleanBranchId,
          user_id: userId,
          title,
          notes: notes || null,
          permissions: mergedPermissions,
          is_active: true,
          assigned_by: auth.ctx.userId,
        },
      });

  if (upsertRes.error || !upsertRes.data?.[0]) {
    return NextResponse.json(
      { error: upsertRes.error || 'Could not appoint College Representative.' },
      { status: 500 },
    );
  }

  const repId = upsertRes.data[0].id;
  const enabledKeys = REP_PERMISSION_KEYS.filter((k) => mergedPermissions[k]);

  await Promise.allSettled([
    recordAdminAuditLog({
      actorId: auth.ctx.userId,
      action: 'college_rep.appointed',
      targetTable: 'college_representatives',
      targetId: repId,
      reason: notes || `Appointed ${student.full_name} for ${college.short_name}`,
      newValue: {
        userId,
        collegeId,
        branchId: cleanBranchId,
        title,
        permissions: mergedPermissions,
      },
      metadata: {
        studentName: student.full_name,
        username: student.username,
        collegeName: college.name,
        enabledPermissions: enabledKeys,
      },
    }),
    supabaseRestRequest('/notifications', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=minimal',
      body: {
        user_id: userId,
        title: 'Appointed as Verified College Representative',
        body: `You have been appointed as ${title} for ${college.short_name}. Your blue verification badge and Rep Dashboard are now active.`,
        link_href: '/rep',
      },
    }),
  ]);

  return NextResponse.json(
    {
      success: true,
      id: repId,
      message: `${student.full_name} appointed as Verified College Representative for ${college.short_name}.`,
    },
    { status: 201 },
  );
}

export async function PATCH(request: Request) {
  const auth = await requireAdminApiContext({ requireSuperAdmin: true });
  if (!auth.ok) return auth.response;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  const parsed = patchRepSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Check representative update payload.' },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const currentRes = await supabaseRestRequest<
    {
      id: string;
      user_id: string;
      college_id: string;
      branch_id: string | null;
      title: string;
      permissions: unknown;
      is_active: boolean;
      profiles: { full_name: string } | null;
      colleges: { short_name: string } | null;
    }[]
  >(
    `/college_representatives?id=eq.${encodeURIComponent(data.repId)}&select=id,user_id,college_id,branch_id,title,permissions,is_active,profiles!college_representatives_user_id_fkey(full_name),colleges(short_name)&limit=1`,
    { useServiceRole: true },
  );
  const current = currentRes.data?.[0];
  if (!current) {
    return NextResponse.json({ error: 'Representative record not found.' }, { status: 404 });
  }

  if (data.action === 'revoke') {
    const revokeRes = await supabaseRestRequest<{ id: string }[]>(
      `/college_representatives?id=eq.${encodeURIComponent(data.repId)}&select=id`,
      {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=representation',
        body: {
          is_active: false,
          revoked_at: new Date().toISOString(),
          revoked_by: auth.ctx.userId,
          revoke_reason: data.reason,
        },
      },
    );
    if (revokeRes.error || !revokeRes.data?.length) {
      return NextResponse.json(
        { error: revokeRes.error || 'Could not revoke representative.' },
        { status: 500 },
      );
    }

    await Promise.allSettled([
      recordAdminAuditLog({
        actorId: auth.ctx.userId,
        action: 'college_rep.revoked',
        targetTable: 'college_representatives',
        targetId: data.repId,
        reason: data.reason,
        previousValue: { isActive: current.is_active, collegeId: current.college_id, branchId: current.branch_id },
        newValue: { isActive: false },
        metadata: {
          studentName: current.profiles?.full_name ?? current.user_id,
          collegeName: current.colleges?.short_name ?? current.college_id,
        },
      }),
      supabaseRestRequest('/notifications', {
        method: 'POST',
        useServiceRole: true,
        prefer: 'return=minimal',
        body: {
          user_id: current.user_id,
          title: 'College Representative Status Updated',
          body: `Your College Representative appointment for ${current.colleges?.short_name ?? 'your college'} has been revoked: ${data.reason}`,
          link_href: '/dashboard',
        },
      }),
    ]);

    return NextResponse.json({ success: true, message: 'Representative appointment revoked and badge removed.' });
  }

  const nextCollegeId = data.collegeId ?? current.college_id;
  const nextBranchId = data.branchId === undefined ? current.branch_id : data.branchId;
  const nextPermissions = data.permissions
    ? { ...normalizeRepPermissions(current.permissions), ...data.permissions }
    : normalizeRepPermissions(current.permissions);

  if (nextBranchId) {
    const brRes = await supabaseRestRequest<{ id: string }[]>(
      `/branches?id=eq.${encodeURIComponent(nextBranchId)}&college_id=eq.${encodeURIComponent(nextCollegeId)}&select=id&limit=1`,
      { useServiceRole: true },
    );
    if (!brRes.data?.[0]) {
      return NextResponse.json(
        { error: 'Assigned branch must belong to the assigned college.' },
        { status: 400 },
      );
    }
  }

  const updateRes = await supabaseRestRequest<{ id: string }[]>(
    `/college_representatives?id=eq.${encodeURIComponent(data.repId)}&select=id`,
    {
      method: 'PATCH',
      useServiceRole: true,
      prefer: 'return=representation',
      body: {
        college_id: nextCollegeId,
        branch_id: nextBranchId,
        title: data.title ?? current.title,
        ...(data.notes !== undefined ? { notes: data.notes || null } : {}),
        permissions: nextPermissions,
        updated_at: new Date().toISOString(),
      },
    },
  );
  if (updateRes.error || !updateRes.data?.length) {
    return NextResponse.json(
      { error: updateRes.error || 'Could not update representative permissions.' },
      { status: 500 },
    );
  }

  await Promise.allSettled([
    recordAdminAuditLog({
      actorId: auth.ctx.userId,
      action: 'college_rep.permissions_updated',
      targetTable: 'college_representatives',
      targetId: data.repId,
      reason: data.reason,
      previousValue: {
        collegeId: current.college_id,
        branchId: current.branch_id,
        permissions: normalizeRepPermissions(current.permissions),
      },
      newValue: {
        collegeId: nextCollegeId,
        branchId: nextBranchId,
        permissions: nextPermissions,
      },
      metadata: {
        studentName: current.profiles?.full_name ?? current.user_id,
      },
    }),
    supabaseRestRequest('/notifications', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=minimal',
      body: {
        user_id: current.user_id,
        title: 'Representative Permissions Updated',
        body: 'Your College Representative scope or permissions were updated by Super Admin.',
        link_href: '/rep',
      },
    }),
  ]);

  return NextResponse.json({ success: true, message: 'Representative permissions updated.' });
}
