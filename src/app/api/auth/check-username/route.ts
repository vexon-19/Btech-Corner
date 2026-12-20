import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { isSupabaseAdminConfigured, isSupabaseConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import {
  isValidStudentUsername,
  normalizeStudentUsername,
  RESERVED_STUDENT_USERNAMES,
} from '@/lib/validations/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`check-username:${ip}`, 30, 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { available: false, reason: 'Rate limit exceeded. Wait a moment.' },
      { status: 429 },
    );
  }

  const { searchParams } = new URL(request.url);
  const raw = searchParams.get('username') ?? '';
  const excludeUserId = (searchParams.get('excludeUserId') ?? '').trim();
  const normalized = normalizeStudentUsername(raw);

  if (!normalized || normalized.length < 3) {
    return NextResponse.json({
      available: false,
      normalized,
      reason: 'Username must be at least 3 characters.',
    });
  }

  if (RESERVED_STUDENT_USERNAMES.has(normalized)) {
    return NextResponse.json({
      available: false,
      normalized,
      reason: 'This username is reserved.',
    });
  }

  if (!isValidStudentUsername(normalized)) {
    return NextResponse.json({
      available: false,
      normalized,
      reason: 'Use 3–30 lowercase letters, numbers, underscores, or hyphens.',
    });
  }

  if (!isSupabaseConfigured() || !isSupabaseAdminConfigured()) {
    return NextResponse.json({ available: true, normalized, fallback: true });
  }

  const [usernameRes, adminUsernameRes] = await Promise.all([
    supabaseRestRequest<{ id: string }[]>(
      `/profiles?username=ilike.${encodeURIComponent(normalized)}&select=id&limit=1`,
      { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
    ),
    supabaseRestRequest<{ id: string }[]>(
      `/profiles?admin_username=ilike.${encodeURIComponent(normalized)}&select=id&limit=1`,
      { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
    ),
  ]);

  if (usernameRes.error && (usernameRes.code === '42703' || usernameRes.code === 'PGRST204')) {
    return NextResponse.json({
      available: true,
      normalized,
      notice: 'Username uniqueness will be stored once migration 0013/0014 is applied.',
    });
  }

  const conflict =
    (usernameRes.data ?? []).find((row) => row.id !== excludeUserId) ??
    (adminUsernameRes.data ?? []).find((row) => row.id !== excludeUserId);

  if (conflict) {
    return NextResponse.json({
      available: false,
      normalized,
      reason: `@${normalized} is already taken.`,
    });
  }

  return NextResponse.json({ available: true, normalized });
}
