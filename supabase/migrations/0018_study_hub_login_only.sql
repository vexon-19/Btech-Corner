-- Migration 0018: Make Study Hub Resources strictly login-only
-- Preserves all authenticated student, uploader, moderator, admin, and service_role flows.
-- Blocks all anonymous (logged-out) SELECT access to public.resources and resource-listing RPCs.

BEGIN;

-- 1. Remove anonymous SELECT policy on public.resources
DROP POLICY IF EXISTS "Approved resources readable by anon" ON public.resources;

-- 2. Explicitly revoke table privileges from PUBLIC and anon (idempotent)
REVOKE ALL ON TABLE public.resources FROM PUBLIC, anon;

-- Ensure authenticated keeps SELECT (RLS still controls rows) and service_role keeps full backend access
GRANT SELECT ON TABLE public.resources TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.resources TO service_role;

-- 3. Tighten authenticated SELECT policy to explicitly require a non-null auth.uid()
DROP POLICY IF EXISTS "Approved resources public; unapproved restricted" ON public.resources;
CREATE POLICY "Approved resources public; unapproved restricted"
  ON public.resources
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND (
      status = 'approved'::text
      OR uploader_id = auth.uid()
      OR public.is_staff_role()
    )
  );

-- 4. Lock down resource-listing SECURITY DEFINER RPCs so logged-out callers cannot enumerate resources
CREATE OR REPLACE FUNCTION public.get_public_approved_resources(p_limit integer DEFAULT 6)
RETURNS TABLE(
  id uuid,
  title text,
  description text,
  subject_name text,
  download_count integer,
  helpful_count integer,
  created_at timestamp with time zone,
  category_name text,
  college_short_name text,
  branch_name text,
  semester_number smallint,
  contributor_name text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  select
    r.id,
    r.title,
    r.description,
    r.subject_name,
    r.download_count,
    r.helpful_count,
    r.created_at,
    rc.name as category_name,
    c.short_name as college_short_name,
    b.name as branch_name,
    s.number as semester_number,
    case
      when r.show_identity then coalesce(nullif(pg_catalog.btrim(p.full_name), ''), 'Verified Student')
      else 'Anonymous Contributor'
    end as contributor_name
  from public.resources r
  left join public.resource_categories rc on rc.id = r.category_id
  left join public.colleges c on c.id = r.college_id and c.is_active = true
  left join public.branches b on b.id = r.branch_id and b.is_active = true
  left join public.semesters s on s.id = r.semester_id and s.is_active = true
  left join public.profiles p on p.id = r.uploader_id and p.is_suspended = false
  where r.status = 'approved'
    and (
      auth.uid() is not null
      or coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role', '') = 'service_role'
    )
  order by r.created_at desc
  limit greatest(1, least(coalesce(p_limit, 6), 12));
$function$;

CREATE OR REPLACE FUNCTION public.get_public_contributor_resources(p_user_id uuid, p_limit integer DEFAULT 24)
RETURNS TABLE(
  id uuid,
  title text,
  description text,
  subject_name text,
  category_name text,
  college_short_name text,
  branch_name text,
  semester_label text,
  download_count integer,
  helpful_count integer,
  created_at timestamp with time zone
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  select
    r.id,
    r.title,
    r.description,
    r.subject_name,
    rc.name as category_name,
    c.short_name as college_short_name,
    b.name as branch_name,
    s.label as semester_label,
    r.download_count,
    r.helpful_count,
    r.created_at
  from public.resources r
  join public.profiles p on p.id = r.uploader_id
  left join public.resource_categories rc on rc.id = r.category_id
  left join public.colleges c on c.id = r.college_id
  left join public.branches b on b.id = r.branch_id
  left join public.semesters s on s.id = r.semester_id
  where r.uploader_id = p_user_id
    and r.status = 'approved'
    and r.show_identity = true
    and p.is_suspended = false
    and (
      auth.uid() is not null
      or coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role', '') = 'service_role'
    )
  order by r.created_at desc
  limit greatest(1, least(coalesce(p_limit, 24), 50));
$function$;

REVOKE EXECUTE ON FUNCTION public.get_public_approved_resources(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_public_approved_resources(integer) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.get_public_contributor_resources(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_public_contributor_resources(uuid, integer) TO authenticated, service_role;

-- 5. Confirm private academic-resources bucket remains non-public
UPDATE storage.buckets
SET public = false
WHERE id = 'academic-resources' AND public = true;

COMMIT;
