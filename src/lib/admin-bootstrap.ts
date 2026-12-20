import { createHash, timingSafeEqual } from 'node:crypto';
import { getSupabaseConfig, isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';

const DEFAULT_BOOTSTRAP_USERNAME = 'SHIVANSHU';
const DEFAULT_BOOTSTRAP_EMAIL = 'superadmin.shivanshu@btechcorner.app';

interface AdminAuthIdentity {
  provider?: string;
}

interface AdminAuthUserRecord {
  id: string;
  email?: string;
  email_confirmed_at?: string | null;
  last_sign_in_at?: string | null;
  app_metadata?: { provider?: string };
  identities?: AdminAuthIdentity[];
  user_metadata?: Record<string, unknown>;
}

export interface AdminAuthUserDetails {
  id: string;
  email: string | null;
  emailConfirmed: boolean;
  lastSignInAt: string | null;
  providers: string[];
}

interface AdminUsersListPayload {
  users?: AdminAuthUserRecord[];
}

interface BootstrapProfileRow {
  id: string;
  role: string;
  admin_username: string | null;
}

export interface SuperAdminBootstrapResult {
  ok: boolean;
  created?: boolean;
  userId?: string;
  email?: string;
  error?: string;
  code?: string;
}

function getConfiguredBootstrapCredentials(): {
  username: string;
  email: string;
  password: string | null;
} {
  const username = (process.env.ADMIN_BOOTSTRAP_USERNAME || DEFAULT_BOOTSTRAP_USERNAME)
    .trim()
    .toUpperCase();
  const email = (process.env.ADMIN_BOOTSTRAP_EMAIL || DEFAULT_BOOTSTRAP_EMAIL).trim().toLowerCase();
  const rawPass = process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim();
  return {
    username: username || DEFAULT_BOOTSTRAP_USERNAME,
    email: email || DEFAULT_BOOTSTRAP_EMAIL,
    password: rawPass || null,
  };
}

async function adminAuthApi<T>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PUT'; body?: unknown } = {},
): Promise<{ data: T | null; error: string | null; status: number }> {
  const cfg = getSupabaseConfig();
  if (!cfg || !cfg.serviceRoleKey) {
    return { data: null, error: 'Service role credentials are missing.', status: 503 };
  }

  try {
    const res = await fetch(`${cfg.url}/auth/v1${path}`, {
      method: options.method ?? 'GET',
      headers: {
        apikey: cfg.serviceRoleKey,
        Authorization: `Bearer ${cfg.serviceRoleKey}`,
        'Content-Type': 'application/json',
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: 'no-store',
    });

    const text = await res.text();
    let payload: unknown = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      payload = null;
    }

    if (!res.ok) {
      const obj = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
      const msg =
        (typeof obj.msg === 'string' && obj.msg) ||
        (typeof obj.message === 'string' && obj.message) ||
        (typeof obj.error_description === 'string' && obj.error_description) ||
        res.statusText ||
        'Admin Auth request failed.';
      return { data: null, error: msg, status: res.status };
    }

    return { data: payload as T, error: null, status: res.status };
  } catch {
    return { data: null, error: 'Unable to reach Supabase Auth Admin service.', status: 502 };
  }
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = createHash('sha256').update(a, 'utf8').digest();
  const hashB = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(hashA, hashB);
}

export function getConfiguredBootstrapUsername(): string {
  return getConfiguredBootstrapCredentials().username;
}

export function isConfiguredBootstrapPassword(candidate: string): boolean {
  const { password } = getConfiguredBootstrapCredentials();
  if (!password || !candidate) return false;
  return timingSafeStringEqual(candidate, password);
}

export async function getAuthUserDetailsById(
  userId: string,
): Promise<AdminAuthUserDetails | null> {
  const res = await adminAuthApi<AdminAuthUserRecord>(`/admin/users/${encodeURIComponent(userId)}`);
  if (!res.data) return null;
  const providers = Array.isArray(res.data.identities)
    ? res.data.identities
        .map((i) => i.provider)
        .filter((p): p is string => Boolean(p))
    : [res.data.app_metadata?.provider].filter((p): p is string => Boolean(p));
  return {
    id: res.data.id,
    email: res.data.email ?? null,
    emailConfirmed: Boolean(res.data.email_confirmed_at),
    lastSignInAt: res.data.last_sign_in_at ?? null,
    providers,
  };
}

export async function getAuthUserEmailById(userId: string): Promise<string | null> {
  const details = await getAuthUserDetailsById(userId);
  return details?.email ?? null;
}

/**
 * Safely syncs the password for an UNACTIVATED (`last_sign_in_at IS NULL`) initial Super Admin
 * bootstrap account when `.env.local` ADMIN_BOOTSTRAP_PASSWORD matches the submitted password.
 * Never alters accounts that have previously activated/rotated their password (`last_sign_in_at !== null`).
 */
