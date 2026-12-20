-- ============================================================================
-- BTech Corner — Minimal Idempotent Public Homepage Data Access & Aggregate RPCs
-- Purpose:
--   1. Grant least-privilege SELECT on RLS-protected public catalog and approved
--      resource tables to anon/authenticated (never granting anon SELECT on profiles
--      or student_private_details, and never disabling RLS).
--   2. Provide narrow SECURITY DEFINER RPCs for homepage aggregate metrics and
--      approved resource cards so homepage never needs SUPABASE_SERVICE_ROLE_KEY.
-- ============================================================================

grant usage on schema public to anon, authenticated;

-- Public catalog & approved resources SELECT (strictly enforced by existing RLS)
grant select on public.colleges to anon, authenticated;
grant select on public.branches to anon, authenticated;
grant select on public.semesters to anon, authenticated;
grant select on public.resource_categories to anon, authenticated;
grant select on public.resources to anon, authenticated;

-- Ensure RLS remains enabled and public resources are strictly gated to approved rows
alter table public.colleges enable row level security;
alter table public.branches enable row level security;
alter table public.semesters enable row level security;
alter table public.resource_categories enable row level security;
alter table public.resources enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'resources'
      and policyname = 'Approved resources public; unapproved restricted'
  ) then
    create policy "Approved resources public; unapproved restricted" on public.resources
    for select using (
      status = 'approved'
      or uploader_id = auth.uid()
      or public.current_user_role() in ('admin', 'moderator')
    );
  end if;
end
$$;

-- Narrow aggregate-only telemetry for homepage StatsSection (returns 4 counts only; zero PII)
create or replace function public.get_public_platform_stats()
returns table (
  approved_resources_count bigint,
  verified_students_count bigint,
  active_colleges_count bigint,
  resource_categories_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*) from public.resources r where r.status = 'approved') as approved_resources_count,
    (select count(*) from public.profiles p where p.email_verified = true and p.is_suspended = false) as verified_students_count,
    (select count(*) from public.colleges c where c.is_active = true) as active_colleges_count,
    (select count(*) from public.resource_categories) as resource_categories_count;
$$;

revoke all on function public.get_public_platform_stats() from public;
grant execute on function public.get_public_platform_stats() to anon, authenticated;

-- Narrow public reader for approved resources on homepage LatestResourcesSection
create or replace function public.get_public_approved_resources(p_limit integer default 6)
returns table (
  id uuid,
  title text,
  description text,
  subject_name text,
  download_count integer,
  helpful_count integer,
  created_at timestamptz,
  category_name text,
  college_short_name text,
  branch_name text,
  semester_number smallint,
  contributor_name text
)
language sql
stable
security definer
set search_path = public
as $$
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
    coalesce(nullif(trim(p.full_name), ''), 'Verified Student') as contributor_name
  from public.resources r
  left join public.resource_categories rc on rc.id = r.category_id
  left join public.colleges c on c.id = r.college_id and c.is_active = true
  left join public.branches b on b.id = r.branch_id and b.is_active = true
  left join public.semesters s on s.id = r.semester_id and s.is_active = true
  left join public.profiles p on p.id = r.uploader_id and p.is_suspended = false
  where r.status = 'approved'
  order by r.created_at desc
  limit greatest(1, least(coalesce(p_limit, 6), 12));
$$;

revoke all on function public.get_public_approved_resources(integer) from public;
grant execute on function public.get_public_approved_resources(integer) to anon, authenticated;

notify pgrst, 'reload schema';
