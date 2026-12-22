import { NextResponse } from 'next/server';
import type { UserRole } from '@/types/auth';
import { sanitizeInternalRedirectPath } from '@/lib/safe-redirect';
import { resolveSuspensionExpiryIfNeeded } from '@/lib/security-monitor';
import { isSupabaseAdminConfigured, isSupabaseConfigured } from '@/lib/supabase/config';
import {
  AUTH_NO_STORE_HEADERS,
  getRoleRedirectPath,
  setSessionCookies,
  shouldUseSecureCookie,
} from '@/lib/supabase/cookies';
import { supabaseAuthRequest, supabaseRestRequest, type SupabaseAuthUser } from '@/lib/supabase/rest';

interface SessionProfileRow {
  role: UserRole;
  is_suspended?: boolean;
  suspension_reason?: string | null;
  suspended_until?: string | null;
}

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

  let profileRes = await supabaseRestRequest<SessionProfileRow[]>(
    `/profiles?id=eq.${encodeURIComponent(userId)}&select=role,is_suspended,suspension_reason,suspended_until`,
    { accessToken: body.accessToken, expectedErrorCodes: ['42703', 'PGRST204'] },
  );
  if (profileRes.error && (profileRes.code === '42703' || profileRes.code === 'PGRST204')) {
    profileRes = await supabaseRestRequest<SessionProfileRow[]>(
      `/profiles?id=eq.${encodeURIComponent(userId)}&select=role,is_suspended`,
      { accessToken: body.accessToken },
    );
  }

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

  if (profile?.is_suspended) {
    const restored = await resolveSuspensionExpiryIfNeeded({
      userId,
      isSuspended: profile.is_suspended,
      suspendedUntil: profile.suspended_until ?? null,
      reason: profile.suspension_reason ?? null,
    });
    if (!restored) {
      return NextResponse.json(
        {
          code: 'SUSPENDED',
          error: profile.suspension_reason
            ? `Account suspended: ${profile.suspension_reason}.`
            : 'This account has been suspended by an administrator.',
        },
        { status: 403 },
      );
    }
  }

  const safeNext = !profile
    ? '/onboarding'
    : sanitizeInternalRedirectPath(body.next, getRoleRedirectPath(profile.role));

  const response = NextResponse.json(
    {
      success: true,
      redirectTo: safeNext,
    },
    { headers: AUTH_NO_STORE_HEADERS },
  );

  setSessionCookies(
    response,
    {
      access_token: body.accessToken,
      refresh_token: body.refreshToken,
      expires_in: 3600,
    },
    true,
    { secure: shouldUseSecureCookie(request) },
  );

  return response;
}
