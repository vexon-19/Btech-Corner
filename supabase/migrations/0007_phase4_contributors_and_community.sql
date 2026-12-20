-- ============================================================================
-- BTECH CORNER — Phase 4: Contributor System, Badges & Student Community
-- Target: Supabase PostgreSQL 15+
-- Safe, idempotent migration preserving strict RLS & privacy boundaries.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Extend discussions table for Q&A, Resource Requests & Study Circles
-- ----------------------------------------------------------------------------

alter table public.discussions
  add column if not exists post_kind text not null default 'discussion'
    check (post_kind in ('discussion', 'question', 'resource_request', 'study_group')),
  add column if not exists subject_name text,
  add column if not exists is_resolved boolean not null default false,
  add column if not exists helpful_count integer not null default 0;

create index if not exists idx_discussions_college_kind_created
  on public.discussions (college_id, post_kind, is_pinned desc, created_at desc);

drop trigger if exists trg_discussions_updated_at on public.discussions;
create trigger trg_discussions_updated_at
before update on public.discussions
for each row execute function public.handle_updated_at();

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
  if jwt_role = 'service_role' or tg_nargs > 0 then
    return new;
  end if;

  -- Allow internal triggers (e.g. reply count sync) to update counters safely
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  select role into actor_role from public.profiles where id = auth.uid();

  if coalesce(actor_role, 'student') not in ('admin', 'moderator') then
    new.author_id := old.author_id;
    new.college_id := old.college_id;
    new.branch_id := old.branch_id;
    new.reply_count := old.reply_count;
    new.helpful_count := old.helpful_count;
    new.is_pinned := old.is_pinned;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_protect_discussion_columns on public.discussions;
create trigger trg_protect_discussion_columns
before update on public.discussions
for each row execute function public.protect_discussion_privileged_columns();

-- ----------------------------------------------------------------------------
-- 2. Discussion Comments / Replies & Comment Helpful Votes
-- ----------------------------------------------------------------------------

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  discussion_id uuid not null references public.discussions(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(trim(body)) >= 2),
  helpful_count integer not null default 0,
  is_accepted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_comments_discussion_created
  on public.comments (discussion_id, is_accepted desc, created_at asc);

create index if not exists idx_comments_author
  on public.comments (author_id, created_at desc);

drop trigger if exists trg_comments_updated_at on public.comments;
create trigger trg_comments_updated_at
before update on public.comments
for each row execute function public.handle_updated_at();

create table if not exists public.comment_votes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  comment_id uuid not null references public.comments(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, comment_id)
);

create index if not exists idx_comment_votes_comment
  on public.comment_votes (comment_id);

-- Keep discussions.reply_count synchronized with comments
create or replace function public.sync_discussion_reply_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.discussions
       set reply_count = reply_count + 1
     where id = new.discussion_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.discussions
       set reply_count = greatest(0, reply_count - 1)
     where id = old.discussion_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_comments_reply_sync on public.comments;
create trigger trg_comments_reply_sync
after insert or delete on public.comments
for each row execute function public.sync_discussion_reply_count();

-- Keep comments.helpful_count synchronized with comment_votes
create or replace function public.sync_comment_helpful_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.comments
       set helpful_count = helpful_count + 1
     where id = new.comment_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.comments
       set helpful_count = greatest(0, helpful_count - 1)
     where id = old.comment_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_comment_votes_sync on public.comment_votes;
create trigger trg_comment_votes_sync
after insert or delete on public.comment_votes
for each row execute function public.sync_comment_helpful_count();

-- Protect immutable comment attribution and restrict is_accepted to thread owner / staff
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

  if coalesce(actor_role, 'student') not in ('admin', 'moderator') then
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

drop trigger if exists trg_protect_comment_columns on public.comments;
create trigger trg_protect_comment_columns
before update on public.comments
for each row execute function public.protect_comment_privileged_columns();

-- Automatic notification when another student replies to a discussion
create or replace function public.notify_on_discussion_reply()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  thread_author uuid;
  thread_title text;
  replier_name text;
begin
  select author_id, title
    into thread_author, thread_title
    from public.discussions
   where id = new.discussion_id;

  if thread_author is not null and thread_author <> new.author_id then
    select coalesce(nullif(trim(full_name), ''), 'A classmate')
      into replier_name
      from public.profiles
     where id = new.author_id;

    insert into public.notifications (user_id, title, body, link_href)
    values (
      thread_author,
      'New Discussion Reply',
      replier_name || ' replied in "' || left(thread_title, 70) || '".',
      '/community/' || new.discussion_id::text
    );
  end if;

  return new;
