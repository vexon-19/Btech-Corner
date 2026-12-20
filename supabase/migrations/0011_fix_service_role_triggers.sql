-- ============================================================================
-- BTECH CORNER — Fix Column-Protection Triggers Under Modern Secret Keys
-- Migration: 0011_fix_service_role_triggers.sql
-- Target: Supabase PostgreSQL 15+
--
-- ROOT CAUSE FIXED:
--   Supabase projects using modern opaque Secret Keys (`sb_secret_...`) do NOT
--   populate `request.jwt.claim.role` because `sb_secret_...` is not a JWT.
--   Previously, `SECURITY DEFINER` triggers checked ONLY `request.jwt.claim.role`,
--   causing server `service_role` REST updates AND nested `SECURITY DEFINER`
--   vote/download counter triggers (`sync_resource_helpful_count`,
--   `sync_resource_download_count`) to fall back to `actor_role = 'student'` and
--   silently reset `resources.status` back to `'pending_review'`.
--
-- SOLUTION:
--   Keep column-protection triggers `SECURITY INVOKER` with pinned `search_path`
--   so `current_user` accurately reflects `'service_role'` (for `sb_secret_...`
--   and JWT service_role) and `'postgres'`/`'supabase_admin'` (for SQL Editor
--   and trusted `SECURITY DEFINER` internal counter triggers), while user sessions
--   resolve roles securely via `public.current_user_role()`.
--   RLS stays enabled and unchanged; no duplicate triggers/constraints are created.
-- ============================================================================

