import { NextResponse } from 'next/server';
import { validateCoverImageFile } from '@/lib/file-validation';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { uploadNetworkMediaObject } from '@/lib/supabase/storage';

export async function POST(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (ctx.profile.isSuspended) {
    return NextResponse.json({ error: 'Suspended accounts cannot modify profile banners.' }, { status: 403 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid upload payload.' }, { status: 400 });
  }

  const file = formData.get('cover');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Cover image file is required.' }, { status: 400 });
  }

  const validation = await validateCoverImageFile(file);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const objectPath = `covers/${ctx.userId}/banner-${Date.now()}.${validation.file.extension}`;
  const uploaded = await uploadNetworkMediaObject(
    objectPath,
    validation.file.buffer,
    validation.file.mimeType,
  );
  if (!uploaded.ok) {
    return NextResponse.json({ error: uploaded.error }, { status: 500 });
  }

  const coverUrl = `/api/network/media?path=${encodeURIComponent(uploaded.path)}`;
  const patchRes = await supabaseRestRequest(
    `/profiles?id=eq.${encodeURIComponent(ctx.userId)}`,
    {
      method: 'PATCH',
      useServiceRole: true,
      expectedErrorCodes: ['42703', 'PGRST204'],
      body: {
        cover_path: uploaded.path,
        cover_image_url: coverUrl,
      },
    },
  );

  if (patchRes.error && (patchRes.code === '42703' || patchRes.code === 'PGRST204')) {
    return NextResponse.json(
      { error: 'Cover photo columns require migration 0014_all_india_network.sql.' },
      { status: 503 },
    );
  }
  if (patchRes.error) {
    return NextResponse.json({ error: 'Unable to save cover photo.' }, { status: 500 });
  }

  return NextResponse.json({ success: true, coverImageUrl: coverUrl });
}

export async function DELETE() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  await supabaseRestRequest(
    `/profiles?id=eq.${encodeURIComponent(ctx.userId)}`,
    {
      method: 'PATCH',
      useServiceRole: true,
      expectedErrorCodes: ['42703', 'PGRST204'],
      body: { cover_path: null, cover_image_url: null },
    },
  );

  return NextResponse.json({ success: true });
}
