import { NextResponse } from 'next/server';
import { getResourceRawPaths } from '@/lib/resources';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Sign in to bookmark resources.' }, { status: 401 });
  }

  const raw = await getResourceRawPaths(id);
  if (!raw || raw.status !== 'approved') {
    return NextResponse.json({ error: 'Only approved resources can be bookmarked.' }, { status: 404 });
  }

  const existing = await supabaseRestRequest<{ id: string }[]>(
    `/bookmarks?user_id=eq.${encodeURIComponent(ctx.userId)}&resource_id=eq.${encodeURIComponent(id)}&select=id`,
    { accessToken: ctx.accessToken },
  );

  if (existing.data?.length) {
    await supabaseRestRequest(
      `/bookmarks?user_id=eq.${encodeURIComponent(ctx.userId)}&resource_id=eq.${encodeURIComponent(id)}`,
      { method: 'DELETE', accessToken: ctx.accessToken },
    );
    return NextResponse.json({ bookmarked: false });
  }

  const insertRes = await supabaseRestRequest('/bookmarks', {
    method: 'POST',
    accessToken: ctx.accessToken,
    prefer: 'return=minimal',
    body: {
      user_id: ctx.userId,
      resource_id: id,
    },
  });

  if (insertRes.error) {
    return NextResponse.json({ error: insertRes.error }, { status: 400 });
  }

  return NextResponse.json({ bookmarked: true });
}