export async function syncUnactivatedBootstrapUserPassword(params: {
  userId: string;
  expectedBootstrapUsername: string;
  newPassword: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseAdminConfigured()) {
    return { ok: false, error: 'SUPABASE_SERVICE_ROLE_KEY is missing on the server.' };
  }

  if (!isConfiguredBootstrapPassword(params.newPassword)) {
    return { ok: false, error: 'Submitted credential does not match server ADMIN_BOOTSTRAP_PASSWORD.' };
  }

  const profileRes = await supabaseRestRequest<BootstrapProfileRow[]>(
    `/profiles?id=eq.${encodeURIComponent(params.userId)}&select=id,role,admin_username&limit=1`,
    { useServiceRole: true },
  );
  const profile = profileRes.data?.[0];
  if (
    !profile ||
    profile.role !== 'super_admin' ||
    profile.admin_username?.toUpperCase() !== params.expectedBootstrapUsername.toUpperCase()
  ) {
    return { ok: false, error: 'Account is not the designated initial Super Admin bootstrap user.' };
  }

  const authDetails = await getAuthUserDetailsById(params.userId);
  if (!authDetails) {
    return { ok: false, error: 'Linked Supabase Auth user no longer exists.' };
  }
  if (authDetails.lastSignInAt !== null) {
    return {
      ok: false,
      error: 'Initial Super Admin account has already signed in previously and cannot be auto-synced from .env.local.',
    };
  }

  const updateRes = await adminAuthApi<AdminAuthUserRecord>(
    `/admin/users/${encodeURIComponent(params.userId)}`,
    {
      method: 'PUT',
      body: {
        password: params.newPassword,
        email_confirm: true,
      },
    },
  );
  if (updateRes.error) {
    return { ok: false, error: updateRes.error };
  }

  await supabaseRestRequest('/admin_audit_logs', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=minimal',
    body: {
      actor_id: params.userId,
      action: 'super_admin.bootstrap_password_synced',
      target_table: 'profiles',
      target_id: params.userId,
      reason: 'Synchronized unactivated initial Super Admin Auth password from server bootstrap environment',
      metadata: { username: params.expectedBootstrapUsername.toUpperCase() },
    },
  });

  return { ok: true };
}

async function findExistingBootstrapAuthUser(
  email: string,
  username: string,
): Promise<AdminAuthUserRecord | null> {
  for (let page = 1; page <= 5; page += 1) {
    const listRes = await adminAuthApi<AdminUsersListPayload>(
      `/admin/users?page=${page}&per_page=100`,
    );
    const users = listRes.data?.users ?? [];
    const match = users.find(
      (u) =>
        u.email?.toLowerCase() === email ||
        (typeof u.user_metadata?.admin_username === 'string' &&
          u.user_metadata.admin_username.toUpperCase() === username),
    );
    if (match) return match;
    if (users.length < 100) break;
  }
  return null;
}

/**
 * Idempotently ensures the initial Super Admin (`SHIVANSHU`) exists cleanly in Supabase Auth
 * and is linked to a single `super_admin` profile without ever duplicating records or hardcoding passwords.
 */
