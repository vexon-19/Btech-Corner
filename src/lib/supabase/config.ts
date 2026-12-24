export interface SupabaseConfig {
  url: string;
  anonKey: string;
  serviceRoleKey: string | null;
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const json = Buffer.from(parts[1], 'base64url').toString('utf8');
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

let hasLoggedEnvWarning = false;

function warnSupabaseEnvMismatchesOnce(cfg: SupabaseConfig) {
  if (hasLoggedEnvWarning || process.env.NODE_ENV !== 'development') return;
  hasLoggedEnvWarning = true;

  let urlRef: string | null = null;
  try {
    const host = new URL(cfg.url).hostname;
    if (host.endsWith('.supabase.co')) {
      urlRef = host.split('.')[0] ?? null;
    }
  } catch {
    console.error('[BTech Corner Supabase Config] NEXT_PUBLIC_SUPABASE_URL is not a valid URL.');
    return;
  }

  if (cfg.anonKey.startsWith('sb_secret_')) {
    console.error(
      '[BTech Corner Supabase Config] NEXT_PUBLIC_SUPABASE_ANON_KEY appears to be an sb_secret_ key. Never use a secret key as the public anon key.',
    );
  }

  if (cfg.serviceRoleKey) {
    if (cfg.serviceRoleKey === cfg.anonKey) {
      console.error(
        '[BTech Corner Supabase Config] SUPABASE_SERVICE_ROLE_KEY matches NEXT_PUBLIC_SUPABASE_ANON_KEY. Admin queries will run under anon privileges.',
      );
    } else if (cfg.serviceRoleKey.startsWith('sb_publishable_')) {
      console.error(
        '[BTech Corner Supabase Config] SUPABASE_SERVICE_ROLE_KEY appears to be an sb_publishable_ key instead of an sb_secret_/service_role key.',
      );
    }

    const svcPayload = decodeJwtPayload(cfg.serviceRoleKey);
    if (svcPayload) {
      if (svcPayload.role && svcPayload.role !== 'service_role') {
        console.error(
          `[BTech Corner Supabase Config] SUPABASE_SERVICE_ROLE_KEY JWT role is "${String(svcPayload.role)}" instead of "service_role".`,
        );
      }
      if (urlRef && svcPayload.ref && svcPayload.ref !== urlRef) {
        console.error(
          '[BTech Corner Supabase Config] SUPABASE_SERVICE_ROLE_KEY belongs to a different Supabase project ref than NEXT_PUBLIC_SUPABASE_URL.',
        );
      }
    }
  }

  const anonPayload = decodeJwtPayload(cfg.anonKey);
  if (anonPayload && urlRef && anonPayload.ref && anonPayload.ref !== urlRef) {
    console.error(
      '[BTech Corner Supabase Config] NEXT_PUBLIC_SUPABASE_ANON_KEY belongs to a different Supabase project ref than NEXT_PUBLIC_SUPABASE_URL.',
    );
  }
}

export function getSupabaseConfig(): SupabaseConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null;

  if (!url || !anonKey) {
    return null;
  }

  const cfg: SupabaseConfig = {
    url,
    anonKey,
    serviceRoleKey,
  };

  warnSupabaseEnvMismatchesOnce(cfg);
  return cfg;
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

export function isSupabaseAdminConfigured(): boolean {
  const cfg = getSupabaseConfig();
  return Boolean(cfg && cfg.serviceRoleKey);
}

/**
 * Resolves the active request origin first so dev ports (e.g. :3000 vs :3001)
 * and preview deployments always produce matching callback URLs.
 */
export function getSiteUrl(fallbackOrigin?: string): string {
  if (fallbackOrigin) {
    return fallbackOrigin.replace(/\/+$/, '');
  }
  const envUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '');
  if (envUrl) return envUrl;
  return 'http://localhost:3000';
}

export function getRequestOrigin(request: Request): string {
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const forwardedProtoRaw = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  const forwardedProto = forwardedProtoRaw === 'http' || forwardedProtoRaw === 'https' ? forwardedProtoRaw : 'https';
  if (forwardedHost && /^[a-z0-9.-]+(?::\d{1,5})?$/i.test(forwardedHost)) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  try {
    return new URL(request.url).origin;
  } catch {
    return getSiteUrl();
  }
}
