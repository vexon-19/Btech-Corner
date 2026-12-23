import { z } from 'zod';

export const SHREE_PAGE_SECTIONS = [
  'home',
  'resources',
  'resource_detail',
  'teams',
  'community',
  'colleges',
  'events',
  'opportunities',
  'notifications',
  'verification',
  'discussion_detail',
  'contributors',
  'contributor_detail',
  'dashboard',
  'upload',
  'uploads',
  'bookmarks',
  'peers',
  'profile',
  'settings',
  'auth',
  'onboarding',
  'ai_studio',
  'founder',
  'about',
  'contact',
  'moderator',
  'admin',
  'other',
] as const;

export const shreePageContextSchema = z.object({
  pathname: z
    .string()
    .trim()
    .regex(/^\/[a-zA-Z0-9/_-]{0,120}$/, 'Invalid page pathname.')
    .default('/'),
  section: z.enum(SHREE_PAGE_SECTIONS).default('other'),
  entityId: z.string().uuid().nullable().optional(),
});

export const shreeTurnSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty.')
    .max(4000, 'Message is too long.'),
});

export const shreeChatRequestSchema = z.object({
  conversationId: z.string().uuid().nullable().optional(),
  pageContext: shreePageContextSchema.nullable().optional(),
  messages: z
    .array(shreeTurnSchema)
    .min(1, 'Ask SHREE a question first.')
    .max(24, 'Conversation turn window exceeded. Start a New Chat to continue smoothly.'),
});

export const shreeAdminConfigSchema = z.object({
  shreeEnabled: z.boolean(),
  welcomeMessage: z
    .string()
    .trim()
    .min(10, 'Welcome message should be at least 10 characters.')
    .max(600, 'Welcome message cannot exceed 600 characters.'),
  suggestedPrompts: z
    .array(z.string().trim().min(3).max(80))
    .min(1, 'Keep at least 1 suggested prompt.')
    .max(8, 'Keep at most 8 suggested prompts.'),
});
