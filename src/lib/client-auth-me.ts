'use client';

import type { NavUserSummary } from '@/components/layout/ProfileAvatarMenu';

export interface ClientAuthMeResponse {
  isAuthenticated: boolean;
  needsOnboarding?: boolean;
  user?: NavUserSummary;
}

let inFlightPromise: Promise<ClientAuthMeResponse | null> | null = null;
let cachedResponse: { data: ClientAuthMeResponse; fetchedAt: number } | null = null;
const CACHE_TTL_MS = 2_500;

export function invalidateClientAuthMe(): void {
  cachedResponse = null;
}

/**
 * Deduplicates simultaneous `/api/auth/me` requests on initial mount (e.g., SiteHeader +
 * SiteFooter's AdminPortalButton) without caching across users or after auth events.
 */
export async function fetchClientAuthMe(options?: {
  force?: boolean;
}): Promise<ClientAuthMeResponse | null> {
  const force = Boolean(options?.force);
  if (!force && cachedResponse && Date.now() - cachedResponse.fetchedAt < CACHE_TTL_MS) {
    return cachedResponse.data;
  }
  if (!force && inFlightPromise) {
    return inFlightPromise;
  }

  const request = fetch('/api/auth/me', { cache: 'no-store' })
    .then(async (res) => {
      if (!res.ok) return null;
      const json = (await res.json()) as ClientAuthMeResponse;
      cachedResponse = { data: json, fetchedAt: Date.now() };
      return json;
    })
    .catch(() => null)
    .finally(() => {
      if (inFlightPromise === request) {
        inFlightPromise = null;
      }
    });

  inFlightPromise = request;
  return request;
}
