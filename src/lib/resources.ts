import { ACADEMIC_CATEGORIES } from '@/data/categories';
import { isStaffRole } from '@/lib/admin-auth';
import { getVerifiedIdentityBadgeSets } from '@/lib/identity-badges';
import { isSupabaseAdminConfigured, isSupabaseConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import type { AuthenticatedContext } from '@/types/auth';
import type {
  LibraryResourceItem,
  ResourceCategoryOption,
  ResourceDetailData,
  ResourceLibraryFilters,
  ResourceModerationStatus,
  ResourceReportItem,
} from '@/types/resources';

interface DbResourceJoinedRow {
  id: string;
  title: string;
  description: string;
  category_id: number;
  college_id: string;
  branch_id: string;
  semester_id: number;
  subject_name: string;
  unit_label: string | null;
  resource_type: string;
  academic_year: number;
  academic_session: string;
  tags: string[] | null;
  file_path: string;
  file_mime_type: string;
  file_size_bytes: number;
  cover_image_path: string | null;
  is_college_wide: boolean;
  requested_allow_download?: boolean;
  allow_download?: boolean;
  requested_show_identity?: boolean;
  show_identity?: boolean;
  permissions_overridden_at?: string | null;
  permissions_override_reason?: string | null;
  uploader_id: string | null;
  status: ResourceModerationStatus;
  moderation_notes: string | null;
  download_count: number;
  helpful_count: number;
  created_at: string;
  updated_at: string;
  resource_categories: { id: number; slug: string; name: string } | null;
  colleges: { id: string; name: string; short_name: string } | null;
  branches: { id: string; name: string; short_name: string } | null;
  semesters: { id: number; number: number; label: string } | null;
  profiles?: { full_name: string } | null;
}

type ViewerVisibilityMode = 'public' | 'owner' | 'staff';

const RESOURCE_SELECT_WITH_CONTROLS =
  'id,title,description,category_id,college_id,branch_id,semester_id,subject_name,unit_label,resource_type,academic_year,academic_session,tags,file_path,file_mime_type,file_size_bytes,cover_image_path,is_college_wide,requested_allow_download,allow_download,requested_show_identity,show_identity,permissions_overridden_at,permissions_override_reason,uploader_id,status,moderation_notes,download_count,helpful_count,created_at,updated_at,resource_categories(id,slug,name),colleges(id,name,short_name),branches(id,name,short_name),semesters(id,number,label),profiles!resources_uploader_id_fkey(full_name)';

const RESOURCE_SELECT_LEGACY =
  'id,title,description,category_id,college_id,branch_id,semester_id,subject_name,unit_label,resource_type,academic_year,academic_session,tags,file_path,file_mime_type,file_size_bytes,cover_image_path,is_college_wide,uploader_id,status,moderation_notes,download_count,helpful_count,created_at,updated_at,resource_categories(id,slug,name),colleges(id,name,short_name),branches(id,name,short_name),semesters(id,number,label),profiles!resources_uploader_id_fkey(full_name)';

const RESOURCE_SELECT_NO_PROFILE_JOIN =
  'id,title,description,category_id,college_id,branch_id,semester_id,subject_name,unit_label,resource_type,academic_year,academic_session,tags,file_path,file_mime_type,file_size_bytes,cover_image_path,is_college_wide,requested_allow_download,allow_download,requested_show_identity,show_identity,permissions_overridden_at,permissions_override_reason,uploader_id,status,moderation_notes,download_count,helpful_count,created_at,updated_at,resource_categories(id,slug,name),colleges(id,name,short_name),branches(id,name,short_name),semesters(id,number,label)';

const RESOURCE_SELECT_LEGACY_NO_PROFILE =
  'id,title,description,category_id,college_id,branch_id,semester_id,subject_name,unit_label,resource_type,academic_year,academic_session,tags,file_path,file_mime_type,file_size_bytes,cover_image_path,is_college_wide,uploader_id,status,moderation_notes,download_count,helpful_count,created_at,updated_at,resource_categories(id,slug,name),colleges(id,name,short_name),branches(id,name,short_name),semesters(id,number,label)';

export function escapePostgrestFilterText(raw: string): string {
  // Remove characters significant in PostgREST logical tree / pattern syntax
  return raw
    .trim()
    .replace(/[*(),{}\\"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function mapJoinedResource(
  row: DbResourceJoinedRow,
  mode: ViewerVisibilityMode = 'public',
): LibraryResourceItem {
  const effectiveShowIdentity = row.show_identity !== false;
  const effectiveAllowDownload = row.allow_download !== false;
  const requestedShowIdentity = row.requested_show_identity ?? effectiveShowIdentity;
  const requestedAllowDownload = row.requested_allow_download ?? effectiveAllowDownload;
  const canSeeRealIdentity = mode === 'staff' || mode === 'owner' || effectiveShowIdentity;

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    categoryId: row.category_id,
    categorySlug: row.resource_categories?.slug ?? 'other-study-materials',
    categoryName: row.resource_categories?.name ?? 'Study Material',
    collegeId: row.college_id,
    collegeName: row.colleges?.name ?? 'IPS Academy, Indore',
    collegeShortName: row.colleges?.short_name ?? 'IPS Academy, Indore',
    branchId: row.branch_id,
    branchName: row.branches?.name ?? 'Engineering',
    branchShortName: row.branches?.short_name ?? 'Engg',
    semesterId: row.semester_id,
    semesterNumber: row.semesters?.number ?? row.semester_id,
    semesterLabel: row.semesters?.label ?? `Semester ${row.semester_id}`,
    subjectName: row.subject_name,
    unitLabel: row.unit_label,
    resourceType: row.resource_type,
    academicYear: row.academic_year,
    academicSession: row.academic_session,
    tags: Array.isArray(row.tags) ? row.tags : [],
    fileMimeType: row.file_mime_type,
    fileSizeBytes: row.file_size_bytes,
    hasCoverImage: Boolean(row.cover_image_path),
    isCollegeWide: row.is_college_wide,
    allowDownload: effectiveAllowDownload,
    showIdentity: effectiveShowIdentity,
    ...(mode === 'owner' || mode === 'staff'
      ? {
          requestedAllowDownload,
          requestedShowIdentity,
          permissionsOverridden: Boolean(row.permissions_overridden_at),
          permissionsOverrideReason: row.permissions_override_reason ?? null,
        }
      : {}),
    uploaderId: canSeeRealIdentity ? row.uploader_id : null,
    contributorName: !row.uploader_id
      ? 'Anonymous Contributor'
      : effectiveShowIdentity
        ? row.profiles?.full_name ?? 'Verified Contributor'
        : mode === 'staff'
          ? `${row.profiles?.full_name ?? 'Student'} (Hidden publicly)`
          : 'Anonymous Contributor',
    status: row.status,
    moderationNotes: row.moderation_notes,
    downloadCount: row.download_count,
    helpfulCount: row.helpful_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function fetchJoinedResourcesSafe(
  queryWithoutSelect: string,
  options: {
    useServiceRole?: boolean;
    accessToken?: string;
    prefer?: string;
  } = {},
) {
  let res = await supabaseRestRequest<DbResourceJoinedRow[]>(
    `/resources?${queryWithoutSelect}&select=${RESOURCE_SELECT_WITH_CONTROLS}`,
    {
      ...options,
      expectedErrorCodes: ['42703', 'PGRST204', '42501'],
    },
  );

  // Fallback if 0010 columns are not applied yet
  if (res.error && (res.code === '42703' || res.code === 'PGRST204')) {
    res = await supabaseRestRequest<DbResourceJoinedRow[]>(
      `/resources?${queryWithoutSelect}&select=${RESOURCE_SELECT_LEGACY}`,
      {
        ...options,
        expectedErrorCodes: ['42501'],
      },
    );
  }

  // Fallback if caller lacks service role and anon cannot read embedded profiles table
  if (res.error && (res.code === '42501' || res.status === 401 || res.status === 403)) {
    res = await supabaseRestRequest<DbResourceJoinedRow[]>(
      `/resources?${queryWithoutSelect}&select=${RESOURCE_SELECT_NO_PROFILE_JOIN}`,
      {
        ...options,
        expectedErrorCodes: ['42703', 'PGRST204'],
      },
    );
    if (res.error && (res.code === '42703' || res.code === 'PGRST204')) {
      res = await supabaseRestRequest<DbResourceJoinedRow[]>(
        `/resources?${queryWithoutSelect}&select=${RESOURCE_SELECT_LEGACY_NO_PROFILE}`,
        options,
      );
    }
  }

  return res;
}

export async function getResourceCategories(): Promise<ResourceCategoryOption[]> {
  if (!isSupabaseConfigured()) {
    return ACADEMIC_CATEGORIES.map((c, idx) => ({
      id: idx + 1,
      slug: c.slug,
      name: c.name,
      description: c.description,
    }));
  }

  const res = await supabaseRestRequest<
    { id: number; slug: string; name: string; description: string }[]
  >('/resource_categories?order=display_order.asc&select=id,slug,name,description');

  if (res.error || !res.data?.length) {
    return ACADEMIC_CATEGORIES.map((c, idx) => ({
      id: idx + 1,
      slug: c.slug,
      name: c.name,
      description: c.description,
    }));
  }

  return res.data;
}

export interface PaginatedResourcesResult {
  items: LibraryResourceItem[];
  totalCount: number;
  limit: number;
  offset: number;
  hasMore: boolean;
  error: string | null;
}

export async function queryLibraryResourcesPaginated(
  viewerCtx: AuthenticatedContext | null,
  filters: Partial<ResourceLibraryFilters> & { limit?: number; offset?: number } = {},
): Promise<PaginatedResourcesResult> {
  const limit = Math.max(1, Math.min(filters.limit ?? 24, 60));
  const offset = Math.max(0, filters.offset ?? 0);

  if (!viewerCtx || !isSupabaseConfigured()) {
    return {
      items: [],
      totalCount: 0,
      limit,
      offset,
      hasMore: false,
      error: viewerCtx ? null : 'Authentication required.',
    };
  }

  const parts: string[] = ['status=eq.approved'];

  const isStaff = isStaffRole(viewerCtx.profile.role);
  const viewerBranchId = viewerCtx.branch.id || '';

  if (filters.collegeId) {
    parts.push(`college_id=eq.${encodeURIComponent(filters.collegeId)}`);
  }

  // Filter by affiliating university via indexed colleges.university_id lookup
  if (filters.universityId) {
    const univCollegesRes = await supabaseRestRequest<{ id: string }[]>(
      `/colleges?university_id=eq.${encodeURIComponent(filters.universityId)}&is_active=eq.true&select=id&limit=300`,
      { accessToken: viewerCtx.accessToken, expectedErrorCodes: ['42703', 'PGRST204'] },
    );
    const univCollegeIds = (univCollegesRes.data ?? []).map((c) => c.id);
    if (univCollegeIds.length === 0) {
      return {
        items: [],
        totalCount: 0,
        limit,
        offset,
        hasMore: false,
        error: null,
      };
    }
    if (filters.collegeId && !univCollegeIds.includes(filters.collegeId)) {
      return {
        items: [],
        totalCount: 0,
        limit,
        offset,
        hasMore: false,
        error: null,
      };
    }
    if (!filters.collegeId) {
      parts.push(`college_id=in.(${univCollegeIds.join(',')})`);
    }
  }

  // Branch visibility enforcement:
  // - Non-staff students always see ONLY their own branch OR resources marked All Branches (is_college_wide = true).
  // - If a student selects a different branch filter, only All-Branches resources tagged with that branch match.
  // - Staff (moderator/admin/super_admin) can inspect every branch.
  if (!isStaff) {
    if (filters.branchId && filters.branchId !== viewerBranchId) {
      parts.push(`branch_id=eq.${encodeURIComponent(filters.branchId)}`);
      parts.push('is_college_wide=eq.true');
    } else if (viewerBranchId) {
      parts.push(`or=(branch_id.eq.${encodeURIComponent(viewerBranchId)},is_college_wide.eq.true)`);
    } else {
      parts.push('is_college_wide=eq.true');
    }
  } else if (filters.branchId) {
    parts.push(`or=(branch_id.eq.${encodeURIComponent(filters.branchId)},is_college_wide.eq.true)`);
  }
  if (filters.semesterId) {
    parts.push(`semester_id=eq.${encodeURIComponent(filters.semesterId)}`);
  }
  if (filters.categoryId) {
    parts.push(`category_id=eq.${encodeURIComponent(filters.categoryId)}`);
  }
  if (filters.academicYear) {
    parts.push(`academic_year=eq.${encodeURIComponent(filters.academicYear)}`);
  }
  if (filters.resourceType) {
    parts.push(`resource_type=eq.${encodeURIComponent(filters.resourceType)}`);
  }
  if (filters.subject) {
    const cleanedSubj = escapePostgrestFilterText(filters.subject);
    if (cleanedSubj) {
      parts.push(`subject_name=ilike.*${encodeURIComponent(cleanedSubj)}*`);
    }
  }
  if (filters.dateWindow && filters.dateWindow !== 'all') {
    const days = filters.dateWindow === '7d' ? 7 : filters.dateWindow === '30d' ? 30 : 90;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    parts.push(`created_at=gte.${encodeURIComponent(since)}`);
  }
  if (filters.q) {
    const cleanedQ = escapePostgrestFilterText(filters.q);
    if (cleanedQ) {
      const encoded = encodeURIComponent(`*${cleanedQ}*`);
      const lowerQ = cleanedQ.toLowerCase();
      const orClauses = [
        `title.ilike.${encoded}`,
        `description.ilike.${encoded}`,
        `subject_name.ilike.${encoded}`,
        `unit_label.ilike.${encoded}`,
        `resource_type.ilike.${encoded}`,
      ];

      // Support exact/lowercase tag/keyword containment matching
      const tagToken = lowerQ.replace(/[^a-z0-9 _-]/g, '').trim();
      if (tagToken.length >= 2) {
        orClauses.push(`tags.cs.${encodeURIComponent(`{"${tagToken}"}`)}`);
      }

      // Match semester phrases like "sem 1", "semester 3", "sem-2"
      const semMatch = lowerQ.match(/\bsem(?:ester)?\s*[-:]?\s*(\d{1,2})\b/);
      if (semMatch) {
        const semNum = Number.parseInt(semMatch[1], 10);
        if (semNum >= 1 && semNum <= 8) {
          orClauses.push(`semester_id.eq.${semNum}`);
        }
      }

      // Parallel lookups for category, branch, and university/college names matching `q`
      const [cats, matchedBranchesRes, matchedUnivsRes, matchedCollegesRes] = await Promise.all([
        getResourceCategories(),
        supabaseRestRequest<{ id: string }[]>(
          `/branches?is_active=eq.true&or=(name.ilike.${encoded},short_name.ilike.${encoded},code.ilike.${encoded})&select=id&limit=200`,
          { accessToken: viewerCtx.accessToken, expectedErrorCodes: ['42703', 'PGRST204'] },
        ),
        supabaseRestRequest<{ id: string }[]>(
          `/universities?is_active=eq.true&or=(name.ilike.${encoded},short_name.ilike.${encoded})&select=id&limit=50`,
          { accessToken: viewerCtx.accessToken, expectedErrorCodes: ['42P01', 'PGRST205'] },
        ),
        supabaseRestRequest<{ id: string }[]>(
          `/colleges?is_active=eq.true&or=(name.ilike.${encoded},short_name.ilike.${encoded},code.ilike.${encoded})&select=id&limit=100`,
          { accessToken: viewerCtx.accessToken, expectedErrorCodes: ['42703', 'PGRST204'] },
        ),
      ]);

      const matchedCatIds = cats
        .filter((c) => c.name.toLowerCase().includes(lowerQ))
        .map((c) => c.id);
      if (matchedCatIds.length > 0) {
        orClauses.push(`category_id.in.(${matchedCatIds.join(',')})`);
      }

      const branchIds = (matchedBranchesRes.data ?? []).map((b) => b.id);
      if (branchIds.length > 0) {
        orClauses.push(`branch_id.in.(${branchIds.join(',')})`);
      }

      const collegeIdSet = new Set<string>((matchedCollegesRes.data ?? []).map((c) => c.id));
      const matchedUnivIds = (matchedUnivsRes.data ?? []).map((u) => u.id);
      if (matchedUnivIds.length > 0) {
        const univColsRes = await supabaseRestRequest<{ id: string }[]>(
          `/colleges?is_active=eq.true&university_id=in.(${matchedUnivIds.join(',')})&select=id&limit=300`,
          { accessToken: viewerCtx.accessToken, expectedErrorCodes: ['42703', 'PGRST204'] },
        );
        for (const c of univColsRes.data ?? []) {
          collegeIdSet.add(c.id);
        }
      }
      if (collegeIdSet.size > 0) {
        orClauses.push(`college_id.in.(${Array.from(collegeIdSet).join(',')})`);
      }

      parts.push(`or=(${orClauses.join(',')})`);
    }
  }

  const orderClause =
    filters.sort === 'downloads'
      ? 'order=download_count.desc,created_at.desc'
      : filters.sort === 'helpful'
        ? 'order=helpful_count.desc,created_at.desc'
        : filters.sort === 'oldest'
          ? 'order=created_at.asc'
          : 'order=created_at.desc';

  parts.push(orderClause);
  parts.push(`limit=${limit}`);
  parts.push(`offset=${offset}`);

  const useAdmin = isSupabaseAdminConfigured();
  const res = await fetchJoinedResourcesSafe(parts.join('&'), {
    useServiceRole: useAdmin,
    accessToken: !useAdmin ? viewerCtx.accessToken : undefined,
    prefer: 'count=exact',
  });

  if (res.error) {
    return {
      items: [],
      totalCount: 0,
      limit,
      offset,
      hasMore: false,
      error: res.error,
    };
  }

  const rawItems = (res.data ?? []).map((row) => mapJoinedResource(row, 'public'));
  const { superAdminIds, repMap } = await getVerifiedIdentityBadgeSets(
    rawItems.filter((i) => i.showIdentity && i.uploaderId).map((i) => i.uploaderId),
    viewerCtx.accessToken,
  );
  const items = rawItems.map((i) => ({
    ...i,
    uploaderIsVerifiedSuperAdmin: Boolean(
      i.showIdentity && i.uploaderId && superAdminIds.has(i.uploaderId),
    ),
    uploaderIsVerifiedRep: Boolean(i.showIdentity && i.uploaderId && repMap.has(i.uploaderId)),
  }));
  const totalCount =
    typeof res.count === 'number' && Number.isFinite(res.count)
      ? res.count
      : offset + items.length;

  return {
    items,
    totalCount,
    limit,
    offset,
    hasMore: offset + items.length < totalCount,
    error: null,
  };
}

export async function queryLibraryResources(
  viewerCtx: AuthenticatedContext | null,
  filters: Partial<ResourceLibraryFilters> = {},
): Promise<LibraryResourceItem[]> {
  const result = await queryLibraryResourcesPaginated(viewerCtx, {
    ...filters,
    limit: 60,
    offset: 0,
  });
  return result.items;
}

export async function getResourceRawPaths(id: string): Promise<{
  id: string;
  title: string;
  status: ResourceModerationStatus;
  uploaderId: string | null;
  collegeId: string;
  branchId: string;
  isCollegeWide: boolean;
  allowDownload: boolean;
  showIdentity: boolean;
  requestedAllowDownload: boolean;
  requestedShowIdentity: boolean;
  permissionsOverriddenAt: string | null;
  filePath: string;
  fileMimeType: string;
  fileSizeBytes: number;
  coverImagePath: string | null;
} | null> {
  if (!isSupabaseAdminConfigured()) return null;

  let res = await supabaseRestRequest<
    {
      id: string;
      title: string;
      status: ResourceModerationStatus;
      uploader_id: string | null;
      college_id: string;
      branch_id: string;
      is_college_wide: boolean;
      allow_download?: boolean;
      show_identity?: boolean;
      requested_allow_download?: boolean;
      requested_show_identity?: boolean;
      permissions_overridden_at?: string | null;
      file_path: string;
      file_mime_type: string;
      file_size_bytes?: number;
      cover_image_path: string | null;
    }[]
  >(
    `/resources?id=eq.${encodeURIComponent(id)}&select=id,title,status,uploader_id,college_id,branch_id,is_college_wide,allow_download,show_identity,requested_allow_download,requested_show_identity,permissions_overridden_at,file_path,file_mime_type,file_size_bytes,cover_image_path`,
    { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
  );

  if (res.error && (res.code === '42703' || res.code === 'PGRST204')) {
    res = await supabaseRestRequest<
      {
        id: string;
        title: string;
        status: ResourceModerationStatus;
        uploader_id: string | null;
        college_id: string;
        branch_id: string;
        is_college_wide: boolean;
        file_path: string;
        file_mime_type: string;
        file_size_bytes?: number;
        cover_image_path: string | null;
      }[]
    >(
      `/resources?id=eq.${encodeURIComponent(id)}&select=id,title,status,uploader_id,college_id,branch_id,is_college_wide,file_path,file_mime_type,file_size_bytes,cover_image_path`,
      { useServiceRole: true },
    );
  }

  const row = res.data?.[0];
  if (!row) return null;

  const allowDownload = row.allow_download !== false;
  const showIdentity = row.show_identity !== false;

  return {
    id: row.id,
    title: row.title,
    status: row.status,
    uploaderId: row.uploader_id,
    collegeId: row.college_id,
    branchId: row.branch_id,
    isCollegeWide: row.is_college_wide,
    allowDownload,
    showIdentity,
    requestedAllowDownload: row.requested_allow_download ?? allowDownload,
    requestedShowIdentity: row.requested_show_identity ?? showIdentity,
    permissionsOverriddenAt: row.permissions_overridden_at ?? null,
    filePath: row.file_path,
    fileMimeType: row.file_mime_type,
    fileSizeBytes: typeof row.file_size_bytes === 'number' && Number.isFinite(row.file_size_bytes) ? row.file_size_bytes : 0,
    coverImagePath: row.cover_image_path,
  };
}

export async function getResourceDetailById(
  id: string,
  viewerCtx: AuthenticatedContext | null,
): Promise<ResourceDetailData | null> {
  if (!viewerCtx || !isSupabaseConfigured()) return null;

  const useAdmin = isSupabaseAdminConfigured();
  const res = await fetchJoinedResourcesSafe(`id=eq.${encodeURIComponent(id)}`, {
    useServiceRole: useAdmin,
    accessToken: !useAdmin ? viewerCtx?.accessToken : undefined,
  });

  const row = res.data?.[0];
  if (!row) return null;

  const isOwner = Boolean(viewerCtx && row.uploader_id && viewerCtx.userId === row.uploader_id);
  const isModeratorOrAdmin = Boolean(viewerCtx && isStaffRole(viewerCtx.profile.role));

  if (row.status !== 'approved' && !isOwner && !isModeratorOrAdmin) {
    return null;
  }

  const canViewBranch =
    isOwner ||
    isModeratorOrAdmin ||
    row.is_college_wide === true ||
    (Boolean(viewerCtx.branch.id) && row.branch_id === viewerCtx.branch.id);

  if (!canViewBranch) {
    return null;
  }

  let hasBookmarked = false;
  let hasVoted = false;

  if (viewerCtx) {
    const [bmRes, voteRes] = await Promise.all([
      supabaseRestRequest<{ id: string }[]>(
        `/bookmarks?user_id=eq.${encodeURIComponent(viewerCtx.userId)}&resource_id=eq.${encodeURIComponent(id)}&select=id`,
        { accessToken: viewerCtx.accessToken },
      ),
      supabaseRestRequest<{ id: string }[]>(
        `/resource_votes?user_id=eq.${encodeURIComponent(viewerCtx.userId)}&resource_id=eq.${encodeURIComponent(id)}&select=id`,
        { accessToken: viewerCtx.accessToken },
      ),
    ]);

    hasBookmarked = Boolean(bmRes.data?.length);
    hasVoted = Boolean(voteRes.data?.length);

    if (row.status === 'approved') {
      await supabaseRestRequest('/recently_viewed_resources', {
        method: 'POST',
        accessToken: viewerCtx.accessToken,
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: {
          user_id: viewerCtx.userId,
          resource_id: id,
          viewed_at: new Date().toISOString(),
        },
      });
    }
  }

  const mode: ViewerVisibilityMode = isModeratorOrAdmin ? 'staff' : isOwner ? 'owner' : 'public';
  const mappedResource = mapJoinedResource(row, mode);
  const badgeSets =
    mappedResource.showIdentity && mappedResource.uploaderId
      ? await getVerifiedIdentityBadgeSets([mappedResource.uploaderId], viewerCtx.accessToken)
      : { superAdminIds: new Set<string>(), repMap: new Map<string, unknown>() };

  return {
    resource: {
      ...mappedResource,
      uploaderIsVerifiedSuperAdmin: Boolean(
        mappedResource.showIdentity &&
          mappedResource.uploaderId &&
          badgeSets.superAdminIds.has(mappedResource.uploaderId),
      ),
      uploaderIsVerifiedRep: Boolean(
        mappedResource.showIdentity &&
          mappedResource.uploaderId &&
          badgeSets.repMap.has(mappedResource.uploaderId),
      ),
    },
    viewerState: {
      isAuthenticated: Boolean(viewerCtx),
      isOwner,
      isModeratorOrAdmin,
      hasBookmarked,
      hasVoted,
    },
  };
}

export async function getRelatedResources(
  resource: Pick<LibraryResourceItem, 'id' | 'collegeId' | 'categoryId' | 'semesterId' | 'branchId'>,
  viewerCtx: AuthenticatedContext | null,
  limit = 4,
): Promise<LibraryResourceItem[]> {
  if (!viewerCtx || !isSupabaseConfigured()) return [];

  const primary = await queryLibraryResourcesPaginated(viewerCtx, {
    collegeId: resource.collegeId,
    categoryId: String(resource.categoryId),
    sort: 'downloads',
    limit: limit + 1,
    offset: 0,
  });

  const filtered = primary.items.filter((item) => item.id !== resource.id);
  if (filtered.length >= limit) {
    return filtered.slice(0, limit);
  }

  const fallback = await queryLibraryResourcesPaginated(viewerCtx, {
    collegeId: resource.collegeId,
    sort: 'latest',
    limit: limit + 2,
    offset: 0,
  });

  const seen = new Set(filtered.map((item) => item.id));
  seen.add(resource.id);
  const combined = [...filtered];
  for (const item of fallback.items) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      combined.push(item);
      if (combined.length >= limit) break;
    }
  }
  return combined;
}

export async function getMyUploadedResources(
  ctx: AuthenticatedContext,
): Promise<LibraryResourceItem[]> {
  if (!isSupabaseConfigured()) return [];

  const res = await fetchJoinedResourcesSafe(
    `uploader_id=eq.${encodeURIComponent(ctx.userId)}&order=created_at.desc`,
    { accessToken: ctx.accessToken },
  );

  return (res.data ?? []).map((row) => mapJoinedResource(row, 'owner'));
}

interface DbReportRow {
  id: string;
  resource_id: string;
  reporter_id: string;
  reason: string;
  details: string;
  status: 'open' | 'resolved' | 'dismissed';
  resolution_notes: string | null;
  created_at: string;
  resources: { title: string } | null;
  profiles: { full_name: string } | null;
}

export async function getModerationQueueData(
  statusFilter: ResourceModerationStatus | 'all' = 'pending_review',
): Promise<{
  resources: LibraryResourceItem[];
  reports: ResourceReportItem[];
}> {
  if (!isSupabaseAdminConfigured()) {
    return { resources: [], reports: [] };
  }

  const filterQuery =
    statusFilter === 'all' ? '' : `status=eq.${encodeURIComponent(statusFilter)}&`;

  const [resourcesRes, reportsRes] = await Promise.all([
    fetchJoinedResourcesSafe(`${filterQuery}order=created_at.desc&limit=80`, {
      useServiceRole: true,
    }),
    supabaseRestRequest<DbReportRow[]>(
      '/reports?order=created_at.desc&limit=60&select=id,resource_id,reporter_id,reason,details,status,resolution_notes,created_at,resources(title),profiles!reports_reporter_id_fkey(full_name)',
      { useServiceRole: true },
    ),
  ]);

  return {
    resources: (resourcesRes.data ?? []).map((row) => mapJoinedResource(row, 'staff')),
    reports: (reportsRes.data ?? []).map((r) => ({
      id: r.id,
      resourceId: r.resource_id,
      resourceTitle: r.resources?.title ?? 'Removed Resource',
      reporterId: r.reporter_id,
      reporterName: r.profiles?.full_name ?? 'Student',
      reason: r.reason,
      details: r.details,
      status: r.status,
      resolutionNotes: r.resolution_notes,
      createdAt: r.created_at,
    })),
  };
}
