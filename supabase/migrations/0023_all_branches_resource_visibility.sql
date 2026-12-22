-- 0023_all_branches_resource_visibility.sql
-- Hardens Admin-only Branch Visibility management on public.resources by reusing
-- the existing is_college_wide boolean column (false = Specific Branch, true = All Branches).
-- Preserves existing rows, uploader attribution, approval status, analytics, and downloads.

ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;

-- 1. Enforce branch visibility in SELECT RLS for authenticated students.
--    Uploaders always see their own resources; staff (moderator/admin/super_admin) see all;
--    ordinary students only see approved resources matching their own branch OR marked All Branches.
DROP POLICY IF EXISTS "Approved resources public; unapproved restricted" ON public.resources;
CREATE POLICY "Approved resources public; unapproved restricted"
  ON public.resources
  FOR SELECT
  TO authenticated
  USING (
    (select auth.uid()) IS NOT NULL
    AND (
      uploader_id = (select auth.uid())
      OR public.is_staff_role()
      OR (
        status = 'approved'::text
        AND (
          is_college_wide = true
          OR branch_id = public.current_user_branch_id()
        )
      )
    )
  );

-- 2. Default non-admin inserts to Specific Branch (is_college_wide = false).
CREATE OR REPLACE FUNCTION public.enforce_resource_insert_defaults()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
  claims_role text := '';
  actor_role text;
begin
  begin
    claims_role := coalesce(
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'),
      ''
    );
  exception when others then
    claims_role := '';
  end;

  if current_user in ('service_role', 'postgres', 'supabase_admin')
     or jwt_role = 'service_role'
     or claims_role = 'service_role' then
    return new;
  end if;

  actor_role := public.current_user_role();

  if coalesce(actor_role, 'student') not in ('admin', 'super_admin') then
    new.is_college_wide := false;
  end if;

  if coalesce(actor_role, 'student') not in ('admin', 'moderator', 'super_admin') then
    new.status := 'pending_review';
    new.reviewed_by := null;
    new.reviewed_at := null;
    new.moderation_notes := null;
    new.allow_download := new.requested_allow_download;
    new.show_identity := new.requested_show_identity;
    new.permissions_overridden_by := null;
    new.permissions_overridden_at := null;
    new.permissions_override_reason := null;
  end if;

  return new;
end;
$function$;

-- 3. Lock is_college_wide strictly to Admin / Super Admin (or trusted server service_role).
--    Students, moderators, and college representatives cannot alter branch visibility.
CREATE OR REPLACE FUNCTION public.protect_resource_moderation_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
  claims_role text := '';
  actor_role text;
begin
  begin
    claims_role := coalesce(
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'),
      ''
    );
  exception when others then
    claims_role := '';
  end;

  if current_user in ('service_role', 'postgres', 'supabase_admin')
     or jwt_role = 'service_role'
     or claims_role = 'service_role' then
    return new;
  end if;

  actor_role := public.current_user_role();

  if coalesce(actor_role, 'student') not in ('admin', 'super_admin') then
    new.is_college_wide := old.is_college_wide;
  end if;

  if coalesce(actor_role, 'student') not in ('admin', 'moderator', 'super_admin') then
    new.status := 'pending_review';
    new.reviewed_by := null;
    new.reviewed_at := null;
    new.moderation_notes := null;
    new.uploader_id := old.uploader_id;
    new.college_id := old.college_id;
    new.branch_id := old.branch_id;
    new.permissions_overridden_by := old.permissions_overridden_by;
    new.permissions_overridden_at := old.permissions_overridden_at;
    new.permissions_override_reason := old.permissions_override_reason;

    if old.permissions_overridden_at is null and old.status in ('pending_review', 'rejected') then
      new.allow_download := new.requested_allow_download;
      new.show_identity := new.requested_show_identity;
    else
      new.requested_allow_download := old.requested_allow_download;
      new.requested_show_identity := old.requested_show_identity;
      new.allow_download := old.allow_download;
      new.show_identity := old.show_identity;
    end if;
  end if;

  return new;
end;
$function$;

-- 4. Supporting index for branch-visibility filtered library queries.
CREATE INDEX IF NOT EXISTS idx_resources_branch_visibility
  ON public.resources (status, is_college_wide, branch_id, created_at DESC);
