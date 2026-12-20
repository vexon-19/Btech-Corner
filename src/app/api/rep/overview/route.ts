import { NextResponse } from 'next/server';
import { requireCollegeRepApiContext } from '@/lib/college-reps';
import { supabaseRestRequest } from '@/lib/supabase/rest';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store, no-cache, must-revalidate' };

export async function GET() {
  const guard = await requireCollegeRepApiContext();
  if (!guard.ok) return guard.response;

  const { repCtx } = guard;
  const colEnc = encodeURIComponent(repCtx.effectiveCollegeId);
  const branchClause = repCtx.effectiveBranchId
    ? `&branch_id=eq.${encodeURIComponent(repCtx.effectiveBranchId)}`
    : '';
  const discBranchClause = repCtx.effectiveBranchId
    ? `&branch_id=eq.${encodeURIComponent(repCtx.effectiveBranchId)}`
    : '';

  const [
    collegeRes,
    branchesRes,
    resourcesRes,
    eventsRes,
    announcementsRes,
    studentsRes,
    discussionsRes,
    recentAuditRes,
  ] = await Promise.all([
    supabaseRestRequest<{ id: string; name: string; short_name: string; city: string; state: string }[]>(
      `/colleges?id=eq.${colEnc}&select=id,name,short_name,city,state&limit=1`,
      { useServiceRole: true },
    ),
    supabaseRestRequest<{ id: string; name: string; short_name: string }[]>(
      `/branches?college_id=eq.${colEnc}&is_active=eq.true${repCtx.effectiveBranchId ? `&id=eq.${encodeURIComponent(repCtx.effectiveBranchId)}` : ''}&order=name.asc&select=id,name,short_name`,
      { useServiceRole: true },
    ),
    supabaseRestRequest<{ id: string; status: string; download_count: number; helpful_count: number }[]>(
      `/resources?college_id=eq.${colEnc}${branchClause}&select=id,status,download_count,helpful_count&limit=500`,
      { useServiceRole: true },
    ),
    supabaseRestRequest<{ id: string; title: string; status: string; start_date: string; start_at: string | null; visibility: string; branch_id: string | null; event_type: string; venue: string }[]>(
      `/campus_events?college_id=eq.${colEnc}${branchClause}&order=start_date.asc&select=id,title,status,start_date,start_at,visibility,branch_id,event_type,venue&limit=100`,
      { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
    ),
    supabaseRestRequest<{ id: string; title: string; body: string; branch_id: string | null; is_published: boolean; published_at: string }[]>(
      `/announcements?college_id=eq.${colEnc}${discBranchClause}&order=published_at.desc&select=id,title,body,branch_id,is_published,published_at&limit=50`,
      { useServiceRole: true },
    ),
    supabaseRestRequest<{ id: string }[]>(
      `/profiles?college_id=eq.${colEnc}${branchClause}&select=id&limit=1000`,
      { useServiceRole: true },
    ),
    supabaseRestRequest<{ id: string; title: string; is_hidden: boolean; likes_count: number; reply_count: number; created_at: string }[]>(
      `/discussions?college_id=eq.${colEnc}${discBranchClause}&order=created_at.desc&select=id,title,is_hidden,likes_count,reply_count,created_at&limit=200`,
      { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
    ),
    supabaseRestRequest<{ id: string; action: string; reason: string | null; created_at: string; target_table: string }[]>(
      `/admin_audit_logs?actor_id=eq.${encodeURIComponent(repCtx.auth.userId)}&order=created_at.desc&limit=20&select=id,action,reason,created_at,target_table`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
  ]);

  const resRows = resourcesRes.data ?? [];
  const pendingCount = resRows.filter((r) => r.status === 'pending_review').length;
  const approvedCount = resRows.filter((r) => r.status === 'approved').length;
  const rejectedCount = resRows.filter((r) => r.status === 'rejected').length;
  const totalDownloads = resRows.reduce((s, r) => s + (r.download_count || 0), 0);

  const eventRows = eventsRes.data ?? [];
  const todayIso = new Date().toISOString().slice(0, 10);
  const upcomingEvents = eventRows.filter(
    (e) => e.status === 'published' && (e.start_date >= todayIso || (e.start_at && e.start_at >= new Date().toISOString())),
  );

  return NextResponse.json(
    {
      scope: {
        isSuperAdmin: repCtx.isSuperAdmin,
        college: collegeRes.data?.[0] ?? {
          id: repCtx.effectiveCollegeId,
          name: repCtx.assignment?.collegeName ?? repCtx.auth.college.name,
          short_name: repCtx.assignment?.collegeShortName ?? repCtx.auth.college.shortName,
          city: repCtx.auth.college.city,
          state: repCtx.auth.college.state,
        },
        branchId: repCtx.effectiveBranchId,
        branchName: repCtx.assignment?.branchName ?? null,
        title: repCtx.assignment?.title ?? (repCtx.isSuperAdmin ? 'Super Admin' : 'College Representative'),
        permissions: repCtx.permissions,
        branches: branchesRes.data ?? [],
      },
      stats: {
        pendingResources: pendingCount,
        approvedResources: approvedCount,
        rejectedResources: rejectedCount,
        upcomingEvents: upcomingEvents.length,
        totalStudents: (studentsRes.data ?? []).length,
        totalDownloads,
        totalDiscussions: (discussionsRes.data ?? []).length,
        hiddenDiscussions: (discussionsRes.data ?? []).filter((d) => d.is_hidden).length,
      },
      events: eventRows,
      announcements: announcementsRes.data ?? [],
      recentActivity: recentAuditRes.data ?? [],
    },
    { headers: NO_STORE_HEADERS },
  );
}
