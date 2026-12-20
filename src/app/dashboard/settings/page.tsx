import type { Metadata } from 'next';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { ProfileSettingsPanel } from '@/features/dashboard/ProfileSettingsPanel';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Profile & Theme Settings',
  description: 'Manage your BTech Corner appearance preferences and public visibility settings.',
};

export default async function DashboardSettingsPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) return null;

  return <ProfileSettingsPanel context={ctx} />;
}
