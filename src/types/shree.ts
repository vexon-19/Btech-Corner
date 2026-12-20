export interface ShreeResourceMatch {
  id: string;
  title: string;
  subjectName: string;
  categoryName: string;
  branchShortName: string;
  semesterLabel: string;
  downloadCount: number;
  helpfulCount: number;
  contributorName?: string;
}

export type ShreePageSection =
  | 'home'
  | 'resources'
  | 'resource_detail'
  | 'teams'
  | 'community'
  | 'colleges'
  | 'events'
  | 'opportunities'
  | 'notifications'
  | 'verification'
  | 'discussion_detail'
  | 'contributors'
  | 'contributor_detail'
  | 'dashboard'
  | 'upload'
  | 'uploads'
  | 'bookmarks'
  | 'peers'
  | 'profile'
  | 'settings'
  | 'auth'
  | 'onboarding'
  | 'ai_studio'
  | 'founder'
  | 'about'
  | 'contact'
  | 'moderator'
  | 'admin'
  | 'other';

export interface ShreePageContext {
  pathname: string;
  section: ShreePageSection;
  entityId?: string | null;
}

export type ShreeSuggestedAction =
  | {
      id: string;
      kind: 'navigate';
      label: string;
      description?: string;
      href: string;
    }
  | {
      id: string;
      kind: 'bookmark_resource';
      label: string;
      description: string;
      resourceId: string;
      requiresConfirmation: true;
    };

export interface ShreeChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  matchedResources?: ShreeResourceMatch[];
  actions?: ShreeSuggestedAction[];
  createdAt: string;
}

export interface ShreeConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShreeConversationDetail extends ShreeConversationSummary {
  messages: ShreeChatMessage[];
}

export interface ShreePublicConfig {
  enabled: boolean;
  welcomeMessage: string;
  suggestedPrompts: string[];
  aiConfigured: boolean;
  providerLabel: string;
  isAuthenticated: boolean;
  userSummary: {
    firstName: string;
    branchShortName: string;
    semesterLabel: string;
    collegeShortName: string;
  } | null;
}

export interface ShreeAdminAnalyticsBundle {
  config: {
    shreeEnabled: boolean;
    welcomeMessage: string;
    suggestedPrompts: string[];
    aiConfigured: boolean;
    providerLabel: string;
    modelName: string;
  };
  metrics: {
    totalRequests: number;
    successfulRequests: number;
    errorRequests: number;
    rateLimitedRequests: number;
    unconfiguredRequests: number;
    successRatePercent: number;
    avgLatencyMs: number;
    totalResourceMatches: number;
    uniqueAuthenticatedUsers: number;
    activeConversationsCount: number;
  };
  dailyUsage: {
    date: string;
    label: string;
    requests: number;
    errors: number;
  }[];
  errorBreakdown: {
    errorCode: string;
    count: number;
    lastOccurredAt: string;
  }[];
}
