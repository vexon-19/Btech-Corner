import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  buildEventPosterPath,
  canActorManageEvent,
  getEventPermissions,
  isValidEventPosterPath,
  parseEventPosterScope,
} from '@/lib/events-rbac';
import { validateProjectImageFile } from '@/lib/file-validation';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { downloadEventPosterObject, uploadEventPosterObject } from '@/lib/supabase/storage';

export const dynamic = 'force-dynamic';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawPath = searchParams.get('path');
  if (!isValidEventPosterPath(rawPath)) {
    return NextResponse.json({ error: 'Invalid poster path.' }, { status: 400 });
  }

  const ctx = await getAuthenticatedContext();
  const perms = await getEventPermissions(ctx);
  const scope = parseEventPosterScope(rawPath);
  if (!scope) {
    return NextResponse.json({ error: 'Invalid poster scope.' }, { status: 400 });
  }

  // Allow creator/rep/super_admin to preview freshly uploaded posters inside their own scope
  let allowed = canActorManageEvent(perms, scope);

  if (!allowed) {
    // Check via caller RLS whether viewer can read an event referencing this poster
    const eventCheck = await supabaseRestRequest<{ id: string }[]>(
      `/campus_events?poster_path=eq.${encodeURIComponent(rawPath)}&limit=1&select=id`,
      { accessToken: ctx?.accessToken },
    );
    allowed = Boolean(eventCheck.data && eventCheck.data.length > 0);
  }

  if (!allowed) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }

  const downloaded = await downloadEventPosterObject(rawPath);
  if (!downloaded.ok) {
    return NextResponse.json({ error: 'Poster not found.' }, { status: 404 });
  }

  const bytes = await downloaded.data.arrayBuffer();
  const contentType = rawPath.toLowerCase().endsWith('.png')
    ? 'image/png'
    : rawPath.toLowerCase().endsWith('.webp')
      ? 'image/webp'
      : 'image/jpeg';

  return new NextResponse(bytes, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=300',
    },
  });
}

export async function POST(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (ctx.profile.isSuspended) {
    return NextResponse.json({ error: 'Suspended accounts cannot upload posters.' }, { status: 403 });
  }

  const perms = await getEventPermissions(ctx);
  if (!perms.canCreate) {
    return NextResponse.json(
      { error: 'Only Super Admin or authorized College Representatives can upload event posters.' },
      { status: 403 },
    );
  }

  const rl = checkRateLimit(`event-poster:${ctx.userId}:${getClientIp(request)}`, 20, 30 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many uploads. Try again later.' }, { status: 429 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid upload payload.' }, { status: 400 });
  }

  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: 'Poster image file is required.' }, { status: 400 });
  }

  const rawVisibility = formData.get('visibility') === 'india' ? 'india' : 'college';
  const rawCollegeId = typeof formData.get('collegeId') === 'string' ? String(formData.get('collegeId')).trim() : '';
  const rawBranchId = typeof formData.get('branchId') === 'string' ? String(formData.get('branchId')).trim() : '';

  let targetVisibility: 'college' | 'india' = rawVisibility;
  let targetCollegeId: string | null = UUID_REGEX.test(rawCollegeId) ? rawCollegeId : null;
  let targetBranchId: string | null = UUID_REGEX.test(rawBranchId) ? rawBranchId : null;

  if (!perms.isSuperAdmin) {
    if (targetVisibility === 'india') {
      return NextResponse.json(
        { error: 'Only Super Admin can upload All-India event posters.' },
        { status: 403 },
      );
    }
    if (targetCollegeId && targetCollegeId !== perms.repCollegeId) {
      return NextResponse.json(
        { error: 'Cannot upload posters for another college.' },
        { status: 403 },
      );
    }
    targetVisibility = 'college';
    targetCollegeId = perms.repCollegeId;
    if (perms.repBranchId) {
      if (targetBranchId && targetBranchId !== perms.repBranchId) {
        return NextResponse.json(
          { error: 'Cannot upload posters for another branch.' },
          { status: 403 },
        );
      }
      targetBranchId = perms.repBranchId;
    }
  } else if (targetVisibility === 'college' && !targetCollegeId) {
    return NextResponse.json(
      { error: 'College is required for college-scoped posters.' },
      { status: 400 },
    );
  }

  const validated = await validateProjectImageFile(file);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const ext = validated.file.extension.replace(/^\./, '').toLowerCase();
  const objectPath = buildEventPosterPath({
    visibility: targetVisibility,
    collegeId: targetCollegeId,
    branchId: targetBranchId,
    objectId: crypto.randomUUID(),
    ext,
  });

  const uploaded = await uploadEventPosterObject(
    objectPath,
    validated.file.buffer,
    validated.file.mimeType,
  );
  if (!uploaded.ok) {
    return NextResponse.json({ error: uploaded.error }, { status: 500 });
  }

  return NextResponse.json(
    {
      path: uploaded.path,
      url: `/api/events/poster?path=${encodeURIComponent(uploaded.path)}`,
    },
    { status: 201 },
  );
}
