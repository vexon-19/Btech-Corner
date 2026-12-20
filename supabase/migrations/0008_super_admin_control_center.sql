-- ============================================================================
-- BTECH CORNER — Super Admin Control Center, RBAC, Immutable Audit Logs & Config
-- Target: Supabase PostgreSQL 15+
-- Safe, idempotent migration preserving strict RLS & student privacy.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Extend Profiles for Super Admin & Account Moderation Metadata
-- ----------------------------------------------------------------------------

do $$
declare
  c_name text;
begin
  for c_name in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'profiles'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%role%'
  loop
    execute format('alter table public.profiles drop constraint if exists %I', c_name);
  end loop;
end
$$;

alter table public.profiles
  add constraint profiles_role_check
    check (role in ('student', 'moderator', 'admin', 'super_admin')),
  add column if not exists admin_username text,
  add column if not exists suspension_reason text,
  add column if not exists suspended_at timestamptz,
  add column if not exists suspended_by uuid references public.profiles(id) on delete set null;

create unique index if not exists idx_profiles_admin_username_unique
  on public.profiles (upper(admin_username))
  where admin_username is not null;

-- ----------------------------------------------------------------------------
-- 2. Security Definer Role Helpers (Super Admin + Admin + Moderator Aware)
-- ----------------------------------------------------------------------------

create or replace function public.is_admin_role()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() in ('admin', 'super_admin'), false);
$$;

create or replace function public.is_staff_role()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() in ('moderator', 'admin', 'super_admin'), false);
$$;

grant execute on function public.is_admin_role() to anon, authenticated, service_role;
grant execute on function public.is_staff_role() to anon, authenticated, service_role;

-- Update profile column protection trigger to enforce Super Admin vs Admin hierarchy
create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
  actor_role text;
begin
  if jwt_role = 'service_role' then
    return new;
  end if;

  select role into actor_role from public.profiles where id = auth.uid();

  -- Students & moderators cannot touch roles, suspension flags, admin usernames, or academic scope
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

  -- Ordinary admins cannot promote/demote roles or alter Super Admin or peer admin accounts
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

  -- Protect Super Admin accounts from self/accidental suspension via regular updates
  if old.role = 'super_admin' and new.is_suspended = true then
    raise exception 'Super Admin account cannot be suspended directly.';
  end if;

  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. Extend Discussions, Reports, Announcements, Audit Logs & Settings
-- ----------------------------------------------------------------------------

-- Discussions moderation columns (compatible whether or not 0007 ran prior)
alter table public.discussions
  add column if not exists post_kind text not null default 'discussion'
    check (post_kind in ('discussion', 'question', 'resource_request', 'study_group')),
  add column if not exists subject_name text,
  add column if not exists is_resolved boolean not null default false,
  add column if not exists helpful_count integer not null default 0,
  add column if not exists is_hidden boolean not null default false,
  add column if not exists moderation_reason text,
  add column if not exists moderated_by uuid references public.profiles(id) on delete set null,
  add column if not exists moderated_at timestamptz;

create index if not exists idx_discussions_visibility
  on public.discussions (is_hidden, is_pinned desc, created_at desc);

-- Reports workflow statuses & generalized report targets
do $$
declare
  c_name text;
begin
  if to_regclass('public.reports') is not null then
    for c_name in
      select con.conname
      from pg_constraint con
      join pg_class rel on rel.oid = con.conrelid
      join pg_namespace nsp on nsp.oid = rel.relnamespace
      where nsp.nspname = 'public'
        and rel.relname = 'reports'
        and con.contype = 'c'
        and pg_get_constraintdef(con.oid) ilike '%status%'
    loop
      execute format('alter table public.reports drop constraint if exists %I', c_name);
    end loop;

    alter table public.reports
      add constraint reports_status_check
        check (status in ('open', 'pending', 'under_review', 'resolved', 'dismissed')),
      alter column resource_id drop not null,
      add column if not exists target_type text not null default 'resource'
        check (target_type in ('resource', 'discussion', 'comment', 'student')),
      add column if not exists target_discussion_id uuid references public.discussions(id) on delete cascade,
      add column if not exists evidence_notes text,
      add column if not exists assigned_to uuid references public.profiles(id) on delete set null;

    if to_regclass('public.comments') is not null then
      alter table public.reports
        add column if not exists target_comment_id uuid references public.comments(id) on delete cascade;
    end if;
  end if;
end
$$;

