-- =============================================================================
-- 0028_audit_rls_and_fk_indexes.sql
-- Production audit hardening & performance migration (idempotent, zero data loss):
--   1. Revoke public/anon/authenticated EXECUTE on event-trigger helper rls_auto_enable().
--   2. Scope admin/owner/staff RLS policies from `TO public` to `TO authenticated`.
--   3. Wrap auth.uid() in `(select auth.uid())` to prevent per-row InitPlan re-evaluation.
--   4. Remove duplicate/overlapping permissive SELECT/ALL policies while preserving
--      100% identical effective authorization semantics.
--   5. Add covering B-tree indexes for unindexed foreign-key columns reported by
--      Supabase performance advisors.
-- =============================================================================

-- 1. Lock down event-trigger SECURITY DEFINER helper
REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM anon, authenticated;

-- 2. Announcements: scope to authenticated and split admin writes from SELECT
DROP POLICY IF EXISTS "Admins manage announcements" ON public.announcements;
DROP POLICY IF EXISTS "Admins insert announcements" ON public.announcements;
DROP POLICY IF EXISTS "Admins update announcements" ON public.announcements;
DROP POLICY IF EXISTS "Admins delete announcements" ON public.announcements;
DROP POLICY IF EXISTS "Announcements scoped to college and branch" ON public.announcements;

CREATE POLICY "Announcements scoped to college and branch"
  ON public.announcements FOR SELECT
  TO authenticated
  USING (
    is_admin_role()
    OR (
      is_published = true
      AND (expires_at IS NULL OR expires_at > now())
      AND college_id = current_user_college_id()
      AND (branch_id IS NULL OR branch_id = current_user_branch_id())
    )
  );

CREATE POLICY "Admins insert announcements"
  ON public.announcements FOR INSERT
  TO authenticated
  WITH CHECK (is_admin_role());

CREATE POLICY "Admins update announcements"
  ON public.announcements FOR UPDATE
  TO authenticated
  USING (is_admin_role())
  WITH CHECK (is_admin_role());

CREATE POLICY "Admins delete announcements"
  ON public.announcements FOR DELETE
  TO authenticated
  USING (is_admin_role());

-- 3. Subjects: split admin writes from SELECT and scope to authenticated
DROP POLICY IF EXISTS "Admins manage subjects" ON public.subjects;
DROP POLICY IF EXISTS "Admins insert subjects" ON public.subjects;
DROP POLICY IF EXISTS "Admins update subjects" ON public.subjects;
DROP POLICY IF EXISTS "Admins delete subjects" ON public.subjects;

CREATE POLICY "Admins insert subjects"
  ON public.subjects FOR INSERT
  TO authenticated
  WITH CHECK (is_admin_role());

CREATE POLICY "Admins update subjects"
  ON public.subjects FOR UPDATE
  TO authenticated
  USING (is_admin_role())
  WITH CHECK (is_admin_role());

CREATE POLICY "Admins delete subjects"
  ON public.subjects FOR DELETE
  TO authenticated
  USING (is_admin_role());

-- 4. Branches: split admin writes from SELECT to eliminate duplicate SELECT policy
DROP POLICY IF EXISTS "Admins manage branches" ON public.branches;
DROP POLICY IF EXISTS "Admins insert branches" ON public.branches;
DROP POLICY IF EXISTS "Admins update branches" ON public.branches;
DROP POLICY IF EXISTS "Admins delete branches" ON public.branches;

CREATE POLICY "Admins insert branches"
  ON public.branches FOR INSERT
  TO authenticated
  WITH CHECK (is_admin_role());

CREATE POLICY "Admins update branches"
  ON public.branches FOR UPDATE
  TO authenticated
  USING (is_admin_role())
  WITH CHECK (is_admin_role());

CREATE POLICY "Admins delete branches"
  ON public.branches FOR DELETE
  TO authenticated
  USING (is_admin_role());

