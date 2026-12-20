-- ============================================================================
-- BTECH CORNER — Core Database Schema, Indexes & Row Level Security (Phase 2+)
-- Target: Supabase PostgreSQL 15+
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Academic Master Tables (Admin Configurable)
-- ----------------------------------------------------------------------------

create table if not exists public.colleges (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null unique,
  short_name text not null,
  city text not null,
  state text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references public.colleges(id) on delete cascade,
  code text not null,
  name text not null,
  short_name text not null,
  total_semesters smallint not null default 8 check (total_semesters between 1 and 12),
  is_active boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (college_id, code),
  unique (college_id, name)
);

create table if not exists public.semesters (
  id smallserial primary key,
  number smallint not null unique check (number between 1 and 12),
  label text not null,
  is_active boolean not null default true
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references public.colleges(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  semester_id smallint not null references public.semesters(id) on delete restrict,
  code text not null,
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (branch_id, semester_id, code)
);

-- ----------------------------------------------------------------------------
-- 2. User Profiles & Strict Privacy Split
-- ----------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) >= 2),
  avatar_url text,
  bio text not null default '',
  college_id uuid not null references public.colleges(id) on delete restrict,
  branch_id uuid not null references public.branches(id) on delete restrict,
  semester_id smallint not null references public.semesters(id) on delete restrict,
  academic_year smallint not null check (academic_year between 1 and 6),
  role text not null default 'student' check (role in ('student', 'moderator', 'admin')),
  show_college_publicly boolean not null default true,
  show_branch_publicly boolean not null default true,
  show_semester_publicly boolean not null default false,
  email_verified boolean not null default false,
  is_suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Enrollment numbers & contact numbers live in an isolated private table
-- so peers or public queries can NEVER select them at the database level.
create table if not exists public.student_private_details (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  college_id uuid not null references public.colleges(id) on delete restrict,
  email text not null unique,
  contact_number text not null,
  enrollment_number text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (college_id, enrollment_number)
);

create table if not exists public.user_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  theme_mode text not null default 'light' check (theme_mode in ('light', 'dark', 'system')),
  accent_color text not null default 'blue' check (accent_color in ('blue', 'violet', 'emerald', 'orange')),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 3. Resource Library & Student Engagement Foundation (Phase 2-3 Ready)
-- ----------------------------------------------------------------------------

create table if not exists public.resource_categories (
  id smallserial primary key,
  slug text not null unique,
  name text not null unique,
  description text not null,
  display_order integer not null default 0
);

create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  category_id smallint not null references public.resource_categories(id) on delete restrict,
  college_id uuid not null references public.colleges(id) on delete restrict,
  branch_id uuid not null references public.branches(id) on delete restrict,
  semester_id smallint not null references public.semesters(id) on delete restrict,
  subject_id uuid references public.subjects(id) on delete set null,
  subject_name text not null,
  unit_label text,
  resource_type text not null,
  academic_year smallint not null,
  academic_session text not null,
  tags text[] not null default '{}',
  file_path text not null,
  file_mime_type text not null,
  file_size_bytes bigint not null,
  cover_image_path text,
  is_college_wide boolean not null default false,
  uploader_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending_review' check (status in ('pending_review', 'approved', 'rejected')),
  moderation_notes text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  download_count integer not null default 0,
  helpful_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  resource_id uuid not null references public.resources(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, resource_id)
);

create table if not exists public.recently_viewed_resources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  resource_id uuid not null references public.resources(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  unique (user_id, resource_id)
);