-- Announcements expiry & updated_at tracking
alter table public.announcements
  add column if not exists expires_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

drop trigger if exists trg_announcements_updated_at on public.announcements;
create trigger trg_announcements_updated_at
before update on public.announcements
for each row execute function public.handle_updated_at();

-- Audit logs reason column + append-only protection
alter table public.admin_audit_logs
  add column if not exists reason text;

create or replace function public.prevent_audit_log_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'Admin audit logs are append-only and cannot be modified or deleted.';
end;
$$;

drop trigger if exists trg_audit_logs_immutable on public.admin_audit_logs;
create trigger trg_audit_logs_immutable
before update or delete on public.admin_audit_logs
for each row execute function public.prevent_audit_log_mutation();

-- Platform Configuration Table (singleton row id=1)
create table if not exists public.platform_settings (
  id smallint primary key default 1 check (id = 1),
  allow_registrations boolean not null default true,
  allow_cross_branch_discussions boolean not null default true,
  require_resource_approval boolean not null default true,
  max_upload_mb integer not null default 25 check (max_upload_mb between 1 and 100),
  platform_notice text not null default '',
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.platform_settings (
  id,
  allow_registrations,
  allow_cross_branch_discussions,
  require_resource_approval,
  max_upload_mb,
  platform_notice
)
values (1, true, true, true, 25, '')
on conflict (id) do nothing;

drop trigger if exists trg_platform_settings_updated_at on public.platform_settings;
create trigger trg_platform_settings_updated_at
before update on public.platform_settings
for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Update Community & Moderation RLS Policies for Super Admin + Hidden Posts
-- ----------------------------------------------------------------------------

grant usage on schema public to anon, authenticated, service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;

alter table public.platform_settings enable row level security;

revoke all on public.platform_settings from anon;
revoke insert, delete on public.platform_settings from authenticated;
grant select on public.platform_settings to anon, authenticated;
grant update on public.platform_settings to authenticated;
grant all privileges on public.platform_settings to service_role;

drop policy if exists "Platform settings readable" on public.platform_settings;
create policy "Platform settings readable" on public.platform_settings
for select using (true);

drop policy if exists "Admins manage platform settings" on public.platform_settings;
create policy "Admins manage platform settings" on public.platform_settings
for update using (public.is_admin_role())
with check (public.is_admin_role());

-- Update public catalog readability policies to recognize super_admin as well
drop policy if exists "Active colleges readable" on public.colleges;
create policy "Active colleges readable" on public.colleges
for select using (is_active = true or public.is_admin_role());

drop policy if exists "Active branches readable" on public.branches;
create policy "Active branches readable" on public.branches
for select using (is_active = true or public.is_admin_role());

drop policy if exists "Active semesters readable" on public.semesters;
create policy "Active semesters readable" on public.semesters
for select using (is_active = true or public.is_admin_role());

drop policy if exists "Subjects readable" on public.subjects;
create policy "Subjects readable" on public.subjects
for select using (is_active = true or public.is_admin_role());

-- Allow admins & super_admin to manage catalog entities (branches, semesters, subjects)
grant insert, update, delete on public.branches to authenticated;
grant insert, update, delete on public.semesters to authenticated;
grant insert, update, delete on public.subjects to authenticated;
grant insert, update, delete on public.announcements to authenticated;

drop policy if exists "Admins manage branches" on public.branches;
create policy "Admins manage branches" on public.branches
for all using (public.is_admin_role())
with check (public.is_admin_role());

drop policy if exists "Admins manage semesters" on public.semesters;
create policy "Admins manage semesters" on public.semesters
for all using (public.is_admin_role())
with check (public.is_admin_role());

drop policy if exists "Admins manage subjects" on public.subjects;
create policy "Admins manage subjects" on public.subjects
for all using (public.is_admin_role())
with check (public.is_admin_role());

-- Announcements management for admins/super_admin
drop policy if exists "Announcements scoped to college and branch" on public.announcements;
create policy "Announcements scoped to college and branch" on public.announcements
for select using (
  public.is_admin_role()
  or (
    is_published = true
    and (expires_at is null or expires_at > now())
    and college_id = public.current_user_college_id()
    and (branch_id is null or branch_id = public.current_user_branch_id())
  )
);

drop policy if exists "Admins manage announcements" on public.announcements;
create policy "Admins manage announcements" on public.announcements
for all using (public.is_admin_role())
with check (public.is_admin_role());

-- Profiles & Private Details & Resources & Reports & Audit Logs updated for is_admin_role / is_staff_role
drop policy if exists "Profiles readable by self or same-branch peers" on public.profiles;
create policy "Profiles readable by self or same-branch peers" on public.profiles
for select using (
  auth.uid() = id
  or public.is_staff_role()
  or (
    auth.uid() is not null
    and is_suspended = false
    and college_id = public.current_user_college_id()
    and branch_id = public.current_user_branch_id()
  )
);

drop policy if exists "Users update own profile visibility and bio" on public.profiles;
create policy "Users update own profile visibility and bio" on public.profiles
for update using (auth.uid() = id or public.is_admin_role())
with check (auth.uid() = id or public.is_admin_role());

drop policy if exists "Private student details visible only to owner or admin" on public.student_private_details;
create policy "Private student details visible only to owner or admin" on public.student_private_details
for select using (auth.uid() = user_id or public.is_admin_role());

drop policy if exists "Resources scoped by moderation and branch" on public.resources;
drop policy if exists "Approved resources public; unapproved restricted" on public.resources;
create policy "Approved resources public; unapproved restricted" on public.resources
for select using (
  status = 'approved'
  or uploader_id = auth.uid()
  or public.is_staff_role()
);

drop policy if exists "Uploaders edit own pending or rejected resources" on public.resources;
create policy "Uploaders edit own pending or rejected resources" on public.resources
for update using (
  (uploader_id = auth.uid() and status in ('pending_review', 'rejected'))
  or public.is_staff_role()
)
with check (
  (uploader_id = auth.uid() and status = 'pending_review')
  or public.is_staff_role()
);

drop policy if exists "Uploaders delete own resources or moderators remove" on public.resources;
create policy "Uploaders delete own resources or moderators remove" on public.resources
for delete using (
  uploader_id = auth.uid()
  or public.is_staff_role()
);

drop policy if exists "Discussions scoped by branch" on public.discussions;
create policy "Discussions scoped by branch" on public.discussions
for select using (
  public.is_staff_role()
  or (
    is_hidden = false
    and college_id = public.current_user_college_id()
    and (is_cross_branch = true or branch_id = public.current_user_branch_id())
  )
);

drop policy if exists "Authors and staff update own discussions" on public.discussions;
create policy "Authors and staff update own discussions" on public.discussions
for update using (auth.uid() = author_id or public.is_staff_role())
with check (auth.uid() = author_id or public.is_staff_role());

drop policy if exists "Authors and staff delete discussions" on public.discussions;
create policy "Authors and staff delete discussions" on public.discussions
for delete using (auth.uid() = author_id or public.is_staff_role());

-- Update community discussions RPC so hidden threads stay excluded for normal students
create or replace function public.get_community_discussions(
  p_scope text default 'all',
  p_post_kind text default '',
  p_semester_id smallint default null,
  p_search text default '',
  p_limit integer default 40
)
returns table (
  id uuid,
  college_id uuid,
  branch_id uuid,
  branch_name text,
  branch_short_name text,
  semester_id smallint,
  semester_label text,
  subject_name text,
  post_kind text,
  title text,
  body text,
  is_cross_branch boolean,
  is_pinned boolean,
  is_resolved boolean,
  reply_count integer,
  author_id uuid,
  author_name text,
  author_avatar_url text,
  author_branch_short_name text,
  created_at timestamptz,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with viewer as (
    select id, college_id, branch_id, role, is_suspended
    from public.profiles
    where id = auth.uid()
    limit 1
  )
  select
    d.id,
    d.college_id,
    d.branch_id,
    b.name as branch_name,
    b.short_name as branch_short_name,
    d.semester_id,
    s.label as semester_label,
    d.subject_name,
    d.post_kind,
    d.title,
    d.body,
    d.is_cross_branch,
    d.is_pinned,
    d.is_resolved,
    d.reply_count,
    d.author_id,
    coalesce(nullif(trim(ap.full_name), ''), 'Verified Student') as author_name,
    ap.avatar_url as author_avatar_url,
    case when ap.show_branch_publicly then ab.short_name else null end as author_branch_short_name,
    d.created_at,
    d.updated_at
  from viewer v
  join public.discussions d on (
    v.role in ('admin', 'moderator', 'super_admin')
    or (
      d.is_hidden = false
      and d.college_id = v.college_id
      and (d.is_cross_branch = true or d.branch_id = v.branch_id)
    )
  )
  join public.profiles ap on ap.id = d.author_id and ap.is_suspended = false
  left join public.branches b on b.id = d.branch_id
  left join public.branches ab on ab.id = ap.branch_id
  left join public.semesters s on s.id = d.semester_id
  where auth.uid() is not null
    and v.is_suspended = false
    and (
      p_scope = 'all'
      or (p_scope = 'branch' and d.branch_id = v.branch_id)
      or (p_scope = 'cross_branch' and d.is_cross_branch = true)
    )
    and (coalesce(trim(p_post_kind), '') = '' or d.post_kind = trim(p_post_kind))
    and (p_semester_id is null or d.semester_id = p_semester_id)
    and (
      coalesce(trim(p_search), '') = ''
      or d.title ilike ('%' || trim(p_search) || '%')
      or d.body ilike ('%' || trim(p_search) || '%')
      or coalesce(d.subject_name, '') ilike ('%' || trim(p_search) || '%')
    )
  order by d.is_pinned desc, d.created_at desc
  limit greatest(1, least(coalesce(p_limit, 40), 100));
$$;

revoke all on function public.get_community_discussions(text, text, smallint, text, integer) from public;
grant execute on function public.get_community_discussions(text, text, smallint, text, integer) to authenticated, service_role;

-- Update Phase 3 & 4 downloads, comments, and comment_votes policies/RPCs for super_admin & is_hidden
do $$
begin
  if to_regclass('public.downloads') is not null then
    drop policy if exists "Users see own downloads or admins see all" on public.downloads;
    create policy "Users see own downloads or admins see all" on public.downloads
    for select using (auth.uid() = user_id or public.is_staff_role());
  end if;

  if to_regclass('public.comments') is not null then
    drop policy if exists "Comments visible inside accessible discussions" on public.comments;
    create policy "Comments visible inside accessible discussions" on public.comments
    for select using (
      exists (
        select 1 from public.discussions d
        where d.id = discussion_id
          and (
            public.is_staff_role()
            or (
              d.is_hidden = false
              and d.college_id = public.current_user_college_id()
              and (d.is_cross_branch = true or d.branch_id = public.current_user_branch_id())
            )
          )
      )
    );

    drop policy if exists "Branch members reply to accessible discussions" on public.comments;
    create policy "Branch members reply to accessible discussions" on public.comments
    for insert with check (
      auth.uid() = author_id
      and exists (
        select 1 from public.discussions d
        where d.id = discussion_id
          and (
            public.is_staff_role()
            or (
              d.is_hidden = false
              and d.college_id = public.current_user_college_id()
              and (d.is_cross_branch = true or d.branch_id = public.current_user_branch_id())
            )
          )
      )
    );

    drop policy if exists "Authors, thread owners, or staff update comments" on public.comments;
    create policy "Authors, thread owners, or staff update comments" on public.comments
    for update using (
      auth.uid() = author_id
      or public.is_staff_role()
      or exists (
        select 1 from public.discussions d
        where d.id = discussion_id and d.author_id = auth.uid()
      )
    )
    with check (
      auth.uid() = author_id
      or public.is_staff_role()
      or exists (
        select 1 from public.discussions d
        where d.id = discussion_id and d.author_id = auth.uid()
      )
    );

    drop policy if exists "Authors and staff delete comments" on public.comments;
    create policy "Authors and staff delete comments" on public.comments
    for delete using (
      auth.uid() = author_id
      or public.is_staff_role()
    );

    execute $sql$
      create or replace function public.get_community_discussion_comments(p_discussion_id uuid)
      returns table (
        id uuid,
        discussion_id uuid,
        author_id uuid,
        author_name text,
        author_avatar_url text,
        author_branch_short_name text,
        body text,
        helpful_count integer,
        is_accepted boolean,
        viewer_has_voted boolean,
        created_at timestamptz,
        updated_at timestamptz
      )
      language sql
      stable
      security definer
      set search_path = public
      as $fn$
        with viewer as (
          select id, college_id, branch_id, role, is_suspended
          from public.profiles
          where id = auth.uid()
          limit 1
        )
        select
          c.id,
          c.discussion_id,
          c.author_id,
          coalesce(nullif(trim(ap.full_name), ''), 'Verified Student') as author_name,
          ap.avatar_url as author_avatar_url,
          case when ap.show_branch_publicly then ab.short_name else null end as author_branch_short_name,
          c.body,
          c.helpful_count,
          c.is_accepted,
          exists (
            select 1 from public.comment_votes cv
            where cv.comment_id = c.id and cv.user_id = v.id
          ) as viewer_has_voted,
          c.created_at,
          c.updated_at
        from viewer v
        join public.discussions d on d.id = p_discussion_id
        join public.comments c on c.discussion_id = d.id
        join public.profiles ap on ap.id = c.author_id and ap.is_suspended = false
        left join public.branches ab on ab.id = ap.branch_id
        where auth.uid() is not null
          and v.is_suspended = false
          and (
            v.role in ('admin', 'moderator', 'super_admin')
            or (
              d.is_hidden = false
              and d.college_id = v.college_id
              and (d.is_cross_branch = true or d.branch_id = v.branch_id)
            )
          )
        order by c.is_accepted desc, c.helpful_count desc, c.created_at asc;
      $fn$;

      revoke all on function public.get_community_discussion_comments(uuid) from public;
      grant execute on function public.get_community_discussion_comments(uuid) to authenticated, service_role;
    $sql$;
  end if;

  if to_regclass('public.comment_votes') is not null then
    drop policy if exists "Authenticated users vote helpful on accessible comments" on public.comment_votes;
    create policy "Authenticated users vote helpful on accessible comments" on public.comment_votes
    for insert with check (
      auth.uid() = user_id
      and exists (
        select 1
        from public.comments c
        join public.discussions d on d.id = c.discussion_id
        where c.id = comment_id
          and (
            public.is_staff_role()
            or (
              d.is_hidden = false
              and d.college_id = public.current_user_college_id()
              and (d.is_cross_branch = true or d.branch_id = public.current_user_branch_id())
            )
          )
      )
    );
  end if;

  if to_regclass('public.reports') is not null then
    drop policy if exists "Reporters and moderators view reports" on public.reports;
    create policy "Reporters and moderators view reports" on public.reports
    for select using (auth.uid() = reporter_id or public.is_staff_role());

    drop policy if exists "Moderators and admins update reports" on public.reports;
    create policy "Moderators and admins update reports" on public.reports
    for update using (public.is_staff_role())
    with check (public.is_staff_role());
  end if;
end
$$;

create or replace function public.protect_comment_privileged_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
  actor_role text;
  parent_author uuid;
begin
  if jwt_role = 'service_role' or pg_trigger_depth() > 1 then
    return new;
  end if;

  select role into actor_role from public.profiles where id = auth.uid();
  select d.author_id into parent_author from public.discussions d where d.id = old.discussion_id;

  if coalesce(actor_role, 'student') not in ('admin', 'moderator', 'super_admin') then
    new.discussion_id := old.discussion_id;
    new.author_id := old.author_id;
    new.helpful_count := old.helpful_count;

    if new.is_accepted is distinct from old.is_accepted and auth.uid() is distinct from parent_author then
      raise exception 'Only the discussion author or moderators can accept an answer.';
    end if;

    if auth.uid() is distinct from old.author_id then
      new.body := old.body;
    end if;
  end if;

  return new;
end;
$$;

drop policy if exists "Audit logs admin only" on public.admin_audit_logs;
create policy "Audit logs admin only" on public.admin_audit_logs
for select using (public.is_admin_role());

drop policy if exists "Audit logs insert by staff" on public.admin_audit_logs;
create policy "Audit logs insert by staff" on public.admin_audit_logs
for insert with check (public.is_staff_role());

drop policy if exists "Staff create notifications" on public.notifications;
create policy "Staff create notifications" on public.notifications
for insert with check (public.is_staff_role());

-- Also ensure triggers checking moderator/admin role recognize super_admin
create or replace function public.protect_resource_moderation_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
  actor_role text;
begin
  if jwt_role = 'service_role' then
    return new;
  end if;

  select role into actor_role from public.profiles where id = auth.uid();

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
$$;

create or replace function public.protect_discussion_privileged_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
  actor_role text;
begin
  if jwt_role = 'service_role' or tg_nargs > 0 or pg_trigger_depth() > 1 then
    return new;
  end if;

  select role into actor_role from public.profiles where id = auth.uid();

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
$$;

drop trigger if exists trg_protect_discussion_columns on public.discussions;
create trigger trg_protect_discussion_columns
before update on public.discussions
for each row execute function public.protect_discussion_privileged_columns();

notify pgrst, 'reload schema';
