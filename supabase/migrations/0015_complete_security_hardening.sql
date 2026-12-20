-- ============================================================================
-- BTECH CORNER — Migration 0015: Complete Supabase Database Security Hardening
-- Target: Supabase PostgreSQL 15+ (apply AFTER 0001..0014; safe if 0013/0014 absent)
--
-- Transaction-safe, idempotent, backward-compatible remediation addressing:
--   [CRITICAL] Fix 0014 regression in protect_profile_privileged_columns()
--              (restores email_verified/college_id/branch_id/semester_id/academic_year
--              locks, restores Admin vs Super Admin hierarchy, removes pg_trigger_depth
--              bypass, pins search_path = '').
--   [CRITICAL] Lock down public.profiles: self/admin SELECT only, column-level
--              UPDATE grants strictly for safe editable columns, no INSERT/DELETE
--              for anon/authenticated, narrow get_same_branch_peers() RPC for peers.
--   [CRITICAL] Revoke PUBLIC/anon/authenticated EXECUTE on internal SECURITY DEFINER
--              & trigger functions (including sync_contributor_badges).
--   [HIGH]     Pin set search_path = '' and fully schema-qualify all SECURITY DEFINER
--              helper & public RPC functions.
--   [HIGH]     Fix missing WITH CHECK & self-approval vulnerabilities in Teams & Projects
--              (team_join_requests, team_members role escalation, team_discussions, etc.).
--   [HIGH]     Restrict anon column-level SELECT on resources (no uploader_id/file_path
--              leak on anonymous resources), teams (no invite_code leak), and
--              platform_settings (no admin email alert config leak).
--   [HIGH]     Enforce least privilege on college_requests, campus_events, opportunities,
--              student_follows, student_credentials, downloads, admin_audit_logs,
--              and discussions.
--   [HIGH]     Sweep & revoke write privileges from anon on all public tables and
--              re-confirm private Storage buckets have public = false.
--
-- NOTE ON FORCE ROW LEVEL SECURITY:
--   FORCE ROW LEVEL SECURITY is intentionally NOT enabled blindly on public.profiles
--   or counter-updated tables. In Supabase, table-owner SECURITY DEFINER RPCs
--   (e.g. current_user_role(), get_public_platform_stats(), get_public_contributors())
--   rely on table-owner execution to avoid infinite RLS recursion on self-lookups.
--   Direct access by anon and authenticated roles is strictly constrained by RLS
--   and minimal column-level GRANTs below.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 1. Harden Core RLS Helper Functions (search_path = '', schema-qualified)
-- ----------------------------------------------------------------------------

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid();
$$;

create or replace function public.current_user_college_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.college_id
  from public.profiles p
  where p.id = auth.uid();
$$;

create or replace function public.current_user_branch_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.branch_id
  from public.profiles p
  where p.id = auth.uid();
$$;

create or replace function public.is_admin_role()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_role() in ('admin', 'super_admin'), false);
$$;

create or replace function public.is_staff_role()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_role() in ('moderator', 'admin', 'super_admin'), false);
$$;

revoke all on function public.current_user_role() from public, anon;
revoke all on function public.current_user_college_id() from public, anon;
revoke all on function public.current_user_branch_id() from public, anon;
revoke all on function public.is_admin_role() from public, anon;
revoke all on function public.is_staff_role() from public, anon;

grant execute on function public.current_user_role() to authenticated, service_role;
grant execute on function public.current_user_college_id() to authenticated, service_role;
grant execute on function public.current_user_branch_id() to authenticated, service_role;
grant execute on function public.is_admin_role() to authenticated, service_role;
grant execute on function public.is_staff_role() to authenticated, service_role;

-- Harden team role helpers if migration 0013 is installed
do $$
begin
  if to_regclass('public.team_members') is not null then
    execute $fn$
      create or replace function public.is_team_member(p_team_id uuid)
      returns boolean
      language sql
      stable
      security definer
      set search_path = ''
      as $body$
        select exists (
          select 1
          from public.team_members tm
          where tm.team_id = p_team_id
            and tm.user_id = auth.uid()
        );
      $body$;
    $fn$;

    execute $fn$
      create or replace function public.has_team_role(p_team_id uuid, p_roles text[])
      returns boolean
      language sql
      stable
      security definer
      set search_path = ''
      as $body$
        select exists (
          select 1
          from public.team_members tm
          where tm.team_id = p_team_id
            and tm.user_id = auth.uid()
            and tm.role = any(p_roles)
        );
      $body$;
    $fn$;

    revoke all on function public.is_team_member(uuid) from public, anon;
    revoke all on function public.has_team_role(uuid, text[]) from public, anon;
    grant execute on function public.is_team_member(uuid) to authenticated, service_role;
    grant execute on function public.has_team_role(uuid, text[]) to authenticated, service_role;
  end if;
end
$$;

