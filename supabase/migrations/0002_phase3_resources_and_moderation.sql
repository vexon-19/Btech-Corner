-- ============================================================================
-- BTECH CORNER — Phase 3: Resource Upload, Library, Votes, Reports & Storage
-- Target: Supabase PostgreSQL 15+
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Extend resources table with SHA-256 duplicate-detection hash
-- ----------------------------------------------------------------------------

alter table public.resources
  add column if not exists file_sha256 text;

create index if not exists idx_resources_sha256_scope
  on public.resources (college_id, branch_id, semester_id, file_sha256)
  where file_sha256 is not null and status <> 'rejected';

-- ----------------------------------------------------------------------------
-- 2. Resource Votes, Downloads, and Moderation Reports
-- ----------------------------------------------------------------------------

create table if not exists public.resource_votes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  resource_id uuid not null references public.resources(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, resource_id)
);

create table if not exists public.downloads (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.resources(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.resources(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(trim(reason)) >= 3),
  details text not null default '',
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolution_notes text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_resource_votes_resource on public.resource_votes(resource_id);
create index if not exists idx_downloads_resource on public.downloads(resource_id, created_at desc);
create index if not exists idx_reports_status on public.reports(status, created_at desc);

-- ----------------------------------------------------------------------------
-- 3. Automatic Triggers for Helpful Vote & Download Counts + Edit Protection
-- ----------------------------------------------------------------------------

create or replace function public.sync_resource_helpful_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.resources
       set helpful_count = helpful_count + 1
     where id = new.resource_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.resources
       set helpful_count = greatest(0, helpful_count - 1)
     where id = old.resource_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_resource_votes_sync on public.resource_votes;
create trigger trg_resource_votes_sync
after insert or delete on public.resource_votes
for each row execute function public.sync_resource_helpful_count();

create or replace function public.sync_resource_download_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.resources
     set download_count = download_count + 1
   where id = new.resource_id;
  return new;
end;
$$;

drop trigger if exists trg_downloads_sync on public.downloads;
create trigger trg_downloads_sync
after insert on public.downloads
for each row execute function public.sync_resource_download_count();

drop trigger if exists trg_resources_updated_at on public.resources;
create trigger trg_resources_updated_at
before update on public.resources
for each row execute function public.handle_updated_at();

-- Ensure non-moderators cannot self-approve or reassign uploader/branch/college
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

  if coalesce(actor_role, 'student') not in ('admin', 'moderator') then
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

drop trigger if exists trg_protect_resource_moderation on public.resources;
create trigger trg_protect_resource_moderation
before update on public.resources
for each row execute function public.protect_resource_moderation_columns();

-- ----------------------------------------------------------------------------
-- 4. Refined Row Level Security Policies
-- ----------------------------------------------------------------------------

alter table public.resource_votes enable row level security;
alter table public.downloads enable row level security;
alter table public.reports enable row level security;

-- Replace Phase 2 resources SELECT policy so approved resources appear in public library
-- while pending/rejected remain strictly restricted to uploader, moderators, and admins.
drop policy if exists "Resources scoped by moderation and branch" on public.resources;
create policy "Approved resources public; unapproved restricted" on public.resources
for select using (
  status = 'approved'
  or uploader_id = auth.uid()
  or public.current_user_role() in ('admin', 'moderator')
);

drop policy if exists "Uploaders edit own pending or rejected resources" on public.resources;
create policy "Uploaders edit own pending or rejected resources" on public.resources
for update using (
  (uploader_id = auth.uid() and status in ('pending_review', 'rejected'))
  or public.current_user_role() in ('admin', 'moderator')
)
with check (
  (uploader_id = auth.uid() and status = 'pending_review')
  or public.current_user_role() in ('admin', 'moderator')
);

drop policy if exists "Uploaders delete own resources or moderators remove" on public.resources;
create policy "Uploaders delete own resources or moderators remove" on public.resources
for delete using (
  uploader_id = auth.uid()
  or public.current_user_role() in ('admin', 'moderator')
);

-- Resource Votes: anyone authenticated can read counts/own votes, insert/delete own votes on approved resources
create policy "Votes readable by authenticated users" on public.resource_votes
for select using (auth.uid() is not null);

create policy "Authenticated users vote on approved resources" on public.resource_votes
for insert with check (
  auth.uid() = user_id
  and exists (
    select 1 from public.resources r
    where r.id = resource_id and r.status = 'approved'
  )
);

create policy "Users remove own helpful votes" on public.resource_votes
for delete using (auth.uid() = user_id);

-- Downloads: tracked safely by server / authenticated user
create policy "Users see own downloads or admins see all" on public.downloads
for select using (auth.uid() = user_id or public.current_user_role() in ('admin', 'moderator'));

create policy "Authenticated users record downloads" on public.downloads
for insert with check (auth.uid() is null or auth.uid() = user_id);

-- Reports: reporter sees own reports; moderators/admins see and resolve all
create policy "Reporters and moderators view reports" on public.reports
for select using (
  auth.uid() = reporter_id
  or public.current_user_role() in ('admin', 'moderator')
);

create policy "Authenticated users submit reports on approved resources" on public.reports
for insert with check (
  auth.uid() = reporter_id
  and exists (
    select 1 from public.resources r
    where r.id = resource_id and r.status = 'approved'
  )
);

create policy "Moderators and admins update reports" on public.reports
for update using (public.current_user_role() in ('admin', 'moderator'))
with check (public.current_user_role() in ('admin', 'moderator'));

-- Audit log inserts allowed for moderators/admins
drop policy if exists "Audit logs insert by staff" on public.admin_audit_logs;
create policy "Audit logs insert by staff" on public.admin_audit_logs
for insert with check (public.current_user_role() in ('admin', 'moderator'));

-- Notifications insert allowed for staff (when approving/rejecting)
drop policy if exists "Staff create notifications" on public.notifications;
create policy "Staff create notifications" on public.notifications
for insert with check (public.current_user_role() in ('admin', 'moderator'));

-- ----------------------------------------------------------------------------
-- 5. Private Supabase Storage Bucket for Academic Resources
-- ----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'academic-resources',
  'academic-resources',
  false,
  26214400,
  array[
    'application/pdf',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'image/png',
    'image/jpeg',
    'image/webp'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = 26214400;