end;
$$;

drop trigger if exists trg_notify_discussion_reply on public.comments;
create trigger trg_notify_discussion_reply
after insert on public.comments
for each row execute function public.notify_on_discussion_reply();

-- ----------------------------------------------------------------------------
-- 3. Contributor Badges Table & Automatic Evaluation Triggers
-- ----------------------------------------------------------------------------

create table if not exists public.contributor_badges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  badge_slug text not null check (
    badge_slug in (
      'first-contributor',
      'knowledge-sharer',
      'community-helper',
      'top-contributor'
    )
  ),
  awarded_at timestamptz not null default now(),
  unique (user_id, badge_slug)
);

create index if not exists idx_contributor_badges_user
  on public.contributor_badges (user_id, awarded_at asc);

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
  where uploader_id = p_user_id and status = 'approved';

  select
    coalesce(sum(c.helpful_count), 0)::integer,
    count(*) filter (where c.is_accepted = true)::integer
  into v_comment_votes, v_accepted_replies
  from public.comments c
  where c.author_id = p_user_id;

  v_total_helpful := v_resource_votes + v_comment_votes;

  -- First Contributor: 1+ approved resource
  if v_approved_count >= 1 then
    insert into public.contributor_badges (user_id, badge_slug)
    values (p_user_id, 'first-contributor')
    on conflict (user_id, badge_slug) do nothing;
  else
    delete from public.contributor_badges
    where user_id = p_user_id and badge_slug = 'first-contributor';
  end if;

  -- Knowledge Sharer: 5+ approved resources
  if v_approved_count >= 5 then
    insert into public.contributor_badges (user_id, badge_slug)
    values (p_user_id, 'knowledge-sharer')
    on conflict (user_id, badge_slug) do nothing;
  else
    delete from public.contributor_badges
    where user_id = p_user_id and badge_slug = 'knowledge-sharer';
  end if;

  -- Community Helper: 3+ helpful peer votes or 1+ accepted answer with peer votes
  if v_total_helpful >= 3 or v_accepted_replies >= 1 then
    insert into public.contributor_badges (user_id, badge_slug)
    values (p_user_id, 'community-helper')
    on conflict (user_id, badge_slug) do nothing;
  else
    delete from public.contributor_badges
    where user_id = p_user_id and badge_slug = 'community-helper';
  end if;

  -- Top Contributor: 10+ approved resources or 15+ total helpful votes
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

create or replace function public.trg_sync_badges_from_resource()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.sync_contributor_badges(old.uploader_id);
    return old;
  end if;
  perform public.sync_contributor_badges(new.uploader_id);
  return new;
end;
$$;

drop trigger if exists trg_resources_badge_sync on public.resources;
create trigger trg_resources_badge_sync
after insert or update or delete on public.resources
for each row execute function public.trg_sync_badges_from_resource();

create or replace function public.trg_sync_badges_from_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.sync_contributor_badges(old.author_id);
    return old;
  end if;
  perform public.sync_contributor_badges(new.author_id);
  return new;
end;
$$;

drop trigger if exists trg_comments_badge_sync on public.comments;
create trigger trg_comments_badge_sync
after insert or update or delete on public.comments
for each row execute function public.trg_sync_badges_from_comment();

-- Backfill contributor badges for existing profiles idempotently
do $$
declare
  rec record;
begin
  for rec in
    select distinct uploader_id as uid from public.resources where status = 'approved'
  loop
    perform public.sync_contributor_badges(rec.uid);
  end loop;
end
$$;

-- ----------------------------------------------------------------------------
-- 4. Grants & Row Level Security Policies
-- ----------------------------------------------------------------------------

alter table public.discussions enable row level security;
alter table public.comments enable row level security;
alter table public.comment_votes enable row level security;
alter table public.contributor_badges enable row level security;

-- Discussions grants & owner/moderator update/delete RLS
revoke all on public.discussions from anon;
grant select, insert, update, delete on public.discussions to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'discussions'
      and policyname = 'Authors and staff update own discussions'
  ) then
    create policy "Authors and staff update own discussions" on public.discussions
    for update using (
      auth.uid() = author_id
      or public.current_user_role() in ('admin', 'moderator')
    )
    with check (
      auth.uid() = author_id
      or public.current_user_role() in ('admin', 'moderator')
    );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'discussions'
      and policyname = 'Authors and staff delete discussions'
  ) then
    create policy "Authors and staff delete discussions" on public.discussions
    for delete using (
      auth.uid() = author_id
      or public.current_user_role() in ('admin', 'moderator')
    );
  end if;
