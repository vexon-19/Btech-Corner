import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { getRequestOrigin, getSiteUrl, isSupabaseConfigured } from '@/lib/supabase/config';
import { supabaseAuthRequest } from '@/lib/supabase/rest';
import { forgotPasswordSchema } from '@/lib/validations/auth';

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`resend-verify:${ip}`, 4, 10 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Please wait ${limit.retryAfterSeconds}s before requesting another email.` },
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
    return NextResponse.json({ error: 'Please provide a valid email address.' }, { status: 400 });
  }

  const requestOrigin = getRequestOrigin(request);
  const siteUrl = getSiteUrl(requestOrigin);
  const redirectTo = encodeURIComponent(`${siteUrl}/auth/confirm`);

  const resendRes = await supabaseAuthRequest(`/resend?redirect_to=${redirectTo}`, {
    method: 'POST',
    body: {
      type: 'signup',
      email: parsed.data.email,
    },
  });

  if (resendRes.error) {
    return NextResponse.json({ error: resendRes.error }, { status: 400 });
  }

  return NextResponse.json({
    success: true,
    message: 'Verification email sent. Please check your inbox and spam folder.',
  });
}
