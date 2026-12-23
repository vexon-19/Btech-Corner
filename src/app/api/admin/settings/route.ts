import { NextResponse } from 'next/server';
import { requireAdminApiContext } from '@/lib/admin-auth';
import { getAdminSettingsBundle, recordAdminAuditLog } from '@/lib/admin-data';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { ensureResourcesBucket } from '@/lib/supabase/storage';
import { adminCatalogManageSchema, platformSettingsSchema } from '@/lib/validations/admin';

export async function GET() {
  const auth = await requireAdminApiContext();
  if (!auth.ok) return auth.response;

  const bundle = await getAdminSettingsBundle();
  return NextResponse.json(bundle);
}

export async function PATCH(request: Request) {
  // Strictly Super Admin ONLY — global settings and academic catalog edits cannot be changed by ordinary admins
  const auth = await requireAdminApiContext({ requireSuperAdmin: true });
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid payload.' }, { status: 400 });
  }

  // Handle catalog updates (branches & subjects) or singleton platform configuration
  if (body && typeof body === 'object' && 'kind' in body) {
    const parsedCat = adminCatalogManageSchema.safeParse(body);
    if (!parsedCat.success) {
      return NextResponse.json(
        { error: parsedCat.error.issues[0]?.message || 'Invalid academic catalog data.' },
        { status: 400 },
      );
    }

    const item = parsedCat.data;
    if (item.kind === 'branch') {
      const normalizedCode = item.code.toUpperCase();
      // Resolve or create centralized master branch first so college mappings never orphan
      let masterBranchId: string | null = null;
      const masterLookup = await supabaseRestRequest<{ id: string }[]>(
        `/master_branches?or=(code.ilike.${encodeURIComponent(normalizedCode)},name.ilike.${encodeURIComponent(item.name)})&select=id&limit=1`,
        { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
      );
      if (!masterLookup.error && masterLookup.data?.[0]) {
        masterBranchId = masterLookup.data[0].id;
      } else if (!masterLookup.error && !item.id) {
        const masterCreate = await supabaseRestRequest<{ id: string }[]>('/master_branches', {
          method: 'POST',
          useServiceRole: true,
          prefer: 'return=representation',
          expectedErrorCodes: ['23505', '42P01', 'PGRST205'],
          body: {
            code: normalizedCode,
            name: item.name,
            short_name: item.shortName,
            default_semesters: item.totalSemesters,
            is_active: item.isActive,
          },
        });
        masterBranchId = masterCreate.data?.[0]?.id ?? null;
      }

      const payload: Record<string, unknown> = {
        college_id: item.collegeId,
        code: normalizedCode,
        name: item.name,
        short_name: item.shortName,
        total_semesters: item.totalSemesters,
        is_active: item.isActive,
      };
      if (masterBranchId) {
        payload.master_branch_id = masterBranchId;
      }
      const res = item.id
        ? await supabaseRestRequest(`/branches?id=eq.${encodeURIComponent(item.id)}`, {
            method: 'PATCH',
            useServiceRole: true,
            body: payload,
          })
        : await supabaseRestRequest('/branches', {
            method: 'POST',
            useServiceRole: true,
            prefer: 'return=representation',
            body: payload,
          });
      if (res.error) return NextResponse.json({ error: res.error }, { status: 400 });

      await recordAdminAuditLog({
        actorId: auth.ctx.userId,
        action: item.id ? 'catalog.branch_updated' : 'catalog.branch_created',
        targetTable: 'branches',
        targetId: item.id ?? null,
        reason: `${item.code} (${item.name})`,
      });
      return NextResponse.json({ success: true, message: 'Branch configuration saved.' });
    }

    const subjPayload = {
      college_id: item.collegeId,
      branch_id: item.branchId,
      semester_id: item.semesterId,
      code: item.code.toUpperCase(),
      name: item.name,
      is_active: item.isActive,
    };
    const res = item.id
      ? await supabaseRestRequest(`/subjects?id=eq.${encodeURIComponent(item.id)}`, {
          method: 'PATCH',
          useServiceRole: true,
          body: subjPayload,
        })
      : await supabaseRestRequest('/subjects', {
          method: 'POST',
          useServiceRole: true,
          prefer: 'return=representation',
          body: subjPayload,
        });
    if (res.error) return NextResponse.json({ error: res.error }, { status: 400 });

    await recordAdminAuditLog({
      actorId: auth.ctx.userId,
      action: item.id ? 'catalog.subject_updated' : 'catalog.subject_created',
      targetTable: 'subjects',
      targetId: item.id ?? null,
      reason: `${item.code} (${item.name})`,
    });
    return NextResponse.json({ success: true, message: 'Subject configuration saved.' });
  }

  const parsed = platformSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid platform settings.' },
      { status: 400 },
    );
  }

  let res = await supabaseRestRequest('/platform_settings', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'resolution=merge-duplicates,return=minimal',
    expectedErrorCodes: ['42P01', 'PGRST205', '42703', 'PGRST204'],
    body: {
      id: 1,
      allow_registrations: parsed.data.allowRegistrations,
      allow_cross_branch_discussions: parsed.data.allowCrossBranchDiscussions,
      require_resource_approval: parsed.data.requireResourceApproval,
      max_upload_mb: parsed.data.maxUploadMb,
      platform_notice: parsed.data.platformNotice,
      email_alerts_enabled: parsed.data.emailAlertsEnabled,
      alert_on_bug_report: parsed.data.alertOnBugReport,
      alert_on_pending_resource: parsed.data.alertOnPendingResource,
      alert_on_security_incident: parsed.data.alertOnSecurityIncident,
      alert_on_account_suspension: parsed.data.alertOnAccountSuspension,
      alert_on_unauthorized_access: parsed.data.alertOnUnauthorizedAccess,
      alert_on_platform_error: parsed.data.alertOnPlatformError,
      updated_by: auth.ctx.userId,
    },
  });

  if (res.error && (res.code === '42703' || res.code === 'PGRST204')) {
    res = await supabaseRestRequest('/platform_settings', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'resolution=merge-duplicates,return=minimal',
      expectedErrorCodes: ['42P01', 'PGRST205'],
      body: {
        id: 1,
        allow_registrations: parsed.data.allowRegistrations,
        allow_cross_branch_discussions: parsed.data.allowCrossBranchDiscussions,
        require_resource_approval: parsed.data.requireResourceApproval,
        max_upload_mb: parsed.data.maxUploadMb,
        platform_notice: parsed.data.platformNotice,
        updated_by: auth.ctx.userId,
      },
    });
  }

  if (res.error) {
    if (res.code === '42P01' || res.code === 'PGRST205') {
      return NextResponse.json(
        {
          error:
            'Run SQL migration 0008_super_admin_control_center.sql to enable persistent platform_settings.',
        },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: res.error }, { status: 500 });
  }

  await ensureResourcesBucket(parsed.data.maxUploadMb).catch(() => null);

  await recordAdminAuditLog({
    actorId: auth.ctx.userId,
    action: 'platform.settings_updated',
    targetTable: 'platform_settings',
    targetId: '1',
    reason: 'Updated global platform & notification policies',
    newValue: parsed.data,
    metadata: parsed.data,
  });

  return NextResponse.json({ success: true, message: 'Platform configuration updated.' });
}
