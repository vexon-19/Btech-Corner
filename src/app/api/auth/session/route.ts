import { NextResponse } from 'next/server';
import type { UserRole } from '@/types/auth';
import { isSupabaseAdminConfigured, isSupabaseConfigured } from '@/lib/supabase/config';
import { getRoleRedirectPath, setSessionCookies } from '@/lib/supabase/cookies';
import { supabaseAuthRequest, supabaseRestRequest, type SupabaseAuthUser } from '@/lib/supabase/rest';

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Authentication backend is not configured.' },
      { status: 503 },
    );
  }

  let body: { accessToken?: string; refreshToken?: string; next?: string };
  try {
    body = (await request.json()) as { accessToken?: string; refreshToken?: string; next?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid session payload.' }, { status: 400 });
  }

  if (!body.accessToken || !body.refreshToken) {
    return NextResponse.json({ error: 'Missing authentication tokens.' }, { status: 400 });
  }

  const userRes = await supabaseAuthRequest<SupabaseAuthUser>('/user', {
    method: 'GET',
    accessToken: body.accessToken,
  });

  if (userRes.error || !userRes.data?.id) {
    return NextResponse.json({ error: 'Token verification failed.' }, { status: 401 });
  }

  const userId = userRes.data.id;
  if (userRes.data.email_confirmed_at && isSupabaseAdminConfigured()) {
    await supabaseRestRequest(`/profiles?id=eq.${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      useServiceRole: true,
      body: { email_verified: true },
    });
  }

  const profileRes = await supabaseRestRequest<{ role: UserRole }[]>(
    `/profiles?id=eq.${encodeURIComponent(userId)}&select=role`,
    { accessToken: body.accessToken },
  );

  if (profileRes.error) {
    if (process.env.NODE_ENV === 'development') {
      console.error('[BTech Corner /api/auth/session Profile Query Error]', profileRes.error);
    }
    return NextResponse.json(
      {
        error:
          process.env.NODE_ENV === 'development'
            ? `Database profile lookup failed: ${profileRes.error}`
            : 'Unable to verify student profile right now. Please try again.',
      },
      { status: 500 },
    );
  }

  const profile = profileRes.data?.[0];

  const safeNext = !profile
    ? '/onboarding'
    : body.next && body.next.startsWith('/') && !body.next.startsWith('//')
      ? body.next
      : getRoleRedirectPath(profile.role);

  const response = NextResponse.json({
    success: true,
    redirectTo: safeNext,
  });

  setSessionCookies(
    response,
    {
      access_token: body.accessToken,
      refresh_token: body.refreshToken,
      expires_in: 3600,
    },
    true,
  );

  return response;
}
