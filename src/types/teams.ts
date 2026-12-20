export type TeamRole = 'owner' | 'co_leader' | 'member' | 'viewer';
export type TeamVisibility = 'public' | 'private';
export type TeamJoinMode = 'open' | 'approval' | 'invite_only';
export type TeamStatus = 'active' | 'completed' | 'archived' | 'suspended' | 'removed';
export type JoinRequestStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn';
export type JoinMethod = 'created' | 'search' | 'invite_code' | 'invite_url' | 'leader_added';

export type ProjectStatus = 'planning' | 'in_progress' | 'mvp' | 'completed' | 'live';
export type ProjectModerationStatus = 'published' | 'hidden' | 'removed';
export type ProjectSortOption = 'latest' | 'trending' | 'most_liked' | 'most_viewed' | 'featured';

export type TeamTaskStatus = 'todo' | 'in_progress' | 'review' | 'done';
export type TeamTaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface ProjectCollaboratorCredit {
  name: string;
  role: string;
  userId?: string | null;
}

export interface AchievementBadgeItem {
  slug: string;
  name: string;
  description: string;
  tier: 'starter' | 'collaboration' | 'spotlight' | 'elite';
  earned: boolean;
  progressText: string;
}

export interface TeamSummaryItem {
  id: string;
  teamCode: string;
  name: string;
  username: string;
  logoPath: string | null;
  description: string;
  projectTitle: string;
  projectCategory: string;
  requiredSkills: string[];
  collegeId: string | null;
  collegeShortName: string | null;
  branchId: string | null;
  branchName: string | null;
  departmentName: string;
  ownerId: string;
  ownerName: string;
  ownerInitials: string;
  ownerAvatarUrl: string | null;
  visibility: TeamVisibility;
  joinMode: TeamJoinMode;
  allowJoinRequests: boolean;
  maxMembers: number;
  memberCount: number;
  projectProgress: number;
  status: TeamStatus;
  viewerRole: TeamRole | null;
  viewerHasPendingRequest: boolean;
  inviteCode?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TeamMemberItem {
  id: string;
  teamId: string;
  userId: string;
  fullName: string;
  initials: string;
  avatarUrl: string | null;
  handle: string | null;
  role: TeamRole;
  skills: string[];
  academicYear: number | null;
  departmentLabel: string | null;
  joinedVia: JoinMethod;
  joinedAt: string;
}

export interface TeamJoinRequestItem {
  id: string;
  teamId: string;
  userId: string;
  applicantName: string;
  applicantInitials: string;
  applicantAvatarUrl: string | null;
  applicantDepartment: string | null;
  applicantYear: number | null;
  requestedVia: 'search' | 'invite_code' | 'invite_url';
  message: string;
  skills: string[];
  status: JoinRequestStatus;
  reviewedBy: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface TeamInvitationItem {
  id: string;
  teamId: string;
  code: string;
  roleToAssign: 'member' | 'viewer' | 'co_leader';
  maxUses: number | null;
  usesCount: number;
  isActive: boolean;
  expiresAt: string | null;
  createdAt: string;
}

export interface TeamTaskItem {
  id: string;
  teamId: string;
  title: string;
  description: string;
  status: TeamTaskStatus;
  priority: TeamTaskPriority;
  assigneeId: string | null;
  assigneeName: string | null;
  assigneeAvatarUrl: string | null;
  dueDate: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface TeamAnnouncementItem {
  id: string;
  teamId: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  title: string;
  body: string;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TeamDiscussionMessageItem {
  id: string;
  teamId: string;
  parentId: string | null;
  authorId: string;
  authorName: string;
  authorInitials: string;
  authorAvatarUrl: string | null;
  authorRole: TeamRole | null;
  body: string;
  createdAt: string;
  updatedAt: string;
  replies: TeamDiscussionMessageItem[];
}

export interface TeamFileItem {
  id: string;
  teamId: string;
  uploaderId: string;
  uploaderName: string;
  fileName: string;
  fileMimeType: string;
  fileSizeBytes: number;
  notes: string;
  createdAt: string;
}

export interface TeamActivityItem {
  id: string;
  teamId: string;
  actorId: string | null;
  actorName: string;
  eventType: string;
  summary: string;
  createdAt: string;
}

export interface ProjectCardItem {
  id: string;
  teamId: string | null;
  teamName: string | null;
  teamUsername: string | null;
  ownerId: string;
  ownerName: string;
  ownerInitials: string;
  ownerAvatarUrl: string | null;
  title: string;
  slug: string;
  description: string;
  category: string;
  technologies: string[];
  thumbnailPath: string | null;
  screenshotPaths: string[];
  demoVideoPath: string | null;
  demoVideoUrl: string | null;
  githubUrl: string | null;
  liveUrl: string | null;
  projectStatus: ProjectStatus;
  teamMembersDisplay: ProjectCollaboratorCredit[];
  viewsCount: number;
  likesCount: number;
  commentsCount: number;
  bookmarksCount: number;
  isFeatured: boolean;
  moderationStatus: ProjectModerationStatus;
  viewerHasLiked: boolean;
  viewerHasBookmarked: boolean;
  viewerCanEdit: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectCommentItem {
  id: string;
  projectId: string;
  parentCommentId: string | null;
  authorId: string;
  authorName: string;
  authorInitials: string;
  authorAvatarUrl: string | null;
  authorBranchShortName: string | null;
  body: string;
  createdAt: string;
  updatedAt: string;
  replies: ProjectCommentItem[];
}

export interface ProjectLeaderboardEntry {
  rank: number;
  projectId: string;
  title: string;
  category: string;
  ownerName: string;
  teamUsername: string | null;
  likesCount: number;
  viewsCount: number;
  bookmarksCount: number;
  commentsCount: number;
  score: number;
  isFeatured: boolean;
}

export interface TeamWorkspaceDetail {
  team: TeamSummaryItem;
  members: TeamMemberItem[];
  joinRequests: TeamJoinRequestItem[];
  invitations: TeamInvitationItem[];
  tasks: TeamTaskItem[];
  announcements: TeamAnnouncementItem[];
  discussions: TeamDiscussionMessageItem[];
  files: TeamFileItem[];
  activity: TeamActivityItem[];
  projects: ProjectCardItem[];
}

export interface TeamsHubBundle {
  schemaMissing: boolean;
  projects: ProjectCardItem[];
  trendingProjects: ProjectCardItem[];
  featuredProjects: ProjectCardItem[];
  leaderboard: ProjectLeaderboardEntry[];
  exploreTeams: TeamSummaryItem[];
  myTeams: TeamSummaryItem[];
  bookmarkedProjects: ProjectCardItem[];
  achievements: AchievementBadgeItem[];
}

export interface AdminTeamsBundle {
  schemaMissing: boolean;
  stats: {
    totalTeams: number;
    activeTeams: number;
    suspendedTeams: number;
    totalProjects: number;
    featuredProjects: number;
    totalTasks: number;
    totalProjectLikes: number;
    totalProjectViews: number;
    openProjectReports: number;
  };
  teams: TeamSummaryItem[];
  projects: ProjectCardItem[];
  reports: AdminProjectReportItem[];
}

export interface AdminProjectReportItem {
  id: string;
  projectId: string;
  projectTitle: string;
  reporterName: string;
  reason: string;
  details: string;
  status: 'open' | 'under_review' | 'resolved' | 'dismissed';
  resolutionNotes: string | null;
  createdAt: string;
}
