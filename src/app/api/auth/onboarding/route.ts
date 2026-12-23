import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { isSupabaseAdminConfigured, isSupabaseConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { resolveServerAuthUser } from '@/lib/supabase/session';
import { resolveManualCollegeMatch } from '@/lib/universities';
import {
  normalizeContactNumber,
  normalizeEnrollmentNumber,
  normalizeStudentUsername,
  onboardingSchema,
} from '@/lib/validations/auth';

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`onboarding:${ip}`, 10, 10 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  if (!isSupabaseConfigured() || !isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: 'Authentication or server database credentials are not configured.' },
      { status: 503 },
    );
  }

  const verified = await resolveServerAuthUser();

  if (!verified || !verified.user.email) {
    return NextResponse.json(
      {
        error: !verified
          ? 'OAuth session expired. Please sign in again.'
          : 'Your social account did not provide a verified email address.',
      },
      { status: 401 },
    );
  }

  const userId = verified.user.id;
  const email = verified.user.email.toLowerCase();

  // Check if already onboarded under user's authenticated JWT (RLS enforces self-read)
  const existingProfile = await supabaseRestRequest<{ id: string }[]>(
    `/profiles?id=eq.${encodeURIComponent(userId)}&select=id`,
    { accessToken: verified.accessToken },
  );
  if (existingProfile.error) {
    const adminProfileCheck = await supabaseRestRequest<{ id: string }[]>(
      `/profiles?id=eq.${encodeURIComponent(userId)}&select=id`,
      { useServiceRole: true },
    );
    if (adminProfileCheck.error) {
      return NextResponse.json(
        {
          error:
            process.env.NODE_ENV === 'development'
              ? `Profile lookup failed: ${existingProfile.error}`
              : 'Unable to verify your account status right now. Please try again.',
        },
        { status: 500 },
      );
    }
    if (adminProfileCheck.data?.length) {
      return NextResponse.json({ success: true, redirectTo: '/' });
    }
  } else if (existingProfile.data?.length) {
    return NextResponse.json({ success: true, redirectTo: '/' });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid onboarding payload.' }, { status: 400 });
  }

  const parsed = onboardingSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'Please check the highlighted fields.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const normalizedUsername = normalizeStudentUsername(data.username);
  const normalizedEnrollment = data.enrollmentNumber
    ? normalizeEnrollmentNumber(data.enrollmentNumber)
    : '';
  const normalizedContact = data.contactNumber ? normalizeContactNumber(data.contactNumber) : '';

  const collegeMatch = await resolveManualCollegeMatch({
    collegeName: data.collegeName,
    stateName: data.stateName,
    cityName: data.cityName,
    collegeId: data.collegeId || null,
    universityId: data.universityId || null,
    branchId: data.branchId || null,
    branchCode: data.branchCode || 'CSE',
  });

  if (!collegeMatch.ok) {
    return NextResponse.json(
      { error: collegeMatch.error, fieldErrors: { collegeName: [collegeMatch.error] } },
      { status: 400 },
    );
  }

  const validCollegeId = collegeMatch.collegeId;
  const validBranchId = collegeMatch.branchId;
  const semesterId = Math.max(1, Math.min(data.currentSemester, 8));
  const universityId = data.universityId ? data.universityId : null;

  // Duplicate check for email, username, and optional same-college enrollment number
  const [dupEmail, dupUsername, dupAdminUsername, dupEnrollment] = await Promise.all([
    supabaseRestRequest<{ user_id: string }[]>(
      `/student_private_details?email=eq.${encodeURIComponent(email)}&select=user_id`,
      { useServiceRole: true },
    ),
    supabaseRestRequest<{ id: string }[]>(
      `/profiles?username=ilike.${encodeURIComponent(normalizedUsername)}&select=id&limit=1`,
      { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
    ),
    supabaseRestRequest<{ id: string }[]>(
      `/profiles?admin_username=ilike.${encodeURIComponent(normalizedUsername)}&select=id&limit=1`,
      { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
    ),
    normalizedEnrollment
      ? supabaseRestRequest<{ user_id: string }[]>(
          `/student_private_details?college_id=eq.${encodeURIComponent(validCollegeId)}&enrollment_number=eq.${encodeURIComponent(normalizedEnrollment)}&select=user_id`,
          { useServiceRole: true },
        )
      : Promise.resolve({ data: [] as { user_id: string }[], error: null }),
  ]);

  if (dupEmail.data?.length) {
    return NextResponse.json(
      { error: 'An account with this email address already exists.' },
      { status: 409 },
    );
  }

  if (dupUsername.data?.length || dupAdminUsername.data?.length) {
    return NextResponse.json(
      {
        error: `@${normalizedUsername} is already taken.`,
        fieldErrors: { username: ['Please choose another unique username.'] },
      },
      { status: 409 },
    );
  }

  if (dupEnrollment.data?.length) {
    return NextResponse.json(
      {
        error: 'This enrollment number is already registered at the selected college.',
        fieldErrors: {
          enrollmentNumber: ['This enrollment number is already linked to an account at this college.'],
        },
      },
      { status: 409 },
    );
  }

  const meta = verified.user.user_metadata ?? {};
  const rawAvatar =
    (typeof meta.avatar_url === 'string' && meta.avatar_url.startsWith('https://') && meta.avatar_url) ||
    (typeof meta.picture === 'string' && meta.picture.startsWith('https://') && meta.picture) ||
    null;

  let profileInsert = await supabaseRestRequest('/profiles', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=minimal',
    expectedErrorCodes: ['42703', 'PGRST204'],
    body: {
      id: userId,
      full_name: data.fullName,
      username: normalizedUsername,
      avatar_url: rawAvatar,
      bio: data.bio || '',
      college_id: validCollegeId,
      university_id: universityId,
      college_name_raw: collegeMatch.collegeNameRaw,
      college_name_normalized: collegeMatch.collegeNameNormalized,
      college_verification_status: collegeMatch.collegeVerificationStatus,
      branch_id: validBranchId,
      semester_id: semesterId,
      academic_year: data.academicYear,
      course_type: data.courseType,
      degree_name: data.degreeName,
      department_name: data.departmentName || '',
      graduation_year: data.graduationYear,
      country: data.country || 'India',
      state_name: data.stateName,
      city_name: data.cityName,
      skills: data.skills ?? [],
      interests: data.interests ?? [],
      role: 'student',
      show_college_publicly: data.showCollegePublicly,
      show_branch_publicly: data.showBranchPublicly,
      show_semester_publicly: data.showSemesterPublicly,
      email_verified: true,
    },
  });

  if (profileInsert.error && (profileInsert.code === '42703' || profileInsert.code === 'PGRST204')) {
    profileInsert = await supabaseRestRequest('/profiles', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=minimal',
      body: {
        id: userId,
        full_name: data.fullName,
        avatar_url: rawAvatar,
        bio: data.bio || '',
        college_id: validCollegeId,
        branch_id: validBranchId,
        semester_id: semesterId,
        academic_year: data.academicYear,
        role: 'student',
        show_college_publicly: data.showCollegePublicly,
        show_branch_publicly: data.showBranchPublicly,
        show_semester_publicly: data.showSemesterPublicly,
        email_verified: true,
      },
    });
  }

  if (profileInsert.error) {
    return NextResponse.json(
      { error: 'Unable to initialize your academic profile. Please try again.' },
      { status: 500 },
    );
  }

  const privateInsert = await supabaseRestRequest('/student_private_details', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=minimal',
    body: {
      user_id: userId,
      college_id: validCollegeId,
      email,
      contact_number: normalizedContact || null,
      enrollment_number: normalizedEnrollment || null,
    },
  });

  if (privateInsert.error) {
    await supabaseRestRequest(`/profiles?id=eq.${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      useServiceRole: true,
    });
    if (privateInsert.code === '23502') {
      return NextResponse.json(
        {
          error:
            'Please provide both contact number and enrollment number (or apply migration 0014_all_india_network.sql to make them optional).',
        },
        { status: 400 },
      );
    }
    return NextResponse.json(
      {
        error:
          'This enrollment number or email is already associated with an existing account at this college.',
      },
      { status: 409 },
    );
  }

  const prefsInsert = await supabaseRestRequest('/user_preferences', {
    method: 'POST',
    accessToken: verified.accessToken,
    prefer: 'resolution=merge-duplicates,return=minimal',
    body: {
      user_id: userId,
      theme_mode: 'light',
      accent_color: 'blue',
    },
  });

  if (prefsInsert.error) {
    await supabaseRestRequest('/user_preferences', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'resolution=merge-duplicates,return=minimal',
      body: {
        user_id: userId,
        theme_mode: 'light',
        accent_color: 'blue',
      },
    });
  }

  return NextResponse.json(
    {
      success: true,
      redirectTo: '/',
    },
    { status: 201 },
  );
}
