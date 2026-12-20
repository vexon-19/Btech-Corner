import type { Metadata } from 'next';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { lookupTeamForJoin } from '@/lib/teams';
import { InviteJoinClient } from '@/features/teams/InviteJoinClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Join Team Invitation',
  description: 'Review team details and join via BTech Corner invitation link.',
};

export default async function TeamInviteJoinPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const ctx = await getAuthenticatedContext();
  const lookup = await lookupTeamForJoin({ code }, ctx);

  return (
    <InviteJoinClient
      code={code.toUpperCase()}
      team={lookup.team}
      schemaMissing={lookup.schemaMissing}
      isAuthenticated={Boolean(ctx)}
    />
  );
}
