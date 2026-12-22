# BTech Corner

An All-India engineering student community and collaboration platform built with **Next.js 16.5.1 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, and **Supabase (Auth, PostgreSQL with RLS, and Storage)**.

BTech Corner brings together college-scoped academic resources, student teams and projects, campus & All-India community feeds, verified events, opportunities, contributor rankings, role-based administration, and **SHREE AI** — a platform-aware study assistant.

---

## Key Features

### Student Experience & Contextual Access
- **Public Landing Page**: Platform overview, live database baseline statistics, categories, workflow guide, and founder story.
- **Contextual Guest-Access Screens**: Dedicated invitation pages for `/teams`, `/community`, `/resources`, `/events`, `/opportunities`, `/contributors`, `/ai-assistant`, and `/profile` that preserve intended destinations (`?next=`) through sign-in, registration, and onboarding — without exposing protected data to guests.
- **Nationwide Registration & Onboarding**: Searchable Indian university selector + manual college name entry, unique `@username` availability checks, email verification, and Google/GitHub OAuth via Supabase SSR.
- **Student Profiles & Privacy**: Editable profile, avatar/cover uploads, skills, interests, follow/unfollow, and granular public visibility toggles for college, branch, and semester. Personal contact and enrollment numbers remain strictly private.

### Study Hub & Multi-Format Document Previews
- **Login-Only Access**: Server-side authentication checks, API guards, and private Supabase Storage (`academic-resources` bucket, `public = false`).
- **Default Scoping**: Automatically defaults logged-in students to **My College Resources** with instant switch to **All Resources**.
- **In-Platform Previews** (`/api/resources/[id]/preview` — server-side parsing, zero third-party document uploads):
  - **PDF**: Embedded viewer with watermark overlay in preview-only mode.
  - **PPTX**: Slide-by-slide OOXML viewer preserving aspect ratio, positioned text, tables, embedded images, theme colors, speaker notes, zoom, and fullscreen.
  - **DOCX**: Converted server-side with `mammoth` and strictly sanitized with `sanitize-html`.
  - **XLSX / CSV**: Multi-sheet spreadsheet viewer (`exceljs` / RFC-4180 parser) with sticky headers and size caps.
  - **TXT**: Line-numbered, searchable reader with BOM handling.
  - **Images**: Zoomable protected image viewer.
  - **Legacy `.ppt` / `.doc` / `.xls`**: Explicit fallback message (server-side LibreOffice is not bundled; original downloads preserved when allowed).
- **Uploader Controls & Moderation**: Mandatory download permission and identity visibility options (`Anonymous Contributor` supported), helpful votes, bookmarks, reporting, and staff review workflows.

### Collaboration & Community
- **Teams & Projects**: Create teams with unique `@username` and invite links, join by username/code/URL, manage roles/tasks/announcements/discussions/files, and showcase projects with likes, bookmarks, comments, and view tracking.
- **Community Feeds**: Switch between **My College Feed** and **India Feed**, post discussions/questions/projects/achievements, nested comments, likes, bookmarks, and same-branch peer discovery (`get_same_branch_peers`).
- **Events & Opportunities**: Official college & All-India events with RBAC (Super Admin + authorized College Representatives only can publish/manage); moderated internships & opportunities board.
- **Contributor Rankings**: Merit-based leaderboard driven by approved uploads, downloads, and helpful votes with earned badges.

### Notifications
- Real-time synced bell dropdown and `/notifications` inbox with read/unread states, notification preferences, **Clear All** confirmation modal, horizontal **swipe-to-clear** (with mouse/keyboard `Delete` support), and non-destructive **Undo** (`dismissed_at`).

### Governance, Badges & Administration
- **Distinct Verified Badges** (backed strictly by database RPCs, never editable fields):
  - **Golden-Red Verified Shield**: Active, non-suspended Super Admin (`get_verified_super_admin_badges`).
  - **Blue Verified Tick**: Active appointed College Representative (`get_verified_college_rep_badges`).
- **College Representative Portal (`/rep`)**: Scoped strictly to assigned college/branch and granular permissions.
- **Admin Control Center (`/admin`)**: Overview telemetry, Branch-Wise Distribution (keyed by branch UUID with college attribution and distinct counts), student management, college & verification management, resource/community/team/event moderation, reports, bug reports, security events, audit logs, SHREE settings, and platform settings.

