import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { validateTeamAttachmentFile } from '@/lib/file-validation';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { removeTeamsMediaObjects, uploadTeamsMediaObject } from '@/lib/supabase/storage';
import { recordTeamActivity, resolveTeamAccess } from '@/lib/teams-mutations';

function sanitizeFileName(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 90);
  return cleaned || 'shared-file';
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const access = await resolveTeamAccess(id);
  if (!access.ok) return access.response;

  if (!access.permissions.canUploadFile) {
    return NextResponse.json(
      { error: 'Viewers cannot upload files to team storage.' },
      { status: 403 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid file upload form data.' }, { status: 400 });
  }

  const file = formData.get('file');
  const notes = String(formData.get('notes') || '').trim().slice(0, 500);

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: 'Select a valid file to upload.' }, { status: 400 });
  }

  const validated = await validateTeamAttachmentFile(file);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const safeName = sanitizeFileName(validated.file.originalName);
  const objectPath = `teams/${id}/files/${Date.now()}-${safeName}`;
  const uploaded = await uploadTeamsMediaObject(
    objectPath,
    validated.file.buffer,
    validated.file.mimeType,
  );
  if (!uploaded.ok) {
    return NextResponse.json({ error: uploaded.error }, { status: 500 });
  }

  const insertRes = await supabaseRestRequest<{ id: string }[]>('/team_files', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=representation',
    body: {
      team_id: id,
      uploader_id: access.ctx.userId,
      file_name: validated.file.originalName.slice(0, 140),
      file_path: uploaded.path,
      file_mime_type: validated.file.mimeType,
      file_size_bytes: validated.file.sizeBytes,
      notes,
    },
  });

  if (insertRes.error) {
    await removeTeamsMediaObjects([uploaded.path]);
    return NextResponse.json({ error: insertRes.error }, { status: 400 });
  }

  await recordTeamActivity({
    teamId: id,
    actorId: access.ctx.userId,
    eventType: 'file.shared',
    summary: `${access.ctx.profile.fullName} shared file "${validated.file.originalName}".`,
  });

  revalidatePath(`/teams/${id}`);
  return NextResponse.json({ success: true, file: insertRes.data?.[0] });
}