do $$
begin
  -- 1. protect_resource_moderation_columns (supports both 0010 and pre-0010 schemas)
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'resources'
      and column_name = 'allow_download'
  ) then
    execute $fn$
      create or replace function public.protect_resource_moderation_columns()
      returns trigger
      language plpgsql
      set search_path = public
      as $body$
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
      $body$;
    $fn$;

    execute $fn$
      create or replace function public.enforce_resource_insert_defaults()
      returns trigger
      language plpgsql
      set search_path = public
      as $body$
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
      $body$;
    $fn$;
  else
    execute $fn$
      create or replace function public.protect_resource_moderation_columns()
      returns trigger
      language plpgsql
      set search_path = public
      as $body$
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

        if coalesce(actor_role, 'student') not in ('admin', 'moderator', 'super_admin') then
          new.status := 'pending_review';
          new.reviewed_by := null;
          new.reviewed_at := null;
          new.moderation_notes := null;
          new.uploader_id := old.uploader_id;
          new.college_id := old.college_id;
          new.branch_id := old.branch_id;
        end if;

        return new;
      end;
      $body$;
    $fn$;
  end if;

  -- 2. protect_profile_privileged_columns (supports both 0010 and pre-0010 schemas)
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'suspended_until'
  ) then
    execute $fn$
      create or replace function public.protect_profile_privileged_columns()
      returns trigger
      language plpgsql
      set search_path = public
      as $body$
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
          if new.role is distinct from old.role then
            raise exception 'Role modification is restricted to Super Admin.';
          end if;
          if new.is_suspended is distinct from old.is_suspended
             or new.suspension_reason is distinct from old.suspension_reason
             or new.suspended_until is distinct from old.suspended_until
             or new.suspended_at is distinct from old.suspended_at
             or new.suspended_by is distinct from old.suspended_by then
            raise exception 'Suspension flags can only be changed by administrators.';
          end if;
          if new.admin_username is distinct from old.admin_username then
            raise exception 'Admin usernames are restricted to Super Admin.';
          end if;
          if new.college_id is distinct from old.college_id or new.branch_id is distinct from old.branch_id then
            raise exception 'Students cannot alter their verified college or branch directly.';
          end if;
          return new;
        end if;

        if actor_role = 'admin' then
          if new.role is distinct from old.role then
            raise exception 'Only Super Admin may assign or modify administrator roles.';
          end if;
          if new.admin_username is distinct from old.admin_username then
            raise exception 'Only Super Admin may assign administrator login usernames.';
          end if;
          if old.role = 'super_admin' and (
            new.is_suspended is distinct from old.is_suspended
            or new.suspension_reason is distinct from old.suspension_reason
            or new.suspended_until is distinct from old.suspended_until
            or new.college_id is distinct from old.college_id
            or new.branch_id is distinct from old.branch_id
          ) then
            raise exception 'Ordinary administrators cannot modify Super Admin accounts.';
          end if;
          if old.role = 'admin' and auth.uid() is distinct from old.id and (
            new.is_suspended is distinct from old.is_suspended
            or new.suspension_reason is distinct from old.suspension_reason
            or new.suspended_until is distinct from old.suspended_until
          ) then
            raise exception 'Only Super Admin may suspend or restore another administrator.';
          end if;
        end if;

        if old.role = 'super_admin' and new.is_suspended = true then
          raise exception 'Super Admin account cannot be suspended directly.';
        end if;

        return new;
      end;
      $body$;
    $fn$;
  elsif exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'admin_username'
  ) then
    execute $fn$
      create or replace function public.protect_profile_privileged_columns()
      returns trigger
      language plpgsql
      set search_path = public
      as $body$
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
          if new.role is distinct from old.role then
            raise exception 'Role modification is restricted to Super Admin.';
          end if;
          if new.is_suspended is distinct from old.is_suspended
             or new.suspension_reason is distinct from old.suspension_reason then
            raise exception 'Suspension flags can only be changed by administrators.';
          end if;
          if new.admin_username is distinct from old.admin_username then
            raise exception 'Admin usernames are restricted to Super Admin.';
          end if;
          if new.college_id is distinct from old.college_id or new.branch_id is distinct from old.branch_id then
            raise exception 'Students cannot alter their verified college or branch directly.';
          end if;
          return new;
        end if;

        if actor_role = 'admin' then
          if new.role is distinct from old.role then
            raise exception 'Only Super Admin may assign or modify administrator roles.';
          end if;
          if new.admin_username is distinct from old.admin_username then
            raise exception 'Only Super Admin may assign administrator login usernames.';
          end if;
          if old.role = 'super_admin' and (
            new.is_suspended is distinct from old.is_suspended
            or new.suspension_reason is distinct from old.suspension_reason
            or new.college_id is distinct from old.college_id
            or new.branch_id is distinct from old.branch_id
          ) then
            raise exception 'Ordinary administrators cannot modify Super Admin accounts.';
          end if;
          if old.role = 'admin' and auth.uid() is distinct from old.id and (
            new.is_suspended is distinct from old.is_suspended
            or new.suspension_reason is distinct from old.suspension_reason
          ) then
            raise exception 'Only Super Admin may suspend or restore another administrator.';
          end if;
        end if;

        if old.role = 'super_admin' and new.is_suspended = true then
          raise exception 'Super Admin account cannot be suspended directly.';
        end if;

        return new;
      end;
      $body$;
    $fn$;
  end if;

  -- 3. protect_discussion_privileged_columns (if discussions has moderation columns)
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'discussions'
      and column_name = 'is_hidden'
  ) then
    execute $fn$
      create or replace function public.protect_discussion_privileged_columns()
      returns trigger
      language plpgsql
      set search_path = public
      as $body$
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
           or claims_role = 'service_role'
           or tg_nargs > 0
           or pg_trigger_depth() > 1 then
          return new;
        end if;

        actor_role := public.current_user_role();

        if coalesce(actor_role, 'student') not in ('admin', 'moderator', 'super_admin') then
          new.author_id := old.author_id;
          new.college_id := old.college_id;
          new.branch_id := old.branch_id;
          new.reply_count := old.reply_count;
          new.helpful_count := old.helpful_count;
          new.is_pinned := old.is_pinned;
          new.is_hidden := old.is_hidden;
          new.moderation_reason := old.moderation_reason;
          new.moderated_by := old.moderated_by;
          new.moderated_at := old.moderated_at;
        end if;

        return new;
      end;
      $body$;
    $fn$;
  end if;
end
$$;

-- Re-verify RLS remains strictly enabled on resources without altering policy scope
alter table public.resources enable row level security;

notify pgrst, 'reload schema';
