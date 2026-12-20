---
id: authentication/registration
title: Student Registration and Onboarding Guide
category: authentication
audience: all
routes: /register, /onboarding, /api/auth/register, /api/auth/onboarding, /api/academics/options
last_verified: 2026-12-16
version: 1.0.0
keywords: register, signup, create account, enrollment number, onboarding, verification, google github oauth
---

# Student Registration & Onboarding

New students can register at `/register` using either **Email & Password** (`POST /api/auth/register`) or **Google / GitHub OAuth** followed by one-time academic onboarding at `/onboarding` (`POST /api/auth/onboarding`).

## Required Registration Fields (`/register`)
- **Full Name**: 2–100 characters.
- **Email Address**: Valid email (also stored privately in `student_private_details`).
- **Contact Number (Private)**: 10–15 characters (`+` optional, digits/spaces/hyphens normalized; at least 10 digits).
- **Password & Confirm Password**: Minimum 8 characters, must contain uppercase (`A–Z`), lowercase (`a–z`), and numeric (`0–9`) characters; must match Confirm Password.
- **College**: Active college from `/api/academics/options` (e.g., `IPS Academy, Institute of Engineering & Science, Indore`, code `IPSA-IES`).
- **Enrollment Number (Private)**: 5–32 alphanumeric/`/`/`_`/`-` characters, normalized uppercase; unique per college.
- **Branch, Academic Year & Semester**: Active branch under selected college, academic year (`1–6`, UI `1–4`), active semester (`1–12`, seeded `1–8`).
- **Public Privacy Toggles**: `showCollegePublicly` (default `true`), `showBranchPublicly` (default `true`), `showSemesterPublicly` (default `false`).

## Email Verification & Account Security
- Email/password sign-ups receive a confirmation email redirecting to `/auth/confirm`. Until email is verified, signing in and uploading resources/posting discussions are blocked.
- All registrations always assign `role: 'student'` server-side. Public registration can never assign `moderator`, `admin`, or `super_admin`.
- Unverified social OAuth sign-ins that do not yet have a `profiles` record are routed cleanly to `/onboarding` to bind college, branch, semester, academic year, contact number, and enrollment number once.
