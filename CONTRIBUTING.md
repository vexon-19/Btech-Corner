# Contributing to BTech Corner

Thank you for contributing to BTech Corner.

## Workflow

1. Create a feature or fix branch from `main` (for example: `feat/resource-filter`, `fix/notification-undo`).
2. Keep changes focused and minimal. Do not refactor unrelated modules or modify existing SQL migrations that have already been applied — add a new sequential migration under `supabase/migrations/` instead.
3. Never commit `.env.local`, API keys, service-role keys, tokens, or personal student data.

## Required Checks Before Opening a Pull Request

Run all checks locally and ensure they pass:

```bash
npm run typecheck
npm run lint
npm run test:shree
npm run build
```

When modifying routes, auth guards, or protected APIs, also verify the HTTP guard suite against a built server:

```bash
node scripts/verify-all-india-http.mjs
```

## Database & Security Guidelines

- Keep Row-Level Security (RLS) enabled on every table in `public`.
- Never grant `INSERT`, `UPDATE`, or `DELETE` to `anon`.
- Pin `search_path = ''` and revoke `PUBLIC` execute on any new `SECURITY DEFINER` function.
- Never place `SUPABASE_SERVICE_ROLE_KEY` or other secrets in client components or `NEXT_PUBLIC_` variables.
- Validate all user-supplied redirect paths via `src/lib/safe-redirect.ts`.

## Pull Request Notes

Describe:
- The user-facing change or root cause fixed.
- Any new environment variables (update `.env.example` without real values).
- Any new SQL migration and its rollback/safety impact.
- Actual test results executed.
