---
id: website/contributors
title: Peer Contributors and Badge System
category: website
audience: all
routes: /contributors, /contributors/[id], /api/contributors
last_verified: 2026-12-16
version: 1.0.0
keywords: contributors, leaderboard, badges, first contributor, knowledge sharer, community helper, top contributor, attribution
---

# Contributors Leaderboard (`/contributors` & `/contributors/[id]`)

BTech Corner publicly recognizes students whose uploaded resources pass moderation review and help peers.

## Browsing & Filtering (`/contributors` & `GET /api/contributors`)
- **Public Access**: Available without logging in via security-definer RPCs `get_public_contributors`, `get_public_contributor_profile`, and `get_public_contributor_resources`.
- **Filters & Sort**: Search by contributor name (`q`), filter by `branchId`, filter by badge slug, and sort by `approved` (most approved uploads), `votes` (helpful votes), or `downloads`.

## Contributor Milestone Badges (`contributor_badges`)
Badges are computed automatically in PostgreSQL (`sync_contributor_badges`) when resources are approved or community answers/votes update:
1. **First Contributor** (`first-contributor`): `>= 1` approved resource.
2. **Knowledge Sharer** (`knowledge-sharer`): `>= 5` approved resources.
3. **Community Helper** (`community-helper`): `>= 3` total helpful votes (resources + community replies) OR `>= 1` accepted community solution.
4. **Top Contributor** (`top-contributor`): `>= 10` approved resources OR `>= 15` total helpful votes.

## Privacy Protection on Contributor Profiles
- Only `email_verified = true` and `is_suspended = false` contributors with approved contributions appear publicly.
- `collegeName`, `branchName`, and `semesterLabel` on `/contributors/[id]` are automatically masked (`null`) unless the contributor opted in via `show_college_publicly`, `show_branch_publicly`, and `show_semester_publicly`.
- Email, contact number, and enrollment number are **never** returned on public contributor endpoints or pages.
