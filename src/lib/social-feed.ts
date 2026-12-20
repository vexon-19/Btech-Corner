import { getVerifiedIdentityBadgeSets } from '@/lib/identity-badges';
import {
  getIndiaNetworkCapabilities,
  type IndiaNetworkCapabilityStatus,
} from '@/lib/india-network-health';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getUserInitials } from '@/lib/utils';
import type {
  DiscussionFeedScope,
  DiscussionPostKind,
  DiscussionThreadItem,
  SocialPostCategory,
} from '@/types/community';

interface SocialDbRow {
  id: string;
  college_id: string;
  branch_id: string | null;
  semester_id: number | null;
  post_kind?: string;
  feed_scope?: string;
  post_category?: string;
  subject_name?: string | null;
  title: string;
  body: string;
  media_paths?: string[] | null;
  video_path?: string | null;
  project_url?: string | null;
  github_url?: string | null;
  hashtags?: string[] | null;
  college_tags?: string[] | null;
  tech_tags?: string[] | null;
  likes_count?: number;
  bookmarks_count?: number;
  is_cross_branch: boolean;
  is_pinned: boolean;
  is_resolved?: boolean;
  reply_count: number;
  author_id: string;
  created_at: string;
  updated_at: string;
  colleges: { name: string; short_name: string } | null;
  branches: { name: string; short_name: string } | null;
  semesters: { label: string } | null;
  profiles: {
    full_name: string;
    username?: string | null;
    avatar_url: string | null;
    is_verified?: boolean;
    show_branch_publicly: boolean;
    show_college_publicly: boolean;
    branches: { short_name: string } | null;
  } | null;
}

