export type ThemeMode = 'light' | 'dark' | 'system';

export type AccentColor = 'blue' | 'violet' | 'emerald' | 'orange';

export interface ThemePreferences {
  mode: ThemeMode;
  accent: AccentColor;
}

export type ResourceCategorySlug =
  | 'notes'
  | 'pyqs'
  | 'practical-manuals'
  | 'lab-experiments'
  | 'assignment-solutions'
  | 'ppts'
  | 'reference-materials'
  | 'other-study-materials';

export interface AcademicCategory {
  id: string;
  index: string;
  slug: ResourceCategorySlug;
  name: string;
  shortName: string;
  description: string;
  acceptedFormats: string[];
  typicalUseCase: string;
}

export interface ApprovedResourceSummary {
  id: string;
  title: string;
  description: string;
  category: string;
  college: string;
  branch: string;
  semester: number;
  subject: string;
  uploaderId?: string;
  contributorName: string;
  allowDownload?: boolean;
  showIdentity?: boolean;
  createdAt: string;
  downloadCount: number;
  helpfulVotes: number;
}

export interface ContributorBadgeDefinition {
  id: string;
  name: string;
  criterion: string;
  description: string;
  tier: 'foundation' | 'community' | 'excellence';
}

export interface ContributorSummary {
  id: string;
  name: string;
  initials: string;
  avatarUrl: string | null;
  college: string;
  branch: string;
  approvedResourceCount: number;
  helpfulVotes: number;
  badges: string[];
}

export interface PlatformStatistic {
  id: string;
  label: string;
  value: number;
  suffix?: string;
  detail: string;
  isLiveConnected: boolean;
}

export interface TestimonialItem {
  id: string;
  authorName: string;
  branch: string;
  college: string;
  quote: string;
  verifiedAt: string;
}

export interface NavItem {
  label: string;
  href: string;
  group: 'primary' | 'auth' | 'cta';
  description?: string;
}

export interface ConfigurableSocialLink {
  id: 'instagram' | 'linkedin' | 'github' | 'portfolio' | 'email';
  label: string;
  url: string | null;
  envVarName: string;
}
