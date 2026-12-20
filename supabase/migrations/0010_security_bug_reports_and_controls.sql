-- ============================================================================
-- BTECH CORNER — Security Hardening, Bug Reports, Upload Controls & Audit Trail
-- Migration: 0010_security_bug_reports_and_controls.sql
-- Target: Supabase PostgreSQL 15+
-- Safe, idempotent migration preserving all existing data, triggers, and RLS.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Extend resources with Uploader Permission Controls & Admin Overrides
-- ----------------------------------------------------------------------------

alter table public.resources
  add column if not exists requested_allow_download boolean not null default true,
  add column if not exists allow_download boolean not null default true,
  add column if not exists requested_show_identity boolean not null default true,
  add column if not exists show_identity boolean not null default true,
  add column if not exists permissions_overridden_by uuid references public.profiles(id) on delete set null,
  add column if not exists permissions_overridden_at timestamptz,
  add column if not exists permissions_override_reason text;

create index if not exists idx_resources_status_visibility
  on public.resources (status, allow_download, show_identity, created_at desc);

-- Ensure student inserts cannot pre-approve or forge override metadata
create or replace function public.enforce_resource_insert_defaults()
returns trigger
language plpgsql
set search_path = public
as $$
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
$$;

drop trigger if exists trg_enforce_resource_insert_defaults on public.resources;
create trigger trg_enforce_resource_insert_defaults
before insert on public.resources
for each row execute function public.enforce_resource_insert_defaults();

-- Extend existing resource protection trigger to guard permission & override columns
create or replace function public.protect_resource_moderation_columns()
returns trigger
language plpgsql
set search_path = public
as $$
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

    -- Allow students to adjust requested preferences only while not staff-overridden;
    -- keep effective flags aligned strictly with requested flags for student self-edits.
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
$$;

-- ----------------------------------------------------------------------------
-- 2. Privacy-Safe Public RPC Updates (Honor show_identity = false)
-- ----------------------------------------------------------------------------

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
    case
      when r.show_identity then coalesce(nullif(trim(p.full_name), ''), 'Verified Student')
      else 'Anonymous Contributor'
    end as contributor_name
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

