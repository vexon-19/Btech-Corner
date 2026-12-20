-- ============================================================================
-- BTECH CORNER — Migration 0016: Events Module Role-Based Access Control
-- Target: Supabase PostgreSQL 15+ (incremental on top of 0014 & 0015)
--
-- Reuses existing public.campus_events and public.college_representatives.
-- Enforces strict least-privilege RBAC in PostgreSQL RLS, triggers, and
-- private Storage ('event-posters'):
--   - Normal students: SELECT published events for their verified college +
--     All-India events only. Zero write access.
--   - Ordinary admins/moderators: do NOT automatically inherit Super Admin
--     event creation/management privileges.
--   - Authorized College Representatives: INSERT/UPDATE/DELETE only within
--     their assigned college (and assigned branch when branch_id is set).
--   - Super Admin: full cross-college & All-India event management.
-- ============================================================================

-- 1. Extend college_representatives with optional branch_id scope
--    (NULL = college-wide representative; non-null = branch-restricted rep)
alter table public.college_representatives
  add column if not exists branch_id uuid references public.branches(id) on delete cascade;

create index if not exists idx_college_reps_user_active
  on public.college_representatives (user_id, is_active, college_id, branch_id);

-- Ensure only Super Admin may mutate college_representatives via client JWT
revoke all on public.college_representatives from public, anon, authenticated;
grant select on public.college_representatives to anon;
grant select, insert, update, delete on public.college_representatives to authenticated;
grant select, insert, update, delete on public.college_representatives to service_role;

-- 2. Extend campus_events (reuse existing columns; zero duplicates)
alter table public.campus_events
  add column if not exists branch_id uuid references public.branches(id) on delete set null,
  add column if not exists visibility text not null default 'college',
  add column if not exists start_at timestamptz,
  add column if not exists end_at timestamptz,
  add column if not exists poster_path text,
  add column if not exists status text not null default 'draft';

do $$
begin
  if not exists (
    select 1 from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public' and rel.relname = 'campus_events'
      and con.conname = 'chk_campus_events_visibility'
  ) then
    alter table public.campus_events
      add constraint chk_campus_events_visibility
      check (visibility in ('college', 'india'));
  end if;

  if not exists (
    select 1 from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public' and rel.relname = 'campus_events'
      and con.conname = 'chk_campus_events_status'
  ) then
    alter table public.campus_events
      add constraint chk_campus_events_status
      check (status in ('draft', 'published', 'cancelled', 'archived'));
  end if;

  if not exists (
    select 1 from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public' and rel.relname = 'campus_events'
      and con.conname = 'chk_campus_events_college_scope_req'
  ) then
    alter table public.campus_events
      add constraint chk_campus_events_college_scope_req
      check (visibility = 'india' or college_id is not null);
  end if;
end
$$;

-- Backfill any existing rows cleanly without modifying existing IDs
update public.campus_events
set
  start_at = coalesce(start_at, (start_date::text || ' 09:00:00+05:30')::timestamptz),
  end_at = case
    when end_at is not null then end_at
    when end_date is not null then (end_date::text || ' 18:00:00+05:30')::timestamptz
    else null
  end,
  visibility = case when college_id is null then 'india' else visibility end,
  status = case
    when moderation_status = 'approved' then 'published'
    when moderation_status = 'rejected' then 'archived'
    else 'draft'
  end
where start_at is null;

create index if not exists idx_campus_events_scope_status_start
  on public.campus_events (status, visibility, college_id, branch_id, start_at asc);

-- 3. Strict least-privilege role helpers (never granted to public/anon)
create or replace function public.is_super_admin_role()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_role() = 'super_admin', false);
$$;

revoke all on function public.is_super_admin_role() from public, anon;
grant execute on function public.is_super_admin_role() to authenticated, service_role;

