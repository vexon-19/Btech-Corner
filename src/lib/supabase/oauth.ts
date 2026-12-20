import { getSupabaseConfig } from '@/lib/supabase/config';
import {
  OAUTH_NEXT_COOKIE,
  OAUTH_PROVIDERS,
  type EnabledOAuthProviders,
  type OAuthProvider,
} from '@/lib/supabase/oauth-constants';

export {
  OAUTH_NEXT_COOKIE,
  OAUTH_PROVIDERS,
  type EnabledOAuthProviders,
  type OAuthProvider,
};

export function isValidOAuthProvider(value: string | null): value is OAuthProvider {
  return Boolean(value && OAUTH_PROVIDERS.includes(value as OAuthProvider));
}

export function getProviderLabel(provider: OAuthProvider): string {
  return provider === 'google' ? 'Google' : 'GitHub';
}

export async function getEnabledOAuthProviders(): Promise<EnabledOAuthProviders> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    return { google: false, github: false, checked: false };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(`${cfg.url}/auth/v1/settings`, {
      headers: { apikey: cfg.anonKey },
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return { google: true, github: true, checked: false };
    }

    const json = (await res.json()) as {
      external?: { google?: boolean; github?: boolean };
    };

    return {
      google: Boolean(json.external?.google),
      github: Boolean(json.external?.github),
      checked: true,
    };
  } catch {
    return { google: true, github: true, checked: false };
  }
}