-- 5. Semesters: remove redundant SELECT policy & split admin writes
DROP POLICY IF EXISTS "Read active semesters" ON public.semesters;
DROP POLICY IF EXISTS "Admins manage semesters" ON public.semesters;
DROP POLICY IF EXISTS "Admins insert semesters" ON public.semesters;
DROP POLICY IF EXISTS "Admins update semesters" ON public.semesters;
DROP POLICY IF EXISTS "Admins delete semesters" ON public.semesters;

CREATE POLICY "Admins insert semesters"
  ON public.semesters FOR INSERT
  TO authenticated
  WITH CHECK (is_admin_role());

CREATE POLICY "Admins update semesters"
  ON public.semesters FOR UPDATE
  TO authenticated
  USING (is_admin_role())
  WITH CHECK (is_admin_role());

CREATE POLICY "Admins delete semesters"
  ON public.semesters FOR DELETE
  TO authenticated
  USING (is_admin_role());

-- 6. Colleges: remove overlapping SELECT policies while preserving anon/auth read
DROP POLICY IF EXISTS "Read active colleges" ON public.colleges;
DROP POLICY IF EXISTS "Active colleges readable by anon" ON public.colleges;
CREATE POLICY "Active colleges readable by anon"
  ON public.colleges FOR SELECT
  TO anon
  USING (is_active = true);

-- 7. Universities: split super admin writes from SELECT
DROP POLICY IF EXISTS "Super admin manages universities" ON public.universities;
DROP POLICY IF EXISTS "Super admin insert universities" ON public.universities;
DROP POLICY IF EXISTS "Super admin update universities" ON public.universities;
DROP POLICY IF EXISTS "Super admin delete universities" ON public.universities;

CREATE POLICY "Super admin insert universities"
  ON public.universities FOR INSERT
  TO authenticated
  WITH CHECK (is_super_admin_role());

CREATE POLICY "Super admin update universities"
  ON public.universities FOR UPDATE
  TO authenticated
  USING (is_super_admin_role())
  WITH CHECK (is_super_admin_role());

CREATE POLICY "Super admin delete universities"
  ON public.universities FOR DELETE
  TO authenticated
  USING (is_super_admin_role());

-- 8. College representatives: split super admin writes from SELECT + initplan wrap
DROP POLICY IF EXISTS "Super admin manages college reps" ON public.college_representatives;
DROP POLICY IF EXISTS "Super admin insert college reps" ON public.college_representatives;
DROP POLICY IF EXISTS "Super admin update college reps" ON public.college_representatives;
DROP POLICY IF EXISTS "Super admin delete college reps" ON public.college_representatives;
DROP POLICY IF EXISTS "College reps self or admin select" ON public.college_representatives;

CREATE POLICY "College reps self or admin select"
  ON public.college_representatives FOR SELECT
  TO authenticated
  USING (((select auth.uid()) IS NOT NULL) AND ((user_id = (select auth.uid())) OR is_admin_role()));

CREATE POLICY "Super admin insert college reps"
  ON public.college_representatives FOR INSERT
  TO authenticated
  WITH CHECK (is_super_admin_role());

CREATE POLICY "Super admin update college reps"
  ON public.college_representatives FOR UPDATE
  TO authenticated
  USING (is_super_admin_role())
  WITH CHECK (is_super_admin_role());

CREATE POLICY "Super admin delete college reps"
  ON public.college_representatives FOR DELETE
  TO authenticated
  USING (is_super_admin_role());

-- 9. User preferences: collapse redundant policies & wrap auth.uid()
DROP POLICY IF EXISTS "Users insert own preferences" ON public.user_preferences;
DROP POLICY IF EXISTS "Users read own preferences" ON public.user_preferences;
DROP POLICY IF EXISTS "Users update own preferences" ON public.user_preferences;
DROP POLICY IF EXISTS "Preferences managed by owner" ON public.user_preferences;

