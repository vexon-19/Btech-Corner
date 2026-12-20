import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ContextualGuestAccess } from '@/components/auth/ContextualGuestAccess';
import { getShreeSettings, resolveShreeProvider } from '@/lib/shree-ai';
import { getAuthSessionState } from '@/lib/supabase/session';
import { ShreeStudioView } from '@/features/shree/ShreeStudioView';
import type { ShreePublicConfig } from '@/types/shree';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'SHREE AI · Official Study Companion',
  description:
    'Chat with SHREE AI for verified BTech Corner study resources, step-by-step engineering concepts, Hinglish support, and coding guidance.',
};

export default async function AIAssistantPage() {
  const sessionState = await getAuthSessionState();
  if (sessionState.status === 'unauthenticated') {
    return <ContextualGuestAccess variant="ai-assistant" nextPath="/ai-assistant" />;
  }
  if (sessionState.status === 'needs_onboarding') {
    redirect('/onboarding?next=%2Fai-assistant');
  }

  const [settings, provider] = await Promise.all([
    getShreeSettings(),
    Promise.resolve(resolveShreeProvider()),
  ]);

  const initialConfig: ShreePublicConfig = {
    enabled: settings.shreeEnabled,
    welcomeMessage: settings.welcomeMessage,
    suggestedPrompts: settings.suggestedPrompts,
    aiConfigured: provider.configured,
    providerLabel: provider.providerLabel,
    isAuthenticated: sessionState.status === 'ready',
    userSummary:
      sessionState.status === 'ready'
        ? {
            firstName:
              sessionState.context.profile.fullName.trim().split(' ')[0] || 'Student',
            branchShortName: sessionState.context.branch.shortName,
            semesterLabel: sessionState.context.semester.label,
            collegeShortName: sessionState.context.college.shortName,
          }
        : null,
  };

  return <ShreeStudioView initialConfig={initialConfig} />;
}
