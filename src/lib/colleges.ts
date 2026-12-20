import { getAcademicCatalog } from '@/lib/academics';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getUserInitials } from '@/lib/utils';

export interface CollegeDirectoryCard {
  id: string;
  code: string;
  name: string;
  shortName: string;
  city: string;
  state: string;
  country: string;
  collegeType: string;
  websiteUrl: string | null;
  logoUrl: string | null;
  description: string;
  studentCount: number;
  projectCount: number;
  postCount: number;
}

export interface CollegePageDetail extends CollegeDirectoryCard {
  departments: { id: string; code: string; name: string; shortName: string }[];
  events: {
    id: string;
    title: string;
    eventType: string;
    startDate: string;
    cityName: string;
    mode: string;
  }[];
  popularProjects: {
    id: string;
    title: string;
    category: string;
    likesCount: number;
    viewsCount: number;
    technologies: string[];
  }[];
  posts: {
    id: string;
    title: string;
    body: string;
    postCategory: string;
    authorName: string;
    authorUsername: string | null;
    replyCount: number;
    createdAt: string;
  }[];
  representatives: {
    userId: string;
    fullName: string;
    username: string | null;
    initials: string;
    avatarUrl: string | null;
    title: string;
    isVerified: boolean;
  }[];
}

export async function getCollegesDirectory(filters?: {
  state?: string;
  city?: string;
  type?: string;
  q?: string;
}): Promise<{
  colleges: CollegeDirectoryCard[];
  states: { code: string; name: string; isUt: boolean }[];
  citiesByState: Record<string, string[]>;
  source: 'supabase' | 'default-seed';
}> {
  const catalog = await getAcademicCatalog();

  const studentCounts = new Map<string, number>();
  const projectCounts = new Map<string, number>();
  const postCounts = new Map<string, number>();

  if (isSupabaseConfigured()) {
    const [profilesRes, projectsRes, postsRes] = await Promise.all([
      supabaseRestRequest<{ college_id: string }[]>(
        '/profiles?select=college_id&limit=5000',
        { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
      ),
      supabaseRestRequest<{ teams: { college_id: string | null } | null }[]>(
        '/projects?moderation_status=eq.published&select=teams(college_id)&limit=2000',
        { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
      ),
      supabaseRestRequest<{ college_id: string }[]>(
        '/discussions?is_hidden=eq.false&select=college_id&limit=3000',
        { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
      ),
    ]);

    for (const row of profilesRes.data ?? []) {
      if (row.college_id) {
        studentCounts.set(row.college_id, (studentCounts.get(row.college_id) ?? 0) + 1);
      }
    }
    for (const row of projectsRes.data ?? []) {
      const cid = row?.teams?.college_id;
      if (cid) {
        projectCounts.set(cid, (projectCounts.get(cid) ?? 0) + 1);
      }
    }
    for (const row of postsRes.data ?? []) {
      if (row.college_id) {
        postCounts.set(row.college_id, (postCounts.get(row.college_id) ?? 0) + 1);
      }
    }
  }

  let items: CollegeDirectoryCard[] = catalog.colleges.map((c) => ({
    id: c.id,
    code: c.code,
    name: c.name,
    shortName: c.shortName,
    city: c.city,
    state: c.state,
    country: c.country ?? 'India',
    collegeType: c.collegeType ?? 'Engineering Institute',
    websiteUrl: c.websiteUrl ?? null,
    logoUrl: c.logoUrl ?? null,
    description: c.description ?? '',
    studentCount: studentCounts.get(c.id) ?? 0,
    projectCount: projectCounts.get(c.id) ?? 0,
    postCount: postCounts.get(c.id) ?? 0,
  }));

  const stateF = (filters?.state ?? '').trim().toLowerCase();
  const cityF = (filters?.city ?? '').trim().toLowerCase();
  const typeF = (filters?.type ?? '').trim().toLowerCase();
  const qF = (filters?.q ?? '').trim().toLowerCase();

  if (stateF && stateF !== 'all') items = items.filter((c) => c.state.toLowerCase() === stateF);
  if (cityF && cityF !== 'all') items = items.filter((c) => c.city.toLowerCase() === cityF);
  if (typeF && typeF !== 'all') {
    items = items.filter((c) => c.collegeType.toLowerCase().includes(typeF));
  }
  if (qF) {
    items = items.filter(
      (c) =>
        c.name.toLowerCase().includes(qF) ||
        c.shortName.toLowerCase().includes(qF) ||
        c.city.toLowerCase().includes(qF) ||
        c.state.toLowerCase().includes(qF) ||
        c.code.toLowerCase().includes(qF),
    );
  }

  items.sort((a, b) => b.studentCount - a.studentCount || a.name.localeCompare(b.name));

  return {
    colleges: items,
    states: catalog.states ?? [],
    citiesByState: catalog.citiesByState ?? {},
    source: catalog.source,
  };
}

export async function getCollegePageDetail(collegeIdOrCode: string): Promise<CollegePageDetail | null> {
  const catalog = await getAcademicCatalog();
  const needle = decodeURIComponent(collegeIdOrCode).trim().toLowerCase();
  const college = catalog.colleges.find(
    (c) => c.id.toLowerCase() === needle || c.code.toLowerCase() === needle,
  );
  if (!college) return null;

  const departments = catalog.branches
    .filter((b) => b.collegeId === college.id)
    .map((b) => ({ id: b.id, code: b.code, name: b.name, shortName: b.shortName }));

  if (!isSupabaseConfigured()) {
    return {
      ...college,
      country: college.country ?? 'India',
      collegeType: college.collegeType ?? 'Engineering Institute',
      websiteUrl: college.websiteUrl ?? null,
      logoUrl: college.logoUrl ?? null,
      description: college.description ?? '',
      studentCount: 0,
      projectCount: 0,
      postCount: 0,
      departments,
      events: [],
      popularProjects: [],
      posts: [],
      representatives: [],
    };
  }

  const cidEnc = encodeURIComponent(college.id);
  const [studentsRes, postsRes, teamsRes, eventsRes, repsRes] = await Promise.all([
    supabaseRestRequest<{ id: string }[]>(
      `/profiles?college_id=eq.${cidEnc}&select=id&limit=5000`,
      { useServiceRole: true },
    ),
    supabaseRestRequest<
      {
        id: string;
        title: string;
        body: string;
        post_category?: string;
        reply_count: number;
        created_at: string;
        profiles: { full_name: string; username?: string | null } | null;
      }[]
    >(
      `/discussions?college_id=eq.${cidEnc}&is_hidden=eq.false&order=created_at.desc&limit=12&select=id,title,body,post_category,reply_count,created_at,profiles!discussions_author_id_fkey(full_name,username)`,
      { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204', 'PGRST200'] },
    ),
    supabaseRestRequest<{ id: string }[]>(
      `/teams?college_id=eq.${cidEnc}&status=eq.active&select=id&limit=200`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<
      {
        id: string;
        title: string;
        event_type: string;
        start_date: string;
        city_name: string;
        mode: string;
      }[]
    >(
      `/campus_events?college_id=eq.${cidEnc}&moderation_status=eq.approved&order=start_date.asc&limit=10&select=id,title,event_type,start_date,city_name,mode`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<
      {
        title: string;
        profiles: {
          id: string;
          full_name: string;
          username?: string | null;
          avatar_url: string | null;
          is_verified?: boolean;
        } | null;
      }[]
    >(
      `/college_representatives?college_id=eq.${cidEnc}&is_active=eq.true&select=title,profiles!college_representatives_user_id_fkey(id,full_name,username,avatar_url,is_verified)`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205', '42703', 'PGRST204'] },
    ),
  ]);

  let popularProjects: CollegePageDetail['popularProjects'] = [];
  const teamIds = (teamsRes.data ?? []).map((t) => t.id);
  if (teamIds.length > 0) {
    const pRes = await supabaseRestRequest<
      {
        id: string;
        title: string;
        category: string;
        likes_count: number;
        views_count: number;
        technologies: string[] | null;
      }[]
    >(
      `/projects?team_id=in.(${teamIds.map(encodeURIComponent).join(',')})&moderation_status=eq.published&order=likes_count.desc,views_count.desc&limit=8&select=id,title,category,likes_count,views_count,technologies`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    );
    popularProjects = (pRes.data ?? []).map((p) => ({
      id: p.id,
      title: p.title,
      category: p.category,
      likesCount: p.likes_count ?? 0,
      viewsCount: p.views_count ?? 0,
      technologies: Array.isArray(p.technologies) ? p.technologies : [],
    }));
  }

  let posts = postsRes.data ?? [];
  if (postsRes.error) {
    const fallbackPosts = await supabaseRestRequest<
      { id: string; title: string; body: string; reply_count: number; created_at: string }[]
    >(
      `/discussions?college_id=eq.${cidEnc}&is_hidden=eq.false&order=created_at.desc&limit=12&select=id,title,body,reply_count,created_at`,
      { useServiceRole: true },
    );
    posts = (fallbackPosts.data ?? []).map((r) => ({ ...r, profiles: null }));
  }

  // Only show verified students as official college representatives
  const representatives = (repsRes.data ?? [])
    .filter((r) => r.profiles && r.profiles.is_verified === true)
    .map((r) => ({
      userId: r.profiles!.id,
      fullName: r.profiles!.full_name,
      username: r.profiles!.username ?? null,
      initials: getUserInitials(r.profiles!.full_name),
      avatarUrl: r.profiles!.avatar_url,
      title: r.title,
      isVerified: true,
    }));

  return {
    id: college.id,
    code: college.code,
    name: college.name,
    shortName: college.shortName,
    city: college.city,
    state: college.state,
    country: college.country ?? 'India',
    collegeType: college.collegeType ?? 'Engineering Institute',
    websiteUrl: college.websiteUrl ?? null,
    logoUrl: college.logoUrl ?? null,
    description: college.description ?? '',
    studentCount: studentsRes.data?.length ?? 0,
    projectCount: popularProjects.length,
    postCount: posts.length,
    departments,
    events: (eventsRes.data ?? []).map((ev) => ({
      id: ev.id,
      title: ev.title,
      eventType: ev.event_type,
      startDate: ev.start_date,
      cityName: ev.city_name,
      mode: ev.mode,
    })),
    popularProjects,
    posts: posts.map((d) => ({
      id: d.id,
      title: d.title,
      body: d.body,
      postCategory: d.post_category ?? 'general',
      authorName: d.profiles?.full_name || 'Student',
      authorUsername: d.profiles?.username ?? null,
      replyCount: d.reply_count ?? 0,
      createdAt: d.created_at,
    })),
    representatives,
  };
}
