import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { requireAdminApiContext } from '@/lib/admin-auth';
import { recordAdminAuditLog } from '@/lib/admin-data';
import { getResourceRawPaths } from '@/lib/resources';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { removePrivateResourceObjects } from '@/lib/supabase/storage';
import { adminResourceActionSchema } from '@/lib/validations/admin';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface PatchedResourceResultRow {
  id: string;
  status: 'pending_review' | 'approved' | 'rejected';
  moderation_notes: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  allow_download?: boolean;
  show_identity?: boolean;
  is_college_wide?: boolean;
  permissions_overridden_at?: string | null;
  permissions_override_reason?: string | null;
}

function revalidateResourceRoutes(resourceId: string, uploaderId: string | null) {
  revalidatePath('/');
  revalidatePath('/resources');
  revalidatePath(`/resources/${resourceId}`);
  revalidatePath('/admin');
  revalidatePath('/admin/resources');
  revalidatePath('/moderator');
  revalidatePath('/dashboard');
  revalidatePath('/dashboard/uploads');
  revalidatePath('/contributors');
  if (uploaderId) {
    revalidatePath(`/contributors/${uploaderId}`);
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid resource ID.' }, { status: 400 });
  }

  const auth = await requireAdminApiContext();
  if (!auth.ok) return auth.response;

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: 'Server admin configuration missing.' }, { status: 503 });
  }

  const raw = await getResourceRawPaths(id);
  if (!raw) {
    return NextResponse.json({ error: 'Resource not found.' }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid payload.' }, { status: 400 });
  }

  const parsed = adminResourceActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid moderation payload.' },
      { status: 400 },
    );
  }

  const {
    action,
    reason,
    cleanupStorageIfUnreferenced,
    allowDownload,
    showIdentity,
    isCollegeWide,
    overrideReason,
  } = parsed.data;
  const requestId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  if (action === 'update_visibility') {
    if (typeof isCollegeWide !== 'boolean') {
      return NextResponse.json(
        { error: 'Select Specific Branch or All Branches visibility.' },
        { status: 400 },
      );
    }

    if (isCollegeWide === raw.isCollegeWide) {
      return NextResponse.json(
        {
          error: isCollegeWide
            ? 'This resource is already shared across All Branches.'
            : 'This resource is already restricted to its assigned Specific Branch.',
        },
        { status: 400 },
      );
    }

    const selectCols =
      'id,status,moderation_notes,reviewed_by,reviewed_at,allow_download,show_identity,is_college_wide,permissions_overridden_at,permissions_override_reason';
    const updateRes = await supabaseRestRequest<PatchedResourceResultRow[]>(
      `/resources?id=eq.${encodeURIComponent(id)}&select=${selectCols}`,
      {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=representation',
        body: {
          is_college_wide: isCollegeWide,
        },
      },
    );

    const updatedRow = updateRes.data?.[0];
    if (updateRes.error || !updatedRow) {
      console.error('[BTech Corner Admin Resource Visibility Update Error]', {
        resourceId: id,
        actorId: auth.ctx.userId,
        actorRole: auth.ctx.profile.role,
        httpStatus: updateRes.status,
        pgCode: updateRes.code,
        error: updateRes.error,
      });
      return NextResponse.json(
        {
          error:
            updateRes.error ||
            'Database did not confirm the branch visibility update.',
        },
        { status: updateRes.status === 401 || updateRes.status === 403 ? updateRes.status : 500 },
      );
    }

    const verifyRes = await supabaseRestRequest<{ id: string; is_college_wide: boolean; status: PatchedResourceResultRow['status'] }[]>(
      `/resources?id=eq.${encodeURIComponent(id)}&select=id,is_college_wide,status&limit=1`,
      { useServiceRole: true },
    );
    const verified = verifyRes.data?.[0];
    if (verifyRes.error || !verified || Boolean(verified.is_college_wide) !== isCollegeWide) {
      return NextResponse.json(
        {
          error:
            'Persistence check failed: database did not retain the updated branch visibility value.',
        },
        { status: 500 },
      );
    }

    const visibilityLabel = isCollegeWide ? 'All Branches' : 'Specific Branch';
    const auditNote =
      reason.trim() ||
      overrideReason.trim() ||
      `Administrator changed branch visibility to ${visibilityLabel}.`;

    await Promise.all([
      recordAdminAuditLog({
        actorId: auth.ctx.userId,
        action: 'resource.visibility_updated',
        targetTable: 'resources',
        targetId: id,
        reason: auditNote,
        requestId,
        previousValue: {
          isCollegeWide: raw.isCollegeWide,
          branchId: raw.branchId,
        },
        newValue: {
          isCollegeWide: Boolean(verified.is_college_wide),
          branchId: raw.branchId,
        },
        metadata: {
          title: raw.title,
          visibilityLabel,
        },
      }),
      raw.uploaderId
        ? supabaseRestRequest('/notifications', {
            method: 'POST',
            useServiceRole: true,
            prefer: 'return=minimal',
            body: {
              user_id: raw.uploaderId,
              title: 'Resource Visibility Updated',
              body: isCollegeWide
                ? `"${raw.title}" is now shared across All Branches by administration.`
                : `"${raw.title}" visibility was reverted to its assigned branch by administration.`,
              link_href:
                verified.status === 'approved' ? `/resources/${id}` : '/dashboard/uploads',
            },
          })
        : Promise.resolve(),
    ]);

    revalidateResourceRoutes(id, raw.uploaderId);

    return NextResponse.json({
      success: true,
      status: verified.status,
      resource: {
        id: updatedRow.id,
        status: verified.status,
        moderationNotes: updatedRow.moderation_notes,
        allowDownload: updatedRow.allow_download ?? raw.allowDownload,
        showIdentity: updatedRow.show_identity ?? raw.showIdentity,
        isCollegeWide: Boolean(verified.is_college_wide),
        permissionsOverriddenAt: updatedRow.permissions_overridden_at ?? null,
        permissionsOverrideReason: updatedRow.permissions_override_reason ?? null,
        reviewedAt: updatedRow.reviewed_at ?? null,
      },
      message: isCollegeWide
        ? 'Resource is now shared across All Branches.'
        : 'Resource reverted to Specific Branch visibility.',
    });
  }

  if (action === 'approve' || action === 'reject' || action === 'update_permissions') {
    if (action === 'reject' && !reason.trim()) {
      return NextResponse.json(
        { error: 'Provide a clear reason when rejecting a resource.' },
        { status: 400 },
      );
    }

    const nextStatus =
      action === 'approve'
        ? 'approved'
        : action === 'reject'
          ? 'rejected'
          : raw.status;

    const nextAllowDownload =
      typeof allowDownload === 'boolean' ? allowDownload : raw.allowDownload;
    const nextShowIdentity =
      typeof showIdentity === 'boolean' ? showIdentity : raw.showIdentity;

    const permissionsChanged =
      nextAllowDownload !== raw.allowDownload || nextShowIdentity !== raw.showIdentity;
    const differsFromRequested =
      nextAllowDownload !== raw.requestedAllowDownload ||
      nextShowIdentity !== raw.requestedShowIdentity;

    if (action === 'update_permissions' && !permissionsChanged && !overrideReason.trim()) {
      return NextResponse.json(
        { error: 'No permission changes detected.' },
        { status: 400 },
      );
    }

    const fullPatch: Record<string, unknown> = {
      ...(action !== 'update_permissions'
        ? {
            status: nextStatus,
            moderation_notes: reason.trim() || null,
            reviewed_by: auth.ctx.userId,
            reviewed_at: nowIso,
          }
        : {}),
      allow_download: nextAllowDownload,
      show_identity: nextShowIdentity,
      ...(differsFromRequested || permissionsChanged
        ? {
            permissions_overridden_by: differsFromRequested ? auth.ctx.userId : null,
            permissions_overridden_at: differsFromRequested ? nowIso : null,
            permissions_override_reason: differsFromRequested
              ? overrideReason.trim() || reason.trim() || 'Administrator policy adjustment'
              : null,
          }
        : {}),
    };

    const fullSelect =
      'id,status,moderation_notes,reviewed_by,reviewed_at,allow_download,show_identity,permissions_overridden_at,permissions_override_reason';
    const legacySelect = 'id,status,moderation_notes,reviewed_by,reviewed_at';
    let usedLegacySchema = false;

    let updateRes = await supabaseRestRequest<PatchedResourceResultRow[]>(
      `/resources?id=eq.${encodeURIComponent(id)}&select=${fullSelect}`,
      {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=representation',
        expectedErrorCodes: ['42703', 'PGRST204'],
        body: fullPatch,
      },
    );

    if (updateRes.error && (updateRes.code === '42703' || updateRes.code === 'PGRST204')) {
      if (
        action === 'update_permissions' ||
        nextAllowDownload === false ||
        nextShowIdentity === false ||
        differsFromRequested
      ) {
        return NextResponse.json(
          {
            error:
              'Database schema needs SQL migration 0010_security_bug_reports_and_controls.sql before permission flags or overrides can be saved safely.',
          },
          { status: 503 },
        );
      }

      usedLegacySchema = true;
      updateRes = await supabaseRestRequest<PatchedResourceResultRow[]>(
        `/resources?id=eq.${encodeURIComponent(id)}&select=${legacySelect}`,
        {
          method: 'PATCH',
          useServiceRole: true,
          prefer: 'return=representation',
          body: {
            status: nextStatus,
            moderation_notes: reason.trim() || null,
            reviewed_by: auth.ctx.userId,
            reviewed_at: nowIso,
          },
        },
      );
    }

    const updatedRow = updateRes.data?.[0];
    if (updateRes.error || !updatedRow) {
      console.error('[BTech Corner Admin Resource Moderation Update Error]', {
        resourceId: id,
        action,
        actorId: auth.ctx.userId,
        actorRole: auth.ctx.profile.role,
        httpStatus: updateRes.status,
        pgCode: updateRes.code,
        pgDetails: updateRes.details,
        pgHint: updateRes.hint,
        error: updateRes.error,
      });
      return NextResponse.json(
        {
          error:
            updateRes.error ||
            'Database did not confirm the resource update. Verify administrator permissions and RLS policies.',
        },
        { status: updateRes.status === 401 || updateRes.status === 403 ? updateRes.status : 500 },
      );
    }

    // Re-fetch directly from database after update to independently confirm persisted state
    const verifyRes = await supabaseRestRequest<PatchedResourceResultRow[]>(
      `/resources?id=eq.${encodeURIComponent(id)}&select=${usedLegacySchema ? legacySelect : fullSelect}&limit=1`,
      { useServiceRole: true },
    );

    const verifiedRow = verifyRes.data?.[0] ?? updatedRow;
    if (verifyRes.error || !verifyRes.data?.length) {
      console.error('[BTech Corner Admin Resource Moderation Verification Read Error]', {
        resourceId: id,
        action,
        actorId: auth.ctx.userId,
        httpStatus: verifyRes.status,
        pgCode: verifyRes.code,
        pgHint: verifyRes.hint,
        error: verifyRes.error,
      });
      return NextResponse.json(
        {
          error:
            verifyRes.error ||
            'Resource update could not be verified by post-update database read.',
        },
        { status: 500 },
      );
    }

    if (action !== 'update_permissions' && verifiedRow.status !== nextStatus) {
      console.error('[BTech Corner Admin Resource Moderation Persistence Mismatch]', {
        resourceId: id,
        action,
        actorId: auth.ctx.userId,
        actorRole: auth.ctx.profile.role,
        usedLegacySchema,
        expectedStatus: nextStatus,
        returnedFromPatch: updatedRow.status,
        returnedFromVerifyRead: verifiedRow.status,
        reviewedBy: verifiedRow.reviewed_by ?? null,
      });
      return NextResponse.json(
        {
          error: `Persistence check failed: expected status "${nextStatus}", database returned "${verifiedRow.status}". Ensure SQL migration 0011_fix_service_role_triggers.sql is applied so database triggers recognize server service_role updates.`,
        },
        { status: 500 },
      );
    }

    const actionVerb =
      action === 'update_permissions' ? 'resource.permissions_overridden' : `resource.${nextStatus}`;
    const auditReason =
      overrideReason.trim() ||
      reason.trim() ||
      (permissionsChanged ? 'Administrator updated permission flags during review.' : null);

    await Promise.all([
      recordAdminAuditLog({
        actorId: auth.ctx.userId,
        action: actionVerb,
        targetTable: 'resources',
        targetId: id,
        reason: auditReason,
        requestId,
        previousValue: {
          status: raw.status,
          allowDownload: raw.allowDownload,
          showIdentity: raw.showIdentity,
        },
        newValue: {
          status: verifiedRow.status,
          allowDownload: verifiedRow.allow_download ?? nextAllowDownload,
          showIdentity: verifiedRow.show_identity ?? nextShowIdentity,
        },
        metadata: {
          title: raw.title,
          requestedAllowDownload: raw.requestedAllowDownload,
          requestedShowIdentity: raw.requestedShowIdentity,
        },
      }),
      raw.uploaderId
        ? supabaseRestRequest('/notifications', {
            method: 'POST',
            useServiceRole: true,
            prefer: 'return=minimal',
            body: {
              user_id: raw.uploaderId,
              title:
                action === 'approve'
                  ? 'Resource Approved'
                  : action === 'reject'
                    ? 'Resource Rejected'
                    : 'Resource Permissions Updated',
              body:
                action === 'approve'
                  ? `"${raw.title}" has been approved and published to the library.`
                  : action === 'reject'
                    ? `"${raw.title}" was rejected: ${reason.trim()}`
                    : `Administrator updated download/identity settings for "${raw.title}"${overrideReason.trim() ? `: ${overrideReason.trim()}` : '.'}`,
              link_href:
                verifiedRow.status === 'approved' ? `/resources/${id}` : '/dashboard/uploads',
            },
          })
        : Promise.resolve(),
    ]);

    revalidateResourceRoutes(id, raw.uploaderId);

    return NextResponse.json({
      success: true,
      status: verifiedRow.status,
      resource: {
        id: verifiedRow.id,
        status: verifiedRow.status,
        moderationNotes: verifiedRow.moderation_notes,
        allowDownload: verifiedRow.allow_download ?? nextAllowDownload,
        showIdentity: verifiedRow.show_identity ?? nextShowIdentity,
        permissionsOverriddenAt: verifiedRow.permissions_overridden_at ?? null,
        permissionsOverrideReason: verifiedRow.permissions_override_reason ?? null,
        reviewedAt: verifiedRow.reviewed_at ?? nowIso,
      },
      message:
        action === 'approve'
          ? 'Resource approved and verified in database.'
          : action === 'reject'
            ? 'Resource rejected and verified in database.'
            : 'Resource permissions updated by administrator.',
    });
  }

  // Delete / remove inappropriate content safely, verifying Storage references first
  if (!reason.trim()) {
    return NextResponse.json(
      { error: 'Provide an administrative reason before removing a resource.' },
      { status: 400 },
    );
  }

  const delRes = await supabaseRestRequest<{ id: string }[]>(
    `/resources?id=eq.${encodeURIComponent(id)}&select=id`,
    {
      method: 'DELETE',
      useServiceRole: true,
      prefer: 'return=representation',
    },
  );

  if (delRes.error || !delRes.data?.length) {
    console.error('[BTech Corner Admin Resource Delete Error]', {
      resourceId: id,
      actorId: auth.ctx.userId,
      actorRole: auth.ctx.profile.role,
      httpStatus: delRes.status,
      pgCode: delRes.code,
      pgDetails: delRes.details,
      pgHint: delRes.hint,
      error: delRes.error,
    });
    return NextResponse.json(
      { error: delRes.error || 'Resource record could not be removed from database.' },
      { status: 500 },
    );
  }

  let storageCleaned = false;
  if (cleanupStorageIfUnreferenced) {
    const refCheckRes = await supabaseRestRequest<{ id: string }[]>(
      `/resources?file_path=eq.${encodeURIComponent(raw.filePath)}&select=id&limit=1`,
      { useServiceRole: true },
    );
    if (!refCheckRes.error && (refCheckRes.data?.length ?? 0) === 0) {
      await removePrivateResourceObjects([raw.filePath, raw.coverImagePath ?? '']);
      storageCleaned = true;
    }
  }

  await Promise.all([
    recordAdminAuditLog({
      actorId: auth.ctx.userId,
      action: 'resource.removed',
      targetTable: 'resources',
      targetId: id,
      reason: reason.trim(),
      requestId,
      previousValue: {
        status: raw.status,
        title: raw.title,
      },
      newValue: {
        deleted: true,
        storageCleaned,
      },
      metadata: { title: raw.title, storageCleaned },
    }),
    raw.uploaderId
      ? supabaseRestRequest('/notifications', {
          method: 'POST',
          useServiceRole: true,
          prefer: 'return=minimal',
          body: {
            user_id: raw.uploaderId,
            title: 'Resource Removed by Administration',
            body: `"${raw.title}" was removed: ${reason.trim()}`,
            link_href: '/dashboard/uploads',
          },
        })
      : Promise.resolve(),
  ]);

  revalidateResourceRoutes(id, raw.uploaderId);

  return NextResponse.json({
    success: true,
    storageCleaned,
    message: storageCleaned
      ? 'Resource deleted and unreferenced storage object cleaned.'
      : 'Resource deleted (storage retained for retention verification).',
  });
}
