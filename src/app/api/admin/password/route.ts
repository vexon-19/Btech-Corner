import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { requireAdminApiContext } from '@/lib/admin-auth';
import { getAuthUserEmailById } from '@/lib/admin-bootstrap';
import { recordAdminAuditLog } from '@/lib/admin-data';
import { getSupabaseConfig } from '@/lib/supabase/config';
import { supabaseAuthRequest } from '@/lib/supabase/rest';
import { adminChangePasswordSchema } from '@/lib/validations/admin';

export async function POST(request: Request) {
  const auth = await requireAdminApiContext();
  if (!auth.ok) return auth.response;

  const cfg = getSupabaseConfig();
  if (!cfg) {
    return NextResponse.json({ error: 'Authentication backend missing.' }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid payload.' }, { status: 400 });
  }

  const parsed = adminChangePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || 'Password does not meet requirements.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const email = (await getAuthUserEmailById(auth.ctx.userId)) || auth.ctx.email;
  if (!email) {
    return NextResponse.json({ error: 'Unable to verify administrator email.' }, { status: 400 });
  }

  // Re-authenticate current password cleanly via Supabase Auth before updating credentials
  const cookieStore = await cookies();
  const verifyClient = createServerClient(cfg.url, cfg.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll() {
        // Verification-only check
      },
    },
  });

  const { error: verifyErr } = await verifyClient.auth.signInWithPassword({
    email,
    password: parsed.data.currentPassword,
  });

  if (verifyErr) {
    return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 401 });
  }

  const updateRes = await supabaseAuthRequest('/user', {
    method: 'PUT',
    accessToken: auth.ctx.accessToken,
    body: { password: parsed.data.newPassword },
  });

  if (updateRes.error) {
    return NextResponse.json({ error: updateRes.error }, { status: 400 });
  }

  await recordAdminAuditLog({
    actorId: auth.ctx.userId,
    action: 'admin.password_changed',
    targetTable: 'profiles',
    targetId: auth.ctx.userId,
    reason: 'Administrator rotated account password cleanly inside Control Center',
  });

  return NextResponse.json({
    success: true,
    message: 'Administrator password updated cleanly.',
  });
}