create or replace function public.get_public_contributors(
  p_branch_id uuid default null,
  p_search text default '',
  p_limit integer default 60
)
returns table (
  user_id uuid,
  full_name text,
  avatar_url text,
  bio text,
  college_name text,
  branch_id uuid,
  branch_name text,
  semester_label text,
  approved_count bigint,
  helpful_votes bigint,
  total_downloads bigint,
  badge_slugs text[],
  joined_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with approved_stats as (
    select
      r.uploader_id,
      count(*) as approved_count,
      coalesce(sum(r.helpful_count), 0) as resource_helpful,
      coalesce(sum(r.download_count), 0) as total_downloads
    from public.resources r
    where r.status = 'approved'
      and r.show_identity = true
    group by r.uploader_id
  ),
  comment_stats as (
    select
      cm.author_id,
      coalesce(sum(cm.helpful_count), 0) as comment_helpful
    from public.comments cm
    group by cm.author_id
  )
  select
    p.id as user_id,
    p.full_name,
    p.avatar_url,
    case when char_length(trim(p.bio)) > 0 then p.bio else '' end as bio,
    case when p.show_college_publicly then c.short_name else null end as college_name,
    case when p.show_branch_publicly then p.branch_id else null end as branch_id,
    case when p.show_branch_publicly then b.name else null end as branch_name,
    case when p.show_semester_publicly then s.label else null end as semester_label,
    st.approved_count,
    (st.resource_helpful + coalesce(cs.comment_helpful, 0)) as helpful_votes,
    st.total_downloads,
    coalesce(
      (
        select array_agg(cb.badge_slug order by cb.awarded_at asc)
        from public.contributor_badges cb
        where cb.user_id = p.id
      ),
      '{}'::text[]
    ) as badge_slugs,
    p.created_at as joined_at
  from approved_stats st
  join public.profiles p on p.id = st.uploader_id
  left join comment_stats cs on cs.author_id = p.id
  left join public.colleges c on c.id = p.college_id and c.is_active = true
  left join public.branches b on b.id = p.branch_id and b.is_active = true
  left join public.semesters s on s.id = p.semester_id and s.is_active = true
  where p.email_verified = true
    and p.is_suspended = false
    and st.approved_count > 0
    and (p_branch_id is null or (p.show_branch_publicly and p.branch_id = p_branch_id))
    and (
      coalesce(trim(p_search), '') = ''
      or p.full_name ilike ('%' || trim(p_search) || '%')
      or (p.show_branch_publicly and b.name ilike ('%' || trim(p_search) || '%'))
    )
  order by st.approved_count desc, helpful_votes desc, st.total_downloads desc, p.created_at asc
  limit greatest(1, least(coalesce(p_limit, 60), 100));
$$;

revoke all on function public.get_public_contributors(uuid, text, integer) from public;
grant execute on function public.get_public_contributors(uuid, text, integer) to anon, authenticated;

create or replace function public.get_public_contributor_profile(p_user_id uuid)
returns table (
  user_id uuid,
  full_name text,
  avatar_url text,
  bio text,
  college_name text,
  branch_name text,
  semester_label text,
  approved_count bigint,
  helpful_votes bigint,
  total_downloads bigint,
  accepted_answers_count bigint,
  badge_slugs text[],
  joined_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with approved_stats as (
    select
      count(*) as approved_count,
      coalesce(sum(r.helpful_count), 0) as resource_helpful,
      coalesce(sum(r.download_count), 0) as total_downloads
    from public.resources r
    where r.uploader_id = p_user_id
      and r.status = 'approved'
      and r.show_identity = true
  ),
  comment_stats as (
    select
      coalesce(sum(cm.helpful_count), 0) as comment_helpful,
      count(*) filter (where cm.is_accepted = true) as accepted_answers_count
    from public.comments cm
    where cm.author_id = p_user_id
  )
  select
    p.id as user_id,
    p.full_name,
    p.avatar_url,
    case when char_length(trim(p.bio)) > 0 then p.bio else '' end as bio,
    case when p.show_college_publicly then c.short_name else null end as college_name,
    case when p.show_branch_publicly then b.name else null end as branch_name,
    case when p.show_semester_publicly then s.label else null end as semester_label,
    st.approved_count,
    (st.resource_helpful + cs.comment_helpful) as helpful_votes,
    st.total_downloads,
    cs.accepted_answers_count,
    coalesce(
      (
        select array_agg(cb.badge_slug order by cb.awarded_at asc)
        from public.contributor_badges cb
        where cb.user_id = p.id
      ),
      '{}'::text[]
    ) as badge_slugs,
    p.created_at as joined_at
  from public.profiles p
  cross join approved_stats st
  cross join comment_stats cs
  left join public.colleges c on c.id = p.college_id and c.is_active = true
  left join public.branches b on b.id = p.branch_id and b.is_active = true
  left join public.semesters s on s.id = p.semester_id and s.is_active = true
  where p.id = p_user_id
    and p.email_verified = true
    and p.is_suspended = false
    and (
      st.approved_count > 0
      or exists (
        select 1 from public.discussions d
        where d.author_id = p.id
      )
      or exists (
        select 1 from public.comments cm2
        where cm2.author_id = p.id
      )
    )
  limit 1;
$$;

revoke all on function public.get_public_contributor_profile(uuid) from public;
grant execute on function public.get_public_contributor_profile(uuid) to anon, authenticated;

create or replace function public.get_public_contributor_resources(
  p_user_id uuid,
  p_limit integer default 24
)
returns table (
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
  created_at timestamptz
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
  order by r.created_at desc
  limit greatest(1, least(coalesce(p_limit, 24), 50));
$$;

revoke all on function public.get_public_contributor_resources(uuid, integer) from public;
grant execute on function public.get_public_contributor_resources(uuid, integer) to anon, authenticated;

create or replace function public.sync_contributor_badges(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_approved_count integer := 0;
  v_resource_votes integer := 0;
  v_comment_votes integer := 0;
  v_accepted_replies integer := 0;
  v_total_helpful integer := 0;
begin
  if p_user_id is null then
    return;
  end if;

  select
    count(*)::integer,
    coalesce(sum(helpful_count), 0)::integer
  into v_approved_count, v_resource_votes
  from public.resources
  where uploader_id = p_user_id
    and status = 'approved'
    and show_identity = true;

  select
    coalesce(sum(c.helpful_count), 0)::integer,
    count(*) filter (where c.is_accepted = true)::integer
  into v_comment_votes, v_accepted_replies
  from public.comments c
  where c.author_id = p_user_id;

  v_total_helpful := v_resource_votes + v_comment_votes;

  if v_approved_count >= 1 then
    insert into public.contributor_badges (user_id, badge_slug)
    values (p_user_id, 'first-contributor')
    on conflict (user_id, badge_slug) do nothing;
  else
    delete from public.contributor_badges
    where user_id = p_user_id and badge_slug = 'first-contributor';
  end if;

  if v_approved_count >= 5 then
    insert into public.contributor_badges (user_id, badge_slug)
    values (p_user_id, 'knowledge-sharer')
    on conflict (user_id, badge_slug) do nothing;
  else
    delete from public.contributor_badges
    where user_id = p_user_id and badge_slug = 'knowledge-sharer';
  end if;

  if v_total_helpful >= 3 or v_accepted_replies >= 1 then
    insert into public.contributor_badges (user_id, badge_slug)
    values (p_user_id, 'community-helper')
    on conflict (user_id, badge_slug) do nothing;
  else
    delete from public.contributor_badges
    where user_id = p_user_id and badge_slug = 'community-helper';
  end if;

  if v_approved_count >= 10 or v_total_helpful >= 15 then
    insert into public.contributor_badges (user_id, badge_slug)
    values (p_user_id, 'top-contributor')
    on conflict (user_id, badge_slug) do nothing;
  else
    delete from public.contributor_badges
    where user_id = p_user_id and badge_slug = 'top-contributor';
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. Extend profiles with Timed Account Suspension Support
-- ----------------------------------------------------------------------------

alter table public.profiles
  add column if not exists suspended_until timestamptz;

create index if not exists idx_profiles_suspended_until
  on public.profiles (is_suspended, suspended_until);

create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
set search_path = public
as $$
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
$$;

-- ----------------------------------------------------------------------------
-- 4. Extend admin_audit_logs with Previous/New Diff Snapshots & Request ID
-- ----------------------------------------------------------------------------

alter table public.admin_audit_logs
  add column if not exists previous_value jsonb,
  add column if not exists new_value jsonb,
  add column if not exists request_id text;

create index if not exists idx_admin_audit_logs_request_id
  on public.admin_audit_logs (request_id)
  where request_id is not null;

-- ----------------------------------------------------------------------------
-- 5. Extend platform_settings with Email Alert Controls
-- ----------------------------------------------------------------------------

alter table public.platform_settings
  add column if not exists email_alerts_enabled boolean not null default true,
  add column if not exists alert_on_bug_report boolean not null default true,
  add column if not exists alert_on_pending_resource boolean not null default true,
  add column if not exists alert_on_security_incident boolean not null default true,
  add column if not exists alert_on_account_suspension boolean not null default true,
  add column if not exists alert_on_unauthorized_access boolean not null default true,
  add column if not exists alert_on_platform_error boolean not null default false;

-- ----------------------------------------------------------------------------
-- 6. Dedicated bug_reports Table + RLS
-- ----------------------------------------------------------------------------

create table if not exists public.bug_reports (
  id uuid primary key default gen_random_uuid(),
  report_code text not null unique,
  title text not null check (char_length(trim(title)) between 4 and 180),
  category text not null check (
    category in (
      'login_registration',
      'dashboard',
      'resource_upload',
      'resource_download_preview',
      'search_filter',
      'moderation_admin',
      'shree_ai',
      'ui_layout',
      'performance',
      'security_privacy',
      'other'
    )
  ),
  severity text not null default 'medium' check (severity in ('low', 'medium', 'high', 'critical')),
  description text not null check (char_length(trim(description)) >= 12),
  steps_to_reproduce text,
  expected_behavior text,
  actual_behavior text,
  page_url text,
  reporter_email text,
  reporter_name text,
  user_id uuid references public.profiles(id) on delete set null,
  browser_info text,
  attachment_path text,
  attachment_name text,
  attachment_mime text,
  attachment_size bigint,
  status text not null default 'new' check (
    status in ('new', 'under_review', 'in_progress', 'resolved', 'rejected')
  ),
  assigned_to uuid references public.profiles(id) on delete set null,
  admin_notes text,
  resolution_notes text,
  dedupe_hash text,
  email_delivery_status text not null default 'pending',
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_bug_reports_status_created
  on public.bug_reports (status, created_at desc);

create index if not exists idx_bug_reports_severity_created
  on public.bug_reports (severity, status, created_at desc);

create index if not exists idx_bug_reports_dedupe
  on public.bug_reports (dedupe_hash, created_at desc)
  where dedupe_hash is not null;

create index if not exists idx_bug_reports_user
  on public.bug_reports (user_id, created_at desc)
  where user_id is not null;

drop trigger if exists trg_bug_reports_updated_at on public.bug_reports;
create trigger trg_bug_reports_updated_at
before update on public.bug_reports
for each row execute function public.handle_updated_at();

alter table public.bug_reports enable row level security;

revoke all on public.bug_reports from anon;
revoke insert, update, delete on public.bug_reports from authenticated;
grant select on public.bug_reports to authenticated;

drop policy if exists "Bug reports readable by admins or own reporter" on public.bug_reports;
create policy "Bug reports readable by admins or own reporter" on public.bug_reports
for select using (
  public.is_admin_role()
  or (auth.uid() is not null and user_id = auth.uid())
);

drop policy if exists "Bug reports updatable by admins" on public.bug_reports;
create policy "Bug reports updatable by admins" on public.bug_reports
for update using (public.is_admin_role())
with check (public.is_admin_role());

-- ----------------------------------------------------------------------------
-- 7. Security Events & Resource Access Telemetry Tables + Admin-Only RLS
-- ----------------------------------------------------------------------------

create table if not exists public.security_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  severity text not null default 'medium' check (severity in ('info', 'low', 'medium', 'high', 'critical')),
  actor_user_id uuid references public.profiles(id) on delete set null,
  actor_email text,
  ip_hash text,
  user_agent text,
  resource_id uuid references public.resources(id) on delete set null,
  target_path text,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  email_alert_sent boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_security_events_created
  on public.security_events (created_at desc);

create index if not exists idx_security_events_type_created
  on public.security_events (event_type, created_at desc);

create index if not exists idx_security_events_severity_created
  on public.security_events (severity, created_at desc);

create index if not exists idx_security_events_ip_created
  on public.security_events (ip_hash, created_at desc)
  where ip_hash is not null;

alter table public.security_events enable row level security;

revoke all on public.security_events from anon;
revoke insert, update, delete on public.security_events from authenticated;
grant select on public.security_events to authenticated;

drop policy if exists "Security events readable by admins only" on public.security_events;
create policy "Security events readable by admins only" on public.security_events
for select using (public.is_admin_role());

create table if not exists public.resource_access_logs (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid references public.resources(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  access_mode text not null check (access_mode in ('preview', 'download', 'signed_url')),
  outcome text not null check (outcome in ('allowed', 'denied')),
  reason_code text,
  ip_hash text,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists idx_resource_access_logs_resource_created
  on public.resource_access_logs (resource_id, created_at desc);

create index if not exists idx_resource_access_logs_outcome_created
  on public.resource_access_logs (outcome, created_at desc);

alter table public.resource_access_logs enable row level security;

revoke all on public.resource_access_logs from anon;
revoke insert, update, delete on public.resource_access_logs from authenticated;
grant select on public.resource_access_logs to authenticated;

drop policy if exists "Resource access logs readable by admins only" on public.resource_access_logs;
create policy "Resource access logs readable by admins only" on public.resource_access_logs
for select using (public.is_admin_role());

-- ----------------------------------------------------------------------------
-- 8. Private Storage Bucket for Bug Report Attachments (Server-Gated Only)
-- ----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'bug-report-attachments',
  'bug-report-attachments',
  false,
  10485760,
  array[
    'image/png',
    'image/jpeg',
    'image/webp',
    'application/pdf',
    'text/plain',
    'video/mp4',
    'video/webm'
  ]
)
on conflict (id) do nothing;

notify pgrst, 'reload schema';
