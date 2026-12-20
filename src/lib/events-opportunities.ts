import {
  canActorManageEvent,
  NO_EVENT_WRITE_PERMISSIONS,
  type EventActorPermissions,
  type EventLifecycleStatus,
  type EventVisibility,
} from '@/lib/events-rbac';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import type { AuthenticatedContext } from '@/types/auth';

export interface CampusEventItem {
  id: string;
  title: string;
  slug: string;
  eventType: string;
  description: string;
  organizerName: string;
  collegeId: string | null;
  collegeName: string | null;
  branchId: string | null;
  branchName: string | null;
  visibility: EventVisibility;
  stateName: string;
  cityName: string;
  mode: string;
  venue: string;
  posterPath: string | null;
  posterUrl: string | null;
  registrationUrl: string | null;
  startAt: string;
  endAt: string | null;
  startDate: string;
  endDate: string | null;
  deadline: string | null;
  tags: string[];
  isFeatured: boolean;
  status: EventLifecycleStatus;
  moderationStatus: string;
  createdBy: string | null;
  canManage: boolean;
  createdAt: string;
}

export interface OpportunityItem {
  id: string;
  title: string;
  slug: string;
  opportunityType: string;
  organizationName: string;
  description: string;
  collegeId: string | null;
  collegeName: string | null;
  stateName: string;
  cityName: string;
  workMode: string;
  stipendOrReward: string;
  applyUrl: string | null;
  deadline: string | null;
  eligibility: string;
  tags: string[];
  isFeatured: boolean;
  moderationStatus: string;
  createdAt: string;
}

export type EventTimeframeFilter = 'upcoming' | 'past' | 'draft' | 'cancelled' | 'archived' | 'all';

interface DbCampusEventRow {
  id: string;
  title: string;
  slug: string;
  event_type: string;
  description: string;
  organizer_name: string;
  college_id: string | null;
  branch_id?: string | null;
  visibility?: EventVisibility;
  state_name: string;
  city_name: string;
  mode: string;
  venue: string;
  poster_path?: string | null;
  registration_url: string | null;
  start_at?: string | null;
  end_at?: string | null;
  start_date: string;
  end_date: string | null;
  deadline: string | null;
  tags: string[] | null;
  is_featured: boolean;
  status?: EventLifecycleStatus;
  moderation_status: string;
  submitted_by?: string | null;
  created_at: string;
  colleges: { short_name: string } | null;
  branches?: { name: string; short_name: string } | null;
}

function mapCampusEventRow(r: DbCampusEventRow, perms: EventActorPermissions): CampusEventItem {
  const visibility: EventVisibility = r.visibility === 'india' || !r.college_id ? 'india' : 'college';
  const branchId = r.branch_id ?? null;
  const status: EventLifecycleStatus =
    r.status === 'draft' ||
    r.status === 'published' ||
    r.status === 'cancelled' ||
    r.status === 'archived'
      ? r.status
      : r.moderation_status === 'approved'
        ? 'published'
        : r.moderation_status === 'rejected'
          ? 'archived'
          : 'draft';
  const posterPath = r.poster_path ?? null;
  const startAt = r.start_at || `${r.start_date}T09:00:00+05:30`;
  const endAt = r.end_at || (r.end_date ? `${r.end_date}T18:00:00+05:30` : null);

  return {
    id: r.id,
    title: r.title,
    slug: r.slug,
    eventType: r.event_type,
    description: r.description,
    organizerName: r.organizer_name,
    collegeId: r.college_id,
    collegeName: r.colleges?.short_name ?? null,
    branchId,
    branchName: r.branches?.short_name ?? r.branches?.name ?? null,
    visibility,
    stateName: r.state_name,
    cityName: r.city_name,
    mode: r.mode,
    venue: r.venue,
    posterPath,
    posterUrl: posterPath ? `/api/events/poster?path=${encodeURIComponent(posterPath)}` : null,
    registrationUrl: r.registration_url,
    startAt,
    endAt,
    startDate: r.start_date,
    endDate: r.end_date,
    deadline: r.deadline,
    tags: Array.isArray(r.tags) ? r.tags : [],
    isFeatured: Boolean(r.is_featured),
    status,
    moderationStatus: r.moderation_status,
    createdBy: r.submitted_by ?? null,
    canManage: canActorManageEvent(perms, { collegeId: r.college_id, branchId, visibility }),
    createdAt: r.created_at,
  };
}

