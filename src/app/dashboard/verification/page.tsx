import type { Metadata } from 'next';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { VerificationRequestPanel } from '@/features/dashboard/VerificationRequestPanel';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Student Verification',
  description: 'Optionally verify your college identity for a BTech Corner verification badge.',
};

export default async function DashboardVerificationPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) return null;

  return <VerificationRequestPanel context={ctx} />;
}