-- ----------------------------------------------------------------------------
-- 2. CRITICAL FIX: Restore & Harden protect_profile_privileged_columns()
--    Fixes 0014 regression: locks email_verified, id, created_at, college_id,
--    branch_id, semester_id, academic_year, role, admin_username, verification,
--    suspension, and social counter columns. Removes pg_trigger_depth() bypass.
-- ----------------------------------------------------------------------------

do $$
declare
  v_has_v14 boolean;
  v_has_v10 boolean;
  v_has_v08 boolean;
begin
  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'is_verified'
  ) into v_has_v14;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'suspended_until'
  ) into v_has_v10;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'admin_username'
  ) into v_has_v08;

  if v_has_v14 then
    execute $fn$
      create or replace function public.protect_profile_privileged_columns()
      returns trigger
      language plpgsql
      security invoker
      set search_path = ''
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

        -- Only trusted server/system roles may mutate privileged identity columns.
        -- Explicitly NO pg_trigger_depth() bypass.
        if current_user in ('service_role', 'postgres', 'supabase_admin')
           or jwt_role = 'service_role'
           or claims_role = 'service_role' then
          return new;
        end if;

        if new.id is distinct from old.id
           or new.created_at is distinct from old.created_at then
          raise exception 'Immutable profile identifier or timestamp cannot be altered.';
        end if;

        if new.email_verified is distinct from old.email_verified then
          raise exception 'Email verification status can only be set by trusted auth verification.';
        end if;

        if new.is_verified is distinct from old.is_verified
           or new.verified_method is distinct from old.verified_method
           or new.verified_at is distinct from old.verified_at then
          raise exception 'Student verification badges can only be set through server review.';
        end if;

        if new.followers_count is distinct from old.followers_count
           or new.following_count is distinct from old.following_count then
          new.followers_count := old.followers_count;
          new.following_count := old.following_count;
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
          if new.college_id is distinct from old.college_id
             or new.branch_id is distinct from old.branch_id
             or new.semester_id is distinct from old.semester_id
             or new.academic_year is distinct from old.academic_year then
            raise exception 'Students cannot alter verified college, branch, semester, or academic year directly.';
          end if;
          return new;
        end if;

        -- Ordinary admins cannot change roles, admin usernames, or touch super_admin / sibling admins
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
  elsif v_has_v10 and v_has_v08 then
    execute $fn$
      create or replace function public.protect_profile_privileged_columns()
      returns trigger
      language plpgsql
      security invoker
      set search_path = ''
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

        if new.id is distinct from old.id or new.created_at is distinct from old.created_at then
          raise exception 'Immutable profile identifier or timestamp cannot be altered.';
        end if;

        if new.email_verified is distinct from old.email_verified then
          raise exception 'Email verification status can only be set by trusted auth verification.';
        end if;

        actor_role := public.current_user_role();
        if coalesce(actor_role, 'student') not in ('admin', 'super_admin') then
          if new.role is distinct from old.role
             or new.is_suspended is distinct from old.is_suspended
             or new.suspension_reason is distinct from old.suspension_reason
             or new.suspended_until is distinct from old.suspended_until
             or new.suspended_at is distinct from old.suspended_at
             or new.suspended_by is distinct from old.suspended_by
             or new.admin_username is distinct from old.admin_username
             or new.college_id is distinct from old.college_id
             or new.branch_id is distinct from old.branch_id
             or new.semester_id is distinct from old.semester_id
             or new.academic_year is distinct from old.academic_year then
            raise exception 'Privileged profile columns are restricted.';
          end if;
          return new;
        end if;

        if actor_role = 'admin' and (
          new.role is distinct from old.role
          or new.admin_username is distinct from old.admin_username
          or (old.role in ('super_admin', 'admin') and auth.uid() is distinct from old.id)
        ) then
          raise exception 'Only Super Admin may perform this account change.';
        end if;

        if old.role = 'super_admin' and new.is_suspended = true then
          raise exception 'Super Admin account cannot be suspended directly.';
        end if;

        return new;
      end;
      $body$;
    $fn$;
  end if;
end
$$;

drop trigger if exists trg_protect_profile_privileged_columns on public.profiles;
create trigger trg_protect_profile_privileged_columns
before update on public.profiles
for each row execute function public.protect_profile_privileged_columns();

-- Note: Sync triggers for followers_count / following_count run as SECURITY DEFINER
-- owned by postgres, so current_user is 'postgres' inside the trigger and updates
-- cleanly even without pg_trigger_depth() bypass!

