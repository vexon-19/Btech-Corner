import { NextResponse } from 'next/server';
import type { UserRole } from '@/types/auth';
import { isSupabaseAdminConfigured, isSupabaseConfigured } from '@/lib/supabase/config';
import { getRoleRedirectPath, setSessionCookies } from '@/lib/supabase/cookies';
import {
  supabaseAuthRequest,
  supabaseRestRequest,
  type SupabaseAuthSession,
} from '@/lib/supabase/rest';

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Authentication backend is not configured.' },
      { status: 503 },
    );
  }

  let body: { tokenHash?: string; type?: string; next?: string };
  try {
    body = (await request.json()) as { tokenHash?: string; type?: string; next?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid verification request.' }, { status: 400 });
  }

  if (!body.tokenHash || !body.type) {
    return NextResponse.json({ error: 'Missing verification token.' }, { status: 400 });
  }

  const verifyRes = await supabaseAuthRequest<SupabaseAuthSession>('/verify', {
    method: 'POST',
    body: {
      token_hash: body.tokenHash,
      type: body.type,
    },
  });

  if (verifyRes.error || !verifyRes.data?.access_token || !verifyRes.data.user?.id) {
    return NextResponse.json(
      { error: verifyRes.error || 'Verification link is invalid or has expired.' },
      { status: 400 },
    );
  }

  const session = verifyRes.data;
  const userId = session.user.id;

  if (session.user.email_confirmed_at && isSupabaseAdminConfigured()) {
    await supabaseRestRequest(`/profiles?id=eq.${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      useServiceRole: true,
      body: { email_verified: true },
    });
  }

  const profileRes = await supabaseRestRequest<{ role: UserRole }[]>(
    `/profiles?id=eq.${encodeURIComponent(userId)}&select=role`,
    { accessToken: session.access_token },
  );

  if (profileRes.error) {
    if (process.env.NODE_ENV === 'development') {
      console.error('[BTech Corner /api/auth/verify-token Profile Query Error]', profileRes.error);
    }
    return NextResponse.json(
      {
        error:
          process.env.NODE_ENV === 'development'
            ? `Database profile lookup failed: ${profileRes.error}`
            : 'Email verified, but profile lookup failed. Please sign in again.',
      },
      { status: 500 },
    );
  }

  const profile = profileRes.data?.[0];

  const safeNext =
    body.type === 'recovery'
      ? '/reset-password'
      : !profile
        ? '/onboarding'
        : body.next && body.next.startsWith('/') && !body.next.startsWith('//')
          ? body.next
          : getRoleRedirectPath(profile.role);

  const response = NextResponse.json({
    success: true,
    redirectTo: safeNext,
  });

  setSessionCookies(response, session, true);
  return response;
}
