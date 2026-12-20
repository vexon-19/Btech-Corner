---
id: website/admin-and-moderation
title: Moderation Queue and Admin Control Center Overview
category: website
audience: staff
routes: /moderator, /admin, /admin/login, /admin/students, /admin/resources, /admin/community, /admin/reports, /admin/shree, /admin/settings
last_verified: 2026-12-16
version: 1.0.0
keywords: moderator, admin panel, admin login, super admin, rbac, review queue, reports center, audit logs
---

# Moderation (`/moderator`) & Admin Control Center (`/admin`) Overview

*(Operational access is enforced strictly server-side; SHREE never grants admin access or data to students.)*

## Moderator Workspace (`/moderator`)
- Accessible to verified `moderator`, `admin`, and `super_admin` roles (`isStaffRole`).
- Allows inspecting pending resource files (`/api/resources/[id]/file?mode=preview`), approving uploads (`POST /api/moderation/resources/[id]`), rejecting with feedback (>= 8 chars), deleting resources, and resolving or dismissing resource reports (`POST /api/moderation/reports/[id]`).
- **Moderators cannot enter `/admin` or view `admin_audit_logs` or `student_private_details`.**

## Admin Control Center (`/admin` & `/admin/login`)
- Requires explicit `admin` or `super_admin` role (`requireAdminPageContext` & `requireAdminApiContext`), authenticated via username + password at `/admin/login`.
- Modules: Overview (`/admin`), Students (`/admin/students`), Resources (`/admin/resources`), Community (`/admin/community`), Reports Center (`/admin/reports`), Contributors (`/admin/contributors`), Analytics (`/admin/analytics`), Announcements (`/admin/announcements`), immutable Audit Logs (`/admin/audit-logs`), privacy-safe SHREE Controls (`/admin/shree`), and Settings & RBAC (`/admin/settings`).
- **Super Admin Exclusive**: Promoting/demoting roles via `PATCH /api/admin/roles` and suspending/restoring `admin` accounts requires `role = 'super_admin'`. Self-demotion and suspending `super_admin` are blocked.
