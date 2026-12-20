import type { Metadata } from 'next';
import { getAcademicCatalog } from '@/lib/academics';
import { requireAdminPageContext } from '@/lib/admin-auth';
import { getAdminAnnouncementsData } from '@/lib/admin-data';
import { AdminAnnouncementsView } from '@/features/admin/AdminAnnouncementsView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Announcement Management',
  description: 'Publish platform-wide and branch-targeted announcements with scheduled expiry.',
};

export default async function AdminAnnouncementsPage() {
  await requireAdminPageContext();
  const [announcements, catalog] = await Promise.all([
    getAdminAnnouncementsData(),
    getAcademicCatalog(),
  ]);

  return (
    <AdminAnnouncementsView
      initialAnnouncements={announcements}
      branches={catalog.branches}
      semesters={catalog.semesters}
    />
  );
}
