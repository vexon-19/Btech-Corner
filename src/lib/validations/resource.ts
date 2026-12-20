import { z } from 'zod';

export const RESOURCE_TYPES = [
  'Handwritten Notes',
  'Printed Lecture Notes',
  'University Question Paper',
  'Mid-Sem Question Paper',
  'Practical Manual',
  'Lab Experiment Record',
  'Assignment Solution',
  'Presentation Slides (PPT)',
  'Formula & Reference Sheet',
  'Syllabus & Study Guide',
] as const;

export const ACADEMIC_SESSIONS = [
  '2026-27',
  '2025-26',
  '2024-25',
  '2023-24',
  '2022-23',
] as const;

export const REPORT_REASONS = [
  'Incorrect Subject or Branch',
  'Incomplete or Corrupted File',
  'Duplicate Resource',
  'Inappropriate or Irrelevant Content',
  'Copyright / Policy Violation',
] as const;

export function parseTagsInput(raw: string): string[] {
  const unique = new Set<string>();
  for (const part of raw.split(',')) {
    const cleaned = part.trim().toLowerCase().replace(/\s+/g, ' ');
    if (cleaned.length >= 2 && cleaned.length <= 32) {
      unique.add(cleaned);
    }
    if (unique.size >= 8) break;
  }
  return Array.from(unique);
}

const requiredExplicitBoolean = (message: string) =>
  z
    .union([z.boolean(), z.enum(['yes', 'no', 'true', 'false', '1', '0'])], {
      error: message,
    })
    .transform((val) => val === true || val === 'true' || val === 'yes' || val === '1');

export const resourceMetadataSchema = z.object({
  title: z
    .string()
    .trim()
    .min(4, 'Resource title must be at least 4 characters.')
    .max(140, 'Resource title must be under 140 characters.'),
  description: z
    .string()
    .trim()
    .min(15, 'Please provide a clear description (at least 15 characters).')
    .max(1200, 'Description must be under 1200 characters.'),
  categoryId: z.coerce.number().int().min(1, 'Select a resource category.'),
  academicYear: z.coerce
    .number()
    .int()
    .min(1, 'Select academic year.')
    .max(6, 'Select a valid academic year.'),
  semesterId: z.coerce
    .number()
    .int()
    .min(1, 'Select semester.')
    .max(12, 'Select a valid semester.'),
  subjectName: z
    .string()
    .trim()
    .min(2, 'Enter the subject name or code.')
    .max(120, 'Subject name must be under 120 characters.'),
  unitLabel: z
    .string()
    .trim()
    .max(60, 'Unit label must be under 60 characters.')
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  resourceType: z
    .string()
    .trim()
    .min(2, 'Select or specify resource type.')
    .max(80, 'Resource type must be under 80 characters.'),
  academicSession: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}$/, 'Academic session must follow YYYY-YY format (e.g. 2025-26).'),
  tags: z
    .union([z.array(z.string().trim().min(2).max(32)), z.string()])
    .transform((val) => (typeof val === 'string' ? parseTagsInput(val) : val.slice(0, 8))),
  isCollegeWide: z.coerce.boolean().default(false),
  allowDownload: requiredExplicitBoolean(
    'Please specify whether downloads should be allowed (Yes or No).',
  ),
  showIdentity: requiredExplicitBoolean(
    'Please specify whether your contributor identity should be shown (Yes or No).',
  ),
});

export type ResourceMetadataInput = z.input<typeof resourceMetadataSchema>;
export type ResourceMetadataValues = z.output<typeof resourceMetadataSchema>;

export const moderationDecisionSchema = z
  .object({
    action: z.enum(['approve', 'reject']),
    moderationNotes: z
      .string()
      .trim()
      .max(600, 'Moderation notes must be under 600 characters.')
      .optional()
      .default(''),
    allowDownload: z.boolean().optional(),
    showIdentity: z.boolean().optional(),
    overrideReason: z
      .string()
      .trim()
      .max(400, 'Override reason must be under 400 characters.')
      .optional()
      .default(''),
  })
  .refine(
    (data) => data.action === 'approve' || data.moderationNotes.trim().length >= 8,
    {
      message: 'Please provide clear feedback (at least 8 characters) when rejecting an upload.',
      path: ['moderationNotes'],
    },
  );

export const resourceReportSchema = z.object({
  reason: z.string().trim().min(3, 'Select a report reason.').max(120),
  details: z
    .string()
    .trim()
    .max(600, 'Report details must be under 600 characters.')
    .optional()
    .default(''),
});

export const reportResolutionSchema = z.object({
  action: z.enum(['resolve', 'dismiss']),
  resolutionNotes: z.string().trim().max(600).optional().default(''),
});
