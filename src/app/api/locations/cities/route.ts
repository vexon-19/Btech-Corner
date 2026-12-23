import { NextResponse } from 'next/server';
import { INDIA_CITIES_BY_STATE } from '@/data/india-directory';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const stateName = (searchParams.get('state') ?? '').trim();
  const q = (searchParams.get('q') ?? '').trim().toLowerCase();

  if (!stateName) {
    return NextResponse.json(
      { state: '', cities: [], source: 'empty' },
      { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } },
    );
  }

  let cities: string[] = [];
  let source: 'supabase' | 'fallback' = 'fallback';

  if (isSupabaseConfigured()) {
    const stateRes = await supabaseRestRequest<{ id: string; name: string }[]>(
      `/indian_states?name=ilike.${encodeURIComponent(stateName)}&select=id,name&limit=1`,
      { expectedErrorCodes: ['42P01', 'PGRST205'], timeoutMs: 6000, maxRetries: 2 },
    );

    const matchedState = stateRes.data?.[0];
    if (!stateRes.error && matchedState?.id) {
      const citiesRes = await supabaseRestRequest<{ name: string }[]>(
        `/indian_cities?state_id=eq.${encodeURIComponent(matchedState.id)}&order=name.asc&select=name&limit=500`,
        { expectedErrorCodes: ['42P01', 'PGRST205'], timeoutMs: 6000, maxRetries: 2 },
      );

      if (!citiesRes.error && Array.isArray(citiesRes.data)) {
        cities = citiesRes.data.map((c) => c.name);
        source = 'supabase';
      }
    }
  }

  if (source === 'fallback') {
    const matchKey = Object.keys(INDIA_CITIES_BY_STATE).find(
      (k) => k.toLowerCase() === stateName.toLowerCase(),
    );
    cities = matchKey ? [...INDIA_CITIES_BY_STATE[matchKey]].sort((a, b) => a.localeCompare(b)) : [];
  }

  if (q) {
    cities = cities.filter((city) => city.toLowerCase().includes(q));
  }

  return NextResponse.json(
    {
      state: stateName,
      cities,
      source,
    },
    { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } },
  );
}
