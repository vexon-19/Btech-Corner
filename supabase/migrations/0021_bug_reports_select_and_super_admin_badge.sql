-- =============================================================================
-- Migration 0021:
--   1. Grant SELECT on public.bug_reports to service_role (minimal fix for
--      Admin Dashboard analytics 403 / 42501 error; no INSERT/UPDATE/DELETE).
--   2. Create RPC public.get_verified_super_admin_badges(uuid[]) so the
--      Golden-Red Super Admin badge is verified strictly from trusted DB state
--      and revoking super_admin / suspending immediately removes it.
--   3. Expand private academic-resources bucket allowed_mime_types to support
--      DOC, DOCX, XLS, XLSX, TXT, and CSV while keeping the bucket private.
-- =============================================================================

-- 1. Minimal read-only privilege fix for Admin analytics/bug-report listing
GRANT SELECT ON TABLE public.bug_reports TO service_role;

-- 2. Trusted server/authenticated RPC for active Super Admin identity badge
CREATE OR REPLACE FUNCTION public.get_verified_super_admin_badges(p_user_ids uuid[])
RETURNS TABLE(user_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT p.id AS user_id
  FROM public.profiles p
  WHERE p.role = 'super_admin'
    AND p.is_suspended = false
    AND p.id = ANY(coalesce(p_user_ids, ARRAY[]::uuid[]))
    AND (
      auth.uid() IS NOT NULL
      OR coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role', '') = 'service_role'
    );
$function$;

REVOKE ALL ON FUNCTION public.get_verified_super_admin_badges(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_verified_super_admin_badges(uuid[]) TO authenticated, service_role;

-- 3. Extend private Study Hub storage bucket MIME allowlist (public remains false)
UPDATE storage.buckets
SET allowed_mime_types = ARRAY[
  'application/pdf',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'text/csv',
  'application/csv',
  'image/png',
  'image/jpeg',
  'image/webp'
]
WHERE id = 'academic-resources' AND public = false;
