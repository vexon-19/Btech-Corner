import { NextResponse } from 'next/server';
import { requireAdminApiContext } from '@/lib/admin-auth';
import { recordAdminAuditLog } from '@/lib/admin-data';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { adminRoleUpdateSchema } from '@/lib/validations/admin';
import type { UserRole } from '@/types/auth';

export async function PATCH(request: Request) {
  // Strictly Super Admin ONLY — ordinary admins, moderators, and students get 403
  const auth = await requireAdminApiContext({ requireSuperAdmin: true });
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  const parsed = adminRoleUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid role assignment payload.' },
      { status: 400 },
    );
  }

  const { userId, role, adminUsername, reason } = parsed.data;

  if (userId === auth.ctx.userId && role !== 'super_admin') {
    return NextResponse.json(
      { error: 'Super Admin cannot self-demote from active control session.' },
      { status: 400 },
    );
  }

  const targetRes = await supabaseRestRequest<{ id: string; full_name: string; role: UserRole }[]>(
    `/profiles?id=eq.${encodeURIComponent(userId)}&select=id,full_name,role&limit=1`,
    { useServiceRole: true },
  );
  const target = targetRes.data?.[0];
  if (!target) {
    return NextResponse.json({ error: 'Target account not found.' }, { status: 404 });
  }

  const cleanUsername =
    role === 'admin' || role === 'super_admin'
      ? adminUsername?.trim().toUpperCase() || null
      : null;

  const patchRes = await supabaseRestRequest<{ id: string; role: UserRole }[]>(
    `/profiles?id=eq.${encodeURIComponent(userId)}&select=id,role`,
    {
      method: 'PATCH',
      useServiceRole: true,
      prefer: 'return=representation',
      body: {
        role,
        admin_username: cleanUsername,
      },
    },
  );

  if (patchRes.error || !patchRes.data?.length) {
    return NextResponse.json(
      { error: patchRes.error || 'Could not persist role update.' },
      { status: 500 },
    );
  }

  await Promise.all([
    recordAdminAuditLog({
      actorId: auth.ctx.userId,
      action: 'role.updated',
      targetTable: 'profiles',
      targetId: userId,
      reason,
      metadata: {
        targetName: target.full_name,
        previousRole: target.role,
        newRole: role,
        adminUsername: cleanUsername,
      },
    }),
    supabaseRestRequest('/notifications', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=minimal',
      body: {
        user_id: userId,
        title: 'Account Role Updated',
        body: `Your platform permissions were updated to "${role.replace('_', ' ')}".`,
        link_href: role === 'admin' || role === 'super_admin' ? '/admin' : role === 'moderator' ? '/moderator' : '/dashboard',
      },
    }),
  ]);

  return NextResponse.json({
    success: true,
    message: `${target.full_name} updated to ${role.replace('_', ' ')}.`,
  });
}
