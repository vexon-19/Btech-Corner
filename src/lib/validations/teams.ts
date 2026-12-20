import { z } from 'zod';

export const PROJECT_CATEGORIES = [
  'AI & Machine Learning',
  'Cybersecurity',
  'Web Development',
  'Mobile Apps',
  'Cloud & DevOps',
  'Data Science',
  'IoT & Embedded',
  'Systems & Core CS',
  'Blockchain & Web3',
  'UI/UX & Product',
  'Open Source / Other',
] as const;

export const PROJECT_STATUS_OPTIONS = [
  { value: 'planning', label: 'Planning' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'mvp', label: 'MVP Built' },
  { value: 'completed', label: 'Completed' },
  { value: 'live', label: 'Live / Deployed' },
] as const;

const TEAM_USERNAME_RE = /^@[a-z0-9][a-z0-9_-]{2,29}$/;

export function normalizeTeamUsername(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '');
  if (!cleaned) return '';
  return cleaned.startsWith('@') ? cleaned : `@${cleaned}`;
}

export function normalizeStringList(raw: unknown, maxItems = 15, maxLen = 40): string[] {
  const parts = Array.isArray(raw)
    ? raw.map((item) => String(item))
    : typeof raw === 'string'
      ? raw.split(',')
      : [];

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    const cleaned = part.trim().slice(0, maxLen);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(cleaned);
    if (unique.length >= maxItems) break;
  }
  return unique;
}

function optionalHttpUrlSchema(label: string) {
  return z
    .string()
    .trim()
    .max(300, `${label} URL is too long.`)
    .optional()
    .or(z.literal(''))
    .transform((val) => (val ? val.trim() : ''))
    .refine(
      (val) => {
        if (!val) return true;
        try {
          const parsed = new URL(val);
          return parsed.protocol === 'https:' || parsed.protocol === 'http:';
        } catch {
          return false;
        }
      },
      `${label} must be a valid http(s) URL.`,
    );
}

export const createTeamSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, 'Team name must be at least 3 characters.')
    .max(80, 'Team name cannot exceed 80 characters.'),
  username: z
    .string()
    .trim()
    .transform((val) => normalizeTeamUsername(val))
    .refine(
      (val) => TEAM_USERNAME_RE.test(val),
      'Team username must be 3–30 characters using lowercase letters, numbers, underscores, or hyphens.',
    ),
  description: z
    .string()
    .trim()
    .min(15, 'Team description must be at least 15 characters.')
    .max(1500, 'Team description cannot exceed 1,500 characters.'),
  projectTitle: z
    .string()
    .trim()
    .min(3, 'Project title must be at least 3 characters.')
    .max(140, 'Project title cannot exceed 140 characters.'),
  projectCategory: z.enum(PROJECT_CATEGORIES),
  requiredSkills: z
    .union([z.array(z.string()), z.string()])
    .optional()
    .transform((val) => normalizeStringList(val ?? [], 15, 36)),
  collegeId: z.string().uuid().optional().or(z.literal('')),
  branchId: z.string().uuid().optional().or(z.literal('')),
  departmentName: z.string().trim().max(100).optional().or(z.literal('')),
  leaderUsername: z
    .string()
    .trim()
    .max(32)
    .optional()
    .or(z.literal(''))
    .transform((val) => (val ? normalizeTeamUsername(val) : '')),
  leaderSkills: z
    .union([z.array(z.string()), z.string()])
    .optional()
    .transform((val) => normalizeStringList(val ?? [], 15, 36)),
  visibility: z.enum(['public', 'private']).default('public'),
  joinMode: z.enum(['open', 'approval', 'invite_only']).default('approval'),
  allowJoinRequests: z.boolean().default(true),
  maxMembers: z.coerce
    .number()
    .int()
    .min(2, 'Minimum team size is 2 members.')
    .max(25, 'Maximum team size is 25 members.'),
});

