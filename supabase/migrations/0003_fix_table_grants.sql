-- ============================================================================
-- BTech Corner — Database Role & Table Privilege Grants (RLS-Preserving)
-- Fixes "permission denied for table colleges" (and companion login/dashboard
-- tables) for Supabase projects where anon/authenticated table grants are not
-- enabled by default. Does not disable RLS or modify existing RLS policies.
-- ============================================================================

-- 1. Schema usage for PostgREST API roles
grant usage on schema public to anon, authenticated;

-- 2. Execute privileges on SECURITY DEFINER RLS helper functions
grant execute on function public.current_user_role() to anon, authenticated;
grant execute on function public.current_user_college_id() to anon, authenticated;
grant execute on function public.current_user_branch_id() to anon, authenticated;

-- 3. Public & authenticated academic catalog tables
-- (RLS enforces: is_active = true or current_user_role() = 'admin')
grant select on public.colleges to anon, authenticated;
grant select on public.branches to anon, authenticated;
grant select on public.semesters to anon, authenticated;
grant select on public.subjects to anon, authenticated;
grant select on public.resource_categories to anon, authenticated;

-- 4. Authenticated student profile, private details & preferences
-- (All strictly protected by existing RLS policies + column-guard triggers)
grant select, update on public.profiles to authenticated;
grant select on public.student_private_details to authenticated;
grant select, insert, update, delete on public.user_preferences to authenticated;

-- 5. Resources, student activity, community & staff tables
grant select on public.resources to anon;
grant select, insert, update, delete on public.resources to authenticated;
grant select, insert, update, delete on public.bookmarks to authenticated;
grant select, insert, update, delete on public.recently_viewed_resources to authenticated;
grant select, insert on public.discussions to authenticated;
grant select on public.announcements to authenticated;
grant select, insert, update on public.notifications to authenticated;
grant select, insert on public.admin_audit_logs to authenticated;

-- 6. Phase 3 tables (applied safely when 0002 migration has been executed)
do $$
begin
  if to_regclass('public.resource_votes') is not null then
    grant select, insert, delete on public.resource_votes to authenticated;
  end if;

  if to_regclass('public.downloads') is not null then
    grant select, insert on public.downloads to authenticated;
    grant insert on public.downloads to anon;
  end if;

  if to_regclass('public.reports') is not null then
    grant select, insert, update on public.reports to authenticated;
  end if;
end
$$;
