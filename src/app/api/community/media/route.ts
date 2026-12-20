import { NextResponse } from 'next/server';
import { validateProjectImageFile, validateProjectVideoFile } from '@/lib/file-validation';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { uploadNetworkMediaObject } from '@/lib/supabase/storage';

export async function POST(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (ctx.profile.isSuspended) {
    return NextResponse.json({ error: 'Suspended accounts cannot upload media.' }, { status: 403 });
  }

  const limit = checkRateLimit(`comm-media:${ctx.userId}:${getClientIp(request)}`, 20, 10 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Upload rate limit reached. Try again soon.' }, { status: 429 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid upload payload.' }, { status: 400 });
  }

  const file = formData.get('file');
  const kind = String(formData.get('kind') ?? 'image');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'No media file attached.' }, { status: 400 });
  }

  const validation =
    kind === 'video'
      ? await validateProjectVideoFile(file)
      : await validateProjectImageFile(file, 'Post image');
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const objectPath = `posts/${ctx.userId}/${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${validation.file.extension}`;
  const up = await uploadNetworkMediaObject(
    objectPath,
    validation.file.buffer,
    validation.file.mimeType,
  );
  if (!up.ok) {
    return NextResponse.json({ error: up.error }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    path: up.path,
    url: `/api/network/media?path=${encodeURIComponent(up.path)}`,
    kind,
  });
}
