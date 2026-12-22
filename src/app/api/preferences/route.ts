import { NextResponse } from 'next/server';
import { AUTH_NO_STORE_HEADERS } from '@/lib/supabase/cookies';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { themePreferencesSchema } from '@/lib/validations/auth';

export async function GET() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json(
      { authenticated: false },
      { status: 401, headers: AUTH_NO_STORE_HEADERS },
    );
  }

  const preferencesStatus = ctx.preferencesStatus ?? 'loaded';

  return NextResponse.json(
    {
      authenticated: true,
      preferences: ctx.preferences,
      preferencesStatus,
      retryable: preferencesStatus === 'unavailable',
    },
    {
      headers: AUTH_NO_STORE_HEADERS,
    },
  );
}

export async function PATCH(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid preferences payload.' }, { status: 400 });
  }

  const parsed = themePreferencesSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid theme or accent option.' }, { status: 400 });
  }

  const upsertRes = await supabaseRestRequest('/user_preferences', {
    method: 'POST',
    accessToken: ctx.accessToken,
    prefer: 'resolution=merge-duplicates,return=minimal',
    body: {
      user_id: ctx.userId,
      theme_mode: parsed.data.mode,
      accent_color: parsed.data.accent,
    },
  });

  if (upsertRes.error) {
    return NextResponse.json(
      {
        error:
          process.env.NODE_ENV === 'development'
            ? `Unable to save preferences (${upsertRes.code ?? upsertRes.status}): ${upsertRes.error}`
            : 'Unable to save theme preferences right now.',
      },
      { status: 500 },
    );
  }

  return NextResponse.json(
    {
      success: true,
      preferences: parsed.data,
    },
    { headers: AUTH_NO_STORE_HEADERS },
  );
}
