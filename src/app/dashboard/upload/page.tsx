import type { Metadata } from 'next';
import { getAcademicCatalog } from '@/lib/academics';
import { getResourceCategories } from '@/lib/resources';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { ResourceUploadForm } from '@/features/resources/ResourceUploadForm';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Upload Resource',
  description: 'Submit notes, PYQs, practical manuals, or study materials for review.',
};

async function getServerMaxUploadMb(): Promise<number> {
  if (!isSupabaseAdminConfigured()) return 25;
  const res = await supabaseRestRequest<{ max_upload_mb?: number }[]>(
    '/platform_settings?id=eq.1&select=max_upload_mb&limit=1',
    { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205', '42703', 'PGRST204'] },
  );
  const raw = res.data?.[0]?.max_upload_mb;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 1 && raw <= 100) {
    return raw;
  }
  return 25;
}

export default async function DashboardUploadPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) return null;

  const [categories, catalog, maxUploadMb] = await Promise.all([
    getResourceCategories(),
    getAcademicCatalog(),
    getServerMaxUploadMb(),
  ]);

  return (
    <ResourceUploadForm
      context={ctx}
      categories={categories}
      semesters={catalog.semesters}
      maxUploadMb={maxUploadMb}
    />
  );
}
