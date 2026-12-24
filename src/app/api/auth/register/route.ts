import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { getRequestOrigin, getSiteUrl, isSupabaseAdminConfigured, isSupabaseConfigured } from '@/lib/supabase/config';
import {
  supabaseAuthRequest,
  supabaseRestRequest,
  type SupabaseAuthUser,
} from '@/lib/supabase/rest';
import { uploadNetworkMediaObject } from '@/lib/supabase/storage';
import { resolveManualCollegeMatch } from '@/lib/universities';
import {
  normalizeContactNumber,
  normalizeEnrollmentNumber,
  normalizeStudentUsername,
  registerSchema,
} from '@/lib/validations/auth';

interface SignupResponse {
  id?: string;
  user?: SupabaseAuthUser;
}

function parseOptionalImageDataUrl(dataUrl: string | null | undefined): {
  buffer: Buffer;
  contentType: string;
  ext: string;
} | null {
  if (!dataUrl) return null;
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const rawMime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.byteLength === 0 || buffer.byteLength > 1_500_000) return null;
  const ext = rawMime === 'image/png' ? 'png' : rawMime === 'image/webp' ? 'webp' : 'jpg';
  return { buffer, contentType: rawMime, ext };
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`register:${ip}`, 8, 10 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many registration attempts. Please try again in ${limit.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  if (!isSupabaseConfigured() || !isSupabaseAdminConfigured()) {
    return NextResponse.json(
      {
        code: 'SUPABASE_NOT_CONFIGURED',
        error:
          'Student registration requires Supabase authentication and database environment variables to be configured.',
      },
      { status: 503 },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  const parsed = registerSchema.safeParse(rawBody);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    return NextResponse.json(
      {
        error: 'Please check the highlighted registration fields.',
        fieldErrors,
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

  // Resolve manually entered college name safely against existing approved colleges
  // (or map unmatched entries to the single inactive UNVERIFIED-MANUAL sentinel).
  // Never creates duplicate rows in public.colleges and never auto-verifies.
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

  // Duplicate checks: email, username, and optional same-college enrollment number
  const [existingEmail, existingUsername, existingAdminUsername, existingEnrollment] =
    await Promise.all([
      supabaseRestRequest<{ user_id: string }[]>(
        `/student_private_details?email=eq.${encodeURIComponent(data.email)}&select=user_id`,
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

  if (existingEmail.data?.length) {
    return NextResponse.json(
      {
        error: 'An account with this email address already exists.',
        fieldErrors: { email: ['This email address is already registered.'] },
      },
      { status: 409 },
    );
  }

  if (existingUsername.data?.length || existingAdminUsername.data?.length) {
    return NextResponse.json(
      {
        error: `@${normalizedUsername} is already taken. Please choose another username.`,
        fieldErrors: { username: ['This username is already taken.'] },
      },
      { status: 409 },
    );
  }

  if (existingEnrollment.data?.length) {
    return NextResponse.json(
      {
        error: 'This enrollment number is already registered at the selected college.',
        fieldErrors: {
          enrollmentNumber: ['An account with this enrollment number already exists for this college.'],
        },
      },
      { status: 409 },
    );
  }

  const requestOrigin = getRequestOrigin(request);
  const siteUrl = getSiteUrl(requestOrigin);

  // Sign up via Supabase Auth (triggers native verification email)
  const redirectUrl = encodeURIComponent(`${siteUrl}/auth/confirm`);
  const signupRes = await supabaseAuthRequest<SignupResponse>(
    `/signup?redirect_to=${redirectUrl}`,
    {
      method: 'POST',
      body: {
        email: data.email,
        password: data.password,
        data: {
          full_name: data.fullName,
          username: normalizedUsername,
        },
      },
    },
  );

  const createdUser =
    signupRes.data?.user ?? (signupRes.data?.id ? (signupRes.data as unknown as SupabaseAuthUser) : null);

  if (signupRes.error || !createdUser?.id) {
    return NextResponse.json(
      { error: signupRes.error || 'Could not complete student registration.' },
      { status: signupRes.status >= 400 ? signupRes.status : 400 },
    );
  }

  // Supabase returns identities=[] without throwing when user already exists & confirmation is enabled
  const maybeIdentities = (createdUser as { identities?: unknown[] }).identities;
  if (Array.isArray(maybeIdentities) && maybeIdentities.length === 0) {
    return NextResponse.json(
      {
        error: 'An account with this email address already exists.',
        fieldErrors: { email: ['This email address is already registered.'] },
      },
      { status: 409 },
    );
  }

  const userId = createdUser.id;

  let uploadedAvatarUrl: string | null = null;
  const parsedAvatar = parseOptionalImageDataUrl(data.avatarDataUrl);
  if (parsedAvatar) {
    const objectPath = `avatars/${userId}/profile-${Date.now()}.${parsedAvatar.ext}`;
    const up = await uploadNetworkMediaObject(
      objectPath,
      parsedAvatar.buffer,
      parsedAvatar.contentType,
    );
    if (up.ok) {
      uploadedAvatarUrl = `/api/network/media?path=${encodeURIComponent(up.path)}`;
    }
  }

  // Insert normalized profile with full nationwide fields, falling back if 0014 columns not yet applied
  let profileInsert = await supabaseRestRequest('/profiles', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=minimal',
    expectedErrorCodes: ['42703', 'PGRST204'],
    body: {
      id: userId,
      full_name: data.fullName,
      username: normalizedUsername,
      avatar_url: uploadedAvatarUrl,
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
      email_verified: Boolean(createdUser.email_confirmed_at),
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
        avatar_url: uploadedAvatarUrl,
        bio: data.bio || '',
        college_id: validCollegeId,
        branch_id: validBranchId,
        semester_id: semesterId,
        academic_year: data.academicYear,
        role: 'student',
        show_college_publicly: data.showCollegePublicly,
        show_branch_publicly: data.showBranchPublicly,
        show_semester_publicly: data.showSemesterPublicly,
        email_verified: Boolean(createdUser.email_confirmed_at),
      },
    });
  }

  if (profileInsert.error) {
    await supabaseAuthRequest(`/admin/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      useServiceRole: true,
    });
    return NextResponse.json(
      { error: 'Unable to initialize student academic profile. Please try again.' },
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
      email: data.email,
      contact_number: normalizedContact || null,
      enrollment_number: normalizedEnrollment || null,
    },
  });

  if (privateInsert.error) {
    await supabaseAuthRequest(`/admin/users/${encodeURIComponent(userId)}`, {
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
          'This email or enrollment number is already associated with an existing account at this college.',
      },
      { status: 409 },
    );
  }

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

  return NextResponse.json(
    {
      success: true,
      requiresEmailVerification: !createdUser.email_confirmed_at,
      email: data.email,
      username: normalizedUsername,
      message: createdUser.email_confirmed_at
        ? 'Account created and verified. You can now sign in.'
        : 'Registration successful! Please verify your email address from your inbox before signing in.',
    },
    { status: 201 },
  );
}
