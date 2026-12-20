import { z } from 'zod';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import type { AuthenticatedContext } from '@/types/auth';

export const EVENT_CATEGORIES = [
  'hackathon',
  'workshop',
  'fest',
  'competition',
  'seminar',
  'tech_event',
] as const;

export type EventCategory = (typeof EVENT_CATEGORIES)[number];
export type EventVisibility = 'college' | 'india';
export type EventLifecycleStatus = 'draft' | 'published' | 'cancelled' | 'archived';

export interface EventActorPermissions {
  isSuperAdmin: boolean;
  isCollegeRep: boolean;
  canCreate: boolean;
  canManageAll: boolean;
  repCollegeId: string | null;
  repBranchId: string | null;
  repTitle: string | null;
}

export const NO_EVENT_WRITE_PERMISSIONS: EventActorPermissions = {
  isSuperAdmin: false,
  isCollegeRep: false,
  canCreate: false,
  canManageAll: false,
  repCollegeId: null,
  repBranchId: null,
  repTitle: null,
};

export function isSuperAdminRole(role: string | null | undefined): boolean {
  return role === 'super_admin';
}

/**
 * Resolves the signed-in user's exact event authority from live Postgres
 * (never trusts client-supplied roles, college_id, or branch_id).
 * Note: ordinary 'admin' and 'moderator' roles do NOT inherit Super Admin event rights.
 */
export async function getEventPermissions(
  ctx: AuthenticatedContext | null,
): Promise<EventActorPermissions> {
  if (!ctx || ctx.profile.isSuspended) {
    return NO_EVENT_WRITE_PERMISSIONS;
  }

  if (isSuperAdminRole(ctx.profile.role)) {
    return {
      isSuperAdmin: true,
      isCollegeRep: false,
      canCreate: true,
      canManageAll: true,
      repCollegeId: null,
      repBranchId: null,
      repTitle: 'Super Admin',
    };
  }

  const repRes = await supabaseRestRequest<
    { college_id: string; branch_id: string | null; title: string; is_active: boolean }[]
  >(
    `/college_representatives?user_id=eq.${encodeURIComponent(ctx.userId)}&is_active=eq.true&select=college_id,branch_id,title,is_active&limit=1`,
    {
      accessToken: ctx.accessToken,
      expectedErrorCodes: ['42P01', 'PGRST205', '42703', 'PGRST204'],
    },
  );

  const rep = repRes.data?.[0];
  if (!rep || !rep.is_active) {
    return NO_EVENT_WRITE_PERMISSIONS;
  }

  return {
    isSuperAdmin: false,
    isCollegeRep: true,
    canCreate: true,
    canManageAll: false,
    repCollegeId: rep.college_id,
    repBranchId: rep.branch_id ?? null,
    repTitle: rep.title || 'College Representative',
  };
}

export function canActorManageEvent(
  perms: EventActorPermissions,
  event: {
    collegeId: string | null;
    branchId: string | null;
    visibility: string;
  },
): boolean {
  if (perms.isSuperAdmin) return true;
  if (!perms.isCollegeRep || !perms.repCollegeId) return false;
  if (event.visibility !== 'college') return false;
  if (event.collegeId !== perms.repCollegeId) return false;
  if (perms.repBranchId !== null) {
    return event.branchId === perms.repBranchId;
  }
  return true;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidEventPosterPath(rawPath: string | null | undefined): rawPath is string {
  if (!rawPath || typeof rawPath !== 'string') return false;
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.includes('..') || trimmed.includes('\\') || trimmed.startsWith('/')) {
    return false;
  }
  if (/^india\/all\/[0-9a-zA-Z._-]+\.(png|jpe?g|webp)$/i.test(trimmed)) {
    return true;
  }
  const collegeMatch = /^college\/([^/]+)\/([^/]+)\/[0-9a-zA-Z._-]+\.(png|jpe?g|webp)$/i.exec(
    trimmed,
  );
  if (!collegeMatch) return false;
  const [, collegeSeg, branchSeg] = collegeMatch;
  if (!UUID_REGEX.test(collegeSeg)) return false;
  return branchSeg === 'all' || UUID_REGEX.test(branchSeg);
}

