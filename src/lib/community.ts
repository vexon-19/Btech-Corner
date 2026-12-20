import { isStaffRole } from '@/lib/admin-auth';
import { getVerifiedIdentityBadgeSets } from '@/lib/identity-badges';
import { isSupabaseAdminConfigured, isSupabaseConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getUserInitials } from '@/lib/utils';
import type { AuthenticatedContext } from '@/types/auth';
import type {
  DiscussionCommentItem,
  DiscussionPostKind,
  DiscussionScopeFilter,
  DiscussionThreadDetail,
  DiscussionThreadItem,
} from '@/types/community';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface RpcDiscussionRow {
  id: string;
  college_id: string;
  branch_id: string | null;
  branch_name: string | null;
  branch_short_name: string | null;
  semester_id: number | null;
  semester_label: string | null;
  subject_name: string | null;
  post_kind: string | null;
  title: string;
  body: string;
  is_cross_branch: boolean;
  is_pinned: boolean;
  is_resolved: boolean;
  reply_count: number;
  author_id: string;
  author_name: string | null;
  author_avatar_url: string | null;
  author_branch_short_name: string | null;
  created_at: string;
  updated_at: string;
}

interface RpcCommentRow {
  id: string;
  discussion_id: string;
  author_id: string;
  author_name: string | null;
  author_avatar_url: string | null;
  author_branch_short_name: string | null;
  body: string;
  helpful_count: number;
  is_accepted: boolean;
  viewer_has_voted: boolean;
  created_at: string;
  updated_at: string;
}

interface DirectDiscussionBaseRow {
  id: string;
  college_id: string;
  branch_id: string | null;
  semester_id: number | null;
  subject_name?: string | null;
  post_kind?: string | null;
  title: string;
  body: string;
  is_cross_branch: boolean;
  is_pinned: boolean;
  is_resolved?: boolean | null;
  reply_count: number;
  author_id: string;
  created_at: string;
  updated_at: string;
  branches: { name: string; short_name: string } | null;
  semesters: { label: string } | null;
}

interface DirectDiscussionAuthorRow extends DirectDiscussionBaseRow {
  profiles?: {
    full_name: string | null;
    avatar_url: string | null;
    show_branch_publicly: boolean;
    branches: { short_name: string } | null;
  } | null;
}

function normalizePostKind(raw?: string | null): DiscussionPostKind {
  if (
    raw === 'question' ||
    raw === 'resource_request' ||
    raw === 'study_group' ||
    raw === 'discussion'
  ) {
    return raw;
  }
  return 'discussion';
}

