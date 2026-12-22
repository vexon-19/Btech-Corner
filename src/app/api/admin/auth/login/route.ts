import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  ensureSuperAdminBootstrap,
  getAuthUserDetailsById,
  getConfiguredBootstrapUsername,
  isConfiguredBootstrapPassword,
  syncUnactivatedBootstrapUserPassword,
} from '@/lib/admin-bootstrap';
import { isAdminRole } from '@/lib/admin-auth';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { checkFailedLoginAndAlert, extractRequestClientMeta } from '@/lib/security-monitor';
import { getSupabaseConfig, isSupabaseAdminConfigured } from '@/lib/supabase/config';
import {
  AUTH_NO_STORE_HEADERS,
  normalizeSsrCookieOptions,
  setSessionCookies,
  shouldUseSecureCookie,
} from '@/lib/supabase/cookies';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { adminLoginSchema } from '@/lib/validations/admin';
import type { UserRole } from '@/types/auth';

interface AdminProfileLookupRow {
  id: string;
  role: UserRole;
  is_suspended: boolean;
  admin_username: string | null;
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rate = checkRateLimit(`admin-login:${ip}`, 10, 5 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Too many admin sign-in attempts. Wait ${rate.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  const cfg = getSupabaseConfig();
  if (!cfg || !isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: 'Server administrative authentication configuration is incomplete.' },
      { status: 503 },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid login payload.' }, { status: 400 });
  }

  const parsed = adminLoginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || 'Invalid credentials payload.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const normalizedUsername = parsed.data.username.trim().toUpperCase();
  const configuredBootstrapUsername = getConfiguredBootstrapUsername();
  const isDev = process.env.NODE_ENV !== 'production';
  const clientMeta = extractRequestClientMeta(request);

  // Look up existing admin profile by exact uppercase admin_username
  let lookupRes = await supabaseRestRequest<AdminProfileLookupRow[]>(
    `/profiles?admin_username=eq.${encodeURIComponent(normalizedUsername)}&select=id,role,is_suspended,admin_username&limit=1`,
    {
      useServiceRole: true,
      expectedErrorCodes: ['42703', 'PGRST204'],
    },
  );

  if (!lookupRes.error && (!lookupRes.data || lookupRes.data.length === 0) && !/[%_]/.test(normalizedUsername)) {
    lookupRes = await supabaseRestRequest<AdminProfileLookupRow[]>(
      `/profiles?admin_username=ilike.${encodeURIComponent(normalizedUsername)}&select=id,role,is_suspended,admin_username&limit=1`,
      {
        useServiceRole: true,
        expectedErrorCodes: ['42703', 'PGRST204'],
      },
    );
  }

  if (lookupRes.error && (lookupRes.code === '42703' || lookupRes.code === 'PGRST204')) {
    return NextResponse.json(
      {
        error:
          'Database schema needs SQL migration 0008_super_admin_control_center.sql before Admin Login works.',
      },
      { status: 503 },
    );
  }

  if (lookupRes.error) {
    console.error('[BTech Corner Admin Login] Profile lookup error:', {
      status: lookupRes.status,
      code: lookupRes.code,
      message: lookupRes.error,
    });
    return NextResponse.json(
      {
        error: isDev
          ? `Admin profile lookup failed (${lookupRes.code || lookupRes.status}): ${lookupRes.error}`
          : 'Unable to verify administrator account right now.',
      },
      { status: 500 },
    );
  }

  let adminProfile = lookupRes.data?.[0];

  // Auto-bootstrap initial Super Admin idempotently when not yet linked
  if (!adminProfile && normalizedUsername === configuredBootstrapUsername) {
    const boot = await ensureSuperAdminBootstrap();
    if (!boot.ok) {
      console.error('[BTech Corner Admin Login] Super Admin bootstrap failed:', {
        code: boot.code,
        error: boot.error,
      });
      return NextResponse.json(
        { error: boot.error || 'Super Admin bootstrap is not configured.' },
        { status: 503 },
      );
    }

    lookupRes = await supabaseRestRequest<AdminProfileLookupRow[]>(
      `/profiles?admin_username=eq.${encodeURIComponent(normalizedUsername)}&select=id,role,is_suspended,admin_username&limit=1`,
      { useServiceRole: true },
    );
    adminProfile = lookupRes.data?.[0];
  }

  if (!adminProfile) {
    console.warn('[BTech Corner Admin Login] Unknown admin username attempted:', {
      username: normalizedUsername,
    });
    await checkFailedLoginAndAlert({
      portal: 'admin',
      identifierLabel: normalizedUsername,
      ipHash: clientMeta.ipHash,
      userAgent: clientMeta.userAgent,
      reason: 'Unknown admin username',
    });
    return NextResponse.json(
      {
        error: isDev
          ? `No administrator profile exists for username "${normalizedUsername}".`
          : 'Invalid administrator username or password.',
      },
      { status: 401 },
    );
  }

  if (!isAdminRole(adminProfile.role)) {
    console.warn('[BTech Corner Admin Login] Non-admin role blocked from admin login:', {
      username: normalizedUsername,
      role: adminProfile.role,
    });
    await checkFailedLoginAndAlert({
      portal: 'admin',
      identifierLabel: `${normalizedUsername} (role:${adminProfile.role})`,
      ipHash: clientMeta.ipHash,
      userAgent: clientMeta.userAgent,
      reason: 'Non-admin role attempted admin portal login',
    });
    return NextResponse.json(
      { error: 'This account does not hold Administrator or Super Admin privileges.' },
      { status: 403 },
    );
  }

  if (adminProfile.is_suspended) {
    return NextResponse.json(
      { error: 'This administrator account has been suspended.' },
      { status: 403 },
    );
  }

  const authDetails = await getAuthUserDetailsById(adminProfile.id);
  if (!authDetails?.email) {
    console.error('[BTech Corner Admin Login] Linked Supabase Auth identity not found:', {
      profileId: adminProfile.id,
      username: normalizedUsername,
    });
    return NextResponse.json(
      { error: 'Unable to locate linked Supabase Auth identity for this administrator.' },
      { status: 401 },
    );
  }

  const authEmail = authDetails.email;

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

  let { data: authData, error: authError } = await supabase.auth.signInWithPassword({
    email: authEmail,
    password: parsed.data.password,
  });

  // If the initial Super Admin has NEVER completed activation (`last_sign_in_at IS NULL`) and the
  // user submits the exact configured server `ADMIN_BOOTSTRAP_PASSWORD` (e.g. after updating
  // `.env.local`), sync that unactivated bootstrap user cleanly once before signing in.
  if (
    authError &&
    normalizedUsername === configuredBootstrapUsername &&
    authDetails.lastSignInAt === null &&
    isConfiguredBootstrapPassword(parsed.data.password)
  ) {
    console.info('[BTech Corner Admin Login] Syncing unactivated initial Super Admin bootstrap credential.');
    const syncRes = await syncUnactivatedBootstrapUserPassword({
      userId: adminProfile.id,
      expectedBootstrapUsername: configuredBootstrapUsername,
      newPassword: parsed.data.password,
    });

    if (syncRes.ok) {
      ssrCookies.length = 0;
      const retry = await supabase.auth.signInWithPassword({
        email: authEmail,
        password: parsed.data.password,
      });
      authData = retry.data;
      authError = retry.error;
    } else {
      console.error('[BTech Corner Admin Login] Bootstrap credential sync failed:', syncRes.error);
    }
  }

  if (authError || !authData.session || !authData.user) {
    const authErrCode = (authError as { code?: string } | null)?.code ?? 'unknown';
    const authErrStatus = authError?.status ?? 401;
    const authErrMessage = authError?.message ?? 'Sign-in failed.';

    console.warn('[BTech Corner Admin Login] Supabase Auth password check failed:', {
      username: normalizedUsername,
      authStatus: authErrStatus,
      authCode: authErrCode,
      authMessage: authErrMessage,
      emailConfirmed: authDetails.emailConfirmed,
      previouslyActivated: authDetails.lastSignInAt !== null,
      providers: authDetails.providers,
    });

    await Promise.allSettled([
      supabaseRestRequest('/admin_audit_logs', {
        method: 'POST',
        useServiceRole: true,
        prefer: 'return=minimal',
        body: {
          actor_id: adminProfile.id,
          action: 'admin.login_failed',
          target_table: 'profiles',
          target_id: adminProfile.id,
          reason: `Supabase Auth rejected login (${authErrCode}): ${authErrMessage}`,
          metadata: {
            username: normalizedUsername,
            authCode: authErrCode,
            authStatus: authErrStatus,
          },
        },
      }),
      checkFailedLoginAndAlert({
        portal: 'admin',
        identifierLabel: normalizedUsername,
        ipHash: clientMeta.ipHash,
        userAgent: clientMeta.userAgent,
        reason: `${authErrCode}: ${authErrMessage}`,
      }),
    ]);

    const devDetail =
      normalizedUsername === configuredBootstrapUsername && authDetails.lastSignInAt === null
        ? `${authErrMessage} (code: ${authErrCode}). Entered password also did not match current server ADMIN_BOOTSTRAP_PASSWORD.`
        : normalizedUsername === configuredBootstrapUsername && authDetails.lastSignInAt !== null
          ? `${authErrMessage} (code: ${authErrCode}). This Super Admin account is already activated; use its live Supabase Auth password.`
          : `${authErrMessage} (code: ${authErrCode}).`;

    return NextResponse.json(
      {
        error: isDev
          ? `Authentication failed: ${devDetail}`
          : 'Invalid administrator username or password.',
      },
      { status: 401 },
    );
  }

  await supabaseRestRequest('/admin_audit_logs', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=minimal',
    body: {
      actor_id: adminProfile.id,
      action: 'admin.login_success',
      target_table: 'profiles',
      target_id: adminProfile.id,
      reason: 'Authenticated via Admin Control Center portal',
      metadata: { role: adminProfile.role, username: normalizedUsername },
    },
  });

  const response = NextResponse.json(
    {
      success: true,
      role: adminProfile.role,
      redirectTo: '/admin',
    },
    { headers: AUTH_NO_STORE_HEADERS },
  );

  const secure = shouldUseSecureCookie(request);
  for (const c of ssrCookies) {
    response.cookies.set(c.name, c.value, normalizeSsrCookieOptions(c.options, c.value, true, secure));
  }

  setSessionCookies(response, authData.session, true, { secure });
  return response;
}
