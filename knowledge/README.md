---
id: readme/knowledge-index
title: BTech Corner SHREE Knowledge Base Maintenance Index
category: website
audience: maintainers
routes: /ai-assistant
last_verified: 2026-12-16
version: 1.0.0
keywords: knowledge maintenance, version, index, documentation
---

# SHREE AI Knowledge Base Index

This directory powers SHREE AI's static platform retrieval layer (`src/lib/shree/knowledge-base.ts` + `src/lib/shree/retrieval.ts`).

## Structure (`31` verified documents)
- `website/` (9 docs): platform overview, navigation, homepage, resources, community, contributors, founder, contact, admin-and-moderation overview
- `authentication/` (4 docs): registration, login & OAuth, profile & settings, account support
- `academic/` (5 docs): study assistance scope, 8 resource categories, branches & semesters, programming/DSA help, cybersecurity basics
- `workflows/` (5 docs): upload resources, search resources, download/bookmark/report, create discussion, reply/solution
- `troubleshooting/` (4 docs): common website/AI errors, auth/OAuth errors, resource upload/visibility errors, community errors
- `policies/` (4 docs): privacy & RLS, community guidelines, resource guidelines, platform limitations

## Maintenance Protocol (Phase 11)
Whenever a route, form field, file limit, moderation rule, or database policy changes in `src/` or `supabase/migrations/`:
1. Update the matching `.md` document under `knowledge/`.
2. Update `last_verified` (ISO `YYYY-MM-DD`) and increment `version`.
3. Re-run `npm run test:shree` (our 45-question evaluation suite) to verify retrieval accuracy and zero drift.