export async function ensureSuperAdminBootstrap(): Promise<SuperAdminBootstrapResult> {
  if (!isSupabaseAdminConfigured()) {
    return {
      ok: false,
      code: 'ADMIN_KEY_MISSING',
      error: 'SUPABASE_SERVICE_ROLE_KEY is required on the server to bootstrap Super Admin.',
    };
  }

  const creds = getConfiguredBootstrapCredentials();

  // 1. Check if already linked cleanly in profiles
  const existingAdminRes = await supabaseRestRequest<BootstrapProfileRow[]>(
    `/profiles?admin_username=ilike.${encodeURIComponent(creds.username)}&select=id,role,admin_username&limit=1`,
    {
      useServiceRole: true,
      expectedErrorCodes: ['42703', 'PGRST204'],
    },
  );

  if (existingAdminRes.error && (existingAdminRes.code === '42703' || existingAdminRes.code === 'PGRST204')) {
    return {
      ok: false,
      code: 'MIGRATION_REQUIRED',
      error:
        'Database schema requires SQL migration 0008_super_admin_control_center.sql before Super Admin login.',
    };
  }

  const existingLinked = existingAdminRes.data?.[0];
  if (existingLinked) {
    if (existingLinked.role !== 'super_admin') {
      await supabaseRestRequest(`/profiles?id=eq.${encodeURIComponent(existingLinked.id)}`, {
        method: 'PATCH',
        useServiceRole: true,
        body: { role: 'super_admin', is_suspended: false, email_verified: true },
      });
    }
    const email = await getAuthUserEmailById(existingLinked.id);
    if (email) {
      return {
        ok: true,
        created: false,
        userId: existingLinked.id,
        email,
      };
    }
  }

  // 2. Require ADMIN_BOOTSTRAP_PASSWORD only when initial bootstrap is needed
  if (!creds.password) {
    return {
      ok: false,
      code: 'BOOTSTRAP_PASSWORD_MISSING',
      error:
        'ADMIN_BOOTSTRAP_PASSWORD is not configured in server environment variables (.env.local).',
    };
  }

  // 3. Look up existing Auth account by email or metadata before creating
  const existingAuthUser = await findExistingBootstrapAuthUser(creds.email, creds.username);

  let authUserId = existingAuthUser?.id;
  let authEmail = existingAuthUser?.email ?? creds.email;
  let createdNewAuth = false;

  if (!authUserId) {
    const createRes = await adminAuthApi<{ id?: string; email?: string; user?: AdminAuthUserRecord }>(
      '/admin/users',
      {
        method: 'POST',
        body: {
          email: creds.email,
          password: creds.password,
          email_confirm: true,
          user_metadata: {
            full_name: 'Shivanshu Soni',
            admin_username: creds.username,
          },
        },
      },
    );

    if (createRes.error) {
      return { ok: false, code: 'AUTH_CREATE_FAILED', error: createRes.error };
    }

    authUserId = createRes.data?.id ?? createRes.data?.user?.id;
    authEmail = createRes.data?.email ?? createRes.data?.user?.email ?? creds.email;
    createdNewAuth = true;
  }

  if (!authUserId) {
    return {
      ok: false,
      code: 'AUTH_USER_ID_MISSING',
      error: 'Unable to resolve Super Admin Auth user identifier.',
    };
  }

  // 4. Safely link or insert profile (never creating duplicates)
  const existingProfileById = await supabaseRestRequest<BootstrapProfileRow[]>(
    `/profiles?id=eq.${encodeURIComponent(authUserId)}&select=id,role,admin_username&limit=1`,
    { useServiceRole: true },
  );

  if (existingProfileById.data?.[0]) {
    const patchRes = await supabaseRestRequest(
      `/profiles?id=eq.${encodeURIComponent(authUserId)}`,
      {
        method: 'PATCH',
        useServiceRole: true,
        body: {
          role: 'super_admin',
          admin_username: creds.username,
          email_verified: true,
          is_suspended: false,
        },
      },
    );
    if (patchRes.error) {
      return { ok: false, code: patchRes.code ?? 'PROFILE_LINK_FAILED', error: patchRes.error };
    }
  } else {
    const [collegeRes, semesterRes] = await Promise.all([
      supabaseRestRequest<{ id: string }[]>('/colleges?is_active=eq.true&order=created_at.asc&limit=1&select=id', {
        useServiceRole: true,
      }),
      supabaseRestRequest<{ id: number }[]>('/semesters?is_active=eq.true&order=number.asc&limit=1&select=id', {
        useServiceRole: true,
      }),
    ]);

    const collegeId = collegeRes.data?.[0]?.id;
    const semesterId = semesterRes.data?.[0]?.id ?? 1;

    if (!collegeId) {
      return {
        ok: false,
        code: 'ACADEMIC_SEED_MISSING',
        error: 'Active college seed record is required before bootstrapping Super Admin profile.',
      };
    }

    const branchRes = await supabaseRestRequest<{ id: string }[]>(
      `/branches?college_id=eq.${encodeURIComponent(collegeId)}&is_active=eq.true&order=display_order.asc&limit=1&select=id`,
      { useServiceRole: true },
    );
    const branchId = branchRes.data?.[0]?.id;

    if (!branchId) {
      return {
        ok: false,
        code: 'BRANCH_SEED_MISSING',
        error: 'Active branch seed record is required before bootstrapping Super Admin profile.',
      };
    }

    const insertRes = await supabaseRestRequest('/profiles', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=minimal',
      body: {
        id: authUserId,
        full_name: 'Shivanshu Soni',
        bio: 'Founder & Super Administrator at BTech Corner.',
        college_id: collegeId,
        branch_id: branchId,
        semester_id: semesterId,
        academic_year: 1,
        role: 'super_admin',
        admin_username: creds.username,
        show_college_publicly: false,
        show_branch_publicly: false,
        show_semester_publicly: false,
        email_verified: true,
        is_suspended: false,
      },
    });

    if (insertRes.error) {
      return {
        ok: false,
        code: insertRes.code ?? 'PROFILE_INSERT_FAILED',
        error: insertRes.error,
      };
    }

    await supabaseRestRequest('/user_preferences', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'resolution=merge-duplicates,return=minimal',
      body: {
        user_id: authUserId,
        theme_mode: 'light',
        accent_color: 'blue',
      },
    });
  }

  await supabaseRestRequest('/admin_audit_logs', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=minimal',
    body: {
      actor_id: authUserId,
      action: 'super_admin.bootstrap',
      target_table: 'profiles',
      target_id: authUserId,
      reason: 'Idempotent initial Super Admin account bootstrap',
      metadata: { username: creds.username, createdNewAuth },
    },
  });

  return {
    ok: true,
    created: createdNewAuth,
    userId: authUserId,
    email: authEmail,
  };
}
