---
id: website/resources
title: Resource Library and Resource Detail Pages
category: website
audience: all
routes: /resources, /resources/[id], /api/resources, /api/resources/[id], /api/resources/[id]/file
last_verified: 2026-12-16
version: 1.0.0
keywords: resources, library, search, filter, preview, pdf, ppt, vote, bookmark, report
---

# Resource Library (`/resources` & `/resources/[id]`)

The public Resource Library exposes strictly **approved** (`status = 'approved'`) academic uploads. Unapproved (`pending_review` or `rejected`) items are visible only to their uploader or moderation/admin staff.

## Browsing & Filtering (`/resources` & `GET /api/resources`)
- **Keyword search (`q`)**: Matches title, description, subject name, and tags.
- **Structured filters**: `collegeId`, `branchId` (includes resources tagged `is_college_wide = true` matching the college), `semesterId`, `categoryId` (or `?category=<slug>` URL param), `subject`, `academicYear` (1–4 in UI, 1–6 in API), `dateWindow` (`all`, `7d`, `30d`, `90d`), and sort (`latest`, `downloads`, `helpful`).
- Signed-in students get a **Branch Focus** toggle that defaults to their registered college and branch.
- Up to 60 matching approved records are returned per query.

## Viewing & Interacting (`/resources/[id]`)
- **Inline Preview vs Download (`/api/resources/[id]/file`)**:
  - **PDF files**: Rendered inline inside an `<iframe>` preview (`?mode=preview`) or downloaded (`?mode=download`).
  - **Images (PNG, JPG, WEBP)**: Rendered inline cleanly.
  - **PPT / PPTX files**: Do not render inside an in-browser Office viewer; users are shown an offline Download prompt (`?mode=download`).
  - Downloading an approved file records a row in `downloads` and increments `download_count`.
- **Authenticated Interactions**:
  - **Bookmark (`POST /api/resources/[id]/bookmark`)**: Saves/removes the approved resource in `bookmarks` (appears under `/dashboard/bookmarks` & `/profile`).
  - **Helpful Vote (`POST /api/resources/[id]/vote`)**: Toggles an upvote in `resource_votes` and updates `helpful_count`.
  - **Report (`POST /api/resources/[id]/report`)**: Allows signed-in users to report an approved upload using one of 5 reasons (`Incorrect Subject or Branch`, `Incomplete or Corrupted File`, `Duplicate Resource`, `Inappropriate or Irrelevant Content`, `Copyright / Policy Violation`) plus optional details (up to 600 chars).
- **Recently Viewed Tracking**: Signed-in viewers automatically upsert `recently_viewed_resources` when viewing an approved resource detail page.
