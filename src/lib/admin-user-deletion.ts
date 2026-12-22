import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { isSuperAdminRole } from '@/lib/admin-auth';
import { recordAdminAuditLog } from '@/lib/admin-data';
import { recordSecurityEvent } from '@/lib/security-monitor';
import { getSupabaseConfig, isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import {
  AVATARS_BUCKET,
  NETWORK_MEDIA_BUCKET,
  RESOURCES_BUCKET,
  TEAMS_MEDIA_BUCKET,
  VERIFICATION_DOCS_BUCKET,
} from '@/lib/supabase/storage';
import type { UserDeletionImpact } from '@/types/admin';
import type { UserRole } from '@/types/auth';

function getAdminClient() {
  const cfg = getSupabaseConfig();
  if (!cfg?.serviceRoleKey) return null;
  return createClient(cfg.url, cfg.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function listAndRemoveFolder(
  adminClient: NonNullable<ReturnType<typeof getAdminClient>>,
  bucket: string,
  folderPath: string,
): Promise<{ removed: number; warning?: string }> {
  try {
    const { data: listed, error: listError } = await adminClient.storage
      .from(bucket)
      .list(folderPath, { limit: 100 });
    if (listError) {
      // Bucket may not exist yet or folder may be empty — treat "not found" quietly
      if (/not found/i.test(listError.message)) return { removed: 0 };
      return { removed: 0, warning: `${bucket}/${folderPath}: ${listError.message}` };
    }
    if (!listed?.length) return { removed: 0 };
    const paths = listed
      .filter((item) => Boolean(item.name) && item.name !== '.emptyFolderPlaceholder')
      .map((item) => `${folderPath}/${item.name}`);
    if (!paths.length) return { removed: 0 };
    const { error: rmError } = await adminClient.storage.from(bucket).remove(paths);
    if (rmError) {
      return { removed: 0, warning: `${bucket}/${folderPath}: ${rmError.message}` };
    }
    return { removed: paths.length };
  } catch (err) {
    return {
      removed: 0,
      warning: `${bucket}/${folderPath}: ${err instanceof Error ? err.message : 'cleanup failed'}`,
    };
  }
}

async function removePathsIfPresent(
  adminClient: NonNullable<ReturnType<typeof getAdminClient>>,
  bucket: string,
  paths: string[],
): Promise<{ removed: number; warning?: string }> {
  const unique = Array.from(new Set(paths.map((p) => p.trim()).filter(Boolean)));
  if (!unique.length) return { removed: 0 };
  try {
    const { error } = await adminClient.storage.from(bucket).remove(unique);
    if (error) {
      if (/not found/i.test(error.message)) return { removed: 0 };
      return { removed: 0, warning: `${bucket}: ${error.message}` };
    }
    return { removed: unique.length };
  } catch (err) {
    return {
      removed: 0,
      warning: `${bucket}: ${err instanceof Error ? err.message : 'remove failed'}`,
    };
  }
}

export async function getAuthoritativeUserEmail(userId: string): Promise<string | null> {
  const adminClient = getAdminClient();
  if (adminClient) {
    const { data, error } = await adminClient.auth.admin.getUserById(userId);
    if (!error && data?.user?.email) {
      return data.user.email.trim();
    }
  }
  const privRes = await supabaseRestRequest<{ email: string }[]>(
    `/student_private_details?user_id=eq.${encodeURIComponent(userId)}&select=email&limit=1`,
    { useServiceRole: true },
  );
  return privRes.data?.[0]?.email?.trim() ?? null;
}

export async function getUserDeletionImpact(userId: string): Promise<UserDeletionImpact> {
  const [
    resourcesRes,
    discussionsRes,
    commentsRes,
    ownedTeamsRes,
    ownedProjectsRes,
    shreeRes,
    repsRes,
    verifRes,
  ] = await Promise.all([
    supabaseRestRequest<{ id: string; status: string }[]>(
      `/resources?uploader_id=eq.${encodeURIComponent(userId)}&select=id,status&limit=500`,
      { useServiceRole: true },
    ),
    supabaseRestRequest<{ id: string }[]>(
      `/discussions?author_id=eq.${encodeURIComponent(userId)}&select=id&limit=500`,
      { useServiceRole: true },
    ),
    supabaseRestRequest<{ id: string }[]>(
      `/comments?author_id=eq.${encodeURIComponent(userId)}&select=id&limit=500`,
      { useServiceRole: true },
    ),
    supabaseRestRequest<{ id: string }[]>(
      `/teams?owner_id=eq.${encodeURIComponent(userId)}&select=id&limit=200`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<{ id: string }[]>(
      `/projects?owner_id=eq.${encodeURIComponent(userId)}&select=id&limit=200`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<{ id: string }[]>(
      `/shree_conversations?user_id=eq.${encodeURIComponent(userId)}&select=id&limit=500`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<{ id: string }[]>(
      `/college_representatives?user_id=eq.${encodeURIComponent(userId)}&is_active=eq.true&select=id&limit=5`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<{ id: string }[]>(
      `/verification_requests?user_id=eq.${encodeURIComponent(userId)}&select=id&limit=20`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
  ]);

  const resList = resourcesRes.data ?? [];
  const approvedResourcesToPreserve = resList.filter((r) => r.status === 'approved').length;
  const unapprovedResourcesToDelete = resList.length - approvedResourcesToPreserve;

  return {
    approvedResourcesToPreserve,
    unapprovedResourcesToDelete,
    discussionsToDelete: discussionsRes.data?.length ?? 0,
    commentsToDelete: commentsRes.data?.length ?? 0,
    ownedTeamsToDelete: ownedTeamsRes.data?.length ?? 0,
    ownedProjectsToDelete: ownedProjectsRes.data?.length ?? 0,
    shreeConversationsToDelete: shreeRes.data?.length ?? 0,
    verificationDocsToDelete: verifRes.data?.length ?? 0,
    isActiveCollegeRep: (repsRes.data?.length ?? 0) > 0,
  };
}

export type PermanentDeleteResult =
  | {
      ok: true;
      summary: {
        deletedUserId: string;
        deletedRole: UserRole;
        hadActiveCollegeRep: boolean;
        preservedApprovedResources: number;
        removedUnapprovedResources: number;
        ownedTeamsRemoved: number;
        ownedProjectsRemoved: number;
        deletedStorageObjects: number;
        storageWarnings: string[];
      };
    }
  | {
      ok: false;
      status: number;
      code: string;
      error: string;
    };

export async function permanentlyDeleteUserAccount(input: {
  targetUserId: string;
  actorId: string;
  actorRole: UserRole;
  confirmEmail: string;
  reason: string;
  confirmPermanent: boolean;
  confirmPrivilegedAccount: boolean;
  ipHash: string;
  userAgent: string;
}): Promise<PermanentDeleteResult> {
  if (!isSupabaseAdminConfigured()) {
    return {
      ok: false,
      status: 503,
      code: 'ADMIN_CONFIG_MISSING',
      error: 'Server admin credentials are not configured.',
    };
  }

  const adminClient = getAdminClient();
  if (!adminClient) {
    return {
      ok: false,
      status: 503,
      code: 'ADMIN_CLIENT_UNAVAILABLE',
      error: 'Supabase Admin Auth client could not be initialized.',
    };
  }

  // 1. Self-deletion safeguard
  if (input.targetUserId === input.actorId) {
    return {
      ok: false,
      status: 400,
      code: 'SELF_DELETION_BLOCKED',
      error: 'You cannot permanently delete your own administrator account.',
    };
  }

  if (!input.confirmPermanent) {
    return {
      ok: false,
      status: 400,
      code: 'CONFIRMATION_REQUIRED',
      error: 'Explicitly confirm that permanent account deletion is irreversible.',
    };
  }

  if (input.reason.trim().length < 5) {
    return {
      ok: false,
      status: 400,
      code: 'REASON_REQUIRED',
      error: 'Provide an audit reason of at least 5 characters.',
    };
  }

  // 2. Load target profile & authoritative Auth user
  const profileRes = await supabaseRestRequest<
    {
      id: string;
      role: UserRole;
      is_suspended: boolean;
      college_id: string | null;
      branch_id: string | null;
    }[]
  >(
    `/profiles?id=eq.${encodeURIComponent(input.targetUserId)}&select=id,role,is_suspended,college_id,branch_id&limit=1`,
    { useServiceRole: true },
  );
  const profile = profileRes.data?.[0];

  const { data: authUserLookup, error: authLookupErr } = await adminClient.auth.admin.getUserById(
    input.targetUserId,
  );
  const authUser = authLookupErr ? null : authUserLookup?.user ?? null;

  if (!profile && !authUser) {
    return {
      ok: false,
      status: 404,
      code: 'USER_NOT_FOUND',
      error: 'Target user account was not found.',
    };
  }

  const targetRole: UserRole = profile?.role ?? 'student';
  const isPrivilegedTarget = targetRole === 'admin' || targetRole === 'super_admin';

  // 3. Privileged account authorization & last Super Admin protection
  if (isPrivilegedTarget && !isSuperAdminRole(input.actorRole)) {
    return {
      ok: false,
      status: 403,
      code: 'SUPER_ADMIN_REQUIRED',
      error: 'Only a Super Admin is authorized to permanently delete an Admin or Super Admin account.',
    };
  }

  if (isPrivilegedTarget && !input.confirmPrivilegedAccount) {
    return {
      ok: false,
      status: 400,
      code: 'PRIVILEGED_CONFIRMATION_REQUIRED',
      error: 'Additional confirmation is required to delete a privileged administrator account.',
    };
  }

  if (targetRole === 'super_admin') {
    const activeSuperAdminsRes = await supabaseRestRequest<{ id: string }[]>(
      '/profiles?role=eq.super_admin&is_suspended=eq.false&select=id',
      { useServiceRole: true },
    );
    const activeCount = activeSuperAdminsRes.data?.length ?? 0;
    const isTargetActive = profile ? !profile.is_suspended : false;
    if (activeCount <= 1 && isTargetActive) {
      return {
        ok: false,
        status: 409,
        code: 'LAST_SUPER_ADMIN_PROTECTED',
        error: 'Cannot delete the last active Super Admin account on the platform.',
      };
    }
  }

  // 4. Exact email confirmation check against authoritative email
  const privRes = await supabaseRestRequest<{ email: string }[]>(
    `/student_private_details?user_id=eq.${encodeURIComponent(input.targetUserId)}&select=email&limit=1`,
    { useServiceRole: true },
  );
  const authoritativeEmail = (authUser?.email || privRes.data?.[0]?.email || '').trim().toLowerCase();
  if (!authoritativeEmail) {
    return {
      ok: false,
      status: 409,
      code: 'TARGET_EMAIL_UNAVAILABLE',
      error: 'Could not verify the target account registered email for confirmation.',
    };
  }
  if (input.confirmEmail.trim().toLowerCase() !== authoritativeEmail) {
    return {
      ok: false,
      status: 400,
      code: 'EMAIL_CONFIRMATION_MISMATCH',
      error: 'Confirmation email does not match the selected account email.',
    };
  }

  // 5. Inspect dependencies & gather file paths before modifying data
  const [resourcesRes, ownedTeamsRes, ownedProjectsRes, verifRes, repRes] = await Promise.all([
    supabaseRestRequest<
      { id: string; status: string; file_path: string; cover_image_path: string | null }[]
    >(
      `/resources?uploader_id=eq.${encodeURIComponent(input.targetUserId)}&select=id,status,file_path,cover_image_path&limit=1000`,
      { useServiceRole: true },
    ),
    supabaseRestRequest<{ id: string }[]>(
      `/teams?owner_id=eq.${encodeURIComponent(input.targetUserId)}&select=id&limit=200`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<
      {
        id: string;
        thumbnail_path: string | null;
        screenshot_paths: string[] | null;
        demo_video_path: string | null;
      }[]
    >(
      `/projects?owner_id=eq.${encodeURIComponent(input.targetUserId)}&select=id,thumbnail_path,screenshot_paths,demo_video_path&limit=200`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<{ id: string; document_path: string | null }[]>(
      `/verification_requests?user_id=eq.${encodeURIComponent(input.targetUserId)}&select=id,document_path&limit=50`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<{ id: string }[]>(
      `/college_representatives?user_id=eq.${encodeURIComponent(input.targetUserId)}&is_active=eq.true&select=id&limit=5`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
  ]);

  const userResources = resourcesRes.data ?? [];
  const approvedResources = userResources.filter((r) => r.status === 'approved');
  const unapprovedResources = userResources.filter((r) => r.status !== 'approved');
  const ownedTeamIds = (ownedTeamsRes.data ?? []).map((t) => t.id);
  const ownedProjects = ownedProjectsRes.data ?? [];
  const hadActiveCollegeRep = (repRes.data?.length ?? 0) > 0;

  // Gather team_files paths belonging to owned teams or uploaded by this user
  const teamFilePaths: string[] = [];
  const userUploadedTeamFiles = await supabaseRestRequest<{ file_path: string }[]>(
    `/team_files?uploader_id=eq.${encodeURIComponent(input.targetUserId)}&select=file_path&limit=500`,
    { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
  );
  for (const tf of userUploadedTeamFiles.data ?? []) {
    if (tf.file_path) teamFilePaths.push(tf.file_path);
  }
  if (ownedTeamIds.length > 0) {
    const ownedTeamFiles = await supabaseRestRequest<{ file_path: string }[]>(
      `/team_files?team_id=in.(${ownedTeamIds.map((tid) => encodeURIComponent(tid)).join(',')})&select=file_path&limit=500`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    );
    for (const tf of ownedTeamFiles.data ?? []) {
      if (tf.file_path) teamFilePaths.push(tf.file_path);
    }
  }

  const projectMediaPaths: string[] = [];
  for (const proj of ownedProjects) {
    if (proj.thumbnail_path) projectMediaPaths.push(proj.thumbnail_path);
    if (proj.demo_video_path) projectMediaPaths.push(proj.demo_video_path);
    if (Array.isArray(proj.screenshot_paths)) {
      for (const sp of proj.screenshot_paths) {
        if (sp) projectMediaPaths.push(sp);
      }
    }
  }

  const verificationDocPaths = (verifRes.data ?? [])
    .map((v) => v.document_path)
    .filter((p): p is string => Boolean(p));

  const candidateResourcePaths = Array.from(
    new Set(
      unapprovedResources
        .flatMap((r) => [r.file_path, r.cover_image_path ?? ''])
        .filter(Boolean),
    ),
  );

  // 6. Preserve shared approved educational resources anonymously BEFORE user removal
  if (approvedResources.length > 0) {
    const anonymizeRes = await supabaseRestRequest<{ id: string }[]>(
      `/resources?uploader_id=eq.${encodeURIComponent(input.targetUserId)}&status=eq.approved&select=id`,
      {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=representation',
        body: {
          uploader_id: null,
          show_identity: false,
          requested_show_identity: false,
        },
      },
    );
    if (anonymizeRes.error) {
      return {
        ok: false,
        status: 500,
        code: 'RESOURCE_PRESERVATION_FAILED',
        error: `Could not anonymize shared approved resources before deletion: ${anonymizeRes.error}`,
      };
    }

    const stillLinkedApproved = await supabaseRestRequest<{ id: string }[]>(
      `/resources?uploader_id=eq.${encodeURIComponent(input.targetUserId)}&status=eq.approved&select=id&limit=1`,
      { useServiceRole: true },
    );
    if (stillLinkedApproved.error || (stillLinkedApproved.data?.length ?? 0) > 0) {
      return {
        ok: false,
        status: 500,
        code: 'RESOURCE_PRESERVATION_VERIFY_FAILED',
        error: 'Approved resources could not be detached from the target account. Deletion aborted safely.',
      };
    }
  }

  // 7. Delete unapproved/rejected resource records explicitly
  if (unapprovedResources.length > 0) {
    const delUnapprovedRes = await supabaseRestRequest(
      `/resources?uploader_id=eq.${encodeURIComponent(input.targetUserId)}&status=neq.approved`,
      {
        method: 'DELETE',
        useServiceRole: true,
        prefer: 'return=minimal',
      },
    );
    if (delUnapprovedRes.error) {
      return {
        ok: false,
        status: 500,
        code: 'UNAPPROVED_RESOURCE_DELETE_FAILED',
        error: `Could not remove unapproved resources: ${delUnapprovedRes.error}`,
      };
    }
  }

  // 8. Delete Auth account (cascades to public.profiles and all dependent personal records)
  //    or delete profile directly if Auth account was already absent.
  if (authUser) {
    const { error: deleteAuthErr } = await adminClient.auth.admin.deleteUser(input.targetUserId);
    if (deleteAuthErr) {
      return {
        ok: false,
        status: 500,
        code: 'AUTH_DELETE_FAILED',
        error: `Supabase Auth deletion failed: ${deleteAuthErr.message}`,
      };
    }
  } else if (profile) {
    const delProfileRes = await supabaseRestRequest(
      `/profiles?id=eq.${encodeURIComponent(input.targetUserId)}`,
      {
        method: 'DELETE',
        useServiceRole: true,
        prefer: 'return=minimal',
      },
    );
    if (delProfileRes.error) {
      return {
        ok: false,
        status: 500,
        code: 'PROFILE_DELETE_FAILED',
        error: `Profile deletion failed: ${delProfileRes.error}`,
      };
    }
  }

  // 9. Verify the account is completely inaccessible in both Auth and public.profiles
  const [postAuthCheck, postProfileCheck] = await Promise.all([
    adminClient.auth.admin.getUserById(input.targetUserId),
    supabaseRestRequest<{ id: string }[]>(
      `/profiles?id=eq.${encodeURIComponent(input.targetUserId)}&select=id&limit=1`,
      { useServiceRole: true },
    ),
  ]);

  if (!postAuthCheck.error && postAuthCheck.data?.user) {
    return {
      ok: false,
      status: 500,
      code: 'DELETION_VERIFICATION_FAILED',
      error: 'Verification check failed: Auth account still exists after deletion.',
    };
  }
  if ((postProfileCheck.data?.length ?? 0) > 0) {
    return {
      ok: false,
      status: 500,
      code: 'DELETION_VERIFICATION_FAILED',
      error: 'Verification check failed: Profile row still exists after deletion.',
    };
  }

  // 10. Clean up personal & unreferenced Storage objects ONLY after verified DB/Auth deletion
  let deletedStorageObjects = 0;
  const storageWarnings: string[] = [];

  const [avatarClean, networkAvatarClean, verifClean, teamMediaClean] = await Promise.all([
    listAndRemoveFolder(adminClient, AVATARS_BUCKET, input.targetUserId),
    listAndRemoveFolder(adminClient, NETWORK_MEDIA_BUCKET, `avatars/${input.targetUserId}`),
    removePathsIfPresent(adminClient, VERIFICATION_DOCS_BUCKET, verificationDocPaths),
    removePathsIfPresent(adminClient, TEAMS_MEDIA_BUCKET, [...teamFilePaths, ...projectMediaPaths]),
  ]);

  for (const res of [avatarClean, networkAvatarClean, verifClean, teamMediaClean]) {
    deletedStorageObjects += res.removed;
    if (res.warning) storageWarnings.push(res.warning);
  }

  // Delete unapproved resource files ONLY if no remaining resource row references them
  const unreferencedResourcePaths: string[] = [];
  for (const candidatePath of candidateResourcePaths) {
    const refCheck = await supabaseRestRequest<{ id: string }[]>(
      `/resources?or=(file_path.eq.${encodeURIComponent(candidatePath)},cover_image_path.eq.${encodeURIComponent(candidatePath)})&select=id&limit=1`,
      { useServiceRole: true },
    );
    if (!refCheck.error && (refCheck.data?.length ?? 0) === 0) {
      unreferencedResourcePaths.push(candidatePath);
    }
  }
  const resourceFileClean = await removePathsIfPresent(
    adminClient,
    RESOURCES_BUCKET,
    unreferencedResourcePaths,
  );
  deletedStorageObjects += resourceFileClean.removed;
  if (resourceFileClean.warning) storageWarnings.push(resourceFileClean.warning);

  // 11. Privacy-safe immutable audit trail (stores ZERO deleted user PII such as email or name)
  const requestId = crypto.randomUUID();
  await Promise.allSettled([
    recordAdminAuditLog({
      actorId: input.actorId,
      action: 'user.permanently_deleted',
      targetTable: 'profiles',
      targetId: input.targetUserId,
      reason: input.reason.trim(),
      requestId,
      previousValue: {
        role: targetRole,
        hadActiveCollegeRep,
        collegeId: profile?.college_id ?? null,
        branchId: profile?.branch_id ?? null,
      },
      newValue: {
        deleted: true,
        preservedApprovedResources: approvedResources.length,
        removedUnapprovedResources: unapprovedResources.length,
      },
      metadata: {
        deletedRole: targetRole,
        hadActiveCollegeRep,
        preservedApprovedResources: approvedResources.length,
        removedUnapprovedResources: unapprovedResources.length,
        ownedTeamsRemoved: ownedTeamIds.length,
        ownedProjectsRemoved: ownedProjects.length,
        deletedStorageObjects,
        storageWarningsCount: storageWarnings.length,
      },
    }),
    recordSecurityEvent({
      eventType: 'account_permanently_deleted',
      severity: isPrivilegedTarget ? 'high' : 'medium',
      actorUserId: input.actorId,
      ipHash: input.ipHash,
      userAgent: input.userAgent,
      targetPath: `/admin/students/${input.targetUserId}`,
      summary: `Administrator permanently deleted a ${targetRole.replace('_', ' ')} account (${approvedResources.length} shared resources anonymized and retained).`,
      metadata: {
        deletedUserId: input.targetUserId,
        deletedRole: targetRole,
        hadActiveCollegeRep,
        preservedApprovedResources: approvedResources.length,
        removedUnapprovedResources: unapprovedResources.length,
        deletedStorageObjects,
      },
    }),
  ]);

  return {
    ok: true,
    summary: {
      deletedUserId: input.targetUserId,
      deletedRole: targetRole,
      hadActiveCollegeRep,
      preservedApprovedResources: approvedResources.length,
      removedUnapprovedResources: unapprovedResources.length,
      ownedTeamsRemoved: ownedTeamIds.length,
      ownedProjectsRemoved: ownedProjects.length,
      deletedStorageObjects,
      storageWarnings,
    },
  };
}
