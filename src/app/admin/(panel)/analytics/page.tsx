import type { Metadata } from 'next';
import { requireAdminPageContext } from '@/lib/admin-auth';
import { getAdminAnalyticsData } from '@/lib/admin-data';
import { AdminAnalyticsView } from '@/features/admin/AdminAnalyticsView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Website Analytics',
  description: 'Registration, upload, download, and engagement analytics for BTech Corner.',
};

export default async function AdminAnalyticsPage() {
  await requireAdminPageContext();
  const bundle = await getAdminAnalyticsData('30d');

  return <AdminAnalyticsView initialBundle={bundle} />;
}
