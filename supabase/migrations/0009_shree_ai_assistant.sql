-- ============================================================================
-- BTECH CORNER — Migration 0009: SHREE AI Study Companion Schema, RLS & Telemetry
-- Target: Supabase PostgreSQL 15+
-- REVIEW BEFORE EXECUTION IN SUPABASE SQL EDITOR.
-- Security guarantees:
--   - Strict RLS enabled on all new tables
--   - Authenticated users can only read/write/delete their OWN conversations & messages
--   - Admins cannot read private user chat messages via RLS or admin analytics
--   - Only non-content aggregate telemetry is logged to shree_usage_logs
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Extend platform_settings for Admin-Configurable SHREE AI Controls
-- ----------------------------------------------------------------------------

do $$
begin
  if to_regclass('public.platform_settings') is not null then
    alter table public.platform_settings
      add column if not exists shree_enabled boolean not null default true,
      add column if not exists shree_welcome_message text not null default (
        'Hey! I''m SHREE ✨' || E'\n' ||
        'Your AI study companion at BTech Corner.' || E'\n' ||
        'How can I help you today?'
      ),
      add column if not exists shree_suggested_prompts text[] not null default array[
        'Find my semester notes',
        'Explain a difficult topic',
        'Help me with programming',
        'Find previous year papers',
        'How do I upload resources?',
        'Help me use BTech Corner'
      ];
  end if;
end
$$;

-- ----------------------------------------------------------------------------
-- 2. Private Conversation History (Authenticated Owners Only)
-- ----------------------------------------------------------------------------

create table if not exists public.shree_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 140),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_shree_conversations_user_updated
  on public.shree_conversations (user_id, updated_at desc);

drop trigger if exists trg_shree_conversations_updated_at on public.shree_conversations;
create trigger trg_shree_conversations_updated_at
before update on public.shree_conversations
for each row execute function public.handle_updated_at();

create table if not exists public.shree_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.shree_conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 16000),
  matched_resources jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_shree_messages_conversation_created
  on public.shree_messages (conversation_id, created_at asc);

create index if not exists idx_shree_messages_user_created
  on public.shree_messages (user_id, created_at desc);

create or replace function public.touch_shree_conversation_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.shree_conversations
     set updated_at = now()
   where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists trg_shree_message_touch_conversation on public.shree_messages;
create trigger trg_shree_message_touch_conversation
after insert on public.shree_messages
for each row execute function public.touch_shree_conversation_updated_at();

-- Strict owner-only RLS for conversations and messages (ZERO anon access, ZERO cross-user or admin peek)
alter table public.shree_conversations enable row level security;
alter table public.shree_messages enable row level security;

revoke all on public.shree_conversations from anon;
revoke all on public.shree_messages from anon;
grant select, insert, update, delete on public.shree_conversations to authenticated;
grant select, insert, delete on public.shree_messages to authenticated;
grant all privileges on public.shree_conversations to service_role;
grant all privileges on public.shree_messages to service_role;

drop policy if exists "Owners manage own SHREE conversations" on public.shree_conversations;
create policy "Owners manage own SHREE conversations" on public.shree_conversations
for all using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Owners read own SHREE messages" on public.shree_messages;
create policy "Owners read own SHREE messages" on public.shree_messages
for select using (
  auth.uid() = user_id
  and exists (
    select 1 from public.shree_conversations c
    where c.id = conversation_id and c.user_id = auth.uid()
  )
);

drop policy if exists "Owners insert own SHREE messages" on public.shree_messages;
create policy "Owners insert own SHREE messages" on public.shree_messages
for insert with check (
  auth.uid() = user_id
  and exists (
    select 1 from public.shree_conversations c
    where c.id = conversation_id and c.user_id = auth.uid()
  )
);

drop policy if exists "Owners delete own SHREE messages" on public.shree_messages;
create policy "Owners delete own SHREE messages" on public.shree_messages
for delete using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 3. Privacy-Safe Aggregate Telemetry Table (Zero Prompt / Response Content)
-- ----------------------------------------------------------------------------

create table if not exists public.shree_usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  is_authenticated boolean not null default false,
  provider text not null,
  model text not null,
  status text not null check (status in ('success', 'error', 'rate_limited', 'unconfigured', 'disabled')),
  error_code text,
  latency_ms integer check (latency_ms is null or latency_ms >= 0),
  resources_matched integer not null default 0 check (resources_matched >= 0),
  prompt_chars integer not null default 0 check (prompt_chars >= 0),
  response_chars integer not null default 0 check (response_chars >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_shree_usage_logs_created
  on public.shree_usage_logs (created_at desc);

create index if not exists idx_shree_usage_logs_status_created
  on public.shree_usage_logs (status, created_at desc);

alter table public.shree_usage_logs enable row level security;

revoke all on public.shree_usage_logs from anon;
revoke all on public.shree_usage_logs from authenticated;
grant select on public.shree_usage_logs to authenticated;
grant all privileges on public.shree_usage_logs to service_role;

drop policy if exists "Admins view aggregate SHREE telemetry" on public.shree_usage_logs;
create policy "Admins view aggregate SHREE telemetry" on public.shree_usage_logs
for select using (
  case
    when to_regproc('public.is_admin_role()') is not null then public.is_admin_role()
    else public.current_user_role() = 'admin'
  end
);

notify pgrst, 'reload schema';
