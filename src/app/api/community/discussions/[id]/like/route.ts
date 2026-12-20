import { NextResponse } from 'next/server';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { supabaseRestRequest } from '@/lib/supabase/rest';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid post ID.' }, { status: 400 });
  }
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Sign in to like posts.' }, { status: 401 });
  }
  if (ctx.profile.isSuspended) {
    return NextResponse.json({ error: 'Suspended accounts cannot interact with posts.' }, { status: 403 });
  }

  const existing = await supabaseRestRequest<{ id: string }[]>(
    `/discussion_likes?discussion_id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(ctx.userId)}&select=id&limit=1`,
    { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
  );
  if (existing.error) {
    if (existing.code === '42P01' || existing.code === 'PGRST205') {
      return NextResponse.json(
        { error: 'Post likes require migration 0014_all_india_network.sql.' },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: 'Unable to update like.' }, { status: 500 });
  }

  let liked = false;
  if (existing.data?.length) {
    await supabaseRestRequest(
      `/discussion_likes?id=eq.${encodeURIComponent(existing.data[0].id)}`,
      { method: 'DELETE', useServiceRole: true },
    );
    liked = false;
  } else {
    const ins = await supabaseRestRequest('/discussion_likes', {
      method: 'POST',
      useServiceRole: true,
      body: { discussion_id: id, user_id: ctx.userId },
    });
    if (ins.error) {
      return NextResponse.json({ error: 'Unable to like post.' }, { status: 500 });
    }
    liked = true;
  }

  const countRes = await supabaseRestRequest<{ likes_count?: number }[]>(
    `/discussions?id=eq.${encodeURIComponent(id)}&select=likes_count&limit=1`,
    { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
  );

  return NextResponse.json({
    success: true,
    liked,
    likesCount: countRes.data?.[0]?.likes_count ?? (liked ? 1 : 0),
  });
}