-- ----------------------------------------------------------------------------
-- 3. Narrow Safe RPC for Same-Branch Peer Discovery (Enforces Privacy Flags)
-- ----------------------------------------------------------------------------

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'is_verified'
  ) then
    execute $fn$
      create or replace function public.get_same_branch_peers(p_limit integer default 24)
      returns table (
        id uuid,
        full_name text,
        username text,
        avatar_url text,
        bio text,
        college_label text,
        branch_label text,
        semester_label text,
        is_verified boolean
      )
      language sql
      stable
      security definer
      set search_path = ''
      as $body$
        with viewer as (
          select p.id, p.college_id, p.branch_id, p.is_suspended
          from public.profiles p
          where p.id = auth.uid()
          limit 1
        )
        select
          peer.id,
          peer.full_name,
          peer.username,
          peer.avatar_url,
          case when char_length(trim(coalesce(peer.bio, ''))) > 0 then peer.bio else '' end as bio,
          case when peer.show_college_publicly then c.short_name else null end as college_label,
          case when peer.show_branch_publicly then b.name else null end as branch_label,
          case when peer.show_semester_publicly then s.label else null end as semester_label,
          coalesce(peer.is_verified, false) as is_verified
        from viewer v
        join public.profiles peer
          on peer.college_id = v.college_id
          and peer.branch_id = v.branch_id
          and peer.id <> v.id
          and peer.is_suspended = false
        left join public.colleges c on c.id = peer.college_id and c.is_active = true
        left join public.branches b on b.id = peer.branch_id and b.is_active = true
        left join public.semesters s on s.id = peer.semester_id and s.is_active = true
        where auth.uid() is not null
          and v.is_suspended = false
        order by peer.created_at desc
        limit greatest(1, least(coalesce(p_limit, 24), 50));
      $body$;
    $fn$;
  else
    execute $fn$
      create or replace function public.get_same_branch_peers(p_limit integer default 24)
      returns table (
        id uuid,
        full_name text,
        username text,
        avatar_url text,
        bio text,
        college_label text,
        branch_label text,
        semester_label text,
        is_verified boolean
      )
      language sql
      stable
      security definer
      set search_path = ''
      as $body$
        with viewer as (
          select p.id, p.college_id, p.branch_id, p.is_suspended
          from public.profiles p
          where p.id = auth.uid()
          limit 1
        )
        select
          peer.id,
          peer.full_name,
          null::text as username,
          peer.avatar_url,
          case when char_length(trim(coalesce(peer.bio, ''))) > 0 then peer.bio else '' end as bio,
          case when peer.show_college_publicly then c.short_name else null end as college_label,
          case when peer.show_branch_publicly then b.name else null end as branch_label,
          case when peer.show_semester_publicly then s.label else null end as semester_label,
          false as is_verified
        from viewer v
        join public.profiles peer
          on peer.college_id = v.college_id
          and peer.branch_id = v.branch_id
          and peer.id <> v.id
          and peer.is_suspended = false
        left join public.colleges c on c.id = peer.college_id and c.is_active = true
        left join public.branches b on b.id = peer.branch_id and b.is_active = true
        left join public.semesters s on s.id = peer.semester_id and s.is_active = true
        where auth.uid() is not null
          and v.is_suspended = false
        order by peer.created_at desc
        limit greatest(1, least(coalesce(p_limit, 24), 50));
      $body$;
    $fn$;
  end if;
end
$$;

revoke all on function public.get_same_branch_peers(integer) from public, anon;
grant execute on function public.get_same_branch_peers(integer) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 4. Lock Down public.profiles RLS & Column-Level Grants
-- ----------------------------------------------------------------------------

alter table public.profiles enable row level security;

revoke all on public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;
grant all privileges on public.profiles to service_role;

-- Grant column-level UPDATE strictly on safe user-editable columns (never role,
-- email_verified, is_verified, verified_*, admin_username, suspended_*, college_id,
-- branch_id, semester_id, academic_year, followers_count, following_count, id, created_at)
do $$
declare
  v_col text;
  v_safe_cols text[] := array[
    'full_name',
    'avatar_url',
    'bio',
    'show_college_publicly',
    'show_branch_publicly',
    'show_semester_publicly',
    'username',
    'skills',
    'cover_path',
    'cover_image_url',
    'course_type',
    'degree_name',
    'department_name',
    'graduation_year',
    'state_name',
    'city_name',
    'interests',
    'updated_at'
  ];
begin
  foreach v_col in array v_safe_cols loop
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'profiles' and column_name = v_col
    ) then
      execute format('grant update (%I) on public.profiles to authenticated', v_col);
    end if;
  end loop;
end
$$;

-- Self or Admin/Super Admin only (closes peer full-row read & stops moderators seeing admin_username)
drop policy if exists "Profiles readable by self or same-branch peers" on public.profiles;
drop policy if exists "Profiles readable by self or admin" on public.profiles;
create policy "Profiles readable by self or admin" on public.profiles
for select to authenticated
using (
  auth.uid() = id
  or public.is_admin_role()
);

drop policy if exists "Users update own profile visibility and bio" on public.profiles;
create policy "Users update own profile visibility and bio" on public.profiles
for update to authenticated
using (
  auth.uid() = id
  or public.is_admin_role()
)
with check (
  auth.uid() = id
  or public.is_admin_role()
);

