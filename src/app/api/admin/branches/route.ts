import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isSuperAdminRole, requireAdminApiContext } from '@/lib/admin-auth';
import { recordAdminAuditLog } from '@/lib/admin-data';
import { fetchAllSupabaseRows, supabaseRestRequest } from '@/lib/supabase/rest';
import type { CollegeBranchMappingItem, MasterBranchItem } from '@/types/admin';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store, no-cache, must-revalidate',
};

const masterBranchCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Branch code must be at least 2 characters.')
    .max(24, 'Branch code cannot exceed 24 characters.')
    .regex(/^[A-Za-z0-9-]+$/, 'Code may contain letters, numbers, and hyphens only.')
    .transform((v) => v.toUpperCase()),
  name: z
    .string()
    .trim()
    .min(3, 'Branch name must be at least 3 characters.')
    .max(140, 'Branch name cannot exceed 140 characters.'),
  shortName: z
    .string()
    .trim()
    .min(2, 'Short name must be at least 2 characters.')
    .max(48, 'Short name cannot exceed 48 characters.'),
  defaultSemesters: z.coerce.number().int().min(1).max(12).default(8),
  displayOrder: z.coerce.number().int().min(0).max(999).default(50),
  isActive: z.boolean().default(true),
  applyToAllColleges: z.boolean().default(false),
});

const masterBranchPatchSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('update_master'),
    id: z.string().uuid('Invalid master branch ID.'),
    code: z
      .string()
      .trim()
      .min(2)
      .max(24)
      .regex(/^[A-Za-z0-9-]+$/, 'Code may contain letters, numbers, and hyphens only.')
      .transform((v) => v.toUpperCase()),
    name: z.string().trim().min(3).max(140),
    shortName: z.string().trim().min(2).max(48),
    defaultSemesters: z.coerce.number().int().min(1).max(12).default(8),
    displayOrder: z.coerce.number().int().min(0).max(999).default(0),
    isActive: z.boolean().default(true),
  }),
  z.object({
    action: z.literal('toggle_master_active'),
    id: z.string().uuid('Invalid master branch ID.'),
    isActive: z.boolean(),
  }),
  z.object({
    action: z.literal('set_college_availability'),
    masterBranchId: z.string().uuid('Invalid master branch ID.'),
    collegeId: z.string().uuid('Invalid college ID.'),
    isAvailable: z.boolean(),
  }),
  z.object({
    action: z.literal('bulk_set_availability'),
    masterBranchId: z.string().uuid('Invalid master branch ID.'),
    collegeIds: z.array(z.string().uuid()).min(1).max(500),
    isAvailable: z.boolean(),
  }),
]);

interface RawMasterBranch {
  id: string;
  code: string;
  name: string;
  short_name: string;
  default_semesters: number;
  is_active: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
}

interface RawCollege {
  id: string;
  code: string;
  name: string;
  short_name: string;
  city: string;
  state: string;
  is_active: boolean;
}

interface RawBranchMapping {
  id: string;
  college_id: string;
  master_branch_id: string;
  code: string;
  name: string;
  short_name: string;
  total_semesters: number;
  is_active: boolean;
}

