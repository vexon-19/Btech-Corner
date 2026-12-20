---
id: workflows/download-resources
title: How to Preview, Download, Bookmark and Report Resources
category: workflows
audience: all
routes: /resources/[id], /api/resources/[id]/file, /api/resources/[id]/bookmark, /api/resources/[id]/vote, /api/resources/[id]/report
last_verified: 2026-12-16
version: 1.0.0
keywords: download, preview, bookmark, helpful vote, upvote, report resource, pdf preview, ppt download
---

# Previewing, Downloading & Bookmarking Resources (`/resources/[id]`)

1. Click any approved resource card in `/resources` or a verified link in **SHREE AI** to open `/resources/<id>`.
2. **Preview vs Download (`/api/resources/<id>/file`)**:
   - **PDF & Images (`PNG`, `JPG`, `WEBP`)**: Preview directly in the page viewer (`?mode=preview`) or click **Download** (`?mode=download`) when allowed by the resource's download setting.
   - **Preview-Only Resources (`allow_download = false`)**: Direct file download (`?mode=download`) is blocked server-side (`403`) for students and guests, and inline previews display a subtle viewer watermark. (Note: no browser viewer can prevent OS-level screen captures.)
   - **PowerPoint (`PPT`, `PPTX`)**: Browsers cannot preview `.ppt`/`.pptx` inline cleanly here; click **Download File** to open offline.
   - Each `?mode=download` click on an approved resource increments `download_count` safely in `downloads`.
3. **Bookmarks & Helpful Votes (Signed-In Users)**:
   - Click **Bookmark** (`POST /api/resources/<id>/bookmark`) to save or remove the resource from `/dashboard/bookmarks` and `/profile`.
   - Click **Helpful** (`POST /api/resources/<id>/vote`) to toggle an upvote; helpful votes also contribute toward the uploader's `Community Helper` and `Top Contributor` badges.
4. **Reporting Inaccurate Files (Signed-In Users)**:
   - Click **Report** (`POST /api/resources/<id>/report`), pick a reason (`Incorrect Subject or Branch`, `Incomplete or Corrupted File`, `Duplicate Resource`, `Inappropriate or Irrelevant Content`, `Copyright / Policy Violation`), and add optional notes for moderators.
