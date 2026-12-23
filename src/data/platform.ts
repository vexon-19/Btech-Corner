import type {
  ApprovedResourceSummary,
  ContributorSummary,
  PlatformStatistic,
  TestimonialItem,
} from '@/types';
import type { AuthenticatedContext } from '@/types/auth';
import { getPublicContributorsLeaderboard, resolveBadgeDefinitions } from '@/lib/contributors';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';

interface DbPublicResourceRow {
  id: string;
  title: string;
  description: string;
  subject_name: string;
  uploader_id?: string;
  allow_download?: boolean;
  show_identity?: boolean;
  download_count: number;
  helpful_count: number;
  created_at: string;
  resource_categories: { name: string } | null;
  colleges: { short_name: string } | null;
  branches: { name: string } | null;
  semesters: { number: number } | null;
}

interface DbPublicApprovedResourceRpcRow {
  id: string;
  title: string;
  description: string;
  subject_name: string;
  download_count: number;
  helpful_count: number;
  created_at: string;
  category_name: string | null;
  college_short_name: string | null;
  branch_name: string | null;
  semester_number: number | null;
  contributor_name: string | null;
}

interface DbPublicPlatformStatsRow {
  approved_resources_count: number;
  verified_students_count: number;
  active_colleges_count: number;
  resource_categories_count: number;
}

export async function getApprovedResources(
  ctx: AuthenticatedContext | null,
  limit = 3,
): Promise<ApprovedResourceSummary[]> {
  if (!ctx || !isSupabaseConfigured()) {
    return [];
  }

  const safeLimit = Math.max(1, Math.min(limit, 12));

  // Authenticated-only RPC returning strictly approved resources without exposing private profile tables
  const rpcRes = await supabaseRestRequest<DbPublicApprovedResourceRpcRow[]>(
    '/rpc/get_public_approved_resources',
    {
      method: 'POST',
      accessToken: ctx.accessToken,
      expectedErrorCodes: ['PGRST202', '42883'],
      body: { p_limit: safeLimit },
    },
  );

  if (!rpcRes.error && rpcRes.data) {
    const permMap = new Map<string, { allowDownload: boolean; showIdentity: boolean }>();
    if (rpcRes.data.length > 0) {
      const idsFilter = rpcRes.data.map((r) => encodeURIComponent(r.id)).join(',');
      const permRes = await supabaseRestRequest<
        { id: string; allow_download?: boolean; show_identity?: boolean }[]
      >(`/resources?id=in.(${idsFilter})&select=id,allow_download,show_identity`, {
        accessToken: ctx.accessToken,
        expectedErrorCodes: ['42703', 'PGRST204', '42501'],
      });
      for (const row of permRes.data ?? []) {
        permMap.set(row.id, {
          allowDownload: row.allow_download !== false,
          showIdentity: row.show_identity !== false,
        });
      }
    }

    return rpcRes.data.map((row) => {
      const perms = permMap.get(row.id);
      const showIdentity = perms?.showIdentity ?? true;
      return {
        id: row.id,
        title: row.title,
        description: row.description,
        category: row.category_name ?? 'Study Material',
        college: row.college_short_name ?? 'IPS Academy, Indore',
        branch: row.branch_name ?? 'Engineering',
        semester: row.semester_number ?? 1,
        subject: row.subject_name,
        allowDownload: perms?.allowDownload ?? true,
        showIdentity,
        contributorName: showIdentity
          ? (row.contributor_name ?? 'Verified Student')
          : 'Anonymous Contributor',
        createdAt: row.created_at,
        downloadCount: row.download_count,
        helpfulVotes: row.helpful_count,
      };
    });
  }

  // Fallback when RPC migration has not been applied yet: strict authenticated RLS query on approved rows only
  let directRes = await supabaseRestRequest<DbPublicResourceRow[]>(
    `/resources?status=eq.approved&order=created_at.desc&limit=${safeLimit}&select=id,title,description,subject_name,uploader_id,allow_download,show_identity,download_count,helpful_count,created_at,resource_categories(name),colleges(short_name),branches(name),semesters(number)`,
    { accessToken: ctx.accessToken, expectedErrorCodes: ['42703', 'PGRST204'] },
  );

  if (directRes.error && (directRes.code === '42703' || directRes.code === 'PGRST204')) {
    directRes = await supabaseRestRequest<DbPublicResourceRow[]>(
      `/resources?status=eq.approved&order=created_at.desc&limit=${safeLimit}&select=id,title,description,subject_name,uploader_id,download_count,helpful_count,created_at,resource_categories(name),colleges(short_name),branches(name),semesters(number)`,
      { accessToken: ctx.accessToken },
    );
  }

  return (directRes.data ?? []).map((row) => {
    const showIdentity = row.show_identity !== false;
    const allowDownload = row.allow_download !== false;
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      category: row.resource_categories?.name ?? 'Study Material',
      college: row.colleges?.short_name ?? 'IPS Academy, Indore',
      branch: row.branches?.name ?? 'Engineering',
      semester: row.semesters?.number ?? 1,
      subject: row.subject_name,
      allowDownload,
      showIdentity,
      uploaderId: showIdentity ? row.uploader_id : undefined,
      contributorName: showIdentity ? 'Verified Student' : 'Anonymous Contributor',
      createdAt: row.created_at,
      downloadCount: row.download_count,
      helpfulVotes: row.helpful_count,
    };
  });
}

