import { NextResponse } from 'next/server';
import { getAcademicCatalog } from '@/lib/academics';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { isSupabaseAdminConfigured, isSupabaseConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { resolveServerAuthUser } from '@/lib/supabase/session';
import { collegeRequestSchema } from '@/lib/validations/auth';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawState = (searchParams.get('state') ?? '').trim();
  const rawCity = (searchParams.get('city') ?? '').trim();
  const rawUniversityId = (searchParams.get('universityId') ?? '').trim();
  const stateFilter = rawState.toLowerCase();
  const cityFilter = rawCity.toLowerCase();
  const q = (searchParams.get('q') ?? '').trim().toLowerCase();
  const typeFilter = (searchParams.get('type') ?? '').trim().toLowerCase();
  const includeBranches = searchParams.get('includeBranches') !== 'false';

  if (rawUniversityId && !UUID_RE.test(rawUniversityId)) {
    return NextResponse.json(
      { colleges: [], error: 'Invalid university identifier.' },
      { status: 400 },
    );
  }

  // Fast indexed cascading query for State + City + University dropdowns
  if (rawUniversityId || (rawState && rawCity && !includeBranches)) {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { colleges: [], source: 'fallback' },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } },
      );
    }

    const parts = [
      'is_active=eq.true',
      'approval_status=eq.approved',
      'order=name.asc',
      'limit=300',
    ];
    if (rawState && stateFilter !== 'all') {
      parts.push(`state=ilike.${encodeURIComponent(rawState)}`);
    }
    if (rawCity && cityFilter !== 'all') {
      parts.push(`city=ilike.${encodeURIComponent(rawCity)}`);
    }
    if (rawUniversityId) {
      parts.push(`university_id=eq.${encodeURIComponent(rawUniversityId)}`);
    }

    const res = await supabaseRestRequest<
      {
        id: string;
        code: string;
        name: string;
        short_name: string;
        city: string;
        state: string;
        country?: string;
        university_id?: string | null;
        website_url?: string | null;
        logo_url?: string | null;
        college_type?: string;
        description?: string;
      }[]
    >(
      `/colleges?${parts.join('&')}&select=id,code,name,short_name,city,state,country,university_id,website_url,logo_url,college_type,description`,
      { expectedErrorCodes: ['42703', 'PGRST204'], timeoutMs: 6000, maxRetries: 2 },
    );

    if (res.error) {
      return NextResponse.json(
        { colleges: [], error: 'Unable to load matching colleges right now.', source: 'supabase' },
        { status: 500, headers: { 'Cache-Control': 'no-store, max-age=0' } },
      );
    }

    let colleges = (res.data ?? []).map((c) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      shortName: c.short_name,
      city: c.city,
      state: c.state,
      country: c.country ?? 'India',
      universityId: c.university_id ?? null,
      websiteUrl: c.website_url ?? null,
      logoUrl: c.logo_url ?? null,
      collegeType: c.college_type ?? 'Engineering Institute',
      description: c.description ?? '',
    }));

    if (typeFilter && typeFilter !== 'all') {
      colleges = colleges.filter((c) => c.collegeType.toLowerCase().includes(typeFilter));
    }
    if (q) {
      colleges = colleges.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.shortName.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q),
      );
    }

    return NextResponse.json(
      { colleges, source: 'supabase' },
      { headers: { 'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300' } },
    );
  }

  const catalog = await getAcademicCatalog();

  let filtered = catalog.colleges;
  if (stateFilter && stateFilter !== 'all') {
    filtered = filtered.filter((c) => c.state.toLowerCase() === stateFilter);
  }
  if (cityFilter && cityFilter !== 'all') {
    filtered = filtered.filter((c) => c.city.toLowerCase() === cityFilter);
  }
  if (typeFilter && typeFilter !== 'all') {
    filtered = filtered.filter((c) => (c.collegeType ?? '').toLowerCase().includes(typeFilter));
  }
  if (q) {
    filtered = filtered.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.shortName.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.state.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q),
    );
  }

  return NextResponse.json(
    {
      colleges: filtered,
      branches: catalog.branches,
      states: catalog.states ?? [],
      citiesByState: catalog.citiesByState ?? {},
      source: catalog.source,
    },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } },
  );
}

/**
 * Submit "My college is not listed" request for admin review & duplicate protection.
 * Supports authenticated users and prospective registering students (rate-limited).
 */
export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`college-request:${ip}`, 6, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many college requests. Try again in ${limit.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  if (!isSupabaseConfigured() || !isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: 'Database configuration is required to submit a college request.' },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  const parsed = collegeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'Please check the college request details.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const auth = await resolveServerAuthUser();
  const normalizedTarget = data.collegeName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Check for existing approved or pending duplicate college at same city & state
  const existingColleges = await supabaseRestRequest<
    { id: string; name: string; city: string; state: string; approval_status?: string }[]
  >(
    `/colleges?state=ilike.${encodeURIComponent(data.state)}&city=ilike.${encodeURIComponent(data.city)}&select=id,name,city,state,approval_status`,
    { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
  );

  const duplicate = (existingColleges.data ?? []).find((c) => {
    const norm = c.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return norm === normalizedTarget || (norm.length >= 6 && normalizedTarget.includes(norm));
  });

  if (duplicate) {
    return NextResponse.json(
      {
        error: `${duplicate.name} (${duplicate.city}, ${duplicate.state}) is already listed in our directory.`,
        existingCollegeId: duplicate.id,
      },
      { status: 409 },
    );
  }

  const insertRes = await supabaseRestRequest<{ id: string }[]>(
    '/college_requests',
    {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=representation',
      expectedErrorCodes: ['42P01', 'PGRST205'],
      body: {
        requested_by: auth?.user.id ?? null,
        requester_email: data.requesterEmail || auth?.user.email || null,
        college_name: data.collegeName,
        short_name: data.shortName || data.collegeName.slice(0, 48),
        country: data.country || 'India',
        state: data.state,
        city: data.city,
        college_type: data.collegeType,
        website_url: data.websiteUrl || null,
        supporting_info: data.supportingInfo || '',
        status: 'pending',
      },
    },
  );

  if (insertRes.error) {
    if (insertRes.code === '42P01' || insertRes.code === 'PGRST205') {
      return NextResponse.json(
        {
          error:
            'College request workflow requires SQL migration 0014_all_india_network.sql to be applied first.',
          code: 'SCHEMA_MIGRATION_REQUIRED',
        },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: 'Unable to record your college request right now.' },
      { status: 500 },
    );
  }

  return NextResponse.json(
    {
      success: true,
      requestId: insertRes.data?.[0]?.id ?? null,
      message:
        'Thank you! Your college submission is queued for administrator review. Meanwhile you can pick an active institution or check back after approval.',
    },
    { status: 201 },
  );
}