### SHREE AI Study Companion
- Powered by Google Gemini (`@google/genai`) with server-only API keys, structured `knowledge/` retrieval (`32` markdown docs across `102` sections), Hinglish/English support, rate limiting, and authenticated history persistence.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| Framework | Next.js `16.5.1` (App Router, `--webpack`), React `19.3.1`, TypeScript `5.9` |
| Styling & Motion | Tailwind CSS v4, Framer Motion, Lucide React |
| Backend & Database | Supabase (`@supabase/supabase-js`, `@supabase/ssr`, PostgreSQL 17 with RLS, Storage) |
| Validation & Forms | Zod v4, React Hook Form, `@hookform/resolvers` |
| Document Previews | `jszip`, `fast-xml-parser`, `mammoth`, `exceljs`, `sanitize-html` |
| AI Assistant | `@google/genai` |

---

## Project Structure

```text
├── knowledge/                  # Structured SHREE AI knowledge base (6 domains)
├── public/                     # Static brand assets and media
├── scripts/                    # HTTP guard & security verification scripts
├── src/
│   ├── app/                    # App Router pages, layouts, loading states & API routes
│   ├── components/             # Shared UI, layout, auth gates, badges & modals
│   ├── config/                 # Site metadata and primary navigation config
│   ├── data/                   # Static academic categories, directories & platform helpers
│   ├── features/               # Feature modules (admin, auth, community, resources, teams, ...)
│   ├── hooks/                  # Client hooks (theme preferences, catalog sync)
│   ├── lib/                    # Supabase clients, RBAC, preview engine, validations, SHREE AI
│   ├── styles/                 # Global theme stylesheets
│   ├── types/                  # Shared TypeScript definitions
│   └── proxy.ts                # Next.js 16 proxy (session refresh, /@username rewrite, guards)
├── supabase/
│   └── migrations/             # Incremental SQL migrations (0001 through 0022)
├── tests/shree/                # 45-question SHREE retrieval & grounding test suite
├── .env.example                # Documented environment variable template (no secrets)
├── CONTRIBUTING.md             # Contribution workflow and checks
├── SECURITY.md                 # Security posture and vulnerability reporting
└── CHANGELOG.md                # Release and stabilization summary
```

---

## Local Installation

### Prerequisites
- Node.js 20+ (LTS recommended) and `npm`
- A Supabase project with Auth, PostgreSQL, and Storage enabled

### Steps
1. **Clone the repository**
   ```bash
   git clone https://github.com/vexon-19/Btech-Corner.git
   cd btech-corner
   ```
2. **Install dependencies**
   ```bash
   npm install
   ```
3. **Configure environment variables**
   ```bash
   cp .env.example .env.local
   ```
   Fill in your own values in `.env.local` (never commit `.env.local`).
   See `.env.example` for the full list distinguishing `NEXT_PUBLIC_*` variables from server-only secrets.
4. **Run the development server**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.
5. **Run verification & production build**
   ```bash
   npm run typecheck
   npm run lint
   npm run test:shree
   npm run build
   npm start
   ```

---

## Database Setup (Supabase)

SQL migrations live under `supabase/migrations/` in sequential order (`0001_phase2_core_schema.sql` through `0022_revoke_anon_private_table_selects.sql`).

Apply them carefully in order via the **Supabase SQL Editor** or Supabase CLI against a dedicated staging/development project before pointing production traffic at it. Always inspect migrations before executing against existing data.

### Storage Buckets
- Private (`public = false`): `academic-resources`, `bug-report-attachments`, `event-posters`, `network-media`, `teams-projects-media`
- Public (`public = true`): `profile-avatars`

---

## Authentication & Security

- Session cookies are managed server-side with Supabase SSR and verified in `src/proxy.ts` and server route handlers.
- Redirect parameters (`?next=`) are validated through `src/lib/safe-redirect.ts` to block open redirects.
- Row-Level Security (RLS) is enabled across all `57` public tables; `SECURITY DEFINER` application functions pin `search_path = ""` and revoke `PUBLIC` execution.
- `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `RESEND_API_KEY`, and admin bootstrap credentials are **server-only** and must never use a `NEXT_PUBLIC_` prefix.

See [SECURITY.md](./SECURITY.md) for reporting guidelines and hardening notes.

---

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for branch conventions, local checks, and pull request expectations.

---

## License

**Proprietary — All Rights Reserved.** No open-source license has been assigned yet. Do not redistribute, copy, or deploy this codebase without explicit permission from the project owner.
