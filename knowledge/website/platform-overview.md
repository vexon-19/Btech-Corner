---
id: website/platform-overview
title: BTech Corner Platform Overview
category: website
audience: all
routes: /, /about, /ai-assistant
last_verified: 2026-12-16
version: 1.0.0
keywords: btech corner, tagline, learn share grow, ips academy, mission, overview, roles, shree ai
---

# BTech Corner — Platform Overview

**BTech Corner** (*LEARN. SHARE. GROW.*) is an academic collaboration platform founded by **Shivanshu Soni** (B.Tech CSE — Cybersecurity student) for engineering students, launching initially for **IPS Academy, Institute of Engineering & Science, Indore** with a multi-college database architecture (`colleges`, `branches`, `semesters`).

## Core Capabilities
- **Curated Resource Library (`/resources`)**: Browse moderator-approved Notes, Previous Year Questions (PYQs), Practical Manuals, Lab Experiments, Assignment Solutions, PPTs, Reference Materials, and Study Guides filtered by college, branch, semester, category, subject, year, and date window.
- **Branch Community Hub (`/community`)**: Authenticated college/branch-scoped and cross-branch discussions, questions, resource requests, and study groups with threaded replies and verified solution badges.
- **Peer Recognition (`/contributors`)**: Public contributor leaderboard showcasing approved upload counts, helpful votes, downloads, and four milestone badges (`First Contributor`, `Knowledge Sharer`, `Community Helper`, `Top Contributor`).
- **Student Workspace (`/dashboard`, `/profile`)**: Upload study files, track moderation status (`pending_review`, `approved`, `rejected`), bookmark materials, inspect recently viewed items, connect with same-branch peers, and customize theme (`Light`, `Dark`, `System Default`) and accent (`Blue`, `Violet`, `Emerald`, `Orange`).
- **SHREE AI (`/ai-assistant` & floating widget)**: Official AI study companion backed by Google Gemini (`GEMINI_API_KEY`) and live BTech Corner grounding.

## User Roles
- `student`: Standard verified student account (upload resources, join branch/cross-branch discussions, vote, bookmark, report, manage own profile).
- `moderator`: Staff reviewer with access to `/moderator` to approve/reject queued uploads and resolve/dismiss resource reports (no `/admin` dashboard access).
- `admin`: Platform administrator with `/admin` Control Center access (except role/admin elevation rules reserved for `super_admin`).
- `super_admin`: Root platform administrator with full RBAC role assignment privileges (`PATCH /api/admin/roles`).
