import { NextResponse } from 'next/server';
import { downloadNetworkMediaObject } from '@/lib/supabase/storage';

export const dynamic = 'force-dynamic';

const SAFE_PATH_REGEX =
  /^(avatars|covers|posts|colleges)\/[A-Za-z0-9_-]{1,80}\/[A-Za-z0-9._-]{1,120}$/;

function inferContentType(path: string, blobType?: string): string {
  if (blobType && blobType !== 'application/octet-stream') return blobType;
  const lower = path.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  return 'application/octet-stream';
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const path = (searchParams.get('path') ?? '').trim();

  if (!path || path.includes('..') || !SAFE_PATH_REGEX.test(path)) {
    return NextResponse.json({ error: 'Invalid media path.' }, { status: 400 });
  }

  const res = await downloadNetworkMediaObject(path);
  if (!res.ok) {
    return NextResponse.json({ error: 'Media file not found.' }, { status: 404 });
  }

  const arrayBuffer = await res.data.arrayBuffer();
  const contentType = inferContentType(path, res.data.type);

  return new NextResponse(arrayBuffer, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