function mapRpcDiscussion(row: RpcDiscussionRow): DiscussionThreadItem {
  const authorName = row.author_name?.trim() || 'Verified Student';
  return {
    id: row.id,
    collegeId: row.college_id,
    branchId: row.branch_id,
    branchName: row.branch_name ?? null,
    branchShortName: row.branch_short_name ?? null,
    semesterId: row.semester_id,
    semesterLabel: row.semester_label ?? null,
    subjectName: row.subject_name ?? null,
    postKind: normalizePostKind(row.post_kind),
    title: row.title,
    body: row.body,
    isCrossBranch: Boolean(row.is_cross_branch),
    isPinned: Boolean(row.is_pinned),
    isResolved: Boolean(row.is_resolved),
    replyCount: row.reply_count ?? 0,
    authorId: row.author_id,
    authorName,
    authorInitials: getUserInitials(authorName),
    authorAvatarUrl: row.author_avatar_url ?? null,
    authorBranchShortName: row.author_branch_short_name ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapDirectDiscussionRow(
  row: DirectDiscussionAuthorRow,
  ctx: AuthenticatedContext,
): DiscussionThreadItem {
  const joinedName = row.profiles?.full_name?.trim();
  const fallbackName = row.author_id === ctx.userId ? ctx.profile.fullName : 'Verified Student';
  const authorName = joinedName || fallbackName;
  const authorAvatarUrl =
    row.profiles?.avatar_url ?? (row.author_id === ctx.userId ? ctx.profile.avatarUrl : null);

  return {
    id: row.id,
    collegeId: row.college_id,
    branchId: row.branch_id,
    branchName: row.branches?.name ?? (row.is_cross_branch ? 'Cross-Branch' : ctx.branch.name),
    branchShortName:
      row.branches?.short_name ?? (row.is_cross_branch ? 'Campus' : ctx.branch.shortName),
    semesterId: row.semester_id,
    semesterLabel: row.semesters?.label ?? null,
    subjectName: row.subject_name ?? null,
    postKind: normalizePostKind(row.post_kind),
    title: row.title,
    body: row.body,
    isCrossBranch: Boolean(row.is_cross_branch),
    isPinned: Boolean(row.is_pinned),
    isResolved: Boolean(row.is_resolved),
    replyCount: row.reply_count ?? 0,
    authorId: row.author_id,
    authorName,
    authorInitials: getUserInitials(authorName),
    authorAvatarUrl,
    authorBranchShortName: row.profiles?.show_branch_publicly
      ? (row.profiles.branches?.short_name ?? null)
      : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getCommunityFeed(
  ctx: AuthenticatedContext,
  filters: {
    scope?: DiscussionScopeFilter;
    postKind?: string;
    semesterId?: number | null;
    q?: string;
    limit?: number;
  } = {},
): Promise<DiscussionThreadItem[]> {
  if (!isSupabaseConfigured()) {
    return [];
  }

  const scope: DiscussionScopeFilter = filters.scope ?? 'all';
  const postKind = (filters.postKind ?? '').trim();
  const semesterId = filters.semesterId ?? null;
  const search = (filters.q ?? '').trim();
  const limit = Math.max(1, Math.min(filters.limit ?? 40, 100));

  const rpcRes = await supabaseRestRequest<RpcDiscussionRow[]>('/rpc/get_community_discussions', {
    method: 'POST',
    accessToken: ctx.accessToken,
    expectedErrorCodes: ['PGRST202', '42883'],
    body: {
      p_scope: scope,
      p_post_kind: postKind,
      p_semester_id: semesterId,
      p_search: search,
      p_limit: limit,
    },
  });

  if (!rpcRes.error && rpcRes.data) {
    return rpcRes.data.map(mapRpcDiscussion);
  }

  // Fallback before migration 0007 RPC is applied: strict user-JWT RLS query
  const collegeId = encodeURIComponent(ctx.college.id);
  const branchId = encodeURIComponent(ctx.branch.id);
  const parts: string[] = [`college_id=eq.${collegeId}`];

  if (scope === 'branch') {
    parts.push(`branch_id=eq.${branchId}`);
  } else if (scope === 'cross_branch') {
    parts.push('is_cross_branch=eq.true');
  } else {
    parts.push(`or=(branch_id.eq.${branchId},is_cross_branch.eq.true)`);
  }

  if (semesterId) {
    parts.push(`semester_id=eq.${semesterId}`);
  }
  if (search) {
    const cleaned = search.replace(/[*,()]/g, '');
    if (cleaned) {
      const encoded = encodeURIComponent(`*${cleaned}*`);
      parts.push(`or=(title.ilike.${encoded},body.ilike.${encoded})`);
    }
  }

  const res = await supabaseRestRequest<DirectDiscussionBaseRow[]>(
    `/discussions?${parts.join('&')}&order=is_pinned.desc,created_at.desc&limit=${limit}&select=id,college_id,branch_id,semester_id,title,body,is_cross_branch,is_pinned,reply_count,author_id,created_at,updated_at,branches(name,short_name),semesters(label)`,
    { accessToken: ctx.accessToken },
  );

  const mapped = (res.data ?? []).map((row) => mapDirectDiscussionRow(row, ctx));
  const { superAdminIds, repMap } = await getVerifiedIdentityBadgeSets(
    mapped.map((m) => m.authorId),
    ctx.accessToken,
  );
  const enriched = mapped.map((m) => ({
    ...m,
    authorIsVerifiedSuperAdmin: superAdminIds.has(m.authorId),
    authorIsVerifiedRep: repMap.has(m.authorId),
  }));
  return postKind ? enriched.filter((item) => item.postKind === postKind) : enriched;
}

export async function getDiscussionDetail(
  ctx: AuthenticatedContext,
  discussionId: string,
): Promise<DiscussionThreadDetail | null> {
  if (!isSupabaseConfigured() || !UUID_REGEX.test(discussionId)) {
    return null;
  }

  const [threadsList, commentsRpc] = await Promise.all([
    getCommunityFeed(ctx, { scope: 'all', limit: 100 }),
    supabaseRestRequest<RpcCommentRow[]>('/rpc/get_community_discussion_comments', {
      method: 'POST',
      accessToken: ctx.accessToken,
      expectedErrorCodes: ['PGRST202', '42883'],
      body: { p_discussion_id: discussionId },
    }),
  ]);

  let thread = threadsList.find((t) => t.id === discussionId) ?? null;

  if (!thread && isSupabaseAdminConfigured()) {
    let directRes = await supabaseRestRequest<DirectDiscussionAuthorRow[]>(
      `/discussions?id=eq.${encodeURIComponent(discussionId)}&select=id,college_id,branch_id,semester_id,subject_name,post_kind,title,body,is_cross_branch,is_pinned,is_resolved,reply_count,author_id,created_at,updated_at,branches(name,short_name),semesters(label),profiles!discussions_author_id_fkey(full_name,avatar_url,show_branch_publicly,branches(short_name))`,
      {
        useServiceRole: true,
        expectedErrorCodes: ['42703', 'PGRST204'],
      },
    );

    if (
      directRes.error &&
      (directRes.code === '42703' || directRes.code === 'PGRST204')
    ) {
      directRes = await supabaseRestRequest<DirectDiscussionAuthorRow[]>(
        `/discussions?id=eq.${encodeURIComponent(discussionId)}&select=id,college_id,branch_id,semester_id,title,body,is_cross_branch,is_pinned,reply_count,author_id,created_at,updated_at,branches(name,short_name),semesters(label),profiles!discussions_author_id_fkey(full_name,avatar_url,show_branch_publicly,branches(short_name))`,
        { useServiceRole: true },
      );
    }

    const row = directRes.data?.[0];
    if (row) {
      const canAccess =
        isStaffRole(ctx.profile.role) ||
        (row.college_id === ctx.college.id &&
          (row.is_cross_branch || row.branch_id === ctx.branch.id));
      if (canAccess) {
        thread = mapDirectDiscussionRow(row, ctx);
      }
    }
  }

  if (!thread) {
    return null;
  }

  const { superAdminIds, repMap } = await getVerifiedIdentityBadgeSets(
    [thread.authorId, ...(commentsRpc.data ?? []).map((c) => c.author_id)],
    ctx.accessToken,
  );

  const comments: DiscussionCommentItem[] = (commentsRpc.data ?? []).map((c) => {
    const authorName = c.author_name?.trim() || 'Verified Student';
    return {
      id: c.id,
      discussionId: c.discussion_id,
      authorId: c.author_id,
      authorName,
      authorIsVerifiedSuperAdmin: superAdminIds.has(c.author_id),
      authorIsVerifiedRep: repMap.has(c.author_id),
      authorInitials: getUserInitials(authorName),
      authorAvatarUrl: c.author_avatar_url ?? null,
      authorBranchShortName: c.author_branch_short_name ?? null,
      body: c.body,
      helpfulCount: c.helpful_count ?? 0,
      isAccepted: Boolean(c.is_accepted),
      viewerHasVoted: Boolean(c.viewer_has_voted),
      createdAt: c.created_at,
      updatedAt: c.updated_at,
    };
  });

  const isStaff = isStaffRole(ctx.profile.role);

  return {
    thread: {
      ...thread,
      authorIsVerifiedSuperAdmin: superAdminIds.has(thread.authorId),
      authorIsVerifiedRep: repMap.has(thread.authorId),
    },
    comments,
    viewerState: {
      userId: ctx.userId,
      isAuthor: thread.authorId === ctx.userId,
      isModeratorOrAdmin: isStaff,
    },
  };
}
