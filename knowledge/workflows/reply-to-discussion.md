---
id: workflows/reply-to-discussion
title: How to Reply, Upvote and Mark Accepted Solutions
category: workflows
audience: authenticated
routes: /community/[id], /api/community/discussions/[id], /api/community/discussions/[id]/comments
last_verified: 2026-12-16
version: 1.0.0
keywords: reply, comment, answer, accept solution, mark helpful, resolved thread, pin discussion
---

# Replying, Upvoting & Marking Solutions (`/community/[id]`)

1. Sign in and open a discussion thread at `/community/<id>`. (Unauthenticated users are redirected to `/login?next=/community/<id>`.)
2. **Post a Reply (`POST /api/community/discussions/[id]/comments`)**:
   - Enter 2–2500 characters in the reply box and submit (rate limit: 25 replies per 10 minutes).
   - Replies increment `reply_count` automatically and notify the thread author (`trg_notify_discussion_reply`).
3. **Vote Helpful (`toggle_helpful`)**: Any verified student with thread visibility can upvote useful answers (`comment_votes`), helping authors progress toward the `Community Helper` badge.
4. **Mark Accepted Solution (`toggle_accept`)**: Only the **thread author** or **staff** (`moderator`, `admin`, `super_admin`) can mark a reply as the accepted solution.
5. **Thread Lifecycle & Cleanup**:
   - Thread authors or staff can edit (`title`/`body`), toggle **Resolved** (`isResolved`), or delete their thread (`DELETE /api/community/discussions/[id]`).
   - Reply authors or staff can delete individual replies (`DELETE /api/community/discussions/[id]/comments?commentId=<uuid>`).
   - Only staff can pin/unpin or hide threads.
