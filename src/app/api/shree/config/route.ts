import { NextResponse } from 'next/server';
import { getShreeSettings, resolveShreeProvider } from '@/lib/shree-ai';
import { AUTH_NO_STORE_HEADERS } from '@/lib/supabase/cookies';
import { getAuthSessionState } from '@/lib/supabase/session';
import type { ShreePublicConfig } from '@/types/shree';

export const dynamic = 'force-dynamic';

export async function GET() {
  const [settings, provider, sessionState] = await Promise.all([
    getShreeSettings(),
    Promise.resolve(resolveShreeProvider()),
    getAuthSessionState(),
  ]);

  const userSummary =
    sessionState.status === 'ready'
      ? {
          firstName:
            sessionState.context.profile.fullName.trim().split(' ')[0] || 'Student',
          branchShortName: sessionState.context.branch.shortName,
          semesterLabel: sessionState.context.semester.label,
          collegeShortName: sessionState.context.college.shortName,
        }
      : null;

  const payload: ShreePublicConfig = {
    enabled: settings.shreeEnabled,
    welcomeMessage: settings.welcomeMessage,
    suggestedPrompts: settings.suggestedPrompts,
    aiConfigured: provider.configured,
    providerLabel: provider.providerLabel,
    isAuthenticated: sessionState.status === 'ready',
    userSummary,
  };

  return NextResponse.json(payload, {
    headers: AUTH_NO_STORE_HEADERS,
  });
}
