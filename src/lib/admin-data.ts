import { getEmailConfigurationState } from '@/lib/email';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { fetchAllSupabaseRows, supabaseRestRequest } from '@/lib/supabase/rest';
import { deduplicateBranches } from '@/lib/branch-utils';
import type {
  AdminAnalyticsBundle,
  AdminAnnouncementItem,
  AdminAuditLogItem,
  AdminBranchDistributionItem,
  AdminBugReportItem,
  AdminCommentListItem,
  AdminContributorMetricItem,
  AdminDateRange,
  AdminDiscussionListItem,
  AdminPopularSubjectItem,
  AdminReportListItem,
  AdminReportStatus,
  AdminResourceAccessLogItem,
  AdminResourceListItem,
  AdminSecurityBundle,
  AdminSecurityEventItem,
  AdminSemesterDistributionItem,
  AdminStudentDetailData,
  AdminStudentListItem,
  AdminTimeSeriesPoint,
  AdminTopResourceItem,
  BugReportCategory,
  BugReportSeverity,
  BugReportStatus,
  PlatformSettingsRecord,
  StaffMemberItem,
} from '@/types/admin';
import type { UserRole } from '@/types/auth';
import type { ResourceModerationStatus } from '@/types/resources';

interface RawProfileRow {
  id: string;
  full_name: string;
  avatar_url: string | null;
  bio: string | null;
  college_id: string;
  branch_id: string;
  semester_id: number;
  academic_year: number;
  role: UserRole;
  admin_username?: string | null;
  email_verified: boolean;
  is_suspended: boolean;
  suspension_reason?: string | null;
  suspended_at?: string | null;
  suspended_until?: string | null;
  created_at: string;
}

interface RawPrivateRow {
  user_id: string;
  email: string;
  enrollment_number: string;
}

interface RawResourceRow {
  id: string;
  title: string;
  description: string;
  category_id: number;
  college_id: string;
  branch_id: string;
  semester_id: number;
  subject_name: string;
  uploader_id: string | null;
  status: ResourceModerationStatus;
  moderation_notes: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  requested_allow_download?: boolean;
  allow_download?: boolean;
  requested_show_identity?: boolean;
  show_identity?: boolean;
  permissions_overridden_at?: string | null;
  permissions_override_reason?: string | null;
  is_college_wide?: boolean;
  download_count: number;
  helpful_count: number;
  file_sha256?: string | null;
  file_path: string;
  file_mime_type: string;
  created_at: string;
}

interface RawDownloadRow {
  id: string;
  resource_id: string;
  user_id: string | null;
  created_at: string;
}

interface RawDiscussionRow {
  id: string;
  college_id: string;
  branch_id: string | null;
  semester_id: number | null;
  author_id: string;
  post_kind?: string | null;
  subject_name?: string | null;
  title: string;
  body: string;
  is_cross_branch: boolean;
  is_pinned: boolean;
  is_hidden?: boolean;
  moderation_reason?: string | null;
  reply_count: number;
  created_at: string;
}

interface RawCommentRow {
  id: string;
  discussion_id: string;
  author_id: string;
  body: string;
  helpful_count: number;
  is_accepted: boolean;
  created_at: string;
}

interface RawVoteRow {
  user_id: string;
  created_at: string;
}

