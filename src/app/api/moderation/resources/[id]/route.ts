import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { isStaffRole } from '@/lib/admin-auth';
import { recordAdminAuditLog } from '@/lib/admin-data';
import { getResourceRawPaths } from '@/lib/resources';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { moderationDecisionSchema } from '@/lib/validations/resource';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface PatchedModerationRow {
  id: string;
  status: 'pending_review' | 'approved' | 'rejected';
  moderation_notes: string | null;
  allow_download?: boolean;
  show_identity?: boolean;
  reviewed_at?: string | null;
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid resource identifier.' }, { status: 400 });
  }

  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  if (!isStaffRole(ctx.profile.role)) {
    return NextResponse.json({ error: 'Moderator or administrator role required.' }, { status: 403 });
  }

  if (ctx.profile.isSuspended) {
    return NextResponse.json({ error: 'Suspended accounts cannot moderate resources.' }, { status: 403 });
  }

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
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = moderationDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || 'Invalid moderation decision.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const nextStatus = parsed.data.action === 'approve' ? 'approved' : 'rejected';
  const notes = parsed.data.moderationNotes.trim() || null;
  const nextAllowDownload =
    typeof parsed.data.allowDownload === 'boolean'
      ? parsed.data.allowDownload
      : raw.allowDownload;
  const nextShowIdentity =
    typeof parsed.data.showIdentity === 'boolean'
      ? parsed.data.showIdentity
      : raw.showIdentity;

  const differsFromRequested =
    nextAllowDownload !== raw.requestedAllowDownload ||
    nextShowIdentity !== raw.requestedShowIdentity;
  const permissionsChanged =
    nextAllowDownload !== raw.allowDownload || nextShowIdentity !== raw.showIdentity;

  const nowIso = new Date().toISOString();
  const requestId = crypto.randomUUID();

  const fullSelect = 'id,status,moderation_notes,allow_download,show_identity,reviewed_by,reviewed_at';
  const legacySelect = 'id,status,moderation_notes,reviewed_by,reviewed_at';
  let usedLegacySchema = false;

  let updateRes = await supabaseRestRequest<PatchedModerationRow[]>(
    `/resources?id=eq.${encodeURIComponent(id)}&select=${fullSelect}`,
    {
      method: 'PATCH',
      useServiceRole: true,
      prefer: 'return=representation',
      expectedErrorCodes: ['42703', 'PGRST204'],
      body: {
        status: nextStatus,
        moderation_notes: notes,
        reviewed_by: ctx.userId,
        reviewed_at: nowIso,
        allow_download: nextAllowDownload,
        show_identity: nextShowIdentity,
        ...(differsFromRequested || permissionsChanged
          ? {
              permissions_overridden_by: differsFromRequested ? ctx.userId : null,
              permissions_overridden_at: differsFromRequested ? nowIso : null,
              permissions_override_reason: differsFromRequested
                ? parsed.data.overrideReason.trim() || notes || 'Moderator policy adjustment'
                : null,
            }
          : {}),
      },
    },
  );

  if (updateRes.error && (updateRes.code === '42703' || updateRes.code === 'PGRST204')) {
    if (nextAllowDownload === false || nextShowIdentity === false || differsFromRequested) {
      return NextResponse.json(
        {
          error:
            'Database schema needs SQL migration 0010_security_bug_reports_and_controls.sql before download or identity restrictions can be saved safely.',
        },
        { status: 503 },
      );
    }

    usedLegacySchema = true;
    updateRes = await supabaseRestRequest<PatchedModerationRow[]>(
      `/resources?id=eq.${encodeURIComponent(id)}&select=${legacySelect}`,
      {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=representation',
        body: {
          status: nextStatus,
          moderation_notes: notes,
          reviewed_by: ctx.userId,
          reviewed_at: nowIso,
        },
      },
    );
  }

  const updated = updateRes.data?.[0];
  if (updateRes.error || !updated) {
    console.error('[BTech Corner Staff Resource Moderation Update Error]', {
      resourceId: id,
      nextStatus,
      actorId: ctx.userId,
      actorRole: ctx.profile.role,
      httpStatus: updateRes.status,
      pgCode: updateRes.code,
      pgDetails: updateRes.details,
      pgHint: updateRes.hint,
      error: updateRes.error,
    });
    return NextResponse.json(
      { error: updateRes.error || 'Database failed to confirm moderation state update.' },
      { status: updateRes.status === 401 || updateRes.status === 403 ? updateRes.status : 500 },
    );
  }

  // Re-fetch resource after update to independently confirm persisted DB status
  const verifyRes = await supabaseRestRequest<PatchedModerationRow[]>(
    `/resources?id=eq.${encodeURIComponent(id)}&select=${usedLegacySchema ? legacySelect : fullSelect}&limit=1`,
    { useServiceRole: true },
  );

  const verified = verifyRes.data?.[0] ?? updated;
  if (verifyRes.error || !verifyRes.data?.length) {
    console.error('[BTech Corner Staff Resource Moderation Verification Read Error]', {
      resourceId: id,
      nextStatus,
      actorId: ctx.userId,
      httpStatus: verifyRes.status,
      pgCode: verifyRes.code,
      pgHint: verifyRes.hint,
      error: verifyRes.error,
    });
    return NextResponse.json(
      {
        error:
          verifyRes.error ||
          'Database re-fetch could not confirm resource moderation update.',
      },
      { status: 500 },
    );
  }

  if (verified.status !== nextStatus) {
    console.error('[BTech Corner Staff Resource Moderation Persistence Mismatch]', {
      resourceId: id,
      actorId: ctx.userId,
      actorRole: ctx.profile.role,
      usedLegacySchema,
      expectedStatus: nextStatus,
      returnedFromPatch: updated.status,
      returnedFromVerifyRead: verified.status,
    });
    return NextResponse.json(
      {
        error: `Moderation persistence mismatch: expected "${nextStatus}", database returned "${verified.status}". Ensure SQL migration 0011_fix_service_role_triggers.sql is applied so database triggers recognize server service_role updates.`,
      },
      { status: 500 },
    );
  }

  await Promise.all([
    supabaseRestRequest('/notifications', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=minimal',
      body: {
        user_id: raw.uploaderId,
        title:
          nextStatus === 'approved'
            ? 'Resource Approved'
            : 'Resource Requires Revision',
        body:
          nextStatus === 'approved'
            ? `"${raw.title}" is now approved and live in the resource library.`
            : `"${raw.title}" was not approved: ${notes ?? 'Check submission guidelines.'}`,
        link_href: nextStatus === 'approved' ? `/resources/${raw.id}` : '/dashboard/uploads',
      },
    }),
    recordAdminAuditLog({
      actorId: ctx.userId,
      action: `resource.${nextStatus}`,
      targetTable: 'resources',
      targetId: raw.id,
      reason: notes || parsed.data.overrideReason.trim() || null,
      requestId,
      previousValue: {
        status: raw.status,
        allowDownload: raw.allowDownload,
        showIdentity: raw.showIdentity,
      },
      newValue: {
        status: verified.status,
        allowDownload: verified.allow_download ?? nextAllowDownload,
        showIdentity: verified.show_identity ?? nextShowIdentity,
      },
      metadata: { title: raw.title, notes },
    }),
  ]);

  revalidatePath('/');
  revalidatePath('/resources');
  revalidatePath(`/resources/${raw.id}`);
  revalidatePath('/moderator');
  revalidatePath('/admin');
  revalidatePath('/admin/resources');
  revalidatePath('/dashboard');
  revalidatePath('/dashboard/uploads');
  revalidatePath('/contributors');
  if (raw.uploaderId) {
    revalidatePath(`/contributors/${raw.uploaderId}`);
  }

  return NextResponse.json({
    success: true,
    status: verified.status,
    resource: {
      id: verified.id,
      status: verified.status,
      moderationNotes: verified.moderation_notes,
      allowDownload: verified.allow_download ?? nextAllowDownload,
      showIdentity: verified.show_identity ?? nextShowIdentity,
      reviewedAt: verified.reviewed_at ?? nowIso,
    },
    message:
      nextStatus === 'approved'
        ? 'Resource approved and published.'
        : 'Resource rejected with feedback sent to uploader.',
  });
}
