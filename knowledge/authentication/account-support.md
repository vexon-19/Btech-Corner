---
id: authentication/account-support
title: Account Support, Verification and Dashboard Access
category: authentication
audience: all
routes: /dashboard, /dashboard/peers, /login, /onboarding, /api/auth/resend-verification
last_verified: 2026-12-16
version: 1.0.0
keywords: dashboard, verify email, resend email, suspended, branch peers, change branch, change college, admin access denied
---

# Account Support & Access Troubleshooting

## Resending Email Verification (`/login` -> `POST /api/auth/resend-verification`)
If you created an email/password account and did not verify it yet:
- Use the **Resend verification** option on `/login` (`4` requests per `10 minutes` rate limit) and check both Inbox and Spam folders.
- Clicking the link opens `/auth/confirm`, marks `email_verified = true`, and unlocks `/dashboard` and `/dashboard/upload`.

## Student Dashboard Scope (`/dashboard` & `/dashboard/peers`)
- **Dashboard (`/dashboard`)** shows personal contribution stats, recent approved notes in your college/branch, recently viewed items, bookmarks, recent branch/cross-branch discussions, active published college/branch announcements (`announcements`), and personal notifications (`notifications`).
- **Branch Peers (`/dashboard/peers`)** lists active non-suspended peers sharing your `college_id` and `branch_id`, respecting each peer's `show_college_publicly`, `show_branch_publicly`, and `show_semester_publicly` visibility choices (never exposing phone, email, or enrollment numbers).

## Restricted Self-Service Actions
- **Changing College, Branch, or Enrollment Number**: Trigger protection prevents students from modifying `college_id`, `branch_id`, `role`, `is_suspended`, or private enrollment rows directly. If entered incorrectly during onboarding/registration, reach out to an administrator.
- **Suspended Accounts**: Suspended profiles cannot access `/dashboard`, `/api/shree/chat`, upload resources, or create community posts, and see an **Account Suspended** notice directing them to `/contact`.
- **Admin Button Access**: Normal `student` (and `moderator`) roles visiting `/admin` or `/admin/login` see **Access Denied** (`AdminAccessDeniedCard`) — only `admin` and `super_admin` roles may open `/admin`.
