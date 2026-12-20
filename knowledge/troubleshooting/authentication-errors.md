---
id: troubleshooting/authentication-errors
title: Login, Registration and OAuth Error Guide
category: troubleshooting
audience: all
routes: /login, /register, /onboarding, /auth/callback, /auth/confirm, /admin/login
last_verified: 2026-12-16
version: 1.0.0
keywords: login failed, oauth error, onboarding stuck, email not verified, already exists, enrollment registered, admin access denied
---

# Authentication, OAuth & Registration Error Guide

## 1. `"Please verify your email address before signing in."` (`EMAIL_NOT_VERIFIED`)
- Email/password accounts must click the verification email sent during registration (`/auth/confirm`).
- Use **Resend verification email** on `/login` and check Spam/Promotions.

## 2. Stuck at `/onboarding` after Google or GitHub Login
- OAuth creates your Supabase Auth identity, **not** your student academic profile.
- Complete the one-time onboarding form (`/onboarding`) with valid Full Name, Contact Number, College (`IPSA-IES`), Enrollment Number, Branch, Academic Year, and Semester.
- Signed into the wrong social account? Click **Use Another Account** on `/onboarding`.

## 3. `"An account with this email address already exists."` / `"This enrollment number is already registered at the selected college."` (`409`)
- Each email and each `(college_id, enrollment_number)` pair can only register once.
- Use `/login` or `/forgot-password` instead of creating a duplicate account.

## 4. `"This account has been suspended by an administrator."` (`403`)
- Suspended accounts are blocked from `/login`, `/auth/callback`, `/dashboard`, uploads, community posting, and SHREE chat. Contact platform support via `/contact`.

## 5. Student Clicking Admin Button Sees `"Access Denied"` on `/admin/login`
- `/admin` strictly requires `role = 'admin'` or `'super_admin'`. Regular students and moderators cannot enter `/admin` (moderators use `/moderator`).

## 6. Password Reset Link Expired (`401` / `/auth/confirm` error)
- Recovery links are single-use and time-limited. Request a fresh link at `/forgot-password`.
