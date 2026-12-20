import { NextResponse } from 'next/server';
import { validateAvatarImageFile } from '@/lib/file-validation';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { removeUserAvatarObjects, uploadUserAvatarObject } from '@/lib/supabase/storage';

export async function POST(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid upload payload.' }, { status: 400 });
  }

  const file = formData.get('avatar');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Please select an image file.' }, { status: 400 });
  }

  const validated = await validateAvatarImageFile(file);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const uploaded = await uploadUserAvatarObject({
    userId: ctx.userId,
    accessToken: ctx.accessToken,
    extension: validated.file.extension,
    buffer: validated.file.buffer,
    contentType: validated.file.mimeType,
  });

  if (!uploaded.ok) {
    return NextResponse.json({ error: uploaded.error }, { status: 500 });
  }

  const updateRes = await supabaseRestRequest(
    `/profiles?id=eq.${encodeURIComponent(ctx.userId)}`,
    {
      method: 'PATCH',
      accessToken: ctx.accessToken,
      body: { avatar_url: uploaded.publicUrl },
    },
  );

  if (updateRes.error) {
    return NextResponse.json(
      {
        error:
          process.env.NODE_ENV === 'development'
            ? `Profile avatar update failed (${updateRes.code ?? updateRes.status}): ${updateRes.error}`
            : 'Uploaded image could not be linked to your profile.',
      },
      { status: 500 },
    );
  }

  return NextResponse.json({
    success: true,
    avatarUrl: uploaded.publicUrl,
  });
}

export async function DELETE() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  await removeUserAvatarObjects(ctx.userId, ctx.accessToken);

  const updateRes = await supabaseRestRequest(
    `/profiles?id=eq.${encodeURIComponent(ctx.userId)}`,
    {
      method: 'PATCH',
      accessToken: ctx.accessToken,
      body: { avatar_url: null },
    },
  );

  if (updateRes.error) {
    return NextResponse.json(
      {
        error:
          process.env.NODE_ENV === 'development'
            ? `Failed to clear avatar (${updateRes.code ?? updateRes.status}): ${updateRes.error}`
            : 'Unable to remove profile picture right now.',
      },
      { status: 500 },
    );
  }

  return NextResponse.json({
    success: true,
    avatarUrl: null,
  });
}
