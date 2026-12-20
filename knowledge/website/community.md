---
id: website/community
title: Community Hub and Discussions
category: website
audience: authenticated, public-preview
routes: /community, /community/[id], /api/community/discussions, /api/community/discussions/[id], /api/community/discussions/[id]/comments
last_verified: 2026-12-16
version: 1.0.0
keywords: community, discussions, replies, comments, cross-branch, peers, study group, resource request
---

# Student Community Hub (`/community` & `/community/[id]`)

The Community Hub lets verified students discuss coursework, ask doubts, request missing materials, and form study groups within their branch or across branches at the same college.

## Access & Privacy Rules
- **Signed-Out / Onboarding Visitors on `/community`**: See an informational preview & sign-in prompt (`/login?next=/community` or `/register`). PostgreSQL denies `anon` access to `discussions`, `comments`, and `comment_votes`.
- **Thread Detail (`/community/[id]`)**: Redirects unauthenticated visitors to `/login?next=/community/[id]` and incomplete social sign-ups to `/onboarding`.
- **Branch Isolation**: Regular students only see non-hidden (`is_hidden = false`) threads inside their own college where either `branch_id` matches theirs or `is_cross_branch = true`.

## Features Inside `/community` & `/community/[id]`
- **Tabs**: `All Feed` (`all`), `My Branch` (`branch`), `Cross-Branch` (`cross_branch`), and `Branch Peers` (`peers` list).
- **Post Kinds (`post_kind`)**:
  - `discussion` (General Discussion)
  - `question` (Doubt / Q&A)
  - `resource_request` (Resource Request)
  - `study_group` (Study Group)
- **Thread Actions**:
  - Author or Staff (`moderator`/`admin`/`super_admin`): Edit thread, mark resolved/reopen, or delete thread (`PATCH` / `DELETE /api/community/discussions/[id]`).
  - Staff only: Pin/unpin discussions, hide/restore inappropriate threads from `/admin/community` (`POST /api/admin/community`).
- **Reply Actions (`/api/community/discussions/[id]/comments`)**:
  - Any verified viewer in scope can post replies (2–2500 chars) and toggle **Helpful** votes (`toggle_helpful`).
  - Thread author or Staff can mark/unmark a reply as the **Accepted Solution** (`toggle_accept`).
  - Reply author or Staff can delete a reply.
