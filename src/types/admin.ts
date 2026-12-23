import type { UserRole } from '@/types/auth';
import type { ResourceModerationStatus } from '@/types/resources';

export type AdminDateRange = 'today' | '7d' | '30d' | '90d' | 'all';

export interface AdminOverviewSummary {
  totalStudents: number;
  newRegistrations: number;
  activeStudents: number;
  approvedResources: number;
  pendingResources: number;
  rejectedResources: number;
  totalDiscussions: number;
  totalReplies: number;
  totalDownloads: number;
  totalReports: number;
  openReports: number;
  totalBugReports: number;
  openBugReports: number;
  recentSecurityEvents: number;
  criticalSecurityEvents: number;
  suspendedAccounts: number;
  totalBranches: number;
  totalBranchMappings?: number;
  totalSemesters: number;
}

export interface AdminTimeSeriesPoint {
  bucket: string;
  label: string;
  registrations: number;
  uploads: number;
  downloads: number;
  communityActivity: number;
}

export interface AdminBranchDistributionItem {
  branchId: string;
  branchName: string;
  branchShortName: string;
  collegeId?: string;
  collegeName?: string;
  collegeShortName?: string;
  studentsCount: number;
  resourcesCount: number;
  discussionsCount: number;
}

export interface AdminSemesterDistributionItem {
  semesterId: number;
  semesterLabel: string;
  studentsCount: number;
  resourcesCount: number;
}

export interface AdminPopularSubjectItem {
  subjectName: string;
  resourceCount: number;
  downloadCount: number;
}

export interface AdminTopResourceItem {
  id: string;
  title: string;
  subjectName: string;
  branchName: string;
  downloadCount: number;
  helpfulCount: number;
}

export interface AdminContributorMetricItem {
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  branchName: string;
  totalUploads: number;
  approvedUploads: number;
  downloads: number;
  helpfulVotes: number;
  communityPosts: number;
}

export interface AdminAnalyticsBundle {
  range: AdminDateRange;
  summary: AdminOverviewSummary;
  series: AdminTimeSeriesPoint[];
  branchDistribution: AdminBranchDistributionItem[];
  semesterDistribution: AdminSemesterDistributionItem[];
  popularSubjects: AdminPopularSubjectItem[];
  topDownloadedResources: AdminTopResourceItem[];
  contributors: AdminContributorMetricItem[];
  warnings?: string[];
}

export interface UserDeletionImpact {
  approvedResourcesToPreserve: number;
  unapprovedResourcesToDelete: number;
  discussionsToDelete: number;
  commentsToDelete: number;
  ownedTeamsToDelete: number;
  ownedProjectsToDelete: number;
  shreeConversationsToDelete: number;
  verificationDocsToDelete: number;
  isActiveCollegeRep: boolean;
}

export interface AdminStudentListItem {
  id: string;
  fullName: string;
  email: string | null;
  avatarUrl: string | null;
  role: UserRole;
  isCollegeRep?: boolean;
  adminUsername: string | null;
  collegeShortName: string;
  branchId: string;
  branchName: string;
  semesterId: number;
  semesterLabel: string;
  academicYear: number;
  emailVerified: boolean;
  isSuspended: boolean;
  suspensionReason: string | null;
  suspendedAt: string | null;
  suspendedUntil: string | null;
  enrollmentNumber: string | null;
  uploadedCount: number;
  approvedCount: number;
  discussionCount: number;
  replyCount: number;
  createdAt: string;
}

export interface AdminStudentDetailData {
  student: AdminStudentListItem;
  bio: string;
  email: string | null;
  deletionImpact?: UserDeletionImpact;
  resources: {
    id: string;
    title: string;
    subjectName: string;
    status: ResourceModerationStatus;
    downloadCount: number;
    helpfulCount: number;
    createdAt: string;
  }[];
  discussions: {
    id: string;
    title: string;
    postKind: string;
    replyCount: number;
    isHidden: boolean;
    createdAt: string;
  }[];
  moderationHistory: AdminAuditLogItem[];
}

export interface AdminResourceListItem {
  id: string;
  title: string;
  description: string;
  categoryName: string;
  collegeShortName: string;
  branchId: string;
  branchName: string;
  branchShortName: string;
  isCollegeWide: boolean;
  semesterLabel: string;
  subjectName: string;
  uploaderId: string;
  uploaderName: string;
  status: ResourceModerationStatus;
  moderationNotes: string | null;
  requestedAllowDownload: boolean;
  allowDownload: boolean;
  requestedShowIdentity: boolean;
  showIdentity: boolean;
  permissionsOverriddenAt: string | null;
  permissionsOverrideReason: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  downloadCount: number;
  helpfulCount: number;
  reportCount: number;
  duplicateGroupCount: number;
  fileSha256: string | null;
  filePath: string;
  fileMimeType: string;
  createdAt: string;
}

export interface AdminDiscussionListItem {
  id: string;
  title: string;
  body: string;
  postKind: string;
  subjectName: string | null;
  branchId: string | null;
  branchName: string;
  semesterLabel: string | null;
  authorId: string;
  authorName: string;
  isCrossBranch: boolean;
  isPinned: boolean;
  isHidden: boolean;
  moderationReason: string | null;
  replyCount: number;
  createdAt: string;
}