export async function getFeaturedContributors(): Promise<ContributorSummary[]> {
  const leaders = await getPublicContributorsLeaderboard({ sort: 'approved', limit: 4 });
  return leaders.map((item) => ({
    id: item.userId,
    name: item.fullName,
    initials: item.initials,
    avatarUrl: item.avatarUrl,
    college: item.collegeName ?? 'Verified Campus',
    branch: item.branchName ?? 'Verified Branch',
    approvedResourceCount: item.approvedCount,
    helpfulVotes: item.helpfulVotes,
    badges: resolveBadgeDefinitions(item.badgeSlugs).map((b) => b.name),
  }));
}

export function getRealTestimonials(): TestimonialItem[] {
  // Testimonials only appear when genuine verified testimonials exist.
  return [];
}

export async function getPlatformStatistics(): Promise<PlatformStatistic[]> {
  let approvedResourceCount = 0;
  let verifiedContributorCount = 0;
  let activeCollegeCount = 1;
  let categoryCount = 8;

  if (isSupabaseConfigured()) {
    const rpcRes = await supabaseRestRequest<DbPublicPlatformStatsRow[]>(
      '/rpc/get_public_platform_stats',
      { method: 'POST', expectedErrorCodes: ['PGRST202', '42883'], body: {} },
    );

    const stats = rpcRes.data?.[0];
    if (!rpcRes.error && stats) {
      approvedResourceCount = Number(stats.approved_resources_count) || 0;
      verifiedContributorCount = Number(stats.verified_students_count) || 0;
      if (Number(stats.active_colleges_count) > 0) {
        activeCollegeCount = Number(stats.active_colleges_count);
      }
      if (Number(stats.resource_categories_count) > 0) {
        categoryCount = Number(stats.resource_categories_count);
      }
    } else {
      // Fallback via anon RLS on public catalog tables only (never querying profiles or resources as anon)
      const [collegesRes, categoriesRes] = await Promise.all([
        supabaseRestRequest<{ id: string }[]>('/colleges?is_active=eq.true&select=id'),
        supabaseRestRequest<{ id: number }[]>('/resource_categories?select=id'),
      ]);

      if (collegesRes.data?.length) activeCollegeCount = collegesRes.data.length;
      if (categoriesRes.data?.length) categoryCount = categoriesRes.data.length;
    }
  }

  return [
    {
      id: 'stat-approved-resources',
      label: 'Approved Study Resources',
      value: approvedResourceCount,
      detail: 'Only peer-uploaded materials verified through moderation appear here.',
      isLiveConnected: true,
    },
    {
      id: 'stat-verified-students',
      label: 'Verified Student Accounts',
      value: verifiedContributorCount,
      detail: 'Email-verified engineering students connected to their branch context.',
      isLiveConnected: true,
    },
    {
      id: 'stat-founding-campus',
      label: 'Active Engineering Campuses',
      value: activeCollegeCount,
      detail: 'IPS Academy, Institute of Engineering & Science, Indore.',
      isLiveConnected: true,
    },
    {
      id: 'stat-resource-categories',
      label: 'Structured Resource Formats',
      value: categoryCount,
      detail: 'Notes, PYQs, Practicals, Labs, Assignments, PPTs, References & Guides.',
      isLiveConnected: true,
    },
  ];
}
