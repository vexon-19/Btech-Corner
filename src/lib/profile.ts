import type { AuthenticatedContext, DashboardResourceItem } from '@/types/auth';
import type { LibraryResourceItem } from '@/types/resources';
import { getMyUploadedResources } from '@/lib/resources';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getStudentDashboardData } from '@/lib/supabase/session';

interface DbBookmarkJoinedRow {
  resources: {
    id: string;
    title: string;
    description: string;
    subject_name: string;
    download_count: number;
    helpful_count: number;
    created_at: string;
    resource_categories: { name: string } | null;
    semesters: { label: string } | null;
  } | null;
}

export interface ProfileWorkspaceData {
  stats: {
    totalUploads: number;
    approvedUploads: number;
    pendingUploads: number;
    rejectedUploads: number;
    helpfulVotes: number;
    bookmarksCount: number;
  };
  uploads: LibraryResourceItem[];
  bookmarks: DashboardResourceItem[];
  recentlyViewed: DashboardResourceItem[];
  notifications: {
    id: string;
    title: string;
    body: string;
    linkHref: string | null;
    isRead: boolean;
    createdAt: string;
  }[];
  discussions: {
    id: string;
    title: string;
    body: string;
    replyCount: number;
    isCrossBranch: boolean;
    createdAt: string;
  }[];
}

export async function getProfileWorkspaceData(
  ctx: AuthenticatedContext,
): Promise<ProfileWorkspaceData> {
  const userId = encodeURIComponent(ctx.userId);

  const [uploads, dashboardData, allBookmarksRes] = await Promise.all([
    getMyUploadedResources(ctx),
    getStudentDashboardData(ctx),
    supabaseRestRequest<DbBookmarkJoinedRow[]>(
      `/bookmarks?user_id=eq.${userId}&order=created_at.desc&select=resources(id,title,description,subject_name,download_count,helpful_count,created_at,resource_categories(name),semesters(label))`,
      { accessToken: ctx.accessToken },
    ),
  ]);

  const approvedUploads = uploads.filter((u) => u.status === 'approved').length;
  const pendingUploads = uploads.filter((u) => u.status === 'pending_review').length;
  const rejectedUploads = uploads.filter((u) => u.status === 'rejected').length;
  const helpfulVotes = uploads
    .filter((u) => u.status === 'approved')
    .reduce((sum, item) => sum + (item.helpfulCount || 0), 0);

  const fullBookmarks: DashboardResourceItem[] = (allBookmarksRes.data ?? [])
    .map((entry) => entry.resources)
    .filter((res): res is NonNullable<DbBookmarkJoinedRow['resources']> => Boolean(res))
    .map((res) => ({
      id: res.id,
      title: res.title,
      description: res.description,
      subjectName: res.subject_name,
      categoryName: res.resource_categories?.name ?? 'Study Resource',
      semesterLabel: res.semesters?.label ?? '',
      downloadCount: res.download_count,
      helpfulCount: res.helpful_count,
      createdAt: res.created_at,
    }));

  const bookmarks = allBookmarksRes.error ? dashboardData.bookmarks : fullBookmarks;

  return {
    stats: {
      totalUploads: uploads.length,
      approvedUploads,
      pendingUploads,
      rejectedUploads,
      helpfulVotes,
      bookmarksCount: bookmarks.length,
    },
    uploads,
    bookmarks,
    recentlyViewed: dashboardData.recentlyViewed,
    notifications: dashboardData.notifications,
    discussions: dashboardData.discussions,
  };
}
