import { NextResponse } from 'next/server';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { normalizeStudentUsername, privacySettingsSchema } from '@/lib/validations/auth';

export async function PATCH(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid profile settings payload.' }, { status: 400 });
  }

  const parsed = privacySettingsSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'Check your profile settings fields.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const basePayload: Record<string, unknown> = {
    bio: parsed.data.bio,
    show_college_publicly: parsed.data.showCollegePublicly,
    show_branch_publicly: parsed.data.showBranchPublicly,
    show_semester_publicly: parsed.data.showSemesterPublicly,
  };

  if (parsed.data.fullName !== undefined) {
    basePayload.full_name = parsed.data.fullName;
  }

  const extendedPayload: Record<string, unknown> = { ...basePayload };

  if (parsed.data.username !== undefined && parsed.data.username.trim().length > 0) {
    const normalizedUsername = normalizeStudentUsername(parsed.data.username);
    const [existingUser, existingAdmin] = await Promise.all([
      supabaseRestRequest<{ id: string }[]>(
        `/profiles?username=ilike.${encodeURIComponent(normalizedUsername)}&select=id&limit=1`,
        { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
      ),
      supabaseRestRequest<{ id: string }[]>(
        `/profiles?admin_username=ilike.${encodeURIComponent(normalizedUsername)}&select=id&limit=1`,
        { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
      ),
    ]);

    const taken =
      (existingUser.data ?? []).some((r) => r.id !== ctx.userId) ||
      (existingAdmin.data ?? []).some((r) => r.id !== ctx.userId);
    if (taken) {
      return NextResponse.json(
        {
          error: `@${normalizedUsername} is already taken.`,
          fieldErrors: { username: ['This username is already taken.'] },
        },
        { status: 409 },
      );
    }

    extendedPayload.username = normalizedUsername;
  }

  if (parsed.data.courseType !== undefined) extendedPayload.course_type = parsed.data.courseType;
  if (parsed.data.degreeName !== undefined) extendedPayload.degree_name = parsed.data.degreeName;
  if (parsed.data.departmentName !== undefined) {
    extendedPayload.department_name = parsed.data.departmentName;
  }
  if (parsed.data.graduationYear !== undefined) {
    extendedPayload.graduation_year = parsed.data.graduationYear;
  }
  if (parsed.data.stateName !== undefined) extendedPayload.state_name = parsed.data.stateName;
  if (parsed.data.cityName !== undefined) extendedPayload.city_name = parsed.data.cityName;
  if (parsed.data.skills !== undefined) extendedPayload.skills = parsed.data.skills;
  if (parsed.data.interests !== undefined) extendedPayload.interests = parsed.data.interests;

  let updateRes = await supabaseRestRequest(
    `/profiles?id=eq.${encodeURIComponent(ctx.userId)}`,
    {
      method: 'PATCH',
      accessToken: ctx.accessToken,
      expectedErrorCodes: ['42703', 'PGRST204'],
      body: extendedPayload,
    },
  );

  if (updateRes.error && (updateRes.code === '42703' || updateRes.code === 'PGRST204')) {
    updateRes = await supabaseRestRequest(
      `/profiles?id=eq.${encodeURIComponent(ctx.userId)}`,
      {
        method: 'PATCH',
        accessToken: ctx.accessToken,
        body: basePayload,
      },
    );
  }

  if (updateRes.error) {
    return NextResponse.json(
      {
        error:
          process.env.NODE_ENV === 'development'
            ? `Unable to update profile settings (${updateRes.code ?? updateRes.status}): ${updateRes.error}`
            : 'Unable to update privacy settings right now.',
      },
      { status: updateRes.status === 400 ? 400 : 500 },
    );
  }

  return NextResponse.json({
    success: true,
    settings: {
      ...parsed.data,
      username: extendedPayload.username ?? ctx.profile.username ?? null,
    },
  });
}
