import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { requireAdminApiContext } from '@/lib/admin-auth';
import { recordAdminAuditLog } from '@/lib/admin-data';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAdminTeamsBundle } from '@/lib/teams';
import { pushTeamNotification } from '@/lib/teams-mutations';
import { adminTeamModerationSchema } from '@/lib/validations/teams';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireAdminApiContext();
  if (!auth.ok) return auth.response;

  const bundle = await getAdminTeamsBundle();
  return NextResponse.json(bundle);
}

export async function POST(request: Request) {
  const auth = await requireAdminApiContext();
  if (!auth.ok) return auth.response;

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: 'Server admin configuration missing.' }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid moderation payload.' }, { status: 400 });
  }

  const parsed = adminTeamModerationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid action payload.' },
      { status: 400 },
    );
  }

  const { action, targetId, reason } = parsed.data;
  const requestId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  if (action === 'suspend_team' || action === 'unsuspend_team' || action === 'remove_team') {
    if ((action === 'suspend_team' || action === 'remove_team') && reason.length < 3) {
      return NextResponse.json(
        { error: 'Provide a moderation reason for this action.' },
        { status: 400 },
      );
    }

    const teamRes = await supabaseRestRequest<{ id: string; name: string; owner_id: string; status: string }[]>(
      `/teams?id=eq.${encodeURIComponent(targetId)}&select=id,name,owner_id,status&limit=1`,
      { useServiceRole: true },
    );
    const team = teamRes.data?.[0];
    if (!team) return NextResponse.json({ error: 'Team not found.' }, { status: 404 });

    const nextStatus =
      action === 'suspend_team' ? 'suspended' : action === 'unsuspend_team' ? 'active' : 'removed';

    const teamPatch = await supabaseRestRequest<{ id: string }[]>(
      `/teams?id=eq.${encodeURIComponent(targetId)}&select=id`,
      {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=representation',
        body: {
          status: nextStatus,
          suspension_reason: action === 'unsuspend_team' ? null : reason || null,
          suspended_by: action === 'unsuspend_team' ? null : auth.ctx.userId,
          suspended_at: action === 'unsuspend_team' ? null : nowIso,
        },
      },
    );
    if (teamPatch.error || !teamPatch.data?.length) {
      return NextResponse.json(
        { error: teamPatch.error || 'Could not update team status.' },
        { status: 500 },
      );
    }

    await Promise.allSettled([
      recordAdminAuditLog({
        actorId: auth.ctx.userId,
        action: `team.${nextStatus}`,
        targetTable: 'teams',
        targetId,
        reason: reason || null,
        requestId,
        previousValue: { status: team.status },
        newValue: { status: nextStatus },
      }),
      pushTeamNotification({
        userId: team.owner_id,
        title: `Team Moderation Notice: ${team.name}`,
        body:
          action === 'unsuspend_team'
            ? `Your team "${team.name}" has been restored by administration.`
            : `Your team "${team.name}" status changed to ${nextStatus}: ${reason}`,
        linkHref: action === 'unsuspend_team' ? `/teams/${targetId}` : '/teams',
      }),
    ]);

    revalidatePath('/teams');
    revalidatePath(`/teams/${targetId}`);
    revalidatePath('/admin/teams');
    return NextResponse.json({ success: true, status: nextStatus });
  }

  if (
    action === 'feature_project' ||
    action === 'unfeature_project' ||
    action === 'hide_project' ||
    action === 'restore_project' ||
    action === 'remove_project'
  ) {
    if ((action === 'hide_project' || action === 'remove_project') && reason.length < 3) {
      return NextResponse.json(
        { error: 'Provide a clear reason when hiding or removing a project.' },
        { status: 400 },
      );
    }

    const projRes = await supabaseRestRequest<
      { id: string; title: string; owner_id: string; is_featured: boolean; moderation_status: string }[]
    >(
      `/projects?id=eq.${encodeURIComponent(targetId)}&select=id,title,owner_id,is_featured,moderation_status&limit=1`,
      { useServiceRole: true },
    );
    const project = projRes.data?.[0];
    if (!project) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });

    const patchBody: Record<string, unknown> = {};
    if (action === 'feature_project') {
      patchBody.is_featured = true;
      patchBody.featured_at = nowIso;
      patchBody.featured_by = auth.ctx.userId;
    } else if (action === 'unfeature_project') {
      patchBody.is_featured = false;
      patchBody.featured_at = null;
      patchBody.featured_by = null;
    } else if (action === 'hide_project') {
      patchBody.moderation_status = 'hidden';
      patchBody.moderation_reason = reason;
    } else if (action === 'restore_project') {
      patchBody.moderation_status = 'published';
      patchBody.moderation_reason = null;
    } else if (action === 'remove_project') {
      patchBody.moderation_status = 'removed';
      patchBody.moderation_reason = reason;
    }

    const projPatch = await supabaseRestRequest<{ id: string }[]>(
      `/projects?id=eq.${encodeURIComponent(targetId)}&select=id`,
      {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=representation',
        body: patchBody,
      },
    );
    if (projPatch.error || !projPatch.data?.length) {
      return NextResponse.json(
        { error: projPatch.error || 'Could not update project.' },
        { status: 500 },
      );
    }

    await Promise.allSettled([
      recordAdminAuditLog({
        actorId: auth.ctx.userId,
        action: `project.${action}`,
        targetTable: 'projects',
        targetId,
        reason: reason || null,
        requestId,
        previousValue: {
          isFeatured: project.is_featured,
          moderationStatus: project.moderation_status,
        },
        newValue: patchBody,
      }),
      pushTeamNotification({
        userId: project.owner_id,
        title: `Project Update: ${project.title}`,
        body:
          action === 'feature_project'
            ? `Congratulations! "${project.title}" is now a Featured Project on BTech Corner.`
            : action === 'unfeature_project'
              ? `"${project.title}" is no longer featured.`
              : action === 'restore_project'
                ? `"${project.title}" was restored to public showcase.`
                : `"${project.title}" was moderated (${action.replace('_', ' ')}): ${reason}`,
        linkHref: action === 'remove_project' ? '/teams' : `/teams/projects/${targetId}`,
      }),
    ]);

    revalidatePath('/teams');
    revalidatePath(`/teams/projects/${targetId}`);
    revalidatePath('/admin/teams');
    return NextResponse.json({ success: true });
  }

  // Project reports
  const nextReportStatus = action === 'resolve_report' ? 'resolved' : 'dismissed';
  const reportPatch = await supabaseRestRequest<{ id: string }[]>(
    `/project_reports?id=eq.${encodeURIComponent(targetId)}&select=id`,
    {
      method: 'PATCH',
      useServiceRole: true,
      prefer: 'return=representation',
      body: {
        status: nextReportStatus,
        reviewed_by: auth.ctx.userId,
        resolution_notes: reason || null,
        reviewed_at: nowIso,
      },
    },
  );
  if (reportPatch.error || !reportPatch.data?.length) {
    return NextResponse.json(
      { error: reportPatch.error || 'Project report not found.' },
      { status: reportPatch.error ? 500 : 404 },
    );
  }
  await recordAdminAuditLog({
    actorId: auth.ctx.userId,
    action: `project_report.${nextReportStatus}`,
    targetTable: 'project_reports',
    targetId,
    reason: reason || null,
    requestId,
  });

  revalidatePath('/admin/teams');
  return NextResponse.json({ success: true, status: nextReportStatus });
}
