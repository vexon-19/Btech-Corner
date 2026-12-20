import type { UserRole } from '@/types/auth';

export function isSuperAdminRole(
  role: UserRole | string | null | undefined,
): boolean {
  return role === 'super_admin';
}

export function isAdminRole(
  role: UserRole | string | null | undefined,
): boolean {
  return role === 'admin' || role === 'super_admin';
}

export function isStaffRole(
  role: UserRole | string | null | undefined,
): boolean {
  return role === 'moderator' || role === 'admin' || role === 'super_admin';
}