create table if not exists public.discussions (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references public.colleges(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete cascade,
  semester_id smallint references public.semesters(id) on delete set null,
  subject_id uuid references public.subjects(id) on delete set null,
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null,
  is_cross_branch boolean not null default false,
  is_pinned boolean not null default false,
  reply_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references public.colleges(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete cascade,
  semester_id smallint references public.semesters(id) on delete set null,
  title text not null,
  body text not null,
  is_published boolean not null default true,
  published_at timestamptz not null default now(),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null,
  link_href text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target_table text not null,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 4. Indexes
-- ----------------------------------------------------------------------------

create index if not exists idx_branches_college_active on public.branches(college_id, is_active, display_order);
create index if not exists idx_profiles_college_branch on public.profiles(college_id, branch_id, semester_id);
create index if not exists idx_resources_branch_sem_status on public.resources(college_id, branch_id, semester_id, status);
create index if not exists idx_resources_uploader on public.resources(uploader_id, status);
create index if not exists idx_discussions_branch on public.discussions(college_id, branch_id, created_at desc);
create index if not exists idx_announcements_scope on public.announcements(college_id, branch_id, published_at desc);
create index if not exists idx_notifications_user_unread on public.notifications(user_id, is_read, created_at desc);

-- ----------------------------------------------------------------------------
-- 5. Triggers & Privilege Protection Functions
-- ----------------------------------------------------------------------------

create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_colleges_updated_at on public.colleges;
create trigger trg_colleges_updated_at before update on public.colleges
for each row execute function public.handle_updated_at();

drop trigger if exists trg_branches_updated_at on public.branches;
create trigger trg_branches_updated_at before update on public.branches
for each row execute function public.handle_updated_at();

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles
for each row execute function public.handle_updated_at();

drop trigger if exists trg_private_details_updated_at on public.student_private_details;
create trigger trg_private_details_updated_at before update on public.student_private_details
for each row execute function public.handle_updated_at();

drop trigger if exists trg_user_preferences_updated_at on public.user_preferences;
create trigger trg_user_preferences_updated_at before update on public.user_preferences
for each row execute function public.handle_updated_at();

-- Prevent students/moderators from elevating their own role or switching branch/college manually.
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

  if coalesce(actor_role, 'student') <> 'admin' then
    if new.role is distinct from old.role then
      raise exception 'Role modification is restricted to administrators.';
    end if;
    if new.is_suspended is distinct from old.is_suspended then
      raise exception 'Suspension flags can only be changed by administrators.';
    end if;
    if new.college_id is distinct from old.college_id or new.branch_id is distinct from old.branch_id then
      raise exception 'Students cannot alter their verified college or branch directly.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_protect_profile_privileged_columns on public.profiles;
create trigger trg_protect_profile_privileged_columns
before update on public.profiles
for each row execute function public.protect_profile_privileged_columns();

-- ----------------------------------------------------------------------------
-- 6. Security Definer Helper Functions for Non-Recursive RLS
-- ----------------------------------------------------------------------------

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.current_user_college_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select college_id from public.profiles where id = auth.uid();
$$;

create or replace function public.current_user_branch_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select branch_id from public.profiles where id = auth.uid();
$$;

-- ----------------------------------------------------------------------------
-- 7. Row Level Security (RLS) Policies
-- ----------------------------------------------------------------------------

alter table public.colleges enable row level security;
alter table public.branches enable row level security;
alter table public.semesters enable row level security;
alter table public.subjects enable row level security;
alter table public.profiles enable row level security;
alter table public.student_private_details enable row level security;
alter table public.user_preferences enable row level security;
alter table public.resource_categories enable row level security;
alter table public.resources enable row level security;
alter table public.bookmarks enable row level security;
alter table public.recently_viewed_resources enable row level security;
alter table public.discussions enable row level security;
alter table public.announcements enable row level security;
alter table public.notifications enable row level security;
alter table public.admin_audit_logs enable row level security;

-- Public readable academic catalog
create policy "Active colleges readable" on public.colleges
for select using (is_active = true or public.current_user_role() = 'admin');

create policy "Active branches readable" on public.branches
for select using (is_active = true or public.current_user_role() = 'admin');

create policy "Active semesters readable" on public.semesters
for select using (is_active = true or public.current_user_role() = 'admin');

create policy "Subjects readable" on public.subjects
for select using (is_active = true or public.current_user_role() = 'admin');

create policy "Categories readable" on public.resource_categories
for select using (true);

-- Profiles: own profile + same-branch authenticated peers (only non-suspended)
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

create policy "Users update own profile visibility and bio" on public.profiles
for update using (auth.uid() = id or public.current_user_role() = 'admin')
with check (auth.uid() = id or public.current_user_role() = 'admin');

-- Private enrollment & phone details: STRICTLY owner or admin only
create policy "Private student details visible only to owner or admin" on public.student_private_details
for select using (auth.uid() = user_id or public.current_user_role() = 'admin');

-- User Preferences: owner only
create policy "Preferences managed by owner" on public.user_preferences
for all using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- Resources: approved visible to matching college/branch (or college-wide); own uploads visible to uploader; moderators/admins see all
create policy "Resources scoped by moderation and branch" on public.resources
for select using (
  uploader_id = auth.uid()
  or public.current_user_role() in ('admin', 'moderator')
  or (
    status = 'approved'
    and college_id = public.current_user_college_id()
    and (is_college_wide = true or branch_id = public.current_user_branch_id())
  )
);

create policy "Verified non-suspended users upload with own attribution" on public.resources
for insert with check (
  auth.uid() = uploader_id
  and college_id = public.current_user_college_id()
  and branch_id = public.current_user_branch_id()
  and status = 'pending_review'
);

-- Bookmarks & Recently Viewed: owner only
create policy "Bookmarks owner only" on public.bookmarks
for all using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Recently viewed owner only" on public.recently_viewed_resources
for all using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- Discussions: branch-scoped unless cross-branch enabled
create policy "Discussions scoped by branch" on public.discussions
for select using (
  public.current_user_role() in ('admin', 'moderator')
  or (
    college_id = public.current_user_college_id()
    and (is_cross_branch = true or branch_id = public.current_user_branch_id())
  )
);

create policy "Branch members create discussions in own branch" on public.discussions
for insert with check (
  auth.uid() = author_id
  and college_id = public.current_user_college_id()
  and (is_cross_branch = true or branch_id = public.current_user_branch_id())
);

-- Announcements: published matching college and (college-wide or own branch)
create policy "Announcements scoped to college and branch" on public.announcements
for select using (
  public.current_user_role() = 'admin'
  or (
    is_published = true
    and college_id = public.current_user_college_id()
    and (branch_id is null or branch_id = public.current_user_branch_id())
  )
);

-- Notifications: owner only
create policy "Notifications owner only" on public.notifications
for select using (auth.uid() = user_id);

create policy "Notifications owner update read" on public.notifications
for update using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- Audit Logs: admins only
create policy "Audit logs admin only" on public.admin_audit_logs
for select using (public.current_user_role() = 'admin');

-- ----------------------------------------------------------------------------
-- 8. Initial Seed Data (IPS Academy + Configurable Branches + Semesters + Categories)
-- ----------------------------------------------------------------------------

insert into public.colleges (code, name, short_name, city, state, is_active)
values (
  'IPSA-IES',
  'IPS Academy, Institute of Engineering & Science, Indore',
  'IPS Academy, Indore',
  'Indore',
  'Madhya Pradesh',
  true
)
on conflict (code) do nothing;

insert into public.semesters (number, label, is_active)
values
  (1, 'Semester 1', true),
  (2, 'Semester 2', true),
  (3, 'Semester 3', true),
  (4, 'Semester 4', true),
  (5, 'Semester 5', true),
  (6, 'Semester 6', true),
  (7, 'Semester 7', true),
  (8, 'Semester 8', true)
on conflict (number) do nothing;

-- Initial configurable branch options (administrators can enable/disable or add branches)
with ips as (
  select id from public.colleges where code = 'IPSA-IES' limit 1
)
insert into public.branches (college_id, code, name, short_name, total_semesters, is_active, display_order)
select ips.id, v.code, v.name, v.short_name, 8, true, v.ord
from ips
cross join (
  values
    ('CSE', 'CSE', 'CSE', 1),
    ('CSE-CYB', 'CSE Cybersecurity', 'CSE Cyber', 2),
    ('CSE-AIML', 'CSE AI & ML', 'CSE AI & ML', 3),
    ('IT', 'IT', 'IT', 4),
    ('EC', 'Electronics & Communication', 'ECE', 5),
    ('EE', 'Electrical', 'EE', 6),
    ('ME', 'Mechanical', 'ME', 7),
    ('CE', 'Civil', 'CE', 8)
) as v(code, name, short_name, ord)
on conflict (college_id, code) do nothing;

insert into public.resource_categories (slug, name, description, display_order)
values
  ('notes', 'Notes', 'Unit-wise lecture notes and structured handwritten syntheses.', 1),
  ('pyqs', 'Previous Year Questions', 'Mid-sem and end-sem question papers.', 2),
  ('practical-manuals', 'Practical Manuals', 'Laboratory manuals and viva preparation guides.', 3),
  ('lab-experiments', 'Lab Experiments', 'Verified experiment outputs and lab records.', 4),
  ('assignment-solutions', 'Assignment Solutions', 'Worked solutions and concept derivations.', 5),
  ('ppts', 'PPTs', 'Courseware slide decks and technical presentations.', 6),
  ('reference-materials', 'Reference Materials', 'Formula sheets and core technical guides.', 7),
  ('other-study-materials', 'Other Study Materials', 'Syllabus copies and supplementary study aids.', 8)
on conflict (slug) do nothing;
