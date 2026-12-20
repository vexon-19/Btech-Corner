-- =============================================================================
-- Migration 0022: Defense-in-depth — revoke anon table-level SELECT on
-- strictly private user/internal tables (RLS already denied rows, this closes
-- table-level grants so anon cannot even attempt queries on these tables).
-- Zero impact on authenticated users, service_role, or public pages.
-- =============================================================================

REVOKE SELECT ON TABLE
  public.shree_conversations,
  public.shree_messages,
  public.shree_usage_logs,
  public.resource_access_logs,
  public.user_preferences,
  public.bookmarks,
  public.recently_viewed_resources,
  public.downloads,
  public.resource_votes,
  public.comment_votes
FROM anon;
