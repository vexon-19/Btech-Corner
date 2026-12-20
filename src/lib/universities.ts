import { isSupabaseAdminConfigured, isSupabaseConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';

export const UNVERIFIED_COLLEGE_SENTINEL_CODE = 'UNVERIFIED-MANUAL';

export interface UniversityOption {
  id: string;
  name: string;
  shortName: string;
  stateName: string;
  cityName: string;
  category: string;
  officialWebsite: string | null;
}

export function normalizeCollegeName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function isUnverifiedCollegeSentinel(
  collegeCode: string | null | undefined,
  verificationStatus?: string | null,
): boolean {
  if (collegeCode === UNVERIFIED_COLLEGE_SENTINEL_CODE) return true;
  return verificationStatus === 'unverified';
}

const FALLBACK_UNIVERSITIES: UniversityOption[] = [
  { id: 'rgpv-mp', name: 'Rajiv Gandhi Proudyogiki Vishwavidyalaya', shortName: 'RGPV', stateName: 'Madhya Pradesh', cityName: 'Bhopal', category: 'Technical University', officialWebsite: 'https://www.rgpv.ac.in' },
  { id: 'davv-mp', name: 'Devi Ahilya Vishwavidyalaya', shortName: 'DAVV', stateName: 'Madhya Pradesh', cityName: 'Indore', category: 'State University', officialWebsite: 'https://www.dauniv.ac.in' },
  { id: 'vtu-ka', name: 'Visvesvaraya Technological University', shortName: 'VTU', stateName: 'Karnataka', cityName: 'Belagavi', category: 'Technical University', officialWebsite: 'https://vtu.ac.in' },
  { id: 'aktu-up', name: 'Dr. A.P.J. Abdul Kalam Technical University', shortName: 'AKTU', stateName: 'Uttar Pradesh', cityName: 'Lucknow', category: 'Technical University', officialWebsite: 'https://aktu.ac.in' },
  { id: 'sppu-mh', name: 'Savitribai Phule Pune University', shortName: 'SPPU', stateName: 'Maharashtra', cityName: 'Pune', category: 'State University', officialWebsite: 'https://www.unipune.ac.in' },
  { id: 'au-tn', name: 'Anna University', shortName: 'AU Chennai', stateName: 'Tamil Nadu', cityName: 'Chennai', category: 'Technical University', officialWebsite: 'https://www.annauniv.edu' },
  { id: 'mu-mh', name: 'University of Mumbai', shortName: 'MU', stateName: 'Maharashtra', cityName: 'Mumbai', category: 'State University', officialWebsite: 'https://mu.ac.in' },
  { id: 'du-dl', name: 'University of Delhi', shortName: 'DU', stateName: 'Delhi', cityName: 'New Delhi', category: 'Central University', officialWebsite: 'https://www.du.ac.in' },
  { id: 'jntuh-ts', name: 'Jawaharlal Nehru Technological University Hyderabad', shortName: 'JNTU Hyderabad', stateName: 'Telangana', cityName: 'Hyderabad', category: 'Technical University', officialWebsite: 'https://jntuh.ac.in' },
  { id: 'makaut-wb', name: 'Maulana Abul Kalam Azad University of Technology', shortName: 'MAKAUT', stateName: 'West Bengal', cityName: 'Kolkata', category: 'Technical University', officialWebsite: 'https://makautwb.ac.in' },
];

export async function getUniversitiesList(filters?: {
  state?: string;
  q?: string;
}): Promise<{ universities: UniversityOption[]; source: 'supabase' | 'fallback' }> {
  if (!isSupabaseConfigured()) {
    return { universities: FALLBACK_UNIVERSITIES, source: 'fallback' };
  }

  const parts = ['is_active=eq.true', 'order=name.asc', 'limit=500'];
  const state = (filters?.state ?? '').trim();
  if (state && state !== 'all') {
    parts.push(`state_name=ilike.${encodeURIComponent(state)}`);
  }

  const res = await supabaseRestRequest<
    {
      id: string;
      name: string;
      short_name: string;
      state_name: string;
      city_name: string;
      category: string;
      official_website: string | null;
    }[]
  >(
    `/universities?${parts.join('&')}&select=id,name,short_name,state_name,city_name,category,official_website`,
    { expectedErrorCodes: ['42P01', 'PGRST205'], timeoutMs: 6000, maxRetries: 2 },
  );

  if (res.error || !res.data || res.data.length === 0) {
    return { universities: FALLBACK_UNIVERSITIES, source: 'fallback' };
  }

  let universities: UniversityOption[] = res.data.map((u) => ({
    id: u.id,
    name: u.name,
    shortName: u.short_name || '',
    stateName: u.state_name,
    cityName: u.city_name || '',
    category: u.category,
    officialWebsite: u.official_website ?? null,
  }));

  const q = (filters?.q ?? '').trim().toLowerCase();
  if (q) {
    universities = universities.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.shortName.toLowerCase().includes(q) ||
        u.stateName.toLowerCase().includes(q) ||
        u.cityName.toLowerCase().includes(q) ||
        u.category.toLowerCase().includes(q),
    );
  }

  return { universities, source: 'supabase' };
}