/**
 * Fetches events strictly through PostgreSQL RLS (caller JWT when signed in,
 * anon key for guests — never service_role), so college-only isolation is
 * enforced in the database itself.
 */
export async function getVisibleEventsForViewer(
  ctx: AuthenticatedContext | null,
  perms: EventActorPermissions | null,
  filters?: {
    state?: string;
    city?: string;
    type?: string;
    collegeId?: string;
    scope?: 'all' | 'college' | 'india';
    timeframe?: EventTimeframeFilter;
    q?: string;
  },
): Promise<{ items: CampusEventItem[]; schemaMissing: boolean; error: string | null }> {
  if (!isSupabaseConfigured()) return { items: [], schemaMissing: false, error: null };

  const activePerms = perms ?? NO_EVENT_WRITE_PERMISSIONS;
  const parts: string[] = [];
  const timeframe: EventTimeframeFilter = filters?.timeframe ?? 'all';

  if (timeframe === 'upcoming' || timeframe === 'past') {
    parts.push('status=eq.published');
  } else if (timeframe === 'draft' || timeframe === 'cancelled' || timeframe === 'archived') {
    if (activePerms.canCreate) {
      parts.push(`status=eq.${timeframe}`);
    } else {
      return { items: [], schemaMissing: false, error: null };
    }
  } else if (!activePerms.canCreate) {
    parts.push('status=eq.published');
  }

  if (filters?.scope === 'india') {
    parts.push('visibility=eq.india');
  } else if (filters?.scope === 'college') {
    parts.push('visibility=eq.college');
  }

  if (filters?.state && filters.state !== 'all') {
    parts.push(`state_name=ilike.${encodeURIComponent(filters.state)}`);
  }
  if (filters?.city && filters.city !== 'all') {
    parts.push(`city_name=ilike.${encodeURIComponent(filters.city)}`);
  }
  if (filters?.type && filters.type !== 'all') {
    parts.push(`event_type=eq.${encodeURIComponent(filters.type)}`);
  }
  if (filters?.collegeId && filters.collegeId !== 'all') {
    parts.push(`college_id=eq.${encodeURIComponent(filters.collegeId)}`);
  }

  const res = await supabaseRestRequest<DbCampusEventRow[]>(
    `/campus_events?${parts.length ? `${parts.join('&')}&` : ''}order=is_featured.desc,start_at.asc.nullslast,start_date.asc&limit=100&select=id,title,slug,event_type,description,organizer_name,college_id,branch_id,visibility,state_name,city_name,mode,venue,poster_path,registration_url,start_at,end_at,start_date,end_date,deadline,tags,is_featured,status,moderation_status,submitted_by,created_at,colleges(short_name),branches(name,short_name)`,
    {
      accessToken: ctx?.accessToken,
      expectedErrorCodes: ['42P01', 'PGRST205', '42703', 'PGRST204'],
    },
  );

  if (res.error) {
    if (res.code === '42P01' || res.code === 'PGRST205' || res.code === '42703' || res.code === 'PGRST204') {
      return { items: [], schemaMissing: true, error: null };
    }
    return { items: [], schemaMissing: false, error: res.error };
  }

  const nowMs = Date.now();
  const q = (filters?.q ?? '').trim().toLowerCase();
  let items = (res.data ?? []).map((r) => mapCampusEventRow(r, activePerms));

  if (timeframe === 'upcoming') {
    items = items.filter((ev) => {
      if (ev.status !== 'published') return false;
      const compareIso = ev.endAt ?? ev.startAt;
      const ms = Date.parse(compareIso);
      return Number.isNaN(ms) ? true : ms >= nowMs;
    });
  } else if (timeframe === 'past') {
    items = items
      .filter((ev) => {
        if (ev.status !== 'published') return false;
        const compareIso = ev.endAt ?? ev.startAt;
        const ms = Date.parse(compareIso);
        return !Number.isNaN(ms) && ms < nowMs;
      })
      .sort((a, b) => Date.parse(b.startAt) - Date.parse(a.startAt));
  }

  if (q) {
    items = items.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q) ||
        i.organizerName.toLowerCase().includes(q) ||
        i.venue.toLowerCase().includes(q) ||
        i.cityName.toLowerCase().includes(q) ||
        i.stateName.toLowerCase().includes(q) ||
        (i.branchName ?? '').toLowerCase().includes(q),
    );
  }

  return { items, schemaMissing: false, error: null };
}