interface RawReportRow {
  id: string;
  target_type?: string | null;
  resource_id: string | null;
  target_discussion_id?: string | null;
  target_comment_id?: string | null;
  reporter_id: string;
  reason: string;
  details: string;
  evidence_notes?: string | null;
  status: string;
  assigned_to?: string | null;
  resolution_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

interface RawMasterBranchRow {
  id: string;
  code: string;
  name: string;
  short_name: string;
  default_semesters: number;
  is_active: boolean;
  display_order: number;
}

interface RawBranchRow {
  id: string;
  master_branch_id?: string | null;
  college_id: string;
  code: string;
  name: string;
  short_name: string;
  total_semesters: number;
  is_active: boolean;
}

interface RawSemesterRow {
  id: number;
  number: number;
  label: string;
  is_active: boolean;
}

interface RawCollegeRow {
  id: string;
  short_name: string;
  name: string;
}

interface RawCategoryRow {
  id: number;
  name: string;
}

interface RawAnnouncementRow {
  id: string;
  college_id: string;
  branch_id: string | null;
  semester_id: number | null;
  title: string;
  body: string;
  is_published: boolean;
  published_at: string;
  expires_at?: string | null;
  created_by: string;
  created_at: string;
}

interface RawAuditLogRow {
  id: string;
  actor_id: string | null;
  action: string;
  target_table: string;
  target_id: string | null;
  reason?: string | null;
  previous_value?: Record<string, unknown> | null;
  new_value?: Record<string, unknown> | null;
  request_id?: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

interface RawPlatformSettingsRow {
  allow_registrations: boolean;
  allow_cross_branch_discussions: boolean;
  require_resource_approval: boolean;
  max_upload_mb: number;
  platform_notice: string;
  email_alerts_enabled?: boolean;
  alert_on_bug_report?: boolean;
  alert_on_pending_resource?: boolean;
  alert_on_security_incident?: boolean;
  alert_on_account_suspension?: boolean;
  alert_on_unauthorized_access?: boolean;
  alert_on_platform_error?: boolean;
  updated_at: string | null;
}

interface RawBugReportRow {
  id: string;
  report_code: string;
  title: string;
  category: BugReportCategory;
  severity: BugReportSeverity;
  description: string;
  steps_to_reproduce: string | null;
  expected_behavior: string | null;
  actual_behavior: string | null;
  page_url: string | null;
  reporter_email: string | null;
  reporter_name: string | null;
  user_id: string | null;
  browser_info: string | null;
  attachment_path: string | null;
  attachment_name: string | null;
  attachment_mime: string | null;
  attachment_size: number | null;
  status: BugReportStatus;
  assigned_to: string | null;
  admin_notes: string | null;
  resolution_notes: string | null;
  email_delivery_status: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

interface RawSecurityEventRow {
  id: string;
  event_type: string;
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
  actor_user_id: string | null;
  actor_email: string | null;
  ip_hash: string | null;
  user_agent: string | null;
  resource_id: string | null;
  target_path: string | null;
  summary: string;
  metadata: Record<string, unknown> | null;
  email_alert_sent: boolean;
  created_at: string;
}

interface RawResourceAccessLogRow {
  id: string;
  resource_id: string;
  user_id: string | null;
  access_mode: 'preview' | 'download' | 'signed_url';
  outcome: 'allowed' | 'denied';
  reason_code: string | null;
  ip_hash: string | null;
  created_at: string;
}

function getRangeCutoff(range: AdminDateRange): number | null {
  const now = new Date();
  if (range === 'today') {
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return startOfDay.getTime();
  }
  if (range === '7d') return now.getTime() - 7 * 24 * 60 * 60 * 1000;
  if (range === '30d') return now.getTime() - 30 * 24 * 60 * 60 * 1000;
  if (range === '90d') return now.getTime() - 90 * 24 * 60 * 60 * 1000;
  return null;
}

function inRange(iso: string, cutoffMs: number | null): boolean {
  if (cutoffMs === null) return true;
  const ts = Date.parse(iso);
  return Number.isFinite(ts) && ts >= cutoffMs;
}

async function fetchProfilesSafe(): Promise<RawProfileRow[]> {
  let res = await supabaseRestRequest<RawProfileRow[]>(
    '/profiles?order=created_at.desc&limit=1000&select=id,full_name,avatar_url,bio,college_id,branch_id,semester_id,academic_year,role,admin_username,email_verified,is_suspended,suspension_reason,suspended_at,suspended_until,created_at',
    { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
  );
  if (res.error && (res.code === '42703' || res.code === 'PGRST204')) {
    res = await supabaseRestRequest<RawProfileRow[]>(
      '/profiles?order=created_at.desc&limit=1000&select=id,full_name,avatar_url,bio,college_id,branch_id,semester_id,academic_year,role,admin_username,email_verified,is_suspended,suspension_reason,suspended_at,created_at',
      { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
    );
  }
  if (res.error && (res.code === '42703' || res.code === 'PGRST204')) {
    res = await supabaseRestRequest<RawProfileRow[]>(
      '/profiles?order=created_at.desc&limit=1000&select=id,full_name,avatar_url,bio,college_id,branch_id,semester_id,academic_year,role,email_verified,is_suspended,created_at',
      { useServiceRole: true },
    );
  }
  return res.data ?? [];
}

async function fetchResourcesSafe(): Promise<RawResourceRow[]> {
  let res = await supabaseRestRequest<RawResourceRow[]>(
    '/resources?order=created_at.desc&limit=1000&select=id,title,description,category_id,college_id,branch_id,semester_id,subject_name,uploader_id,status,moderation_notes,reviewed_by,reviewed_at,requested_allow_download,allow_download,requested_show_identity,show_identity,permissions_overridden_at,permissions_override_reason,is_college_wide,download_count,helpful_count,file_sha256,file_path,file_mime_type,created_at',
    { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
  );
  if (res.error && (res.code === '42703' || res.code === 'PGRST204')) {
    res = await supabaseRestRequest<RawResourceRow[]>(
      '/resources?order=created_at.desc&limit=1000&select=id,title,description,category_id,college_id,branch_id,semester_id,subject_name,uploader_id,status,moderation_notes,reviewed_by,reviewed_at,is_college_wide,download_count,helpful_count,file_sha256,file_path,file_mime_type,created_at',
      { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
    );
  }
  if (res.error && (res.code === '42703' || res.code === 'PGRST204')) {
    res = await supabaseRestRequest<RawResourceRow[]>(
      '/resources?order=created_at.desc&limit=1000&select=id,title,description,category_id,college_id,branch_id,semester_id,subject_name,uploader_id,status,moderation_notes,download_count,helpful_count,file_path,file_mime_type,created_at',
      { useServiceRole: true },
    );
  }
  return res.data ?? [];
}

async function fetchDiscussionsSafe(): Promise<RawDiscussionRow[]> {
  let res = await supabaseRestRequest<RawDiscussionRow[]>(
    '/discussions?order=created_at.desc&limit=1000&select=id,college_id,branch_id,semester_id,author_id,post_kind,subject_name,title,body,is_cross_branch,is_pinned,is_hidden,moderation_reason,reply_count,created_at',
    { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
  );
  if (res.error && (res.code === '42703' || res.code === 'PGRST204')) {
    res = await supabaseRestRequest<RawDiscussionRow[]>(
      '/discussions?order=created_at.desc&limit=1000&select=id,college_id,branch_id,semester_id,author_id,title,body,is_cross_branch,is_pinned,reply_count,created_at',
      { useServiceRole: true },
    );
  }
  return res.data ?? [];
}

async function fetchCommentsSafe(): Promise<RawCommentRow[]> {
  const res = await supabaseRestRequest<RawCommentRow[]>(
    '/comments?order=created_at.desc&limit=1500&select=id,discussion_id,author_id,body,helpful_count,is_accepted,created_at',
    { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
  );
  return res.data ?? [];
}

async function fetchReportsSafe(): Promise<RawReportRow[]> {
  let res = await supabaseRestRequest<RawReportRow[]>(
    '/reports?order=created_at.desc&limit=500&select=id,target_type,resource_id,target_discussion_id,target_comment_id,reporter_id,reason,details,evidence_notes,status,assigned_to,resolution_notes,reviewed_by,reviewed_at,created_at',
    { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204', '42P01', 'PGRST205'] },
  );
  if (res.error && (res.code === '42703' || res.code === 'PGRST204')) {
    res = await supabaseRestRequest<RawReportRow[]>(
      '/reports?order=created_at.desc&limit=500&select=id,resource_id,reporter_id,reason,details,status,resolution_notes,reviewed_by,reviewed_at,created_at',
      { useServiceRole: true },
    );
  }
  return res.data ?? [];
}

function buildTimeSeries(
  range: AdminDateRange,
  students: RawProfileRow[],
  resources: RawResourceRow[],
  downloads: RawDownloadRow[],
  discussions: RawDiscussionRow[],
  comments: RawCommentRow[],
): AdminTimeSeriesPoint[] {
  const bucketMap = new Map<string, AdminTimeSeriesPoint>();
  const now = new Date();

  if (range === 'all') {
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = new Intl.DateTimeFormat('en-IN', { month: 'short', year: '2-digit' }).format(d);
      bucketMap.set(key, {
        bucket: key,
        label,
        registrations: 0,
        uploads: 0,
        downloads: 0,
        communityActivity: 0,
      });
    }
    const getKey = (iso: string) => iso.slice(0, 7);
    for (const p of students) {
      const entry = bucketMap.get(getKey(p.created_at));
      if (entry) entry.registrations += 1;
    }
    for (const r of resources) {
      const entry = bucketMap.get(getKey(r.created_at));
      if (entry) entry.uploads += 1;
    }
    for (const dl of downloads) {
      const entry = bucketMap.get(getKey(dl.created_at));
      if (entry) entry.downloads += 1;
    }
    for (const disc of discussions) {
      const entry = bucketMap.get(getKey(disc.created_at));
      if (entry) entry.communityActivity += 1;
    }
    for (const cm of comments) {
      const entry = bucketMap.get(getKey(cm.created_at));
      if (entry) entry.communityActivity += 1;
    }
    return Array.from(bucketMap.values());
  }

  const days = range === 'today' ? 1 : range === '7d' ? 7 : range === '30d' ? 14 : 18;
  const spanDays = range === 'today' ? 1 : range === '7d' ? 7 : range === '30d' ? 30 : 90;
  const stepDays = spanDays / days;

  for (let i = days - 1; i >= 0; i--) {
    const startMs = now.getTime() - (i + 1) * stepDays * 86400000;
    const endMs = now.getTime() - i * stepDays * 86400000;
    const d = new Date(endMs);
    const label =
      range === 'today'
        ? 'Today'
        : new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short' }).format(d);
    const key = `${i}`;
    const point: AdminTimeSeriesPoint = {
      bucket: key,
      label,
      registrations: 0,
      uploads: 0,
      downloads: 0,
      communityActivity: 0,
    };

    const effectiveStart =
      range === 'today' ? new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() : startMs;

    for (const p of students) {
      const ts = Date.parse(p.created_at);
      if (ts >= effectiveStart && ts <= endMs) point.registrations += 1;
    }
    for (const r of resources) {
      const ts = Date.parse(r.created_at);
      if (ts >= effectiveStart && ts <= endMs) point.uploads += 1;
    }
    for (const dl of downloads) {
      const ts = Date.parse(dl.created_at);
      if (ts >= effectiveStart && ts <= endMs) point.downloads += 1;
    }
    for (const disc of discussions) {
      const ts = Date.parse(disc.created_at);
      if (ts >= effectiveStart && ts <= endMs) point.communityActivity += 1;
    }
    for (const cm of comments) {
      const ts = Date.parse(cm.created_at);
      if (ts >= effectiveStart && ts <= endMs) point.communityActivity += 1;
    }

    bucketMap.set(key, point);
  }

  return Array.from(bucketMap.values());
}

export async function recordAdminAuditLog(params: {
  actorId: string | null;
  action: string;
  targetTable: string;
  targetId?: string | null;
  reason?: string | null;
  previousValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  requestId?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  if (!isSupabaseAdminConfigured()) return;

  const baseBody = {
    actor_id: params.actorId,
    action: params.action,
    target_table: params.targetTable,
    target_id: params.targetId ?? null,
    metadata: params.metadata ?? {},
  };

  let res = await supabaseRestRequest('/admin_audit_logs', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=minimal',
    expectedErrorCodes: ['42703', 'PGRST204'],
    body: {
      ...baseBody,
      reason: params.reason ?? null,
      previous_value: params.previousValue ?? null,
      new_value: params.newValue ?? null,
      request_id: params.requestId ?? null,
    },
  });

  if (res.error && (res.code === '42703' || res.code === 'PGRST204')) {
    res = await supabaseRestRequest('/admin_audit_logs', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=minimal',
      expectedErrorCodes: ['42703', 'PGRST204'],
      body: {
        ...baseBody,
        reason: params.reason ?? null,
      },
    });
  }

  if (res.error && (res.code === '42703' || res.code === 'PGRST204')) {
    await supabaseRestRequest('/admin_audit_logs', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=minimal',
      body: {
        ...baseBody,
        metadata: {
          ...(params.metadata ?? {}),
          ...(params.reason ? { reason: params.reason } : {}),
        },
      },
    });
  }
}

export async function getAdminAnalyticsData(
  range: AdminDateRange = '30d',
): Promise<AdminAnalyticsBundle> {
  if (!isSupabaseAdminConfigured()) {
    return {
      range,
      summary: {
        totalStudents: 0,
        newRegistrations: 0,
        activeStudents: 0,
        approvedResources: 0,
        pendingResources: 0,
        rejectedResources: 0,
        totalDiscussions: 0,
        totalReplies: 0,
        totalDownloads: 0,
        totalReports: 0,
        openReports: 0,
        totalBugReports: 0,
        openBugReports: 0,
        recentSecurityEvents: 0,
        criticalSecurityEvents: 0,
        suspendedAccounts: 0,
        totalBranches: 0,
        totalSemesters: 0,
      },
      series: [],
      branchDistribution: [],
      semesterDistribution: [],
      popularSubjects: [],
      topDownloadedResources: [],
      contributors: [],
      warnings: ['Supabase admin credentials are not configured on the server.'],
    };
  }

  const [
    profiles,
    resources,
    downloadsRes,
    discussions,
    comments,
    reports,
    collegesRes,
    branchesRes,
    semestersRes,
    votesRes,
    bugReportsRes,
    securityEventsRes,
  ] = await Promise.all([
    fetchProfilesSafe(),
    fetchResourcesSafe(),
    supabaseRestRequest<RawDownloadRow[]>(
      '/downloads?order=created_at.desc&limit=2000&select=id,resource_id,user_id,created_at',
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    fetchDiscussionsSafe(),
    fetchCommentsSafe(),
    fetchReportsSafe(),
    fetchAllSupabaseRows<RawCollegeRow>(
      '/colleges?select=id,short_name,name',
      { useServiceRole: true },
    ),
    fetchAllSupabaseRows<RawBranchRow>(
      '/branches?is_active=eq.true&order=display_order.asc&select=id,master_branch_id,college_id,code,name,short_name,total_semesters,is_active',
      { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
    ).then(async (res) => {
      if (res.error && (res.code === '42703' || res.code === 'PGRST204')) {
        return fetchAllSupabaseRows<RawBranchRow>(
          '/branches?is_active=eq.true&order=display_order.asc&select=id,college_id,code,name,short_name,total_semesters,is_active',
          { useServiceRole: true },
        );
      }
      return res;
    }),
    supabaseRestRequest<RawSemesterRow[]>(
      '/semesters?is_active=eq.true&order=number.asc&select=id,number,label,is_active',
      { useServiceRole: true },
    ),
    supabaseRestRequest<RawVoteRow[]>(
      '/resource_votes?limit=2000&select=user_id,created_at',
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<{ id: string; status: BugReportStatus; created_at: string }[]>(
      '/bug_reports?order=created_at.desc&limit=500&select=id,status,created_at',
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<{ id: string; severity: string; created_at: string }[]>(
      '/security_events?order=created_at.desc&limit=500&select=id,severity,created_at',
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
  ]);

  const warnings: string[] = [];
  if (collegesRes.error) {
    warnings.push(`Colleges lookup failed (${collegesRes.code ?? collegesRes.status}): ${collegesRes.error}`);
  }
  if (branchesRes.error) {
    warnings.push(`Branches lookup failed (${branchesRes.code ?? branchesRes.status}): ${branchesRes.error}`);
  }
  if (semestersRes.error) {
    warnings.push(`Semesters lookup failed (${semestersRes.code ?? semestersRes.status}): ${semestersRes.error}`);
  }
  if (downloadsRes.error) {
    warnings.push(`Downloads telemetry failed (${downloadsRes.code ?? downloadsRes.status}): ${downloadsRes.error}`);
  }
  if (votesRes.error) {
    warnings.push(`Helpful votes telemetry failed (${votesRes.code ?? votesRes.status}): ${votesRes.error}`);
  }
  if (bugReportsRes.error) {
    warnings.push(
      `Bug report analytics unavailable (${bugReportsRes.code ?? bugReportsRes.status}): ${bugReportsRes.error}`,
    );
  }
  if (securityEventsRes.error) {
    warnings.push(
      `Security events analytics unavailable (${securityEventsRes.code ?? securityEventsRes.status}): ${securityEventsRes.error}`,
    );
  }

  const bugReports = bugReportsRes.data ?? [];
  const securityEvents = securityEventsRes.data ?? [];

  const downloads = downloadsRes.data ?? [];
  const rawBranches = branchesRes.data ?? [];
  const semesters = semestersRes.data ?? [];
  const votes = votesRes.data ?? [];

  // Deduplicate strictly by branch UUID primary key (never merge same-named branches across colleges)
  const branchById = new Map<string, RawBranchRow>();
  for (const b of rawBranches) {
    if (b.id && !branchById.has(b.id)) {
      branchById.set(b.id, b);
    }
  }
  const branches = Array.from(branchById.values());

  const cutoff = getRangeCutoff(range);
  const studentsOnly = profiles.filter((p) => p.role === 'student');
  const filteredResources = resources.filter((r) => inRange(r.created_at, cutoff));
  const filteredDownloads = downloads.filter((d) => inRange(d.created_at, cutoff));
  const filteredDiscussions = discussions.filter((d) => inRange(d.created_at, cutoff));
  const filteredComments = comments.filter((c) => inRange(c.created_at, cutoff));
  const filteredReports = reports.filter((rp) => inRange(rp.created_at, cutoff));

  const studentIds = new Set(studentsOnly.map((s) => s.id));
  const activeStudentIds = new Set<string>();
  for (const r of filteredResources) if (r.uploader_id && studentIds.has(r.uploader_id)) activeStudentIds.add(r.uploader_id);
  for (const d of filteredDiscussions) if (studentIds.has(d.author_id)) activeStudentIds.add(d.author_id);
  for (const c of filteredComments) if (studentIds.has(c.author_id)) activeStudentIds.add(c.author_id);
  for (const dl of filteredDownloads) if (dl.user_id && studentIds.has(dl.user_id)) activeStudentIds.add(dl.user_id);
  for (const v of votes) if (inRange(v.created_at, cutoff) && studentIds.has(v.user_id)) activeStudentIds.add(v.user_id);

  const totalDownloadsAll =
    range === 'all'
      ? Math.max(
          downloads.length,
          resources.reduce((sum, r) => sum + (r.download_count || 0), 0),
        )
      : filteredDownloads.length;

  const branchNameMap = new Map(branches.map((b) => [b.id, b.name]));

  const masterMetaByBranchId = new Map<
    string,
    { key: string; name: string; shortName: string }
  >();
  for (const b of branches) {
    const key = b.master_branch_id || `${b.short_name || b.code || b.name}`.trim().toLowerCase();
    const cur = masterMetaByBranchId.get(key);
    if (!cur) {
      masterMetaByBranchId.set(key, {
        key,
        name: b.name,
        shortName: b.short_name || b.code || b.name,
      });
    } else if (b.name.length > cur.name.length) {
      cur.name = b.name;
    }
  }

  const branchKeyByUuid = new Map<string, string>();
  for (const b of branches) {
    branchKeyByUuid.set(
      b.id,
      b.master_branch_id || `${b.short_name || b.code || b.name}`.trim().toLowerCase(),
    );
  }

  const studentsByMaster = new Map<string, Set<string>>();
  for (const s of studentsOnly) {
    if (!s.branch_id) continue;
    const mk = branchKeyByUuid.get(s.branch_id) ?? s.branch_id;
    let bucket = studentsByMaster.get(mk);
    if (!bucket) {
      bucket = new Set<string>();
      studentsByMaster.set(mk, bucket);
    }
    bucket.add(s.id);
  }

  const resourcesByMaster = new Map<string, Set<string>>();
  for (const r of filteredResources) {
    if (!r.branch_id) continue;
    const mk = branchKeyByUuid.get(r.branch_id) ?? r.branch_id;
    let bucket = resourcesByMaster.get(mk);
    if (!bucket) {
      bucket = new Set<string>();
      resourcesByMaster.set(mk, bucket);
    }
    bucket.add(r.id);
  }

  const discussionsByMaster = new Map<string, Set<string>>();
  for (const d of filteredDiscussions) {
    if (!d.branch_id) continue;
    const mk = branchKeyByUuid.get(d.branch_id) ?? d.branch_id;
    let bucket = discussionsByMaster.get(mk);
    if (!bucket) {
      bucket = new Set<string>();
      discussionsByMaster.set(mk, bucket);
    }
    bucket.add(d.id);
  }

  const branchDistribution: AdminBranchDistributionItem[] = Array.from(
    masterMetaByBranchId.values(),
  )
    .map((m) => ({
      branchId: m.key,
      branchName: m.name,
      branchShortName: m.shortName,
      collegeShortName: 'All colleges',
      studentsCount: studentsByMaster.get(m.key)?.size ?? 0,
      resourcesCount: resourcesByMaster.get(m.key)?.size ?? 0,
      discussionsCount: discussionsByMaster.get(m.key)?.size ?? 0,
    }))
    .sort((a, b) => {
      const scoreA = a.studentsCount + a.resourcesCount + a.discussionsCount;
      const scoreB = b.studentsCount + b.resourcesCount + b.discussionsCount;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return a.branchName.localeCompare(b.branchName);
    });

  const semesterDistribution: AdminSemesterDistributionItem[] = semesters.map((s) => ({
    semesterId: s.id,
    semesterLabel: s.label,
    studentsCount: studentsOnly.filter((p) => p.semester_id === s.id).length,
    resourcesCount: filteredResources.filter((r) => r.semester_id === s.id).length,
  }));

  const subjectTotals = new Map<string, { resourceCount: number; downloadCount: number }>();
  for (const r of filteredResources) {
    if (r.status !== 'approved') continue;
    const key = (r.subject_name || 'General Engineering').trim();
    const prev = subjectTotals.get(key) ?? { resourceCount: 0, downloadCount: 0 };
    prev.resourceCount += 1;
    prev.downloadCount += r.download_count || 0;
    subjectTotals.set(key, prev);
  }
  const popularSubjects: AdminPopularSubjectItem[] = Array.from(subjectTotals.entries())
    .map(([subjectName, stats]) => ({ subjectName, ...stats }))
    .sort((a, b) => b.downloadCount - a.downloadCount || b.resourceCount - a.resourceCount)
    .slice(0, 8);

  const topDownloadedResources: AdminTopResourceItem[] = resources
    .filter((r) => r.status === 'approved')
    .sort((a, b) => (b.download_count || 0) - (a.download_count || 0))
    .slice(0, 8)
    .map((r) => ({
      id: r.id,
      title: r.title,
      subjectName: r.subject_name,
      branchName: branchNameMap.get(r.branch_id) ?? 'Branch',
      downloadCount: r.download_count || 0,
      helpfulCount: r.helpful_count || 0,
    }));

  const contribMap = new Map<string, AdminContributorMetricItem>();
  for (const p of profiles) {
    contribMap.set(p.id, {
      userId: p.id,
      fullName: p.full_name,
      avatarUrl: p.avatar_url ?? null,
      branchName: branchNameMap.get(p.branch_id) ?? 'Branch',
      totalUploads: 0,
      approvedUploads: 0,
      downloads: 0,
      helpfulVotes: 0,
      communityPosts: 0,
    });
  }
  for (const r of resources) {
    if (!r.uploader_id) continue;
    const entry = contribMap.get(r.uploader_id);
    if (!entry) continue;
    entry.totalUploads += 1;
    if (r.status === 'approved') {
      entry.approvedUploads += 1;
      entry.downloads += r.download_count || 0;
      entry.helpfulVotes += r.helpful_count || 0;
    }
  }
  for (const d of discussions) {
    const entry = contribMap.get(d.author_id);
    if (entry) entry.communityPosts += 1;
  }
  for (const c of comments) {
    const entry = contribMap.get(c.author_id);
    if (entry) {
      entry.communityPosts += 1;
      entry.helpfulVotes += c.helpful_count || 0;
    }
  }

  const contributors = Array.from(contribMap.values())
    .filter((c) => c.totalUploads > 0 || c.communityPosts > 0)
    .sort(
      (a, b) =>
        b.approvedUploads - a.approvedUploads ||
        b.helpfulVotes - a.helpfulVotes ||
        b.downloads - a.downloads,
    );

  return {
    range,
    summary: {
      totalStudents: studentsOnly.length,
      newRegistrations: studentsOnly.filter((s) => inRange(s.created_at, cutoff)).length,
      activeStudents: activeStudentIds.size,
      approvedResources: filteredResources.filter((r) => r.status === 'approved').length,
      pendingResources: filteredResources.filter((r) => r.status === 'pending_review').length,
      rejectedResources: filteredResources.filter((r) => r.status === 'rejected').length,
      totalDiscussions: filteredDiscussions.length,
      totalReplies: filteredComments.length,
      totalDownloads: totalDownloadsAll,
      totalReports: filteredReports.length,
      openReports: filteredReports.filter(
        (rp) => rp.status === 'open' || rp.status === 'pending' || rp.status === 'under_review',
      ).length,
      totalBugReports: bugReports.filter((b) => inRange(b.created_at, cutoff)).length,
      openBugReports: bugReports.filter(
        (b) => b.status === 'new' || b.status === 'under_review' || b.status === 'in_progress',
      ).length,
      recentSecurityEvents: securityEvents.filter((s) => inRange(s.created_at, cutoff)).length,
      criticalSecurityEvents: securityEvents.filter(
        (s) =>
          inRange(s.created_at, cutoff) &&
          (s.severity === 'high' || s.severity === 'critical'),
      ).length,
      suspendedAccounts: profiles.filter((p) => p.is_suspended).length,
      totalBranches: branchDistribution.length || deduplicateBranches(
        branches.map((b) => ({
          id: b.id,
          name: b.name,
          shortName: b.short_name || b.name,
          collegeId: b.college_id,
        })),
      ).length,
      totalBranchMappings: branches.length,
      totalSemesters: semesters.length,
    },
    series: buildTimeSeries(range, studentsOnly, resources, downloads, discussions, comments),
    branchDistribution,
    semesterDistribution,
    popularSubjects,
    topDownloadedResources,
    contributors,
    warnings: warnings.length > 0 ? warnings : undefined,
  };
}

export async function getAdminStudentsList(): Promise<AdminStudentListItem[]> {
  if (!isSupabaseAdminConfigured()) return [];

  const [profiles, privRes, repsRes, resources, discussions, comments, collegesRes, branchesRes, semestersRes] =
    await Promise.all([
      fetchProfilesSafe(),
      supabaseRestRequest<RawPrivateRow[]>(
        '/student_private_details?select=user_id,email,enrollment_number',
        { useServiceRole: true },
      ),
      supabaseRestRequest<{ user_id: string }[]>(
        '/college_representatives?is_active=eq.true&select=user_id',
        { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
      ),
      fetchResourcesSafe(),
      fetchDiscussionsSafe(),
      fetchCommentsSafe(),
      fetchAllSupabaseRows<RawCollegeRow>('/colleges?select=id,short_name', { useServiceRole: true }),
      fetchAllSupabaseRows<RawBranchRow>('/branches?select=id,name', { useServiceRole: true }),
      supabaseRestRequest<RawSemesterRow[]>('/semesters?select=id,label', { useServiceRole: true }),
    ]);

  const privMap = new Map((privRes.data ?? []).map((p) => [p.user_id, p]));
  const activeRepIds = new Set((repsRes.data ?? []).map((r) => r.user_id));
  const collegeMap = new Map((collegesRes.data ?? []).map((c) => [c.id, c.short_name]));
  const branchMap = new Map((branchesRes.data ?? []).map((b) => [b.id, b.name]));
  const semMap = new Map((semestersRes.data ?? []).map((s) => [s.id, s.label]));

  const uploadTotals = new Map<string, { total: number; approved: number }>();
  for (const r of resources) {
    if (!r.uploader_id) continue;
    const prev = uploadTotals.get(r.uploader_id) ?? { total: 0, approved: 0 };
    prev.total += 1;
    if (r.status === 'approved') prev.approved += 1;
    uploadTotals.set(r.uploader_id, prev);
  }
  const discTotals = new Map<string, number>();
  for (const d of discussions) discTotals.set(d.author_id, (discTotals.get(d.author_id) ?? 0) + 1);
  const replyTotals = new Map<string, number>();
  for (const c of comments) replyTotals.set(c.author_id, (replyTotals.get(c.author_id) ?? 0) + 1);

  return profiles.map((p) => {
    const up = uploadTotals.get(p.id) ?? { total: 0, approved: 0 };
    const priv = privMap.get(p.id);
    return {
      id: p.id,
      fullName: p.full_name,
      email: priv?.email ?? null,
      avatarUrl: p.avatar_url ?? null,
      role: p.role,
      isCollegeRep: activeRepIds.has(p.id),
      adminUsername: p.admin_username ?? null,
      collegeShortName: collegeMap.get(p.college_id) ?? 'Campus',
      branchId: p.branch_id,
      branchName: branchMap.get(p.branch_id) ?? 'Branch',
      semesterId: p.semester_id,
      semesterLabel: semMap.get(p.semester_id) ?? `Semester ${p.semester_id}`,
      academicYear: p.academic_year,
      emailVerified: p.email_verified,
      isSuspended: p.is_suspended,
      suspensionReason: p.suspension_reason ?? null,
      suspendedAt: p.suspended_at ?? null,
      suspendedUntil: p.suspended_until ?? null,
      enrollmentNumber: priv?.enrollment_number ?? null,
      uploadedCount: up.total,
      approvedCount: up.approved,
      discussionCount: discTotals.get(p.id) ?? 0,
      replyCount: replyTotals.get(p.id) ?? 0,
      createdAt: p.created_at,
    };
  });
}

export async function getAdminStudentDetail(
  userId: string,
): Promise<AdminStudentDetailData | null> {
  if (!isSupabaseAdminConfigured()) return null;

  const uid = encodeURIComponent(userId);
  let profileRes = await supabaseRestRequest<RawProfileRow[]>(
    `/profiles?id=eq.${uid}&select=id,full_name,avatar_url,bio,college_id,branch_id,semester_id,academic_year,role,admin_username,email_verified,is_suspended,suspension_reason,suspended_at,suspended_until,created_at&limit=1`,
    { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
  );
  if (profileRes.error && (profileRes.code === '42703' || profileRes.code === 'PGRST204')) {
    profileRes = await supabaseRestRequest<RawProfileRow[]>(
      `/profiles?id=eq.${uid}&select=id,full_name,avatar_url,bio,college_id,branch_id,semester_id,academic_year,role,email_verified,is_suspended,created_at&limit=1`,
      { useServiceRole: true },
    );
  }
  const p = profileRes.data?.[0];
  if (!p) return null;

  const [
    privRes,
    repRes,
    colRes,
    brRes,
    semRes,
    resRows,
    discRows,
    commentsRes,
    logsRes,
  ] = await Promise.all([
    supabaseRestRequest<{ email: string; enrollment_number: string | null }[]>(
      `/student_private_details?user_id=eq.${uid}&select=email,enrollment_number&limit=1`,
      { useServiceRole: true },
    ),
    supabaseRestRequest<{ id: string }[]>(
      `/college_representatives?user_id=eq.${uid}&is_active=eq.true&select=id&limit=1`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<RawCollegeRow[]>(
      `/colleges?id=eq.${encodeURIComponent(p.college_id)}&select=id,short_name&limit=1`,
      { useServiceRole: true },
    ),
    supabaseRestRequest<RawBranchRow[]>(
      `/branches?id=eq.${encodeURIComponent(p.branch_id)}&select=id,name&limit=1`,
      { useServiceRole: true },
    ),
    supabaseRestRequest<RawSemesterRow[]>(
      `/semesters?id=eq.${p.semester_id}&select=id,label&limit=1`,
      { useServiceRole: true },
    ),
    supabaseRestRequest<RawResourceRow[]>(
      `/resources?uploader_id=eq.${uid}&order=created_at.desc&limit=100&select=id,title,subject_name,status,download_count,helpful_count,created_at`,
      { useServiceRole: true },
    ),
    supabaseRestRequest<RawDiscussionRow[]>(
      `/discussions?author_id=eq.${uid}&order=created_at.desc&limit=100&select=id,title,post_kind,reply_count,is_hidden,created_at`,
      { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
    ),
    supabaseRestRequest<{ id: string }[]>(
      `/comments?author_id=eq.${uid}&select=id&limit=1000`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    getAdminAuditLogsData(80),
  ]);

  const resources = resRows.data ?? [];
  const discussions = discRows.data ?? [];
  const priv = privRes.data?.[0];

  const student: AdminStudentListItem = {
    id: p.id,
    fullName: p.full_name,
    email: priv?.email ?? null,
    avatarUrl: p.avatar_url ?? null,
    role: p.role,
    isCollegeRep: Boolean(repRes.data?.length),
    adminUsername: p.admin_username ?? null,
    collegeShortName: colRes.data?.[0]?.short_name ?? 'Campus',
    branchId: p.branch_id,
    branchName: brRes.data?.[0]?.name ?? 'Branch',
    semesterId: p.semester_id,
    semesterLabel: semRes.data?.[0]?.label ?? `Semester ${p.semester_id}`,
    academicYear: p.academic_year,
    emailVerified: p.email_verified,
    isSuspended: p.is_suspended,
    suspensionReason: p.suspension_reason ?? null,
    suspendedAt: p.suspended_at ?? null,
    suspendedUntil: p.suspended_until ?? null,
    enrollmentNumber: priv?.enrollment_number ?? null,
    uploadedCount: resources.length,
    approvedCount: resources.filter((r) => r.status === 'approved').length,
    discussionCount: discussions.length,
    replyCount: commentsRes.data?.length ?? 0,
    createdAt: p.created_at,
  };

  return {
    student,
    bio: p.bio ?? '',
    email: priv?.email ?? null,
    resources: resources.map((r) => ({
      id: r.id,
      title: r.title,
      subjectName: r.subject_name,
      status: r.status,
      downloadCount: r.download_count || 0,
      helpfulCount: r.helpful_count || 0,
      createdAt: r.created_at,
    })),
    discussions: discussions.map((d) => ({
      id: d.id,
      title: d.title,
      postKind: d.post_kind ?? 'discussion',
      replyCount: d.reply_count || 0,
      isHidden: Boolean(d.is_hidden),
      createdAt: d.created_at,
    })),
    moderationHistory: logsRes.filter((l) => l.targetId === userId),
  };
}

export async function getAdminResourcesList(): Promise<AdminResourceListItem[]> {
  if (!isSupabaseAdminConfigured()) return [];

  const [resources, profiles, catsRes, collegesRes, branchesRes, semRes, reports] =
    await Promise.all([
      fetchResourcesSafe(),
      fetchProfilesSafe(),
      supabaseRestRequest<RawCategoryRow[]>('/resource_categories?select=id,name', { useServiceRole: true }),
      fetchAllSupabaseRows<RawCollegeRow>('/colleges?select=id,short_name', { useServiceRole: true }),
      fetchAllSupabaseRows<RawBranchRow & { short_name?: string }>(
        '/branches?select=id,name,short_name',
        { useServiceRole: true },
      ),
      supabaseRestRequest<RawSemesterRow[]>('/semesters?select=id,label', { useServiceRole: true }),
      fetchReportsSafe(),
    ]);

  const profMap = new Map(profiles.map((p) => [p.id, p.full_name]));
  const catMap = new Map((catsRes.data ?? []).map((c) => [c.id, c.name]));
  const colMap = new Map((collegesRes.data ?? []).map((c) => [c.id, c.short_name]));
  const brMap = new Map((branchesRes.data ?? []).map((b) => [b.id, b.name]));
  const brShortMap = new Map(
    (branchesRes.data ?? []).map((b) => [b.id, b.short_name || b.name]),
  );
  const semMap = new Map((semRes.data ?? []).map((s) => [s.id, s.label]));

  const reportCountMap = new Map<string, number>();
  for (const rp of reports) {
    if (rp.resource_id) {
      reportCountMap.set(rp.resource_id, (reportCountMap.get(rp.resource_id) ?? 0) + 1);
    }
  }

  const shaCounts = new Map<string, number>();
  for (const r of resources) {
    if (r.file_sha256) {
      shaCounts.set(r.file_sha256, (shaCounts.get(r.file_sha256) ?? 0) + 1);
    }
  }

  return resources.map((r) => {
    const effectiveAllowDownload = r.allow_download !== false;
    const effectiveShowIdentity = r.show_identity !== false;
    return {
      id: r.id,
      title: r.title,
      description: r.description,
      categoryName: catMap.get(r.category_id) ?? 'Material',
      collegeShortName: colMap.get(r.college_id) ?? 'Campus',
      branchId: r.branch_id,
      branchName: brMap.get(r.branch_id) ?? 'Branch',
      branchShortName: brShortMap.get(r.branch_id) ?? brMap.get(r.branch_id) ?? 'Branch',
      isCollegeWide: Boolean(r.is_college_wide),
      semesterLabel: semMap.get(r.semester_id) ?? `Sem ${r.semester_id}`,
      subjectName: r.subject_name,
      uploaderId: r.uploader_id ?? '',
      uploaderName: r.uploader_id ? (profMap.get(r.uploader_id) ?? 'Student') : 'Deleted Account (Anonymous)',
      status: r.status,
      moderationNotes: r.moderation_notes,
      requestedAllowDownload: r.requested_allow_download ?? effectiveAllowDownload,
      allowDownload: effectiveAllowDownload,
      requestedShowIdentity: r.requested_show_identity ?? effectiveShowIdentity,
      showIdentity: effectiveShowIdentity,
      permissionsOverriddenAt: r.permissions_overridden_at ?? null,
      permissionsOverrideReason: r.permissions_override_reason ?? null,
      reviewedByName: r.reviewed_by ? profMap.get(r.reviewed_by) ?? 'Staff' : null,
      reviewedAt: r.reviewed_at ?? null,
      downloadCount: r.download_count || 0,
      helpfulCount: r.helpful_count || 0,
      reportCount: reportCountMap.get(r.id) ?? 0,
      duplicateGroupCount: r.file_sha256 ? (shaCounts.get(r.file_sha256) ?? 1) : 1,
      fileSha256: r.file_sha256 ?? null,
      filePath: r.file_path,
      fileMimeType: r.file_mime_type,
      createdAt: r.created_at,
    };
  });
}

export async function getAdminCommunityData(): Promise<{
  discussions: AdminDiscussionListItem[];
  comments: AdminCommentListItem[];
}> {
  if (!isSupabaseAdminConfigured()) return { discussions: [], comments: [] };

  const [discussions, comments, profiles, branchesRes, semRes] = await Promise.all([
    fetchDiscussionsSafe(),
    fetchCommentsSafe(),
    fetchProfilesSafe(),
    supabaseRestRequest<RawBranchRow[]>('/branches?select=id,name', { useServiceRole: true }),
    supabaseRestRequest<RawSemesterRow[]>('/semesters?select=id,label', { useServiceRole: true }),
  ]);

  const profMap = new Map(profiles.map((p) => [p.id, p.full_name]));
  const brMap = new Map((branchesRes.data ?? []).map((b) => [b.id, b.name]));
  const semMap = new Map((semRes.data ?? []).map((s) => [s.id, s.label]));
  const discTitleMap = new Map(discussions.map((d) => [d.id, d.title]));

  return {
    discussions: discussions.map((d) => ({
      id: d.id,
      title: d.title,
      body: d.body,
      postKind: d.post_kind ?? 'discussion',
      subjectName: d.subject_name ?? null,
      branchId: d.branch_id,
      branchName: d.branch_id ? (brMap.get(d.branch_id) ?? 'Branch') : 'College-Wide',
      semesterLabel: d.semester_id ? (semMap.get(d.semester_id) ?? `Sem ${d.semester_id}`) : null,
      authorId: d.author_id,
      authorName: profMap.get(d.author_id) ?? 'Student',
      isCrossBranch: d.is_cross_branch,
      isPinned: d.is_pinned,
      isHidden: Boolean(d.is_hidden),
      moderationReason: d.moderation_reason ?? null,
      replyCount: d.reply_count || 0,
      createdAt: d.created_at,
    })),
    comments: comments.map((c) => ({
      id: c.id,
      discussionId: c.discussion_id,
      discussionTitle: discTitleMap.get(c.discussion_id) ?? 'Discussion Thread',
      authorId: c.author_id,
      authorName: profMap.get(c.author_id) ?? 'Student',
      body: c.body,
      helpfulCount: c.helpful_count || 0,
      isAccepted: c.is_accepted,
      createdAt: c.created_at,
    })),
  };
}

function normalizeReportStatus(raw: string): AdminReportStatus {
  if (raw === 'under_review' || raw === 'resolved' || raw === 'dismissed') {
    return raw;
  }
  return 'pending';
}

export async function getAdminReportsData(): Promise<{
  reports: AdminReportListItem[];
  staffOptions: StaffMemberItem[];
}> {
  if (!isSupabaseAdminConfigured()) return { reports: [], staffOptions: [] };

  const [reports, profiles, resources, discussions, comments, branchesRes] = await Promise.all([
    fetchReportsSafe(),
    fetchProfilesSafe(),
    fetchResourcesSafe(),
    fetchDiscussionsSafe(),
    fetchCommentsSafe(),
    fetchAllSupabaseRows<RawBranchRow>('/branches?select=id,name', { useServiceRole: true }),
  ]);

  const profMap = new Map(profiles.map((p) => [p.id, p.full_name]));
  const resMap = new Map(resources.map((r) => [r.id, r.title]));
  const discMap = new Map(discussions.map((d) => [d.id, d.title]));
  const comMap = new Map(comments.map((c) => [c.id, c.body.slice(0, 80)]));
  const brMap = new Map((branchesRes.data ?? []).map((b) => [b.id, b.name]));

  const staffOptions: StaffMemberItem[] = profiles
    .filter((p) => p.role !== 'student')
    .map((p) => ({
      id: p.id,
      fullName: p.full_name,
      role: p.role,
      adminUsername: p.admin_username ?? null,
      branchName: brMap.get(p.branch_id) ?? 'Campus',
      isSuspended: p.is_suspended,
      createdAt: p.created_at,
    }));

  const mapped: AdminReportListItem[] = reports.map((r) => {
    const targetType =
      r.target_type === 'discussion' || r.target_type === 'comment' || r.target_type === 'student'
        ? r.target_type
        : 'resource';
    const targetTitle =
      targetType === 'resource'
        ? (r.resource_id ? resMap.get(r.resource_id) : null) ?? 'Resource Item'
        : targetType === 'discussion'
          ? (r.target_discussion_id ? discMap.get(r.target_discussion_id) : null) ?? 'Discussion'
          : targetType === 'comment'
            ? (r.target_comment_id ? comMap.get(r.target_comment_id) : null) ?? 'Reply'
            : 'Student Profile';

    return {
      id: r.id,
      targetType,
      resourceId: r.resource_id,
      targetDiscussionId: r.target_discussion_id ?? null,
      targetCommentId: r.target_comment_id ?? null,
      targetTitle,
      reporterId: r.reporter_id,
      reporterName: profMap.get(r.reporter_id) ?? 'Student',
      reason: r.reason,
      details: r.details,
      evidenceNotes: r.evidence_notes ?? null,
      status: normalizeReportStatus(r.status),
      assignedTo: r.assigned_to ?? null,
      assignedToName: r.assigned_to ? (profMap.get(r.assigned_to) ?? null) : null,
      resolutionNotes: r.resolution_notes,
      reviewedByName: r.reviewed_by ? (profMap.get(r.reviewed_by) ?? null) : null,
      reviewedAt: r.reviewed_at,
      createdAt: r.created_at,
    };
  });

  return { reports: mapped, staffOptions };
}

export async function getAdminAnnouncementsData(): Promise<AdminAnnouncementItem[]> {
  if (!isSupabaseAdminConfigured()) return [];

  let annRes = await supabaseRestRequest<RawAnnouncementRow[]>(
    '/announcements?order=created_at.desc&limit=200&select=id,college_id,branch_id,semester_id,title,body,is_published,published_at,expires_at,created_by,created_at',
    { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
  );
  if (annRes.error && (annRes.code === '42703' || annRes.code === 'PGRST204')) {
    annRes = await supabaseRestRequest<RawAnnouncementRow[]>(
      '/announcements?order=created_at.desc&limit=200&select=id,college_id,branch_id,semester_id,title,body,is_published,published_at,created_by,created_at',
      { useServiceRole: true },
    );
  }

  const [profiles, collegesRes, branchesRes, semRes] = await Promise.all([
    fetchProfilesSafe(),
    fetchAllSupabaseRows<RawCollegeRow>('/colleges?select=id,short_name', { useServiceRole: true }),
    fetchAllSupabaseRows<RawBranchRow>('/branches?select=id,name', { useServiceRole: true }),
    supabaseRestRequest<RawSemesterRow[]>('/semesters?select=id,label', { useServiceRole: true }),
  ]);

  const profMap = new Map(profiles.map((p) => [p.id, p.full_name]));
  const colMap = new Map((collegesRes.data ?? []).map((c) => [c.id, c.short_name]));
  const brMap = new Map((branchesRes.data ?? []).map((b) => [b.id, b.name]));
  const semMap = new Map((semRes.data ?? []).map((s) => [s.id, s.label]));

  return (annRes.data ?? []).map((a) => ({
    id: a.id,
    collegeId: a.college_id,
    collegeShortName: colMap.get(a.college_id) ?? 'Platform',
    branchId: a.branch_id,
    branchName: a.branch_id ? (brMap.get(a.branch_id) ?? 'Selected Branch') : null,
    semesterId: a.semester_id,
    semesterLabel: a.semester_id ? (semMap.get(a.semester_id) ?? `Sem ${a.semester_id}`) : null,
    title: a.title,
    body: a.body,
    isPublished: a.is_published,
    publishedAt: a.published_at,
    expiresAt: a.expires_at ?? null,
    createdBy: a.created_by,
    createdByName: profMap.get(a.created_by) ?? 'Administrator',
    createdAt: a.created_at,
  }));
}

export async function getAdminAuditLogsData(limit = 150): Promise<AdminAuditLogItem[]> {
  if (!isSupabaseAdminConfigured()) return [];

  let logsRes = await supabaseRestRequest<RawAuditLogRow[]>(
    `/admin_audit_logs?order=created_at.desc&limit=${limit}&select=id,actor_id,action,target_table,target_id,reason,previous_value,new_value,request_id,metadata,created_at`,
    { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
  );
  if (logsRes.error && (logsRes.code === '42703' || logsRes.code === 'PGRST204')) {
    logsRes = await supabaseRestRequest<RawAuditLogRow[]>(
      `/admin_audit_logs?order=created_at.desc&limit=${limit}&select=id,actor_id,action,target_table,target_id,reason,metadata,created_at`,
      { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
    );
  }
  if (logsRes.error && (logsRes.code === '42703' || logsRes.code === 'PGRST204')) {
    logsRes = await supabaseRestRequest<RawAuditLogRow[]>(
      `/admin_audit_logs?order=created_at.desc&limit=${limit}&select=id,actor_id,action,target_table,target_id,metadata,created_at`,
      { useServiceRole: true },
    );
  }

  const profiles = await fetchProfilesSafe();
  const profMap = new Map(profiles.map((p) => [p.id, p]));

  return (logsRes.data ?? []).map((row) => {
    const actor = row.actor_id ? profMap.get(row.actor_id) : null;
    const meta = row.metadata && typeof row.metadata === 'object' ? row.metadata : {};
    const metaReason = typeof meta.reason === 'string' ? meta.reason : null;
    return {
      id: row.id,
      actorId: row.actor_id,
      actorName: actor?.full_name ?? 'System / Bootstrap',
      actorRole: actor?.role ?? 'system',
      action: row.action,
      targetTable: row.target_table,
      targetId: row.target_id,
      reason: row.reason ?? metaReason,
      previousValue:
        row.previous_value && typeof row.previous_value === 'object' ? row.previous_value : null,
      newValue: row.new_value && typeof row.new_value === 'object' ? row.new_value : null,
      requestId: row.request_id ?? null,
      metadata: meta,
      createdAt: row.created_at,
    };
  });
}

export async function getAdminSettingsBundle(): Promise<{
  settings: PlatformSettingsRecord;
  staff: StaffMemberItem[];
  colleges: RawCollegeRow[];
  masterBranches: RawMasterBranchRow[];
  branches: RawBranchRow[];
  semesters: RawSemesterRow[];
  subjects: {
    id: string;
    college_id: string;
    branch_id: string;
    semester_id: number;
    code: string;
    name: string;
    is_active: boolean;
  }[];
}> {
  const defaultSettings: PlatformSettingsRecord = {
    allowRegistrations: true,
    allowCrossBranchDiscussions: true,
    requireResourceApproval: true,
    maxUploadMb: 25,
    platformNotice: '',
    emailAlertsEnabled: true,
    alertOnBugReport: true,
    alertOnPendingResource: true,
    alertOnSecurityIncident: true,
    alertOnAccountSuspension: true,
    alertOnUnauthorizedAccess: true,
    alertOnPlatformError: false,
    updatedAt: null,
  };

  if (!isSupabaseAdminConfigured()) {
    return {
      settings: defaultSettings,
      staff: [],
      colleges: [],
      masterBranches: [],
      branches: [],
      semesters: [],
      subjects: [],
    };
  }

  let settingsRes = await supabaseRestRequest<RawPlatformSettingsRow[]>(
    '/platform_settings?id=eq.1&select=allow_registrations,allow_cross_branch_discussions,require_resource_approval,max_upload_mb,platform_notice,email_alerts_enabled,alert_on_bug_report,alert_on_pending_resource,alert_on_security_incident,alert_on_account_suspension,alert_on_unauthorized_access,alert_on_platform_error,updated_at&limit=1',
    { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205', '42703', 'PGRST204'] },
  );
  if (settingsRes.error && (settingsRes.code === '42703' || settingsRes.code === 'PGRST204')) {
    settingsRes = await supabaseRestRequest<RawPlatformSettingsRow[]>(
      '/platform_settings?id=eq.1&select=allow_registrations,allow_cross_branch_discussions,require_resource_approval,max_upload_mb,platform_notice,updated_at&limit=1',
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    );
  }

  const [profiles, collegesRes, mastersRes, branchesRes, semRes, subjRes] = await Promise.all([
    fetchProfilesSafe(),
    fetchAllSupabaseRows<RawCollegeRow>('/colleges?order=created_at.asc&select=id,short_name,name', {
      useServiceRole: true,
    }),
    supabaseRestRequest<RawMasterBranchRow[]>(
      '/master_branches?order=display_order.asc,name.asc&select=id,code,name,short_name,default_semesters,is_active,display_order',
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    fetchAllSupabaseRows<RawBranchRow>(
      '/branches?order=display_order.asc&select=id,master_branch_id,college_id,code,name,short_name,total_semesters,is_active',
      { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
    ).then(async (res) => {
      if (res.error && (res.code === '42703' || res.code === 'PGRST204')) {
        return fetchAllSupabaseRows<RawBranchRow>(
          '/branches?order=display_order.asc&select=id,college_id,code,name,short_name,total_semesters,is_active',
          { useServiceRole: true },
        );
      }
      return res;
    }),
    supabaseRestRequest<RawSemesterRow[]>(
      '/semesters?order=number.asc&select=id,number,label,is_active',
      { useServiceRole: true },
    ),
    fetchAllSupabaseRows<{
      id: string;
      college_id: string;
      branch_id: string;
      semester_id: number;
      code: string;
      name: string;
      is_active: boolean;
    }>('/subjects?order=code.asc&select=id,college_id,branch_id,semester_id,code,name,is_active', {
      useServiceRole: true,
    }),
  ]);

  const sRow = settingsRes.data?.[0];
  const brMap = new Map((branchesRes.data ?? []).map((b) => [b.id, b.name]));

  return {
    settings: sRow
      ? {
          allowRegistrations: sRow.allow_registrations,
          allowCrossBranchDiscussions: sRow.allow_cross_branch_discussions,
          requireResourceApproval: sRow.require_resource_approval,
          maxUploadMb: sRow.max_upload_mb,
          platformNotice: sRow.platform_notice,
          emailAlertsEnabled: sRow.email_alerts_enabled ?? true,
          alertOnBugReport: sRow.alert_on_bug_report ?? true,
          alertOnPendingResource: sRow.alert_on_pending_resource ?? true,
          alertOnSecurityIncident: sRow.alert_on_security_incident ?? true,
          alertOnAccountSuspension: sRow.alert_on_account_suspension ?? true,
          alertOnUnauthorizedAccess: sRow.alert_on_unauthorized_access ?? true,
          alertOnPlatformError: sRow.alert_on_platform_error ?? false,
          updatedAt: sRow.updated_at,
        }
      : defaultSettings,
    staff: profiles
      .filter((p) => p.role !== 'student')
      .map((p) => ({
        id: p.id,
        fullName: p.full_name,
        role: p.role,
        adminUsername: p.admin_username ?? null,
        branchName: brMap.get(p.branch_id) ?? 'Campus',
        isSuspended: p.is_suspended,
        createdAt: p.created_at,
      })),
    colleges: collegesRes.data ?? [],
    masterBranches: mastersRes.error ? [] : (mastersRes.data ?? []),
    branches: branchesRes.data ?? [],
    semesters: semRes.data ?? [],
    subjects: subjRes.data ?? [],
  };
}

export async function getAdminBugReportsData(): Promise<{
  bugReports: AdminBugReportItem[];
  staffOptions: StaffMemberItem[];
  migrationReady: boolean;
}> {
  if (!isSupabaseAdminConfigured()) {
    return { bugReports: [], staffOptions: [], migrationReady: false };
  }

  const [bugsRes, profiles, branchesRes] = await Promise.all([
    supabaseRestRequest<RawBugReportRow[]>(
      '/bug_reports?order=created_at.desc&limit=300&select=id,report_code,title,category,severity,description,steps_to_reproduce,expected_behavior,actual_behavior,page_url,reporter_email,reporter_name,user_id,browser_info,attachment_path,attachment_name,attachment_mime,attachment_size,status,assigned_to,admin_notes,resolution_notes,email_delivery_status,reviewed_by,reviewed_at,created_at,updated_at',
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    fetchProfilesSafe(),
    fetchAllSupabaseRows<RawBranchRow>('/branches?select=id,name', { useServiceRole: true }),
  ]);

  const migrationReady = !(bugsRes.error && (bugsRes.code === '42P01' || bugsRes.code === 'PGRST205'));
  const profMap = new Map(profiles.map((p) => [p.id, p.full_name]));
  const brMap = new Map((branchesRes.data ?? []).map((b) => [b.id, b.name]));

  const staffOptions: StaffMemberItem[] = profiles
    .filter((p) => p.role === 'admin' || p.role === 'super_admin' || p.role === 'moderator')
    .map((p) => ({
      id: p.id,
      fullName: p.full_name,
      role: p.role,
      adminUsername: p.admin_username ?? null,
      branchName: brMap.get(p.branch_id) ?? 'Campus',
      isSuspended: p.is_suspended,
      createdAt: p.created_at,
    }));

  const bugReports: AdminBugReportItem[] = (bugsRes.data ?? []).map((row) => ({
    id: row.id,
    reportCode: row.report_code,
    title: row.title,
    category: row.category,
    severity: row.severity,
    description: row.description,
    stepsToReproduce: row.steps_to_reproduce,
    expectedBehavior: row.expected_behavior,
    actualBehavior: row.actual_behavior,
    pageUrl: row.page_url,
    reporterEmail: row.reporter_email,
    reporterName: row.reporter_name ?? (row.user_id ? profMap.get(row.user_id) ?? 'Student' : 'Guest'),
    userId: row.user_id,
    browserInfo: row.browser_info,
    attachmentPath: row.attachment_path,
    attachmentName: row.attachment_name,
    attachmentMime: row.attachment_mime,
    attachmentSize: row.attachment_size,
    status: row.status,
    assignedTo: row.assigned_to,
    assignedToName: row.assigned_to ? profMap.get(row.assigned_to) ?? null : null,
    adminNotes: row.admin_notes,
    resolutionNotes: row.resolution_notes,
    emailDeliveryStatus: row.email_delivery_status,
    reviewedByName: row.reviewed_by ? profMap.get(row.reviewed_by) ?? null : null,
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  return { bugReports, staffOptions, migrationReady };
}

export async function getAdminSecurityBundle(): Promise<AdminSecurityBundle & { migrationReady: boolean }> {
  const emailCfg = getEmailConfigurationState();
  if (!isSupabaseAdminConfigured()) {
    return {
      migrationReady: false,
      events: [],
      accessLogs: [],
      summary: {
        totalEvents24h: 0,
        highCriticalEvents24h: 0,
        blockedDownloads24h: 0,
        failedLogins24h: 0,
        emailConfigured: emailCfg.configured,
        alertRecipient: emailCfg.recipient,
      },
    };
  }

  const [eventsRes, accessRes, profiles, resources] = await Promise.all([
    supabaseRestRequest<RawSecurityEventRow[]>(
      '/security_events?order=created_at.desc&limit=200&select=id,event_type,severity,actor_user_id,actor_email,ip_hash,user_agent,resource_id,target_path,summary,metadata,email_alert_sent,created_at',
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<RawResourceAccessLogRow[]>(
      '/resource_access_logs?order=created_at.desc&limit=200&select=id,resource_id,user_id,access_mode,outcome,reason_code,ip_hash,created_at',
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    fetchProfilesSafe(),
    fetchResourcesSafe(),
  ]);

  const migrationReady = !(
    (eventsRes.error && (eventsRes.code === '42P01' || eventsRes.code === 'PGRST205')) ||
    (accessRes.error && (accessRes.code === '42P01' || accessRes.code === 'PGRST205'))
  );

  const profMap = new Map(profiles.map((p) => [p.id, p.full_name]));
  const resMap = new Map(resources.map((r) => [r.id, r.title]));

  const events: AdminSecurityEventItem[] = (eventsRes.data ?? []).map((ev) => ({
    id: ev.id,
    eventType: ev.event_type,
    severity: ev.severity,
    actorUserId: ev.actor_user_id,
    actorName: ev.actor_user_id ? profMap.get(ev.actor_user_id) ?? 'Student' : null,
    actorEmail: ev.actor_email,
    ipHash: ev.ip_hash,
    userAgent: ev.user_agent,
    resourceId: ev.resource_id,
    resourceTitle: ev.resource_id ? resMap.get(ev.resource_id) ?? 'Resource' : null,
    targetPath: ev.target_path,
    summary: ev.summary,
    metadata: ev.metadata && typeof ev.metadata === 'object' ? ev.metadata : {},
    emailAlertSent: ev.email_alert_sent,
    createdAt: ev.created_at,
  }));

  const accessLogs: AdminResourceAccessLogItem[] = (accessRes.data ?? []).map((log) => ({
    id: log.id,
    resourceId: log.resource_id,
    resourceTitle: resMap.get(log.resource_id) ?? 'Resource',
    userId: log.user_id,
    userName: log.user_id ? profMap.get(log.user_id) ?? 'Student' : 'Guest / Unauthenticated',
    accessMode: log.access_mode,
    outcome: log.outcome,
    reasonCode: log.reason_code,
    ipHash: log.ip_hash,
    createdAt: log.created_at,
  }));

  const cutoff24h = Date.now() - 24 * 60 * 60 * 1000;
  const recentEvents = events.filter((e) => Date.parse(e.createdAt) >= cutoff24h);
  const recentLogs = accessLogs.filter((l) => Date.parse(l.createdAt) >= cutoff24h);

  return {
    migrationReady,
    events,
    accessLogs,
    summary: {
      totalEvents24h: recentEvents.length,
      highCriticalEvents24h: recentEvents.filter(
        (e) => e.severity === 'high' || e.severity === 'critical',
      ).length,
      blockedDownloads24h: recentLogs.filter(
        (l) => l.outcome === 'denied' && l.accessMode === 'download',
      ).length,
      failedLogins24h: recentEvents.filter(
        (e) => e.eventType === 'auth_failed_login' || e.eventType === 'admin_failed_login',
      ).length,
      emailConfigured: emailCfg.configured,
      alertRecipient: emailCfg.recipient,
    },
  };
}
