export type ResourceModerationStatus = 'pending_review' | 'approved' | 'rejected';

export type ResourceSortOption = 'latest' | 'oldest' | 'downloads' | 'helpful';

export type UploadDateWindow = 'all' | '7d' | '30d' | '90d';

export interface ResourceCategoryOption {
  id: number;
  slug: string;
  name: string;
  description: string;
}

export interface LibraryResourceItem {
  id: string;
  title: string;
  description: string;
  categoryId: number;
  categorySlug: string;
  categoryName: string;
  collegeId: string;
  collegeName: string;
  collegeShortName: string;
  branchId: string;
  branchName: string;
  branchShortName: string;
  semesterId: number;
  semesterNumber: number;
  semesterLabel: string;
  subjectName: string;
  unitLabel: string | null;
  resourceType: string;
  academicYear: number;
  academicSession: string;
  tags: string[];
  fileMimeType: string;
  fileSizeBytes: number;
  hasCoverImage: boolean;
  isCollegeWide: boolean;
  allowDownload: boolean;
  showIdentity: boolean;
  requestedAllowDownload?: boolean;
  requestedShowIdentity?: boolean;
  permissionsOverridden?: boolean;
  permissionsOverrideReason?: string | null;
  uploaderId: string | null;
  uploaderIsVerifiedSuperAdmin?: boolean;
  uploaderIsVerifiedRep?: boolean;
  contributorName: string;
  status: ResourceModerationStatus;
  moderationNotes: string | null;
  downloadCount: number;
  helpfulCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ResourceDetailData {
  resource: LibraryResourceItem;
  viewerState: {
    isAuthenticated: boolean;
    isOwner: boolean;
    isModeratorOrAdmin: boolean;
    hasBookmarked: boolean;
    hasVoted: boolean;
  };
}

export interface ResourceReportItem {
  id: string;
  resourceId: string;
  resourceTitle: string;
  reporterId: string;
  reporterName: string;
  reason: string;
  details: string;
  status: 'open' | 'resolved' | 'dismissed';
  resolutionNotes: string | null;
  createdAt: string;
}

export interface ResourceLibraryFilters {
  q: string;
  collegeId: string;
  universityId?: string;
  branchId: string;
  semesterId: string;
  subject: string;
  categoryId: string;
  academicYear: string;
  resourceType: string;
  dateWindow: UploadDateWindow;
  sort: ResourceSortOption;
}
