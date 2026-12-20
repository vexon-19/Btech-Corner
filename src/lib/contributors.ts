import { CONTRIBUTOR_BADGES } from '@/data/categories';
import { getVerifiedIdentityBadgeSets } from '@/lib/identity-badges';
import { isSupabaseAdminConfigured, isSupabaseConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getUserInitials } from '@/lib/utils';
import type { AuthenticatedContext } from '@/types/auth';
import type {
  ContributorBadgeSlug,
  EarnedContributorBadge,
  LeaderboardSortOption,
  PublicContributorDetail,
  PublicContributorItem,
  PublicContributorResourceItem,
} from '@/types/community';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const BADGE_BY_SLUG: Record<ContributorBadgeSlug, EarnedContributorBadge> = {
  'first-contributor': {
    slug: 'first-contributor',
    ...CONTRIBUTOR_BADGES[0],
  },
  'knowledge-sharer': {
    slug: 'knowledge-sharer',
    ...CONTRIBUTOR_BADGES[1],
  },
  'community-helper': {
    slug: 'community-helper',
    ...CONTRIBUTOR_BADGES[2],
  },
  'top-contributor': {
    slug: 'top-contributor',
    ...CONTRIBUTOR_BADGES[3],
  },
};

export function computeEarnedBadgeSlugs(stats: {
  approvedCount: number;
  helpfulVotes: number;
  acceptedAnswersCount?: number;
}): ContributorBadgeSlug[] {
  const earned: ContributorBadgeSlug[] = [];
  if (stats.approvedCount >= 1) earned.push('first-contributor');
  if (stats.approvedCount >= 5) earned.push('knowledge-sharer');
  if (stats.helpfulVotes >= 3 || (stats.acceptedAnswersCount ?? 0) >= 1) {
    earned.push('community-helper');
  }
  if (stats.approvedCount >= 10 || stats.helpfulVotes >= 15) {
    earned.push('top-contributor');
  }
  return earned;
}

export function resolveBadgeDefinitions(slugs: string[]): EarnedContributorBadge[] {
  const unique = new Set<ContributorBadgeSlug>();
  for (const s of slugs) {
    if (s in BADGE_BY_SLUG) {
      unique.add(s as ContributorBadgeSlug);
    }
  }
  return Array.from(unique).map((slug) => BADGE_BY_SLUG[slug]);
}

interface RpcPublicContributorRow {
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  bio: string | null;
  college_name: string | null;
  branch_id: string | null;
  branch_name: string | null;
  semester_label: string | null;
  approved_count: number;
  helpful_votes: number;
  total_downloads: number;
  badge_slugs: string[] | null;
  joined_at: string;
}

interface RpcPublicContributorProfileRow {
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  bio: string | null;
  college_name: string | null;
  branch_name: string | null;
  semester_label: string | null;
  approved_count: number;
  helpful_votes: number;
  total_downloads: number;
  accepted_answers_count: number;
  badge_slugs: string[] | null;
  joined_at: string;
}

interface RpcPublicContributorResourceRow {
  id: string;
  title: string;
  description: string;
  subject_name: string;
  category_name: string | null;
  college_short_name: string | null;
  branch_name: string | null;
  semester_label: string | null;
  download_count: number;
  helpful_count: number;
  created_at: string;
}

interface FallbackApprovedResourceRow {
  id: string;
  title: string;
  description: string;
  subject_name: string;
  uploader_id: string;
  download_count: number;
  helpful_count: number;
  created_at: string;
  resource_categories: { name: string } | null;
  colleges: { short_name: string } | null;
  branches: { id: string; name: string } | null;
  semesters: { label: string } | null;
}

interface FallbackSafeProfileRow {
  id: string;
  full_name: string;
  avatar_url: string | null;
  bio: string;
  branch_id: string;
  show_college_publicly: boolean;
  show_branch_publicly: boolean;
  show_semester_publicly: boolean;
  email_verified: boolean;
  is_suspended: boolean;
  created_at: string;
  colleges: { short_name: string } | null;
  branches: { id: string; name: string } | null;
  semesters: { label: string } | null;
}