end
$$;

-- Comments grants & RLS scoped to accessible parent discussions
revoke all on public.comments from anon;
grant select, insert, update, delete on public.comments to authenticated;

drop policy if exists "Comments visible inside accessible discussions" on public.comments;
create policy "Comments visible inside accessible discussions" on public.comments
for select using (
  exists (
    select 1 from public.discussions d
    where d.id = discussion_id
      and (
        public.current_user_role() in ('admin', 'moderator')
        or (
          d.college_id = public.current_user_college_id()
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
        public.current_user_role() in ('admin', 'moderator')
        or (
          d.college_id = public.current_user_college_id()
          and (d.is_cross_branch = true or d.branch_id = public.current_user_branch_id())
        )
      )
  )
);

drop policy if exists "Authors, thread owners, or staff update comments" on public.comments;
create policy "Authors, thread owners, or staff update comments" on public.comments
for update using (
  auth.uid() = author_id
  or public.current_user_role() in ('admin', 'moderator')
  or exists (
    select 1 from public.discussions d
    where d.id = discussion_id and d.author_id = auth.uid()
  )
)
with check (
  auth.uid() = author_id
  or public.current_user_role() in ('admin', 'moderator')
  or exists (
    select 1 from public.discussions d
    where d.id = discussion_id and d.author_id = auth.uid()
  )
);

drop policy if exists "Authors and staff delete comments" on public.comments;
create policy "Authors and staff delete comments" on public.comments
for delete using (
  auth.uid() = author_id
  or public.current_user_role() in ('admin', 'moderator')
);

-- Comment votes grants & RLS
revoke all on public.comment_votes from anon;
revoke update on public.comment_votes from authenticated;
grant select, insert, delete on public.comment_votes to authenticated;

drop policy if exists "Authenticated users view comment votes" on public.comment_votes;
create policy "Authenticated users view comment votes" on public.comment_votes
for select using (auth.uid() is not null);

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
        public.current_user_role() in ('admin', 'moderator')
        or (
          d.college_id = public.current_user_college_id()
          and (d.is_cross_branch = true or d.branch_id = public.current_user_branch_id())
        )
      )
  )
);

drop policy if exists "Users remove own comment votes" on public.comment_votes;
create policy "Users remove own comment votes" on public.comment_votes
for delete using (auth.uid() = user_id);

-- Contributor badges grants & RLS (read-only for authenticated, computed exclusively by triggers)
revoke all on public.contributor_badges from anon;
revoke insert, update, delete on public.contributor_badges from authenticated;
grant select on public.contributor_badges to authenticated;

drop policy if exists "Contributor badges readable by authenticated members" on public.contributor_badges;
create policy "Contributor badges readable by authenticated members" on public.contributor_badges
for select using (auth.uid() is not null);

-- ----------------------------------------------------------------------------
-- 5. Privacy-Safe Public Contributor & Community RPCs (Zero Private PII)
-- ----------------------------------------------------------------------------

-- Public contributor leaderboard (respects show_*_publicly & approved-only metrics)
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

-- Single public contributor detail header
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
    where r.uploader_id = p_user_id and r.status = 'approved'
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

-- Public list of ONLY approved resources for a contributor profile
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
    and p.is_suspended = false
  order by r.created_at desc
  limit greatest(1, least(coalesce(p_limit, 24), 50));
$$;

revoke all on function public.get_public_contributor_resources(uuid, integer) from public;
grant execute on function public.get_public_contributor_resources(uuid, integer) to anon, authenticated;

-- Branch-verified community reader for authenticated students (resolves cross-branch author names cleanly while respecting privacy & branch isolation)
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
    v.role in ('admin', 'moderator')
    or (
      d.college_id = v.college_id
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
grant execute on function public.get_community_discussions(text, text, smallint, text, integer) to authenticated;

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
as $$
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
      v.role in ('admin', 'moderator')
      or (
        d.college_id = v.college_id
        and (d.is_cross_branch = true or d.branch_id = v.branch_id)
      )
    )
  order by c.is_accepted desc, c.helpful_count desc, c.created_at asc;
$$;

revoke all on function public.get_community_discussion_comments(uuid) from public;
grant execute on function public.get_community_discussion_comments(uuid) to authenticated;

notify pgrst, 'reload schema';