CREATE POLICY "Preferences managed by owner"
  ON public.user_preferences FOR ALL
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- 10. Student private details: drop redundant SELECT, scope TO authenticated, wrap auth.uid()
DROP POLICY IF EXISTS "Students read own private details" ON public.student_private_details;
DROP POLICY IF EXISTS "Private student details visible only to owner or admin" ON public.student_private_details;
DROP POLICY IF EXISTS "Students insert own private details" ON public.student_private_details;
DROP POLICY IF EXISTS "Students update own private details" ON public.student_private_details;

CREATE POLICY "Private student details visible only to owner or admin"
  ON public.student_private_details FOR SELECT
  TO authenticated
  USING (((select auth.uid()) = user_id) OR is_admin_role());

CREATE POLICY "Students insert own private details"
  ON public.student_private_details FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Students update own private details"
  ON public.student_private_details FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- 11. Notifications: wrap auth.uid() (already TO authenticated)
DROP POLICY IF EXISTS "Notifications owner only" ON public.notifications;
DROP POLICY IF EXISTS "Notifications owner update read" ON public.notifications;

CREATE POLICY "Notifications owner only"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (((select auth.uid()) IS NOT NULL) AND ((select auth.uid()) = user_id));

CREATE POLICY "Notifications owner update read"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (((select auth.uid()) IS NOT NULL) AND ((select auth.uid()) = user_id))
  WITH CHECK (((select auth.uid()) IS NOT NULL) AND ((select auth.uid()) = user_id));

-- 12. Bug reports, platform settings, resource access logs, security events, shree_usage_logs
DROP POLICY IF EXISTS "Bug reports readable by admins or own reporter" ON public.bug_reports;
DROP POLICY IF EXISTS "Bug reports updatable by admins" ON public.bug_reports;
CREATE POLICY "Bug reports readable by admins or own reporter"
  ON public.bug_reports FOR SELECT
  TO authenticated
  USING (is_admin_role() OR (((select auth.uid()) IS NOT NULL) AND (user_id = (select auth.uid()))));
CREATE POLICY "Bug reports updatable by admins"
  ON public.bug_reports FOR UPDATE
  TO authenticated
  USING (is_admin_role())
  WITH CHECK (is_admin_role());

DROP POLICY IF EXISTS "Admins manage platform settings" ON public.platform_settings;
CREATE POLICY "Admins manage platform settings"
  ON public.platform_settings FOR UPDATE
  TO authenticated
  USING (is_admin_role())
  WITH CHECK (is_admin_role());

DROP POLICY IF EXISTS "Resource access logs readable by admins only" ON public.resource_access_logs;
CREATE POLICY "Resource access logs readable by admins only"
  ON public.resource_access_logs FOR SELECT
  TO authenticated
  USING (is_admin_role());

DROP POLICY IF EXISTS "Security events readable by admins only" ON public.security_events;
CREATE POLICY "Security events readable by admins only"
  ON public.security_events FOR SELECT
  TO authenticated
  USING (is_admin_role());

DROP POLICY IF EXISTS "Admins view aggregate SHREE telemetry" ON public.shree_usage_logs;
CREATE POLICY "Admins view aggregate SHREE telemetry"
  ON public.shree_usage_logs FOR SELECT
  TO authenticated
  USING (is_admin_role());

-- 13. SHREE conversations & messages: TO authenticated + (select auth.uid())
DROP POLICY IF EXISTS "Owners manage own SHREE conversations" ON public.shree_conversations;
CREATE POLICY "Owners manage own SHREE conversations"
  ON public.shree_conversations FOR ALL
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Owners delete own SHREE messages" ON public.shree_messages;
DROP POLICY IF EXISTS "Owners insert own SHREE messages" ON public.shree_messages;
DROP POLICY IF EXISTS "Owners read own SHREE messages" ON public.shree_messages;

