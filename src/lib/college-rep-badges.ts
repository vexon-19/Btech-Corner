import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';

export interface VerifiedRepBadgeInfo {
  userId: string;
  collegeId: string;
  branchId: string | null;
  title: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Batch lookup of active Verified College Representative badges strictly from
 * the database RPC (never from user-editable profile fields).
 * Safe to import from shared server/library modules (no `next/headers` dependency).
 */
export async function getVerifiedRepBadgeMap(
  userIds: (string | null | undefined)[],
  accessToken?: string,
): Promise<Map<string, VerifiedRepBadgeInfo>> {
  const map = new Map<string, VerifiedRepBadgeInfo>();
  const uniqueIds = Array.from(
    new Set(userIds.filter((id): id is string => Boolean(id && UUID_REGEX.test(id)))),
  );
  if (uniqueIds.length === 0) return map;

  const authOpts = isSupabaseAdminConfigured()
    ? { useServiceRole: true }
    : accessToken
      ? { accessToken }
      : null;

  if (!authOpts) return map;

  const res = await supabaseRestRequest<
    { user_id: string; college_id: string; branch_id: string | null; title: string }[]
  >('/rpc/get_verified_college_rep_badges', {
    method: 'POST',
    ...authOpts,
    expectedErrorCodes: ['PGRST202', '42883', '42P01'],
    body: { p_user_ids: uniqueIds },
  });

  for (const row of res.data ?? []) {
    map.set(row.user_id, {
      userId: row.user_id,
      collegeId: row.college_id,
      branchId: row.branch_id ?? null,
      title: row.title || 'Verified College Representative',
    });
  }
  return map;
}
