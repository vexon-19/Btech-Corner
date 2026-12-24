import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { ProfileUnavailableNotice } from '@/components/auth/ProfileUnavailableNotice';
import { getDiscussionDetail } from '@/lib/community';
import { getAuthSessionState } from '@/lib/supabase/session';
import { DiscussionThreadView } from '@/features/community/DiscussionThreadView';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const sessionState = await getAuthSessionState();
  if (sessionState.status !== 'ready') {
    return { title: 'Community Discussion' };
  }
  const detail = await getDiscussionDetail(sessionState.context, id);
  if (!detail) {
    return { title: 'Discussion Not Found' };
  }
  return {
    title: detail.thread.title,
    description: detail.thread.body.slice(0, 150),
  };
}

export default async function CommunityThreadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const sessionState = await getAuthSessionState();

  if (sessionState.status === 'unauthenticated') {
    redirect(`/login?next=${encodeURIComponent(`/community/${id}`)}`);
  }
  if (sessionState.status === 'profile_unavailable') {
    return <ProfileUnavailableNotice retryHref={`/community/${encodeURIComponent(id)}`} />;
  }
  if (sessionState.status === 'needs_onboarding') {
    redirect('/onboarding');
  }

  const detail = await getDiscussionDetail(sessionState.context, id);
  if (!detail) {
    notFound();
  }

  return (
    <section className="relative min-h-[78vh] overflow-hidden border-b border-[var(--glass-stroke)] py-12 lg:py-16">
      <div className="mx-auto max-w-[1120px] px-5 sm:px-8 lg:px-12">
        <DiscussionThreadView initialDetail={detail} />
      </div>
    </section>
  );
}
