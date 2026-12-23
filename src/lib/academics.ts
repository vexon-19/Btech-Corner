import { INDIA_CITIES_BY_STATE, INDIA_STATES_AND_UTS } from '@/data/india-directory';
import type {
  AcademicCatalog,
  BranchOption,
  CollegeOption,
  SemesterOption,
  StateOption,
} from '@/types/auth';
import { isSupabaseAdminConfigured, isSupabaseConfigured } from '@/lib/supabase/config';
import { fetchAllSupabaseRows, supabaseRestRequest } from '@/lib/supabase/rest';

const DEFAULT_COLLEGE_ID = '00000000-0000-4000-8000-000000000001';

const FALLBACK_COLLEGES: CollegeOption[] = [
  {
    id: DEFAULT_COLLEGE_ID,
    code: 'IPSA-IES',
    name: 'IPS Academy, Institute of Engineering & Science, Indore',
    shortName: 'IPS Academy, Indore',
    city: 'Indore',
    state: 'Madhya Pradesh',
    country: 'India',
    collegeType: 'Private Engineering Institute',
  },
];

const FALLBACK_BRANCHES: BranchOption[] = [
  { id: '00000000-0000-4000-8000-000000000101', collegeId: DEFAULT_COLLEGE_ID, code: 'CSE', name: 'CSE', shortName: 'CSE', totalSemesters: 8 },
  { id: '00000000-0000-4000-8000-000000000102', collegeId: DEFAULT_COLLEGE_ID, code: 'CSE-CYB', name: 'CSE Cybersecurity', shortName: 'CSE Cyber', totalSemesters: 8 },
  { id: '00000000-0000-4000-8000-000000000103', collegeId: DEFAULT_COLLEGE_ID, code: 'CSE-AIML', name: 'CSE AI & ML', shortName: 'CSE AI & ML', totalSemesters: 8 },
  { id: '00000000-0000-4000-8000-000000000104', collegeId: DEFAULT_COLLEGE_ID, code: 'IT', name: 'IT', shortName: 'IT', totalSemesters: 8 },
  { id: '00000000-0000-4000-8000-000000000105', collegeId: DEFAULT_COLLEGE_ID, code: 'EC', name: 'Electronics & Communication', shortName: 'ECE', totalSemesters: 8 },
  { id: '00000000-0000-4000-8000-000000000106', collegeId: DEFAULT_COLLEGE_ID, code: 'EE', name: 'Electrical', shortName: 'EE', totalSemesters: 8 },
  { id: '00000000-0000-4000-8000-000000000107', collegeId: DEFAULT_COLLEGE_ID, code: 'ME', name: 'Mechanical', shortName: 'ME', totalSemesters: 8 },
  { id: '00000000-0000-4000-8000-000000000108', collegeId: DEFAULT_COLLEGE_ID, code: 'CE', name: 'Civil', shortName: 'CE', totalSemesters: 8 },
  { id: '00000000-0000-4000-8000-000000000109', collegeId: DEFAULT_COLLEGE_ID, code: 'CSE-DS', name: 'CSE (Data Science)', shortName: 'CSE DS', totalSemesters: 8 },
  { id: '00000000-0000-4000-8000-000000000110', collegeId: DEFAULT_COLLEGE_ID, code: 'CHE', name: 'Chemical Engineering', shortName: 'CHE', totalSemesters: 8 },
];

const FALLBACK_SEMESTERS: SemesterOption[] = Array.from({ length: 8 }, (_, idx) => ({
  id: idx + 1,
  number: idx + 1,
  label: `Semester ${idx + 1}`,
}));

const FALLBACK_STATES: StateOption[] = INDIA_STATES_AND_UTS.map((s) => ({
  code: s.code,
  name: s.name,
  isUt: s.isUt,
}));

interface DbCollegeRow {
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
  approval_status?: string;
  is_active: boolean;
}

