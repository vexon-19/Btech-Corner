import { NextResponse } from 'next/server';
import { getResourceRawPaths } from '@/lib/resources';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { resourceReportSchema } from '@/lib/validations/resource';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Please sign in to report a resource.' }, { status: 401 });
  }

  const raw = await getResourceRawPaths(id);
  if (!raw || raw.status !== 'approved') {
    return NextResponse.json({ error: 'Only approved resources can be reported.' }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid report payload.' }, { status: 400 });
  }

  const parsed = resourceReportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Provide a valid report reason.', fieldErrors: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const insertRes = await supabaseRestRequest('/reports', {
    method: 'POST',
    accessToken: ctx.accessToken,
    prefer: 'return=minimal',
    body: {
      resource_id: id,
      reporter_id: ctx.userId,
      reason: parsed.data.reason,
      details: parsed.data.details,
    },
  });

  if (insertRes.error) {
    return NextResponse.json({ error: insertRes.error }, { status: 400 });
  }

  return NextResponse.json({
    success: true,
    message: 'Report submitted for moderator review. Thank you for keeping the library accurate.',
  });
}
