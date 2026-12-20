# Changelog

## Unreleased — Initial GitHub Repository Preparation

### Features
- Public landing page with live platform statistics and unified navbar/footer logo (`NavbarLogoMark`).
- Contextual guest-access invitation screens for Teams, Community, Study Hub/Resources, Events, Rankings, Opportunities, SHREE AI, and Profile with safe `?next=` redirect preservation across login, registration, and onboarding.
- All-India registration with searchable Indian university selector and manual college entry.
- Login-only Study Hub with `My College Resources` default scope and server-side previews for PDF, PPTX, DOCX, XLSX, CSV, TXT, and images (honest fallback for legacy `.ppt`/`.doc`/`.xls`).
- Teams & Projects workspace, Community feeds (`My College` / `India`), Events RBAC, Opportunities board, and Contributor Rankings.
- Notification Center with soft-clear (`dismissed_at`), Clear All confirmation, swipe-to-clear, and Undo.
- Distinct database-verified badges for Super Admin (Golden-Red shield) and College Representatives (Blue tick).
- Admin Control Center with Branch-Wise Distribution deduplicated by branch UUID with college attribution and distinct counts, plus resilient partial-error analytics banners.
- SHREE AI study assistant powered by `@google/genai` with a 32-document grounded knowledge base.

### Security & Reliability
- Removed full-page startup intro loader (`InitialLoader`) for immediate initial rendering.
- Hardened open-redirect validation (`src/lib/safe-redirect.ts`) and gated `/api/contributors` behind authentication.
- Fixed duplicate `/admin` React key warning in `ProfileAvatarMenu` and mobile drawer duplication in `SiteHeader`.
- Added opt-in `retryableRead` backoff/jitter, caller `AbortSignal`, in-flight read deduplication, and `Promise.allSettled` graceful degradation for `get_same_branch_peers`.
- Applied Supabase migrations `0001` through `0022` (including `bug_reports` `service_role` `SELECT` grant, `get_verified_super_admin_badges`, private bucket MIME updates, and revoking `anon` `SELECT` on 10 private tables).
