-- ============================================================================
-- BTECH CORNER — Teams & Projects Collaboration & Showcase Module
-- Migration: 0013_teams_and_projects_module.sql
-- Target: Supabase PostgreSQL 15+
-- Safe, idempotent migration reusing existing profiles, colleges, branches,
-- notifications, admin_audit_logs, and role helper functions with strict RLS.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Optional Student Profile Extensions (Skills & Public Handle)
-- ----------------------------------------------------------------------------

alter table public.profiles
  add column if not exists username text,
  add column if not exists skills text[] not null default '{}';

create unique index if not exists idx_profiles_username_unique
  on public.profiles (lower(username))
  where username is not null;

-- ----------------------------------------------------------------------------
-- 2. Teams, Members, Invitations & Join Requests
-- ----------------------------------------------------------------------------

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  team_code text not null unique,
  name text not null check (char_length(trim(name)) between 3 and 80),
  username text not null unique check (username ~ '^@[a-z0-9][a-z0-9_-]{2,29}$'),
  logo_path text,
  description text not null check (char_length(trim(description)) >= 15),
  project_title text not null check (char_length(trim(project_title)) between 3 and 140),
  project_category text not null,
  required_skills text[] not null default '{}',
  college_id uuid references public.colleges(id) on delete set null,
  branch_id uuid references public.branches(id) on delete set null,
  department_name text not null default '',
  owner_id uuid not null references public.profiles(id) on delete cascade,
  leader_skills text[] not null default '{}',
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  join_mode text not null default 'approval' check (join_mode in ('open', 'approval', 'invite_only')),
  allow_join_requests boolean not null default true,
  max_members smallint not null default 5 check (max_members between 2 and 25),
  invite_code text not null unique,
  project_progress smallint not null default 0 check (project_progress between 0 and 100),
  status text not null default 'active' check (status in ('active', 'completed', 'archived', 'suspended', 'removed')),
  suspension_reason text,
  suspended_by uuid references public.profiles(id) on delete set null,
  suspended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_teams_username_lower
  on public.teams (lower(username));

create index if not exists idx_teams_status_visibility
  on public.teams (status, visibility, created_at desc);

create index if not exists idx_teams_category_branch
  on public.teams (project_category, branch_id, created_at desc);

create index if not exists idx_teams_owner
  on public.teams (owner_id, status);

drop trigger if exists trg_teams_updated_at on public.teams;
create trigger trg_teams_updated_at
before update on public.teams
for each row execute function public.handle_updated_at();

create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'co_leader', 'member', 'viewer')),
  skills text[] not null default '{}',
  joined_via text not null default 'created'
    check (joined_via in ('created', 'search', 'invite_code', 'invite_url', 'leader_added')),
  invited_by uuid references public.profiles(id) on delete set null,
  joined_at timestamptz not null default now(),
  unique (team_id, user_id)
);

create index if not exists idx_team_members_user
  on public.team_members (user_id, joined_at desc);

create index if not exists idx_team_members_team_role
  on public.team_members (team_id, role, joined_at asc);

