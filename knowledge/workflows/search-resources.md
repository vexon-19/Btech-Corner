---
id: workflows/search-resources
title: How to Search and Filter Resources
category: workflows
audience: all
routes: /resources, /api/resources
last_verified: 2026-12-16
version: 1.0.0
keywords: search notes, find pyqs, filter semester, filter branch, library, latest, most downloaded, helpful
---

# How to Search & Filter Approved Resources (`/resources`)

Anyone can browse and filter approved resources at `/resources` (`GET /api/resources`).

## Step-by-Step Search Workflow
1. Open **Resources** (`/resources`) from the navbar or ask **SHREE AI** directly (e.g., *"Find Semester 3 DBMS PYQs"*).
2. **Search Box (`q`)**: Enter a subject name, unit keyword, title term, or tag.
3. **Apply Academic Filters**:
   - **College**, **Branch** (automatically includes `is_college_wide = true` resources from that college), **Semester**, **Category** (`Notes`, `PYQs`, `Practical Manuals`, etc.), **Subject**, **Academic Year** (`1–4`), and **Timeframe** (`all`, `7d`, `30d`, `90d`).
   - Signed-in students can toggle **Branch Focus** on or off to switch between their own branch and all branches.
4. **Sort Results**: Order by `Latest` (`latest`), `Most Downloads` (`downloads`), or `Most Helpful` (`helpful`).

## Note on Visibility
Only `approved` materials appear in `/resources` search results (up to 60 matches per query). If you just uploaded a file and cannot find it there, check `/dashboard/uploads` to confirm whether moderation approval is still pending.
