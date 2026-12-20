---
id: workflows/create-discussion
title: How to Ask a Question or Create a Discussion in Community
category: workflows
audience: authenticated
routes: /community, /api/community/discussions
last_verified: 2026-12-16
version: 1.0.0
keywords: create discussion, ask question, post in community, resource request, study group, cross-branch
---

# How to Create a Discussion or Question (`/community`)

Creating discussions requires a **signed-in, email-verified, non-suspended** student account.

## Step-by-Step Guide
1. Sign in (`/login`) and navigate to **Community** (`/community`).
2. Click **Start Discussion** / **New Post** to open the composer (`POST /api/community/discussions`).
3. **Select Post Kind (`postKind`)**:
   - `discussion` — General topic discussion
   - `question` — Academic or technical doubt
   - `resource_request` — Request notes/PYQs from peers
   - `study_group` — Form a study/prep group
4. **Fill Fields**:
   - **Title**: 6–160 characters.
   - **Body**: 12–4000 characters.
   - **Subject Name (Optional)**: Up to 120 characters (e.g., `DBMS`, `Operating Systems`).
   - **Semester (Optional)**: Semester `1–12` (defaults to your registered semester).
   - **Cross-Branch Toggle (`isCrossBranch`)**: Enable if you want students from *other* branches at your college to also see and answer the post (off = strictly scoped to peers in your own branch).
5. Publish (rate limit: 12 new threads per 10 minutes per user/IP).
