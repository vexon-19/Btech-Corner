-- Migration 0020: Per-user soft-clear (dismissed_at) for Notifications + RLS hardening
-- Preserves all notification records (non-destructive) so Undo works reliably.

BEGIN;

-- 1. Add nullable dismissed_at column for soft-clearing inbox items
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS dismissed_at timestamp with time zone;

-- 2. Partial index for fast active inbox lookups per user
CREATE INDEX IF NOT EXISTS idx_notifications_user_active
  ON public.notifications (user_id, created_at DESC)
  WHERE dismissed_at IS NULL;

-- 3. Tighten privileges: remove anon access; restrict authenticated UPDATE strictly to is_read & dismissed_at
REVOKE ALL ON TABLE public.notifications FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.notifications TO authenticated;
GRANT UPDATE (is_read, dismissed_at) ON TABLE public.notifications TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.notifications TO service_role;

-- 4. Ensure RLS policies explicitly target authenticated role and enforce auth.uid() ownership
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Notifications owner only" ON public.notifications;
CREATE POLICY "Notifications owner only"
  ON public.notifications
  FOR SELECT
  TO authenticated
  USING (auth.uid() IS NOT NULL AND auth.uid() = user_id);

DROP POLICY IF EXISTS "Notifications owner update read" ON public.notifications;
CREATE POLICY "Notifications owner update read"
  ON public.notifications
  FOR UPDATE
  TO authenticated
  USING (auth.uid() IS NOT NULL AND auth.uid() = user_id)
  WITH CHECK (auth.uid() IS NOT NULL AND auth.uid() = user_id);

DROP POLICY IF EXISTS "Staff create notifications" ON public.notifications;
CREATE POLICY "Staff create notifications"
  ON public.notifications
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_staff_role());

COMMIT;