-- ----------------------------------------------------------------------------
-- 5. Harden All Remaining SECURITY DEFINER RPCs & Trigger Functions
-- ----------------------------------------------------------------------------

-- Revoke direct execution of internal sync_contributor_badges from PUBLIC/anon/authenticated
do $$
begin
  if to_regprocedure('public.sync_contributor_badges(uuid)') is not null then
    revoke all on function public.sync_contributor_badges(uuid) from public, anon, authenticated;
    grant execute on function public.sync_contributor_badges(uuid) to service_role;
  end if;
end
$$;

-- Pin search_path = '' on every existing SECURITY DEFINER and trigger function in public
do $$
declare
  fn record;
  v_sig text;
begin
  for fn in
    select p.oid, n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'handle_updated_at',
        'protect_profile_privileged_columns',
        'protect_resource_moderation_columns',
        'enforce_resource_insert_defaults',
        'protect_discussion_privileged_columns',
        'protect_comment_privileged_columns',
        'protect_project_privileged_columns',
        'prevent_audit_log_mutation',
        'sync_resource_helpful_count',
        'sync_resource_download_count',
        'sync_discussion_reply_count',
        'sync_comment_helpful_count',
        'sync_contributor_badges',
        'trg_sync_badges_from_resource',
        'trg_sync_badges_from_comment',
        'notify_on_discussion_reply',
        'touch_shree_conversation_updated_at',
        'sync_project_likes_count',
        'sync_project_views_count',
        'sync_project_comments_count',
        'sync_project_bookmarks_count',
        'sync_college_normalized_name',
        'sync_student_follow_counts',
        'sync_discussion_likes_count',
        'sync_discussion_bookmarks_count',
        'get_public_platform_stats',
        'get_public_approved_resources',
        'get_public_contributors',
        'get_public_contributor_profile',
        'get_public_contributor_resources',
        'get_community_discussions',
        'get_community_discussion_comments'
      )
  loop
    v_sig := format('%I.%I(%s)', fn.nspname, fn.proname, fn.args);
    execute format('alter function %s set search_path = ''''', v_sig);

    -- Revoke EXECUTE from PUBLIC/anon/authenticated on internal trigger & sync functions
    if fn.proname not like 'get_%' then
      execute format('revoke all on function %s from public, anon, authenticated', v_sig);
      execute format('grant execute on function %s to service_role', v_sig);
    end if;
  end loop;
end
$$;

-- Re-confirm explicit grants on public read RPCs (aggregate/privacy-safe only)
do $$
begin
  if to_regprocedure('public.get_public_platform_stats()') is not null then
    revoke all on function public.get_public_platform_stats() from public;
    grant execute on function public.get_public_platform_stats() to anon, authenticated, service_role;
  end if;
  if to_regprocedure('public.get_public_approved_resources(integer)') is not null then
    revoke all on function public.get_public_approved_resources(integer) from public;
    grant execute on function public.get_public_approved_resources(integer) to anon, authenticated, service_role;
  end if;
  if to_regprocedure('public.get_public_contributors(uuid,text,integer)') is not null then
    revoke all on function public.get_public_contributors(uuid, text, integer) from public;
    grant execute on function public.get_public_contributors(uuid, text, integer) to anon, authenticated, service_role;
  end if;
  if to_regprocedure('public.get_public_contributor_profile(uuid)') is not null then
    revoke all on function public.get_public_contributor_profile(uuid) from public;
    grant execute on function public.get_public_contributor_profile(uuid) to anon, authenticated, service_role;
  end if;
  if to_regprocedure('public.get_public_contributor_resources(uuid,integer)') is not null then
    revoke all on function public.get_public_contributor_resources(uuid, integer) from public;
    grant execute on function public.get_public_contributor_resources(uuid, integer) to anon, authenticated, service_role;
  end if;
  if to_regprocedure('public.get_community_discussions(text,text,smallint,text,integer)') is not null then
    revoke all on function public.get_community_discussions(text, text, smallint, text, integer) from public, anon;
    grant execute on function public.get_community_discussions(text, text, smallint, text, integer) to authenticated, service_role;
  end if;
  if to_regprocedure('public.get_community_discussion_comments(uuid)') is not null then
    revoke all on function public.get_community_discussion_comments(uuid) from public, anon;
    grant execute on function public.get_community_discussion_comments(uuid) to authenticated, service_role;
  end if;
end
$$;

-- ----------------------------------------------------------------------------
-- 6. Prevent Anonymous Column Scraping on resources, teams & platform_settings
-- ----------------------------------------------------------------------------

-- A. public.resources: anon can only SELECT safe public display columns (never
--    uploader_id, file_path, moderation_notes, reviewed_by, or override metadata)
do $$
declare
  v_col text;
  v_anon_res_cols text[] := array[
    'id', 'title', 'description', 'category_id', 'college_id', 'branch_id',
    'semester_id', 'subject_name', 'unit_label', 'resource_type', 'academic_year',
    'academic_session', 'tags', 'file_mime_type', 'file_size_bytes', 'cover_image_path',
    'is_college_wide', 'allow_download', 'show_identity', 'status',
    'download_count', 'helpful_count', 'created_at', 'updated_at'
  ];
begin
  revoke all on public.resources from anon;
  foreach v_col in array v_anon_res_cols loop
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'resources' and column_name = v_col
    ) then
      execute format('grant select (%I) on public.resources to anon', v_col);
    end if;
  end loop;
end
$$;

-- Separate anon SELECT policy on resources so anon never invokes is_staff_role()
drop policy if exists "Approved resources public; unapproved restricted" on public.resources;
drop policy if exists "Approved resources readable by anon" on public.resources;
create policy "Approved resources readable by anon" on public.resources
for select to anon
using (status = 'approved');

create policy "Approved resources public; unapproved restricted" on public.resources
for select to authenticated
using (
  status = 'approved'
  or uploader_id = auth.uid()
  or public.is_staff_role()
);

-- B. public.teams: anon can never read invite_code directly
do $$
declare
  v_col text;
  v_anon_team_cols text[] := array[
    'id', 'team_code', 'name', 'username', 'logo_path', 'description',
    'project_title', 'project_category', 'required_skills', 'college_id',
    'branch_id', 'department_name', 'visibility', 'join_mode', 'allow_join_requests',
    'max_members', 'project_progress', 'status', 'created_at', 'updated_at'
  ];
begin
  if to_regclass('public.teams') is not null then
    revoke all on public.teams from anon;
    foreach v_col in array v_anon_team_cols loop
      if exists (
        select 1 from information_schema.columns
        where table_schema = 'public' and table_name = 'teams' and column_name = v_col
      ) then
        execute format('grant select (%I) on public.teams to anon', v_col);
      end if;
    end loop;

    drop policy if exists "Public active teams readable; private restricted" on public.teams;
    drop policy if exists "Public active teams readable by anon" on public.teams;
    create policy "Public active teams readable by anon" on public.teams
    for select to anon
    using (visibility = 'public' and status in ('active', 'completed'));

    create policy "Public active teams readable; private restricted" on public.teams
    for select to authenticated
    using (
      (visibility = 'public' and status in ('active', 'completed'))
      or public.is_team_member(id)
      or public.is_admin_role()
    );
  end if;
end
$$;

-- C. public.platform_settings: anon can never read admin alert configuration columns
do $$
declare
  v_col text;
  v_anon_ps_cols text[] := array[
    'id', 'allow_registrations', 'allow_cross_branch_discussions',
    'require_resource_approval', 'max_upload_mb', 'platform_notice',
    'shree_enabled', 'shree_welcome_message', 'shree_suggested_prompts'
  ];
begin
  if to_regclass('public.platform_settings') is not null then
    revoke all on public.platform_settings from anon;
    foreach v_col in array v_anon_ps_cols loop
      if exists (
        select 1 from information_schema.columns
        where table_schema = 'public' and table_name = 'platform_settings' and column_name = v_col
      ) then
        execute format('grant select (%I) on public.platform_settings to anon', v_col);
      end if;
    end loop;
  end if;
end
$$;

-- D. Split public catalog SELECT policies (to anon vs to authenticated) so anon
--    NEVER triggers evaluation of is_admin_role() (which is revoked from anon!)
do $$
begin
  if to_regclass('public.colleges') is not null then
    drop policy if exists "Active colleges readable" on public.colleges;
    drop policy if exists "Active colleges readable by anon" on public.colleges;
    create policy "Active colleges readable by anon" on public.colleges
    for select to anon using (is_active = true);
    create policy "Active colleges readable" on public.colleges
    for select to authenticated using (is_active = true or public.is_admin_role());
  end if;

  if to_regclass('public.branches') is not null then
    drop policy if exists "Active branches readable" on public.branches;
    drop policy if exists "Active branches readable by anon" on public.branches;
    create policy "Active branches readable by anon" on public.branches
    for select to anon using (is_active = true);
    create policy "Active branches readable" on public.branches
    for select to authenticated using (is_active = true or public.is_admin_role());
  end if;

  if to_regclass('public.semesters') is not null then
    drop policy if exists "Active semesters readable" on public.semesters;
    drop policy if exists "Active semesters readable by anon" on public.semesters;
    create policy "Active semesters readable by anon" on public.semesters
    for select to anon using (is_active = true);
    create policy "Active semesters readable" on public.semesters
    for select to authenticated using (is_active = true or public.is_admin_role());
  end if;

  if to_regclass('public.subjects') is not null then
    drop policy if exists "Subjects readable" on public.subjects;
    drop policy if exists "Subjects readable by anon" on public.subjects;
    create policy "Subjects readable by anon" on public.subjects
    for select to anon using (true);
    create policy "Subjects readable" on public.subjects
    for select to authenticated using (true);
  end if;

  if to_regclass('public.college_departments') is not null then
    drop policy if exists "College departments readable" on public.college_departments;
    drop policy if exists "College departments readable by anon" on public.college_departments;
    create policy "College departments readable by anon" on public.college_departments
    for select to anon using (is_active = true);
    create policy "College departments readable" on public.college_departments
    for select to authenticated using (is_active = true or public.is_admin_role());
  end if;

  if to_regclass('public.college_representatives') is not null then
    drop policy if exists "College reps public" on public.college_representatives;
    drop policy if exists "College reps readable by anon" on public.college_representatives;
    create policy "College reps readable by anon" on public.college_representatives
    for select to anon using (is_active = true);
    create policy "College reps public" on public.college_representatives
    for select to authenticated using (is_active = true or public.is_admin_role());
  end if;
end
$$;

-- ----------------------------------------------------------------------------
-- 7. Harden Downloads, Audit Logs, Discussions & Notifications RLS
-- ----------------------------------------------------------------------------

-- Downloads: disallow anonymous INSERT spoofing
drop policy if exists "Authenticated users record downloads" on public.downloads;
create policy "Authenticated users record downloads" on public.downloads
for insert to authenticated
with check (auth.uid() = user_id);

-- Admin audit logs: disallow moderator forged inserts & require actor_id = auth.uid()
drop policy if exists "Audit logs admin only" on public.admin_audit_logs;
create policy "Audit logs admin only" on public.admin_audit_logs
for select to authenticated
using (public.is_admin_role());

drop policy if exists "Audit logs insert by staff" on public.admin_audit_logs;
create policy "Audit logs insert by staff" on public.admin_audit_logs
for insert to authenticated
with check (
  public.is_admin_role()
  and actor_id = auth.uid()
);

-- Discussions: enforce is_suspended = false on insert & clean parentheses on SELECT
drop policy if exists "Branch members create discussions in own branch" on public.discussions;
create policy "Branch members create discussions in own branch" on public.discussions
for insert to authenticated
with check (
  auth.uid() = author_id
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_suspended = false and p.email_verified = true
  )
  and college_id = public.current_user_college_id()
  and (is_cross_branch = true or branch_id = public.current_user_branch_id())
);

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'discussions' and column_name = 'feed_scope'
  ) then
    drop policy if exists "Discussions scoped by branch" on public.discussions;
    create policy "Discussions scoped by branch" on public.discussions
    for select to authenticated
    using (
      public.is_staff_role()
      or (
        is_hidden = false
        and (
          feed_scope = 'india'
          or (
            college_id = public.current_user_college_id()
            and (is_cross_branch = true or branch_id = public.current_user_branch_id())
          )
        )
      )
    );
  end if;
end
$$;

-- ----------------------------------------------------------------------------
-- 8. Harden Teams & Projects Policies (Add WITH CHECK & Block Escalation)
-- ----------------------------------------------------------------------------

do $$
begin
  if to_regclass('public.team_join_requests') is not null then
    -- Fix self-approval bug: requesters may ONLY withdraw their own request!
    drop policy if exists "Leaders or owners update join requests" on public.team_join_requests;
    drop policy if exists "Requester withdraws own join request" on public.team_join_requests;
    drop policy if exists "Leaders update join requests" on public.team_join_requests;

    create policy "Requester withdraws own join request" on public.team_join_requests
    for update to authenticated
    using (user_id = auth.uid() and status = 'pending')
    with check (user_id = auth.uid() and status = 'withdrawn');

    create policy "Leaders update join requests" on public.team_join_requests
    for update to authenticated
    using (
      public.has_team_role(team_id, array['owner', 'co_leader'])
      or public.is_admin_role()
    )
    with check (
      public.has_team_role(team_id, array['owner', 'co_leader'])
      or public.is_admin_role()
    );
  end if;

  if to_regclass('public.team_members') is not null then
    -- Prevent co_leader from escalating self or others to owner role
    execute $fn$
      create or replace function public.protect_team_member_role()
      returns trigger
      language plpgsql
      security invoker
      set search_path = ''
      as $body$
      declare
        jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
      begin
        if current_user in ('service_role', 'postgres', 'supabase_admin')
           or jwt_role = 'service_role' then
          return new;
        end if;
        if (tg_op = 'INSERT' or new.role is distinct from old.role)
           and new.role = 'owner'
           and not public.is_admin_role() then
          if not exists (
            select 1 from public.teams t
            where t.id = new.team_id and t.owner_id = auth.uid()
          ) then
            raise exception 'Only the team owner or administrator may assign the owner role.';
          end if;
        end if;
        return new;
      end;
      $body$;
    $fn$;
    revoke all on function public.protect_team_member_role() from public, anon, authenticated;
    grant execute on function public.protect_team_member_role() to service_role;

    drop trigger if exists trg_protect_team_member_role on public.team_members;
    create trigger trg_protect_team_member_role
    before insert or update on public.team_members
    for each row execute function public.protect_team_member_role();

    drop policy if exists "Leaders manage team memberships" on public.team_members;
    create policy "Leaders manage team memberships" on public.team_members
    for all to authenticated
    using (
      public.has_team_role(team_id, array['owner', 'co_leader'])
      or public.is_admin_role()
    )
    with check (
      public.has_team_role(team_id, array['owner', 'co_leader'])
      or public.is_admin_role()
    );
  end if;

  if to_regclass('public.team_invitations') is not null then
    drop policy if exists "Leaders manage invitations" on public.team_invitations;
    create policy "Leaders manage invitations" on public.team_invitations
    for all to authenticated
    using (
      public.has_team_role(team_id, array['owner', 'co_leader'])
      or public.is_admin_role()
    )
    with check (
      public.has_team_role(team_id, array['owner', 'co_leader'])
      or public.is_admin_role()
    );
  end if;

  if to_regclass('public.team_tasks') is not null then
    drop policy if exists "Active collaborators manage tasks" on public.team_tasks;
    create policy "Active collaborators manage tasks" on public.team_tasks
    for all to authenticated
    using (public.has_team_role(team_id, array['owner', 'co_leader', 'member']) or public.is_admin_role())
    with check (public.has_team_role(team_id, array['owner', 'co_leader', 'member']) or public.is_admin_role());
  end if;

  if to_regclass('public.team_announcements') is not null then
    drop policy if exists "Team leaders manage announcements" on public.team_announcements;
    create policy "Team leaders manage announcements" on public.team_announcements
    for all to authenticated
    using (public.has_team_role(team_id, array['owner', 'co_leader']) or public.is_admin_role())
    with check (public.has_team_role(team_id, array['owner', 'co_leader']) or public.is_admin_role());
  end if;

  if to_regclass('public.team_discussions') is not null then
    drop policy if exists "Active collaborators post discussions" on public.team_discussions;
    create policy "Active collaborators post discussions" on public.team_discussions
    for all to authenticated
    using (
      (author_id = auth.uid() and public.is_team_member(team_id))
      or public.has_team_role(team_id, array['owner', 'co_leader'])
      or public.is_admin_role()
    )
    with check (
      (author_id = auth.uid() and public.has_team_role(team_id, array['owner', 'co_leader', 'member']))
      or public.has_team_role(team_id, array['owner', 'co_leader'])
      or public.is_admin_role()
    );
  end if;

  if to_regclass('public.team_files') is not null then
    drop policy if exists "Active collaborators manage files" on public.team_files;
    create policy "Active collaborators manage files" on public.team_files
    for all to authenticated
    using (public.has_team_role(team_id, array['owner', 'co_leader', 'member']) or public.is_admin_role())
    with check (public.has_team_role(team_id, array['owner', 'co_leader', 'member']) or public.is_admin_role());
  end if;

  if to_regclass('public.team_activity_logs') is not null then
    drop policy if exists "Team members append activity" on public.team_activity_logs;
    create policy "Team members append activity" on public.team_activity_logs
    for insert to authenticated
    with check (
      (actor_id = auth.uid() and public.is_team_member(team_id))
      or public.is_admin_role()
    );
  end if;

  if to_regclass('public.projects') is not null then
    drop policy if exists "Published projects readable; hidden restricted" on public.projects;
    drop policy if exists "Published projects readable by anon" on public.projects;
    create policy "Published projects readable by anon" on public.projects
    for select to anon
    using (moderation_status = 'published');

    create policy "Published projects readable; hidden restricted" on public.projects
    for select to authenticated
    using (
      moderation_status = 'published'
      or owner_id = auth.uid()
      or (team_id is not null and public.is_team_member(team_id))
      or public.is_admin_role()
    );

    drop policy if exists "Project owner or team leader updates project" on public.projects;
    create policy "Project owner or team leader updates project" on public.projects
    for update to authenticated
    using (
      owner_id = auth.uid()
      or (team_id is not null and public.has_team_role(team_id, array['owner', 'co_leader']))
      or public.is_admin_role()
    )
    with check (
      owner_id = auth.uid()
      or (team_id is not null and public.has_team_role(team_id, array['owner', 'co_leader']))
      or public.is_admin_role()
    );

    -- Remove pg_trigger_depth() bypass from protect_project_privileged_columns() too
    execute $fn$
      create or replace function public.protect_project_privileged_columns()
      returns trigger
      language plpgsql
      security invoker
      set search_path = ''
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
          new.is_featured := old.is_featured;
          new.featured_at := old.featured_at;
          new.featured_by := old.featured_by;
          new.moderation_status := old.moderation_status;
          new.moderation_reason := old.moderation_reason;
          new.views_count := old.views_count;
          new.likes_count := old.likes_count;
          new.comments_count := old.comments_count;
          new.bookmarks_count := old.bookmarks_count;
          new.owner_id := old.owner_id;
        end if;

        return new;
      end;
      $body$;
    $fn$;
    revoke all on function public.protect_project_privileged_columns() from public, anon, authenticated;
    grant execute on function public.protect_project_privileged_columns() to service_role;
  end if;

  if to_regclass('public.project_comments') is not null then
    drop policy if exists "Visible comments readable" on public.project_comments;
    drop policy if exists "Visible project comments readable by anon" on public.project_comments;
    create policy "Visible project comments readable by anon" on public.project_comments
    for select to anon
    using (is_hidden = false);

    create policy "Visible comments readable" on public.project_comments
    for select to authenticated
    using (is_hidden = false or author_id = auth.uid() or public.is_admin_role());
  end if;
end
$$;

-- ----------------------------------------------------------------------------
-- 9. Harden 0014 All-India Network Tables
-- ----------------------------------------------------------------------------

do $$
begin
  if to_regclass('public.college_requests') is not null then
    revoke update, delete on public.college_requests from authenticated;
  end if;

  if to_regclass('public.campus_events') is not null then
    revoke update, delete on public.campus_events from authenticated;
    drop policy if exists "Approved events readable; unapproved restricted" on public.campus_events;
    drop policy if exists "Approved events readable by anon" on public.campus_events;
    create policy "Approved events readable by anon" on public.campus_events
    for select to anon
    using (moderation_status = 'approved');
    create policy "Approved events readable; unapproved restricted" on public.campus_events
    for select to authenticated
    using (moderation_status = 'approved' or submitted_by = auth.uid() or public.is_staff_role());
  end if;

  if to_regclass('public.opportunities') is not null then
    revoke update, delete on public.opportunities from authenticated;
    drop policy if exists "Approved opportunities readable; unapproved restricted" on public.opportunities;
    drop policy if exists "Approved opportunities readable by anon" on public.opportunities;
    create policy "Approved opportunities readable by anon" on public.opportunities
    for select to anon
    using (moderation_status = 'approved');
    create policy "Approved opportunities readable; unapproved restricted" on public.opportunities
    for select to authenticated
    using (moderation_status = 'approved' or submitted_by = auth.uid() or public.is_staff_role());
  end if;

  if to_regclass('public.student_follows') is not null then
    drop policy if exists "Follows readable authenticated" on public.student_follows;
    create policy "Follows readable authenticated" on public.student_follows
    for select to authenticated
    using (auth.uid() is not null);
  end if;

  if to_regclass('public.student_credentials') is not null then
    drop policy if exists "Student credentials readable" on public.student_credentials;
    create policy "Student credentials readable" on public.student_credentials
    for select to authenticated
    using (
      user_id = auth.uid()
      or public.is_admin_role()
      or exists (
        select 1 from public.profiles p
        where p.id = student_credentials.user_id and p.is_suspended = false
      )
    );
  end if;

  if to_regclass('public.discussion_likes') is not null then
    drop policy if exists "Discussion likes user owned" on public.discussion_likes;
    create policy "Discussion likes user owned" on public.discussion_likes
    for all to authenticated
    using (user_id = auth.uid() or public.is_admin_role())
    with check (user_id = auth.uid());
  end if;

  if to_regclass('public.discussion_bookmarks') is not null then
    drop policy if exists "Discussion bookmarks user owned" on public.discussion_bookmarks;
    create policy "Discussion bookmarks user owned" on public.discussion_bookmarks
    for all to authenticated
    using (user_id = auth.uid() or public.is_admin_role())
    with check (user_id = auth.uid());
  end if;
end
$$;

-- ----------------------------------------------------------------------------
-- 10. Global Least-Privilege Sweep for anon + Enforce Private Storage Buckets
-- ----------------------------------------------------------------------------

do $$
declare
  t record;
begin
  for t in
    select schemaname, tablename
    from pg_tables
    where schemaname = 'public'
  loop
    execute format('alter table %I.%I enable row level security', t.schemaname, t.tablename);
    execute format(
      'revoke insert, update, delete, truncate, references, trigger on %I.%I from anon',
      t.schemaname,
      t.tablename
    );
  end loop;
end
$$;

-- Enforce public = false on all sensitive private Storage buckets if present
update storage.buckets
set public = false
where id in (
  'academic-resources',
  'bug-report-attachments',
  'teams-media',
  'network-media',
  'verification-documents'
);

commit;

notify pgrst, 'reload schema';

-- ============================================================================
-- ROLLBACK GUIDANCE (manual reference only — do not run unless reverting)
-- ============================================================================
-- 1. If a legacy client requires peer SELECT on profiles, temporarily grant
--    SELECT on public.profiles only via a view/RPC rather than reopening raw rows.
-- 2. To revert column-level UPDATE grants on profiles:
--    grant update (full_name, avatar_url, bio, show_college_publicly,
--    show_branch_publicly, show_semester_publicly) on public.profiles to authenticated;
-- 3. To revert RPC grants, re-run only the specific grant line from migrations
--    0005/0007/0008/0013 after reviewing security impact.
-- ============================================================================