export const updateTeamSettingsSchema = z.object({
  name: z.string().trim().min(3).max(80).optional(),
  description: z.string().trim().min(15).max(1500).optional(),
  projectTitle: z.string().trim().min(3).max(140).optional(),
  projectCategory: z.enum(PROJECT_CATEGORIES).optional(),
  requiredSkills: z
    .union([z.array(z.string()), z.string()])
    .transform((val) => normalizeStringList(val, 15, 36))
    .optional(),
  visibility: z.enum(['public', 'private']).optional(),
  joinMode: z.enum(['open', 'approval', 'invite_only']).optional(),
  allowJoinRequests: z.boolean().optional(),
  maxMembers: z.coerce.number().int().min(2).max(25).optional(),
  projectProgress: z.coerce.number().int().min(0).max(100).optional(),
  status: z.enum(['active', 'completed', 'archived']).optional(),
});

export const joinTeamSchema = z.object({
  teamId: z.string().uuid().optional(),
  teamUsername: z.string().trim().max(40).optional(),
  inviteCode: z.string().trim().max(64).optional(),
  method: z.enum(['search', 'invite_code', 'invite_url']).default('search'),
  message: z.string().trim().max(600).optional().default(''),
  skills: z
    .union([z.array(z.string()), z.string()])
    .optional()
    .transform((val) => normalizeStringList(val ?? [], 12, 36)),
});

export const createProjectSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Project title must be at least 3 characters.')
    .max(140, 'Project title cannot exceed 140 characters.'),
  description: z
    .string()
    .trim()
    .min(20, 'Please provide at least 20 characters describing your project.')
    .max(4000, 'Description cannot exceed 4,000 characters.'),
  category: z.enum(PROJECT_CATEGORIES),
  technologies: z
    .union([z.array(z.string()), z.string()])
    .transform((val) => normalizeStringList(val, 20, 36))
    .refine((arr) => arr.length >= 1, 'Add at least 1 technology or tool used.'),
  githubUrl: optionalHttpUrlSchema('GitHub repository'),
  liveUrl: optionalHttpUrlSchema('Live project'),
  demoVideoUrl: optionalHttpUrlSchema('Demo video'),
  projectStatus: z.enum(['planning', 'in_progress', 'mvp', 'completed', 'live']).default('in_progress'),
  teamId: z.string().uuid().optional().or(z.literal('')),
  teamMembersText: z.string().trim().max(800).optional().default(''),
});

export const projectCommentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Comment cannot be empty.')
    .max(2000, 'Comment cannot exceed 2,000 characters.'),
  parentCommentId: z.string().uuid().optional().nullable(),
});

export const projectReportSchema = z.object({
  reason: z.string().trim().min(3, 'Select or enter a report reason.').max(120),
  details: z.string().trim().max(1000).optional().default(''),
});

export const teamTaskCreateSchema = z.object({
  title: z.string().trim().min(2, 'Task title is too short.').max(160),
  description: z.string().trim().max(1500).optional().default(''),
  status: z.enum(['todo', 'in_progress', 'review', 'done']).default('todo'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  assigneeId: z.string().uuid().optional().nullable().or(z.literal('')),
  dueDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid due date format.')
    .optional()
    .nullable()
    .or(z.literal('')),
});

export const teamTaskUpdateSchema = z.object({
  taskId: z.string().uuid(),
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(1500).optional(),
  status: z.enum(['todo', 'in_progress', 'review', 'done']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  assigneeId: z.string().uuid().nullable().optional(),
  dueDate: z.string().trim().nullable().optional(),
});

export const teamAnnouncementSchema = z.object({
  title: z.string().trim().min(2, 'Announcement title is required.').max(140),
  body: z.string().trim().min(3, 'Announcement body is required.').max(2500),
  isPinned: z.boolean().optional().default(false),
});

export const teamDiscussionSchema = z.object({
  body: z.string().trim().min(1, 'Message cannot be empty.').max(2500),
  parentId: z.string().uuid().optional().nullable(),
});

export const adminTeamModerationSchema = z.object({
  action: z.enum([
    'suspend_team',
    'unsuspend_team',
    'remove_team',
    'feature_project',
    'unfeature_project',
    'hide_project',
    'restore_project',
    'remove_project',
    'resolve_report',
    'dismiss_report',
  ]),
  targetId: z.string().uuid(),
  reason: z.string().trim().max(600).optional().default(''),
});
