import type { Metadata } from 'next';
import { requireAdminPageContext } from '@/lib/admin-auth';
import { getAdminAnalyticsData } from '@/lib/admin-data';
import { AdminOverviewView } from '@/features/admin/AdminOverviewView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Overview',
  description: 'Real-time overview of students, academic resources, moderation queues, and telemetry.',
};

export default async function AdminOverviewPage() {
  const ctx = await requireAdminPageContext();
  const bundle = await getAdminAnalyticsData('30d');

  return <AdminOverviewView initialBundle={bundle} adminName={ctx.profile.fullName} />;
}