interface DbMasterBranchEmbed {
  id: string;
  code: string;
  name: string;
  short_name: string;
  default_semesters: number;
  is_active: boolean;
  display_order: number;
}

interface DbBranchRow {
  id: string;
  master_branch_id?: string | null;
  college_id: string;
  code: string;
  name: string;
  short_name: string;
  total_semesters: number;
  is_active: boolean;
  master_branches?: DbMasterBranchEmbed | null;
}

interface DbSemesterRow {
  id: number;
  number: number;
  label: string;
  is_active: boolean;
}

interface DbStateRow {
  id: string;
  code: string;
  name: string;
  is_ut: boolean;
  display_order: number;
}

interface DbCityRow {
  state_id: string;
  name: string;
}

interface CatalogQueryBundle {
  collegesRes: Awaited<ReturnType<typeof supabaseRestRequest<DbCollegeRow[]>>>;
  branchesRes: Awaited<ReturnType<typeof supabaseRestRequest<DbBranchRow[]>>>;
  semestersRes: Awaited<ReturnType<typeof supabaseRestRequest<DbSemesterRow[]>>>;
  statesRes: Awaited<ReturnType<typeof supabaseRestRequest<DbStateRow[]>>>;
  citiesRes: Awaited<ReturnType<typeof supabaseRestRequest<DbCityRow[]>>>;
}

async function fetchCollegesWithCompat(useServiceRole: boolean) {
  const extended = await fetchAllSupabaseRows<DbCollegeRow>(
    '/colleges?is_active=eq.true&order=name.asc&select=id,code,name,short_name,city,state,country,university_id,website_url,logo_url,college_type,description,approval_status,is_active',
    { useServiceRole, maxPages: 5, expectedErrorCodes: ['42703', 'PGRST204'] },
  );
  if (!extended.error || (extended.code !== '42703' && extended.code !== 'PGRST204')) {
    return extended;
  }
  return fetchAllSupabaseRows<DbCollegeRow>(
    '/colleges?is_active=eq.true&order=name.asc&select=id,code,name,short_name,city,state,is_active',
    { useServiceRole, maxPages: 5 },
  );
}

async function fetchBranchesWithCompat(useServiceRole: boolean) {
  const extended = await fetchAllSupabaseRows<DbBranchRow>(
    '/branches?is_active=eq.true&order=display_order.asc,name.asc&select=id,master_branch_id,college_id,code,name,short_name,total_semesters,is_active,master_branches(id,code,name,short_name,default_semesters,is_active,display_order)',
    { useServiceRole, maxPages: 5, expectedErrorCodes: ['42703', 'PGRST204', 'PGRST200'] },
  );
  if (
    !extended.error ||
    (extended.code !== '42703' && extended.code !== 'PGRST204' && extended.code !== 'PGRST200')
  ) {
    return extended;
  }
  return fetchAllSupabaseRows<DbBranchRow>(
    '/branches?is_active=eq.true&order=display_order.asc,name.asc&select=id,college_id,code,name,short_name,total_semesters,is_active',
    { useServiceRole, maxPages: 5 },
  );
}

