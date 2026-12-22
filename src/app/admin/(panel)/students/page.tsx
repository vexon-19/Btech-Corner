import type { Metadata } from 'next';
import { getAcademicCatalog } from '@/lib/academics';
import { requireAdminPageContext } from '@/lib/admin-auth';
import { getAdminStudentsList } from '@/lib/admin-data';
import { AdminStudentsView } from '@/features/admin/AdminStudentsView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Student Management',
  description: 'Inspect student accounts, academic cohorts, moderation history, and suspensions.',
};

export default async function AdminStudentsPage() {
  const ctx = await requireAdminPageContext();
  const [students, catalog] = await Promise.all([
    getAdminStudentsList(),
    getAcademicCatalog(),
  ]);

  return (
    <AdminStudentsView
      initialStudents={students}
      branches={catalog.branches}
      semesters={catalog.semesters}
      currentAdminId={ctx.userId}
      currentAdminRole={ctx.profile.role}
    />
  );
}
