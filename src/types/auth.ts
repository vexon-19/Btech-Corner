import type { AccentColor, ThemeMode } from '@/types';

export type UserRole = 'student' | 'moderator' | 'admin' | 'super_admin';

export interface CollegeOption {
  id: string;
  code: string;
  name: string;
  shortName: string;
  city: string;
  state: string;
  country?: string;
  universityId?: string | null;
  websiteUrl?: string | null;
  logoUrl?: string | null;
  collegeType?: string;
  description?: string;
}

export interface BranchOption {
  id: string;
  masterBranchId?: string | null;
  collegeId: string;
  code: string;
  name: string;
  shortName: string;
  totalSemesters: number;
}

export interface SemesterOption {
  id: number;
  number: number;
  label: string;
}

export interface StateOption {
  code: string;
  name: string;
  isUt: boolean;
}

export interface AcademicCatalog {
  colleges: CollegeOption[];
  branches: BranchOption[];
  semesters: SemesterOption[];
  states?: StateOption[];
  citiesByState?: Record<string, string[]>;
  source: 'supabase' | 'default-seed';
}

export interface StudentProfile {
  id: string;
  fullName: string;
  username?: string | null;
  avatarUrl: string | null;
  coverImageUrl?: string | null;
  bio: string;
  collegeId: string;
  universityId?: string | null;
  universityName?: string | null;
  collegeNameRaw?: string | null;
  collegeVerificationStatus?: 'unverified' | 'matched' | 'verified';
  branchId: string;
  semesterId: number;
  academicYear: number;
  courseType?: string;
  degreeName?: string;
  departmentName?: string;
  graduationYear?: number | null;
  country?: string;
  stateName?: string | null;
  cityName?: string | null;
  skills?: string[];
  interests?: string[];
  role: UserRole;
  showCollegePublicly: boolean;
  showBranchPublicly: boolean;
  showSemesterPublicly: boolean;
  emailVerified: boolean;
  isVerified?: boolean;
  verifiedMethod?: string | null;
  verifiedAt?: string | null;
  followersCount?: number;
  followingCount?: number;
  isSuspended: boolean;
  suspensionReason?: string | null;
  suspendedUntil?: string | null;
  createdAt: string;
}

export interface StudentPrivateDetails {
  userId: string;
  email: string;
  contactNumber: string | null;
  enrollmentNumber: string | null;
}

export interface NotificationPreferenceSettings {
  follows: boolean;
  engagement: boolean;
  teams: boolean;
  college: boolean;
  events: boolean;
}

export interface AuthenticatedContext {
  userId: string;
  email: string;
  emailConfirmedAt: string | null;
  accessToken: string;
  profile: StudentProfile;
  college: CollegeOption;
  branch: BranchOption;
  semester: SemesterOption;
  privateDetails: StudentPrivateDetails | null;
  preferences: {
    mode: ThemeMode;
    accent: AccentColor;
    notifications?: NotificationPreferenceSettings;
  };
  preferencesStatus?: 'loaded' | 'unavailable';
  preferencesError?: string | null;
}

export interface PeerStudentSummary {
  id: string;
  fullName: string;
  username?: string | null;
  initials: string;
  avatarUrl: string | null;
  bio: string;
  collegeLabel: string | null;
  branchLabel: string | null;
  semesterLabel: string | null;
  isVerified?: boolean;
  approvedCount?: number;
  helpfulVotes?: number;
}

export interface DashboardResourceItem {
  id: string;
  title: string;
  description: string;
  subjectName: string;
  categoryName: string;
  semesterLabel: string;
  downloadCount: number;
  helpfulCount: number;
  createdAt: string;
}

export interface DashboardDiscussionItem {
  id: string;
  title: string;
  body: string;
  replyCount: number;
  isCrossBranch: boolean;
  postKind?: string;
  subjectName?: string | null;
  isResolved?: boolean;
  createdAt: string;
}

export interface DashboardAnnouncementItem {
  id: string;
  title: string;
  body: string;
  isCollegeWide: boolean;
  publishedAt: string;
}

export interface DashboardNotificationItem {
  id: string;
  title: string;
  body: string;
  linkHref: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface StudentDashboardData {
  latestResources: DashboardResourceItem[];
  recentlyViewed: DashboardResourceItem[];
  bookmarks: DashboardResourceItem[];
  contributions: {
    approvedCount: number;
    pendingCount: number;
    helpfulVotes: number;
  };
  discussions: DashboardDiscussionItem[];
  announcements: DashboardAnnouncementItem[];
  notifications: DashboardNotificationItem[];
  branchPeers: PeerStudentSummary[];
  peersStatus?: 'loaded' | 'unavailable';
  peersError?: string | null;
}
