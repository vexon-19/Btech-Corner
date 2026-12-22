-- 0026_fix_deletion_cascade_triggers.sql
-- Fixes two trigger bugs that interfered with permanent user account deletion:
-- 1. protect_college_rep_row() returned NEW (NULL) on BEFORE DELETE, silently cancelling
--    ON DELETE CASCADE from public.profiles and leaving orphaned rows in college_representatives.
-- 2. prevent_audit_log_mutation() blocked the internal FK ON DELETE SET NULL cascade on
--    admin_audit_logs.actor_id, preventing deletion of any Admin/Super Admin who had audit history.
--    All audit logs remain strictly append-only and immutable against modification or deletion.

CREATE OR REPLACE FUNCTION public.protect_college_rep_row()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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

  IF current_user IN ('service_role', 'postgres', 'supabase_admin', 'supabase_auth_admin')
     OR jwt_role = 'service_role'
     OR claims_role = 'service_role'
     OR public.is_super_admin_role() THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    IF TG_OP = 'UPDATE' THEN
      NEW.updated_at := now();
    END IF;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Only Super Admin may modify College Representative assignments.';
END;
$function$;

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  -- Allow ONLY the internal FK ON DELETE SET NULL cascade on actor_id after the actor profile
  -- has been deleted, while keeping every other column strictly unchanged.
  if tg_op = 'UPDATE'
     and current_user in ('postgres', 'supabase_admin', 'supabase_auth_admin')
     and old.actor_id is not null
     and new.actor_id is null
     and not exists (select 1 from public.profiles p where p.id = old.actor_id)
     and (to_jsonb(new) - 'actor_id') = (to_jsonb(old) - 'actor_id') then
    return new;
  end if;

  raise exception 'Admin audit logs are append-only and cannot be modified or deleted.';
end;
$function$;
