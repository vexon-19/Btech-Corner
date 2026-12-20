-- ============================================================================
-- BTech Corner — Complete PostgreSQL Role Grants, RLS Verification & Schema Reload
-- Safe, idempotent migration covering anon, authenticated, and service_role.
-- Fixes:
--   - "permission denied for table semesters" (including service_role & anon)
--   - "permission denied for table colleges" / branches / profiles /
--     student_private_details / user_preferences / resources
--   - Refreshes PostgREST schema & foreign-key relationship cache
-- Does NOT disable RLS or drop/overwrite existing valid policies.
-- ============================================================================

-- 1. Schema usage for all PostgREST API roles
grant usage on schema public to anon, authenticated, service_role;

-- 2. Execute grants on existing RLS helper functions
grant execute on function public.current_user_role() to anon, authenticated, service_role;
grant execute on function public.current_user_college_id() to anon, authenticated, service_role;
grant execute on function public.current_user_branch_id() to anon, authenticated, service_role;

-- 3. Server-side service_role privileges across all public tables, sequences & functions
-- (Prevents server-side registration, onboarding & moderation queries from hitting 42501
--  even when project default privileges were restricted.)
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;

-- 4. Public / Active Academic Catalog Tables (READ-ONLY via anon & authenticated; RLS active)
revoke insert, update, delete on public.colleges from anon, authenticated;
grant select on public.colleges to anon, authenticated;

revoke insert, update, delete on public.branches from anon, authenticated;
grant select on public.branches to anon, authenticated;

revoke insert, update, delete on public.semesters from anon, authenticated;
grant select on public.semesters to anon, authenticated;

revoke insert, update, delete on public.subjects from anon, authenticated;
grant select on public.subjects to anon, authenticated;

revoke insert, update, delete on public.resource_categories from anon, authenticated;
grant select on public.resource_categories to anon, authenticated;

-- 5. Student Profiles, Private Details & Preferences (NEVER exposed to anon)
revoke all on public.profiles from anon;
revoke insert, delete on public.profiles from authenticated;
grant select, update on public.profiles to authenticated;

revoke all on public.student_private_details from anon;
revoke insert, update, delete on public.student_private_details from authenticated;
grant select on public.student_private_details to authenticated;

revoke all on public.user_preferences from anon;
grant select, insert, update, delete on public.user_preferences to authenticated;

-- 6. Resources, Student Activity, Community & Staff Tables
revoke insert, update, delete on public.resources from anon;
grant select on public.resources to anon;
grant select, insert, update, delete on public.resources to authenticated;

revoke all on public.bookmarks from anon;
grant select, insert, update, delete on public.bookmarks to authenticated;

revoke all on public.recently_viewed_resources from anon;
grant select, insert, update, delete on public.recently_viewed_resources to authenticated;

revoke all on public.discussions from anon;
revoke update, delete on public.discussions from authenticated;
grant select, insert on public.discussions to authenticated;

revoke all on public.announcements from anon;
revoke insert, update, delete on public.announcements from authenticated;
grant select on public.announcements to authenticated;

revoke all on public.notifications from anon;
revoke delete on public.notifications from authenticated;
grant select, insert, update on public.notifications to authenticated;

revoke all on public.admin_audit_logs from anon;
revoke update, delete on public.admin_audit_logs from authenticated;
grant select, insert on public.admin_audit_logs to authenticated;

-- 7. Phase 3 Tables (guarded for environments with or without 0002 applied)
do $$
begin
  if to_regclass('public.resource_votes') is not null then
    alter table public.resource_votes enable row level security;
    revoke all on public.resource_votes from anon;
    revoke update on public.resource_votes from authenticated;
    grant select, insert, delete on public.resource_votes to authenticated;
  end if;

  if to_regclass('public.downloads') is not null then
    alter table public.downloads enable row level security;
    revoke select, update, delete on public.downloads from anon;
    revoke update, delete on public.downloads from authenticated;
    grant insert on public.downloads to anon;
    grant select, insert on public.downloads to authenticated;
  end if;

  if to_regclass('public.reports') is not null then
    alter table public.reports enable row level security;
    revoke all on public.reports from anon;
    revoke delete on public.reports from authenticated;
    grant select, insert, update on public.reports to authenticated;
  end if;
end
$$;

-- 8. Ensure Row Level Security is enabled on every core table
alter table public.colleges enable row level security;
alter table public.branches enable row level security;
alter table public.semesters enable row level security;
alter table public.subjects enable row level security;
alter table public.resource_categories enable row level security;
alter table public.profiles enable row level security;
alter table public.student_private_details enable row level security;
alter table public.user_preferences enable row level security;
alter table public.resources enable row level security;
alter table public.bookmarks enable row level security;
alter table public.recently_viewed_resources enable row level security;
alter table public.discussions enable row level security;
alter table public.announcements enable row level security;
alter table public.notifications enable row level security;
alter table public.admin_audit_logs enable row level security;

-- 9. Idempotently ensure critical RLS policies exist (without overwriting existing policies)
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'colleges' and policyname = 'Active colleges readable'
  ) then
    create policy "Active colleges readable" on public.colleges
    for select using (is_active = true or public.current_user_role() = 'admin');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'branches' and policyname = 'Active branches readable'
  ) then
    create policy "Active branches readable" on public.branches
    for select using (is_active = true or public.current_user_role() = 'admin');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'semesters' and policyname = 'Active semesters readable'
  ) then
    create policy "Active semesters readable" on public.semesters
    for select using (is_active = true or public.current_user_role() = 'admin');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'subjects' and policyname = 'Subjects readable'
  ) then
    create policy "Subjects readable" on public.subjects
    for select using (is_active = true or public.current_user_role() = 'admin');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'resource_categories' and policyname = 'Categories readable'
  ) then
    create policy "Categories readable" on public.resource_categories
    for select using (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'profiles' and policyname = 'Profiles readable by self or same-branch peers'
  ) then
    create policy "Profiles readable by self or same-branch peers" on public.profiles
    for select using (
      auth.uid() = id
      or public.current_user_role() in ('admin', 'moderator')
      or (
        auth.uid() is not null
        and is_suspended = false
        and college_id = public.current_user_college_id()
        and branch_id = public.current_user_branch_id()
      )
    );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'profiles' and policyname = 'Users update own profile visibility and bio'
  ) then
    create policy "Users update own profile visibility and bio" on public.profiles
    for update using (auth.uid() = id or public.current_user_role() = 'admin')
    with check (auth.uid() = id or public.current_user_role() = 'admin');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'student_private_details' and policyname = 'Private student details visible only to owner or admin'
  ) then
    create policy "Private student details visible only to owner or admin" on public.student_private_details
    for select using (auth.uid() = user_id or public.current_user_role() = 'admin');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'user_preferences' and policyname = 'Preferences managed by owner'
  ) then
    create policy "Preferences managed by owner" on public.user_preferences
    for all using (auth.uid() = user_id)
    with check (auth.uid() = user_id);
  end if;
end
$$;

-- 10. Reload PostgREST schema & foreign-key relationship cache
notify pgrst, 'reload schema';
