# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in BTech Corner, please report it responsibly instead of opening a public issue:

- Use the in-app **Report a Bug** form (`/report-bug`, category **Security / Privacy**), or
- Contact the project maintainer directly via the contact page (`/contact`).

Include clear reproduction steps, affected route or table (if known), and potential impact. Do not include live credentials or exploit real student accounts.

## Security Architecture

- **Server-Side Authorization**: Protected API endpoints verify authenticated sessions, suspension state, and role/college permissions server-side on every request.
- **Row-Level Security (RLS)**: Enabled across all `public` PostgreSQL tables with ownership and role checks enforced in the database.
- **Least-Privilege Roles**:
  - `super_admin` (Golden-Red badge via `get_verified_super_admin_badges`)
  - Appointed College Representatives (Blue badge via `get_verified_college_rep_badges`, scoped to assigned college/branch permissions)
  - Students (no administrative privileges or badges)
- **Private Storage**: Academic resources, bug-report attachments, event posters, network media, and team files are stored in private buckets (`public = false`) and streamed through authenticated server routes with `private, no-store` headers.
- **Document Preview Safety**: PPTX, DOCX, XLSX, CSV, and TXT files are parsed server-side with size/zip guards and strict `sanitize-html` allowlists; private files are never uploaded to third-party conversion services.
- **Open-Redirect Protection**: All `?next=` redirect targets are validated through `src/lib/safe-redirect.ts`.
- **Secrets Handling**: Service-role, Gemini AI, Resend email, and admin bootstrap keys are strictly server-only and excluded via `.gitignore`.
