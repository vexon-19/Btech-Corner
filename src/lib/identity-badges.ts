import { getVerifiedRepBadgeMap, type VerifiedRepBadgeInfo } from '@/lib/college-rep-badges';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface VerifiedIdentityBadgeSets {
  superAdminIds: Set<string>;
  repMap: Map<string, VerifiedRepBadgeInfo>;
}

/**
 * Batch lookup of active, non-suspended Super Admin IDs strictly from the
 * database RPC (`public.get_verified_super_admin_badges`). Never derives status
 * from usernames, emails, or editable profile fields.
 */
export async function getVerifiedSuperAdminBadgeSet(
  userIds: (string | null | undefined)[],
  accessToken?: string,
): Promise<Set<string>> {
  const set = new Set<string>();
  const uniqueIds = Array.from(
    new Set(userIds.filter((id): id is string => Boolean(id && UUID_REGEX.test(id)))),
  );
  if (uniqueIds.length === 0) return set;

  const authOpts = isSupabaseAdminConfigured()
    ? { useServiceRole: true }
    : accessToken
      ? { accessToken }
      : null;

  if (!authOpts) return set;

  const res = await supabaseRestRequest<{ user_id: string }[]>(
    '/rpc/get_verified_super_admin_badges',
    {
      method: 'POST',
      ...authOpts,
      expectedErrorCodes: ['PGRST202', '42883', '42P01'],
      body: { p_user_ids: uniqueIds },
    },
  );

  for (const row of res.data ?? []) {
    if (row.user_id) set.add(row.user_id);
  }
  return set;
}

/**
 * Fetches both Super Admin and College Representative verified badge maps in parallel.
 */
export async function getVerifiedIdentityBadgeSets(
  userIds: (string | null | undefined)[],
  accessToken?: string,
): Promise<VerifiedIdentityBadgeSets> {
  const [superAdminIds, repMap] = await Promise.all([
    getVerifiedSuperAdminBadgeSet(userIds, accessToken),
    getVerifiedRepBadgeMap(userIds, accessToken),
  ]);
  return { superAdminIds, repMap };
}
