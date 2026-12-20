import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { downloadTeamsMediaObject, removeTeamsMediaObjects } from '@/lib/supabase/storage';
import { recordTeamActivity, resolveTeamAccess } from '@/lib/teams-mutations';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; fileId: string }> },
) {
  const { id, fileId } = await params;
  const access = await resolveTeamAccess(id);
  if (!access.ok) return access.response;

  const fileRes = await supabaseRestRequest<
    { id: string; file_name: string; file_path: string; file_mime_type: string }[]
  >(
    `/team_files?id=eq.${encodeURIComponent(fileId)}&team_id=eq.${encodeURIComponent(id)}&limit=1`,
    { useServiceRole: true },
  );
  const fileRow = fileRes.data?.[0];
  if (!fileRow) {
    return NextResponse.json({ error: 'Shared file not found.' }, { status: 404 });
  }

  const blobRes = await downloadTeamsMediaObject(fileRow.file_path);
  if (!blobRes.ok) {
    return NextResponse.json({ error: blobRes.error }, { status: 404 });
  }

  const buffer = await blobRes.data.arrayBuffer();
  const safeDispositionName = fileRow.file_name.replace(/[^a-zA-Z0-9._-]/g, '_');

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      'Content-Type': fileRow.file_mime_type || 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${safeDispositionName}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; fileId: string }> },
) {
  const { id, fileId } = await params;
  const access = await resolveTeamAccess(id);
  if (!access.ok) return access.response;

  const fileRes = await supabaseRestRequest<
    { id: string; uploader_id: string; file_name: string; file_path: string }[]
  >(
    `/team_files?id=eq.${encodeURIComponent(fileId)}&team_id=eq.${encodeURIComponent(id)}&limit=1`,
    { useServiceRole: true },
  );
  const fileRow = fileRes.data?.[0];
  if (!fileRow) {
    return NextResponse.json({ error: 'Shared file not found.' }, { status: 404 });
  }

  if (fileRow.uploader_id !== access.ctx.userId && !access.permissions.canManageRoles) {
    return NextResponse.json({ error: 'Not authorized to remove this shared file.' }, { status: 403 });
  }

  await Promise.all([
    supabaseRestRequest(`/team_files?id=eq.${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
      useServiceRole: true,
      prefer: 'return=minimal',
    }),
    removeTeamsMediaObjects([fileRow.file_path]),
    recordTeamActivity({
      teamId: id,
      actorId: access.ctx.userId,
      eventType: 'file.deleted',
      summary: `${access.ctx.profile.fullName} removed shared file "${fileRow.file_name}".`,
    }),
  ]);

  revalidatePath(`/teams/${id}`);
  return NextResponse.json({ success: true });
}
