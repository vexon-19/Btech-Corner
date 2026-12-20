-- Migration 0019: Complete College Representative Appointment, Permissions & Verified Badge System
-- Extends existing public.college_representatives without duplicating role systems.

BEGIN;

-- 1. Extend existing college_representatives table idempotently
ALTER TABLE public.college_representatives
  ADD COLUMN IF NOT EXISTS permissions jsonb NOT NULL DEFAULT jsonb_build_object(
    'resource_review', true,
    'resource_approve', true,
    'event_create', true,
    'event_manage', true,
    'college_content_moderate', false,
    'college_announcements', true,
    'college_analytics', true
  ),
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS revoked_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS revoked_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS revoke_reason text;

-- Enforce at most ONE active representative assignment per student account (preserves revoked history)
CREATE UNIQUE INDEX IF NOT EXISTS idx_college_reps_one_active_per_user
  ON public.college_representatives (user_id)
  WHERE is_active = true;

-- 2. Lock down direct table visibility so private audit/permission metadata isn't exposed to anon/peers
DROP POLICY IF EXISTS "College reps readable by anon" ON public.college_representatives;
DROP POLICY IF EXISTS "College reps public" ON public.college_representatives;

REVOKE ALL ON TABLE public.college_representatives FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.college_representatives TO authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.college_representatives TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.college_representatives TO service_role;

-- Authenticated user can read their OWN assignment row; Admin / Super Admin can read all rows
CREATE POLICY "College reps self or admin select"
  ON public.college_representatives
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND (user_id = auth.uid() OR public.is_admin_role())
  );

-- Only Super Admin may insert/update/delete college_representatives directly
DROP POLICY IF EXISTS "Super admin manages college reps" ON public.college_representatives;
CREATE POLICY "Super admin manages college reps"
  ON public.college_representatives
  FOR ALL
  TO authenticated
  USING (public.is_super_admin_role())
  WITH CHECK (public.is_super_admin_role());

-- 3. Auto-maintain updated_at and enforce Super Admin-only mutations trigger
CREATE OR REPLACE FUNCTION public.protect_college_rep_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
  claims_role text := '';
BEGIN
  BEGIN
    claims_role := coalesce(
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'),
      ''
    );
  EXCEPTION WHEN others THEN
    claims_role := '';
  END;

  IF current_user IN ('service_role', 'postgres', 'supabase_admin')
     OR jwt_role = 'service_role'
     OR claims_role = 'service_role'
     OR public.is_super_admin_role() THEN
    IF TG_OP = 'UPDATE' THEN
      NEW.updated_at := now();
    END IF;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Only Super Admin may modify College Representative assignments.';
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_college_rep_row ON public.college_representatives;
CREATE TRIGGER trg_protect_college_rep_row
  BEFORE INSERT OR UPDATE OR DELETE ON public.college_representatives
  FOR EACH ROW EXECUTE FUNCTION public.protect_college_rep_row();

REVOKE EXECUTE ON FUNCTION public.protect_college_rep_row() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.protect_college_rep_row() TO service_role;

-- 4. Narrow, privacy-safe RPC returning ONLY verified badge metadata for active representatives
CREATE OR REPLACE FUNCTION public.get_verified_college_rep_badges(p_user_ids uuid[])
RETURNS TABLE(
  user_id uuid,
  college_id uuid,
  branch_id uuid,
  title text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    cr.user_id,
    cr.college_id,
    cr.branch_id,
    cr.title
  FROM public.college_representatives cr
  JOIN public.profiles p ON p.id = cr.user_id
  WHERE cr.is_active = true
    AND p.is_suspended = false
    AND cr.user_id = ANY(coalesce(p_user_ids, ARRAY[]::uuid[]))
    AND (
      auth.uid() IS NOT NULL
      OR coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role', '') = 'service_role'
    );
$$;

REVOKE EXECUTE ON FUNCTION public.get_verified_college_rep_badges(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_verified_college_rep_badges(uuid[]) TO authenticated, service_role;

-- 5. Granular permission check function for RLS & RPC enforcement
CREATE OR REPLACE FUNCTION public.has_rep_permission(
  p_permission text,
  p_college_id uuid,
  p_branch_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    CASE
      WHEN auth.uid() IS NULL THEN false
      WHEN public.is_super_admin_role() THEN true
      WHEN p_college_id IS NULL OR p_permission IS NULL THEN false
      ELSE EXISTS (
        SELECT 1
        FROM public.college_representatives cr
        JOIN public.profiles p ON p.id = cr.user_id
        WHERE cr.user_id = auth.uid()
          AND cr.is_active = true
          AND p.is_suspended = false
          AND cr.college_id = p_college_id
          AND (
            cr.branch_id IS NULL
            OR (p_branch_id IS NOT NULL AND cr.branch_id = p_branch_id)
          )
          AND coalesce((cr.permissions ->> p_permission)::boolean, false) = true
      )
    END;
$$;

REVOKE EXECUTE ON FUNCTION public.has_rep_permission(text, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_rep_permission(text, uuid, uuid) TO authenticated, service_role;

-- 6. Tighten can_manage_campus_event so disabling event_create/event_manage takes effect in Postgres RLS
CREATE OR REPLACE FUNCTION public.can_manage_campus_event(
  p_college_id uuid,
  p_branch_id uuid,
  p_visibility text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    CASE
      WHEN auth.uid() IS NULL THEN false
      WHEN public.is_super_admin_role() THEN true
      WHEN p_visibility = 'college' AND p_college_id IS NOT NULL THEN
        EXISTS (
          SELECT 1
          FROM public.college_representatives cr
          JOIN public.profiles p ON p.id = cr.user_id
          WHERE cr.user_id = auth.uid()
            AND cr.is_active = true
            AND p.is_suspended = false
            AND cr.college_id = p_college_id
            AND (
              cr.branch_id IS NULL
              OR (p_branch_id IS NOT NULL AND cr.branch_id = p_branch_id)
            )
            AND (
              coalesce((cr.permissions ->> 'event_create')::boolean, false) = true
              OR coalesce((cr.permissions ->> 'event_manage')::boolean, false) = true
            )
        )
      ELSE false
    END;
$$;

REVOKE EXECUTE ON FUNCTION public.can_manage_campus_event(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_campus_event(uuid, uuid, text) TO authenticated, service_role;

-- 7. Representative appointment history helper index for fast audit lookup
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_rep_actions
  ON public.admin_audit_logs (action, created_at DESC)
  WHERE action LIKE 'college_rep.%' OR action LIKE 'rep.%';

COMMIT;