export async function GET() {
  const guard = await requireAdminApiContext();
  if (!guard.ok) return guard.response;

  const [mastersRes, collegesRes, mappingsRes, profilesRes, resourcesRes] = await Promise.all([
    supabaseRestRequest<RawMasterBranch[]>(
      '/master_branches?order=display_order.asc,name.asc&select=id,code,name,short_name,default_semesters,is_active,display_order,created_at,updated_at',
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    fetchAllSupabaseRows<RawCollege>(
      '/colleges?order=name.asc&select=id,code,name,short_name,city,state,is_active',
      { useServiceRole: true, maxPages: 5 },
    ),
    fetchAllSupabaseRows<RawBranchMapping>(
      '/branches?order=display_order.asc,name.asc&select=id,college_id,master_branch_id,code,name,short_name,total_semesters,is_active',
      { useServiceRole: true, maxPages: 10, expectedErrorCodes: ['42703', 'PGRST204'] },
    ),
    fetchAllSupabaseRows<{ id: string; branch_id: string | null }>(
      '/profiles?select=id,branch_id',
      { useServiceRole: true, maxPages: 10 },
    ),
    fetchAllSupabaseRows<{ id: string; branch_id: string | null }>(
      '/resources?select=id,branch_id',
      { useServiceRole: true, maxPages: 10 },
    ),
  ]);

  if (mastersRes.error && (mastersRes.code === '42P01' || mastersRes.code === 'PGRST205')) {
    return NextResponse.json(
      {
        error:
          'Master branch catalog migration 0029_centralized_master_branches.sql has not been applied yet.',
        migrationMissing: true,
        masterBranches: [],
        colleges: collegesRes.data ?? [],
        mappings: [],
        isSuperAdmin: isSuperAdminRole(guard.ctx.profile.role),
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  if (mastersRes.error || mappingsRes.error || collegesRes.error) {
    return NextResponse.json(
      {
        error:
          mastersRes.error || mappingsRes.error || collegesRes.error || 'Could not load branches.',
      },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }

  const studentsByBranchId = new Map<string, number>();
  for (const p of profilesRes.data ?? []) {
    if (!p.branch_id) continue;
    studentsByBranchId.set(p.branch_id, (studentsByBranchId.get(p.branch_id) ?? 0) + 1);
  }

  const resourcesByBranchId = new Map<string, number>();
  for (const r of resourcesRes.data ?? []) {
    if (!r.branch_id) continue;
    resourcesByBranchId.set(r.branch_id, (resourcesByBranchId.get(r.branch_id) ?? 0) + 1);
  }

  const mappings: CollegeBranchMappingItem[] = (mappingsRes.data ?? []).map((m) => ({
    id: m.id,
    collegeId: m.college_id,
    masterBranchId: m.master_branch_id,
    code: m.code,
    name: m.name,
    shortName: m.short_name,
    totalSemesters: m.total_semesters,
    isActive: m.is_active,
    studentsCount: studentsByBranchId.get(m.id) ?? 0,
    resourcesCount: resourcesByBranchId.get(m.id) ?? 0,
  }));

  const statsByMaster = new Map<
    string,
    { total: number; active: number; students: number; resources: number }
  >();
  for (const m of mappings) {
    const cur = statsByMaster.get(m.masterBranchId) ?? {
      total: 0,
      active: 0,
      students: 0,
      resources: 0,
    };
    cur.total += 1;
    if (m.isActive) cur.active += 1;
    cur.students += m.studentsCount;
    cur.resources += m.resourcesCount;
    statsByMaster.set(m.masterBranchId, cur);
  }

  const masterBranches: MasterBranchItem[] = (mastersRes.data ?? []).map((mb) => {
    const stat = statsByMaster.get(mb.id) ?? {
      total: 0,
      active: 0,
      students: 0,
      resources: 0,
    };
    return {
      id: mb.id,
      code: mb.code,
      name: mb.name,
      shortName: mb.short_name,
      defaultSemesters: mb.default_semesters,
      isActive: mb.is_active,
      displayOrder: mb.display_order,
      collegeCount: stat.total,
      activeCollegeCount: stat.active,
      studentsCount: stat.students,
      resourcesCount: stat.resources,
      createdAt: mb.created_at,
      updatedAt: mb.updated_at,
    };
  });

  return NextResponse.json(
    {
      masterBranches,
      colleges: collegesRes.data ?? [],
      mappings,
      totalMappings: mappings.length,
      isSuperAdmin: isSuperAdminRole(guard.ctx.profile.role),
      migrationMissing: false,
    },
    { headers: NO_STORE_HEADERS },
  );
}

export async function POST(request: Request) {
  const guard = await requireAdminApiContext({ requireSuperAdmin: true });
  if (!guard.ok) return guard.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = masterBranchCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Check branch details.' },
      { status: 400 },
    );
  }

  const d = parsed.data;

  // Explicit duplicate check before insert for clean user-facing error message
  const existingRes = await supabaseRestRequest<RawMasterBranch[]>(
    `/master_branches?or=(code.ilike.${encodeURIComponent(d.code)},name.ilike.${encodeURIComponent(d.name)})&select=id,code,name&limit=1`,
    { useServiceRole: true },
  );
  if (existingRes.data && existingRes.data.length > 0) {
    return NextResponse.json(
      {
        error: `Duplicate branch detected: "${existingRes.data[0].name}" (${existingRes.data[0].code}) already exists in the master catalog.`,
      },
      { status: 409 },
    );
  }

  const insertRes = await supabaseRestRequest<RawMasterBranch[]>('/master_branches', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=representation',
    expectedErrorCodes: ['23505'],
    body: {
      code: d.code,
      name: d.name,
      short_name: d.shortName,
      default_semesters: d.defaultSemesters,
      display_order: d.displayOrder,
      is_active: d.isActive,
    },
  });

  if (insertRes.code === '23505') {
    return NextResponse.json(
      { error: 'A branch with this code or name already exists in the master catalog.' },
      { status: 409 },
    );
  }
  if (insertRes.error || !insertRes.data?.[0]) {
    return NextResponse.json(
      { error: insertRes.error || 'Could not create master branch.' },
      { status: 500 },
    );
  }

  const created = insertRes.data[0];

  if (d.applyToAllColleges) {
    const collegesRes = await fetchAllSupabaseRows<{ id: string }>(
      '/colleges?is_active=eq.true&select=id',
      { useServiceRole: true, maxPages: 5 },
    );
    const collegeIds = (collegesRes.data ?? []).map((c) => c.id);
    const CHUNK = 50;
    for (let i = 0; i < collegeIds.length; i += CHUNK) {
      const slice = collegeIds.slice(i, i + CHUNK);
      await supabaseRestRequest('/branches', {
        method: 'POST',
        useServiceRole: true,
        prefer: 'resolution=ignore-duplicates,return=minimal',
        body: slice.map((collegeId) => ({
          college_id: collegeId,
          master_branch_id: created.id,
          code: created.code,
          name: created.name,
          short_name: created.short_name,
          total_semesters: created.default_semesters,
          display_order: created.display_order,
          is_active: created.is_active,
        })),
      });
    }
  }

  await recordAdminAuditLog({
    actorId: guard.ctx.userId,
    action: 'master_branch.created',
    targetTable: 'master_branches',
    targetId: created.id,
    reason: `Added master branch ${created.code} — ${created.name}${d.applyToAllColleges ? ' (enabled across all active colleges)' : ''}`,
    newValue: {
      code: created.code,
      name: created.name,
      shortName: created.short_name,
      defaultSemesters: created.default_semesters,
      applyToAllColleges: d.applyToAllColleges,
    },
  });

  return NextResponse.json(
    { success: true, id: created.id, message: `${created.name} added to master catalog.` },
    { status: 201 },
  );
}

export async function PATCH(request: Request) {
  const guard = await requireAdminApiContext({ requireSuperAdmin: true });
  if (!guard.ok) return guard.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = masterBranchPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid branch update payload.' },
      { status: 400 },
    );
  }

  const d = parsed.data;

  if (d.action === 'toggle_master_active') {
    const updateRes = await supabaseRestRequest<RawMasterBranch[]>(
      `/master_branches?id=eq.${encodeURIComponent(d.id)}&select=id,code,name,short_name,is_active`,
      {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=representation',
        body: { is_active: d.isActive },
      },
    );
    if (updateRes.error || !updateRes.data?.[0]) {
      return NextResponse.json(
        { error: updateRes.error || 'Master branch not found.' },
        { status: updateRes.error ? 500 : 404 },
      );
    }

    await recordAdminAuditLog({
      actorId: guard.ctx.userId,
      action: d.isActive ? 'master_branch.activated' : 'master_branch.deactivated',
      targetTable: 'master_branches',
      targetId: d.id,
      reason: `${d.isActive ? 'Activated' : 'Deactivated'} ${updateRes.data[0].code} — ${updateRes.data[0].name}`,
      newValue: { is_active: d.isActive },
    });

    return NextResponse.json({
      success: true,
      message: `${updateRes.data[0].short_name || updateRes.data[0].name} ${d.isActive ? 'activated' : 'deactivated'}.`,
    });
  }

  if (d.action === 'update_master') {
    const dupRes = await supabaseRestRequest<RawMasterBranch[]>(
      `/master_branches?id=neq.${encodeURIComponent(d.id)}&or=(code.ilike.${encodeURIComponent(d.code)},name.ilike.${encodeURIComponent(d.name)})&select=id,code,name&limit=1`,
      { useServiceRole: true },
    );
    if (dupRes.data && dupRes.data.length > 0) {
      return NextResponse.json(
        {
          error: `Another master branch already uses "${dupRes.data[0].name}" (${dupRes.data[0].code}).`,
        },
        { status: 409 },
      );
    }

    const updateRes = await supabaseRestRequest<RawMasterBranch[]>(
      `/master_branches?id=eq.${encodeURIComponent(d.id)}&select=id,code,name,short_name,default_semesters,is_active,display_order`,
      {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=representation',
        expectedErrorCodes: ['23505'],
        body: {
          code: d.code,
          name: d.name,
          short_name: d.shortName,
          default_semesters: d.defaultSemesters,
          display_order: d.displayOrder,
          is_active: d.isActive,
        },
      },
    );

    if (updateRes.code === '23505') {
      return NextResponse.json(
        { error: 'A branch with this code or name already exists.' },
        { status: 409 },
      );
    }
    if (updateRes.error || !updateRes.data?.[0]) {
      return NextResponse.json(
        { error: updateRes.error || 'Master branch not found.' },
        { status: updateRes.error ? 500 : 404 },
      );
    }

    // Keep linked college-branch metadata synced safely (never changes IDs or FKs)
    const syncRes = await supabaseRestRequest(
      `/branches?master_branch_id=eq.${encodeURIComponent(d.id)}`,
      {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=minimal',
        expectedErrorCodes: ['23505'],
        body: {
          name: d.name,
          short_name: d.shortName,
          total_semesters: d.defaultSemesters,
          display_order: d.displayOrder,
        },
      },
    );

    await recordAdminAuditLog({
      actorId: guard.ctx.userId,
      action: 'master_branch.updated',
      targetTable: 'master_branches',
      targetId: d.id,
      reason: `Updated master branch ${d.code} — ${d.name}`,
      newValue: {
        code: d.code,
        name: d.name,
        shortName: d.shortName,
        defaultSemesters: d.defaultSemesters,
        isActive: d.isActive,
        displayOrder: d.displayOrder,
        syncedMappingsWarning: syncRes.error ?? null,
      },
    });

    return NextResponse.json({
      success: true,
      message: `${d.name} updated across catalog.`,
    });
  }

  // College availability toggles (single or bulk) — NEVER deletes `branches` rows
  const masterRes = await supabaseRestRequest<RawMasterBranch[]>(
    `/master_branches?id=eq.${encodeURIComponent(d.masterBranchId)}&select=id,code,name,short_name,default_semesters,display_order&limit=1`,
    { useServiceRole: true },
  );
  const master = masterRes.data?.[0];
  if (masterRes.error || !master) {
    return NextResponse.json(
      { error: masterRes.error || 'Master branch not found.' },
      { status: masterRes.error ? 500 : 404 },
    );
  }

  if (d.action === 'set_college_availability') {
    const existingMapRes = await supabaseRestRequest<{ id: string; is_active: boolean }[]>(
      `/branches?college_id=eq.${encodeURIComponent(d.collegeId)}&master_branch_id=eq.${encodeURIComponent(d.masterBranchId)}&select=id,is_active&limit=1`,
      { useServiceRole: true },
    );
    const existing = existingMapRes.data?.[0];

    if (existing) {
      const patchRes = await supabaseRestRequest(
        `/branches?id=eq.${encodeURIComponent(existing.id)}`,
        {
          method: 'PATCH',
          useServiceRole: true,
          prefer: 'return=minimal',
          body: { is_active: d.isAvailable },
        },
      );
      if (patchRes.error) {
        return NextResponse.json({ error: patchRes.error }, { status: 500 });
      }
    } else if (d.isAvailable) {
      const insertMap = await supabaseRestRequest('/branches', {
        method: 'POST',
        useServiceRole: true,
        prefer: 'return=minimal',
        expectedErrorCodes: ['23505'],
        body: {
          college_id: d.collegeId,
          master_branch_id: master.id,
          code: master.code,
          name: master.name,
          short_name: master.short_name,
          total_semesters: master.default_semesters,
          display_order: master.display_order,
          is_active: true,
        },
      });
      if (insertMap.error && insertMap.code !== '23505') {
        return NextResponse.json({ error: insertMap.error }, { status: 500 });
      }
    }

    await recordAdminAuditLog({
      actorId: guard.ctx.userId,
      action: d.isAvailable
        ? 'branch_availability.enabled'
        : 'branch_availability.disabled',
      targetTable: 'branches',
      targetId: existing?.id ?? null,
      reason: `${d.isAvailable ? 'Enabled' : 'Disabled'} ${master.code} for college ${d.collegeId}`,
      newValue: {
        masterBranchId: d.masterBranchId,
        collegeId: d.collegeId,
        isAvailable: d.isAvailable,
      },
    });

    return NextResponse.json({
      success: true,
      message: `${master.short_name} ${d.isAvailable ? 'enabled' : 'disabled'} for this college.`,
    });
  }

  // bulk_set_availability
  const existingBulkRes = await fetchAllSupabaseRows<{
    id: string;
    college_id: string;
    is_active: boolean;
  }>(
    `/branches?master_branch_id=eq.${encodeURIComponent(d.masterBranchId)}&select=id,college_id,is_active`,
    { useServiceRole: true, maxPages: 10 },
  );
  if (existingBulkRes.error) {
    return NextResponse.json({ error: existingBulkRes.error }, { status: 500 });
  }

  const existingByCollege = new Map(
    (existingBulkRes.data ?? []).map((r) => [r.college_id, r]),
  );

  const idsToUpdate: string[] = [];
  const collegesToInsert: string[] = [];
  for (const cid of d.collegeIds) {
    const existing = existingByCollege.get(cid);
    if (existing) {
      if (existing.is_active !== d.isAvailable) idsToUpdate.push(existing.id);
    } else if (d.isAvailable) {
      collegesToInsert.push(cid);
    }
  }

  const CHUNK = 50;
  for (let i = 0; i < idsToUpdate.length; i += CHUNK) {
    const slice = idsToUpdate.slice(i, i + CHUNK);
    const patchRes = await supabaseRestRequest(
      `/branches?id=in.(${slice.map((id) => encodeURIComponent(id)).join(',')})`,
      {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=minimal',
        body: { is_active: d.isAvailable },
      },
    );
    if (patchRes.error) {
      return NextResponse.json({ error: patchRes.error }, { status: 500 });
    }
  }

  for (let i = 0; i < collegesToInsert.length; i += CHUNK) {
    const slice = collegesToInsert.slice(i, i + CHUNK);
    const insertRes = await supabaseRestRequest('/branches', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'resolution=ignore-duplicates,return=minimal',
      body: slice.map((collegeId) => ({
        college_id: collegeId,
        master_branch_id: master.id,
        code: master.code,
        name: master.name,
        short_name: master.short_name,
        total_semesters: master.default_semesters,
        display_order: master.display_order,
        is_active: true,
      })),
    });
    if (insertRes.error) {
      return NextResponse.json({ error: insertRes.error }, { status: 500 });
    }
  }

  await recordAdminAuditLog({
    actorId: guard.ctx.userId,
    action: d.isAvailable
      ? 'branch_availability.bulk_enabled'
      : 'branch_availability.bulk_disabled',
    targetTable: 'branches',
    targetId: master.id,
    reason: `${d.isAvailable ? 'Enabled' : 'Disabled'} ${master.code} across ${d.collegeIds.length} colleges`,
    newValue: {
      masterBranchId: master.id,
      updatedCount: idsToUpdate.length,
      insertedCount: collegesToInsert.length,
      isAvailable: d.isAvailable,
    },
  });

  return NextResponse.json({
    success: true,
    updatedCount: idsToUpdate.length,
    insertedCount: collegesToInsert.length,
    message: `${master.short_name} ${d.isAvailable ? 'enabled' : 'disabled'} for ${d.collegeIds.length} college${d.collegeIds.length === 1 ? '' : 's'}.`,
  });
}