export interface AdminCommentListItem {
  id: string;
  discussionId: string;
  discussionTitle: string;
  authorId: string;
  authorName: string;
  body: string;
  helpfulCount: number;
  isAccepted: boolean;
  createdAt: string;
}

export type AdminReportStatus = 'pending' | 'under_review' | 'resolved' | 'dismissed';

export interface AdminReportListItem {
  id: string;
  targetType: 'resource' | 'discussion' | 'comment' | 'student';
  resourceId: string | null;
  targetDiscussionId: string | null;
  targetCommentId: string | null;
  targetTitle: string;
  reporterId: string;
  reporterName: string;
  reason: string;
  details: string;
  evidenceNotes: string | null;
  status: AdminReportStatus;
  assignedTo: string | null;
  assignedToName: string | null;
  resolutionNotes: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface AdminAnnouncementItem {
  id: string;
  collegeId: string;
  collegeShortName: string;
  branchId: string | null;
  branchName: string | null;
  semesterId: number | null;
  semesterLabel: string | null;
  title: string;
  body: string;
  isPublished: boolean;
  publishedAt: string;
  expiresAt: string | null;
  createdBy: string;
  createdByName: string;
  createdAt: string;
}

export interface AdminAuditLogItem {
  id: string;
  actorId: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  targetTable: string;
  targetId: string | null;
  reason: string | null;
  previousValue: Record<string, unknown> | null;
  newValue: Record<string, unknown> | null;
  requestId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface PlatformSettingsRecord {
  allowRegistrations: boolean;
  allowCrossBranchDiscussions: boolean;
  requireResourceApproval: boolean;
  maxUploadMb: number;
  platformNotice: string;
  emailAlertsEnabled: boolean;
  alertOnBugReport: boolean;
  alertOnPendingResource: boolean;
  alertOnSecurityIncident: boolean;
  alertOnAccountSuspension: boolean;
  alertOnUnauthorizedAccess: boolean;
  alertOnPlatformError: boolean;
  updatedAt: string | null;
}

export type BugReportCategory =
  | 'login_registration'
  | 'dashboard'
  | 'resource_upload'
  | 'resource_download_preview'
  | 'search_filter'
  | 'moderation_admin'
  | 'shree_ai'
  | 'ui_layout'
  | 'performance'
  | 'security_privacy'
  | 'other';

export type BugReportSeverity = 'low' | 'medium' | 'high' | 'critical';

export type BugReportStatus =
  | 'new'
  | 'under_review'
  | 'in_progress'
  | 'resolved'
  | 'rejected';

export interface AdminBugReportItem {
  id: string;
  reportCode: string;
  title: string;
  category: BugReportCategory;
  severity: BugReportSeverity;
  description: string;
  stepsToReproduce: string | null;
  expectedBehavior: string | null;
  actualBehavior: string | null;
  pageUrl: string | null;
  reporterEmail: string | null;
  reporterName: string | null;
  userId: string | null;
  browserInfo: string | null;
  attachmentPath: string | null;
  attachmentName: string | null;
  attachmentMime: string | null;
  attachmentSize: number | null;
  status: BugReportStatus;
  assignedTo: string | null;
  assignedToName: string | null;
  adminNotes: string | null;
  resolutionNotes: string | null;
  emailDeliveryStatus: string;
  reviewedByName: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminSecurityEventItem {
  id: string;
  eventType: string;
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
  actorUserId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  ipHash: string | null;
  userAgent: string | null;
  resourceId: string | null;
  resourceTitle: string | null;
  targetPath: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  emailAlertSent: boolean;
  createdAt: string;
}

export interface AdminResourceAccessLogItem {
  id: string;
  resourceId: string;
  resourceTitle: string;
  userId: string | null;
  userName: string | null;
  accessMode: 'preview' | 'download' | 'signed_url';
  outcome: 'allowed' | 'denied';
  reasonCode: string | null;
  ipHash: string | null;
  createdAt: string;
}

export interface AdminSecurityBundle {
  events: AdminSecurityEventItem[];
  accessLogs: AdminResourceAccessLogItem[];
  summary: {
    totalEvents24h: number;
    highCriticalEvents24h: number;
    blockedDownloads24h: number;
    failedLogins24h: number;
    emailConfigured: boolean;
    alertRecipient: string;
  };
}

export interface StaffMemberItem {
  id: string;
  fullName: string;
  role: UserRole;
  adminUsername: string | null;
  branchName: string;
  isSuspended: boolean;
  createdAt: string;
}

export interface MasterBranchItem {
  id: string;
  code: string;
  name: string;
  shortName: string;
  defaultSemesters: number;
  isActive: boolean;
  displayOrder: number;
  collegeCount: number;
  activeCollegeCount: number;
  studentsCount: number;
  resourcesCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CollegeBranchMappingItem {
  id: string;
  collegeId: string;
  masterBranchId: string;
  code: string;
  name: string;
  shortName: string;
  totalSemesters: number;
  isActive: boolean;
  studentsCount: number;
  resourcesCount: number;
}
