import { z } from 'zod';

export const adminLoginSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2, 'Enter your administrator username.')
    .max(48, 'Username is too long.')
    .regex(/^[A-Za-z0-9._-]+$/, 'Username contains invalid characters.'),
  password: z
    .string()
    .min(6, 'Enter your administrator password.')
    .max(200, 'Password is too long.'),
  rememberMe: z.boolean().default(false),
});

export const adminForgotPasswordSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2, 'Enter your administrator username.')
    .max(48),
});

export const adminChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(6, 'Enter your current password.'),
    newPassword: z
      .string()
      .min(10, 'New admin password must be at least 10 characters.')
      .max(128, 'Password is too long.')
      .regex(/[A-Z]/, 'Include at least one uppercase letter.')
      .regex(/[a-z]/, 'Include at least one lowercase letter.')
      .regex(/[0-9]/, 'Include at least one number.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New password and confirmation do not match.',
    path: ['confirmPassword'],
  });

export const studentModerationSchema = z.object({
  action: z.enum(['suspend', 'restore']),
  reason: z
    .string()
    .trim()
    .min(5, 'Provide a moderation reason (at least 5 characters).')
    .max(500, 'Reason cannot exceed 500 characters.'),
  durationPreset: z
    .enum(['indefinite', '24h', '7d', '30d', 'custom'])
    .optional()
    .default('indefinite'),
  suspendedUntil: z.string().trim().nullable().optional(),
});

export const permanentUserDeleteSchema = z.object({
  confirmEmail: z
    .string()
    .trim()
    .email('Enter the exact registered email address to confirm.'),
  reason: z
    .string()
    .trim()
    .min(5, 'Provide an audit reason (at least 5 characters).')
    .max(500, 'Reason cannot exceed 500 characters.'),
  confirmPermanent: z.boolean().refine((v) => v === true, {
    message: 'You must acknowledge that permanent deletion cannot be undone.',
  }),
  confirmPrivilegedAccount: z.boolean().optional().default(false),
});

export const adminResourceActionSchema = z.object({
  action: z.enum([
    'approve',
    'reject',
    'remove',
    'update_permissions',
    'update_visibility',
  ]),
  reason: z.string().trim().max(500).default(''),
  cleanupStorageIfUnreferenced: z.boolean().default(false),
  allowDownload: z.boolean().optional(),
  showIdentity: z.boolean().optional(),
  isCollegeWide: z.boolean().optional(),
  overrideReason: z.string().trim().max(400).default(''),
});

export const adminCommunityActionSchema = z.object({
  targetType: z.enum(['discussion', 'comment']),
  targetId: z.string().uuid('Invalid target record ID.'),
  action: z.enum(['pin', 'unpin', 'hide', 'restore', 'delete']),
  reason: z
    .string()
    .trim()
    .min(3, 'Provide a moderation reason.')
    .max(500),
});

export const adminReportUpdateSchema = z.object({
  status: z.enum(['pending', 'under_review', 'resolved', 'dismissed']),
  resolutionNotes: z.string().trim().max(600).default(''),
  assignedTo: z.string().uuid().nullable().optional(),
});

export const adminAnnouncementSchema = z.object({
  title: z.string().trim().min(4, 'Title is required (min 4 chars).').max(180),
  body: z.string().trim().min(10, 'Announcement details are required.').max(3000),
  branchId: z.string().uuid().nullable().optional(),
  semesterId: z.coerce.number().int().min(1).max(12).nullable().optional(),
  isPublished: z.boolean().default(true),
  expiresAt: z.string().trim().nullable().optional(),
});

export const adminRoleUpdateSchema = z.object({
  userId: z.string().uuid('Invalid user ID.'),
  role: z.enum(['student', 'moderator', 'admin', 'super_admin']),
  adminUsername: z
    .string()
    .trim()
    .max(48)
    .regex(/^[A-Za-z0-9._-]*$/, 'Username may contain letters, numbers, dots, underscores, and hyphens.')
    .nullable()
    .optional(),
  reason: z
    .string()
    .trim()
    .min(5, 'Record a reason for this role change.')
    .max(400),
});

export const adminBugReportUpdateSchema = z.object({
  status: z.enum(['new', 'under_review', 'in_progress', 'resolved', 'rejected']),
  assignedTo: z.string().uuid().nullable().optional(),
  adminNotes: z.string().trim().max(1000).default(''),
  resolutionNotes: z.string().trim().max(1000).default(''),
});

export const platformSettingsSchema = z.object({
  allowRegistrations: z.boolean(),
  allowCrossBranchDiscussions: z.boolean(),
  requireResourceApproval: z.boolean(),
  maxUploadMb: z.coerce.number().int().min(1).max(100),
  platformNotice: z.string().trim().max(500).default(''),
  emailAlertsEnabled: z.boolean().optional().default(true),
  alertOnBugReport: z.boolean().optional().default(true),
  alertOnPendingResource: z.boolean().optional().default(true),
  alertOnSecurityIncident: z.boolean().optional().default(true),
  alertOnAccountSuspension: z.boolean().optional().default(true),
  alertOnUnauthorizedAccess: z.boolean().optional().default(true),
  alertOnPlatformError: z.boolean().optional().default(false),
});

export const adminCatalogManageSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('branch'),
    id: z.string().uuid().optional(),
    collegeId: z.string().uuid(),
    code: z.string().trim().min(2).max(20),
    name: z.string().trim().min(2).max(120),
    shortName: z.string().trim().min(2).max(40),
    totalSemesters: z.coerce.number().int().min(1).max(12).default(8),
    isActive: z.boolean().default(true),
  }),
  z.object({
    kind: z.literal('subject'),
    id: z.string().uuid().optional(),
    collegeId: z.string().uuid(),
    branchId: z.string().uuid(),
    semesterId: z.coerce.number().int().min(1).max(12),
    code: z.string().trim().min(2).max(32),
    name: z.string().trim().min(2).max(150),
    isActive: z.boolean().default(true),
  }),
]);
