import { NextResponse } from 'next/server';
import { requireAdminApiContext } from '@/lib/admin-auth';
import { recordAdminAuditLog } from '@/lib/admin-data';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { adminCommunityActionSchema } from '@/lib/validations/admin';

export async function POST(request: Request) {
  const auth = await requireAdminApiContext();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = adminCommunityActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid moderation action.' },
      { status: 400 },
    );
  }

  const { targetType, targetId, action, reason } = parsed.data;
  const encodedId = encodeURIComponent(targetId);

  if (targetType === 'comment') {
    if (action !== 'delete') {
      return NextResponse.json(
        { error: 'Only delete moderation is supported on replies.' },
        { status: 400 },
      );
    }

    const delRes = await supabaseRestRequest<{ id: string }[]>(
      `/comments?id=eq.${encodedId}&select=id`,
      {
        method: 'DELETE',
        useServiceRole: true,
        prefer: 'return=representation',
      },
    );
    if (delRes.error) {
      return NextResponse.json({ error: delRes.error }, { status: 500 });
    }
    if (!delRes.data?.length) {
      return NextResponse.json({ error: 'Reply not found.' }, { status: 404 });
    }

    await recordAdminAuditLog({
      actorId: auth.ctx.userId,
      action: 'comment.deleted',
      targetTable: 'comments',
      targetId,
      reason,
    });

    return NextResponse.json({ success: true, message: 'Reply removed and audited.' });
  }

  if (action === 'delete') {
    const delRes = await supabaseRestRequest<{ id: string }[]>(
      `/discussions?id=eq.${encodedId}&select=id`,
      {
        method: 'DELETE',
        useServiceRole: true,
        prefer: 'return=representation',
      },
    );
    if (delRes.error) {
      return NextResponse.json({ error: delRes.error }, { status: 500 });
    }
    if (!delRes.data?.length) {
      return NextResponse.json({ error: 'Discussion not found.' }, { status: 404 });
    }

    await recordAdminAuditLog({
      actorId: auth.ctx.userId,
      action: 'discussion.deleted',
      targetTable: 'discussions',
      targetId,
      reason,
    });

    return NextResponse.json({ success: true, message: 'Discussion removed permanently.' });
  }

  const patchData: Record<string, unknown> = {};
  if (action === 'pin') patchData.is_pinned = true;
  if (action === 'unpin') patchData.is_pinned = false;
  if (action === 'hide') {
    patchData.is_hidden = true;
    patchData.moderation_reason = reason;
    patchData.moderated_by = auth.ctx.userId;
    patchData.moderated_at = new Date().toISOString();
  }
  if (action === 'restore') {
    patchData.is_hidden = false;
    patchData.moderation_reason = null;
    patchData.moderated_by = auth.ctx.userId;
    patchData.moderated_at = new Date().toISOString();
  }

  const patchRes = await supabaseRestRequest<{ id: string }[]>(
    `/discussions?id=eq.${encodedId}&select=id`,
    {
      method: 'PATCH',
      useServiceRole: true,
      prefer: 'return=representation',
      expectedErrorCodes: ['42703', 'PGRST204'],
      body: patchData,
    },
  );

  if (patchRes.error) {
    return NextResponse.json(
      { error: patchRes.error || 'Could not apply discussion moderation.' },
      { status: 500 },
    );
  }
  if (!patchRes.data?.length) {
    return NextResponse.json({ error: 'Discussion not found.' }, { status: 404 });
  }

  await recordAdminAuditLog({
    actorId: auth.ctx.userId,
    action: `discussion.${action}`,
    targetTable: 'discussions',
    targetId,
    reason,
  });

  return NextResponse.json({ success: true, message: `Discussion updated (${action}).` });
}
