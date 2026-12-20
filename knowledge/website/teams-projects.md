---
id: website/teams-projects
title: Teams & Projects Collaboration Module
category: website
audience: authenticated, public-preview
routes: /teams, /teams/[id], /teams/projects/[id], /teams/join/[code], /admin/teams
last_verified: 2026-12-19
version: 1.0.0
keywords: teams, projects, create team, join team, invite code, team workspace, project showcase, leaderboard, featured projects
---

# Teams & Projects Module (`/teams`)

The Teams & Projects module enables BTech Corner students to collaborate in structured project teams and showcase their engineering builds.

## Four Main Sections
1. **POST**: Showcase projects with title, description, category, technologies, thumbnail, up to 4 screenshots, optional demo video (uploaded MP4/WebM or external URL), GitHub URL, live URL, project status, and team credits. Owners can edit or delete their posts.
2. **CREATE**: A 4-step team wizard capturing basic info (`@team_username` checked for uniqueness), logged-in leader details, auto-generated unique Team ID + invitation code + shareable invite URL, and visibility/join/limit settings.
3. **JOIN / EXPLORE**: Discover open teams or join via three methods: search by unique `@team_username`, enter an invitation code, or open a shareable `/teams/join/[code]` link. Approval-based teams create a pending request and notify team leaders.
4. **MY TEAMS**: Full team workspace (`/teams/[id]`) with Overview, Members & Role Management (`Owner`, `Co-leader`, `Member`, `Viewer`), Project Progress bar, Task Board, Announcements, Discussions, Shared Files, Activity Feed, and Team Settings.

## Social & Discovery Features
- Like & unlike projects (one like per user), unique view tracking, nested comments & replies, project bookmarks, sharing, project leaderboard, featured projects spotlight, and achievement badges.
- Platform admins moderate teams, feature projects, handle reported projects, and suspend violating teams via `/admin/teams`.
