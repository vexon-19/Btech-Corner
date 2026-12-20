---
id: troubleshooting/resource-upload-errors
title: Resource Upload and Visibility Troubleshooting
category: troubleshooting
audience: authenticated
routes: /dashboard/upload, /dashboard/uploads, /resources
last_verified: 2026-12-16
version: 1.0.0
keywords: upload not visible, pending review, rejected, 25 mb, unsupported format, magic bytes, duplicate file, sha256, cannot edit approved
---

# Resource Upload & Visibility Troubleshooting

## 1. "My upload is not visible in `/resources`!"
- **Check Status at `/dashboard/uploads`**: All student uploads default to **`pending_review`** (`status = 'pending_review'`). Only **`approved`** uploads appear publicly in `/resources`.
- **If `rejected`**: Expand/check `moderationNotes` on your item in `/dashboard/uploads` to see the moderator's feedback (required >= 8 chars), click **Edit**, fix the metadata/description, and submit (which re-queues it to `pending_review`).
- **If `approved` yet missing from search**: Verify the selected `collegeId`, `branchId` (or `isCollegeWide`), and `semesterId` filters in `/resources`.

## 2. `"Resource file exceeds the 25 MB size limit."`
- Primary resource files cannot exceed **25 MB** (`MAX_DOCUMENT_BYTES`), and cover images cannot exceed **5 MB** (`MAX_COVER_BYTES`). Compress large PDF scans before uploading.

## 3. `"Unsupported resource file format"` or `"Failed server integrity verification"`
- Allowed extensions: `.pdf`, `.ppt`, `.pptx`, `.png`, `.jpg`, `.jpeg`, `.webp`.
- The server checks actual **binary magic bytes** (`%PDF-`, `PK` for PPTX, `OLE2` for PPT, PNG/JPEG/WEBP headers) — renaming a `.docx` or corrupt file to `.pdf` will fail verification.

## 4. `"An identical file has already been submitted for this branch and semester."` (`409`)
- BTech Corner computes a `SHA-256` hash (`file_sha256`) scoped to `(college_id, branch_id, semester_id)` for non-rejected uploads to prevent duplicate clutter. Search `/resources` or `/dashboard/uploads` instead of re-uploading the same file.

## 5. `"Approved resources are locked from direct student editing."` (`403`)
- Once approved, metadata edits are restricted to moderation/admin staff so verified links stay reliable. Delete the upload from `/dashboard/uploads` or report any error via `/resources/[id]`.