create table if not exists public.team_invitations (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  code text not null unique,
  created_by uuid not null references public.profiles(id) on delete cascade,
  invited_user_id uuid references public.profiles(id) on delete set null,
  role_to_assign text not null default 'member' check (role_to_assign in ('member', 'viewer', 'co_leader')),
  max_uses integer check (max_uses is null or max_uses > 0),
  uses_count integer not null default 0 check (uses_count >= 0),
  is_active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_team_invitations_team_active
  on public.team_invitations (team_id, is_active, created_at desc);

create table if not exists public.team_join_requests (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  requested_via text not null default 'search' check (requested_via in ('search', 'invite_code', 'invite_url')),
  invitation_id uuid references public.team_invitations(id) on delete set null,
  message text not null default '' check (char_length(message) <= 600),
  skills text[] not null default '{}',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  review_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists uq_team_pending_join_request
  on public.team_join_requests (team_id, user_id)
  where status = 'pending';

create index if not exists idx_team_join_requests_team_status
  on public.team_join_requests (team_id, status, created_at desc);

drop trigger if exists trg_team_join_requests_updated_at on public.team_join_requests;
create trigger trg_team_join_requests_updated_at
before update on public.team_join_requests
for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Projects, Likes, Unique Views, Comments, Bookmarks & Reports
-- ----------------------------------------------------------------------------

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  team_id uuid references public.teams(id) on delete set null,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 3 and 140),
  slug text not null unique,
  description text not null check (char_length(trim(description)) >= 20),
  category text not null,
  technologies text[] not null default '{}',
  thumbnail_path text,
  screenshot_paths text[] not null default '{}',
  demo_video_path text,
  demo_video_url text,
  github_url text,
  live_url text,
  project_status text not null default 'in_progress'
    check (project_status in ('planning', 'in_progress', 'mvp', 'completed', 'live')),
  team_members_display jsonb not null default '[]'::jsonb,
  views_count integer not null default 0 check (views_count >= 0),
  likes_count integer not null default 0 check (likes_count >= 0),
  comments_count integer not null default 0 check (comments_count >= 0),
  bookmarks_count integer not null default 0 check (bookmarks_count >= 0),
  is_featured boolean not null default false,
  featured_at timestamptz,
  featured_by uuid references public.profiles(id) on delete set null,
  moderation_status text not null default 'published'
    check (moderation_status in ('published', 'hidden', 'removed')),
  moderation_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_projects_published_created
  on public.projects (moderation_status, is_featured desc, created_at desc);

create index if not exists idx_projects_category_status
  on public.projects (category, project_status, created_at desc);

create index if not exists idx_projects_team
  on public.projects (team_id, created_at desc);

create index if not exists idx_projects_owner
  on public.projects (owner_id, created_at desc);

drop trigger if exists trg_projects_updated_at on public.projects;
create trigger trg_projects_updated_at
before update on public.projects
for each row execute function public.handle_updated_at();

create table if not exists public.project_likes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (project_id, user_id)
);

create index if not exists idx_project_likes_user
  on public.project_likes (user_id, created_at desc);

create table if not exists public.project_views (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  viewer_fingerprint text not null,
  viewed_date date not null default current_date,
  created_at timestamptz not null default now(),
  unique (project_id, viewer_fingerprint)
);

create index if not exists idx_project_views_project
  on public.project_views (project_id, created_at desc);

create table if not exists public.project_comments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  parent_comment_id uuid references public.project_comments(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_project_comments_project
  on public.project_comments (project_id, is_hidden, created_at asc);

drop trigger if exists trg_project_comments_updated_at on public.project_comments;
create trigger trg_project_comments_updated_at
before update on public.project_comments
for each row execute function public.handle_updated_at();

create table if not exists public.project_bookmarks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (project_id, user_id)
);

create index if not exists idx_project_bookmarks_user
  on public.project_bookmarks (user_id, created_at desc);

create table if not exists public.project_reports (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(trim(reason)) between 3 and 120),
  details text not null default '' check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'under_review', 'resolved', 'dismissed')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  resolution_notes text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_project_reports_status
  on public.project_reports (status, created_at desc);

-- ----------------------------------------------------------------------------
-- 4. Team Workspace Collaboration: Tasks, Announcements, Discussions, Files, Activity
-- ----------------------------------------------------------------------------

create table if not exists public.team_tasks (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 160),
  description text not null default '' check (char_length(description) <= 1500),
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'review', 'done')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  assignee_id uuid references public.profiles(id) on delete set null,
  due_date date,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_team_tasks_team_status
  on public.team_tasks (team_id, status, created_at desc);

drop trigger if exists trg_team_tasks_updated_at on public.team_tasks;
create trigger trg_team_tasks_updated_at
before update on public.team_tasks
for each row execute function public.handle_updated_at();

create table if not exists public.team_announcements (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 140),
  body text not null check (char_length(trim(body)) between 3 and 2500),
  is_pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_team_announcements_team
  on public.team_announcements (team_id, is_pinned desc, created_at desc);

drop trigger if exists trg_team_announcements_updated_at on public.team_announcements;
create trigger trg_team_announcements_updated_at
before update on public.team_announcements
for each row execute function public.handle_updated_at();

