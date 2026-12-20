import { NextResponse } from 'next/server';
import { requireAdminApiContext } from '@/lib/admin-auth';
import { recordAdminAuditLog } from '@/lib/admin-data';
import { getShreeAdminAnalytics } from '@/lib/shree-ai';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { shreeAdminConfigSchema } from '@/lib/validations/shree';

export async function GET() {
  const auth = await requireAdminApiContext();
  if (!auth.ok) return auth.response;

  const analytics = await getShreeAdminAnalytics();
  return NextResponse.json(analytics);
}

export async function PATCH(request: Request) {
  // Strictly Super Admin ONLY — platform-wide SHREE AI enable/prompt controls
  const auth = await requireAdminApiContext({ requireSuperAdmin: true });
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid configuration payload.' }, { status: 400 });
  }

  const parsed = shreeAdminConfigSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Validation failed.' },
      { status: 400 },
    );
  }

  const patchRes = await supabaseRestRequest('/platform_settings?id=eq.1', {
    method: 'PATCH',
    useServiceRole: true,
    expectedErrorCodes: ['42P01', '42703', 'PGRST204', 'PGRST205'],
    body: {
      shree_enabled: parsed.data.shreeEnabled,
      shree_welcome_message: parsed.data.welcomeMessage,
      shree_suggested_prompts: parsed.data.suggestedPrompts,
      updated_by: auth.ctx.userId,
    },
  });

  if (
    patchRes.error &&
    (patchRes.code === '42703' ||
      patchRes.code === 'PGRST204' ||
      patchRes.code === '42P01' ||
      patchRes.code === 'PGRST205')
  ) {
    return NextResponse.json(
      {
        error:
          'Apply SQL migration 0009_shree_ai_assistant.sql in Supabase SQL Editor before persisting SHREE Admin settings.',
      },
      { status: 503 },
    );
  }

  if (patchRes.error) {
    return NextResponse.json({ error: patchRes.error }, { status: 500 });
  }

  await recordAdminAuditLog({
    actorId: auth.ctx.userId,
    action: 'shree.settings_updated',
    targetTable: 'platform_settings',
    targetId: '1',
    reason: parsed.data.shreeEnabled
      ? 'Updated SHREE AI prompts/welcome and kept assistant active'
      : 'Disabled SHREE AI assistant platform-wide',
    metadata: {
      shreeEnabled: parsed.data.shreeEnabled,
      promptsCount: parsed.data.suggestedPrompts.length,
    },
  });

  return NextResponse.json({
    success: true,
    message: 'SHREE AI settings updated and recorded in audit logs.',
  });
}