export async function getSocialCommunityFeed(options: {
  viewerUserId: string | null;
  viewerCollegeId: string | null;
  feedScope: DiscussionFeedScope;
  postCategory?: string;
  q?: string;
  limit?: number;
  offset?: number;
}): Promise<{
  posts: DiscussionThreadItem[];
  schemaLegacy: boolean;
  capabilityStatus: IndiaNetworkCapabilityStatus;
  missingItems: string[];
  diagnosticMessage: string | null;
}> {
  if (!isSupabaseConfigured()) {
    return {
      posts: [],
      schemaLegacy: false,
      capabilityStatus: 'unavailable',
      missingItems: [],
      diagnosticMessage: 'Supabase environment variables are not configured.',
    };
  }

  const limit = Math.max(1, Math.min(options.limit ?? 20, 50));
  const offset = Math.max(0, options.offset ?? 0);
  const filters: string[] = ['is_hidden=eq.false'];

  if (options.feedScope === 'college' && options.viewerCollegeId) {
    filters.push(`college_id=eq.${encodeURIComponent(options.viewerCollegeId)}`);
  } else if (options.feedScope === 'india') {
    filters.push('feed_scope=eq.india');
  }

  if (
    options.postCategory &&
    ['general', 'project', 'achievement', 'event'].includes(options.postCategory)
  ) {
    filters.push(`post_category=eq.${encodeURIComponent(options.postCategory)}`);
  }

  const cleanedQ = (options.q ?? '').trim().replace(/[*,()]/g, '');
  if (cleanedQ) {
    const enc = encodeURIComponent(`*${cleanedQ}*`);
    filters.push(`or=(title.ilike.${enc},body.ilike.${enc})`);
  }

  // Primary full query (requires 0014 social columns & profiles network columns)
  let res = await supabaseRestRequest<SocialDbRow[]>(
    `/discussions?${filters.join('&')}&order=is_pinned.desc,created_at.desc&limit=${limit}&offset=${offset}&select=id,college_id,branch_id,semester_id,post_kind,feed_scope,post_category,subject_name,title,body,media_paths,video_path,project_url,github_url,hashtags,college_tags,tech_tags,likes_count,bookmarks_count,is_cross_branch,is_pinned,is_resolved,reply_count,author_id,created_at,updated_at,colleges(name,short_name),branches(name,short_name),semesters(label),profiles!discussions_author_id_fkey(full_name,username,avatar_url,is_verified,show_branch_publicly,show_college_publicly,branches(short_name))`,
    { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204', 'PGRST200'] },
  );

  // Secondary compatibility query: try social columns without optional profiles.username/is_verified join
  // so missing 0013 or FK-hint mismatch never falsely triggers a "missing 0014" warning.
  let capabilityStatus: IndiaNetworkCapabilityStatus = 'ready';
  let missingItems: string[] = [];
  let diagnosticMessage: string | null = null;
  let useLegacyLikes = false;

  if (res.error) {
    const cap = await getIndiaNetworkCapabilities();
    capabilityStatus = cap.status;
    missingItems = cap.missingItems;
    diagnosticMessage = cap.diagnosticMessage;

    if (cap.features.discussionsSocialCols) {
      // 0014 discussion columns exist — retry cleanly without optional profile columns
      res = await supabaseRestRequest<SocialDbRow[]>(
        `/discussions?${filters.join('&')}&order=is_pinned.desc,created_at.desc&limit=${limit}&offset=${offset}&select=id,college_id,branch_id,semester_id,post_kind,feed_scope,post_category,subject_name,title,body,media_paths,video_path,project_url,github_url,hashtags,college_tags,tech_tags,likes_count,bookmarks_count,is_cross_branch,is_pinned,is_resolved,reply_count,author_id,created_at,updated_at,colleges(name,short_name),branches(name,short_name),semesters(label),profiles!discussions_author_id_fkey(full_name,avatar_url,show_branch_publicly,show_college_publicly,branches(short_name))`,
        { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204', 'PGRST200'] },
      );
      if (!res.error && cap.status === 'ready') {
        capabilityStatus = 'ready';
      }
    } else {
      useLegacyLikes = true;
      const legacyFilters: string[] = ['is_hidden=eq.false'];
      if (options.feedScope === 'college' && options.viewerCollegeId) {
        legacyFilters.push(`college_id=eq.${encodeURIComponent(options.viewerCollegeId)}`);
      }
      if (cleanedQ) {
        const enc = encodeURIComponent(`*${cleanedQ}*`);
        legacyFilters.push(`or=(title.ilike.${enc},body.ilike.${enc})`);
      }
      res = await supabaseRestRequest<SocialDbRow[]>(
        `/discussions?${legacyFilters.join('&')}&order=is_pinned.desc,created_at.desc&limit=${limit}&offset=${offset}&select=id,college_id,branch_id,semester_id,title,body,is_cross_branch,is_pinned,reply_count,author_id,created_at,updated_at,colleges(name,short_name),branches(name,short_name),semesters(label)`,
        { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
      );
    }
  }

  const schemaLegacy = capabilityStatus === 'missing_schema';
  const rows = res.data ?? [];
  const ids = rows.map((r) => r.id);

  let likedSet = new Set<string>();
  let bookmarkedSet = new Set<string>();
  if (options.viewerUserId && ids.length > 0 && !useLegacyLikes) {
    const idList = ids.map(encodeURIComponent).join(',');
    const [likesRes, bookmarksRes] = await Promise.all([
      supabaseRestRequest<{ discussion_id: string }[]>(
        `/discussion_likes?user_id=eq.${encodeURIComponent(options.viewerUserId)}&discussion_id=in.(${idList})&select=discussion_id`,
        { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
      ),
      supabaseRestRequest<{ discussion_id: string }[]>(
        `/discussion_bookmarks?user_id=eq.${encodeURIComponent(options.viewerUserId)}&discussion_id=in.(${idList})&select=discussion_id`,
        { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
      ),
    ]);
    likedSet = new Set((likesRes.data ?? []).map((r) => r.discussion_id));
    bookmarkedSet = new Set((bookmarksRes.data ?? []).map((r) => r.discussion_id));
  }

  const { superAdminIds, repMap } = await getVerifiedIdentityBadgeSets(
    rows.map((r) => r.author_id),
  );

  const posts: DiscussionThreadItem[] = rows.map((row) => {
    const authorName = row.profiles?.full_name || 'BTech Student';
    const postKind: DiscussionPostKind =
      row.post_kind === 'question' ||
      row.post_kind === 'resource_request' ||
      row.post_kind === 'study_group'
        ? row.post_kind
        : 'discussion';
    const postCategory: SocialPostCategory =
      row.post_category === 'project' ||
      row.post_category === 'achievement' ||
      row.post_category === 'event'
        ? row.post_category
        : 'general';
    const feedScope: DiscussionFeedScope = row.feed_scope === 'india' ? 'india' : 'college';

    return {
      id: row.id,
      collegeId: row.college_id,
      collegeName: row.colleges?.name ?? null,
      collegeShortName: row.colleges?.short_name ?? null,
      branchId: row.branch_id,
      branchName: row.branches?.name ?? null,
      branchShortName: row.branches?.short_name ?? null,
      semesterId: row.semester_id,
      semesterLabel: row.semesters?.label ?? null,
      subjectName: row.subject_name ?? null,
      postKind,
      feedScope,
      postCategory,
      title: row.title,
      body: row.body,
      mediaPaths: Array.isArray(row.media_paths) ? row.media_paths : [],
      videoPath: row.video_path ?? null,
      projectUrl: row.project_url ?? null,
      githubUrl: row.github_url ?? null,
      hashtags: Array.isArray(row.hashtags) ? row.hashtags : [],
      collegeTags: Array.isArray(row.college_tags) ? row.college_tags : [],
      techTags: Array.isArray(row.tech_tags) ? row.tech_tags : [],
      likesCount: row.likes_count ?? 0,
      bookmarksCount: row.bookmarks_count ?? 0,
      viewerHasLiked: likedSet.has(row.id),
      viewerHasBookmarked: bookmarkedSet.has(row.id),
      isCrossBranch: Boolean(row.is_cross_branch),
      isPinned: Boolean(row.is_pinned),
      isResolved: Boolean(row.is_resolved),
      replyCount: row.reply_count ?? 0,
      authorId: row.author_id,
      authorName,
      authorUsername: row.profiles?.username ?? null,
      authorIsVerified: Boolean(row.profiles?.is_verified),
      authorIsVerifiedSuperAdmin: superAdminIds.has(row.author_id),
      authorIsVerifiedRep: repMap.has(row.author_id),
      authorInitials: getUserInitials(authorName),
      authorAvatarUrl: row.profiles?.avatar_url ?? null,
      authorBranchShortName: row.profiles?.show_branch_publicly
        ? (row.profiles.branches?.short_name ?? null)
        : null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });

  return { posts, schemaLegacy, capabilityStatus, missingItems, diagnosticMessage };
}
