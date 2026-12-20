---
id: authentication/profile
title: My Profile, Avatar Upload and Privacy Settings
category: authentication
audience: authenticated
routes: /profile, /dashboard/profile, /dashboard/settings, /api/profile/avatar, /api/profile/privacy, /api/preferences
last_verified: 2026-12-16
version: 1.0.0
keywords: profile, avatar, photo, bio, theme, dark mode, accent color, visibility, privacy toggles, edit profile
---

# Profile, Avatar Photo & Account Settings

Signed-in students manage their identity at `/profile` (also `/dashboard/profile`, which redirects to `/profile`) and `/dashboard/settings`.

## My Profile Tabs (`/profile`)
1. **Overview**: Profile hero banner, academic identity, contribution KPI cards (Total Uploads, Approved, Pending Review, Helpful Votes), bookmarks shortcut, and activity summary.
2. **My Resources**: Filter uploaded files by `all`, `approved`, `pending_review`, and `rejected`.
3. **My Activity**: Recently viewed materials, platform notifications (`unread` indicator), and recent branch discussions.
4. **Bookmarks**: Saved approved resources with quick toggle to unbookmark.
5. **About Me**: Student bio and public visibility configuration summary.

## Editing Profile & Avatar (`EditProfileModal` & `/dashboard/settings`)
- **Profile Details (`PATCH /api/profile/privacy`)**: Update `fullName` (2–100 chars), `bio` (up to 240 chars), and visibility toggles (`showCollegePublicly`, `showBranchPublicly`, `showSemesterPublicly`).
- **Profile Photo (`POST` / `DELETE /api/profile/avatar`)**: Upload `PNG`, `JPG/JPEG`, or `WEBP` up to **3 MB** (`MAX_AVATAR_BYTES`) stored in the user-owned folder inside `profile-avatars`, or remove photo cleanly to restore initials avatar.
- **Theme & Accent (`PATCH /api/preferences`)**: Persist `theme_mode` (`light`, `dark`, `system`) and `accent_color` (`blue`, `violet`, `emerald`, `orange`) in `user_preferences`, plus local dark animated wave background preference (`btech-corner-dark-wave-bg`).
- **Locked Academic Fields**: `college_id`, `branch_id`, `semester_id`, `enrollment_number`, and `role` are read-only in profile settings (`trg_protect_profile_privileged_columns` enforces column protection in PostgreSQL).