create or replace function public.can_manage_campus_event(
  p_college_id uuid,
  p_branch_id uuid,
  p_visibility text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    case
      when auth.uid() is null then false
      when public.is_super_admin_role() then true
      when p_visibility = 'college' and p_college_id is not null then
        exists (
          select 1
          from public.college_representatives cr
          join public.profiles p on p.id = cr.user_id
          where cr.user_id = auth.uid()
            and cr.is_active = true
            and p.is_suspended = false
            and cr.college_id = p_college_id
            and (
              cr.branch_id is null
              or (p_branch_id is not null and cr.branch_id = p_branch_id)
            )
        )
      else false
    end;
$$;

revoke all on function public.can_manage_campus_event(uuid, uuid, text) from public, anon;
grant execute on function public.can_manage_campus_event(uuid, uuid, text) to authenticated, service_role;

-- Tighten college_representatives write policies to Super Admin only
drop policy if exists "Super admin manages college reps" on public.college_representatives;
create policy "Super admin manages college reps" on public.college_representatives
for all to authenticated
using (public.is_super_admin_role())
with check (public.is_super_admin_role());

-- 4. Column protection & date/status sync trigger on campus_events
create or replace function public.protect_and_sync_campus_events()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  jwt_role text := coalesce(pg_catalog.current_setting('request.jwt.claim.role', true), '');
  claims_role text := '';
  v_is_trusted boolean := false;
  v_is_super boolean := false;
begin
  begin
    claims_role := coalesce(
      (nullif(pg_catalog.current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'),
      ''
    );
  exception when others then
    claims_role := '';
  end;

  v_is_trusted := (
    current_user in ('service_role', 'postgres', 'supabase_admin')
    or jwt_role = 'service_role'
    or claims_role = 'service_role'
  );

  -- Normalize start_at/end_at <-> start_date/end_date consistently
  if new.start_at is not null then
    new.start_date := (new.start_at at time zone 'Asia/Kolkata')::date;
  elsif new.start_date is not null then
    new.start_at := (new.start_date::text || ' 09:00:00+05:30')::timestamptz;
  end if;

  if new.end_at is not null then
    new.end_date := (new.end_at at time zone 'Asia/Kolkata')::date;
  elsif new.end_date is not null then
    new.end_at := (new.end_date::text || ' 18:00:00+05:30')::timestamptz;
  end if;

  if new.end_at is not null and new.start_at is not null and new.end_at < new.start_at then
    raise exception 'Event end time cannot be earlier than start time.';
  end if;

  -- Keep legacy moderation_status synchronized with canonical status column
  new.moderation_status := case new.status
    when 'published' then 'approved'
    when 'draft' then 'pending_review'
    else 'rejected'
  end;

  if v_is_trusted then
    return new;
  end if;

  v_is_super := public.is_super_admin_role();

  if not v_is_super then
    if not public.can_manage_campus_event(new.college_id, new.branch_id, new.visibility) then
      raise exception 'Only Super Admin or authorized College Representatives may manage events for this scope.';
    end if;

    if new.visibility <> 'college' then
      raise exception 'Only Super Admin may publish All-India events.';
    end if;

    if tg_op = 'INSERT' then
      if new.submitted_by is distinct from auth.uid() then
        raise exception 'Event creator must match the authenticated user.';
      end if;
      new.is_featured := false;
      new.reviewed_by := null;
    elsif tg_op = 'UPDATE' then
      if new.submitted_by is distinct from old.submitted_by then
        raise exception 'Event creator cannot be changed.';
      end if;
      if new.college_id is distinct from old.college_id then
        raise exception 'Event college cannot be changed by a representative.';
      end if;
      if new.visibility is distinct from old.visibility then
        raise exception 'Event visibility cannot be changed by a representative.';
      end if;
      if new.is_featured is distinct from old.is_featured then
        raise exception 'Only Super Admin may feature events.';
      end if;
      -- Verify representative still owns the OLD event scope too (defense-in-depth)
      if not public.can_manage_campus_event(old.college_id, old.branch_id, old.visibility) then
        raise exception 'Not authorized to modify this event.';
      end if;
    end if;
  end if;

  -- Validate branch belongs to college whenever both are set
  if new.branch_id is not null and new.college_id is not null then
    if not exists (
      select 1 from public.branches b
      where b.id = new.branch_id and b.college_id = new.college_id
    ) then
      raise exception 'Selected branch does not belong to the selected college.';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.protect_and_sync_campus_events() from public, anon, authenticated;
grant execute on function public.protect_and_sync_campus_events() to service_role;

drop trigger if exists trg_campus_events_protect_sync on public.campus_events;
create trigger trg_campus_events_protect_sync
before insert or update on public.campus_events
for each row execute function public.protect_and_sync_campus_events();

-- 5. Strict Least-Privilege Table Grants & RLS Policies on public.campus_events
alter table public.campus_events enable row level security;

revoke all on public.campus_events from public, anon, authenticated;
grant select on public.campus_events to anon;
grant select, insert, update, delete on public.campus_events to authenticated;
grant select, insert, update, delete on public.campus_events to service_role;

drop policy if exists "Approved events readable by anon" on public.campus_events;
drop policy if exists "Approved events readable; unapproved restricted" on public.campus_events;
drop policy if exists "Authenticated submit events" on public.campus_events;
drop policy if exists "Events readable by anon (india published)" on public.campus_events;
drop policy if exists "Events readable by authenticated scope" on public.campus_events;
drop policy if exists "Events insert by super admin or rep" on public.campus_events;
drop policy if exists "Events update by super admin or rep" on public.campus_events;
drop policy if exists "Events delete by super admin or rep" on public.campus_events;

-- Anon: ONLY published All-India events (never college-only, drafts, cancelled, archived)
create policy "Events readable by anon (india published)" on public.campus_events
for select to anon
using (status = 'published' and visibility = 'india');

-- Authenticated: Super Admin (all) OR published for own verified college/India
-- OR events inside a rep's authorized college/branch OR creator's own rows
create policy "Events readable by authenticated scope" on public.campus_events
for select to authenticated
using (
  public.is_super_admin_role()
  or (
    status = 'published'
    and (
      visibility = 'india'
      or (college_id is not null and college_id = public.current_user_college_id())
    )
  )
  or public.can_manage_campus_event(college_id, branch_id, visibility)
  or submitted_by = auth.uid()
);

create policy "Events insert by super admin or rep" on public.campus_events
for insert to authenticated
with check (
  submitted_by = auth.uid()
  and public.can_manage_campus_event(college_id, branch_id, visibility)
  and (
    public.is_super_admin_role()
    or (visibility = 'college' and is_featured = false)
  )
);

create policy "Events update by super admin or rep" on public.campus_events
for update to authenticated
using (public.can_manage_campus_event(college_id, branch_id, visibility))
with check (
  public.can_manage_campus_event(college_id, branch_id, visibility)
  and (public.is_super_admin_role() or visibility = 'college')
);

create policy "Events delete by super admin or rep" on public.campus_events
for delete to authenticated
using (public.can_manage_campus_event(college_id, branch_id, visibility));

-- 6. Private Storage Bucket for Event Posters (no permanent public URLs!)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'event-posters',
  'event-posters',
  false,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

drop policy if exists "Event posters read by authorized" on storage.objects;
drop policy if exists "Event posters insert by super admin or rep" on storage.objects;
drop policy if exists "Event posters delete by super admin or rep" on storage.objects;

-- Direct Storage access locked strictly to Super Admin or matching rep prefix:
-- object path shape: college/<college_uuid>/<branch_uuid|all>/<file>
--                or: india/all/<file>
create policy "Event posters insert by super admin or rep" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'event-posters'
  and (
    public.is_super_admin_role()
    or (
      (storage.foldername(name))[1] = 'college'
      and (storage.foldername(name))[2] ~ '^[0-9a-f-]{36}$'
      and public.can_manage_campus_event(
        ((storage.foldername(name))[2])::uuid,
        case
          when (storage.foldername(name))[3] ~ '^[0-9a-f-]{36}$'
            then ((storage.foldername(name))[3])::uuid
          else null
        end,
        'college'
      )
    )
  )
);

create policy "Event posters read by authorized" on storage.objects
for select to authenticated
using (
  bucket_id = 'event-posters'
  and (
    public.is_super_admin_role()
    or exists (
      select 1 from public.campus_events e
      where e.poster_path = storage.objects.name
        and (
          (e.status = 'published' and (e.visibility = 'india' or e.college_id = public.current_user_college_id()))
          or public.can_manage_campus_event(e.college_id, e.branch_id, e.visibility)
          or e.submitted_by = auth.uid()
        )
    )
  )
);

create policy "Event posters delete by super admin or rep" on storage.objects
for delete to authenticated
using (
  bucket_id = 'event-posters'
  and (
    public.is_super_admin_role()
    or (
      (storage.foldername(name))[1] = 'college'
      and (storage.foldername(name))[2] ~ '^[0-9a-f-]{36}$'
      and public.can_manage_campus_event(
        ((storage.foldername(name))[2])::uuid,
        case
          when (storage.foldername(name))[3] ~ '^[0-9a-f-]{36}$'
            then ((storage.foldername(name))[3])::uuid
          else null
        end,
        'college'
      )
    )
  )
);

notify pgrst, 'reload schema';
