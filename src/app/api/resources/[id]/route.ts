import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { isAdminRole, isStaffRole } from '@/lib/admin-auth';
import { getResourceDetailById, getResourceRawPaths } from '@/lib/resources';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { removePrivateResourceObjects } from '@/lib/supabase/storage';
import { resourceMetadataSchema } from '@/lib/validations/resource';

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store, no-cache, must-revalidate',
  Pragma: 'no-cache',
  'X-Robots-Tag': 'noindex, noarchive, nosnippet',
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json(
      { error: 'Authentication required to access Study Hub resources.', code: 'AUTH_REQUIRED' },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  if (ctx.profile.isSuspended && !isStaffRole(ctx.profile.role)) {
    return NextResponse.json(
      { error: 'Suspended accounts cannot access Study Hub resources.', code: 'ACCOUNT_SUSPENDED' },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const detail = await getResourceDetailById(id, ctx);

  if (!detail) {
    return NextResponse.json({ error: 'Resource not found.' }, { status: 404, headers: NO_STORE_HEADERS });
  }

  return NextResponse.json(detail, { headers: NO_STORE_HEADERS });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const raw = await getResourceRawPaths(id);
  if (!raw) {
    return NextResponse.json({ error: 'Resource not found.' }, { status: 404 });
  }

  const isStaff = isStaffRole(ctx.profile.role);
  if (ctx.profile.isSuspended && !isStaff) {
    return NextResponse.json({ error: 'Suspended accounts cannot edit resources.' }, { status: 403 });
  }
  if (raw.uploaderId !== ctx.userId && !isStaff) {
    return NextResponse.json({ error: 'You cannot edit another student’s upload.' }, { status: 403 });
  }

  if (!isStaff && raw.status === 'approved') {
    return NextResponse.json(
      { error: 'Approved resources are locked from direct student editing. Contact moderation.' },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = resourceMetadataSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || 'Check the highlighted fields.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const meta = parsed.data;
  const semRes = await supabaseRestRequest<{ id: number }[]>(
    `/semesters?number=eq.${meta.semesterId}&is_active=eq.true&select=id`,
    { accessToken: ctx.accessToken },
  );
  if (semRes.error) {
    return NextResponse.json(
      {
        error:
          process.env.NODE_ENV === 'development'
            ? `Semester lookup failed: ${semRes.error}`
            : 'Unable to validate semester right now.',
      },
      { status: 500 },
    );
  }
  const resolvedSemesterId = semRes.data?.[0]?.id ?? meta.semesterId;

  const isAdmin = isAdminRole(ctx.profile.role);
  const canModifyEffectivePermissions = isStaff || !raw.permissionsOverriddenAt;
  const fullUpdateBody: Record<string, unknown> = {
    title: meta.title,
    description: meta.description,
    category_id: meta.categoryId,
    academic_year: meta.academicYear,
    semester_id: resolvedSemesterId,
    subject_name: meta.subjectName,
    unit_label: meta.unitLabel,
    resource_type: meta.resourceType,
    academic_session: meta.academicSession,
    tags: meta.tags,
    ...(isAdmin ? { is_college_wide: meta.isCollegeWide } : {}),
    ...(canModifyEffectivePermissions
      ? {
          requested_allow_download: meta.allowDownload,
          allow_download: meta.allowDownload,
          requested_show_identity: meta.showIdentity,
          show_identity: meta.showIdentity,
        }
      : {}),
    ...(!isStaff
      ? {
          status: 'pending_review',
          moderation_notes: null,
          reviewed_by: null,
          reviewed_at: null,
        }
      : {}),
  };

  const dbAuthOptions = isSupabaseAdminConfigured()
    ? { useServiceRole: true }
    : { accessToken: ctx.accessToken };

  let updateRes = await supabaseRestRequest<{ id: string; status: string }[]>(
    `/resources?id=eq.${encodeURIComponent(id)}&select=id,status`,
    {
      method: 'PATCH',
      ...dbAuthOptions,
      prefer: 'return=representation',
      expectedErrorCodes: ['42703', 'PGRST204'],
      body: fullUpdateBody,
    },
  );

  if (updateRes.error && (updateRes.code === '42703' || updateRes.code === 'PGRST204')) {
    if (!meta.allowDownload || !meta.showIdentity) {
      return NextResponse.json(
        {
          error:
            'Database schema needs SQL migration 0010_security_bug_reports_and_controls.sql before preview-only or anonymous permission controls can be saved.',
        },
        { status: 503 },
      );
    }

    updateRes = await supabaseRestRequest<{ id: string; status: string }[]>(
      `/resources?id=eq.${encodeURIComponent(id)}&select=id,status`,
      {
        method: 'PATCH',
        ...dbAuthOptions,
        prefer: 'return=representation',
        body: {
          title: meta.title,
          description: meta.description,
          category_id: meta.categoryId,
          academic_year: meta.academicYear,
          semester_id: resolvedSemesterId,
          subject_name: meta.subjectName,
          unit_label: meta.unitLabel,
          resource_type: meta.resourceType,
          academic_session: meta.academicSession,
          tags: meta.tags,
          ...(isAdmin ? { is_college_wide: meta.isCollegeWide } : {}),
          ...(!isStaff
            ? {
                status: 'pending_review',
                moderation_notes: null,
                reviewed_by: null,
                reviewed_at: null,
              }
            : {}),
        },
      },
    );
  }

  if (updateRes.error || !updateRes.data?.length) {
    console.error('[BTech Corner Resource Update Error]', {
      resourceId: id,
      actorId: ctx.userId,
      isStaff,
      httpStatus: updateRes.status,
      pgCode: updateRes.code,
      pgHint: updateRes.hint,
      error: updateRes.error,
    });
    return NextResponse.json(
      {
        error:
          process.env.NODE_ENV === 'development'
            ? `Resource update failed (${updateRes.code ?? updateRes.status}): ${updateRes.error || 'No matching row modified.'}`
            : 'Unable to update resource right now.',
      },
      { status: 400 },
    );
  }

  revalidatePath('/dashboard/uploads');
  revalidatePath('/admin/resources');
  revalidatePath('/moderator');
  revalidatePath(`/resources/${id}`);

  return NextResponse.json({
    success: true,
    status: updateRes.data[0].status,
    message: isStaff
      ? 'Resource metadata updated cleanly.'
      : 'Resource updated and re-queued for moderation review.',
  });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const raw = await getResourceRawPaths(id);
  if (!raw) {
    return NextResponse.json({ error: 'Resource not found.' }, { status: 404 });
  }

  const isStaff = isStaffRole(ctx.profile.role);
  if (ctx.profile.isSuspended && !isStaff) {
    return NextResponse.json({ error: 'Suspended accounts cannot delete resources.' }, { status: 403 });
  }
  if (raw.uploaderId !== ctx.userId && !isStaff) {
    return NextResponse.json({ error: 'Not authorized to delete this resource.' }, { status: 403 });
  }

  const dbAuthOptions = isSupabaseAdminConfigured()
    ? { useServiceRole: true }
    : { accessToken: ctx.accessToken };

  const delRes = await supabaseRestRequest<{ id: string }[]>(
    `/resources?id=eq.${encodeURIComponent(id)}&select=id`,
    {
      method: 'DELETE',
      ...dbAuthOptions,
      prefer: 'return=representation',
    },
  );

  if (delRes.error || !delRes.data?.length) {
    console.error('[BTech Corner Resource Delete Error]', {
      resourceId: id,
      actorId: ctx.userId,
      isStaff,
      httpStatus: delRes.status,
      pgCode: delRes.code,
      pgHint: delRes.hint,
      error: delRes.error,
    });
    return NextResponse.json(
      {
        error:
          process.env.NODE_ENV === 'development'
            ? `Resource delete failed (${delRes.code ?? delRes.status}): ${delRes.error || 'No row deleted.'}`
            : 'Unable to delete resource right now.',
      },
      { status: 400 },
    );
  }

  await removePrivateResourceObjects([raw.filePath, raw.coverImagePath ?? '']);

  revalidatePath('/');
  revalidatePath('/resources');
  revalidatePath('/dashboard/uploads');
  revalidatePath('/admin/resources');
  revalidatePath('/moderator');

  return NextResponse.json({ success: true, message: 'Resource deleted.' });
}
