import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getClientIp } from '@/lib/rate-limit';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ counted: false, viewsCount: 0 });
  }

  const ctx = await getAuthenticatedContext();
  const ua = request.headers.get('user-agent') || 'unknown-ua';
  const ip = getClientIp(request);

  const fingerprint = ctx
    ? `usr:${ctx.userId}`
    : `anon:${crypto.createHash('sha256').update(`${ip}|${ua}`).digest('hex').slice(0, 32)}`;

  const existing = await supabaseRestRequest<{ id: string }[]>(
    `/project_views?project_id=eq.${encodeURIComponent(id)}&viewer_fingerprint=eq.${encodeURIComponent(fingerprint)}&select=id&limit=1`,
    { useServiceRole: true },
  );

  let counted = false;
  if (!existing.data?.length) {
    const ins = await supabaseRestRequest('/project_views', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=minimal',
      expectedErrorCodes: ['23505'],
      body: {
        project_id: id,
        user_id: ctx?.userId ?? null,
        viewer_fingerprint: fingerprint,
      },
    });
    if (!ins.error) counted = true;
  }

  const countRes = await supabaseRestRequest<{ views_count: number }[]>(
    `/projects?id=eq.${encodeURIComponent(id)}&select=views_count&limit=1`,
    { useServiceRole: true },
  );

  return NextResponse.json({
    counted,
    viewsCount: countRes.data?.[0]?.views_count ?? 0,
  });
}
