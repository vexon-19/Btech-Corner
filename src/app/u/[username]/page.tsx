import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { getPublicStudentProfile } from '@/lib/student-profiles';
import { PublicProfileView } from '@/features/profile/PublicProfileView';

export const dynamic = 'force-dynamic';

interface PublicProfilePageProps {
  params: Promise<{ username: string }>;
}

export async function generateMetadata({ params }: PublicProfilePageProps): Promise<Metadata> {
  const { username } = await params;
  const profile = await getPublicStudentProfile(username, null);
  if (!profile) {
    return { title: 'Student Profile Not Found' };
  }
  return {
    title: `${profile.fullName}${profile.username ? ` (@${profile.username})` : ''} — BTech Corner`,
    description: profile.bio || `${profile.fullName}'s engineering student profile on BTech Corner.`,
  };
}

export default async function PublicStudentProfilePage({ params }: PublicProfilePageProps) {
  const { username } = await params;
  const viewer = await getAuthenticatedContext();
  const profile = await getPublicStudentProfile(username, viewer?.userId ?? null);

  if (!profile) {
    notFound();
  }

  return <PublicProfileView profile={profile} isAuthenticated={Boolean(viewer)} />;
}
