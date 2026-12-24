import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { getRequestOrigin, getSiteUrl, isSupabaseConfigured } from '@/lib/supabase/config';
import { supabaseAuthRequest } from '@/lib/supabase/rest';
import { forgotPasswordSchema } from '@/lib/validations/auth';

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`forgot-password:${ip}`, 5, 10 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Please wait ${limit.retryAfterSeconds}s before requesting another reset link.` },
      { status: 429 },
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Authentication backend is not configured yet.' },
      { status: 503 },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  const parsed = forgotPasswordSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Please enter a valid email address.' },
      { status: 400 },
    );
  }

  const requestOrigin = getRequestOrigin(request);
  const siteUrl = getSiteUrl(requestOrigin);
  const redirectTo = encodeURIComponent(`${siteUrl}/auth/confirm?next=/reset-password`);

  await supabaseAuthRequest(`/recover?redirect_to=${redirectTo}`, {
    method: 'POST',
    body: { email: parsed.data.email },
  });

  // Always return neutral confirmation to prevent email enumeration
  return NextResponse.json({
    success: true,
    message:
      'If an account exists for that email address, a password reset link has been sent.',
  });
}
