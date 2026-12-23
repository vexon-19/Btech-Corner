import { NextResponse } from 'next/server';
import { requireAdminApiContext } from '@/lib/admin-auth';
import { getAdminStudentsList } from '@/lib/admin-data';

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  // Neutralize spreadsheet formula injection for untrusted text cells
  const str = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(request: Request) {
  const auth = await requireAdminApiContext();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get('q') || '').trim().toLowerCase();
  const branchId = searchParams.get('branchId') || '';
  const branchIdsParam = (searchParams.get('branchIds') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const semesterId = Number(searchParams.get('semesterId') || '0');
  const status = searchParams.get('status') || 'all';
  const exportFormat = searchParams.get('export');

  let students = await getAdminStudentsList();

  if (q) {
    students = students.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        (s.email && s.email.toLowerCase().includes(q)) ||
        s.branchName.toLowerCase().includes(q) ||
        (s.enrollmentNumber && s.enrollmentNumber.toLowerCase().includes(q)),
    );
  }
  if (branchIdsParam.length > 0) {
    const allowed = new Set(branchIdsParam);
    students = students.filter((s) => allowed.has(s.branchId));
  } else if (branchId) {
    students = students.filter((s) => s.branchId === branchId);
  }
  if (semesterId > 0) {
    students = students.filter((s) => s.semesterId === semesterId);
  }
  if (status === 'active') {
    students = students.filter((s) => !s.isSuspended && s.emailVerified);
  } else if (status === 'suspended') {
    students = students.filter((s) => s.isSuspended);
  } else if (status === 'unverified') {
    students = students.filter((s) => !s.emailVerified);
  }

  if (exportFormat === 'csv') {
    const header = [
      'Student ID',
      'Full Name',
      'Role',
      'Branch',
      'Semester',
      'Academic Year',
      'Email Verified',
      'Status',
      'Approved Uploads',
      'Total Uploads',
      'Community Posts',
      'Joined At',
    ];
    const rows = students.map((s) => [
      s.id,
      s.fullName,
      s.role,
      s.branchName,
      s.semesterLabel,
      s.academicYear,
      s.emailVerified ? 'Yes' : 'No',
      s.isSuspended ? 'Suspended' : 'Active',
      s.approvedCount,
      s.uploadedCount,
      s.discussionCount + s.replyCount,
      s.createdAt,
    ]);
    const csv = [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="btech-corner-students-summary.csv"',
      },
    });
  }

  return NextResponse.json({ students });
}
