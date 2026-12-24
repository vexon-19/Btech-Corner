import { redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import { isAdminRole, isStaffRole, isSuperAdminRole } from '@/lib/roles';
import { getAuthSessionState } from '@/lib/supabase/session';
import type { AuthenticatedContext } from '@/types/auth';

export { isAdminRole, isStaffRole, isSuperAdminRole };

/**
 * Server Component route guard for protected `/admin/*` pages.
 * Always verifies authenticated session + live database role from Supabase.
 */
export async function requireAdminPageContext(): Promise<AuthenticatedContext> {
  const sessionState = await getAuthSessionState();

  if (sessionState.status === 'unauthenticated') {
    redirect('/admin/login');
  }
  if (sessionState.status === 'profile_unavailable') {
    redirect('/dashboard');
  }
  if (sessionState.status === 'needs_onboarding') {
    redirect('/onboarding');
  }

  const ctx = sessionState.context;
  if (ctx.profile.isSuspended) {
    redirect('/login?error=suspended');
  }
  if (!isAdminRole(ctx.profile.role)) {
    redirect('/admin/login');
  }

  return ctx;
}

/**
 * API route guard enforcing authenticated Admin or Super Admin role server-side.
 * Returns either `{ ok: true, ctx }` or `{ ok: false, response }`.
 */
export async function requireAdminApiContext(options: {
  requireSuperAdmin?: boolean;
} = {}): Promise<
  | { ok: true; ctx: AuthenticatedContext }
  | { ok: false; response: NextResponse }
> {
  const sessionState = await getAuthSessionState();
  if (sessionState.status === 'unauthenticated') {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Administrator authentication required.' }, { status: 401 }),
    };
  }
  if (sessionState.status === 'profile_unavailable') {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Temporarily unable to verify administrator profile.' },
        { status: 503 },
      ),
    };
  }
  if (sessionState.status === 'needs_onboarding') {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Account setup incomplete.' }, { status: 403 }),
    };
  }

  const ctx = sessionState.context;
  if (ctx.profile.isSuspended) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Account is suspended.' }, { status: 403 }),
    };
  }

  if (options.requireSuperAdmin) {
    if (!isSuperAdminRole(ctx.profile.role)) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: 'Super Admin privileges required for this operation.' },
          { status: 403 },
        ),
      };
    }
  } else if (!isAdminRole(ctx.profile.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Administrator privileges required.' },
        { status: 403 },
      ),
    };
  }

  return { ok: true, ctx };
}
