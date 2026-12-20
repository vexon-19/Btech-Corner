-- ============================================================================
-- BTECH CORNER — Minimal Service-Role SELECT Grant on public.security_events
-- Migration: 0012_grant_security_events_service_role_select.sql
-- Target: Supabase PostgreSQL 15+
--
-- ROOT CAUSE:
--   Migration 0010 created public.security_events with RLS enabled and granted
--   SELECT to authenticated (admin-only policy), without explicitly granting
--   SELECT to service_role. When getAdminAnalyticsData() queries
--   /rest/v1/security_events under roleMode='service_role', PostgreSQL raises
--   SQLSTATE 42501 ("permission denied for table security_events").
--
-- MINIMAL SCOPE & SECURITY:
--   - Grants SELECT ONLY (never ALL) to service_role ONLY on public.security_events.
--   - Keeps RLS enabled and table inaccessible to anon & ordinary students.
--   - Creates no duplicate grants or policies; touches no unrelated tables.
-- ============================================================================

alter table if exists public.security_events enable row level security;

do $$
begin
  if to_regclass('public.security_events') is not null
     and not has_table_privilege('service_role', 'public.security_events', 'SELECT') then
    grant select on table public.security_events to service_role;
  end if;
end
$$;

notify pgrst, 'reload schema';