/**
 * Matches a manually typed college name against existing approved colleges
 * WITHOUT creating duplicate college rows. Unmatched entries are mapped safely
 * to the single inactive UNVERIFIED-MANUAL sentinel college so NOT NULL FKs
 * remain intact and private real-college RLS content is never leaked.
 */
export async function resolveManualCollegeMatch(params: {
  collegeName: string;
  stateName: string;
  branchId?: string | null;
  branchCode?: string | null;
}): Promise<
  | {
      ok: true;
      collegeId: string;
      branchId: string;
      collegeNameRaw: string;
      collegeNameNormalized: string;
      collegeVerificationStatus: 'matched' | 'unverified';
    }
  | { ok: false; error: string }
> {
  if (!isSupabaseAdminConfigured()) {
    return { ok: false, error: 'Database administrative configuration missing.' };
  }

  const raw = params.collegeName.trim();
  const normalized = normalizeCollegeName(raw);
  if (normalized.length < 3) {
    return { ok: false, error: 'Please enter a valid complete official college name.' };
  }

  // Exact normalized-name lookup against approved active colleges
  const matchedRes = await supabaseRestRequest<{ id: string; state: string }[]>(
    `/colleges?normalized_name=eq.${encodeURIComponent(normalized)}&approval_status=eq.approved&is_active=eq.true&select=id,state&limit=5`,
    { useServiceRole: true },
  );

  const sameStateMatch = (matchedRes.data ?? []).find(
    (c) => c.state.toLowerCase() === params.stateName.trim().toLowerCase(),
  );
  const exactMatch = sameStateMatch ?? matchedRes.data?.[0] ?? null;

  let targetCollegeId: string | null = exactMatch?.id ?? null;
  let status: 'matched' | 'unverified' = exactMatch ? 'matched' : 'unverified';

  if (!targetCollegeId) {
    const sentinelRes = await supabaseRestRequest<{ id: string }[]>(
      `/colleges?code=eq.${UNVERIFIED_COLLEGE_SENTINEL_CODE}&select=id&limit=1`,
      { useServiceRole: true },
    );
    targetCollegeId = sentinelRes.data?.[0]?.id ?? null;
    status = 'unverified';
  }

  if (!targetCollegeId) {
    return {
      ok: false,
      error:
        'College matching service is not initialized. Apply migration 0017_universities_and_manual_college.sql.',
    };
  }

  // Resolve branch safely inside the matched or sentinel college
  const branchesRes = await supabaseRestRequest<{ id: string; code: string }[]>(
    `/branches?college_id=eq.${encodeURIComponent(targetCollegeId)}&is_active=eq.true&order=display_order.asc&select=id,code&limit=50`,
    { useServiceRole: true },
  );

  const branches = branchesRes.data ?? [];
  if (branches.length === 0) {
    return { ok: false, error: 'No engineering branches available for this academic profile.' };
  }

  const byId = params.branchId ? branches.find((b) => b.id === params.branchId) : undefined;
  const targetCode = (params.branchCode ?? '').trim().toUpperCase();
  const byCode = targetCode ? branches.find((b) => b.code.toUpperCase() === targetCode) : undefined;
  const resolvedBranchId = byId?.id ?? byCode?.id ?? branches[0].id;

  return {
    ok: true,
    collegeId: targetCollegeId,
    branchId: resolvedBranchId,
    collegeNameRaw: raw,
    collegeNameNormalized: normalized,
    collegeVerificationStatus: status,
  };
}
