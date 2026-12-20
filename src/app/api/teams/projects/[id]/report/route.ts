import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { projectReportSchema } from '@/lib/validations/teams';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Sign in to report a project.' }, { status: 401 });
  }
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: 'Server database configuration missing.' }, { status: 503 });
  }

  const rl = checkRateLimit(`project-report:${ctx.userId}:${getClientIp(request)}`, 6, 30 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Report rate limit reached. Try again in ${rl.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid report payload.' }, { status: 400 });
  }

  const parsed = projectReportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Provide a valid reason.' },
      { status: 400 },
    );
  }

  const projRes = await supabaseRestRequest<{ id: string }[]>(
    `/projects?id=eq.${encodeURIComponent(id)}&select=id&limit=1`,
    { useServiceRole: true },
  );
  if (!projRes.data?.length) {
    return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
  }

  const ins = await supabaseRestRequest('/project_reports', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=minimal',
    body: {
      project_id: id,
      reporter_id: ctx.userId,
      reason: parsed.data.reason,
      details: parsed.data.details,
      status: 'open',
    },
  });

  if (ins.error) {
    return NextResponse.json({ error: ins.error }, { status: 400 });
  }

  revalidatePath('/admin/teams');
  return NextResponse.json({
    success: true,
    message: 'Report submitted for administrator review. Thank you!',
  });
}
