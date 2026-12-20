---
id: website/navigation
title: Website Navigation and Route Map
category: website
audience: all
routes: /, /about, /resources, /community, /contributors, /founder, /contact, /report-bug, /ai-assistant, /dashboard, /profile
last_verified: 2026-12-16
version: 1.0.0
keywords: navigation, navbar, footer, sidebar, links, menu, routes, where is, how to open, admin button, report bug
---

# BTech Corner — Navigation & Route Map

## Top Navigation Bar (`SiteHeader`)
- **Brand Logo (`/`)**: Clicking the top-left `BC` symbol returns to the Homepage.
- **Primary Links**: `Home` (`/`), `About` (`/about`), `Resources` (`/resources`), `Community` (`/community`), `Contributors` (`/contributors`), `Founder` (`/founder`), `Contact` (`/contact`).
- **Logged-Out Actions**: `Login` (`/login`) and `Get Started` (`/register`).
- **Logged-In Menu (`ProfileAvatarMenu`)**: Circular avatar dropdown showing full name, email, college, `My Profile` (`/profile`), `Account Settings` (`/dashboard/settings`), `My Uploads` (`/dashboard/uploads`), `My Bookmarks` (`/dashboard/bookmarks`), `Overview Dashboard` (`/dashboard`), Moderation Queue (`/moderator`, staff only), and `Logout`.

## Footer Links (`SiteFooter`)
- **Platform**: `About Mission` (`/about`), `Resource Library` (`/resources`), `Community Hub` (`/community`), `Top Contributors` (`/contributors`), `AI Study Assistant` (`/ai-assistant`), `Founder Story` (`/founder`).
- **Student Portal & Support**: `Sign In` (`/login`), `Register Account` (`/register`), `Student Dashboard` (`/dashboard`), `Contact & Feedback` (`/contact`), `Report a Bug` (`/report-bug` / footer modal), and the `Admin` button (`/admin/login`, or `/admin` directly if already signed in as `admin` or `super_admin`).

## Dashboard Sidebar (`/dashboard/*`)
- `Overview` (`/dashboard`)
- `My Profile` (`/profile` — `/dashboard/profile` redirects here)
- `Upload Resource` (`/dashboard/upload`)
- `My Uploads` (`/dashboard/uploads`)
- `Bookmarks & Recent` (`/dashboard/bookmarks`)
- `Branch Peers` (`/dashboard/peers`)
- `Account Settings` (`/dashboard/settings`)
- Staff link (moderator/admin only): `Moderation Queue` (`/moderator`)

## Protected Route Guard (`src/proxy.ts`)
Visiting `/dashboard/*`, `/profile`, `/moderator`, `/admin/*` (except `/admin/login`), or `/onboarding` without an active session redirects unauthenticated users cleanly to `/login?next=<path>` (or `/admin/login?next=<path>` for `/admin/*`).
