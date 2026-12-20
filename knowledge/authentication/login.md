---
id: authentication/login
title: Student Login, OAuth and Password Recovery
category: authentication
audience: all
routes: /login, /auth/callback, /auth/confirm, /forgot-password, /reset-password, /api/auth/login, /api/auth/logout
last_verified: 2026-12-16
version: 1.0.0
keywords: login, sign in, google oauth, github oauth, remember me, forgot password, reset password, logout
---

# Student Login, OAuth & Password Recovery

Students sign in at `/login` using **Email & Password** or **Google / GitHub OAuth**. Administrators have a separate login portal at `/admin/login`.

## Login Methods (`/login`)
- **Email & Password (`POST /api/auth/login`)**: Supports optional `Remember me` (`bc_session_remember`, 30-day refresh/remember cookies when checked). Redirects by role via `getRoleRedirectPath()`: `student` -> `/dashboard`, `moderator` -> `/moderator`, `admin`/`super_admin` -> `/admin`.
- **Google & GitHub OAuth (`SocialAuthButtons`)**: Calls Supabase `signInWithOAuth` with `redirectTo: <origin>/auth/callback`. `/auth/callback` exchanges the PKCE code for a session, verifies profile status, routes incomplete accounts to `/onboarding`, blocks suspended accounts, and sets `httpOnly` session cookies (`bc_access_token`, `bc_refresh_token`, `bc_session_remember`).
- **Rate Limiting**: Student login allows 15 attempts per 5 minutes per client IP before returning `429`.

## Password Recovery
1. Visit `/forgot-password`, enter the registered email (`POST /api/auth/forgot-password`; 5 requests / 10 min limit).
2. Open the email link routed through `/auth/confirm?next=/reset-password`.
3. Set and confirm the new strong password on `/reset-password` (`POST /api/auth/reset-password`, requires >= 8 chars with uppercase, lowercase, and digit).

## Logging Out (`POST /api/auth/logout`)
Clicking **Logout** / **Sign Out** in the navbar avatar dropdown or Dashboard sidebar invokes Supabase logout and clears SSR + custom `bc_*` cookies.
