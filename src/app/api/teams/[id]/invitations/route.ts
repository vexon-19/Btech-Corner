import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { generateInviteCode, recordTeamActivity, resolveTeamAccess } from '@/lib/teams-mutations';

const createInviteSchema = z.object({
  mode: z.enum(['rotate_primary', 'create_link']).default('create_link'),
  roleToAssign: z.enum(['member', 'viewer']).optional().default('member'),
  maxUses: z.coerce.number().int().min(1).max(50).nullable().optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const access = await resolveTeamAccess(id);
  if (!access.ok) return access.response;

  if (!access.permissions.canManageInvitations) {
    return NextResponse.json(
      { error: 'Only Owner or Co-leader can manage team invitations.' },
      { status: 403 },
    );
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = createInviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid invitation parameters.' }, { status: 400 });
  }

  const newCode = generateInviteCode();

  if (parsed.data.mode === 'rotate_primary') {
    await Promise.all([
      supabaseRestRequest(`/teams?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=minimal',
        body: { invite_code: newCode },
      }),
      supabaseRestRequest('/team_invitations', {
        method: 'POST',
        useServiceRole: true,
        prefer: 'return=minimal',
        body: {
          team_id: id,
          code: newCode,
          created_by: access.ctx.userId,
          role_to_assign: 'member',
          is_active: true,
        },
      }),
      recordTeamActivity({
        teamId: id,
        actorId: access.ctx.userId,
        eventType: 'invite.rotated',
        summary: `${access.ctx.profile.fullName} generated a fresh team invitation code.`,
      }),
    ]);

    revalidatePath(`/teams/${id}`);
    return NextResponse.json({ success: true, code: newCode, invitePath: `/teams/join/${newCode}` });
  }

  const insertRes = await supabaseRestRequest<{ id: string; code: string }[]>('/team_invitations', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=representation',
    body: {
      team_id: id,
      code: newCode,
      created_by: access.ctx.userId,
      role_to_assign: parsed.data.roleToAssign,
      max_uses: parsed.data.maxUses ?? null,
      is_active: true,
    },
  });

  if (insertRes.error) {
    return NextResponse.json({ error: insertRes.error }, { status: 400 });
  }

  await recordTeamActivity({
    teamId: id,
    actorId: access.ctx.userId,
    eventType: 'invite.created',
    summary: `${access.ctx.profile.fullName} created a new ${parsed.data.roleToAssign} invitation link.`,
  });

  revalidatePath(`/teams/${id}`);
  return NextResponse.json({
    success: true,
    invitation: insertRes.data?.[0],
    code: newCode,
    invitePath: `/teams/join/${newCode}`,
  });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const access = await resolveTeamAccess(id);
  if (!access.ok) return access.response;

  if (!access.permissions.canManageInvitations) {
    return NextResponse.json({ error: 'Not authorized to revoke invitations.' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const inviteId = searchParams.get('inviteId');
  if (!inviteId) {
    return NextResponse.json({ error: 'Missing inviteId.' }, { status: 400 });
  }

  await supabaseRestRequest(
    `/team_invitations?id=eq.${encodeURIComponent(inviteId)}&team_id=eq.${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      useServiceRole: true,
      prefer: 'return=minimal',
      body: { is_active: false },
    },
  );

  revalidatePath(`/teams/${id}`);
  return NextResponse.json({ success: true });
}
