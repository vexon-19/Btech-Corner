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
    return NextResponse.json({ error: 'Sign in to bookmark posts.' }, { status: 401 });
  }

  const existing = await supabaseRestRequest<{ id: string }[]>(
    `/discussion_bookmarks?discussion_id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(ctx.userId)}&select=id&limit=1`,
    { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
  );
  if (existing.error) {
    if (existing.code === '42P01' || existing.code === 'PGRST205') {
      return NextResponse.json(
        { error: 'Bookmarks require migration 0014_all_india_network.sql.' },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: 'Unable to update bookmark.' }, { status: 500 });
  }

  let bookmarked = false;
  if (existing.data?.length) {
    await supabaseRestRequest(
      `/discussion_bookmarks?id=eq.${encodeURIComponent(existing.data[0].id)}`,
      { method: 'DELETE', useServiceRole: true },
    );
    bookmarked = false;
  } else {
    const ins = await supabaseRestRequest('/discussion_bookmarks', {
      method: 'POST',
      useServiceRole: true,
      body: { discussion_id: id, user_id: ctx.userId },
    });
    if (ins.error) {
      return NextResponse.json({ error: 'Unable to save bookmark.' }, { status: 500 });
    }
    bookmarked = true;
  }

  const countRes = await supabaseRestRequest<{ bookmarks_count?: number }[]>(
    `/discussions?id=eq.${encodeURIComponent(id)}&select=bookmarks_count&limit=1`,
    { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
  );

  return NextResponse.json({
    success: true,
    bookmarked,
    bookmarksCount: countRes.data?.[0]?.bookmarks_count ?? (bookmarked ? 1 : 0),
  });
}