export function buildEventPosterPath(params: {
  visibility: EventVisibility;
  collegeId: string | null;
  branchId: string | null;
  objectId: string;
  ext: string;
}): string {
  const safeExt = params.ext.replace(/[^a-z0-9]/gi, '').toLowerCase();
  if (params.visibility === 'india') {
    return `india/all/${params.objectId}.${safeExt}`;
  }
  const branchSeg = params.branchId ? params.branchId : 'all';
  return `college/${params.collegeId}/${branchSeg}/${params.objectId}.${safeExt}`;
}

export function parseEventPosterScope(posterPath: string): {
  visibility: EventVisibility;
  collegeId: string | null;
  branchId: string | null;
} | null {
  if (!isValidEventPosterPath(posterPath)) return null;
  if (posterPath.startsWith('india/all/')) {
    return { visibility: 'india', collegeId: null, branchId: null };
  }
  const [, collegeSeg, branchSeg] = posterPath.split('/');
  return {
    visibility: 'college',
    collegeId: collegeSeg,
    branchId: branchSeg === 'all' ? null : branchSeg,
  };
}

export const createCampusEventSchema = z.object({
  title: z.string().trim().min(4, 'Title must be at least 4 characters.').max(160),
  eventType: z.enum(EVENT_CATEGORIES),
  description: z.string().trim().min(20, 'Description must be at least 20 characters.').max(3000),
  organizerName: z.string().trim().min(2).max(120),
  visibility: z.enum(['college', 'india']).default('college'),
  collegeId: z.string().uuid().optional().nullable(),
  branchId: z.string().uuid().optional().nullable(),
  stateName: z.string().trim().min(2).max(80),
  cityName: z.string().trim().min(2).max(80),
  mode: z.enum(['in_person', 'online', 'hybrid']).default('in_person'),
  venue: z.string().trim().max(200).optional().default(''),
  posterPath: z
    .string()
    .trim()
    .max(240)
    .optional()
    .nullable()
    .refine((v) => !v || isValidEventPosterPath(v), {
      message: 'Invalid event poster path.',
    }),
  registrationUrl: z
    .string()
    .trim()
    .max(300)
    .optional()
    .default('')
    .refine((v) => !v || /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(v), {
      message: 'Valid http/https registration URL required.',
    }),
  startAt: z
    .string()
    .trim()
    .refine((v) => !Number.isNaN(Date.parse(v)), { message: 'Valid start date/time required.' }),
  endAt: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((v) => !v || !Number.isNaN(Date.parse(v)), { message: 'Valid end date/time required.' }),
  deadline: z
    .string()
    .optional()
    .nullable()
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), { message: 'Use YYYY-MM-DD deadline.' }),
  status: z.enum(['draft', 'published']).default('published'),
  tags: z.array(z.string().trim().min(1).max(32)).max(10).optional().default([]),
});

export const updateCampusEventSchema = z.object({
  title: z.string().trim().min(4).max(160).optional(),
  eventType: z.enum(EVENT_CATEGORIES).optional(),
  description: z.string().trim().min(20).max(3000).optional(),
  organizerName: z.string().trim().min(2).max(120).optional(),
  visibility: z.enum(['college', 'india']).optional(),
  collegeId: z.string().uuid().optional().nullable(),
  branchId: z.string().uuid().optional().nullable(),
  stateName: z.string().trim().min(2).max(80).optional(),
  cityName: z.string().trim().min(2).max(80).optional(),
  mode: z.enum(['in_person', 'online', 'hybrid']).optional(),
  venue: z.string().trim().max(200).optional(),
  posterPath: z
    .string()
    .trim()
    .max(240)
    .optional()
    .nullable()
    .refine((v) => v === undefined || v === null || v === '' || isValidEventPosterPath(v), {
      message: 'Invalid event poster path.',
    }),
  registrationUrl: z
    .string()
    .trim()
    .max(300)
    .optional()
    .nullable()
    .refine((v) => !v || /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(v), {
      message: 'Valid http/https registration URL required.',
    }),
  startAt: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || !Number.isNaN(Date.parse(v)), { message: 'Valid start date/time required.' }),
  endAt: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((v) => !v || !Number.isNaN(Date.parse(v)), { message: 'Valid end date/time required.' }),
  deadline: z
    .string()
    .optional()
    .nullable()
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), { message: 'Use YYYY-MM-DD deadline.' }),
  status: z.enum(['draft', 'published', 'cancelled', 'archived']).optional(),
  isFeatured: z.boolean().optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(10).optional(),
});
