import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import type { AccentColor, ThemeMode } from '@/types';
import type { UserRole } from '@/types/auth';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import {
  checkFailedLoginAndAlert,
  extractRequestClientMeta,
  recordSecurityEvent,
  resolveSuspensionExpiryIfNeeded,
} from '@/lib/security-monitor';
import { getSupabaseConfig, isSupabaseAdminConfigured } from '@/lib/supabase/config';
import {
  AUTH_NO_STORE_HEADERS,
  getRoleRedirectPath,
  normalizeSsrCookieOptions,
  setSessionCookies,
  shouldUseSecureCookie,
} from '@/lib/supabase/cookies';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { loginSchema } from '@/lib/validations/auth';

interface LoginProfileRow {
  id: string;
  role: UserRole;
  is_suspended: boolean;
  suspension_reason?: string | null;
  suspended_until?: string | null;
  email_verified: boolean;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return 'user';
  return `${local.slice(0, 2)}***@${domain}`;
}

interface LoginPreferencesRow {
  theme_mode: ThemeMode;
  accent_color: AccentColor;
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`login:${ip}`, 15, 5 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many sign-in attempts. Wait ${limit.retryAfterSeconds}s and try again.` },
      { status: 429 },
    );
  }

  const cfg = getSupabaseConfig();
  if (!cfg) {
    return NextResponse.json(
      {
        code: 'SUPABASE_NOT_CONFIGURED',
        error: 'Authentication backend is not configured yet.',
      },
      { status: 503 },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid login payload.' }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'Please enter a valid email and password.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const { email, password, rememberMe } = parsed.data;
  const cookieStore = await cookies();
  const ssrCookies: { name: string; value: string; options: CookieOptions }[] = [];

  const supabase = createServerClient(cfg.url, cfg.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        ssrCookies.push(...cookiesToSet);
      },
    },
  });

  const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  const clientMeta = extractRequestClientMeta(request);

  if (authError || !authData.session || !authData.user) {
    const rawMsg = authError?.message || 'Invalid email or password.';
    const isUnverified = rawMsg.toLowerCase().includes('email not confirmed');
    await checkFailedLoginAndAlert({
      portal: 'student',
      identifierLabel: maskEmail(email),
      ipHash: clientMeta.ipHash,
      userAgent: clientMeta.userAgent,
      reason: rawMsg,
    });
    return NextResponse.json(
      {
        code: isUnverified ? 'EMAIL_NOT_VERIFIED' : 'INVALID_CREDENTIALS',
        error: isUnverified
          ? 'Please verify your email address before signing in.'
          : rawMsg,
      },
      { status: isUnverified ? 403 : 401 },
    );
  }

  const session = authData.session;
  const userId = authData.user.id;

  if (!authData.user.email_confirmed_at) {
    await supabase.auth.signOut({ scope: 'local' });
    return NextResponse.json(
      {
        code: 'EMAIL_NOT_VERIFIED',
        error: 'Please verify your email address before accessing your account.',
      },
      { status: 403 },
    );
  }

  let profileRes = await supabaseRestRequest<LoginProfileRow[]>(
    `/profiles?id=eq.${encodeURIComponent(userId)}&select=id,role,is_suspended,suspension_reason,suspended_until,email_verified`,
    { accessToken: session.access_token, expectedErrorCodes: ['42703', 'PGRST204'] },
  );
  if (profileRes.error && (profileRes.code === '42703' || profileRes.code === 'PGRST204')) {
    profileRes = await supabaseRestRequest<LoginProfileRow[]>(
      `/profiles?id=eq.${encodeURIComponent(userId)}&select=id,role,is_suspended,email_verified`,
      { accessToken: session.access_token },
    );
  }
  const prefsRes = await supabaseRestRequest<LoginPreferencesRow[]>(
    `/user_preferences?user_id=eq.${encodeURIComponent(userId)}&select=theme_mode,accent_color`,
    { accessToken: session.access_token },
  );

  if (profileRes.error) {
    if (process.env.NODE_ENV === 'development') {
      console.error('[BTech Corner /api/auth/login Profile Query Error]', profileRes.error);
    }
    return NextResponse.json(
      {
        error:
          process.env.NODE_ENV === 'development'
            ? `Database profile lookup failed: ${profileRes.error}`
            : 'Unable to load student profile right now. Please try again.',
      },
      { status: 500 },
    );
  }

  if (prefsRes.error && process.env.NODE_ENV === 'development') {
    console.warn('[BTech Corner /api/auth/login Preferences Query Error]', prefsRes.error);
  }

  const profile = profileRes.data?.[0];
  if (!profile) {
    return NextResponse.json(
      { error: 'Student profile record was not found. Contact platform support.' },
      { status: 403 },
    );
  }

  if (profile.is_suspended) {
    const restored = await resolveSuspensionExpiryIfNeeded({
      userId,
      isSuspended: profile.is_suspended,
      suspendedUntil: profile.suspended_until ?? null,
      reason: profile.suspension_reason ?? null,
    });
    if (!restored) {
      await supabase.auth.signOut({ scope: 'local' });
      await recordSecurityEvent({
        eventType: 'auth_suspended_login_blocked',
        severity: 'low',
        actorUserId: userId,
        actorEmail: maskEmail(email),
        ipHash: clientMeta.ipHash,
        userAgent: clientMeta.userAgent,
        targetPath: '/api/auth/login',
        summary: `Blocked login for suspended account (${maskEmail(email)})`,
        metadata: {
          reason: profile.suspension_reason ?? null,
          suspendedUntil: profile.suspended_until ?? null,
        },
      });
      const untilText = profile.suspended_until
        ? ` Until ${new Date(profile.suspended_until).toLocaleString('en-IN')}.`
        : '';
      return NextResponse.json(
        {
          code: 'SUSPENDED',
          suspensionReason: profile.suspension_reason ?? null,
          suspendedUntil: profile.suspended_until ?? null,
          error: profile.suspension_reason
            ? `Account suspended: ${profile.suspension_reason}.${untilText}`
            : `This account has been suspended by an administrator.${untilText}`,
        },
        { status: 403 },
      );
    }
  }

  if (!profile.email_verified && isSupabaseAdminConfigured()) {
    await supabaseRestRequest(`/profiles?id=eq.${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      useServiceRole: true,
      body: { email_verified: true },
    });
  }

  const prefRow = prefsRes.data?.[0];
  const response = NextResponse.json(
    {
      success: true,
      role: profile.role,
      redirectTo: getRoleRedirectPath(profile.role),
      preferences: {
        mode: prefRow?.theme_mode ?? 'light',
        accent: prefRow?.accent_color ?? 'blue',
      },
    },
    { headers: AUTH_NO_STORE_HEADERS },
  );

  const secure = shouldUseSecureCookie(request);
  ssrCookies.forEach(({ name, value, options }) => {
    response.cookies.set(name, value, normalizeSsrCookieOptions(options, value, rememberMe, secure));
  });
  setSessionCookies(response, session, rememberMe, { secure });
  return response;
}
