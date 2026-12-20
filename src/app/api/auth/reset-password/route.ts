import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { supabaseAuthRequest } from '@/lib/supabase/rest';
import { resolveServerAuthUser } from '@/lib/supabase/session';
import { resetPasswordSchema } from '@/lib/validations/auth';

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Authentication backend is not configured yet.' },
      { status: 503 },
    );
  }

  const verified = await resolveServerAuthUser();

  if (!verified) {
    return NextResponse.json(
      { error: 'Your recovery session has expired. Request a new password reset link.' },
      { status: 401 },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid payload.' }, { status: 400 });
  }

  const parsed = resetPasswordSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'Password does not meet security requirements.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const updateRes = await supabaseAuthRequest('/user', {
    method: 'PUT',
    accessToken: verified.accessToken,
    body: { password: parsed.data.password },
  });

  if (updateRes.error) {
    return NextResponse.json({ error: updateRes.error }, { status: 400 });
  }

  return NextResponse.json({
    success: true,
    message: 'Password updated successfully.',
  });
}
