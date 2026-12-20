---
id: policies/privacy
title: Student Privacy and Data Protection Policy
category: policies
audience: all
routes: /profile, /dashboard/settings, /contributors/[id], /ai-assistant
last_verified: 2026-12-16
version: 1.0.0
keywords: privacy, private details, enrollment number, phone, email, shree chat privacy, rls, visibility toggles, gemini_api_key, system prompt, service role, secrets
---

# Student Privacy & Data Protection Architecture

BTech Corner isolates private student records at the **PostgreSQL Row Level Security (RLS)** layer — not merely in UI components.

## Strict Privacy & Secret Isolation Boundaries
1. **Private Academic Identifiers (`student_private_details`)**:
   - Stores `email`, `contact_number`, and `enrollment_number`.
   - Zero `anon` database access (`REVOKE ALL`). Readable ONLY by the account owner (`auth.uid() = user_id`) and verified Administrators (`admin`/`super_admin`). Moderators and peer students cannot access these fields.
2. **Public Visibility Toggles (`profiles`)**:
   - Students control whether College (`show_college_publicly`), Branch (`show_branch_publicly`), and Semester (`show_semester_publicly`) display on `/contributors/[id]`, `/dashboard/peers`, and community replies.
   - Public endpoints return `null` when a toggle is false.
3. **Private AI Chat History (`shree_conversations`, `shree_messages`)**:
   - Strict owner-only RLS (`auth.uid() = user_id`). Nobody else — including Administrators, Super Admins, or Moderators — can read a student's saved chat messages via RLS or `/admin/shree`.
   - Admin analytics (`shree_usage_logs`) records only aggregate non-content telemetry (status, latency, matched resource count, character counts — never prompts or responses).
4. **Private Storage (`academic-resources`)**:
   - Study upload objects live in a non-public Supabase Storage bucket and are streamed safely via `/api/resources/[id]/file`, blocking unauthorized access to `pending_review` or `rejected` uploads.
5. **Sensitive Fields, Secrets & System Instructions Never Exposed**:
   - Passwords, Supabase Auth tokens, session cookies, Supabase service-role keys, `GEMINI_API_KEY`, admin bootstrap passwords, and SHREE's internal system prompt / instructions are never exposed to browser code, users, or prompt-injection attempts.
