import { getVerifiedIdentityBadgeSets } from '@/lib/identity-badges';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getUserInitials } from '@/lib/utils';

export interface PublicCredentialItem {
  id: string;
  entryType: 'achievement' | 'certificate';
  title: string;
  issuer: string;
  issueDate: string | null;
  credentialUrl: string | null;
  description: string;
}

export interface PublicStudentProject {
  id: string;
  slug: string;
  title: string;
  category: string;
  status: string;
  technologies: string[];
  likesCount: number;
  viewsCount: number;
  createdAt: string;
}

export interface PublicStudentTeam {
  id: string;
  name: string;
  username: string;
  role: string;
  projectTitle: string;
}

export interface PublicStudentPost {
  id: string;
  title: string;
  body: string;
  postCategory: string;
  feedScope: string;
  likesCount: number;
  replyCount: number;
  createdAt: string;
}

export interface PublicStudentProfileData {
  id: string;
  fullName: string;
  username: string | null;
  initials: string;
  avatarUrl: string | null;
  coverImageUrl: string | null;
  bio: string;
  courseType: string;
  degreeName: string;
  departmentName: string;
  academicYear: number | null;
  graduationYear: number | null;
  country: string;
  stateName: string | null;
  cityName: string | null;
  skills: string[];
  interests: string[];
  role: string;
  isVerified: boolean;
  isVerifiedSuperAdmin: boolean;
  isVerifiedCollegeRep: boolean;
  verifiedMethod: string | null;
  followersCount: number;
  followingCount: number;
  isFollowedByViewer: boolean;
  isOwner: boolean;
  college: {
    id: string;
    name: string;
    shortName: string;
    city: string;
    state: string;
    logoUrl: string | null;
  } | null;
  branchLabel: string | null;
  semesterLabel: string | null;
  createdAt: string;
  credentials: PublicCredentialItem[];
  projects: PublicStudentProject[];
  teams: PublicStudentTeam[];
  posts: PublicStudentPost[];
}

