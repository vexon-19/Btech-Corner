import { NextResponse } from 'next/server';
import { isAdminRole } from '@/lib/admin-auth';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { downloadTeamsMediaObject } from '@/lib/supabase/storage';

const PROJECT_MEDIA_RE =
  /^projects\/([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\/[a-zA-Z0-9._-]+$/i;
const TEAM_LOGO_RE =
  /^teams\/([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\/logo-[a-zA-Z0-9._-]+$/i;

function guessContentType(path: string, blobType?: string): string {
  if (blobType && blobType !== 'application/octet-stream') return blobType;
  const lower = path.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  return 'application/octet-stream';
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawPath = (searchParams.get('path') || '').trim();

  if (!rawPath || rawPath.includes('..') || rawPath.includes('\\')) {
    return NextResponse.json({ error: 'Invalid media path.' }, { status: 400 });
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: 'Media service unavailable.' }, { status: 503 });
  }

  const projectMatch = rawPath.match(PROJECT_MEDIA_RE);
  const teamLogoMatch = rawPath.match(TEAM_LOGO_RE);

  if (!projectMatch && !teamLogoMatch) {
    return NextResponse.json({ error: 'Unauthorized media scope.' }, { status: 403 });
  }

  const ctx = await getAuthenticatedContext();
  const isAdmin = Boolean(ctx && isAdminRole(ctx.profile.role));

  if (projectMatch) {
    const projectId = projectMatch[1];
    const projRes = await supabaseRestRequest<
      { owner_id: string; team_id: string | null; moderation_status: string }[]
    >(
      `/projects?id=eq.${encodeURIComponent(projectId)}&select=owner_id,team_id,moderation_status&limit=1`,
      { useServiceRole: true },
    );
    const proj = projRes.data?.[0];
    if (!proj || proj.moderation_status === 'removed') {
      return NextResponse.json({ error: 'Media not found.' }, { status: 404 });
    }
    if (proj.moderation_status !== 'published' && !isAdmin && ctx?.userId !== proj.owner_id) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }
  } else if (teamLogoMatch) {
    const teamId = teamLogoMatch[1];
    const teamRes = await supabaseRestRequest<{ visibility: string; status: string }[]>(
      `/teams?id=eq.${encodeURIComponent(teamId)}&select=visibility,status&limit=1`,
      { useServiceRole: true },
    );
    const team = teamRes.data?.[0];
    if (!team || team.status === 'removed') {
      return NextResponse.json({ error: 'Logo not found.' }, { status: 404 });
    }
    if (team.visibility === 'private' && !isAdmin) {
      if (!ctx) return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
      const memRes = await supabaseRestRequest<{ id: string }[]>(
        `/team_members?team_id=eq.${encodeURIComponent(teamId)}&user_id=eq.${encodeURIComponent(ctx.userId)}&select=id&limit=1`,
        { useServiceRole: true },
      );
      if (!memRes.data?.length) {
        return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
      }
    }
  }

  const downloaded = await downloadTeamsMediaObject(rawPath);
  if (!downloaded.ok) {
    return NextResponse.json({ error: downloaded.error }, { status: 404 });
  }

  const buf = await downloaded.data.arrayBuffer();
  return new NextResponse(buf, {
    status: 200,
    headers: {
      'Content-Type': guessContentType(rawPath, downloaded.data.type),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
    },
  });
}
