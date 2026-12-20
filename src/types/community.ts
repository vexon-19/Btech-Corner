export type ContributorBadgeSlug =
  | 'first-contributor'
  | 'knowledge-sharer'
  | 'community-helper'
  | 'top-contributor';

export type LeaderboardSortOption = 'approved' | 'votes' | 'downloads';

export interface EarnedContributorBadge {
  slug: ContributorBadgeSlug;
  id: string;
  name: string;
  criterion: string;
  description: string;
  tier: 'foundation' | 'community' | 'excellence';
}

export interface PublicContributorItem {
  userId: string;
  fullName: string;
  initials: string;
  avatarUrl: string | null;
  bio: string;
  collegeName: string | null;
  branchId: string | null;
  branchName: string | null;
  semesterLabel: string | null;
  approvedCount: number;
  helpfulVotes: number;
  totalDownloads: number;
  badgeSlugs: ContributorBadgeSlug[];
  isVerifiedSuperAdmin?: boolean;
  isVerifiedCollegeRep?: boolean;
  joinedAt: string;
}

export interface PublicContributorResourceItem {
  id: string;
  title: string;
  description: string;
  subjectName: string;
  categoryName: string;
  collegeShortName: string;
  branchName: string;
  semesterLabel: string;
  downloadCount: number;
  helpfulCount: number;
  createdAt: string;
}

export interface PublicContributorDetail {
  profile: PublicContributorItem & {
    acceptedAnswersCount: number;
  };
  resources: PublicContributorResourceItem[];
}

export type DiscussionPostKind = 'discussion' | 'question' | 'resource_request' | 'study_group';

export type DiscussionFeedScope = 'college' | 'india';

export type SocialPostCategory = 'general' | 'project' | 'achievement' | 'event';

export type DiscussionScopeFilter = 'all' | 'branch' | 'cross_branch' | 'college' | 'india';

export interface DiscussionThreadItem {
  id: string;
  collegeId: string;
  collegeName?: string | null;
  collegeShortName?: string | null;
  branchId: string | null;
  branchName: string | null;
  branchShortName: string | null;
  semesterId: number | null;
  semesterLabel: string | null;
  subjectName: string | null;
  postKind: DiscussionPostKind;
  feedScope?: DiscussionFeedScope;
  postCategory?: SocialPostCategory;
  title: string;
  body: string;
  mediaPaths?: string[];
  videoPath?: string | null;
  projectUrl?: string | null;
  githubUrl?: string | null;
  hashtags?: string[];
  collegeTags?: string[];
  techTags?: string[];
  likesCount?: number;
  bookmarksCount?: number;
  viewerHasLiked?: boolean;
  viewerHasBookmarked?: boolean;
  isCrossBranch: boolean;
  isPinned: boolean;
  isResolved: boolean;
  replyCount: number;
  authorId: string;
  authorName: string;
  authorUsername?: string | null;
  authorIsVerified?: boolean;
  authorIsVerifiedSuperAdmin?: boolean;
  authorIsVerifiedRep?: boolean;
  authorInitials: string;
  authorAvatarUrl: string | null;
  authorBranchShortName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DiscussionCommentItem {
  id: string;
  discussionId: string;
  parentCommentId?: string | null;
  authorId: string;
  authorName: string;
  authorUsername?: string | null;
  authorIsVerified?: boolean;
  authorIsVerifiedSuperAdmin?: boolean;
  authorIsVerifiedRep?: boolean;
  authorInitials: string;
  authorAvatarUrl: string | null;
  authorBranchShortName: string | null;
  body: string;
  helpfulCount: number;
  isAccepted: boolean;
  viewerHasVoted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DiscussionThreadDetail {
  thread: DiscussionThreadItem;
  comments: DiscussionCommentItem[];
  viewerState: {
    userId: string;
    isAuthor: boolean;
    isModeratorOrAdmin: boolean;
  };
}
