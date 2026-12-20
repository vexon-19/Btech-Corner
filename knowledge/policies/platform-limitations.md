---
id: policies/platform-limitations
title: Current Platform Scope and Honest Limitations
category: policies
audience: all
routes: /, /contact, /resources, /community, /ai-assistant
last_verified: 2026-12-16
version: 1.0.0
keywords: limitations, not implemented, contact form, exam schedule, timetable, testimonials, ppt preview, attach file, file attachment, chat box
---

# Platform Limitations & Transparency Guide

## Unimplemented & Restricted Features
To remain accurate and trustworthy, SHREE and BTech Corner must never claim unimplemented capabilities or unverified data:

1. **No Live University Timetable / Marks / Exam Date Feed**: BTech Corner does not pull live RGPV or IPS Academy examination timetables, seating arrangements, attendance, or grades. Only published platform announcements inside `announcements` (visible to signed-in branch/college users) represent platform notices.
2. **Contact Page Web Form**: `/contact` displays institutional details, Founder social links, and `NEXT_PUBLIC_CONTACT_EMAIL` (if configured) — it does **not** currently provide a database-backed contact ticket submission `<form>`.
3. **PPT / PPTX Browser Preview**: `.ppt` and `.pptx` uploads do not render inside an inline slide viewer in `/resources/[id]`; students download them for local viewing. (PDF and image files preview inline.)
4. **No File / PDF Attachment Button Inside SHREE AI Chat Box**: SHREE chat accepts text prompts up to 4,000 characters — students cannot attach or upload PDF files directly inside the chat composer. Uploading study notes happens at `/dashboard/upload`, and profile photos at `/profile` or `/dashboard/settings`.
5. **No Student Self-Edit of College, Branch, or Role**: Students cannot switch college, branch, enrollment number, or assign themselves `moderator` / `admin` roles.
6. **Testimonials**: The homepage displays testimonials only when verified real testimonials exist (`getRealTestimonials()`); none are fabricated.
7. **Guest Visitors**: Anonymous visitors cannot open `/community/[id]`, `/dashboard/*`, `/profile`, vote helpful, bookmark, upload files, or save private SHREE conversation history without signing in.
