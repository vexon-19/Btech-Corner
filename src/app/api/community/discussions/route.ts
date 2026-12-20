import { NextResponse } from 'next/server';
import { getCommunityFeed } from '@/lib/community';
import { getSocialCommunityFeed } from '@/lib/social-feed';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { createDiscussionSchema } from '@/lib/validations/community';
import type { DiscussionScopeFilter } from '@/types/community';

export async function GET(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json(
      { error: 'Sign in to access Community discussions.', code: 'AUTH_REQUIRED' },
      { status: 401, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }

  const { searchParams } = new URL(request.url);
  const feedScope = searchParams.get('feedScope');

  // Nationwide India Feed & My College Feed social query
  if (feedScope === 'college' || feedScope === 'india') {
    const resolvedScope = feedScope === 'india' ? 'india' : 'college';
    const limit = Number(searchParams.get('limit') || '20');
    const offset = Number(searchParams.get('offset') || '0');
    const result = await getSocialCommunityFeed({
      viewerUserId: ctx.userId,
      viewerCollegeId: ctx.college.id,
      feedScope: resolvedScope,
      postCategory: searchParams.get('category') ?? '',
      q: searchParams.get('q') ?? '',
      limit: Number.isFinite(limit) ? limit : 20,
      offset: Number.isFinite(offset) ? offset : 0,
    });
    return NextResponse.json({
      posts: result.posts,
      feedScope: resolvedScope,
      schemaLegacy: result.schemaLegacy,
      capabilityStatus: result.capabilityStatus,
      missingItems: result.missingItems,
      diagnosticMessage: result.diagnosticMessage,
    });
  }

  const scopeRaw = searchParams.get('scope');
  const scope: DiscussionScopeFilter =
    scopeRaw === 'branch' || scopeRaw === 'cross_branch' ? scopeRaw : 'all';

  const semRaw = Number(searchParams.get('semesterId') || '');
  const semesterId = Number.isInteger(semRaw) && semRaw > 0 ? semRaw : null;

  const threads = await getCommunityFeed(ctx, {
    scope,
    postKind: searchParams.get('postKind') ?? '',
    semesterId,
    q: searchParams.get('q') ?? '',
  });

  return NextResponse.json({ threads });
}

export async function POST(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  if (ctx.profile.isSuspended) {
    return NextResponse.json(
      { error: 'Your account is currently suspended from posting.' },
      { status: 403 },
    );
  }

  if (!ctx.profile.emailVerified) {
    return NextResponse.json(
      { error: 'Please verify your email address before creating community posts.' },
      { status: 403 },
    );
  }

  const rate = checkRateLimit(
    `community-post:${ctx.userId}:${getClientIp(request)}`,
    12,
    10 * 60 * 1000,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Too many posts created. Try again in ${rate.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = createDiscussionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || 'Invalid discussion fields.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const payload = {
    college_id: ctx.college.id,
    branch_id: ctx.branch.id,
    semester_id: parsed.data.semesterId ?? ctx.semester.id,
    author_id: ctx.userId,
    post_kind: parsed.data.postKind,
    feed_scope: parsed.data.feedScope ?? 'college',
    post_category: parsed.data.postCategory ?? 'general',
    subject_name: parsed.data.subjectName.trim() || null,
    title: parsed.data.title,
    body: parsed.data.body,
    is_cross_branch: parsed.data.isCrossBranch || parsed.data.feedScope === 'india',
    media_paths: parsed.data.mediaPaths ?? [],
    video_path: parsed.data.videoPath || null,
    project_url: parsed.data.projectUrl || null,
    github_url: parsed.data.githubUrl || null,
    hashtags: parsed.data.hashtags ?? [],
    college_tags: parsed.data.collegeTags ?? [],
    tech_tags: parsed.data.techTags ?? [],
  };

  let insertRes = await supabaseRestRequest<{ id: string }[]>('/discussions', {
    method: 'POST',
    accessToken: ctx.accessToken,
    prefer: 'return=representation',
    expectedErrorCodes: ['42703', 'PGRST204'],
    body: payload,
  });

  // Fallback compatibility before migration 0014 social columns exist
  if (insertRes.error && (insertRes.code === '42703' || insertRes.code === 'PGRST204')) {
    insertRes = await supabaseRestRequest<{ id: string }[]>('/discussions', {
      method: 'POST',
      accessToken: ctx.accessToken,
      prefer: 'return=representation',
      expectedErrorCodes: ['42703', 'PGRST204'],
      body: {
        college_id: ctx.college.id,
        branch_id: ctx.branch.id,
        semester_id: parsed.data.semesterId ?? ctx.semester.id,
        author_id: ctx.userId,
        post_kind: parsed.data.postKind,
        subject_name: parsed.data.subjectName.trim() || null,
        title: parsed.data.title,
        body: parsed.data.body,
        is_cross_branch: parsed.data.isCrossBranch,
      },
    });
  }

  // Fallback compatibility if migration 0007 hasn't added post_kind/subject_name yet
  if (
    insertRes.error &&
    (insertRes.code === '42703' || insertRes.code === 'PGRST204')
  ) {
    insertRes = await supabaseRestRequest<{ id: string }[]>('/discussions', {
      method: 'POST',
      accessToken: ctx.accessToken,
      prefer: 'return=representation',
      body: {
        college_id: ctx.college.id,
        branch_id: ctx.branch.id,
        semester_id: parsed.data.semesterId ?? ctx.semester.id,
        author_id: ctx.userId,
        title: parsed.data.title,
        body: parsed.data.body,
        is_cross_branch: parsed.data.isCrossBranch,
      },
    });
  }

  if (insertRes.error || !insertRes.data?.[0]) {
    return NextResponse.json(
      { error: insertRes.error || 'Could not publish discussion thread.' },
      { status: insertRes.status >= 400 ? insertRes.status : 500 },
    );
  }

  return NextResponse.json(
    {
      success: true,
      id: insertRes.data[0].id,
      message: 'Published inside your community hub.',
    },
    { status: 201 },
  );
}