async function fetchCatalogTables(useServiceRole: boolean): Promise<CatalogQueryBundle> {
  const [collegesRes, branchesRes, semestersRes, statesRes, citiesRes] = await Promise.all([
    fetchCollegesWithCompat(useServiceRole),
    fetchBranchesWithCompat(useServiceRole),
    supabaseRestRequest<DbSemesterRow[]>(
      '/semesters?is_active=eq.true&order=number.asc&select=id,number,label,is_active',
      { useServiceRole },
    ),
    supabaseRestRequest<DbStateRow[]>(
      '/indian_states?order=display_order.asc,name.asc&select=id,code,name,is_ut,display_order',
      { useServiceRole, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    fetchAllSupabaseRows<DbCityRow>(
      '/indian_cities?order=name.asc&select=state_id,name',
      { useServiceRole, maxPages: 5, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
  ]);

  return { collegesRes, branchesRes, semestersRes, statesRes, citiesRes };
}

function buildCitiesMap(
  statesRows: DbStateRow[] | null | undefined,
  citiesRows: DbCityRow[] | null | undefined,
  colleges: CollegeOption[],
): Record<string, string[]> {
  const map: Record<string, Set<string>> = {};

  for (const [st, cities] of Object.entries(INDIA_CITIES_BY_STATE)) {
    map[st] = new Set(cities);
  }

  if (statesRows?.length && citiesRows?.length) {
    const stateById = new Map(statesRows.map((s) => [s.id, s.name]));
    for (const row of citiesRows) {
      const stateName = stateById.get(row.state_id);
      if (!stateName) continue;
      if (!map[stateName]) map[stateName] = new Set();
      map[stateName].add(row.name);
    }
  }

  for (const c of colleges) {
    if (c.state && c.city) {
      if (!map[c.state]) map[c.state] = new Set();
      map[c.state].add(c.city);
    }
  }

  const normalized: Record<string, string[]> = {};
  for (const [st, set] of Object.entries(map)) {
    normalized[st] = Array.from(set).sort((a, b) => a.localeCompare(b));
  }
  return normalized;
}

export async function getAcademicCatalog(): Promise<AcademicCatalog> {
  if (!isSupabaseConfigured()) {
    return {
      colleges: FALLBACK_COLLEGES,
      branches: FALLBACK_BRANCHES,
      semesters: FALLBACK_SEMESTERS,
      states: FALLBACK_STATES,
      citiesByState: INDIA_CITIES_BY_STATE,
      source: 'default-seed',
    };
  }

  let { collegesRes, branchesRes, semestersRes, statesRes, citiesRes } = await fetchCatalogTables(false);

  if (collegesRes.error || branchesRes.error || semestersRes.error) {
    if (process.env.NODE_ENV === 'development') {
      if (collegesRes.error) {
        console.warn('[BTech Corner getAcademicCatalog anon colleges error]', collegesRes.error);
      }
      if (branchesRes.error) {
        console.warn('[BTech Corner getAcademicCatalog anon branches error]', branchesRes.error);
      }
      if (semestersRes.error) {
        console.warn('[BTech Corner getAcademicCatalog anon semesters error]', semestersRes.error);
      }
    }

    if (isSupabaseAdminConfigured()) {
      const adminBundle = await fetchCatalogTables(true);
      if (!adminBundle.collegesRes.error && adminBundle.collegesRes.data?.length) {
        collegesRes = adminBundle.collegesRes;
      }
      if (!adminBundle.branchesRes.error && adminBundle.branchesRes.data?.length) {
        branchesRes = adminBundle.branchesRes;
      }
      if (!adminBundle.semestersRes.error && adminBundle.semestersRes.data?.length) {
        semestersRes = adminBundle.semestersRes;
      }
      if (!adminBundle.statesRes.error && adminBundle.statesRes.data?.length) {
        statesRes = adminBundle.statesRes;
      }
      if (!adminBundle.citiesRes.error && adminBundle.citiesRes.data?.length) {
        citiesRes = adminBundle.citiesRes;
      }
    }
  }

  const activeColleges = (collegesRes.data ?? []).filter(
    (c) => c.is_active === true && (!c.approval_status || c.approval_status === 'approved'),
  );
  const activeBranches = (branchesRes.data ?? [])
    .filter((b) => b.is_active === true && b.master_branches?.is_active !== false)
    .sort((a, b) => {
      const orderA = a.master_branches?.display_order ?? 999;
      const orderB = b.master_branches?.display_order ?? 999;
      if (orderA !== orderB) return orderA - orderB;
      const nameA = a.master_branches?.name ?? a.name;
      const nameB = b.master_branches?.name ?? b.name;
      return nameA.localeCompare(nameB, undefined, { sensitivity: 'base' });
    });
  const activeSemesters = (semestersRes.data ?? []).filter((s) => s.is_active === true);

  if (
    collegesRes.error ||
    branchesRes.error ||
    !activeColleges.length ||
    !activeBranches.length
  ) {
    return {
      colleges: FALLBACK_COLLEGES,
      branches: FALLBACK_BRANCHES,
      semesters: FALLBACK_SEMESTERS,
      states: FALLBACK_STATES,
      citiesByState: INDIA_CITIES_BY_STATE,
      source: 'default-seed',
    };
  }

  const mappedColleges: CollegeOption[] = activeColleges.map((c) => ({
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

  const states: StateOption[] =
    statesRes.data && statesRes.data.length > 0
      ? statesRes.data.map((s) => ({ code: s.code, name: s.name, isUt: s.is_ut }))
      : FALLBACK_STATES;

  return {
    colleges: mappedColleges,
    branches: activeBranches.map((b) => ({
      id: b.id,
      masterBranchId: b.master_branch_id ?? b.master_branches?.id ?? null,
      collegeId: b.college_id,
      code: b.master_branches?.code ?? b.code,
      name: b.master_branches?.name ?? b.name,
      shortName: b.master_branches?.short_name ?? b.short_name,
      totalSemesters: b.total_semesters || b.master_branches?.default_semesters || 8,
    })),
    semesters: (activeSemesters.length ? activeSemesters : FALLBACK_SEMESTERS).map((s) => ({
      id: s.id,
      number: s.number,
      label: s.label,
    })),
    states,
    citiesByState: buildCitiesMap(statesRes.data, citiesRes.data, mappedColleges),
    source: 'supabase',
  };
}

export interface AcademicValidationSuccess {
  ok: true;
  collegeId: string;
  branchId: string;
  semesterId: number;
}

export interface AcademicValidationFailure {
  ok: false;
  status: number;
  error: string;
  fieldErrors?: Record<string, string[]>;
}

async function queryCatalogRecordWithFallback<T>(
  path: string,
  accessToken?: string,
) {
  const publicRes = await supabaseRestRequest<T[]>(
    path,
    accessToken ? { accessToken } : {},
  );

  if (!publicRes.error && publicRes.data?.length) {
    return publicRes;
  }

  if (isSupabaseAdminConfigured()) {
    const adminRes = await supabaseRestRequest<T[]>(path, { useServiceRole: true });
    if (!adminRes.error) {
      return adminRes;
    }
  }

  return publicRes;
}

/**
 * Validates selected college, branch, and semester directly against PostgreSQL
 * using authenticated/anon catalog access first (preserving RLS) while checking
 * query errors, record existence, and boolean is_active === true explicitly.
 */
export async function validateAcademicSelection(input: {
  collegeId: string;
  branchId: string;
  currentSemester: number;
  accessToken?: string;
}): Promise<AcademicValidationSuccess | AcademicValidationFailure> {
  if (input.collegeId === DEFAULT_COLLEGE_ID) {
    return {
      ok: false,
      status: 400,
      error:
        'College catalog did not load from Supabase yet (placeholder entry detected). Reload the page and pick your institution again.',
      fieldErrors: {
        collegeId: ['Reload the page to load live colleges from the database.'],
      },
    };
  }

  const [collegeCheck, branchCheck, semesterCheck] = await Promise.all([
    queryCatalogRecordWithFallback<{ id: string; is_active: boolean }>(
      `/colleges?id=eq.${encodeURIComponent(input.collegeId)}&select=id,is_active`,
      input.accessToken,
    ),
    queryCatalogRecordWithFallback<{
      id: string;
      college_id: string;
      is_active: boolean;
      master_branches?: { is_active?: boolean } | null;
    }>(
      `/branches?id=eq.${encodeURIComponent(input.branchId)}&select=id,college_id,is_active,master_branches(is_active)`,
      input.accessToken,
    ).then(async (res) => {
      if (
        res.error &&
        (res.code === '42703' || res.code === 'PGRST204' || res.code === 'PGRST200')
      ) {
        return queryCatalogRecordWithFallback<{
          id: string;
          college_id: string;
          is_active: boolean;
          master_branches?: { is_active?: boolean } | null;
        }>(
          `/branches?id=eq.${encodeURIComponent(input.branchId)}&select=id,college_id,is_active`,
          input.accessToken,
        );
      }
      return res;
    }),
    queryCatalogRecordWithFallback<{ id: number; is_active: boolean }>(
      `/semesters?number=eq.${input.currentSemester}&select=id,is_active`,
      input.accessToken,
    ),
  ]);

  if (collegeCheck.error) {
    if (process.env.NODE_ENV === 'development') {
      console.error('[BTech Corner validateAcademicSelection college error]', {
        status: collegeCheck.status,
        code: collegeCheck.code ?? null,
        message: collegeCheck.error,
      });
    }
    return {
      ok: false,
      status: collegeCheck.status === 400 ? 400 : 500,
      error:
        process.env.NODE_ENV === 'development'
          ? `College lookup failed: ${collegeCheck.error}`
          : 'Unable to verify selected college right now. Please try again.',
      fieldErrors: { collegeId: ['Unable to verify selected college.'] },
    };
  }

  const collegeRecord = collegeCheck.data?.[0];
  if (!collegeRecord) {
    return {
      ok: false,
      status: 400,
      error: 'Selected college record was not found or is inactive. Refresh and choose an active college.',
      fieldErrors: { collegeId: ['Select an active college.'] },
    };
  }

  if (collegeRecord.is_active !== true) {
    return {
      ok: false,
      status: 400,
      error: 'Selected college is not active.',
      fieldErrors: { collegeId: ['Select an active college.'] },
    };
  }

  if (branchCheck.error) {
    if (process.env.NODE_ENV === 'development') {
      console.error('[BTech Corner validateAcademicSelection branch error]', {
        status: branchCheck.status,
        code: branchCheck.code ?? null,
        message: branchCheck.error,
      });
    }
    return {
      ok: false,
      status: branchCheck.status === 400 ? 400 : 500,
      error:
        process.env.NODE_ENV === 'development'
          ? `Branch lookup failed: ${branchCheck.error}`
          : 'Unable to verify selected branch right now. Please try again.',
      fieldErrors: { branchId: ['Unable to verify selected branch.'] },
    };
  }

  const branchRecord = branchCheck.data?.[0];
  if (
    !branchRecord ||
    branchRecord.college_id !== collegeRecord.id ||
    branchRecord.is_active !== true ||
    branchRecord.master_branches?.is_active === false
  ) {
    return {
      ok: false,
      status: 400,
      error: 'Selected branch is not available for this college.',
      fieldErrors: { branchId: ['Select an active branch offered at this college.'] },
    };
  }

  if (semesterCheck.error) {
    if (process.env.NODE_ENV === 'development') {
      console.error('[BTech Corner validateAcademicSelection semester error]', {
        status: semesterCheck.status,
        code: semesterCheck.code ?? null,
        message: semesterCheck.error,
      });
    }
    return {
      ok: false,
      status: semesterCheck.status === 400 ? 400 : 500,
      error:
        process.env.NODE_ENV === 'development'
          ? `Semester lookup failed: ${semesterCheck.error}`
          : 'Unable to verify selected semester right now. Please try again.',
      fieldErrors: { currentSemester: ['Unable to verify semester.'] },
    };
  }

  const semesterRecord = semesterCheck.data?.[0];
  if (!semesterRecord || semesterRecord.is_active !== true) {
    return {
      ok: false,
      status: 400,
      error: 'Selected semester is not active.',
      fieldErrors: { currentSemester: ['Select a valid active semester.'] },
    };
  }

  return {
    ok: true,
    collegeId: collegeRecord.id,
    branchId: branchRecord.id,
    semesterId: semesterRecord.id,
  };
}