function sortContributors(
  items: PublicContributorItem[],
  sort: LeaderboardSortOption,
): PublicContributorItem[] {
  return [...items].sort((a, b) => {
    if (sort === 'votes') {
      return (
        b.helpfulVotes - a.helpfulVotes ||
        b.approvedCount - a.approvedCount ||
        b.totalDownloads - a.totalDownloads
      );
    }
    if (sort === 'downloads') {
      return (
        b.totalDownloads - a.totalDownloads ||
        b.approvedCount - a.approvedCount ||
        b.helpfulVotes - a.helpfulVotes
      );
    }
    return (
      b.approvedCount - a.approvedCount ||
      b.helpfulVotes - a.helpfulVotes ||
      b.totalDownloads - a.totalDownloads
    );
  });
}

export async function getPublicContributorsLeaderboard(
  options: {
    branchId?: string;
    q?: string;
    sort?: LeaderboardSortOption;
    limit?: number;
  } = {},
): Promise<PublicContributorItem[]> {
  if (!isSupabaseConfigured()) {
    return [];
  }

  const branchId = options.branchId && UUID_REGEX.test(options.branchId) ? options.branchId : null;
  const search = (options.q ?? '').trim();
  const sort: LeaderboardSortOption = options.sort ?? 'approved';
  const limit = Math.max(1, Math.min(options.limit ?? 60, 100));

  const rpcRes = await supabaseRestRequest<RpcPublicContributorRow[]>(
    '/rpc/get_public_contributors',
    {
      method: 'POST',
      expectedErrorCodes: ['PGRST202', '42883'],
      body: {
        p_branch_id: branchId,
        p_search: search,
        p_limit: limit,
      },
    },
  );

  if (!rpcRes.error && rpcRes.data) {
    const { superAdminIds, repMap } = await getVerifiedIdentityBadgeSets(
      rpcRes.data.map((r) => r.user_id),
    );
    const mapped: PublicContributorItem[] = rpcRes.data.map((row) => {
      const approvedCount = Number(row.approved_count) || 0;
      const helpfulVotes = Number(row.helpful_votes) || 0;
      const totalDownloads = Number(row.total_downloads) || 0;
      const rawSlugs = Array.isArray(row.badge_slugs) && row.badge_slugs.length > 0
        ? row.badge_slugs
        : computeEarnedBadgeSlugs({ approvedCount, helpfulVotes });

      return {
        userId: row.user_id,
        fullName: row.full_name,
        initials: getUserInitials(row.full_name),
        avatarUrl: row.avatar_url ?? null,
        bio: row.bio ?? '',
        collegeName: row.college_name ?? null,
        branchId: row.branch_id ?? null,
        branchName: row.branch_name ?? null,
        semesterLabel: row.semester_label ?? null,
        approvedCount,
        helpfulVotes,
        totalDownloads,
        badgeSlugs: resolveBadgeDefinitions(rawSlugs).map((b) => b.slug),
        isVerifiedSuperAdmin: superAdminIds.has(row.user_id),
        isVerifiedCollegeRep: repMap.has(row.user_id),
        joinedAt: row.joined_at,
      };
    });

    return sortContributors(mapped, sort);
  }

  // Fallback before migration 0007 is applied: read strictly approved resources + privacy-safe profiles
  if (!isSupabaseAdminConfigured()) {
    return [];
  }

  let resQuery = await supabaseRestRequest<FallbackApprovedResourceRow[]>(
    '/resources?status=eq.approved&show_identity=eq.true&select=id,uploader_id,download_count,helpful_count',
    { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
  );
  if (resQuery.error && (resQuery.code === '42703' || resQuery.code === 'PGRST204')) {
    resQuery = await supabaseRestRequest<FallbackApprovedResourceRow[]>(
      '/resources?status=eq.approved&select=id,uploader_id,download_count,helpful_count',
      { useServiceRole: true },
    );
  }

  const grouped = new Map<
    string,
    { approvedCount: number; helpfulVotes: number; totalDownloads: number }
  >();
  for (const row of resQuery.data ?? []) {
    const prev = grouped.get(row.uploader_id) ?? {
      approvedCount: 0,
      helpfulVotes: 0,
      totalDownloads: 0,
    };
    prev.approvedCount += 1;
    prev.helpfulVotes += row.helpful_count || 0;
    prev.totalDownloads += row.download_count || 0;
    grouped.set(row.uploader_id, prev);
  }

  if (grouped.size === 0) {
    return [];
  }

  const idsParam = Array.from(grouped.keys())
    .map((id) => encodeURIComponent(id))
    .join(',');

  const profilesRes = await supabaseRestRequest<FallbackSafeProfileRow[]>(
    `/profiles?id=in.(${idsParam})&email_verified=eq.true&is_suspended=eq.false&select=id,full_name,avatar_url,bio,branch_id,show_college_publicly,show_branch_publicly,show_semester_publicly,email_verified,is_suspended,created_at,colleges(short_name),branches(id,name),semesters(label)`,
    { useServiceRole: true },
  );

  const searchLower = search.toLowerCase();
  const items: PublicContributorItem[] = [];

  for (const profile of profilesRes.data ?? []) {
    const counts = grouped.get(profile.id);
    if (!counts || counts.approvedCount <= 0) continue;

    if (branchId && (!profile.show_branch_publicly || profile.branch_id !== branchId)) {
      continue;
    }

    const branchLabel = profile.show_branch_publicly ? (profile.branches?.name ?? null) : null;
    if (
      searchLower &&
      !profile.full_name.toLowerCase().includes(searchLower) &&
      !(branchLabel && branchLabel.toLowerCase().includes(searchLower))
    ) {
      continue;
    }

    items.push({
      userId: profile.id,
      fullName: profile.full_name,
      initials: getUserInitials(profile.full_name),
      avatarUrl: profile.avatar_url ?? null,
      bio: profile.bio ?? '',
      collegeName: profile.show_college_publicly ? (profile.colleges?.short_name ?? null) : null,
      branchId: profile.show_branch_publicly ? profile.branch_id : null,
      branchName: branchLabel,
      semesterLabel: profile.show_semester_publicly ? (profile.semesters?.label ?? null) : null,
      approvedCount: counts.approvedCount,
      helpfulVotes: counts.helpfulVotes,
      totalDownloads: counts.totalDownloads,
      badgeSlugs: computeEarnedBadgeSlugs({
        approvedCount: counts.approvedCount,
        helpfulVotes: counts.helpfulVotes,
      }),
      joinedAt: profile.created_at,
    });
  }

  return sortContributors(items, sort).slice(0, limit);
}

export async function getPublicContributorById(
  userId: string,
  viewerCtx: AuthenticatedContext | null = null,
): Promise<PublicContributorDetail | null> {
  if (!isSupabaseConfigured() || !UUID_REGEX.test(userId)) {
    return null;
  }

  const [profileRpc, resourcesRpc] = await Promise.all([
    supabaseRestRequest<RpcPublicContributorProfileRow[]>('/rpc/get_public_contributor_profile', {
      method: 'POST',
      expectedErrorCodes: ['PGRST202', '42883'],
      body: { p_user_id: userId },
    }),
    viewerCtx
      ? supabaseRestRequest<RpcPublicContributorResourceRow[]>('/rpc/get_public_contributor_resources', {
          method: 'POST',
          accessToken: viewerCtx.accessToken,
          expectedErrorCodes: ['PGRST202', '42883'],
          body: { p_user_id: userId, p_limit: 36 },
        })
      : Promise.resolve({ data: [] as RpcPublicContributorResourceRow[], error: null }),
  ]);

  if (!profileRpc.error && profileRpc.data?.[0]) {
    const p = profileRpc.data[0];
    const approvedCount = Number(p.approved_count) || 0;
    const helpfulVotes = Number(p.helpful_votes) || 0;
    const totalDownloads = Number(p.total_downloads) || 0;
    const acceptedAnswersCount = Number(p.accepted_answers_count) || 0;

    const rawSlugs =
      Array.isArray(p.badge_slugs) && p.badge_slugs.length > 0
        ? p.badge_slugs
        : computeEarnedBadgeSlugs({ approvedCount, helpfulVotes, acceptedAnswersCount });

    const resources: PublicContributorResourceItem[] = viewerCtx
      ? (resourcesRpc.data ?? []).map((r) => ({
          id: r.id,
          title: r.title,
          description: r.description,
          subjectName: r.subject_name,
          categoryName: r.category_name ?? 'Study Material',
          collegeShortName: r.college_short_name ?? 'Verified Campus',
          branchName: r.branch_name ?? 'Engineering',
          semesterLabel: r.semester_label ?? '',
          downloadCount: r.download_count || 0,
          helpfulCount: r.helpful_count || 0,
          createdAt: r.created_at,
        }))
      : [];

    const { superAdminIds, repMap } = await getVerifiedIdentityBadgeSets(
      [p.user_id],
      viewerCtx?.accessToken,
    );

    return {
      profile: {
        userId: p.user_id,
        fullName: p.full_name,
        initials: getUserInitials(p.full_name),
        avatarUrl: p.avatar_url ?? null,
        bio: p.bio ?? '',
        collegeName: p.college_name ?? null,
        branchId: null,
        branchName: p.branch_name ?? null,
        semesterLabel: p.semester_label ?? null,
        approvedCount,
        helpfulVotes,
        totalDownloads,
        acceptedAnswersCount,
        badgeSlugs: resolveBadgeDefinitions(rawSlugs).map((b) => b.slug),
        isVerifiedSuperAdmin: superAdminIds.has(p.user_id),
        isVerifiedCollegeRep: repMap.has(p.user_id),
        joinedAt: p.joined_at,
      },
      resources,
    };
  }

  if (!isSupabaseAdminConfigured()) {
    return null;
  }

  const encodedId = encodeURIComponent(userId);
  let approvedRes = await supabaseRestRequest<FallbackApprovedResourceRow[]>(
    `/resources?uploader_id=eq.${encodedId}&status=eq.approved&show_identity=eq.true&order=created_at.desc&limit=36&select=id,title,description,subject_name,uploader_id,download_count,helpful_count,created_at,resource_categories(name),colleges(short_name),branches(id,name),semesters(label)`,
    { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
  );
  if (approvedRes.error && (approvedRes.code === '42703' || approvedRes.code === 'PGRST204')) {
    approvedRes = await supabaseRestRequest<FallbackApprovedResourceRow[]>(
      `/resources?uploader_id=eq.${encodedId}&status=eq.approved&order=created_at.desc&limit=36&select=id,title,description,subject_name,uploader_id,download_count,helpful_count,created_at,resource_categories(name),colleges(short_name),branches(id,name),semesters(label)`,
      { useServiceRole: true },
    );
  }
  const profileRes = await supabaseRestRequest<FallbackSafeProfileRow[]>(
    `/profiles?id=eq.${encodedId}&email_verified=eq.true&is_suspended=eq.false&select=id,full_name,avatar_url,bio,branch_id,show_college_publicly,show_branch_publicly,show_semester_publicly,email_verified,is_suspended,created_at,colleges(short_name),branches(id,name),semesters(label)`,
    { useServiceRole: true },
  );

  const prof = profileRes.data?.[0];
  if (!prof) return null;

  const approvedRows = approvedRes.data ?? [];
  const approvedCount = approvedRows.length;
  const helpfulVotes = approvedRows.reduce((sum, r) => sum + (r.helpful_count || 0), 0);
  const totalDownloads = approvedRows.reduce((sum, r) => sum + (r.download_count || 0), 0);

  return {
    profile: {
      userId: prof.id,
      fullName: prof.full_name,
      initials: getUserInitials(prof.full_name),
      avatarUrl: prof.avatar_url ?? null,
      bio: prof.bio ?? '',
      collegeName: prof.show_college_publicly ? (prof.colleges?.short_name ?? null) : null,
      branchId: prof.show_branch_publicly ? prof.branch_id : null,
      branchName: prof.show_branch_publicly ? (prof.branches?.name ?? null) : null,
      semesterLabel: prof.show_semester_publicly ? (prof.semesters?.label ?? null) : null,
      approvedCount,
      helpfulVotes,
      totalDownloads,
      acceptedAnswersCount: 0,
      badgeSlugs: computeEarnedBadgeSlugs({ approvedCount, helpfulVotes }),
      joinedAt: prof.created_at,
    },
    resources: viewerCtx
      ? approvedRows.map((r) => ({
          id: r.id,
          title: r.title,
          description: r.description,
          subjectName: r.subject_name,
          categoryName: r.resource_categories?.name ?? 'Study Material',
          collegeShortName: r.colleges?.short_name ?? 'Verified Campus',
          branchName: r.branches?.name ?? 'Engineering',
          semesterLabel: r.semesters?.label ?? '',
          downloadCount: r.download_count || 0,
          helpfulCount: r.helpful_count || 0,
          createdAt: r.created_at,
        }))
      : [],
  };
}
