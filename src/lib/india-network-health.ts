import { isSupabaseAdminConfigured, isSupabaseConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';

export type IndiaNetworkCapabilityStatus = 'ready' | 'missing_schema' | 'unavailable';

export interface IndiaNetworkCapabilities {
  status: IndiaNetworkCapabilityStatus;
  missingItems: string[];
  diagnosticMessage: string | null;
  features: {
    indianStates: boolean;
    indianCities: boolean;
    studentFollows: boolean;
    discussionLikes: boolean;
    discussionBookmarks: boolean;
    discussionsSocialCols: boolean;
    nestedReplies: boolean;
    events: boolean;
    opportunities: boolean;
    verifications: boolean;
    credentials: boolean;
    profileNetworkCols: boolean;
  };
}

function isMissingRelation(err: { code: string | null; error: string | null }): boolean {
  return err.code === '42P01' || err.code === 'PGRST205';
}

function isMissingColumn(err: { code: string | null; error: string | null }): boolean {
  return err.code === '42703' || err.code === 'PGRST204';
}

function isConnectivityError(err: { status: number; code: string | null; error: string | null }): boolean {
  return Boolean(err.error) && !isMissingRelation(err) && !isMissingColumn(err) && err.status !== 401 && err.status !== 403;
}

/**
 * Probes the live Supabase database for the actual tables and columns required
 * by the All-India Network / Community features instead of assuming migration
 * status from a single failing query.
 */
export async function getIndiaNetworkCapabilities(): Promise<IndiaNetworkCapabilities> {
  const allFalse = {
    indianStates: false,
    indianCities: false,
    studentFollows: false,
    discussionLikes: false,
    discussionBookmarks: false,
    discussionsSocialCols: false,
    nestedReplies: false,
    events: false,
    opportunities: false,
    verifications: false,
    credentials: false,
    profileNetworkCols: false,
  };

  if (!isSupabaseConfigured() || !isSupabaseAdminConfigured()) {
    return {
      status: 'unavailable',
      missingItems: [],
      diagnosticMessage: 'Supabase server credentials are not configured in this environment.',
      features: allFalse,
    };
  }

  const probeOpts = {
    useServiceRole: true,
    expectedErrorCodes: ['42P01', 'PGRST205', '42703', 'PGRST204'],
  };

  const [
    statesRes,
    citiesRes,
    followsRes,
    likesRes,
    bookmarksRes,
    discColsRes,
    commentParentRes,
    eventsRes,
    oppsRes,
    verifyRes,
    credRes,
    profileColsRes,
  ] = await Promise.all([
    supabaseRestRequest<unknown[]>('/indian_states?select=id&limit=1', probeOpts),
    supabaseRestRequest<unknown[]>('/indian_cities?select=id&limit=1', probeOpts),
    supabaseRestRequest<unknown[]>('/student_follows?select=id&limit=1', probeOpts),
    supabaseRestRequest<unknown[]>('/discussion_likes?select=id&limit=1', probeOpts),
    supabaseRestRequest<unknown[]>('/discussion_bookmarks?select=id&limit=1', probeOpts),
    supabaseRestRequest<unknown[]>(
      '/discussions?select=feed_scope,post_category,media_paths,video_path,project_url,github_url,hashtags,college_tags,tech_tags,likes_count,bookmarks_count&limit=1',
      probeOpts,
    ),
    supabaseRestRequest<unknown[]>('/comments?select=parent_comment_id&limit=1', probeOpts),
    supabaseRestRequest<unknown[]>('/campus_events?select=id&limit=1', probeOpts),
    supabaseRestRequest<unknown[]>('/opportunities?select=id&limit=1', probeOpts),
    supabaseRestRequest<unknown[]>('/verification_requests?select=id&limit=1', probeOpts),
    supabaseRestRequest<unknown[]>('/student_credentials?select=id&limit=1', probeOpts),
    supabaseRestRequest<unknown[]>(
      '/profiles?select=username,is_verified,followers_count,following_count&limit=1',
      probeOpts,
    ),
  ]);

  const allResponses = [
    statesRes,
    citiesRes,
    followsRes,
    likesRes,
    bookmarksRes,
    discColsRes,
    commentParentRes,
    eventsRes,
    oppsRes,
    verifyRes,
    credRes,
    profileColsRes,
  ];

  // Distinguish database connectivity/network outage from genuinely missing schema objects
  if (allResponses.every((r) => isConnectivityError(r))) {
    return {
      status: 'unavailable',
      missingItems: [],
      diagnosticMessage:
        'Unable to reach the Supabase database right now. Verify project connectivity and try again.',
      features: allFalse,
    };
  }

  const features = {
    indianStates: !statesRes.error,
    indianCities: !citiesRes.error,
    studentFollows: !followsRes.error,
    discussionLikes: !likesRes.error,
    discussionBookmarks: !bookmarksRes.error,
    discussionsSocialCols: !discColsRes.error,
    nestedReplies: !commentParentRes.error,
    events: !eventsRes.error,
    opportunities: !oppsRes.error,
    verifications: !verifyRes.error,
    credentials: !credRes.error,
    profileNetworkCols: !profileColsRes.error,
  };

  // Community feed specifically requires these items
  const missingItems: string[] = [];
  if (!features.discussionsSocialCols) {
    missingItems.push('discussions social columns (feed_scope, media_paths, video_path, likes_count, bookmarks_count)');
  }
  if (!features.discussionLikes) missingItems.push('table public.discussion_likes');
  if (!features.discussionBookmarks) missingItems.push('table public.discussion_bookmarks');
  if (!features.nestedReplies) missingItems.push('column public.comments.parent_comment_id');
  if (!features.studentFollows) missingItems.push('table public.student_follows');
  if (!features.indianStates) missingItems.push('table public.indian_states');
  if (!features.indianCities) missingItems.push('table public.indian_cities');
  if (!features.events) missingItems.push('table public.campus_events');
  if (!features.opportunities) missingItems.push('table public.opportunities');
  if (!features.verifications) missingItems.push('table public.verification_requests');
  if (!features.credentials) missingItems.push('table public.student_credentials');
  if (!features.profileNetworkCols) {
    missingItems.push('profiles columns (username, is_verified, followers_count, following_count)');
  }

  // If the core Community feed tables/columns are missing, report missing_schema;
  // otherwise check whether any transient connectivity error occurred.
  if (missingItems.length > 0) {
    const anyConnErr = allResponses.find((r) => isConnectivityError(r));
    if (anyConnErr) {
      return {
        status: 'unavailable',
        missingItems,
        diagnosticMessage: `Database error while checking India Network features (${anyConnErr.error}).`,
        features,
      };
    }

    return {
      status: 'missing_schema',
      missingItems,
      diagnosticMessage: `Missing database objects: ${missingItems.join(', ')}.`,
      features,
    };
  }

  return {
    status: 'ready',
    missingItems: [],
    diagnosticMessage: null,
    features,
  };
}
