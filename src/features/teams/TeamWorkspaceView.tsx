'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  CheckSquare,
  Copy,
  Download,
  FileText,
  FolderUp,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Megaphone,
  MessageSquare,
  Pin,
  Plus,
  RefreshCw,
  Reply,
  Rocket,
  Send,
  Settings,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import { LiquidButton, LiquidLinkButton } from '@/components/ui/LiquidButton';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { ProjectCard } from '@/features/teams/ProjectCard';
import { isAdminRole } from '@/lib/roles';
import { buildTeamsMediaUrl } from '@/lib/teams-media-url';
import {
  TEAM_ROLE_LABELS,
  canAssignTargetRole,
  getTeamPermissions,
} from '@/lib/teams-rbac';
import { PROJECT_CATEGORIES } from '@/lib/validations/teams';
import { cn } from '@/lib/utils';
import type { AuthenticatedContext } from '@/types/auth';
import type {
  TeamRole,
  TeamTaskPriority,
  TeamTaskStatus,
  TeamWorkspaceDetail,
} from '@/types/teams';

type WorkspaceTab =
  | 'overview'
  | 'tasks'
  | 'members'
  | 'announcements'
  | 'discussion'
  | 'files'
  | 'activity'
  | 'settings';

function formatBytesShort(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function TeamWorkspaceView({
  initialDetail,
  authContext,
  initialTab,
}: {
  initialDetail: TeamWorkspaceDetail;
  authContext: AuthenticatedContext | null;
  initialTab: WorkspaceTab;
}) {
  const router = useRouter();
  const [detail, setDetail] = useState<TeamWorkspaceDetail>(initialDetail);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(initialTab);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isPlatformAdmin = Boolean(authContext && isAdminRole(authContext.profile.role));
  const permissions = getTeamPermissions(detail.team.viewerRole, { isPlatformAdmin });
  const isMember = Boolean(detail.team.viewerRole || isPlatformAdmin);

  // Progress editor
  const [progressDraft, setProgressDraft] = useState(detail.team.projectProgress);
  const [progressBusy, setProgressBusy] = useState(false);

  // Task form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskPriority, setTaskPriority] = useState<TeamTaskPriority>('medium');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [taskDue, setTaskDue] = useState('');
  const [taskFilter, setTaskFilter] = useState<'all' | TeamTaskStatus>('all');
  const [taskBusy, setTaskBusy] = useState(false);

  // Announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPinned, setAnnPinned] = useState(false);
  const [annBusy, setAnnBusy] = useState(false);

  // Discussion form
  const [discBody, setDiscBody] = useState('');
  const [discReplyId, setDiscReplyId] = useState<string | null>(null);
  const [discBusy, setDiscBusy] = useState(false);

  // File upload form
  const [sharedFile, setSharedFile] = useState<File | null>(null);
  const [fileNotes, setFileNotes] = useState('');
  const [fileBusy, setFileBusy] = useState(false);

  // Settings form
  const [setTeamName, setSetTeamName] = useState(detail.team.name);
  const [setProjectTitle, setSetProjectTitle] = useState(detail.team.projectTitle);
  const [setCategory, setSetCategory] = useState(detail.team.projectCategory);
  const [setDesc, setSetDesc] = useState(detail.team.description);
  const [setSkills, setSetSkills] = useState(detail.team.requiredSkills.join(', '));
  const [setVisibility, setSetVisibility] = useState(detail.team.visibility);
  const [setJoinMode, setSetJoinMode] = useState(detail.team.joinMode);
  const [setAllowReq, setSetAllowReq] = useState(detail.team.allowJoinRequests);
  const [setMaxMembers, setSetMaxMembers] = useState(detail.team.maxMembers);
  const [settingsBusy, setSettingsBusy] = useState(false);

  // Delete / leave confirmation
  const [confirmDeleteTeam, setConfirmDeleteTeam] = useState(false);
  const [deleteTeamBusy, setDeleteTeamBusy] = useState(false);
  const [joinBusy, setJoinBusy] = useState(false);

  const logoUrl = buildTeamsMediaUrl(detail.team.logoPath);
  const pendingRequests = detail.joinRequests.filter((r) => r.status === 'pending');

  const refreshWorkspace = async () => {
    const res = await fetch(`/api/teams/${detail.team.id}`, { cache: 'no-store' });
    if (res.ok) {
      const fresh = (await res.json()) as TeamWorkspaceDetail;
      setDetail(fresh);
      setProgressDraft(fresh.team.projectProgress);
    }
  };

  const copyText = async (val: string, label: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setToast({ type: 'ok', text: `${label} copied to clipboard.` });
    } catch {
      setToast({ type: 'err', text: `Could not copy ${label.toLowerCase()}.` });
    }
  };

  const handleJoinPublicTeam = async () => {
    if (!authContext) {
      router.push(`/login?next=/teams/${detail.team.id}`);
      return;
    }
    setJoinBusy(true);
    try {
      const res = await fetch('/api/teams/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teamId: detail.team.id,
          teamUsername: detail.team.username,
          method: 'search',
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        joinedDirectly?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !json.success) {
        setToast({ type: 'err', text: json.error || 'Could not join team.' });
        return;
      }
      setToast({ type: 'ok', text: json.message || 'Done!' });
      await refreshWorkspace();
      router.refresh();
    } finally {
      setJoinBusy(false);
    }
  };

  const handleSaveProgress = async () => {
    setProgressBusy(true);
    try {
      const res = await fetch(`/api/teams/${detail.team.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectProgress: progressDraft }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        setToast({ type: 'err', text: json.error || 'Failed to update progress.' });
        return;
      }
      await refreshWorkspace();
      setToast({ type: 'ok', text: `Project progress updated to ${progressDraft}%.` });
    } finally {
      setProgressBusy(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    setTaskBusy(true);
    try {
      const res = await fetch(`/api/teams/${detail.team.id}/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: taskTitle.trim(),
          description: taskDesc.trim(),
          priority: taskPriority,
          assigneeId: taskAssignee || null,
          dueDate: taskDue || null,
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        setToast({ type: 'err', text: json.error || 'Could not create task.' });
        return;
      }
      setTaskTitle('');
      setTaskDesc('');
      setTaskDue('');
      await refreshWorkspace();
      setToast({ type: 'ok', text: 'Task created!' });
    } finally {
      setTaskBusy(false);
    }
  };

  const handleUpdateTaskStatus = async (taskId: string, status: TeamTaskStatus) => {
    const res = await fetch(`/api/teams/${detail.team.id}/tasks`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskId, status }),
    });
    const json = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !json.success) {
      setToast({ type: 'err', text: json.error || 'Could not update task.' });
      return;
    }
    await refreshWorkspace();
  };

  const handleDeleteTask = async (taskId: string) => {
    const res = await fetch(
      `/api/teams/${detail.team.id}/tasks?taskId=${encodeURIComponent(taskId)}`,
      { method: 'DELETE' },
    );
    if (res.ok) await refreshWorkspace();
  };

  const handleReviewRequest = async (
    requestId: string,
    action: 'approve_request' | 'reject_request',
    assignedRole: 'member' | 'viewer' = 'member',
  ) => {
    const res = await fetch(`/api/teams/${detail.team.id}/members`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId, action, assignedRole }),
    });
    const json = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !json.success) {
      setToast({ type: 'err', text: json.error || 'Could not process join request.' });
      return;
    }
    await refreshWorkspace();
    setToast({
      type: 'ok',
      text: action === 'approve_request' ? 'Member accepted into team!' : 'Request rejected.',
    });
  };

  const handleRoleChange = async (userId: string, role: TeamRole) => {
    const res = await fetch(`/api/teams/${detail.team.id}/members`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update_role', userId, role }),
    });
    const json = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !json.success) {
      setToast({ type: 'err', text: json.error || 'Could not update member role.' });
      return;
    }
    await refreshWorkspace();
    setToast({ type: 'ok', text: `Role updated to ${TEAM_ROLE_LABELS[role]}.` });
  };

  const handleRemoveOrLeaveMember = async (targetUserId?: string) => {
    const q = targetUserId ? `?userId=${encodeURIComponent(targetUserId)}` : '';
    const res = await fetch(`/api/teams/${detail.team.id}/members${q}`, { method: 'DELETE' });
    const json = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !json.success) {
      setToast({ type: 'err', text: json.error || 'Action failed.' });
      return;
    }
    if (!targetUserId || targetUserId === authContext?.userId) {
      router.push('/teams?section=my-teams');
      router.refresh();
      return;
    }
    await refreshWorkspace();
    setToast({ type: 'ok', text: 'Member removed from team.' });
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) return;
    setAnnBusy(true);
    try {
      const res = await fetch(`/api/teams/${detail.team.id}/announcements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: annTitle.trim(), body: annBody.trim(), isPinned: annPinned }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        setToast({ type: 'err', text: json.error || 'Could not post announcement.' });
        return;
      }
      setAnnTitle('');
      setAnnBody('');
      setAnnPinned(false);
      await refreshWorkspace();
      setToast({ type: 'ok', text: 'Announcement posted to team!' });
    } finally {
      setAnnBusy(false);
    }
  };

  const handlePostDiscussion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!discBody.trim()) return;
    setDiscBusy(true);
    try {
      const res = await fetch(`/api/teams/${detail.team.id}/discussions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: discBody.trim(), parentId: discReplyId }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        setToast({ type: 'err', text: json.error || 'Could not send message.' });
        return;
      }
      setDiscBody('');
      setDiscReplyId(null);
      await refreshWorkspace();
    } finally {
      setDiscBusy(false);
    }
  };

  const handleUploadFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sharedFile) return;
    setFileBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', sharedFile);
      fd.append('notes', fileNotes);
      const res = await fetch(`/api/teams/${detail.team.id}/files`, { method: 'POST', body: fd });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        setToast({ type: 'err', text: json.error || 'File upload failed.' });
        return;
      }
      setSharedFile(null);
      setFileNotes('');
      await refreshWorkspace();
      setToast({ type: 'ok', text: 'File uploaded to shared team drive!' });
    } finally {
      setFileBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsBusy(true);
    try {
      const res = await fetch(`/api/teams/${detail.team.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: setTeamName,
          projectTitle: setProjectTitle,
          projectCategory: setCategory,
          description: setDesc,
          requiredSkills: setSkills,
          visibility: setVisibility,
          joinMode: setJoinMode,
          allowJoinRequests: setAllowReq,
          maxMembers: setMaxMembers,
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        setToast({ type: 'err', text: json.error || 'Could not save team settings.' });
        return;
      }
      await refreshWorkspace();
      setToast({ type: 'ok', text: 'Team settings saved!' });
    } finally {
      setSettingsBusy(false);
    }
  };

  const handleRotateInviteCode = async () => {
    const res = await fetch(`/api/teams/${detail.team.id}/invitations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'rotate_primary' }),
    });
    const json = (await res.json()) as { success?: boolean; code?: string; error?: string };
    if (!res.ok || !json.success) {
      setToast({ type: 'err', text: json.error || 'Could not rotate invite code.' });
      return;
    }
    await refreshWorkspace();
    setToast({ type: 'ok', text: `New invite code generated: ${json.code}` });
  };

  const handleDeleteTeam = async () => {
    setDeleteTeamBusy(true);
    try {
      const res = await fetch(`/api/teams/${detail.team.id}`, { method: 'DELETE' });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        setToast({ type: 'err', text: json.error || 'Could not delete team.' });
        return;
      }
      router.push('/teams');
      router.refresh();
    } finally {
      setDeleteTeamBusy(false);
    }
  };

  const filteredTasks = useMemo(
    () =>
      detail.tasks.filter((t) => (taskFilter === 'all' ? true : t.status === taskFilter)),
    [detail.tasks, taskFilter],
  );

  const visibleTabs: {
    id: WorkspaceTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = isMember
    ? [
        { id: 'overview', label: 'Overview', icon: Rocket },
        { id: 'tasks', label: 'Tasks', icon: CheckSquare, badge: detail.tasks.length },
        {
          id: 'members',
          label: 'Members & Requests',
          icon: Users,
          badge: pendingRequests.length || undefined,
        },
        { id: 'announcements', label: 'Announcements', icon: Megaphone },
        { id: 'discussion', label: 'Discussion', icon: MessageSquare },
        { id: 'files', label: 'Files', icon: FolderUp },
        { id: 'activity', label: 'Activity', icon: Activity },
        ...(permissions.canUpdateSettings
          ? [{ id: 'settings' as const, label: 'Settings & Invites', icon: Settings }]
          : []),
      ]
    : [
        { id: 'overview', label: 'Team Overview', icon: Rocket },
        { id: 'members', label: 'Team Members', icon: Users },
      ];

  return (
    <div className="mx-auto max-w-[1380px] space-y-6 px-5 py-8 sm:px-8 lg:px-12 lg:py-10">
      <div>
        <Link
          href="/teams?section=my-teams"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--accent)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Teams &amp; Projects Hub</span>
        </Link>
      </div>

      {/* Team Hero Header */}
      <section className="liquid-panel p-6 sm:p-8 space-y-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          <div className="flex items-start gap-4">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt={detail.team.name}
                className="h-16 w-16 shrink-0 rounded-2xl border border-[var(--glass-stroke)] object-cover"
              />
            ) : (
              <UserAvatar name={detail.team.name} size="lg" className="rounded-2xl" />
            )}

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[var(--accent)]">
                  {detail.team.teamCode}
                </span>
                <span className="rounded-full border border-[var(--glass-stroke)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                  {detail.team.projectCategory}
                </span>
                {detail.team.visibility === 'private' && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
                    <Lock className="h-2.5 w-2.5" /> Private
                  </span>
                )}
                {detail.team.viewerRole && (
                  <span className="rounded-full bg-emerald-500/14 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-emerald-700 dark:text-emerald-300">
                    Role: {TEAM_ROLE_LABELS[detail.team.viewerRole]}
                  </span>
                )}
              </div>

              <h1 className="font-serif text-3xl font-medium text-[var(--text-primary)]">
                {detail.team.name}
              </h1>
              <p className="font-mono text-sm text-[var(--accent)]">{detail.team.username}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {detail.team.inviteCode && (
              <>
                <button
                  type="button"
                  onClick={() => copyText(detail.team.inviteCode!, 'Invitation Code')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 font-mono text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
                >
                  <KeyRound className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>{detail.team.inviteCode}</span>
                  <Copy className="h-3 w-3 text-[var(--text-muted)]" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      `${window.location.origin}/teams/join/${detail.team.inviteCode}`,
                      'Invite URL',
                    )
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 text-xs font-semibold text-[var(--accent)]"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>Copy Invite URL</span>
                </button>
              </>
            )}

            {!isMember && (
              detail.team.viewerHasPendingRequest ? (
                <span className="inline-flex h-9 items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/10 px-4 text-xs font-semibold text-amber-700 dark:text-amber-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Request Pending
                </span>
              ) : (
                <LiquidButton
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={joinBusy}
                  onClick={handleJoinPublicTeam}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>
                    {detail.team.joinMode === 'open' ? 'Join Team' : 'Request to Join'}
                  </span>
                </LiquidButton>
              )
            )}
          </div>
        </div>

        {/* Navigation Strip */}
        <div className="flex flex-nowrap gap-2 overflow-x-auto border-t border-[var(--glass-stroke)] pt-4 pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-semibold transition-all',
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.2 font-mono text-[10px] text-[var(--accent-foreground)]">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {toast && (
        <div
          role="status"
          className={cn(
            'flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-medium',
            toast.type === 'ok'
              ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
              : 'border-red-500/35 bg-red-500/12 text-red-700 dark:text-red-300',
          )}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* TAB: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <div className="liquid-panel p-6 space-y-4">
              <h2 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
                Building: {detail.team.projectTitle}
              </h2>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                {detail.team.description}
              </p>

              {/* Progress Tracker */}
              <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[var(--text-primary)]">Project Completion Progress</span>
                  <span className="font-mono text-[var(--accent)]">{progressDraft}%</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-[var(--glass-surface-strong)]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] transition-all"
                    style={{ width: `${progressDraft}%` }}
                  />
                </div>
                {permissions.canUpdateProgress && (
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={progressDraft}
                      onChange={(e) => setProgressDraft(Number(e.target.value))}
                      className="flex-1 accent-[var(--accent)]"
                    />
                    <LiquidButton
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={progressBusy}
                      onClick={handleSaveProgress}
                    >
                      {progressBusy ? 'Saving...' : 'Update Progress'}
                    </LiquidButton>
                  </div>
                )}
              </div>

              {detail.team.requiredSkills.length > 0 && (
                <div>
                  <p className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                    Required Stack &amp; Skills
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {detail.team.requiredSkills.map((sk) => (
                      <span
                        key={sk}
                        className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-xs text-[var(--accent)]"
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Linked Projects */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
                  Team Showcased Projects ({detail.projects.length})
                </h3>
                {permissions.canCreateTask && (
                  <LiquidLinkButton href="/teams?section=post" variant="secondary" size="sm">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Post Project Update</span>
                  </LiquidLinkButton>
                )}
              </div>

              {detail.projects.length === 0 ? (
                <p className="liquid-panel p-6 text-xs text-[var(--text-secondary)]">
                  No showcase projects linked to this team yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  {detail.projects.map((p) => (
                    <ProjectCard
                      key={p.id}
                      project={p}
                      isAuthenticated={Boolean(authContext)}
                      onToast={setToast}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Overview Sidebar */}
          <aside className="space-y-5 lg:col-span-4">
            <div className="liquid-panel p-5 space-y-3">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
                Workspace Summary
              </h3>
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[var(--text-secondary)]">Team Lead</dt>
                  <dd className="font-semibold text-[var(--text-primary)]">{detail.team.ownerName}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--text-secondary)]">Members</dt>
                  <dd className="font-mono text-[var(--text-primary)]">
                    {detail.team.memberCount} / {detail.team.maxMembers}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--text-secondary)]">Department</dt>
                  <dd className="text-[var(--text-primary)]">{detail.team.departmentName || 'General'}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--text-secondary)]">Joining Mode</dt>
                  <dd className="capitalize text-[var(--text-primary)]">
                    {detail.team.joinMode.replace('_', ' ')}
                  </dd>
                </div>
              </dl>
            </div>

            {isMember && detail.announcements.length > 0 && (
              <div className="liquid-panel p-5 space-y-3">
                <h3 className="flex items-center gap-1.5 font-serif text-lg font-medium text-[var(--text-primary)]">
                  <Megaphone className="h-4 w-4 text-[var(--accent)]" />
                  <span>Latest Announcements</span>
                </h3>
                {detail.announcements.slice(0, 3).map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-3"
                  >
                    <p className="text-xs font-semibold text-[var(--text-primary)]">{a.title}</p>
                    <p className="mt-1 line-clamp-2 text-[11px] text-[var(--text-secondary)]">
                      {a.body}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}

      {/* TAB: TASKS */}
      {activeTab === 'tasks' && isMember && (
        <div className="space-y-6">
          {permissions.canCreateTask && (
            <form onSubmit={handleCreateTask} className="liquid-panel p-5 space-y-4">
              <h2 className="font-serif text-xl font-medium text-[var(--text-primary)]">
                Add Sprint Task
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <input
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Task title (e.g., Implement OAuth callback)"
                  className="liquid-input h-10 px-3 text-xs sm:col-span-2"
                />
                <select
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value as TeamTaskPriority)}
                  className="liquid-input h-10 px-3 text-xs"
                >
                  <option value="low">Low Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="high">High Priority</option>
                  <option value="urgent">Urgent Priority</option>
                </select>
                <select
                  value={taskAssignee}
                  onChange={(e) => setTaskAssignee(e.target.value)}
                  className="liquid-input h-10 px-3 text-xs"
                >
                  <option value="">Unassigned</option>
                  {detail.members.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.fullName}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={taskDue}
                  onChange={(e) => setTaskDue(e.target.value)}
                  className="liquid-input h-10 px-3 text-xs"
                />
              </div>
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  placeholder="Optional acceptance criteria or notes..."
                  className="liquid-input h-10 flex-1 px-3 text-xs"
                />
                <LiquidButton type="submit" variant="primary" size="sm" disabled={taskBusy}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>{taskBusy ? 'Adding...' : 'Create Task'}</span>
                </LiquidButton>
              </div>
            </form>
          )}

          <div className="liquid-panel p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-medium text-[var(--text-primary)]">
                Task Board ({filteredTasks.length})
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'todo', 'in_progress', 'review', 'done'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setTaskFilter(s)}
                    className={cn(
                      'rounded-full border px-3 py-1 text-xs font-medium capitalize',
                      taskFilter === s
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--glass-stroke)] text-[var(--text-secondary)]',
                    )}
                  >
                    {s.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            {filteredTasks.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--text-secondary)]">
                No tasks in this column yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {filteredTasks.map((t) => {
                  const canEditThis =
                    permissions.canEditAnyTask ||
                    (permissions.canCreateTask &&
                      (t.assigneeId === authContext?.userId || t.createdBy === authContext?.userId));
                  return (
                    <div
                      key={t.id}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-[var(--text-primary)]">
                            {t.title}
                          </span>
                          <span className="rounded-full border border-[var(--glass-stroke)] px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--accent)]">
                            {t.priority}
                          </span>
                          {t.dueDate && (
                            <span className="font-mono text-[10px] text-[var(--text-muted)]">
                              Due {t.dueDate}
                            </span>
                          )}
                        </div>
                        {t.description && (
                          <p className="text-xs text-[var(--text-secondary)]">{t.description}</p>
                        )}
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Assignee: {t.assigneeName || 'Unassigned'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          disabled={!canEditThis}
                          value={t.status}
                          onChange={(e) =>
                            handleUpdateTaskStatus(t.id, e.target.value as TeamTaskStatus)
                          }
                          className="liquid-input h-8 w-auto px-2.5 text-xs"
                        >
                          <option value="todo">To Do</option>
                          <option value="in_progress">In Progress</option>
                          <option value="review">Review</option>
                          <option value="done">Done</option>
                        </select>
                        {(permissions.canEditAnyTask || t.createdBy === authContext?.userId) && (
                          <button
                            type="button"
                            onClick={() => handleDeleteTask(t.id)}
                            aria-label="Delete task"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-red-500/30 bg-red-500/10 text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: MEMBERS & JOIN REQUESTS */}
      {activeTab === 'members' && (
        <div className="space-y-6">
          {permissions.canManageJoinRequests && pendingRequests.length > 0 && (
            <div className="liquid-panel p-6 space-y-4">
              <h2 className="font-serif text-xl font-medium text-[var(--text-primary)]">
                Pending Join Requests ({pendingRequests.length})
              </h2>
              <div className="space-y-3">
                {pendingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4 sm:flex-row sm:items-center"
                  >
                    <div className="flex items-start gap-3">
                      <UserAvatar
                        name={req.applicantName}
                        avatarUrl={req.applicantAvatarUrl}
                        size="md"
                      />
                      <div>
                        <p className="font-semibold text-sm text-[var(--text-primary)]">
                          {req.applicantName}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {req.applicantDepartment || 'Verified Student'} · Via{' '}
                          {req.requestedVia.replace('_', ' ')}
                        </p>
                        {req.message && (
                          <p className="mt-1 text-xs italic text-[var(--text-primary)]">
                            &ldquo;{req.message}&rdquo;
                          </p>
                        )}
                        {req.skills.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {req.skills.map((s) => (
                              <span
                                key={s}
                                className="rounded-full bg-[var(--glass-surface-strong)] px-2 py-0.5 font-mono text-[10px] text-[var(--accent)]"
                              >
                                {s}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <LiquidButton
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => handleReviewRequest(req.id, 'approve_request', 'member')}
                      >
                        Accept Member
                      </LiquidButton>
                      <LiquidButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleReviewRequest(req.id, 'approve_request', 'viewer')}
                      >
                        Accept Viewer
                      </LiquidButton>
                      <LiquidButton
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => handleReviewRequest(req.id, 'reject_request')}
                      >
                        Reject
                      </LiquidButton>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="liquid-panel p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-serif text-xl font-medium text-[var(--text-primary)]">
                Team Roster ({detail.members.length}/{detail.team.maxMembers})
              </h2>
              {detail.team.viewerRole && detail.team.viewerRole !== 'owner' && (
                <LiquidButton
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => handleRemoveOrLeaveMember()}
                >
                  Leave Team
                </LiquidButton>
              )}
            </div>

            <div className="space-y-3">
              {detail.members.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4 sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-3">
                    <UserAvatar name={m.fullName} avatarUrl={m.avatarUrl} size="md" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-[var(--text-primary)]">
                          {m.fullName}
                        </span>
                        <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[var(--accent)]">
                          {TEAM_ROLE_LABELS[m.role]}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {m.departmentLabel || 'Student Member'}
                        {m.handle ? ` · ${m.handle}` : ''}
                      </p>
                    </div>
                  </div>

                  {permissions.canManageRoles && m.role !== 'owner' && (
                    <div className="flex items-center gap-2">
                      {canAssignTargetRole({
                        actorRole: detail.team.viewerRole,
                        targetCurrentRole: m.role,
                        nextRole: m.role === 'member' ? 'viewer' : 'member',
                        isPlatformAdmin,
                      }) && (
                        <select
                          value={m.role}
                          onChange={(e) => handleRoleChange(m.userId, e.target.value as TeamRole)}
                          className="liquid-input h-8 w-auto px-2.5 text-xs"
                        >
                          {(detail.team.viewerRole === 'owner' || isPlatformAdmin) && (
                            <option value="co_leader">Co-leader</option>
                          )}
                          <option value="member">Member</option>
                          <option value="viewer">Viewer</option>
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveOrLeaveMember(m.userId)}
                        className="inline-flex h-8 items-center rounded-full border border-red-500/30 bg-red-500/10 px-3 text-xs font-semibold text-red-600"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB: ANNOUNCEMENTS */}
      {activeTab === 'announcements' && isMember && (
        <div className="space-y-6">
          {permissions.canPostAnnouncement && (
            <form onSubmit={handlePostAnnouncement} className="liquid-panel p-6 space-y-4">
              <h2 className="font-serif text-xl font-medium text-[var(--text-primary)]">
                Broadcast Team Announcement
              </h2>
              <input
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Announcement headline"
                className="liquid-input h-10 px-3 text-sm"
              />
              <textarea
                required
                rows={3}
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                placeholder="Share sprint milestones, review schedules, or important team updates..."
                className="liquid-input p-3 text-sm"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={annPinned}
                    onChange={(e) => setAnnPinned(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  Pin announcement
                </label>
                <LiquidButton type="submit" variant="primary" size="sm" disabled={annBusy}>
                  <Megaphone className="h-3.5 w-3.5" />
                  <span>{annBusy ? 'Posting...' : 'Publish Announcement'}</span>
                </LiquidButton>
              </div>
            </form>
          )}

          <div className="space-y-3">
            {detail.announcements.length === 0 ? (
              <p className="liquid-panel p-8 text-center text-xs text-[var(--text-secondary)]">
                No team announcements posted yet.
              </p>
            ) : (
              detail.announcements.map((a) => (
                <div key={a.id} className="liquid-panel p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {a.isPinned && <Pin className="h-3.5 w-3.5 text-[var(--accent)]" />}
                      <h3 className="font-serif text-lg font-medium text-[var(--text-primary)]">
                        {a.title}
                      </h3>
                    </div>
                    {permissions.canPostAnnouncement && (
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(
                            `/api/teams/${detail.team.id}/announcements?announcementId=${encodeURIComponent(a.id)}`,
                            { method: 'DELETE' },
                          );
                          await refreshWorkspace();
                        }}
                        className="text-xs text-red-600 hover:underline"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                  <p className="whitespace-pre-line text-xs leading-relaxed text-[var(--text-secondary)]">
                    {a.body}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Posted by {a.authorName} · {new Date(a.createdAt).toLocaleString()}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB: DISCUSSION */}
      {activeTab === 'discussion' && isMember && (
        <div className="liquid-panel p-6 space-y-5">
          <h2 className="font-serif text-xl font-medium text-[var(--text-primary)]">
            Team Discussion Board
          </h2>

          {permissions.canPostDiscussion && (
            <form onSubmit={handlePostDiscussion} className="space-y-2.5">
              {discReplyId && (
                <div className="flex items-center justify-between rounded-xl bg-[var(--accent-soft)] px-3 py-1.5 text-xs">
                  <span>Replying to message thread</span>
                  <button
                    type="button"
                    onClick={() => setDiscReplyId(null)}
                    className="font-semibold text-[var(--accent)]"
                  >
                    Cancel
                  </button>
                </div>
              )}
              <div className="flex gap-2">
                <input
                  value={discBody}
                  onChange={(e) => setDiscBody(e.target.value)}
                  placeholder="Share updates, blockers, architecture ideas..."
                  className="liquid-input h-11 flex-1 px-3.5 text-sm"
                />
                <LiquidButton
                  type="submit"
                  variant="primary"
                  disabled={discBusy || !discBody.trim()}
                >
                  <Send className="h-4 w-4" />
                  <span>Send</span>
                </LiquidButton>
              </div>
            </form>
          )}

          <div className="space-y-3">
            {detail.discussions.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
                No discussion messages yet. Start the team thread above!
              </p>
            ) : (
              detail.discussions.map((msg) => (
                <div
                  key={msg.id}
                  className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <UserAvatar name={msg.authorName} avatarUrl={msg.authorAvatarUrl} size="xs" />
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {msg.authorName}
                      </span>
                      {msg.authorRole && (
                        <span className="font-mono text-[10px] uppercase text-[var(--accent)]">
                          {TEAM_ROLE_LABELS[msg.authorRole]}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {permissions.canPostDiscussion && (
                        <button
                          type="button"
                          onClick={() => setDiscReplyId(msg.id)}
                          className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--accent)]"
                        >
                          <Reply className="h-3 w-3" />
                          <span>Reply</span>
                        </button>
                      )}
                      {(msg.authorId === authContext?.userId || permissions.canManageRoles) && (
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(
                              `/api/teams/${detail.team.id}/discussions?messageId=${encodeURIComponent(msg.id)}`,
                              { method: 'DELETE' },
                            );
                            await refreshWorkspace();
                          }}
                          className="text-[11px] text-red-600 hover:underline"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{msg.body}</p>

                  {msg.replies.length > 0 && (
                    <div className="space-y-2 border-l-2 border-[var(--accent-border)] pl-3">
                      {msg.replies.map((rep) => (
                        <div key={rep.id} className="rounded-xl bg-[var(--glass-surface-subtle)] p-2.5 text-xs">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {rep.authorName}:{' '}
                          </span>
                          <span className="text-[var(--text-secondary)]">{rep.body}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB: FILES */}
      {activeTab === 'files' && isMember && (
        <div className="space-y-6">
          {permissions.canUploadFile && (
            <form onSubmit={handleUploadFile} className="liquid-panel p-6 space-y-4">
              <h2 className="font-serif text-xl font-medium text-[var(--text-primary)]">
                Share File With Team
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Accepted formats: PDF, PPT/PPTX, PNG/JPEG/WEBP, ZIP, TXT/MD (max 20 MB). Private to team members.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="file"
                  required
                  onChange={(e) => setSharedFile(e.target.files?.[0] ?? null)}
                  className="liquid-input h-11 p-2 text-xs text-[var(--text-secondary)]"
                />
                <input
                  value={fileNotes}
                  onChange={(e) => setFileNotes(e.target.value)}
                  placeholder="Optional description (e.g., System Architecture v2)"
                  className="liquid-input h-11 px-3 text-xs"
                />
              </div>
              <LiquidButton type="submit" variant="primary" size="sm" disabled={fileBusy || !sharedFile}>
                {fileBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                <span>{fileBusy ? 'Uploading...' : 'Upload Shared File'}</span>
              </LiquidButton>
            </form>
          )}

          <div className="liquid-panel p-6 space-y-3">
            <h3 className="font-serif text-xl font-medium text-[var(--text-primary)]">
              Shared Files ({detail.files.length})
            </h3>
            {detail.files.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
                No files shared inside this workspace yet.
              </p>
            ) : (
              detail.files.map((f) => (
                <div
                  key={f.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4 sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="h-5 w-5 shrink-0 text-[var(--accent)]" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {f.fileName}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {formatBytesShort(f.fileSizeBytes)} · Shared by {f.uploaderName}
                        {f.notes ? ` · ${f.notes}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={`/api/teams/${detail.team.id}/files/${f.id}`}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent)]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download</span>
                    </a>
                    {(f.uploaderId === authContext?.userId || permissions.canManageRoles) && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await fetch(`/api/teams/${detail.team.id}/files/${f.id}`, {
                              method: 'DELETE',
                            });
                            if (!res.ok) {
                              const json = (await res.json().catch(() => ({}))) as { error?: string };
                              setToast({ type: 'err', text: json.error || 'Could not delete file.' });
                              return;
                            }
                            await refreshWorkspace();
                          } catch {
                            setToast({ type: 'err', text: 'Network error while deleting file.' });
                          }
                        }}
                        aria-label={`Delete file ${f.fileName}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB: ACTIVITY */}
      {activeTab === 'activity' && isMember && (
        <div className="liquid-panel p-6 space-y-4">
          <h2 className="font-serif text-xl font-medium text-[var(--text-primary)]">
            Team Activity Feed
          </h2>
          {detail.activity.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">No recorded events yet.</p>
          ) : (
            <div className="space-y-2.5">
              {detail.activity.map((act) => (
                <div
                  key={act.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 py-3 text-xs"
                >
                  <div>
                    <span className="font-semibold text-[var(--accent)]">{act.actorName}</span>{' '}
                    <span className="text-[var(--text-secondary)]">{act.summary}</span>
                  </div>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    {new Date(act.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: SETTINGS & INVITATIONS */}
      {activeTab === 'settings' && permissions.canUpdateSettings && (
        <div className="space-y-6">
          <form onSubmit={handleSaveSettings} className="liquid-panel p-6 space-y-4">
            <h2 className="font-serif text-xl font-medium text-[var(--text-primary)]">
              Team Settings
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
                  Team Name
                </label>
                <input
                  value={setTeamName}
                  onChange={(e) => setSetTeamName(e.target.value)}
                  className="liquid-input h-10 px-3 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
                  Project Title
                </label>
                <input
                  value={setProjectTitle}
                  onChange={(e) => setSetProjectTitle(e.target.value)}
                  className="liquid-input h-10 px-3 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
                  Category
                </label>
                <select
                  value={setCategory}
                  onChange={(e) => setSetCategory(e.target.value)}
                  className="liquid-input h-10 px-3 text-xs"
                >
                  {PROJECT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
                  Max Members ({detail.team.memberCount} current)
                </label>
                <input
                  type="number"
                  min={Math.max(2, detail.team.memberCount)}
                  max={25}
                  value={setMaxMembers}
                  onChange={(e) => setSetMaxMembers(Number(e.target.value) || 5)}
                  className="liquid-input h-10 px-3 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
                  Visibility
                </label>
                <select
                  value={setVisibility}
                  onChange={(e) => setSetVisibility(e.target.value as 'public' | 'private')}
                  className="liquid-input h-10 px-3 text-xs"
                >
                  <option value="public">Public</option>
                  <option value="private">Private</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
                  Joining Mode
                </label>
                <select
                  value={setJoinMode}
                  onChange={(e) =>
                    setSetJoinMode(e.target.value as 'open' | 'approval' | 'invite_only')
                  }
                  className="liquid-input h-10 px-3 text-xs"
                >
                  <option value="approval">Approval Required</option>
                  <option value="open">Open Join</option>
                  <option value="invite_only">Invite Only</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
                  Required Skills (comma-separated)
                </label>
                <input
                  value={setSkills}
                  onChange={(e) => setSetSkills(e.target.value)}
                  className="liquid-input h-10 px-3 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
                  Team Description
                </label>
                <textarea
                  rows={3}
                  value={setDesc}
                  onChange={(e) => setSetDesc(e.target.value)}
                  className="liquid-input p-3 text-xs"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={setAllowReq}
                  onChange={(e) => setSetAllowReq(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                Allow incoming join requests
              </label>
            </div>
            <LiquidButton type="submit" variant="primary" size="sm" disabled={settingsBusy}>
              {settingsBusy ? 'Saving...' : 'Save Team Settings'}
            </LiquidButton>
          </form>

          {/* Invitation Management */}
          <div className="liquid-panel p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-serif text-xl font-medium text-[var(--text-primary)]">
                  Invitations &amp; Shareable Link
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Current primary code:{' '}
                  <strong className="font-mono text-[var(--accent)]">{detail.team.inviteCode}</strong>
                </p>
              </div>
              <LiquidButton type="button" variant="secondary" size="sm" onClick={handleRotateInviteCode}>
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Rotate Primary Code</span>
              </LiquidButton>
            </div>
          </div>

          {permissions.canDeleteTeam && (
            <div className="liquid-panel border-red-500/30 p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-serif text-lg font-medium text-red-700 dark:text-red-300">
                  Danger Zone: Delete Team
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Permanently deletes this team workspace, tasks, discussions, and shared files.
                </p>
              </div>
              <LiquidButton
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setConfirmDeleteTeam(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete Team</span>
              </LiquidButton>
            </div>
          )}
        </div>
      )}

      <AdminConfirmModal
        open={confirmDeleteTeam}
        title="Delete Team Workspace?"
        description={`Permanently delete "${detail.team.name}" (${detail.team.username}), all tasks, announcements, discussions, and shared workspace files?`}
        confirmLabel="Delete Team"
        destructive
        busy={deleteTeamBusy}
        onCancel={() => !deleteTeamBusy && setConfirmDeleteTeam(false)}
        onConfirm={handleDeleteTeam}
      />
    </div>
  );
}
