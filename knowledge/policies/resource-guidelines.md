---
id: policies/resource-guidelines
title: Resource Upload Quality and Moderation Policy
category: policies
audience: all
routes: /dashboard/upload, /dashboard/uploads, /moderator, /admin/resources
last_verified: 2026-12-16
version: 1.0.0
keywords: resource policy, copyright, duplicate, moderation queue, approve, reject, moderation notes
---

# Resource Upload Guidelines & Review Lifecycle

Every study upload undergoes server validation and human moderation before becoming publicly searchable.

## Quality & Technical Standards
- Supported formats: `PDF`, `PPT`, `PPTX`, `PNG`, `JPG`, `JPEG`, `WEBP` (max **25 MB**; optional cover image up to **5 MB**), verified by server binary magic-byte inspection.
- Provide an accurate title (4–140 chars), clear description (15–1200 chars), subject name, semester, session (`YYYY-YY`), and category (`notes`, `pyqs`, `practical-manuals`, etc.).
- Avoid uploading copyrighted textbooks, corrupt/incomplete scans, off-topic content, or duplicate files (enforced by per-branch-semester `SHA-256` hash detection).

## Moderation States (`resources.status`)
1. **`pending_review`**: Initial state for all student uploads (`POST /api/resources/upload`) and any student edit (`PATCH /api/resources/[id]`). Only visible to uploader and staff.
2. **`approved`**: Verified and published to `/resources` and searchable by **SHREE AI**. Direct student editing is locked after approval to keep shared links consistent.
3. **`rejected`**: Returned to uploader in `/dashboard/uploads` with mandatory `moderation_notes` (at least 8 characters when reviewed by staff) so the student can revise and resubmit cleanly.