export async function getApprovedEvents(filters?: {
  state?: string;
  city?: string;
  type?: string;
  collegeId?: string;
  q?: string;
}): Promise<{ items: CampusEventItem[]; schemaMissing: boolean }> {
  const result = await getVisibleEventsForViewer(null, NO_EVENT_WRITE_PERMISSIONS, {
    ...filters,
    timeframe: 'upcoming',
  });
  return { items: result.items, schemaMissing: result.schemaMissing };
}

export async function getApprovedOpportunities(filters?: {
  state?: string;
  city?: string;
  type?: string;
  q?: string;
}): Promise<{ items: OpportunityItem[]; schemaMissing: boolean }> {
  if (!isSupabaseConfigured()) return { items: [], schemaMissing: false };

  const parts = ['moderation_status=eq.approved'];
  if (filters?.state && filters.state !== 'all') {
    parts.push(`state_name=ilike.${encodeURIComponent(filters.state)}`);
  }
  if (filters?.city && filters.city !== 'all') {
    parts.push(`city_name=ilike.${encodeURIComponent(filters.city)}`);
  }
  if (filters?.type && filters.type !== 'all') {
    parts.push(`opportunity_type=eq.${encodeURIComponent(filters.type)}`);
  }

  const res = await supabaseRestRequest<
    {
      id: string;
      title: string;
      slug: string;
      opportunity_type: string;
      organization_name: string;
      description: string;
      college_id: string | null;
      state_name: string;
      city_name: string;
      work_mode: string;
      stipend_or_reward: string;
      apply_url: string | null;
      deadline: string | null;
      eligibility: string;
      tags: string[] | null;
      is_featured: boolean;
      moderation_status: string;
      created_at: string;
      colleges: { short_name: string } | null;
    }[]
  >(
    `/opportunities?${parts.join('&')}&order=is_featured.desc,deadline.asc.nullslast,created_at.desc&limit=60&select=id,title,slug,opportunity_type,organization_name,description,college_id,state_name,city_name,work_mode,stipend_or_reward,apply_url,deadline,eligibility,tags,is_featured,moderation_status,created_at,colleges(short_name)`,
    { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
  );

  if (res.error && (res.code === '42P01' || res.code === 'PGRST205')) {
    return { items: [], schemaMissing: true };
  }

  const q = (filters?.q ?? '').trim().toLowerCase();
  let items: OpportunityItem[] = (res.data ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    slug: r.slug,
    opportunityType: r.opportunity_type,
    organizationName: r.organization_name,
    description: r.description,
    collegeId: r.college_id,
    collegeName: r.colleges?.short_name ?? null,
    stateName: r.state_name,
    cityName: r.city_name,
    workMode: r.work_mode,
    stipendOrReward: r.stipend_or_reward,
    applyUrl: r.apply_url,
    deadline: r.deadline,
    eligibility: r.eligibility,
    tags: Array.isArray(r.tags) ? r.tags : [],
    isFeatured: Boolean(r.is_featured),
    moderationStatus: r.moderation_status,
    createdAt: r.created_at,
  }));

  if (q) {
    items = items.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        i.organizationName.toLowerCase().includes(q) ||
        i.cityName.toLowerCase().includes(q) ||
        i.stateName.toLowerCase().includes(q),
    );
  }

  return { items, schemaMissing: false };
}
