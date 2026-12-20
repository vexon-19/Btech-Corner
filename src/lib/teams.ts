import { isAdminRole } from '@/lib/admin-auth';
import { isSupabaseAdminConfigured, isSupabaseConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import {
  computeUserAchievements,
  isTeamsSchemaMissing,
} from '@/lib/teams-mutations';
import { getUserInitials } from '@/lib/utils';
import type { AuthenticatedContext } from '@/types/auth';
import type {
  AdminProjectReportItem,
  AdminTeamsBundle,
  ProjectCardItem,
  ProjectCollaboratorCredit,
  ProjectCommentItem,
  ProjectLeaderboardEntry,
  ProjectSortOption,
  ProjectStatus,
  TeamActivityItem,
  TeamAnnouncementItem,
  TeamDiscussionMessageItem,
  TeamFileItem,
  TeamInvitationItem,
  TeamJoinRequestItem,
  TeamMemberItem,
  TeamRole,
  TeamSummaryItem,
  TeamTaskItem,
  TeamWorkspaceDetail,
  TeamsHubBundle,
} from '@/types/teams';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface PublicProfileSummary {
  id: string;
  fullName: string;
  initials: string;
  avatarUrl: string | null;
  handle: string | null;
  skills: string[];
  academicYear: number | null;
  collegeShortName: string | null;
  branchShortName: string | null;
  departmentLabel: string | null;
}

interface RawProfileRow {
  id: string;
  full_name: string;
  avatar_url: string | null;
  username?: string | null;
  skills?: string[] | null;
  academic_year: number | null;
  show_college_publicly: boolean;
  show_branch_publicly: boolean;
  colleges: { short_name: string } | null;
  branches: { name: string; short_name: string } | null;
}

interface RawTeamRow {
  id: string;
  team_code: string;
  name: string;
  username: string;
  logo_path: string | null;
  description: string;
  project_title: string;
  project_category: string;
  required_skills: string[] | null;
  college_id: string | null;
  branch_id: string | null;
  department_name: string;
  owner_id: string;
  leader_skills: string[] | null;
  visibility: 'public' | 'private';
  join_mode: 'open' | 'approval' | 'invite_only';
  allow_join_requests: boolean;
  max_members: number;
  invite_code: string;
  project_progress: number;
  status: 'active' | 'completed' | 'archived' | 'suspended' | 'removed';
  created_at: string;
  updated_at: string;
  colleges?: { short_name: string } | null;
  branches?: { name: string } | null;
}

interface RawTeamMemberRow {
  id: string;
  team_id: string;
  user_id: string;
  role: TeamRole;
  skills: string[] | null;
  joined_via: 'created' | 'search' | 'invite_code' | 'invite_url' | 'leader_added';
  joined_at: string;
}

interface RawJoinRequestRow {
  id: string;
  team_id: string;
  user_id: string;
  requested_via: 'search' | 'invite_code' | 'invite_url';
  message: string;
  skills: string[] | null;
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn';
  reviewed_by: string | null;
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
}

interface RawProjectRow {
  id: string;
  team_id: string | null;
  owner_id: string;
  title: string;
  slug: string;
  description: string;
  category: string;
  technologies: string[] | null;
  thumbnail_path: string | null;
  screenshot_paths: string[] | null;
  demo_video_path: string | null;
  demo_video_url: string | null;
  github_url: string | null;
  live_url: string | null;
  project_status: ProjectStatus;
  team_members_display: unknown;
  views_count: number;
  likes_count: number;
  comments_count: number;
  bookmarks_count: number;
  is_featured: boolean;
  moderation_status: 'published' | 'hidden' | 'removed';
  created_at: string;
  updated_at: string;
}

function buildSafeInFilter(ids: string[]): string {
  const clean = Array.from(new Set(ids.filter((id) => UUID_REGEX.test(id))));
  return clean.join(',');
}

export async function fetchPublicProfileSummaryMap(
  userIds: string[],
): Promise<Map<string, PublicProfileSummary>> {
  const map = new Map<string, PublicProfileSummary>();
  const inList = buildSafeInFilter(userIds);
  if (!inList || !isSupabaseConfigured()) return map;

  const useService = isSupabaseAdminConfigured();
  let res = await supabaseRestRequest<RawProfileRow[]>(
    `/profiles?id=in.(${inList})&select=id,full_name,avatar_url,username,skills,academic_year,show_college_publicly,show_branch_publicly,colleges(short_name),branches(name,short_name)`,
    {
      useServiceRole: useService,
      expectedErrorCodes: ['42703', 'PGRST204'],
    },
  );

  if (res.error && (res.code === '42703' || res.code === 'PGRST204')) {
    res = await supabaseRestRequest<RawProfileRow[]>(
      `/profiles?id=in.(${inList})&select=id,full_name,avatar_url,academic_year,show_college_publicly,show_branch_publicly,colleges(short_name),branches(name,short_name)`,
      { useServiceRole: useService },
    );
  }

  for (const row of res.data ?? []) {
    const fullName = row.full_name?.trim() || 'Verified Student';
    const collegeShortName = row.show_college_publicly ? (row.colleges?.short_name ?? null) : null;
    const branchShortName = row.show_branch_publicly
      ? (row.branches?.short_name ?? row.branches?.name ?? null)
      : null;
    const departmentLabel = [branchShortName, row.academic_year ? `Year ${row.academic_year}` : null]
      .filter(Boolean)
      .join(' · ') || null;

    map.set(row.id, {
      id: row.id,
      fullName,
      initials: getUserInitials(fullName),
      avatarUrl: row.avatar_url ?? null,
      handle: row.username ?? null,
      skills: Array.isArray(row.skills) ? row.skills : [],
      academicYear: row.academic_year ?? null,
      collegeShortName,
      branchShortName,
      departmentLabel,
    });
  }

  return map;
}

function mapCollaborators(raw: unknown): ProjectCollaboratorCredit[] {
  if (!Array.isArray(raw)) return [];
  const items: ProjectCollaboratorCredit[] = [];
  for (const entry of raw) {
    if (entry && typeof entry === 'object' && 'name' in entry) {
      const e = entry as { name?: unknown; role?: unknown; userId?: unknown };
      const name = typeof e.name === 'string' ? e.name.trim() : '';
      if (!name) continue;
      items.push({
        name,
        role: typeof e.role === 'string' && e.role.trim() ? e.role.trim() : 'Contributor',
        userId: typeof e.userId === 'string' ? e.userId : null,
      });
    }
  }
  return items;
}

function mapTeamRow(
  row: RawTeamRow,
  profileMap: Map<string, PublicProfileSummary>,
  memberCounts: Map<string, number>,
  viewerRoles: Map<string, TeamRole>,
  pendingTeamIds: Set<string>,
  options: { exposeInviteCode?: boolean } = {},
): TeamSummaryItem {
  const owner = profileMap.get(row.owner_id);
  const ownerName = owner?.fullName ?? 'Team Lead';
  const viewerRole = viewerRoles.get(row.id) ?? null;
  const canSeeInvite =
    options.exposeInviteCode || viewerRole === 'owner' || viewerRole === 'co_leader';

  return {
    id: row.id,
    teamCode: row.team_code,
    name: row.name,
    username: row.username,
    logoPath: row.logo_path ?? null,
    description: row.description,
    projectTitle: row.project_title,
    projectCategory: row.project_category,
    requiredSkills: row.required_skills ?? [],
    collegeId: row.college_id ?? null,
    collegeShortName: row.colleges?.short_name ?? null,
    branchId: row.branch_id ?? null,
    branchName: row.branches?.name ?? null,
    departmentName: row.department_name || row.branches?.name || '',
    ownerId: row.owner_id,
    ownerName,
    ownerInitials: owner?.initials ?? getUserInitials(ownerName),
    ownerAvatarUrl: owner?.avatarUrl ?? null,
    visibility: row.visibility,
    joinMode: row.join_mode,
    allowJoinRequests: Boolean(row.allow_join_requests),
    maxMembers: row.max_members,
    memberCount: memberCounts.get(row.id) ?? 1,
    projectProgress: row.project_progress ?? 0,
    status: row.status,
    viewerRole,
    viewerHasPendingRequest: pendingTeamIds.has(row.id),
    inviteCode: canSeeInvite ? row.invite_code : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapProjectRow(
  row: RawProjectRow,
  profileMap: Map<string, PublicProfileSummary>,
  teamMap: Map<string, { name: string; username: string }>,
  likedSet: Set<string>,
  bookmarkedSet: Set<string>,
  viewerCtx: AuthenticatedContext | null,
  viewerTeamRoles: Map<string, TeamRole>,
): ProjectCardItem {
  const owner = profileMap.get(row.owner_id);
  const ownerName = owner?.fullName ?? 'Verified Student';
  const linkedTeam = row.team_id ? teamMap.get(row.team_id) : undefined;
  const teamRole = row.team_id ? viewerTeamRoles.get(row.team_id) : undefined;
  const canEdit = Boolean(
    viewerCtx &&
      (row.owner_id === viewerCtx.userId ||
        isAdminRole(viewerCtx.profile.role) ||
        teamRole === 'owner' ||
        teamRole === 'co_leader'),
  );

  return {
    id: row.id,
    teamId: row.team_id ?? null,
    teamName: linkedTeam?.name ?? null,
    teamUsername: linkedTeam?.username ?? null,
    ownerId: row.owner_id,
    ownerName,
    ownerInitials: owner?.initials ?? getUserInitials(ownerName),
    ownerAvatarUrl: owner?.avatarUrl ?? null,
    title: row.title,
    slug: row.slug,
    description: row.description,
    category: row.category,
    technologies: row.technologies ?? [],
    thumbnailPath: row.thumbnail_path ?? null,
    screenshotPaths: row.screenshot_paths ?? [],
    demoVideoPath: row.demo_video_path ?? null,
    demoVideoUrl: row.demo_video_url ?? null,
    githubUrl: row.github_url ?? null,
    liveUrl: row.live_url ?? null,
    projectStatus: row.project_status,
    teamMembersDisplay: mapCollaborators(row.team_members_display),
    viewsCount: row.views_count ?? 0,
    likesCount: row.likes_count ?? 0,
    commentsCount: row.comments_count ?? 0,
    bookmarksCount: row.bookmarks_count ?? 0,
    isFeatured: Boolean(row.is_featured),
    moderationStatus: row.moderation_status,
    viewerHasLiked: likedSet.has(row.id),
    viewerHasBookmarked: bookmarkedSet.has(row.id),
    viewerCanEdit: canEdit,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getTeamsHubBundle(
  viewerCtx: AuthenticatedContext | null,
  filters: {
    q?: string;
    category?: string;
    status?: string;
    tech?: string;
    sort?: ProjectSortOption;
  } = {},
): Promise<TeamsHubBundle> {
  const empty: TeamsHubBundle = {
    schemaMissing: false,
    projects: [],
    trendingProjects: [],
    featuredProjects: [],
    leaderboard: [],
    exploreTeams: [],
    myTeams: [],
    bookmarkedProjects: [],
    achievements: computeUserAchievements({
      teamsOwned: 0,
      teamsJoined: 0,
      projectsPosted: 0,
      totalLikesReceived: 0,
      featuredProjectsCount: 0,
      completedTasksCount: 0,
    }),
  };

  if (!isSupabaseConfigured()) return empty;
  const useService = isSupabaseAdminConfigured();

  const [projectsRes, teamsRes, allMembersRes] = await Promise.all([
    supabaseRestRequest<RawProjectRow[]>(
      '/projects?moderation_status=eq.published&order=created_at.desc&limit=120&select=id,team_id,owner_id,title,slug,description,category,technologies,thumbnail_path,screenshot_paths,demo_video_path,demo_video_url,github_url,live_url,project_status,team_members_display,views_count,likes_count,comments_count,bookmarks_count,is_featured,moderation_status,created_at,updated_at',
      { useServiceRole: useService, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<RawTeamRow[]>(
      '/teams?status=in.(active,completed)&order=created_at.desc&limit=100&select=id,team_code,name,username,logo_path,description,project_title,project_category,required_skills,college_id,branch_id,department_name,owner_id,leader_skills,visibility,join_mode,allow_join_requests,max_members,invite_code,project_progress,status,created_at,updated_at,colleges(short_name),branches(name)',
      { useServiceRole: useService, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<{ team_id: string; user_id: string; role: TeamRole }[]>(
      '/team_members?select=team_id,user_id,role&limit=1500',
      { useServiceRole: useService, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
  ]);

  if (
    isTeamsSchemaMissing(projectsRes.code) ||
    isTeamsSchemaMissing(teamsRes.code) ||
    isTeamsSchemaMissing(allMembersRes.code)
  ) {
    return { ...empty, schemaMissing: true };
  }

  const rawProjects = projectsRes.data ?? [];
  const rawTeams = teamsRes.data ?? [];
  const rawMembers = allMembersRes.data ?? [];

  const memberCounts = new Map<string, number>();
  const viewerRoles = new Map<string, TeamRole>();
  for (const m of rawMembers) {
    memberCounts.set(m.team_id, (memberCounts.get(m.team_id) ?? 0) + 1);
    if (viewerCtx && m.user_id === viewerCtx.userId) {
      viewerRoles.set(m.team_id, m.role);
    }
  }

  let pendingTeamIds = new Set<string>();
  const likedSet = new Set<string>();
  const bookmarkedSet = new Set<string>();
  let completedTasksCount = 0;

  if (viewerCtx) {
    const [pendingRes, likesRes, bookmarksRes, doneTasksRes] = await Promise.all([
      supabaseRestRequest<{ team_id: string }[]>(
        `/team_join_requests?user_id=eq.${encodeURIComponent(viewerCtx.userId)}&status=eq.pending&select=team_id`,
        { useServiceRole: useService, accessToken: useService ? undefined : viewerCtx.accessToken },
      ),
      supabaseRestRequest<{ project_id: string }[]>(
        `/project_likes?user_id=eq.${encodeURIComponent(viewerCtx.userId)}&select=project_id`,
        { useServiceRole: useService, accessToken: useService ? undefined : viewerCtx.accessToken },
      ),
      supabaseRestRequest<{ project_id: string }[]>(
        `/project_bookmarks?user_id=eq.${encodeURIComponent(viewerCtx.userId)}&select=project_id`,
        { useServiceRole: useService, accessToken: useService ? undefined : viewerCtx.accessToken },
      ),
      supabaseRestRequest<{ id: string }[]>(
        `/team_tasks?assignee_id=eq.${encodeURIComponent(viewerCtx.userId)}&status=eq.done&select=id`,
        { useServiceRole: useService, accessToken: useService ? undefined : viewerCtx.accessToken },
      ),
    ]);

    pendingTeamIds = new Set((pendingRes.data ?? []).map((r) => r.team_id));
    for (const row of likesRes.data ?? []) likedSet.add(row.project_id);
    for (const row of bookmarksRes.data ?? []) bookmarkedSet.add(row.project_id);
    completedTasksCount = doneTasksRes.data?.length ?? 0;
  }

  const profileIds = new Set<string>();
  for (const t of rawTeams) profileIds.add(t.owner_id);
  for (const p of rawProjects) profileIds.add(p.owner_id);

  const profileMap = await fetchPublicProfileSummaryMap(Array.from(profileIds));

  const teamMap = new Map<string, { name: string; username: string }>();
  for (const t of rawTeams) {
    teamMap.set(t.id, { name: t.name, username: t.username });
  }

  const allMappedTeams = rawTeams.map((t) =>
    mapTeamRow(t, profileMap, memberCounts, viewerRoles, pendingTeamIds),
  );

  const myTeams = viewerCtx
    ? allMappedTeams.filter((t) => t.viewerRole !== null)
    : [];

  const exploreTeams = allMappedTeams.filter(
    (t) =>
      t.visibility === 'public' ||
      t.viewerRole !== null ||
      (viewerCtx && isAdminRole(viewerCtx.profile.role)),
  );

  const allMappedProjects = rawProjects.map((p) =>
    mapProjectRow(p, profileMap, teamMap, likedSet, bookmarkedSet, viewerCtx, viewerRoles),
  );

  const computeScore = (p: ProjectCardItem) =>
    p.likesCount * 4 + p.bookmarksCount * 3 + p.commentsCount * 2 + p.viewsCount;

  const trendingProjects = [...allMappedProjects]
    .sort((a, b) => computeScore(b) - computeScore(a) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 6);

  const featuredProjects = allMappedProjects.filter((p) => p.isFeatured);

  const leaderboard: ProjectLeaderboardEntry[] = [...allMappedProjects]
    .sort((a, b) => computeScore(b) - computeScore(a))
    .slice(0, 10)
    .map((p, idx) => ({
      rank: idx + 1,
      projectId: p.id,
      title: p.title,
      category: p.category,
      ownerName: p.ownerName,
      teamUsername: p.teamUsername,
      likesCount: p.likesCount,
      viewsCount: p.viewsCount,
      bookmarksCount: p.bookmarksCount,
      commentsCount: p.commentsCount,
      score: computeScore(p),
      isFeatured: p.isFeatured,
    }));

  const qLower = (filters.q ?? '').trim().toLowerCase();
  const catFilter = (filters.category ?? '').trim();
  const statusFilter = (filters.status ?? '').trim();
  const techLower = (filters.tech ?? '').trim().toLowerCase();
  const sortMode = filters.sort ?? 'latest';

  const filteredProjects = allMappedProjects
    .filter((p) => {
      if (catFilter && p.category !== catFilter) return false;
      if (statusFilter && p.projectStatus !== statusFilter) return false;
      if (techLower && !p.technologies.some((t) => t.toLowerCase().includes(techLower))) {
        return false;
      }
      if (qLower) {
        const hay = [
          p.title,
          p.description,
          p.category,
          p.ownerName,
          p.teamName ?? '',
          p.teamUsername ?? '',
          ...p.technologies,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (sortMode === 'most_liked') return b.likesCount - a.likesCount;
      if (sortMode === 'most_viewed') return b.viewsCount - a.viewsCount;
      if (sortMode === 'trending') return computeScore(b) - computeScore(a);
      if (sortMode === 'featured') {
        if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
        return computeScore(b) - computeScore(a);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });

  const bookmarkedProjects = viewerCtx
    ? allMappedProjects.filter((p) => p.viewerHasBookmarked)
    : [];

  const viewerProjects = viewerCtx
    ? allMappedProjects.filter((p) => p.ownerId === viewerCtx.userId)
    : [];
  const totalLikesReceived = viewerProjects.reduce((acc, p) => acc + p.likesCount, 0);
  const featuredCount = viewerProjects.filter((p) => p.isFeatured).length;

  const achievements = computeUserAchievements({
    teamsOwned: myTeams.filter((t) => t.viewerRole === 'owner').length,
    teamsJoined: myTeams.length,
    projectsPosted: viewerProjects.length,
    totalLikesReceived,
    featuredProjectsCount: featuredCount,
    completedTasksCount,
  });

  return {
    schemaMissing: false,
    projects: filteredProjects,
    trendingProjects,
    featuredProjects,
    leaderboard,
    exploreTeams,
    myTeams,
    bookmarkedProjects,
    achievements,
  };
}

export async function lookupTeamForJoin(
  query: { username?: string; code?: string; teamId?: string },
  viewerCtx: AuthenticatedContext | null,
): Promise<{ schemaMissing: boolean; team: TeamSummaryItem | null }> {
  if (!isSupabaseConfigured()) return { schemaMissing: false, team: null };
  const useService = isSupabaseAdminConfigured();

  let filterQuery = '';
  if (query.teamId && UUID_REGEX.test(query.teamId)) {
    filterQuery = `id=eq.${encodeURIComponent(query.teamId)}`;
  } else if (query.username?.trim()) {
    const clean = query.username.trim().toLowerCase();
    const normalized = clean.startsWith('@') ? clean : `@${clean}`;
    filterQuery = `username=eq.${encodeURIComponent(normalized)}`;
  } else if (query.code?.trim()) {
    const cleanCode = query.code.trim().toUpperCase();
    // Check both primary teams.invite_code and active team_invitations rows
    const invRes = await supabaseRestRequest<{ team_id: string }[]>(
      `/team_invitations?code=eq.${encodeURIComponent(cleanCode)}&is_active=eq.true&select=team_id&limit=1`,
      { useServiceRole: useService, expectedErrorCodes: ['42P01', 'PGRST205'] },
    );
    if (isTeamsSchemaMissing(invRes.code)) {
      return { schemaMissing: true, team: null };
    }
    if (invRes.data?.[0]?.team_id) {
      filterQuery = `id=eq.${encodeURIComponent(invRes.data[0].team_id)}`;
    } else {
      filterQuery = `invite_code=eq.${encodeURIComponent(cleanCode)}`;
    }
  } else {
    return { schemaMissing: false, team: null };
  }

  const teamRes = await supabaseRestRequest<RawTeamRow[]>(
    `/teams?${filterQuery}&status=in.(active,completed)&limit=1&select=id,team_code,name,username,logo_path,description,project_title,project_category,required_skills,college_id,branch_id,department_name,owner_id,leader_skills,visibility,join_mode,allow_join_requests,max_members,invite_code,project_progress,status,created_at,updated_at,colleges(short_name),branches(name)`,
    { useServiceRole: useService, expectedErrorCodes: ['42P01', 'PGRST205'] },
  );

  if (isTeamsSchemaMissing(teamRes.code)) {
    return { schemaMissing: true, team: null };
  }

  const row = teamRes.data?.[0];
  if (!row) return { schemaMissing: false, team: null };

  // Do not leak private teams via random username search unless matched via code or viewer is already a member
  const membersRes = await supabaseRestRequest<{ team_id: string; user_id: string; role: TeamRole }[]>(
    `/team_members?team_id=eq.${encodeURIComponent(row.id)}&select=team_id,user_id,role`,
    { useServiceRole: useService },
  );
  const members = membersRes.data ?? [];
  const memberCounts = new Map<string, number>([[row.id, members.length]]);
  const viewerRoles = new Map<string, TeamRole>();
  if (viewerCtx) {
    const mine = members.find((m) => m.user_id === viewerCtx.userId);
    if (mine) viewerRoles.set(row.id, mine.role);
  }

  const isInvitedByCode = Boolean(query.code?.trim());
  const isMemberOrAdmin = Boolean(
    viewerRoles.has(row.id) || (viewerCtx && isAdminRole(viewerCtx.profile.role)),
  );
  if (row.visibility === 'private' && !isInvitedByCode && !isMemberOrAdmin) {
    return { schemaMissing: false, team: null };
  }

  let pendingSet = new Set<string>();
  if (viewerCtx) {
    const reqRes = await supabaseRestRequest<{ team_id: string }[]>(
      `/team_join_requests?team_id=eq.${encodeURIComponent(row.id)}&user_id=eq.${encodeURIComponent(viewerCtx.userId)}&status=eq.pending&select=team_id`,
      { useServiceRole: useService },
    );
    if (reqRes.data?.length) pendingSet = new Set([row.id]);
  }

  const profileMap = await fetchPublicProfileSummaryMap([row.owner_id]);
  return {
    schemaMissing: false,
    team: mapTeamRow(row, profileMap, memberCounts, viewerRoles, pendingSet),
  };
}

export async function getTeamWorkspaceDetail(
  idOrUsername: string,
  viewerCtx: AuthenticatedContext | null,
): Promise<{
  schemaMissing: boolean;
  notFound: boolean;
  accessDenied: boolean;
  detail: TeamWorkspaceDetail | null;
}> {
  if (!isSupabaseConfigured()) {
    return { schemaMissing: false, notFound: true, accessDenied: false, detail: null };
  }
  const useService = isSupabaseAdminConfigured();

  const decoded = decodeURIComponent(idOrUsername).trim();
  const isUuid = UUID_REGEX.test(decoded);
  const normalizedHandle = decoded.startsWith('@') ? decoded.toLowerCase() : `@${decoded.toLowerCase()}`;

  const filter = isUuid
    ? `id=eq.${encodeURIComponent(decoded)}`
    : `username=eq.${encodeURIComponent(normalizedHandle)}`;

  const teamRes = await supabaseRestRequest<RawTeamRow[]>(
    `/teams?${filter}&limit=1&select=id,team_code,name,username,logo_path,description,project_title,project_category,required_skills,college_id,branch_id,department_name,owner_id,leader_skills,visibility,join_mode,allow_join_requests,max_members,invite_code,project_progress,status,created_at,updated_at,colleges(short_name),branches(name)`,
    { useServiceRole: useService, expectedErrorCodes: ['42P01', 'PGRST205'] },
  );

  if (isTeamsSchemaMissing(teamRes.code)) {
    return { schemaMissing: true, notFound: false, accessDenied: false, detail: null };
  }

  const row = teamRes.data?.[0];
  if (!row || row.status === 'removed') {
    return { schemaMissing: false, notFound: true, accessDenied: false, detail: null };
  }

  const membersRes = await supabaseRestRequest<RawTeamMemberRow[]>(
    `/team_members?team_id=eq.${encodeURIComponent(row.id)}&order=joined_at.asc&select=id,team_id,user_id,role,skills,joined_via,joined_at`,
    { useServiceRole: useService },
  );

  const rawMembers = membersRes.data ?? [];
  const viewerMember = viewerCtx
    ? rawMembers.find((m) => m.user_id === viewerCtx.userId) ?? null
    : null;
  const isAdmin = Boolean(viewerCtx && isAdminRole(viewerCtx.profile.role));

  if (!viewerMember && !isAdmin) {
    if (row.visibility === 'private') {
      return { schemaMissing: false, notFound: false, accessDenied: true, detail: null };
    }
    // Public non-members get clean preview summary with empty private workspace streams
    const profileMap = await fetchPublicProfileSummaryMap([
      row.owner_id,
      ...rawMembers.map((m) => m.user_id),
    ]);
    let pendingSet = new Set<string>();
    if (viewerCtx) {
      const pendRes = await supabaseRestRequest<{ team_id: string }[]>(
        `/team_join_requests?team_id=eq.${encodeURIComponent(row.id)}&user_id=eq.${encodeURIComponent(viewerCtx.userId)}&status=eq.pending&select=team_id`,
        { useServiceRole: useService },
      );
      if (pendRes.data?.length) pendingSet = new Set([row.id]);
    }

    const memberCounts = new Map([[row.id, rawMembers.length]]);
    const viewerRoles = new Map<string, TeamRole>();
    const team = mapTeamRow(row, profileMap, memberCounts, viewerRoles, pendingSet);
    const members: TeamMemberItem[] = rawMembers.map((m) => {
      const p = profileMap.get(m.user_id);
      return {
        id: m.id,
        teamId: m.team_id,
        userId: m.user_id,
        fullName: p?.fullName ?? 'Verified Student',
        initials: p?.initials ?? 'VS',
        avatarUrl: p?.avatarUrl ?? null,
        handle: p?.handle ?? null,
        role: m.role,
        skills: m.skills?.length ? m.skills : (p?.skills ?? []),
        academicYear: p?.academicYear ?? null,
        departmentLabel: p?.departmentLabel ?? null,
        joinedVia: m.joined_via,
        joinedAt: m.joined_at,
      };
    });

    const teamProjectsRes = await supabaseRestRequest<RawProjectRow[]>(
      `/projects?team_id=eq.${encodeURIComponent(row.id)}&moderation_status=eq.published&order=created_at.desc&select=id,team_id,owner_id,title,slug,description,category,technologies,thumbnail_path,screenshot_paths,demo_video_path,demo_video_url,github_url,live_url,project_status,team_members_display,views_count,likes_count,comments_count,bookmarks_count,is_featured,moderation_status,created_at,updated_at`,
      { useServiceRole: useService },
    );

    const teamMap = new Map([[row.id, { name: row.name, username: row.username }]]);
    const projects = (teamProjectsRes.data ?? []).map((p) =>
      mapProjectRow(p, profileMap, teamMap, new Set(), new Set(), viewerCtx, viewerRoles),
    );

    return {
      schemaMissing: false,
      notFound: false,
      accessDenied: false,
      detail: {
        team,
        members,
        joinRequests: [],
        invitations: [],
        tasks: [],
        announcements: [],
        discussions: [],
        files: [],
        activity: [],
        projects,
      },
    };
  }

  const isLeader =
    isAdmin || viewerMember?.role === 'owner' || viewerMember?.role === 'co_leader';

  const [
    requestsRes,
    invitationsRes,
    tasksRes,
    announcementsRes,
    discussionsRes,
    filesRes,
    activityRes,
    teamProjectsRes,
  ] = await Promise.all([
    isLeader
      ? supabaseRestRequest<RawJoinRequestRow[]>(
          `/team_join_requests?team_id=eq.${encodeURIComponent(row.id)}&order=created_at.desc&limit=50&select=id,team_id,user_id,requested_via,message,skills,status,reviewed_by,review_note,reviewed_at,created_at`,
          { useServiceRole: useService },
        )
      : Promise.resolve({ data: [] as RawJoinRequestRow[], error: null, code: null, details: null, hint: null, status: 200 }),
    isLeader
      ? supabaseRestRequest<{
          id: string;
          team_id: string;
          code: string;
          role_to_assign: 'member' | 'viewer' | 'co_leader';
          max_uses: number | null;
          uses_count: number;
          is_active: boolean;
          expires_at: string | null;
          created_at: string;
        }[]>(
          `/team_invitations?team_id=eq.${encodeURIComponent(row.id)}&order=created_at.desc&limit=20&select=id,team_id,code,role_to_assign,max_uses,uses_count,is_active,expires_at,created_at`,
          { useServiceRole: useService },
        )
      : Promise.resolve({ data: [], error: null, code: null, details: null, hint: null, status: 200 }),
    supabaseRestRequest<{
      id: string;
      team_id: string;
      title: string;
      description: string;
      status: 'todo' | 'in_progress' | 'review' | 'done';
      priority: 'low' | 'medium' | 'high' | 'urgent';
      assignee_id: string | null;
      due_date: string | null;
      created_by: string;
      created_at: string;
      updated_at: string;
    }[]>(
      `/team_tasks?team_id=eq.${encodeURIComponent(row.id)}&order=created_at.desc&limit=100&select=id,team_id,title,description,status,priority,assignee_id,due_date,created_by,created_at,updated_at`,
      { useServiceRole: useService },
    ),
    supabaseRestRequest<{
      id: string;
      team_id: string;
      author_id: string;
      title: string;
      body: string;
      is_pinned: boolean;
      created_at: string;
      updated_at: string;
    }[]>(
      `/team_announcements?team_id=eq.${encodeURIComponent(row.id)}&order=is_pinned.desc,created_at.desc&limit=40&select=id,team_id,author_id,title,body,is_pinned,created_at,updated_at`,
      { useServiceRole: useService },
    ),
    supabaseRestRequest<{
      id: string;
      team_id: string;
      parent_id: string | null;
      author_id: string;
      body: string;
      created_at: string;
      updated_at: string;
    }[]>(
      `/team_discussions?team_id=eq.${encodeURIComponent(row.id)}&order=created_at.asc&limit=150&select=id,team_id,parent_id,author_id,body,created_at,updated_at`,
      { useServiceRole: useService },
    ),
    supabaseRestRequest<{
      id: string;
      team_id: string;
      uploader_id: string;
      file_name: string;
      file_mime_type: string;
      file_size_bytes: number;
      notes: string;
      created_at: string;
    }[]>(
      `/team_files?team_id=eq.${encodeURIComponent(row.id)}&order=created_at.desc&limit=50&select=id,team_id,uploader_id,file_name,file_mime_type,file_size_bytes,notes,created_at`,
      { useServiceRole: useService },
    ),
    supabaseRestRequest<{
      id: string;
      team_id: string;
      actor_id: string | null;
      event_type: string;
      summary: string;
      created_at: string;
    }[]>(
      `/team_activity_logs?team_id=eq.${encodeURIComponent(row.id)}&order=created_at.desc&limit=40&select=id,team_id,actor_id,event_type,summary,created_at`,
      { useServiceRole: useService },
    ),
    supabaseRestRequest<RawProjectRow[]>(
      `/projects?team_id=eq.${encodeURIComponent(row.id)}&moderation_status=in.(published,hidden)&order=created_at.desc&select=id,team_id,owner_id,title,slug,description,category,technologies,thumbnail_path,screenshot_paths,demo_video_path,demo_video_url,github_url,live_url,project_status,team_members_display,views_count,likes_count,comments_count,bookmarks_count,is_featured,moderation_status,created_at,updated_at`,
      { useServiceRole: useService },
    ),
  ]);

  const userIds = new Set<string>([row.owner_id]);
  for (const m of rawMembers) userIds.add(m.user_id);
  for (const r of requestsRes.data ?? []) userIds.add(r.user_id);
  for (const t of tasksRes.data ?? []) {
    if (t.assignee_id) userIds.add(t.assignee_id);
    userIds.add(t.created_by);
  }
  for (const a of announcementsRes.data ?? []) userIds.add(a.author_id);
  for (const d of discussionsRes.data ?? []) userIds.add(d.author_id);
  for (const f of filesRes.data ?? []) userIds.add(f.uploader_id);
  for (const act of activityRes.data ?? []) {
    if (act.actor_id) userIds.add(act.actor_id);
  }
  for (const p of teamProjectsRes.data ?? []) userIds.add(p.owner_id);

  const profileMap = await fetchPublicProfileSummaryMap(Array.from(userIds));
  const memberRoleMap = new Map<string, TeamRole>();
  for (const m of rawMembers) memberRoleMap.set(m.user_id, m.role);

  const viewerRoles = new Map<string, TeamRole>();
  if (viewerMember) viewerRoles.set(row.id, viewerMember.role);

  const team = mapTeamRow(
    row,
    profileMap,
    new Map([[row.id, rawMembers.length]]),
    viewerRoles,
    new Set(),
    { exposeInviteCode: isLeader },
  );

  const members: TeamMemberItem[] = rawMembers.map((m) => {
    const p = profileMap.get(m.user_id);
    return {
      id: m.id,
      teamId: m.team_id,
      userId: m.user_id,
      fullName: p?.fullName ?? 'Verified Student',
      initials: p?.initials ?? 'VS',
      avatarUrl: p?.avatarUrl ?? null,
      handle: p?.handle ?? null,
      role: m.role,
      skills: m.skills?.length ? m.skills : (p?.skills ?? []),
      academicYear: p?.academicYear ?? null,
      departmentLabel: p?.departmentLabel ?? null,
      joinedVia: m.joined_via,
      joinedAt: m.joined_at,
    };
  });

  const joinRequests: TeamJoinRequestItem[] = (requestsRes.data ?? []).map((r) => {
    const p = profileMap.get(r.user_id);
    return {
      id: r.id,
      teamId: r.team_id,
      userId: r.user_id,
      applicantName: p?.fullName ?? 'Student Applicant',
      applicantInitials: p?.initials ?? 'SA',
      applicantAvatarUrl: p?.avatarUrl ?? null,
      applicantDepartment: p?.departmentLabel ?? null,
      applicantYear: p?.academicYear ?? null,
      requestedVia: r.requested_via,
      message: r.message,
      skills: r.skills ?? [],
      status: r.status,
      reviewedBy: r.reviewed_by,
      reviewNote: r.review_note,
      reviewedAt: r.reviewed_at,
      createdAt: r.created_at,
    };
  });

  const invitations: TeamInvitationItem[] = (invitationsRes.data ?? []).map((inv) => ({
    id: inv.id,
    teamId: inv.team_id,
    code: inv.code,
    roleToAssign: inv.role_to_assign,
    maxUses: inv.max_uses,
    usesCount: inv.uses_count,
    isActive: inv.is_active,
    expiresAt: inv.expires_at,
    createdAt: inv.created_at,
  }));

  const tasks: TeamTaskItem[] = (tasksRes.data ?? []).map((t) => {
    const assignee = t.assignee_id ? profileMap.get(t.assignee_id) : undefined;
    return {
      id: t.id,
      teamId: t.team_id,
      title: t.title,
      description: t.description,
      status: t.status,
      priority: t.priority,
      assigneeId: t.assignee_id,
      assigneeName: assignee?.fullName ?? null,
      assigneeAvatarUrl: assignee?.avatarUrl ?? null,
      dueDate: t.due_date,
      createdBy: t.created_by,
      createdAt: t.created_at,
      updatedAt: t.updated_at,
    };
  });

  const announcements: TeamAnnouncementItem[] = (announcementsRes.data ?? []).map((a) => {
    const author = profileMap.get(a.author_id);
    return {
      id: a.id,
      teamId: a.team_id,
      authorId: a.author_id,
      authorName: author?.fullName ?? 'Team Lead',
      authorAvatarUrl: author?.avatarUrl ?? null,
      title: a.title,
      body: a.body,
      isPinned: a.is_pinned,
      createdAt: a.created_at,
      updatedAt: a.updated_at,
    };
  });

  const flatMessages: TeamDiscussionMessageItem[] = (discussionsRes.data ?? []).map((d) => {
    const author = profileMap.get(d.author_id);
    return {
      id: d.id,
      teamId: d.team_id,
      parentId: d.parent_id,
      authorId: d.author_id,
      authorName: author?.fullName ?? 'Team Member',
      authorInitials: author?.initials ?? 'TM',
      authorAvatarUrl: author?.avatarUrl ?? null,
      authorRole: memberRoleMap.get(d.author_id) ?? null,
      body: d.body,
      createdAt: d.created_at,
      updatedAt: d.updated_at,
      replies: [],
    };
  });

  const msgById = new Map(flatMessages.map((m) => [m.id, m]));
  const rootMessages: TeamDiscussionMessageItem[] = [];
  for (const m of flatMessages) {
    if (m.parentId && msgById.has(m.parentId)) {
      msgById.get(m.parentId)!.replies.push(m);
    } else {
      rootMessages.push(m);
    }
  }

  const files: TeamFileItem[] = (filesRes.data ?? []).map((f) => ({
    id: f.id,
    teamId: f.team_id,
    uploaderId: f.uploader_id,
    uploaderName: profileMap.get(f.uploader_id)?.fullName ?? 'Team Member',
    fileName: f.file_name,
    fileMimeType: f.file_mime_type,
    fileSizeBytes: f.file_size_bytes,
    notes: f.notes,
    createdAt: f.created_at,
  }));

  const activity: TeamActivityItem[] = (activityRes.data ?? []).map((act) => ({
    id: act.id,
    teamId: act.team_id,
    actorId: act.actor_id,
    actorName: act.actor_id ? (profileMap.get(act.actor_id)?.fullName ?? 'Member') : 'System',
    eventType: act.event_type,
    summary: act.summary,
    createdAt: act.created_at,
  }));

  const teamMap = new Map([[row.id, { name: row.name, username: row.username }]]);
  const projects = (teamProjectsRes.data ?? []).map((p) =>
    mapProjectRow(p, profileMap, teamMap, new Set(), new Set(), viewerCtx, viewerRoles),
  );

  return {
    schemaMissing: false,
    notFound: false,
    accessDenied: false,
    detail: {
      team,
      members,
      joinRequests,
      invitations,
      tasks,
      announcements,
      discussions: rootMessages,
      files,
      activity,
      projects,
    },
  };
}

export async function getProjectDetailBundle(
  projectId: string,
  viewerCtx: AuthenticatedContext | null,
): Promise<{
  schemaMissing: boolean;
  project: ProjectCardItem | null;
  comments: ProjectCommentItem[];
}> {
  if (!isSupabaseConfigured()) {
    return { schemaMissing: false, project: null, comments: [] };
  }
  const useService = isSupabaseAdminConfigured();

  const filter = UUID_REGEX.test(projectId)
    ? `id=eq.${encodeURIComponent(projectId)}`
    : `slug=eq.${encodeURIComponent(projectId)}`;

  const projRes = await supabaseRestRequest<RawProjectRow[]>(
    `/projects?${filter}&limit=1&select=id,team_id,owner_id,title,slug,description,category,technologies,thumbnail_path,screenshot_paths,demo_video_path,demo_video_url,github_url,live_url,project_status,team_members_display,views_count,likes_count,comments_count,bookmarks_count,is_featured,moderation_status,created_at,updated_at`,
    { useServiceRole: useService, expectedErrorCodes: ['42P01', 'PGRST205'] },
  );

  if (isTeamsSchemaMissing(projRes.code)) {
    return { schemaMissing: true, project: null, comments: [] };
  }

  const row = projRes.data?.[0];
  if (!row || row.moderation_status === 'removed') {
    return { schemaMissing: false, project: null, comments: [] };
  }

  let viewerTeamRoles = new Map<string, TeamRole>();
  if (row.team_id && viewerCtx) {
    const tmRes = await supabaseRestRequest<{ team_id: string; role: TeamRole }[]>(
      `/team_members?team_id=eq.${encodeURIComponent(row.team_id)}&user_id=eq.${encodeURIComponent(viewerCtx.userId)}&select=team_id,role`,
      { useServiceRole: useService },
    );
    if (tmRes.data?.[0]) {
      viewerTeamRoles = new Map([[row.team_id, tmRes.data[0].role]]);
    }
  }

  const isVisible =
    row.moderation_status === 'published' ||
    (viewerCtx &&
      (row.owner_id === viewerCtx.userId ||
        isAdminRole(viewerCtx.profile.role) ||
        viewerTeamRoles.has(row.team_id ?? '')));

  if (!isVisible) {
    return { schemaMissing: false, project: null, comments: [] };
  }

  const [commentsRes, teamRes, likedRes, bookmarkedRes] = await Promise.all([
    supabaseRestRequest<{
      id: string;
      project_id: string;
      parent_comment_id: string | null;
      author_id: string;
      body: string;
      created_at: string;
      updated_at: string;
    }[]>(
      `/project_comments?project_id=eq.${encodeURIComponent(row.id)}&is_hidden=eq.false&order=created_at.asc&limit=200&select=id,project_id,parent_comment_id,author_id,body,created_at,updated_at`,
      { useServiceRole: useService },
    ),
    row.team_id
      ? supabaseRestRequest<{ id: string; name: string; username: string }[]>(
          `/teams?id=eq.${encodeURIComponent(row.team_id)}&select=id,name,username&limit=1`,
          { useServiceRole: useService },
        )
      : Promise.resolve({ data: [], error: null, code: null, details: null, hint: null, status: 200 }),
    viewerCtx
      ? supabaseRestRequest<{ id: string }[]>(
          `/project_likes?project_id=eq.${encodeURIComponent(row.id)}&user_id=eq.${encodeURIComponent(viewerCtx.userId)}&select=id&limit=1`,
          { useServiceRole: useService },
        )
      : Promise.resolve({ data: [], error: null, code: null, details: null, hint: null, status: 200 }),
    viewerCtx
      ? supabaseRestRequest<{ id: string }[]>(
          `/project_bookmarks?project_id=eq.${encodeURIComponent(row.id)}&user_id=eq.${encodeURIComponent(viewerCtx.userId)}&select=id&limit=1`,
          { useServiceRole: useService },
        )
      : Promise.resolve({ data: [], error: null, code: null, details: null, hint: null, status: 200 }),
  ]);

  const userIds = new Set<string>([row.owner_id]);
  for (const c of commentsRes.data ?? []) userIds.add(c.author_id);
  const profileMap = await fetchPublicProfileSummaryMap(Array.from(userIds));

  const teamMap = new Map<string, { name: string; username: string }>();
  if (teamRes.data?.[0]) {
    teamMap.set(teamRes.data[0].id, {
      name: teamRes.data[0].name,
      username: teamRes.data[0].username,
    });
  }

  const project = mapProjectRow(
    row,
    profileMap,
    teamMap,
    new Set(likedRes.data?.length ? [row.id] : []),
    new Set(bookmarkedRes.data?.length ? [row.id] : []),
    viewerCtx,
    viewerTeamRoles,
  );

  const flatComments: ProjectCommentItem[] = (commentsRes.data ?? []).map((c) => {
    const p = profileMap.get(c.author_id);
    return {
      id: c.id,
      projectId: c.project_id,
      parentCommentId: c.parent_comment_id,
      authorId: c.author_id,
      authorName: p?.fullName ?? 'Verified Student',
      authorInitials: p?.initials ?? 'VS',
      authorAvatarUrl: p?.avatarUrl ?? null,
      authorBranchShortName: p?.branchShortName ?? null,
      body: c.body,
      createdAt: c.created_at,
      updatedAt: c.updated_at,
      replies: [],
    };
  });

  const byId = new Map(flatComments.map((c) => [c.id, c]));
  const rootComments: ProjectCommentItem[] = [];
  for (const c of flatComments) {
    if (c.parentCommentId && byId.has(c.parentCommentId)) {
      byId.get(c.parentCommentId)!.replies.push(c);
    } else {
      rootComments.push(c);
    }
  }

  return { schemaMissing: false, project, comments: rootComments };
}

export async function getAdminTeamsBundle(): Promise<AdminTeamsBundle> {
  const empty: AdminTeamsBundle = {
    schemaMissing: false,
    stats: {
      totalTeams: 0,
      activeTeams: 0,
      suspendedTeams: 0,
      totalProjects: 0,
      featuredProjects: 0,
      totalTasks: 0,
      totalProjectLikes: 0,
      totalProjectViews: 0,
      openProjectReports: 0,
    },
    teams: [],
    projects: [],
    reports: [],
  };

  if (!isSupabaseAdminConfigured()) return empty;

  const [teamsRes, membersRes, projectsRes, reportsRes, tasksRes] = await Promise.all([
    supabaseRestRequest<RawTeamRow[]>(
      '/teams?order=created_at.desc&limit=200&select=id,team_code,name,username,logo_path,description,project_title,project_category,required_skills,college_id,branch_id,department_name,owner_id,leader_skills,visibility,join_mode,allow_join_requests,max_members,invite_code,project_progress,status,created_at,updated_at,colleges(short_name),branches(name)',
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<{ team_id: string; user_id: string; role: TeamRole }[]>(
      '/team_members?select=team_id,user_id,role&limit=2000',
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<RawProjectRow[]>(
      '/projects?order=created_at.desc&limit=200&select=id,team_id,owner_id,title,slug,description,category,technologies,thumbnail_path,screenshot_paths,demo_video_path,demo_video_url,github_url,live_url,project_status,team_members_display,views_count,likes_count,comments_count,bookmarks_count,is_featured,moderation_status,created_at,updated_at',
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<{
      id: string;
      project_id: string;
      reporter_id: string;
      reason: string;
      details: string;
      status: 'open' | 'under_review' | 'resolved' | 'dismissed';
      resolution_notes: string | null;
      created_at: string;
    }[]>(
      '/project_reports?order=created_at.desc&limit=100&select=id,project_id,reporter_id,reason,details,status,resolution_notes,created_at',
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<{ id: string }[]>('/team_tasks?select=id&limit=1000', {
      useServiceRole: true,
      expectedErrorCodes: ['42P01', 'PGRST205'],
    }),
  ]);

  if (
    isTeamsSchemaMissing(teamsRes.code) ||
    isTeamsSchemaMissing(projectsRes.code) ||
    isTeamsSchemaMissing(reportsRes.code)
  ) {
    return { ...empty, schemaMissing: true };
  }

  const rawTeams = teamsRes.data ?? [];
  const rawProjects = projectsRes.data ?? [];
  const rawReports = reportsRes.data ?? [];

  const memberCounts = new Map<string, number>();
  for (const m of membersRes.data ?? []) {
    memberCounts.set(m.team_id, (memberCounts.get(m.team_id) ?? 0) + 1);
  }

  const userIds = new Set<string>();
  for (const t of rawTeams) userIds.add(t.owner_id);
  for (const p of rawProjects) userIds.add(p.owner_id);
  for (const r of rawReports) userIds.add(r.reporter_id);

  const profileMap = await fetchPublicProfileSummaryMap(Array.from(userIds));
  const teamMap = new Map(rawTeams.map((t) => [t.id, { name: t.name, username: t.username }]));
  const projectTitleMap = new Map(rawProjects.map((p) => [p.id, p.title]));

  const teams = rawTeams.map((t) =>
    mapTeamRow(t, profileMap, memberCounts, new Map(), new Set(), { exposeInviteCode: true }),
  );
  const projects = rawProjects.map((p) =>
    mapProjectRow(p, profileMap, teamMap, new Set(), new Set(), null, new Map()),
  );
  const reports: AdminProjectReportItem[] = rawReports.map((r) => ({
    id: r.id,
    projectId: r.project_id,
    projectTitle: projectTitleMap.get(r.project_id) ?? 'Removed Project',
    reporterName: profileMap.get(r.reporter_id)?.fullName ?? 'Student Reporter',
    reason: r.reason,
    details: r.details,
    status: r.status,
    resolutionNotes: r.resolution_notes,
    createdAt: r.created_at,
  }));

  return {
    schemaMissing: false,
    stats: {
      totalTeams: teams.length,
      activeTeams: teams.filter((t) => t.status === 'active').length,
      suspendedTeams: teams.filter((t) => t.status === 'suspended').length,
      totalProjects: projects.filter((p) => p.moderationStatus !== 'removed').length,
      featuredProjects: projects.filter((p) => p.isFeatured && p.moderationStatus === 'published').length,
      totalTasks: tasksRes.data?.length ?? 0,
      totalProjectLikes: projects.reduce((sum, p) => sum + p.likesCount, 0),
      totalProjectViews: projects.reduce((sum, p) => sum + p.viewsCount, 0),
      openProjectReports: reports.filter((r) => r.status === 'open' || r.status === 'under_review').length,
    },
    teams,
    projects,
    reports,
  };
}
