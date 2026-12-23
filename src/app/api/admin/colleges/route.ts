import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isSuperAdminRole, requireAdminApiContext } from '@/lib/admin-auth';
import { recordAdminAuditLog } from '@/lib/admin-data';
import { fetchAllSupabaseRows, supabaseRestRequest } from '@/lib/supabase/rest';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store, no-cache, must-revalidate' };

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function safeHttpUrl(raw: string | undefined): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

const createCollegeSchema = z.object({
  code: z.string().trim().min(2).max(24).transform((v) => v.toUpperCase()),
  name: z.string().trim().min(3).max(160),
  shortName: z.string().trim().min(2).max(60),
  state: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80),
  collegeType: z.string().trim().max(60).optional().default('Engineering Institute'),
  websiteUrl: z.string().trim().max(300).optional().default(''),
  logoUrl: z.string().trim().max(300).optional().default(''),
  description: z.string().trim().max(1000).optional().default(''),
});

export async function GET() {
  const guard = await requireAdminApiContext();
  if (!guard.ok) return guard.response;

  const [collegesRes, requestsRes, repsRes] = await Promise.all([
    fetchAllSupabaseRows<Record<string, unknown>>(
      '/colleges?order=name.asc&select=id,code,name,short_name,city,state,college_type,website_url,logo_url,approval_status,is_active,merged_into_id',
      { useServiceRole: true, maxPages: 5, expectedErrorCodes: ['42703', 'PGRST204'] },
    ),
    supabaseRestRequest<Record<string, unknown>[]>(
      '/college_requests?order=created_at.desc&limit=200&select=*',
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<Record<string, unknown>[]>(
      '/college_representatives?is_active=eq.true&order=created_at.desc&limit=200&select=id,college_id,branch_id,user_id,title,is_active,created_at,colleges(short_name),branches(name),profiles!college_representatives_user_id_fkey(full_name,username)',
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205', '42703', 'PGRST200'] },
    ),
  ]);

  let colleges = collegesRes.data ?? [];
  if (collegesRes.error) {
    const legacy = await fetchAllSupabaseRows<Record<string, unknown>>(
      '/colleges?order=name.asc&select=id,code,name,short_name,city,state,is_active',
      { useServiceRole: true, maxPages: 5 },
    );
    if (legacy.error) {
      return NextResponse.json(
        { error: legacy.error || 'Could not load college directory.' },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }
    colleges = legacy.data ?? [];
  }

  const schemaMissing = Boolean(
    requestsRes.error && (requestsRes.code === '42P01' || requestsRes.code === 'PGRST205'),
  );

  return NextResponse.json(
    {
      colleges,
      requests: requestsRes.data ?? [],
      representatives: repsRes.error ? [] : (repsRes.data ?? []),
      isSuperAdmin: isSuperAdminRole(guard.ctx.profile.role),
      schemaMissing,
      requestsError: !schemaMissing && requestsRes.error ? requestsRes.error : null,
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

  const parsed = createCollegeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Check college fields.' },
      { status: 400 },
    );
  }

  const d = parsed.data;
  const safeWebsite = d.websiteUrl ? safeHttpUrl(d.websiteUrl) : null;
  const safeLogo = d.logoUrl ? safeHttpUrl(d.logoUrl) : null;
  if (d.websiteUrl && !safeWebsite) {
    return NextResponse.json(
      { error: 'Website URL must start with http:// or https://.' },
      { status: 400 },
    );
  }
  if (d.logoUrl && !safeLogo) {
    return NextResponse.json(
      { error: 'Logo URL must start with http:// or https://.' },
      { status: 400 },
    );
  }

  const insert = await supabaseRestRequest<{ id: string }[]>('/colleges', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=representation',
    expectedErrorCodes: ['42703', 'PGRST204'],
    body: {
      code: d.code,
      name: d.name,
      short_name: d.shortName,
      state: d.state,
      city: d.city,
      college_type: d.collegeType,
      website_url: safeWebsite,
      logo_url: safeLogo,
      description: d.description,
      approval_status: 'approved',
      is_active: true,
    },
  });

  if (insert.error || !insert.data?.[0]) {
    return NextResponse.json(
      { error: insert.error || 'Could not add college (code or name may already exist).' },
      { status: 409 },
    );
  }

  await recordAdminAuditLog({
    actorId: guard.ctx.userId,
    action: 'college.create',
    targetTable: 'colleges',
    targetId: insert.data[0].id,
    reason: `Added college ${d.name} (${d.city}, ${d.state})`,
    newValue: { code: d.code, name: d.name },
  });

  return NextResponse.json({ success: true, id: insert.data[0].id }, { status: 201 });
}

export async function PATCH(request: Request) {
  const guard = await requireAdminApiContext();
  if (!guard.ok) return guard.response;

  let body: {
    action?:
      | 'approve_request'
      | 'reject_request'
      | 'merge_colleges'
      | 'update_college'
      | 'assign_rep'
      | 'revoke_rep';
    requestId?: string;
    reviewNote?: string;
    sourceCollegeId?: string;
    targetCollegeId?: string;
    collegeId?: string;
    branchId?: string | null;
    logoUrl?: string;
    websiteUrl?: string;
    isActive?: boolean;
    repUserId?: string;
    repId?: string;
    repTitle?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const isSuper = isSuperAdminRole(guard.ctx.profile.role);

  if (
    (body.action === 'merge_colleges' ||
      body.action === 'update_college' ||
      body.action === 'assign_rep' ||
      body.action === 'revoke_rep') &&
    !isSuper
  ) {
    return NextResponse.json(
      { error: 'Super Admin privileges required for this college governance action.' },
      { status: 403 },
    );
  }

  if (body.action === 'approve_request' && body.requestId) {
    if (!UUID_REGEX.test(body.requestId)) {
      return NextResponse.json({ error: 'Invalid request ID.' }, { status: 400 });
    }
    const reqRes = await supabaseRestRequest<
      {
        id: string;
        college_name: string;
        short_name: string;
        state: string;
        city: string;
        college_type: string;
        website_url: string | null;
        status: string;
      }[]
    >(`/college_requests?id=eq.${encodeURIComponent(body.requestId)}&limit=1`, {
      useServiceRole: true,
    });
    const reqRow = reqRes.data?.[0];
    if (reqRes.error) {
      return NextResponse.json({ error: reqRes.error }, { status: 500 });
    }
    if (!reqRow) return NextResponse.json({ error: 'Request not found.' }, { status: 404 });
    if (reqRow.status !== 'pending') {
      return NextResponse.json(
        { error: `Request was already ${reqRow.status}.` },
        { status: 409 },
      );
    }

    const code = `${reqRow.short_name.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8) || 'COL'}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
    const colInsert = await supabaseRestRequest<{ id: string }[]>('/colleges', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=representation',
      body: {
        code,
        name: reqRow.college_name,
        short_name: reqRow.short_name || reqRow.college_name.slice(0, 48),
        state: reqRow.state,
        city: reqRow.city,
        college_type: reqRow.college_type || 'Engineering Institute',
        website_url: safeHttpUrl(reqRow.website_url ?? undefined),
        approval_status: 'approved',
        is_active: true,
      },
    });
    if (colInsert.error || !colInsert.data?.[0]) {
      return NextResponse.json(
        { error: colInsert.error || 'Could not approve college.' },
        { status: 409 },
      );
    }
    const newCollegeId = colInsert.data[0].id;

    // Seed all active master engineering branches so students can register immediately
    const masterBranchesRes = await supabaseRestRequest<
      {
        id: string;
        code: string;
        name: string;
        short_name: string;
        default_semesters: number;
        display_order: number;
      }[]
    >(
      '/master_branches?is_active=eq.true&order=display_order.asc,name.asc&select=id,code,name,short_name,default_semesters,display_order',
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    );

    const branchRowsToSeed =
      masterBranchesRes.data && masterBranchesRes.data.length > 0
        ? masterBranchesRes.data.map((mb) => ({
            college_id: newCollegeId,
            master_branch_id: mb.id,
            code: mb.code,
            name: mb.name,
            short_name: mb.short_name,
            total_semesters: mb.default_semesters,
            display_order: mb.display_order,
            is_active: true,
          }))
        : [
            { college_id: newCollegeId, code: 'CSE', name: 'Computer Science & Engineering', short_name: 'CSE', total_semesters: 8, display_order: 1, is_active: true },
            { college_id: newCollegeId, code: 'IT', name: 'Information Technology', short_name: 'IT', total_semesters: 8, display_order: 2, is_active: true },
            { college_id: newCollegeId, code: 'ECE', name: 'Electronics & Communication', short_name: 'ECE', total_semesters: 8, display_order: 3, is_active: true },
            { college_id: newCollegeId, code: 'EE', name: 'Electrical Engineering', short_name: 'EE', total_semesters: 8, display_order: 4, is_active: true },
            { college_id: newCollegeId, code: 'ME', name: 'Mechanical Engineering', short_name: 'ME', total_semesters: 8, display_order: 5, is_active: true },
            { college_id: newCollegeId, code: 'CE', name: 'Civil Engineering', short_name: 'CE', total_semesters: 8, display_order: 6, is_active: true },
            { college_id: newCollegeId, code: 'CSE-AIML', name: 'CSE (AI & Machine Learning)', short_name: 'CSE AI & ML', total_semesters: 8, display_order: 7, is_active: true },
            { college_id: newCollegeId, code: 'CSE-CYB', name: 'CSE (Cybersecurity)', short_name: 'CSE Cybersecurity', total_semesters: 8, display_order: 8, is_active: true },
            { college_id: newCollegeId, code: 'CSE-DS', name: 'CSE (Data Science)', short_name: 'CSE Data Science', total_semesters: 8, display_order: 9, is_active: true },
            { college_id: newCollegeId, code: 'CHE', name: 'Chemical Engineering', short_name: 'Chemical', total_semesters: 8, display_order: 10, is_active: true },
          ];

    const branchRes = await supabaseRestRequest('/branches', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=minimal',
      body: branchRowsToSeed,
    });
    if (branchRes.error) {
      return NextResponse.json(
        { error: `College created, but default branch seeding failed: ${branchRes.error}` },
        { status: 500 },
      );
    }

    const reqPatch = await supabaseRestRequest<{ id: string }[]>(
      `/college_requests?id=eq.${encodeURIComponent(body.requestId)}&select=id`,
      {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=representation',
        body: {
          status: 'approved',
          reviewed_by: guard.ctx.userId,
          review_note: body.reviewNote?.trim() || 'Approved and added to directory.',
          created_college_id: newCollegeId,
          reviewed_at: new Date().toISOString(),
        },
      },
    );
    if (reqPatch.error || !reqPatch.data?.length) {
      return NextResponse.json(
        { error: reqPatch.error || 'Could not update college request status.' },
        { status: 500 },
      );
    }

    await recordAdminAuditLog({
      actorId: guard.ctx.userId,
      action: 'college_request.approve',
      targetTable: 'colleges',
      targetId: newCollegeId,
      reason: `Approved request ${body.requestId} (${reqRow.college_name})`,
    });
    return NextResponse.json({ success: true, collegeId: newCollegeId });
  }

  if (body.action === 'reject_request' && body.requestId) {
    if (!UUID_REGEX.test(body.requestId)) {
      return NextResponse.json({ error: 'Invalid request ID.' }, { status: 400 });
    }
    const reqPatch = await supabaseRestRequest<{ id: string }[]>(
      `/college_requests?id=eq.${encodeURIComponent(body.requestId)}&select=id`,
      {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=representation',
        body: {
          status: 'rejected',
          reviewed_by: guard.ctx.userId,
          review_note: body.reviewNote?.trim() || 'Rejected by admin.',
          reviewed_at: new Date().toISOString(),
        },
      },
    );
    if (reqPatch.error || !reqPatch.data?.length) {
      return NextResponse.json(
        { error: reqPatch.error || 'College request could not be rejected.' },
        { status: reqPatch.error ? 500 : 404 },
      );
    }
    await recordAdminAuditLog({
      actorId: guard.ctx.userId,
      action: 'college_request.reject',
      targetTable: 'college_requests',
      targetId: body.requestId,
      reason: body.reviewNote?.trim() || 'Rejected by admin.',
    });
    return NextResponse.json({ success: true });
  }

  if (
    body.action === 'merge_colleges' &&
    body.sourceCollegeId &&
    body.targetCollegeId &&
    body.sourceCollegeId !== body.targetCollegeId
  ) {
    if (!UUID_REGEX.test(body.sourceCollegeId) || !UUID_REGEX.test(body.targetCollegeId)) {
      return NextResponse.json({ error: 'Invalid college IDs.' }, { status: 400 });
    }
    const src = encodeURIComponent(body.sourceCollegeId);
    const tgt = encodeURIComponent(body.targetCollegeId);

    // Build source -> target branch mapping so college-bound branch FKs stay consistent
    const [srcBranchesRes, tgtBranchesRes] = await Promise.all([
      supabaseRestRequest<{ id: string; code: string; name: string }[]>(
        `/branches?college_id=eq.${src}&select=id,code,name&limit=100`,
        { useServiceRole: true },
      ),
      supabaseRestRequest<{ id: string; code: string; name: string }[]>(
        `/branches?college_id=eq.${tgt}&is_active=eq.true&select=id,code,name&limit=100`,
        { useServiceRole: true },
      ),
    ]);
    const tgtByCode = new Map<string, string>();
    const tgtByName = new Map<string, string>();
    for (const tb of tgtBranchesRes.data ?? []) {
      const code = tb.code.trim().toUpperCase();
      tgtByCode.set(code, tb.id);
      if (code === 'EC') tgtByCode.set('ECE', tb.id);
      if (code === 'ECE') tgtByCode.set('EC', tb.id);
      tgtByName.set(tb.name.trim().toLowerCase(), tb.id);
    }
    const fallbackTargetBranchId = tgtBranchesRes.data?.[0]?.id ?? null;

    // Remap branch_id on profiles, resources, discussions, announcements, subjects, college_representatives
    for (const sb of srcBranchesRes.data ?? []) {
      const mappedBranchId =
        tgtByCode.get(sb.code.trim().toUpperCase()) ??
        tgtByName.get(sb.name.trim().toLowerCase()) ??
        fallbackTargetBranchId;
      if (!mappedBranchId || mappedBranchId === sb.id) continue;
      const sbEnc = encodeURIComponent(sb.id);
      await Promise.all([
        supabaseRestRequest(`/profiles?college_id=eq.${src}&branch_id=eq.${sbEnc}`, {
          method: 'PATCH',
          useServiceRole: true,
          prefer: 'return=minimal',
          body: { college_id: body.targetCollegeId, branch_id: mappedBranchId },
        }),
        supabaseRestRequest(`/resources?college_id=eq.${src}&branch_id=eq.${sbEnc}`, {
          method: 'PATCH',
          useServiceRole: true,
          prefer: 'return=minimal',
          body: { college_id: body.targetCollegeId, branch_id: mappedBranchId },
        }),
        supabaseRestRequest(`/discussions?college_id=eq.${src}&branch_id=eq.${sbEnc}`, {
          method: 'PATCH',
          useServiceRole: true,
          prefer: 'return=minimal',
          body: { college_id: body.targetCollegeId, branch_id: mappedBranchId },
        }),
        supabaseRestRequest(`/announcements?college_id=eq.${src}&branch_id=eq.${sbEnc}`, {
          method: 'PATCH',
          useServiceRole: true,
          prefer: 'return=minimal',
          body: { college_id: body.targetCollegeId, branch_id: mappedBranchId },
        }),
        supabaseRestRequest(`/subjects?college_id=eq.${src}&branch_id=eq.${sbEnc}`, {
          method: 'PATCH',
          useServiceRole: true,
          prefer: 'return=minimal',
          body: { college_id: body.targetCollegeId, branch_id: mappedBranchId },
        }),
        supabaseRestRequest(`/college_representatives?college_id=eq.${src}&branch_id=eq.${sbEnc}`, {
          method: 'PATCH',
          useServiceRole: true,
          prefer: 'return=minimal',
          expectedErrorCodes: ['23505'],
          body: { college_id: body.targetCollegeId, branch_id: mappedBranchId },
        }),
      ]);
    }

    const [
      profRes,
      resMoveRes,
      discRes,
      annRes,
      privRes,
      subjRes,
      repRes,
      eventRes,
      oppRes,
      teamRes,
      colRes,
    ] = await Promise.all([
      supabaseRestRequest(`/profiles?college_id=eq.${src}`, {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=minimal',
        body: { college_id: body.targetCollegeId },
      }),
      supabaseRestRequest(`/resources?college_id=eq.${src}`, {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=minimal',
        body: { college_id: body.targetCollegeId },
      }),
      supabaseRestRequest(`/discussions?college_id=eq.${src}`, {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=minimal',
        body: { college_id: body.targetCollegeId },
      }),
      supabaseRestRequest(`/announcements?college_id=eq.${src}`, {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=minimal',
        body: { college_id: body.targetCollegeId },
      }),
      supabaseRestRequest(`/student_private_details?college_id=eq.${src}`, {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=minimal',
        expectedErrorCodes: ['23505'],
        body: { college_id: body.targetCollegeId },
      }),
      supabaseRestRequest(`/subjects?college_id=eq.${src}`, {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=minimal',
        body: { college_id: body.targetCollegeId },
      }),
      supabaseRestRequest(`/college_representatives?college_id=eq.${src}`, {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=minimal',
        expectedErrorCodes: ['23505'],
        body: { college_id: body.targetCollegeId },
      }),
      supabaseRestRequest(`/campus_events?college_id=eq.${src}`, {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=minimal',
        expectedErrorCodes: ['42P01', 'PGRST205'],
        body: { college_id: body.targetCollegeId },
      }),
      supabaseRestRequest(`/opportunities?college_id=eq.${src}`, {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=minimal',
        expectedErrorCodes: ['42P01', 'PGRST205'],
        body: { college_id: body.targetCollegeId },
      }),
      supabaseRestRequest(`/teams?college_id=eq.${src}`, {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=minimal',
        expectedErrorCodes: ['42P01', 'PGRST205'],
        body: { college_id: body.targetCollegeId },
      }),
      supabaseRestRequest<{ id: string }[]>(`/colleges?id=eq.${src}&select=id`, {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=representation',
        body: {
          is_active: false,
          approval_status: 'merged',
          merged_into_id: body.targetCollegeId,
        },
      }),
    ]);
    const mergeErr =
      profRes.error ||
      resMoveRes.error ||
      discRes.error ||
      annRes.error ||
      (privRes.error && privRes.code !== '23505' ? privRes.error : null) ||
      subjRes.error ||
      (repRes.error && repRes.code !== '23505' ? repRes.error : null) ||
      (eventRes.error && eventRes.code !== '42P01' && eventRes.code !== 'PGRST205'
        ? eventRes.error
        : null) ||
      (oppRes.error && oppRes.code !== '42P01' && oppRes.code !== 'PGRST205'
        ? oppRes.error
        : null) ||
      (teamRes.error && teamRes.code !== '42P01' && teamRes.code !== 'PGRST205'
        ? teamRes.error
        : null) ||
      colRes.error;
    if (mergeErr || !colRes.data?.length) {
      return NextResponse.json(
        { error: mergeErr || 'Source college record not found.' },
        { status: 500 },
      );
    }
    await recordAdminAuditLog({
      actorId: guard.ctx.userId,
      action: 'college.merge',
      targetTable: 'colleges',
      targetId: body.targetCollegeId,
      reason: `Merged duplicate college ${body.sourceCollegeId} into ${body.targetCollegeId}`,
    });
    return NextResponse.json({ success: true });
  }

  if (body.action === 'update_college' && body.collegeId) {
    if (!UUID_REGEX.test(body.collegeId)) {
      return NextResponse.json({ error: 'Invalid college ID.' }, { status: 400 });
    }
    const patch: Record<string, unknown> = {};
    if (body.logoUrl !== undefined) {
      const safeLogo = body.logoUrl.trim() ? safeHttpUrl(body.logoUrl) : null;
      if (body.logoUrl.trim() && !safeLogo) {
        return NextResponse.json(
          { error: 'Logo URL must start with http:// or https://.' },
          { status: 400 },
        );
      }
      patch.logo_url = safeLogo;
    }
    if (body.websiteUrl !== undefined) {
      const safeWeb = body.websiteUrl.trim() ? safeHttpUrl(body.websiteUrl) : null;
      if (body.websiteUrl.trim() && !safeWeb) {
        return NextResponse.json(
          { error: 'Website URL must start with http:// or https://.' },
          { status: 400 },
        );
      }
      patch.website_url = safeWeb;
    }
    if (typeof body.isActive === 'boolean') patch.is_active = body.isActive;
    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: 'No updates supplied.' }, { status: 400 });
    }

    const updateRes = await supabaseRestRequest<{ id: string }[]>(
      `/colleges?id=eq.${encodeURIComponent(body.collegeId)}&select=id`,
      {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=representation',
        body: patch,
      },
    );
    if (updateRes.error || !updateRes.data?.length) {
      return NextResponse.json(
        { error: updateRes.error || 'College not found.' },
        { status: updateRes.error ? 500 : 404 },
      );
    }
    await recordAdminAuditLog({
      actorId: guard.ctx.userId,
      action: 'college.updated',
      targetTable: 'colleges',
      targetId: body.collegeId,
      reason: 'Updated college details/status',
      newValue: patch,
    });
    return NextResponse.json({ success: true });
  }

  if (body.action === 'assign_rep' && body.collegeId && body.repUserId) {
    if (!UUID_REGEX.test(body.collegeId) || !UUID_REGEX.test(body.repUserId)) {
      return NextResponse.json({ error: 'Invalid college or student ID.' }, { status: 400 });
    }
    const cleanBranchId =
      body.branchId && body.branchId.trim() ? body.branchId.trim() : null;
    if (cleanBranchId && !UUID_REGEX.test(cleanBranchId)) {
      return NextResponse.json({ error: 'Invalid branch ID.' }, { status: 400 });
    }

    const prof = await supabaseRestRequest<{ is_verified?: boolean; full_name?: string }[]>(
      `/profiles?id=eq.${encodeURIComponent(body.repUserId)}&select=is_verified,full_name&limit=1`,
      { useServiceRole: true },
    );
    if (prof.error) return NextResponse.json({ error: prof.error }, { status: 500 });
    if (!prof.data?.[0]?.is_verified) {
      return NextResponse.json(
        { error: 'Only verified students can be assigned as official college representatives.' },
        { status: 400 },
      );
    }

    const assignRes = await supabaseRestRequest<{ id: string }[]>(
      '/college_representatives',
      {
        method: 'POST',
        useServiceRole: true,
        prefer: 'resolution=merge-duplicates,return=representation',
        body: {
          college_id: body.collegeId,
          branch_id: cleanBranchId,
          user_id: body.repUserId,
          title: body.repTitle?.trim().slice(0, 80) || 'Official College Representative',
          is_active: true,
          assigned_by: guard.ctx.userId,
        },
      },
    );
    if (assignRes.error || !assignRes.data?.length) {
      return NextResponse.json(
        { error: assignRes.error || 'Could not assign college representative.' },
        { status: 500 },
      );
    }
    await recordAdminAuditLog({
      actorId: guard.ctx.userId,
      action: 'college_rep.assigned',
      targetTable: 'college_representatives',
      targetId: assignRes.data[0].id,
      reason: `Assigned ${prof.data[0].full_name || body.repUserId} as representative`,
      newValue: {
        collegeId: body.collegeId,
        branchId: cleanBranchId,
        userId: body.repUserId,
        title: body.repTitle?.trim() || 'Official College Representative',
      },
    });
    return NextResponse.json({ success: true, id: assignRes.data[0].id });
  }

  if (body.action === 'revoke_rep' && body.repId) {
    if (!UUID_REGEX.test(body.repId)) {
      return NextResponse.json({ error: 'Invalid representative ID.' }, { status: 400 });
    }
    const revokeRes = await supabaseRestRequest<{ id: string }[]>(
      `/college_representatives?id=eq.${encodeURIComponent(body.repId)}&select=id`,
      {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=representation',
        body: { is_active: false },
      },
    );
    if (revokeRes.error || !revokeRes.data?.length) {
      return NextResponse.json(
        { error: revokeRes.error || 'Representative record not found.' },
        { status: revokeRes.error ? 500 : 404 },
      );
    }
    await recordAdminAuditLog({
      actorId: guard.ctx.userId,
      action: 'college_rep.revoked',
      targetTable: 'college_representatives',
      targetId: body.repId,
      reason: body.reviewNote?.trim() || 'Revoked by Super Admin',
    });
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
}