CREATE POLICY "Owners read own SHREE messages"
  ON public.shree_messages FOR SELECT
  TO authenticated
  USING (
    ((select auth.uid()) = user_id)
    AND EXISTS (
      SELECT 1 FROM public.shree_conversations c
      WHERE c.id = shree_messages.conversation_id
        AND c.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Owners insert own SHREE messages"
  ON public.shree_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    ((select auth.uid()) = user_id)
    AND EXISTS (
      SELECT 1 FROM public.shree_conversations c
      WHERE c.id = shree_messages.conversation_id
        AND c.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Owners delete own SHREE messages"
  ON public.shree_messages FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- 14. Reports & Resources write policies: TO authenticated + (select auth.uid())
DROP POLICY IF EXISTS "Authenticated users submit reports on approved resources" ON public.reports;
DROP POLICY IF EXISTS "Reporters and moderators view reports" ON public.reports;
DROP POLICY IF EXISTS "Moderators and admins update reports" ON public.reports;

CREATE POLICY "Authenticated users submit reports on approved resources"
  ON public.reports FOR INSERT
  TO authenticated
  WITH CHECK (
    ((select auth.uid()) = reporter_id)
    AND EXISTS (
      SELECT 1 FROM public.resources r
      WHERE r.id = reports.resource_id
        AND r.status = 'approved'
    )
  );

CREATE POLICY "Reporters and moderators view reports"
  ON public.reports FOR SELECT
  TO authenticated
  USING (((select auth.uid()) = reporter_id) OR is_staff_role());

CREATE POLICY "Moderators and admins update reports"
  ON public.reports FOR UPDATE
  TO authenticated
  USING (is_staff_role())
  WITH CHECK (is_staff_role());

DROP POLICY IF EXISTS "Uploaders delete own resources or moderators remove" ON public.resources;
DROP POLICY IF EXISTS "Verified non-suspended users upload with own attribution" ON public.resources;
DROP POLICY IF EXISTS "Uploaders edit own pending or rejected resources" ON public.resources;

CREATE POLICY "Verified non-suspended users upload with own attribution"
  ON public.resources FOR INSERT
  TO authenticated
  WITH CHECK (
    ((select auth.uid()) = uploader_id)
    AND (college_id = current_user_college_id())
    AND (branch_id = current_user_branch_id())
    AND (status = 'pending_review')
  );

CREATE POLICY "Uploaders edit own pending or rejected resources"
  ON public.resources FOR UPDATE
  TO authenticated
  USING (
    ((uploader_id = (select auth.uid())) AND (status = ANY (ARRAY['pending_review', 'rejected'])))
    OR is_staff_role()
  )
  WITH CHECK (
    ((uploader_id = (select auth.uid())) AND (status = 'pending_review'))
    OR is_staff_role()
  );

CREATE POLICY "Uploaders delete own resources or moderators remove"
  ON public.resources FOR DELETE
  TO authenticated
  USING ((uploader_id = (select auth.uid())) OR is_staff_role());

-- 15. Covering indexes for unindexed foreign-key columns
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_actor_id ON public.admin_audit_logs (actor_id);
CREATE INDEX IF NOT EXISTS idx_announcements_branch_id ON public.announcements (branch_id);
CREATE INDEX IF NOT EXISTS idx_announcements_created_by ON public.announcements (created_by);
CREATE INDEX IF NOT EXISTS idx_announcements_semester_id ON public.announcements (semester_id);
CREATE INDEX IF NOT EXISTS idx_bookmarks_resource_id ON public.bookmarks (resource_id);
CREATE INDEX IF NOT EXISTS idx_bug_reports_assigned_to ON public.bug_reports (assigned_to);
CREATE INDEX IF NOT EXISTS idx_bug_reports_reviewed_by ON public.bug_reports (reviewed_by);
CREATE INDEX IF NOT EXISTS idx_bug_reports_user_id ON public.bug_reports (user_id);
CREATE INDEX IF NOT EXISTS idx_campus_events_branch_id ON public.campus_events (branch_id);
CREATE INDEX IF NOT EXISTS idx_campus_events_college_id ON public.campus_events (college_id);
CREATE INDEX IF NOT EXISTS idx_campus_events_reviewed_by ON public.campus_events (reviewed_by);
CREATE INDEX IF NOT EXISTS idx_campus_events_submitted_by ON public.campus_events (submitted_by);
CREATE INDEX IF NOT EXISTS idx_college_reps_assigned_by ON public.college_representatives (assigned_by);
CREATE INDEX IF NOT EXISTS idx_college_reps_branch_id ON public.college_representatives (branch_id);
CREATE INDEX IF NOT EXISTS idx_college_reps_revoked_by ON public.college_representatives (revoked_by);
CREATE INDEX IF NOT EXISTS idx_college_requests_created_college_id ON public.college_requests (created_college_id);
CREATE INDEX IF NOT EXISTS idx_college_requests_requested_by ON public.college_requests (requested_by);
CREATE INDEX IF NOT EXISTS idx_college_requests_reviewed_by ON public.college_requests (reviewed_by);
CREATE INDEX IF NOT EXISTS idx_colleges_merged_into_id ON public.colleges (merged_into_id);
CREATE INDEX IF NOT EXISTS idx_comments_parent_comment_id ON public.comments (parent_comment_id);
CREATE INDEX IF NOT EXISTS idx_discussion_bookmarks_user_id ON public.discussion_bookmarks (user_id);
CREATE INDEX IF NOT EXISTS idx_discussion_likes_user_id ON public.discussion_likes (user_id);
CREATE INDEX IF NOT EXISTS idx_discussions_author_id ON public.discussions (author_id);
CREATE INDEX IF NOT EXISTS idx_discussions_branch_id ON public.discussions (branch_id);
CREATE INDEX IF NOT EXISTS idx_discussions_moderated_by ON public.discussions (moderated_by);
CREATE INDEX IF NOT EXISTS idx_discussions_semester_id ON public.discussions (semester_id);
CREATE INDEX IF NOT EXISTS idx_discussions_subject_id ON public.discussions (subject_id);
CREATE INDEX IF NOT EXISTS idx_downloads_user_id ON public.downloads (user_id);
CREATE INDEX IF NOT EXISTS idx_opportunities_college_id ON public.opportunities (college_id);
CREATE INDEX IF NOT EXISTS idx_opportunities_reviewed_by ON public.opportunities (reviewed_by);
CREATE INDEX IF NOT EXISTS idx_opportunities_submitted_by ON public.opportunities (submitted_by);
CREATE INDEX IF NOT EXISTS idx_platform_settings_updated_by ON public.platform_settings (updated_by);
CREATE INDEX IF NOT EXISTS idx_profiles_branch_id ON public.profiles (branch_id);
CREATE INDEX IF NOT EXISTS idx_profiles_semester_id ON public.profiles (semester_id);
CREATE INDEX IF NOT EXISTS idx_profiles_suspended_by ON public.profiles (suspended_by);
CREATE INDEX IF NOT EXISTS idx_project_comments_author_id ON public.project_comments (author_id);
CREATE INDEX IF NOT EXISTS idx_project_comments_parent_comment_id ON public.project_comments (parent_comment_id);
CREATE INDEX IF NOT EXISTS idx_project_reports_project_id ON public.project_reports (project_id);
CREATE INDEX IF NOT EXISTS idx_project_reports_reporter_id ON public.project_reports (reporter_id);
CREATE INDEX IF NOT EXISTS idx_project_reports_reviewed_by ON public.project_reports (reviewed_by);
CREATE INDEX IF NOT EXISTS idx_project_views_user_id ON public.project_views (user_id);
CREATE INDEX IF NOT EXISTS idx_projects_featured_by ON public.projects (featured_by);
CREATE INDEX IF NOT EXISTS idx_recently_viewed_resources_resource_id ON public.recently_viewed_resources (resource_id);
CREATE INDEX IF NOT EXISTS idx_reports_assigned_to ON public.reports (assigned_to);
CREATE INDEX IF NOT EXISTS idx_reports_reporter_id ON public.reports (reporter_id);
CREATE INDEX IF NOT EXISTS idx_reports_resource_id ON public.reports (resource_id);
CREATE INDEX IF NOT EXISTS idx_reports_reviewed_by ON public.reports (reviewed_by);
CREATE INDEX IF NOT EXISTS idx_reports_target_comment_id ON public.reports (target_comment_id);
CREATE INDEX IF NOT EXISTS idx_reports_target_discussion_id ON public.reports (target_discussion_id);
CREATE INDEX IF NOT EXISTS idx_resource_access_logs_user_id ON public.resource_access_logs (user_id);
CREATE INDEX IF NOT EXISTS idx_resources_branch_id ON public.resources (branch_id);
CREATE INDEX IF NOT EXISTS idx_resources_category_id ON public.resources (category_id);
CREATE INDEX IF NOT EXISTS idx_resources_permissions_overridden_by ON public.resources (permissions_overridden_by);
CREATE INDEX IF NOT EXISTS idx_resources_reviewed_by ON public.resources (reviewed_by);
CREATE INDEX IF NOT EXISTS idx_resources_semester_id ON public.resources (semester_id);
CREATE INDEX IF NOT EXISTS idx_resources_subject_id ON public.resources (subject_id);
CREATE INDEX IF NOT EXISTS idx_security_events_actor_user_id ON public.security_events (actor_user_id);
CREATE INDEX IF NOT EXISTS idx_security_events_resource_id ON public.security_events (resource_id);
CREATE INDEX IF NOT EXISTS idx_shree_usage_logs_user_id ON public.shree_usage_logs (user_id);
CREATE INDEX IF NOT EXISTS idx_student_private_details_college_id ON public.student_private_details (college_id);
CREATE INDEX IF NOT EXISTS idx_subjects_college_id ON public.subjects (college_id);
CREATE INDEX IF NOT EXISTS idx_subjects_semester_id ON public.subjects (semester_id);
CREATE INDEX IF NOT EXISTS idx_team_activity_logs_actor_id ON public.team_activity_logs (actor_id);
CREATE INDEX IF NOT EXISTS idx_team_announcements_author_id ON public.team_announcements (author_id);
CREATE INDEX IF NOT EXISTS idx_team_discussions_author_id ON public.team_discussions (author_id);
CREATE INDEX IF NOT EXISTS idx_team_discussions_parent_id ON public.team_discussions (parent_id);
CREATE INDEX IF NOT EXISTS idx_team_files_uploader_id ON public.team_files (uploader_id);
CREATE INDEX IF NOT EXISTS idx_team_invitations_created_by ON public.team_invitations (created_by);
CREATE INDEX IF NOT EXISTS idx_team_invitations_invited_user_id ON public.team_invitations (invited_user_id);
CREATE INDEX IF NOT EXISTS idx_team_join_requests_invitation_id ON public.team_join_requests (invitation_id);
CREATE INDEX IF NOT EXISTS idx_team_join_requests_reviewed_by ON public.team_join_requests (reviewed_by);
CREATE INDEX IF NOT EXISTS idx_team_join_requests_user_id ON public.team_join_requests (user_id);
CREATE INDEX IF NOT EXISTS idx_team_members_invited_by ON public.team_members (invited_by);
CREATE INDEX IF NOT EXISTS idx_team_tasks_assignee_id ON public.team_tasks (assignee_id);
CREATE INDEX IF NOT EXISTS idx_team_tasks_created_by ON public.team_tasks (created_by);
CREATE INDEX IF NOT EXISTS idx_teams_branch_id ON public.teams (branch_id);
CREATE INDEX IF NOT EXISTS idx_teams_college_id ON public.teams (college_id);
CREATE INDEX IF NOT EXISTS idx_teams_suspended_by ON public.teams (suspended_by);
CREATE INDEX IF NOT EXISTS idx_verification_requests_college_id ON public.verification_requests (college_id);
CREATE INDEX IF NOT EXISTS idx_verification_requests_reviewed_by ON public.verification_requests (reviewed_by);
CREATE INDEX IF NOT EXISTS idx_verification_requests_user_id ON public.verification_requests (user_id);
