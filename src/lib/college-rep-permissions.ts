export const REP_PERMISSION_KEYS = [
  'resource_review',
  'resource_approve',
  'event_create',
  'event_manage',
  'college_content_moderate',
  'college_announcements',
  'college_analytics',
] as const;

export type RepPermissionKey = (typeof REP_PERMISSION_KEYS)[number];

export type RepPermissionsMap = Record<RepPermissionKey, boolean>;

export const REP_PERMISSION_LABELS: Record<
  RepPermissionKey,
  { label: string; description: string }
> = {
  resource_review: {
    label: 'Resource Review',
    description: 'View pending, approved, and rejected resource submissions for assigned scope.',
  },
  resource_approve: {
    label: 'Resource Approval',
    description: 'Approve or reject college/branch resources with audited moderation notes.',
  },
  event_create: {
    label: 'Event Creation',
    description: 'Create official college-scoped events (cannot create All-India events).',
  },
  event_manage: {
    label: 'Event Management',
    description: 'Edit, publish, cancel, or archive authorized college/branch events.',
  },
  college_content_moderate: {
    label: 'Content Moderation',
    description: 'Review reported college-specific discussions and hide/restore violating posts.',
  },
  college_announcements: {
    label: 'College Announcements',
    description: 'Send and manage college-wide or branch-specific announcements.',
  },
  college_analytics: {
    label: 'College Analytics',
    description: 'View engagement counts and pending moderation metrics for assigned college.',
  },
};

export const DEFAULT_REP_PERMISSIONS: RepPermissionsMap = {
  resource_review: true,
  resource_approve: true,
  event_create: true,
  event_manage: true,
  college_content_moderate: false,
  college_announcements: true,
  college_analytics: true,
};

export function normalizeRepPermissions(raw: unknown): RepPermissionsMap {
  const base: RepPermissionsMap = { ...DEFAULT_REP_PERMISSIONS };
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  for (const key of REP_PERMISSION_KEYS) {
    if (typeof obj[key] === 'boolean') {
      base[key] = obj[key];
    }
  }
  return base;
}
