---
id: troubleshooting/community-errors
title: Community Discussions and Replies Troubleshooting
category: troubleshooting
audience: authenticated
routes: /community, /community/[id]
last_verified: 2026-12-16
version: 1.0.0
keywords: community error, cannot post, outside branch scope, cannot pin, cannot accept solution, suspended posting, thread missing
---

# Community Discussions & Replies Troubleshooting

## 1. Redirected to `/login` when Opening `/community/[id]` or Preview Card on `/community`
- Community threads and peer profiles are strictly **authenticated-only** (`anon` access revoked). Sign in (`/login`) and complete `/onboarding` first.

## 2. `"Discussion thread not found or outside your verified branch scope."` (`404`)
- You can only view discussions in your **college** that either match your **branch** or were published with **Cross-Branch (`is_cross_branch = true`)** enabled, and are not hidden (`is_hidden = false`) by moderation.

## 3. `"Please verify your email address before creating community posts."` (`403`)
- Verify your email via `/auth/confirm` (or resend from `/login`) and ensure your account is not suspended.

## 4. `"Only moderators or administrators can pin discussions."` / `"Only the thread author or moderators can accept an answer."` (`403`)
- Regular students cannot pin discussions or hide threads (column trigger & route guard enforced). Only the original **thread author** or staff (`moderator`, `admin`, `super_admin`) can toggle an Accepted Solution on a reply.
