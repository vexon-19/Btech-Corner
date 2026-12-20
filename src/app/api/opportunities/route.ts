import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getApprovedOpportunities } from '@/lib/events-opportunities';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { isAdminRole } from '@/lib/roles';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';

export const dynamic = 'force-dynamic';

const submitOpportunitySchema = z.object({
  title: z.string().trim().min(4).max(160),
  opportunityType: z.enum(['internship', 'student_programme', 'competition', 'workshop', 'career']),
  organizationName: z.string().trim().min(2).max(120),
  description: z.string().trim().min(20).max(2500),
  stateName: z.string().trim().max(80).optional().default('All India'),
  cityName: z.string().trim().max(80).optional().default('Remote'),
  workMode: z.enum(['remote', 'onsite', 'hybrid']).default('remote'),
  stipendOrReward: z.string().trim().max(120).optional().default(''),
  applyUrl: z
    .string()
    .trim()
    .max(300)
    .optional()
    .default('')
    .refine((v) => !v || /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(v), {
      message: 'Valid http/https apply URL required.',
    }),
  deadline: z
    .string()
    .optional()
    .default('')
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), { message: 'Use YYYY-MM-DD.' }),
  eligibility: z.string().trim().max(160).optional().default('B.Tech / B.E. / Diploma / M.Tech'),
  tags: z.array(z.string().trim().min(1).max(32)).max(10).optional().default([]),
});

export async function GET(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json(
      { error: 'Sign in to access internships and student opportunities.', code: 'AUTH_REQUIRED' },
      { status: 401, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }

  const { searchParams } = new URL(request.url);
  const data = await getApprovedOpportunities({
    state: searchParams.get('state') ?? undefined,
    city: searchParams.get('city') ?? undefined,
    type: searchParams.get('type') ?? undefined,
    q: searchParams.get('q') ?? undefined,
  });
  return NextResponse.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Sign in to submit an opportunity.' }, { status: 401 });
  }
  if (ctx.profile.isSuspended) {
    return NextResponse.json(
      { error: 'Suspended accounts cannot submit opportunities.' },
      { status: 403 },
    );
  }

  const limit = checkRateLimit(`opp-submit:${ctx.userId}:${getClientIp(request)}`, 6, 30 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many submissions. Try again later.' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  const parsed = submitOpportunitySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || 'Check opportunity fields.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const d = parsed.data;
  const slug = `${d.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}-${Date.now().toString(36)}`;
  const moderationStatus = isAdminRole(ctx.profile.role) ? 'approved' : 'pending_review';

  const insert = await supabaseRestRequest<{ id: string }[]>('/opportunities', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=representation',
    expectedErrorCodes: ['42P01', 'PGRST205'],
    body: {
      title: d.title,
      slug,
      opportunity_type: d.opportunityType,
      organization_name: d.organizationName,
      description: d.description,
      state_name: d.stateName,
      city_name: d.cityName,
      work_mode: d.workMode,
      stipend_or_reward: d.stipendOrReward,
      apply_url: d.applyUrl || null,
      deadline: d.deadline || null,
      eligibility: d.eligibility,
      tags: d.tags,
      submitted_by: ctx.userId,
      moderation_status: moderationStatus,
    },
  });

  if (insert.error) {
    if (insert.code === '42P01' || insert.code === 'PGRST205') {
      return NextResponse.json(
        { error: 'Opportunities table requires migration 0014_all_india_network.sql.' },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: 'Unable to submit opportunity right now.' }, { status: 500 });
  }

  return NextResponse.json(
    {
      success: true,
      id: insert.data?.[0]?.id ?? null,
      moderationStatus,
      message:
        moderationStatus === 'approved'
          ? 'Opportunity published live!'
          : 'Opportunity submitted for moderation to ensure listing quality.',
    },
    { status: 201 },
  );
}
