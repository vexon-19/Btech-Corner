import type { Metadata } from 'next';
import { getAcademicCatalog } from '@/lib/academics';
import { getMyUploadedResources, getResourceCategories } from '@/lib/resources';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { MyUploadsManager } from '@/features/resources/MyUploadsManager';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'My Uploads',
  description: 'Track approval status, edit pending submissions, or manage your academic uploads.',
};

export default async function MyUploadsPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) return null;

  const [uploads, categories, catalog] = await Promise.all([
    getMyUploadedResources(ctx),
    getResourceCategories(),
    getAcademicCatalog(),
  ]);

  return (
    <MyUploadsManager
      initialUploads={uploads}
      categories={categories}
      semesters={catalog.semesters}
    />
  );
}
