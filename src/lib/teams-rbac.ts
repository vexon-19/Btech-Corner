import type { TeamRole } from '@/types/teams';

export const TEAM_ROLE_LABELS: Record<TeamRole, string> = {
  owner: 'Owner',
  co_leader: 'Co-leader',
  member: 'Member',
  viewer: 'Viewer',
};

export interface TeamPermissions {
  canViewWorkspace: boolean;
  canUpdateSettings: boolean;
  canDeleteTeam: boolean;
  canManageRoles: boolean;
  canManageJoinRequests: boolean;
  canManageInvitations: boolean;
  canUpdateProgress: boolean;
  canCreateTask: boolean;
  canEditAnyTask: boolean;
  canPostAnnouncement: boolean;
  canPinAnnouncement: boolean;
  canPostDiscussion: boolean;
  canUploadFile: boolean;
  canManageTeamProject: boolean;
}

export function getTeamPermissions(
  role: TeamRole | null | undefined,
  options: { isPlatformAdmin?: boolean } = {},
): TeamPermissions {
  if (options.isPlatformAdmin) {
    return {
      canViewWorkspace: true,
      canUpdateSettings: true,
      canDeleteTeam: true,
      canManageRoles: true,
      canManageJoinRequests: true,
      canManageInvitations: true,
      canUpdateProgress: true,
      canCreateTask: true,
      canEditAnyTask: true,
      canPostAnnouncement: true,
      canPinAnnouncement: true,
      canPostDiscussion: true,
      canUploadFile: true,
      canManageTeamProject: true,
    };
  }

  switch (role) {
    case 'owner':
      return {
        canViewWorkspace: true,
        canUpdateSettings: true,
        canDeleteTeam: true,
        canManageRoles: true,
        canManageJoinRequests: true,
        canManageInvitations: true,
        canUpdateProgress: true,
        canCreateTask: true,
        canEditAnyTask: true,
        canPostAnnouncement: true,
        canPinAnnouncement: true,
        canPostDiscussion: true,
        canUploadFile: true,
        canManageTeamProject: true,
      };
    case 'co_leader':
      return {
        canViewWorkspace: true,
        canUpdateSettings: true,
        canDeleteTeam: false,
        canManageRoles: true,
        canManageJoinRequests: true,
        canManageInvitations: true,
        canUpdateProgress: true,
        canCreateTask: true,
        canEditAnyTask: true,
        canPostAnnouncement: true,
        canPinAnnouncement: true,
        canPostDiscussion: true,
        canUploadFile: true,
        canManageTeamProject: true,
      };
    case 'member':
      return {
        canViewWorkspace: true,
        canUpdateSettings: false,
        canDeleteTeam: false,
        canManageRoles: false,
        canManageJoinRequests: false,
        canManageInvitations: false,
        canUpdateProgress: false,
        canCreateTask: true,
        canEditAnyTask: false,
        canPostAnnouncement: false,
        canPinAnnouncement: false,
        canPostDiscussion: true,
        canUploadFile: true,
        canManageTeamProject: false,
      };
    case 'viewer':
      return {
        canViewWorkspace: true,
        canUpdateSettings: false,
        canDeleteTeam: false,
        canManageRoles: false,
        canManageJoinRequests: false,
        canManageInvitations: false,
        canUpdateProgress: false,
        canCreateTask: false,
        canEditAnyTask: false,
        canPostAnnouncement: false,
        canPinAnnouncement: false,
        canPostDiscussion: false,
        canUploadFile: false,
        canManageTeamProject: false,
      };
    default:
      return {
        canViewWorkspace: false,
        canUpdateSettings: false,
        canDeleteTeam: false,
        canManageRoles: false,
        canManageJoinRequests: false,
        canManageInvitations: false,
        canUpdateProgress: false,
        canCreateTask: false,
        canEditAnyTask: false,
        canPostAnnouncement: false,
        canPinAnnouncement: false,
        canPostDiscussion: false,
        canUploadFile: false,
        canManageTeamProject: false,
      };
  }
}

export function canAssignTargetRole(params: {
  actorRole: TeamRole | null | undefined;
  targetCurrentRole: TeamRole;
  nextRole: TeamRole;
  isPlatformAdmin?: boolean;
}): boolean {
  if (params.isPlatformAdmin) return params.nextRole !== 'owner';
  if (!params.actorRole) return false;
  if (params.targetCurrentRole === 'owner' || params.nextRole === 'owner') {
    return false;
  }
  if (params.actorRole === 'owner') {
    return ['co_leader', 'member', 'viewer'].includes(params.nextRole);
  }
  if (params.actorRole === 'co_leader') {
    return params.targetCurrentRole !== 'co_leader' && ['member', 'viewer'].includes(params.nextRole);
  }
  return false;
}
