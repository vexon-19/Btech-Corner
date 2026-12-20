import { NextResponse } from 'next/server';
import { getAuthUserEmailById } from '@/lib/admin-bootstrap';
import { isAdminRole } from '@/lib/admin-auth';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseAuthRequest, supabaseRestRequest } from '@/lib/supabase/rest';
import { adminForgotPasswordSchema } from '@/lib/validations/admin';

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`admin-forgot:${ip}`, 5, 10 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many reset requests. Wait ${limit.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: 'Server authentication service is not fully configured.' },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = adminForgotPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Enter a valid username.' },
      { status: 400 },
    );
  }

  const normalized = parsed.data.username.trim().toUpperCase();
  const res = await supabaseRestRequest<{ id: string; role: string }[]>(
    `/profiles?admin_username=ilike.${encodeURIComponent(normalized)}&select=id,role&limit=1`,
    { useServiceRole: true },
  );

  const profile = res.data?.[0];
  if (profile && isAdminRole(profile.role)) {
    const email = await getAuthUserEmailById(profile.id);
    if (email && !email.endsWith('.local') && !email.endsWith('.app')) {
      const origin = new URL(request.url).origin;
      await supabaseAuthRequest('/recover', {
        method: 'POST',
        body: {
          email,
          redirect_to: `${origin}/auth/confirm?next=/reset-password`,
        },
      });
    }
  }

  return NextResponse.json({
    success: true,
    message:
      'If an administrator account with a verified recovery email matches that username, a password recovery link has been dispatched.',
  });
}
