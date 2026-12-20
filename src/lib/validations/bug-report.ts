import { z } from 'zod';
import type { BugReportCategory, BugReportSeverity } from '@/types/admin';

export const BUG_REPORT_CATEGORIES: Array<{
  value: BugReportCategory;
  label: string;
  hint: string;
}> = [
  {
    value: 'login_registration',
    label: 'Login / Registration',
    hint: 'Sign-in, OTP verification, onboarding, or password issues.',
  },
  {
    value: 'dashboard',
    label: 'Dashboard',
    hint: 'Bookmarks, recent resources, profile widgets, or stats.',
  },
  {
    value: 'resource_upload',
    label: 'Resource Upload',
    hint: 'File upload failure, validation errors, or permission toggles.',
  },
  {
    value: 'resource_download_preview',
    label: 'Resource Download / Preview',
    hint: 'PDF preview loading, download blocking, or corrupted files.',
  },
  {
    value: 'search_filter',
    label: 'Search & Filter',
    hint: 'Keyword search, branch/semester filters, sorting, or pagination.',
  },
  {
    value: 'moderation_admin',
    label: 'Moderation / Admin Panel',
    hint: 'Approval queue, student controls, reports, or audit trail.',
  },
  {
    value: 'shree_ai',
    label: 'SHREE AI',
    hint: 'Chatbot window, answers, quick actions, or response errors.',
  },
  {
    value: 'ui_layout',
    label: 'UI / Layout Bug',
    hint: 'Overlapping controls, dark/light contrast, or mobile layout.',
  },
  {
    value: 'performance',
    label: 'Performance Issue',
    hint: 'Slow page loads, timeouts, or unresponsive interactions.',
  },
  {
    value: 'security_privacy',
    label: 'Security / Privacy Concern',
    hint: 'Unauthorized access, identity leak, or broken access checks.',
  },
  {
    value: 'other',
    label: 'Other',
    hint: 'Any issue not covered by the categories above.',
  },
];

export const BUG_REPORT_SEVERITIES: Array<{
  value: BugReportSeverity;
  label: string;
  description: string;
}> = [
  {
    value: 'low',
    label: 'Low',
    description: 'Minor visual typo or cosmetic issue with easy workaround.',
  },
  {
    value: 'medium',
    label: 'Medium',
    description: 'Feature behaves unexpectedly, though core workflow still works.',
  },
  {
    value: 'high',
    label: 'High',
    description: 'Major workflow blocked for students or moderators.',
  },
  {
    value: 'critical',
    label: 'Critical',
    description: 'Site outage, data corruption, or urgent security vulnerability.',
  },
];

export const BUG_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024; // 10MB

export const ALLOWED_BUG_ATTACHMENT_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/plain',
  'video/mp4',
  'video/webm',
]);

export const bugReportCreateSchema = z.object({
  title: z
    .string()
    .trim()
    .min(4, 'Report title must be at least 4 characters.')
    .max(180, 'Report title must be under 180 characters.'),
  category: z.enum([
    'login_registration',
    'dashboard',
    'resource_upload',
    'resource_download_preview',
    'search_filter',
    'moderation_admin',
    'shree_ai',
    'ui_layout',
    'performance',
    'security_privacy',
    'other',
  ]),
  severity: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  description: z
    .string()
    .trim()
    .min(12, 'Please describe the issue clearly (at least 12 characters).')
    .max(4000, 'Description must be under 4000 characters.'),
  stepsToReproduce: z
    .string()
    .trim()
    .max(2000, 'Steps to reproduce must be under 2000 characters.')
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  expectedBehavior: z
    .string()
    .trim()
    .max(1000, 'Expected behavior must be under 1000 characters.')
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  actualBehavior: z
    .string()
    .trim()
    .max(1000, 'Actual behavior must be under 1000 characters.')
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  pageUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => {
      if (!v) return null;
      if (v.startsWith('/') || /^https?:\/\//i.test(v)) return v;
      return null;
    }),
  reporterName: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  reporterEmail: z
    .string()
    .trim()
    .max(160)
    .optional()
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
      message: 'Please provide a valid contact email address.',
    })
    .transform((v) => (v && v.length > 0 ? v : null)),
  browserInfo: z
    .string()
    .trim()
    .max(240)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export function formatBugCategoryLabel(category: string): string {
  return BUG_REPORT_CATEGORIES.find((c) => c.value === category)?.label ?? category;
}
