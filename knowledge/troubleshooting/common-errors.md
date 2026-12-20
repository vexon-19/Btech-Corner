---
id: troubleshooting/common-errors
title: Common Website and AI Error Solutions
category: troubleshooting
audience: all
routes: /, /ai-assistant, /resources, /dashboard
last_verified: 2026-12-16
version: 1.0.0
keywords: error, 404, 429, 503, rate limit, slow, timeout, setup needed, shree paused, not found
---

# Common Errors & Troubleshooting

## `429 Too Many Requests` (Rate Limits)
BTech Corner applies server-side rate limits to protect accounts and resources:
- Student login: `15 / 5 min`
- Admin login: `10 / 5 min`
- Registration: `8 / 10 min`
- Resend verification: `4 / 10 min`
- Resource upload: `10 / 15 min`
- Community threads: `12 / 10 min`; Replies: `25 / 10 min`
- SHREE AI messages: `25 / 5 min` (signed in) or `12 / 5 min` (guest)
Wait for the `Retry-After` cooldown seconds shown in the error notice and retry cleanly.

## `404 Resource Not Found` or `Page Not Found`
- For `/resources/<id>`: Either the ID is invalid, the upload was deleted/removed, or its status is still `pending_review`/`rejected` (unapproved files return `404` to non-owners and non-staff).
- For any broken URL: Return to `/` or `/resources`.

## SHREE AI `AI Provider Not Configured` / `Paused` / `Temporary Connection Error`
- **`AI_UNCONFIGURED` (`503`)**: Server `GEMINI_API_KEY` (or compatible AI key) is missing in `.env.local`.
- **`SHREE_DISABLED` (`403`)**: Platform admins temporarily disabled SHREE in `/admin/shree`.
- **`AI_QUOTA_EXCEEDED` / `AI_TIMEOUT`**: Upstream Gemini traffic spike or >28s stream timeout; wait briefly and retry with a shorter focused question.
