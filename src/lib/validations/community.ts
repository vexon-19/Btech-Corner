import { z } from 'zod';

export const POST_KIND_OPTIONS = [
  { value: 'discussion', label: 'Discussion', description: 'Open academic topic or course dialogue' },
  { value: 'question', label: 'Doubt / Q&A', description: 'Ask a concept, coding, or lab question' },
  {
    value: 'resource_request',
    label: 'Resource Request',
    description: 'Request missing notes, PYQs, or practical manuals',
  },
  {
    value: 'study_group',
    label: 'Study Circle',
    description: 'Coordinate peer revision or project collaboration',
  },
] as const;

export const createDiscussionSchema = z.object({
  title: z
    .string()
    .trim()
    .min(6, 'Title must be at least 6 characters.')
    .max(160, 'Title cannot exceed 160 characters.'),
  body: z
    .string()
    .trim()
    .min(12, 'Please provide at least 12 characters of helpful context.')
    .max(4000, 'Post body cannot exceed 4,000 characters.'),
  postKind: z.enum(['discussion', 'question', 'resource_request', 'study_group']),
  feedScope: z.enum(['college', 'india']).optional().default('college'),
  postCategory: z.enum(['general', 'project', 'achievement', 'event']).optional().default('general'),
  subjectName: z
    .string()
    .trim()
    .max(120, 'Subject name cannot exceed 120 characters.')
    .optional()
    .default(''),
  semesterId: z.coerce
    .number()
    .int()
    .min(1)
    .max(12)
    .optional()
    .nullable(),
  isCrossBranch: z.boolean().default(false),
  mediaPaths: z.array(z.string().trim().max(260)).max(6).optional().default([]),
  videoPath: z.string().trim().max(260).optional().nullable(),
  projectUrl: z
    .string()
    .trim()
    .max(300)
    .optional()
    .default('')
    .refine((v) => !v || /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(v), {
      message: 'Enter a valid http/https project link.',
    }),
  githubUrl: z
    .string()
    .trim()
    .max(300)
    .optional()
    .default('')
    .refine((v) => !v || /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(v), {
      message: 'Enter a valid http/https GitHub URL.',
    }),
  hashtags: z.array(z.string().trim().min(1).max(40)).max(12).optional().default([]),
  collegeTags: z.array(z.string().trim().min(1).max(80)).max(8).optional().default([]),
  techTags: z.array(z.string().trim().min(1).max(40)).max(12).optional().default([]),
});

export const updateDiscussionSchema = z.object({
  isResolved: z.boolean().optional(),
  isPinned: z.boolean().optional(),
  title: z.string().trim().min(6).max(160).optional(),
  body: z.string().trim().min(12).max(4000).optional(),
});

export const createCommentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(2, 'Reply must contain at least 2 characters.')
    .max(2500, 'Reply cannot exceed 2,500 characters.'),
  parentCommentId: z.string().uuid('Invalid parent comment identifier.').optional().nullable(),
});

export const commentActionSchema = z.object({
  commentId: z.string().uuid('Invalid comment identifier.'),
  action: z.enum(['toggle_helpful', 'toggle_accept']),
});

export type CreateDiscussionInput = z.infer<typeof createDiscussionSchema>;
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