create table if not exists public.team_discussions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  parent_id uuid references public.team_discussions(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_team_discussions_team
  on public.team_discussions (team_id, created_at asc);

drop trigger if exists trg_team_discussions_updated_at on public.team_discussions;
create trigger trg_team_discussions_updated_at
before update on public.team_discussions
for each row execute function public.handle_updated_at();

create table if not exists public.team_files (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  uploader_id uuid not null references public.profiles(id) on delete cascade,
  file_name text not null,
  file_path text not null,
  file_mime_type text not null,
  file_size_bytes bigint not null check (file_size_bytes > 0),
  notes text not null default '' check (char_length(notes) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists idx_team_files_team
  on public.team_files (team_id, created_at desc);

create table if not exists public.team_activity_logs (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  event_type text not null,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_team_activity_team
  on public.team_activity_logs (team_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 5. Security Helper Functions & Engagement Counter Sync Triggers
-- ----------------------------------------------------------------------------

create or replace function public.is_team_member(p_team_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.team_members tm
    where tm.team_id = p_team_id
      and tm.user_id = auth.uid()
  );
$$;

create or replace function public.has_team_role(p_team_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.team_members tm
    where tm.team_id = p_team_id
      and tm.user_id = auth.uid()
      and tm.role = any(p_roles)
  );
$$;

grant execute on function public.is_team_member(uuid) to authenticated, service_role;
grant execute on function public.has_team_role(uuid, text[]) to authenticated, service_role;

-- Protect admin/featured/counter columns on projects without blocking service_role or internal counter triggers
create or replace function public.protect_project_privileged_columns()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
  actor_role text;
begin
  if current_user in ('service_role', 'postgres', 'supabase_admin')
     or jwt_role = 'service_role'
     or pg_trigger_depth() > 1 then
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
$$;

drop trigger if exists trg_protect_project_privileged_columns on public.projects;
create trigger trg_protect_project_privileged_columns
before update on public.projects
for each row execute function public.protect_project_privileged_columns();

create or replace function public.sync_project_likes_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.projects set likes_count = likes_count + 1 where id = new.project_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.projects set likes_count = greatest(0, likes_count - 1) where id = old.project_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_project_likes_sync on public.project_likes;
create trigger trg_project_likes_sync
after insert or delete on public.project_likes
for each row execute function public.sync_project_likes_count();

create or replace function public.sync_project_views_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.projects set views_count = views_count + 1 where id = new.project_id;
  return new;
end;
$$;

drop trigger if exists trg_project_views_sync on public.project_views;
create trigger trg_project_views_sync
after insert on public.project_views
for each row execute function public.sync_project_views_count();

create or replace function public.sync_project_comments_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_pid uuid;
begin
  target_pid := coalesce(new.project_id, old.project_id);
  update public.projects
  set comments_count = (
    select count(*) from public.project_comments c
    where c.project_id = target_pid and c.is_hidden = false
  )
  where id = target_pid;
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_project_comments_sync on public.project_comments;
create trigger trg_project_comments_sync
after insert or update or delete on public.project_comments
for each row execute function public.sync_project_comments_count();

create or replace function public.sync_project_bookmarks_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.projects set bookmarks_count = bookmarks_count + 1 where id = new.project_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.projects set bookmarks_count = greatest(0, bookmarks_count - 1) where id = old.project_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_project_bookmarks_sync on public.project_bookmarks;
create trigger trg_project_bookmarks_sync
after insert or delete on public.project_bookmarks
for each row execute function public.sync_project_bookmarks_count();

-- ----------------------------------------------------------------------------
-- 6. Strict Table Privileges & Row Level Security Policies
-- ----------------------------------------------------------------------------

alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_invitations enable row level security;
alter table public.team_join_requests enable row level security;
alter table public.projects enable row level security;
alter table public.project_likes enable row level security;
alter table public.project_views enable row level security;
alter table public.project_comments enable row level security;
alter table public.project_bookmarks enable row level security;
alter table public.project_reports enable row level security;
alter table public.team_tasks enable row level security;
alter table public.team_announcements enable row level security;
alter table public.team_discussions enable row level security;
alter table public.team_files enable row level security;
alter table public.team_activity_logs enable row level security;

-- Least-privilege explicit grants
grant select on public.teams to anon;
grant select, insert, update, delete on public.teams to authenticated;

grant select, insert, update, delete on public.team_members to authenticated;
grant select, insert, update, delete on public.team_invitations to authenticated;
grant select, insert, update, delete on public.team_join_requests to authenticated;

grant select on public.projects to anon;
grant select, insert, update, delete on public.projects to authenticated;

grant select, insert, delete on public.project_likes to authenticated;
grant select, insert on public.project_views to authenticated;
grant select on public.project_comments to anon;
grant select, insert, update, delete on public.project_comments to authenticated;
grant select, insert, delete on public.project_bookmarks to authenticated;
grant select, insert on public.project_reports to authenticated;

grant select, insert, update, delete on public.team_tasks to authenticated;
grant select, insert, update, delete on public.team_announcements to authenticated;
grant select, insert, update, delete on public.team_discussions to authenticated;
grant select, insert, delete on public.team_files to authenticated;
grant select, insert on public.team_activity_logs to authenticated;

-- Full server-side access for service_role
grant select, insert, update, delete on
  public.teams,
  public.team_members,
  public.team_invitations,
  public.team_join_requests,
  public.projects,
  public.project_likes,
  public.project_views,
  public.project_comments,
  public.project_bookmarks,
  public.project_reports,
  public.team_tasks,
  public.team_announcements,
  public.team_discussions,
  public.team_files,
  public.team_activity_logs
to service_role;

-- TEAMS policies
drop policy if exists "Public active teams readable; private restricted" on public.teams;
create policy "Public active teams readable; private restricted" on public.teams
for select using (
  (visibility = 'public' and status in ('active', 'completed'))
  or public.is_team_member(id)
  or public.is_admin_role()
);

drop policy if exists "Verified students create own teams" on public.teams;
create policy "Verified students create own teams" on public.teams
for insert with check (
  auth.uid() = owner_id
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_suspended = false
  )
);

drop policy if exists "Team leaders or admins update team" on public.teams;
create policy "Team leaders or admins update team" on public.teams
for update using (
  public.has_team_role(id, array['owner', 'co_leader'])
  or public.is_admin_role()
);

drop policy if exists "Team owner or admins delete team" on public.teams;
create policy "Team owner or admins delete team" on public.teams
for delete using (
  owner_id = auth.uid()
  or public.is_admin_role()
);

-- TEAM MEMBERS policies
drop policy if exists "Members view own team roster or public teams" on public.team_members;
create policy "Members view own team roster or public teams" on public.team_members
for select using (
  public.is_team_member(team_id)
  or public.is_admin_role()
  or exists (
    select 1 from public.teams t
    where t.id = team_id and t.visibility = 'public' and t.status in ('active', 'completed')
  )
);

drop policy if exists "Leaders manage team memberships" on public.team_members;
create policy "Leaders manage team memberships" on public.team_members
for all using (
  public.has_team_role(team_id, array['owner', 'co_leader'])
  or public.is_admin_role()
);

-- TEAM INVITATIONS policies
drop policy if exists "Leaders manage invitations" on public.team_invitations;
create policy "Leaders manage invitations" on public.team_invitations
for all using (
  public.has_team_role(team_id, array['owner', 'co_leader'])
  or public.is_admin_role()
);

-- TEAM JOIN REQUESTS policies
drop policy if exists "Requesters and leaders read join requests" on public.team_join_requests;
create policy "Requesters and leaders read join requests" on public.team_join_requests
for select using (
  user_id = auth.uid()
  or public.has_team_role(team_id, array['owner', 'co_leader'])
  or public.is_admin_role()
);

drop policy if exists "Users create own join requests" on public.team_join_requests;
create policy "Users create own join requests" on public.team_join_requests
for insert with check (
  user_id = auth.uid()
);

drop policy if exists "Leaders or owners update join requests" on public.team_join_requests;
create policy "Leaders or owners update join requests" on public.team_join_requests
for update using (
  user_id = auth.uid()
  or public.has_team_role(team_id, array['owner', 'co_leader'])
  or public.is_admin_role()
);

-- PROJECTS policies
drop policy if exists "Published projects readable; hidden restricted" on public.projects;
create policy "Published projects readable; hidden restricted" on public.projects
for select using (
  moderation_status = 'published'
  or owner_id = auth.uid()
  or (team_id is not null and public.is_team_member(team_id))
  or public.is_admin_role()
);

drop policy if exists "Authenticated non-suspended owners create projects" on public.projects;
create policy "Authenticated non-suspended owners create projects" on public.projects
for insert with check (
  owner_id = auth.uid()
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_suspended = false
  )
);

drop policy if exists "Project owner or team leader updates project" on public.projects;
create policy "Project owner or team leader updates project" on public.projects
for update using (
  owner_id = auth.uid()
  or (team_id is not null and public.has_team_role(team_id, array['owner', 'co_leader']))
  or public.is_admin_role()
);

drop policy if exists "Project owner or admin deletes project" on public.projects;
create policy "Project owner or admin deletes project" on public.projects
for delete using (
  owner_id = auth.uid()
  or public.is_admin_role()
);

-- PROJECT LIKES / VIEWS / BOOKMARKS / COMMENTS / REPORTS
drop policy if exists "Anyone reads likes count rows if needed" on public.project_likes;
create policy "Anyone reads likes count rows if needed" on public.project_likes
for select using (user_id = auth.uid() or public.is_admin_role());

drop policy if exists "Users toggle own project likes" on public.project_likes;
create policy "Users toggle own project likes" on public.project_likes
for insert with check (user_id = auth.uid());

drop policy if exists "Users delete own project likes" on public.project_likes;
create policy "Users delete own project likes" on public.project_likes
for delete using (user_id = auth.uid());

drop policy if exists "Users record own project views" on public.project_views;
create policy "Users record own project views" on public.project_views
for insert with check (user_id is null or user_id = auth.uid());

drop policy if exists "Project admins view raw views" on public.project_views;
create policy "Project admins view raw views" on public.project_views
for select using (public.is_admin_role() or user_id = auth.uid());

drop policy if exists "Visible comments readable" on public.project_comments;
create policy "Visible comments readable" on public.project_comments
for select using (
  is_hidden = false
  or author_id = auth.uid()
  or public.is_admin_role()
);

drop policy if exists "Authenticated users post project comments" on public.project_comments;
create policy "Authenticated users post project comments" on public.project_comments
for insert with check (author_id = auth.uid());

drop policy if exists "Authors or admins edit/delete comments" on public.project_comments;
create policy "Authors or admins edit/delete comments" on public.project_comments
for delete using (author_id = auth.uid() or public.is_admin_role());

drop policy if exists "Users manage own bookmarks" on public.project_bookmarks;
create policy "Users manage own bookmarks" on public.project_bookmarks
for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "Users submit project reports" on public.project_reports;
create policy "Users submit project reports" on public.project_reports
for insert with check (reporter_id = auth.uid());

drop policy if exists "Reporters and admins view reports" on public.project_reports;
create policy "Reporters and admins view reports" on public.project_reports
for select using (reporter_id = auth.uid() or public.is_admin_role());

-- WORKSPACE COLLABORATION policies (Tasks, Announcements, Discussions, Files, Activity)
drop policy if exists "Team members read tasks" on public.team_tasks;
create policy "Team members read tasks" on public.team_tasks
for select using (public.is_team_member(team_id) or public.is_admin_role());

drop policy if exists "Active collaborators manage tasks" on public.team_tasks;
create policy "Active collaborators manage tasks" on public.team_tasks
for all using (public.has_team_role(team_id, array['owner', 'co_leader', 'member']) or public.is_admin_role());

drop policy if exists "Team members read announcements" on public.team_announcements;
create policy "Team members read announcements" on public.team_announcements
for select using (public.is_team_member(team_id) or public.is_admin_role());

drop policy if exists "Team leaders manage announcements" on public.team_announcements;
create policy "Team leaders manage announcements" on public.team_announcements
for all using (public.has_team_role(team_id, array['owner', 'co_leader']) or public.is_admin_role());

drop policy if exists "Team members read discussions" on public.team_discussions;
create policy "Team members read discussions" on public.team_discussions
for select using (public.is_team_member(team_id) or public.is_admin_role());

drop policy if exists "Active collaborators post discussions" on public.team_discussions;
create policy "Active collaborators post discussions" on public.team_discussions
for all using (
  author_id = auth.uid()
  or public.has_team_role(team_id, array['owner', 'co_leader', 'member'])
  or public.is_admin_role()
);

drop policy if exists "Team members read shared files" on public.team_files;
create policy "Team members read shared files" on public.team_files
for select using (public.is_team_member(team_id) or public.is_admin_role());

drop policy if exists "Active collaborators manage files" on public.team_files;
create policy "Active collaborators manage files" on public.team_files
for all using (public.has_team_role(team_id, array['owner', 'co_leader', 'member']) or public.is_admin_role());

drop policy if exists "Team members read activity" on public.team_activity_logs;
create policy "Team members read activity" on public.team_activity_logs
for select using (public.is_team_member(team_id) or public.is_admin_role());

drop policy if exists "Team members append activity" on public.team_activity_logs;
create policy "Team members append activity" on public.team_activity_logs
for insert with check (public.is_team_member(team_id) or public.is_admin_role());

notify pgrst, 'reload schema';
