---
id: workflows/upload-resources
title: How to Upload Study Resources
category: workflows
audience: authenticated
routes: /dashboard/upload, /dashboard/uploads, /api/resources/upload, /api/resources/[id]
last_verified: 2026-12-16
version: 1.0.0
keywords: upload, notes, share, how to upload, pending review, form fields, pdf, ppt, file size, cover image
---

# How to Upload Study Resources (`/dashboard/upload`)

Only signed-in, **email-verified**, non-suspended students can upload academic resources.

## Step-by-Step Upload Workflow
1. Sign in (`/login`) and open **Upload Resource** (`/dashboard/upload`) from the Dashboard sidebar or Quick Upload header button.
2. **Select Primary File (Required)**: Drag & drop or choose `.pdf`, `.ppt`, `.pptx`, `.png`, `.jpg`, `.jpeg`, or `.webp` up to **25 MB** (`MAX_DOCUMENT_BYTES`).
3. **Fill Required Fields**:
   - **1. Resource Title** (4–140 chars)
   - **2. Description** (15–1200 chars)
   - **3. Resource Category** (select from the 8 academic categories)
   - **4. Resource Type** (e.g., Handwritten Notes, University Question Paper, Practical Manual, Presentation Slides)
   - **5 & 6. College & Branch**: Automatically locked to your verified account profile.
   - **7. Academic Session** (`YYYY-YY`, e.g., `2026-27`, `2025-26`)
   - **8. Academic Year** (`1–4` in UI; `1–6` allowed) & **9. Semester** (`1–8` / `1–12`)
   - **10. Subject Name** (2–120 chars)
4. **Mandatory Privacy & Access Controls (No Default Selected)**:
   - **Allow Download (`allowDownload`)**: Choose `Yes` (students can download the file) or `No — Preview Only` (download is disabled and blocked server-side; PDFs/images render inline with a viewer watermark).
   - **Show My Identity (`showIdentity`)**: Choose `Yes` (display your name and contributor profile link) or `No — Upload Anonymously` (name is hidden as `"Anonymous Contributor"` to students and visitors, while moderators/administrators still see the uploader internally for accountability).
   - Administrators and moderators can review or override these permission settings during or after moderation.
5. **Optional Fields**:
   - **11. Unit Label** (up to 60 chars)
   - **12. Tags** (up to 8 comma-separated keywords, 2–32 chars each)
   - **13. Optional Cover Image** (`PNG`, `JPG/JPEG`, `WEBP`, up to **5 MB**)
   - **14. Cross-Branch Relevance (`isCollegeWide`)**: Check *"Allow shared college-wide visibility"* for common subjects (like 1st-year Math/Physics/Chemistry).
5. Submit via `POST /api/resources/upload` (limit: 10 uploads per 15 minutes).

## After Submission (`/dashboard/uploads`)
- Every new upload enters **`pending_review`** status (`Status: Pending Review`).
- It does **not** appear publicly in `/resources` until approved by a Moderator or Administrator (`approved`).
- In `/dashboard/uploads`, students can filter by `all`, `pending_review`, `approved`, or `rejected`, edit unapproved/rejected uploads (`PATCH /api/resources/[id]`, which resets status to `pending_review`), or delete uploads (`DELETE /api/resources/[id]`). Once `approved`, direct student editing is locked.
