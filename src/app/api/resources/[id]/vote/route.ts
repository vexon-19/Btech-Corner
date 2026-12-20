import { NextResponse } from 'next/server';
import { getResourceRawPaths } from '@/lib/resources';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Sign in to mark resources helpful.' }, { status: 401 });
  }

  const raw = await getResourceRawPaths(id);
  if (!raw || raw.status !== 'approved') {
    return NextResponse.json({ error: 'Resource not available for voting.' }, { status: 404 });
  }

  const existing = await supabaseRestRequest<{ id: string }[]>(
    `/resource_votes?user_id=eq.${encodeURIComponent(ctx.userId)}&resource_id=eq.${encodeURIComponent(id)}&select=id`,
    { accessToken: ctx.accessToken },
  );

  let voted = false;
  if (existing.data?.length) {
    await supabaseRestRequest(
      `/resource_votes?user_id=eq.${encodeURIComponent(ctx.userId)}&resource_id=eq.${encodeURIComponent(id)}`,
      { method: 'DELETE', accessToken: ctx.accessToken },
    );
    voted = false;
  } else {
    const insertRes = await supabaseRestRequest('/resource_votes', {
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
    voted = true;
  }

  const countRes = await supabaseRestRequest<{ helpful_count: number }[]>(
    `/resources?id=eq.${encodeURIComponent(id)}&select=helpful_count`,
    { useServiceRole: isSupabaseAdminConfigured(), accessToken: !isSupabaseAdminConfigured() ? ctx.accessToken : undefined },
  );

  return NextResponse.json({
    voted,
    helpfulCount: countRes.data?.[0]?.helpful_count ?? 0,
  });
}
