---
id: website/contact
title: Contact and Support Channels
category: website
audience: all
routes: /contact
last_verified: 2026-12-16
version: 1.0.0
keywords: contact, support, feedback, email, help desk, report issue
---

# Contact & Platform Support (`/contact`)

The Contact page (`/contact`) serves students, faculty, and contributors looking to share feedback, report bugs, or reach out about BTech Corner.

## Current Verified Contact Behavior
- Displays platform context (IPS Academy, Institute of Engineering & Science, Indore) and Founder social channels (`getFounderSocialLinks()`).
- If `NEXT_PUBLIC_CONTACT_EMAIL` is configured in the environment, displays the direct contact email link cleanly; otherwise displays an environment-setup note instead of an invented placeholder email.
- **Important Platform Limitation**: `/contact` itself does **not** currently expose a contact ticket submission web form (`<form>`).
- **Reporting Platform Bugs**: Anyone (signed in or guest) can report technical bugs using the **Report a Bug** button in the website footer or directly at `/report-bug` (`POST /api/bug-reports`), with category, severity, reproduction steps, and optional screenshot/log attachment up to 10 MB.
- **Reporting Inaccurate Resources**: Signed-in students can use the **Report** button on `/resources/[id]` (`POST /api/resources/[id]/report`). For password or verification recovery, use `/forgot-password` or `/login` (Resend Verification).