interface DbProfilePublicRow {
  id: string;
  full_name: string;
  username?: string | null;
  avatar_url: string | null;
  cover_image_url?: string | null;
  bio: string;
  college_id: string;
  branch_id: string;
  semester_id: number;
  academic_year: number;
  course_type?: string;
  degree_name?: string;
  department_name?: string;
  graduation_year?: number | null;
  country?: string;
  state_name?: string | null;
  city_name?: string | null;
  skills?: string[] | null;
  interests?: string[] | null;
  role: string;
  show_college_publicly: boolean;
  show_branch_publicly: boolean;
  show_semester_publicly: boolean;
  is_verified?: boolean;
  verified_method?: string | null;
  followers_count?: number;
  following_count?: number;
  is_suspended: boolean;
  created_at: string;
  colleges: {
    id: string;
    name: string;
    short_name: string;
    city: string;
    state: string;
    logo_url?: string | null;
  } | null;
  branches: { name: string; short_name: string } | null;
  semesters: { label: string } | null;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getPublicStudentProfile(
  handleOrId: string,
  viewerUserId: string | null,
): Promise<PublicStudentProfileData | null> {
  const cleaned = handleOrId.trim().replace(/^@+/, '');
  if (!cleaned) return null;

  const isUuid = UUID_REGEX.test(cleaned);
  const filter = isUuid
    ? `id=eq.${encodeURIComponent(cleaned)}`
    : `username=ilike.${encodeURIComponent(cleaned.toLowerCase())}`;

  let res = await supabaseRestRequest<DbProfilePublicRow[]>(
    `/profiles?${filter}&limit=1&select=id,full_name,username,avatar_url,cover_image_url,bio,college_id,branch_id,semester_id,academic_year,course_type,degree_name,department_name,graduation_year,country,state_name,city_name,skills,interests,role,show_college_publicly,show_branch_publicly,show_semester_publicly,is_verified,verified_method,followers_count,following_count,is_suspended,created_at,colleges(id,name,short_name,city,state,logo_url),branches(name,short_name),semesters(label)`,
    { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
  );

  if (res.error && (res.code === '42703' || res.code === 'PGRST204')) {
    if (!isUuid) return null;
    res = await supabaseRestRequest<DbProfilePublicRow[]>(
      `/profiles?id=eq.${encodeURIComponent(cleaned)}&limit=1&select=id,full_name,avatar_url,bio,college_id,branch_id,semester_id,academic_year,role,show_college_publicly,show_branch_publicly,show_semester_publicly,is_suspended,created_at,colleges(id,name,short_name,city,state),branches(name,short_name),semesters(label)`,
      { useServiceRole: true },
    );
  }

  const row = res.data?.[0];
  if (!row || row.is_suspended) return null;

  const isOwner = Boolean(viewerUserId && viewerUserId === row.id);

  const [credentialsRes, projectsRes, teamsRes, postsRes, followRes] = await Promise.all([
    supabaseRestRequest<
      {
        id: string;
        entry_type: 'achievement' | 'certificate';
        title: string;
        issuer: string;
        issue_date: string | null;
        credential_url: string | null;
        description: string;
      }[]
    >(
      `/student_credentials?user_id=eq.${encodeURIComponent(row.id)}&order=issue_date.desc.nullslast,created_at.desc&limit=20&select=id,entry_type,title,issuer,issue_date,credential_url,description`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<
      {
        id: string;
        slug: string;
        title: string;
        category: string;
        project_status: string;
        technologies: string[] | null;
        likes_count: number;
        views_count: number;
        created_at: string;
      }[]
    >(
      `/projects?owner_id=eq.${encodeURIComponent(row.id)}&moderation_status=eq.published&order=created_at.desc&limit=12&select=id,slug,title,category,project_status,technologies,likes_count,views_count,created_at`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<
      {
        role: string;
        teams: {
          id: string;
          name: string;
          username: string;
          project_title: string;
          visibility: string;
          status: string;
        } | null;
      }[]
    >(
      `/team_members?user_id=eq.${encodeURIComponent(row.id)}&limit=12&select=role,teams(id,name,username,project_title,visibility,status)`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<
      {
        id: string;
        title: string;
        body: string;
        post_category?: string;
        feed_scope?: string;
        likes_count?: number;
        reply_count: number;
        created_at: string;
      }[]
    >(
      `/discussions?author_id=eq.${encodeURIComponent(row.id)}&is_hidden=eq.false&order=created_at.desc&limit=12&select=id,title,body,post_category,feed_scope,likes_count,reply_count,created_at`,
      { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
    ),
    viewerUserId && viewerUserId !== row.id
      ? supabaseRestRequest<{ id: string }[]>(
          `/student_follows?follower_id=eq.${encodeURIComponent(viewerUserId)}&following_id=eq.${encodeURIComponent(row.id)}&select=id&limit=1`,
          { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
        )
      : Promise.resolve({ data: [] as { id: string }[], error: null }),
  ]);

  let postsList = postsRes.data ?? [];
  if (postsRes.error && (postsRes.code === '42703' || postsRes.code === 'PGRST204')) {
    const legacyPosts = await supabaseRestRequest<
      { id: string; title: string; body: string; reply_count: number; created_at: string }[]
    >(
      `/discussions?author_id=eq.${encodeURIComponent(row.id)}&is_hidden=eq.false&order=created_at.desc&limit=12&select=id,title,body,reply_count,created_at`,
      { useServiceRole: true },
    );
    postsList = legacyPosts.data ?? [];
  }

  const { superAdminIds, repMap: repBadgeMap } = await getVerifiedIdentityBadgeSets([row.id]);

  return {
    id: row.id,
    fullName: row.full_name,
    username: row.username ?? null,
    initials: getUserInitials(row.full_name),
    avatarUrl: row.avatar_url,
    coverImageUrl: row.cover_image_url ?? null,
    bio: row.bio,
    courseType: row.course_type ?? 'B.Tech',
    degreeName: row.degree_name ?? 'Bachelor of Technology',
    departmentName: row.department_name || row.branches?.name || '',
    academicYear: row.show_semester_publicly || isOwner ? row.academic_year : null,
    graduationYear: row.graduation_year ?? null,
    country: row.country ?? 'India',
    stateName: row.state_name ?? row.colleges?.state ?? null,
    cityName: row.city_name ?? row.colleges?.city ?? null,
    skills: Array.isArray(row.skills) ? row.skills : [],
    interests: Array.isArray(row.interests) ? row.interests : [],
    role: isOwner ? row.role : 'student',
    isVerified: Boolean(row.is_verified),
    isVerifiedSuperAdmin: superAdminIds.has(row.id),
    isVerifiedCollegeRep: repBadgeMap.has(row.id),
    verifiedMethod: isOwner ? (row.verified_method ?? null) : null,
    followersCount: row.followers_count ?? 0,
    followingCount: row.following_count ?? 0,
    isFollowedByViewer: Boolean(followRes.data?.length),
    isOwner,
    college:
      (row.show_college_publicly || isOwner) && row.colleges
        ? {
            id: row.colleges.id,
            name: row.colleges.name,
            shortName: row.colleges.short_name,
            city: row.colleges.city,
            state: row.colleges.state,
            logoUrl: row.colleges.logo_url ?? null,
          }
        : null,
    branchLabel: (row.show_branch_publicly || isOwner) && row.branches ? row.branches.name : null,
    semesterLabel:
      (row.show_semester_publicly || isOwner) && row.semesters ? row.semesters.label : null,
    createdAt: row.created_at,
    credentials: (credentialsRes.data ?? []).map((c) => ({
      id: c.id,
      entryType: c.entry_type,
      title: c.title,
      issuer: c.issuer,
      issueDate: c.issue_date,
      credentialUrl: c.credential_url,
      description: c.description,
    })),
    projects: (projectsRes.data ?? []).map((p) => ({
      id: p.id,
      slug: p.slug,
      title: p.title,
      category: p.category,
      status: p.project_status,
      technologies: Array.isArray(p.technologies) ? p.technologies : [],
      likesCount: p.likes_count ?? 0,
      viewsCount: p.views_count ?? 0,
      createdAt: p.created_at,
    })),
    teams: (teamsRes.data ?? [])
      .filter((t) => t.teams && t.teams.status === 'active' && (isOwner || t.teams.visibility === 'public'))
      .map((t) => ({
        id: t.teams!.id,
        name: t.teams!.name,
        username: t.teams!.username,
        role: t.role,
        projectTitle: t.teams!.project_title,
      })),
    posts: postsList.map((d) => ({
      id: d.id,
      title: d.title,
      body: d.body,
      postCategory: d.post_category ?? 'general',
      feedScope: d.feed_scope ?? 'college',
      likesCount: d.likes_count ?? 0,
      replyCount: d.reply_count ?? 0,
      createdAt: d.created_at,
    })),
  };
}
