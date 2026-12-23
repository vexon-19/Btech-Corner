'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AnimatedCounter,
  StaggerContainer,
  StaggerItem,
} from '@/components/ui/MotionPrimitives';
import {
  Activity,
  ArrowUpRight,
  Bell,
  Bookmark,
  BookOpen,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileCheck2,
  FolderOpen,
  GraduationCap,
  HeartHandshake,
  Lock,
  Mail,
  MessageSquare,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import type { AuthenticatedContext, DashboardResourceItem } from '@/types/auth';
import type { ProfileWorkspaceData } from '@/lib/profile';
import type { ResourceModerationStatus } from '@/types/resources';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { EditProfileModal } from '@/components/profile/EditProfileModal';
import { cn } from '@/lib/utils';

type ProfileTabId = 'overview' | 'resources' | 'activity' | 'bookmarks' | 'about';

const PROFILE_TABS: { id: ProfileTabId; label: string; icon: typeof User }[] = [
  { id: 'overview', label: 'Overview', icon: User },
  { id: 'resources', label: 'My Resources', icon: FolderOpen },
  { id: 'activity', label: 'My Activity', icon: Activity },
  { id: 'bookmarks', label: 'Bookmarks', icon: Bookmark },
  { id: 'about', label: 'About Me', icon: GraduationCap },
];

function formatDateLabel(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'Active Member';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

function getRoleDesignation(role: AuthenticatedContext['profile']['role']): string {
  if (role === 'super_admin') return 'Super Administrator';
  if (role === 'admin') return 'Platform Administrator';
  if (role === 'moderator') return 'Campus Moderator';
  return 'Engineering Student';
}

function StatusBadge({ status }: { status: ResourceModerationStatus }) {
  if (status === 'approved') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        Approved
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex items-center rounded-full border border-red-500/30 bg-red-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-red-700 dark:text-red-300">
        Needs Revision
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-amber-700 dark:text-amber-300">
      <Clock className="h-3 w-3" aria-hidden="true" />
      Pending Review
    </span>
  );
}

interface MyProfileWorkspaceProps {
  context: AuthenticatedContext;
  initialData: ProfileWorkspaceData;
}

export function MyProfileWorkspace({ context, initialData }: MyProfileWorkspaceProps) {
  const prefersReduced = useReducedMotion();
  const [activeTab, setActiveTab] = useState<ProfileTabId>('overview');
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [resourceFilter, setResourceFilter] = useState<ResourceModerationStatus | 'all'>('all');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [fullName, setFullName] = useState(context.profile.fullName);
  const [username, setUsername] = useState(context.profile.username ?? '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(context.profile.avatarUrl);
  const [bio, setBio] = useState(context.profile.bio);
  const [skills, setSkills] = useState<string[]>(context.profile.skills ?? []);
  const [interests, setInterests] = useState<string[]>(context.profile.interests ?? []);
  const [visibility, setVisibility] = useState({
    showCollegePublicly: context.profile.showCollegePublicly,
    showBranchPublicly: context.profile.showBranchPublicly,
    showSemesterPublicly: context.profile.showSemesterPublicly,
  });

  const [bookmarksList, setBookmarksList] = useState<DashboardResourceItem[]>(initialData.bookmarks);
  const [removingBookmarkId, setRemovingBookmarkId] = useState<string | null>(null);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const filteredUploads = useMemo(() => {
    if (resourceFilter === 'all') return initialData.uploads;
    return initialData.uploads.filter((u) => u.status === resourceFilter);
  }, [initialData.uploads, resourceFilter]);

  const handleRemoveBookmark = async (resourceId: string) => {
    if (removingBookmarkId) return;
    setRemovingBookmarkId(resourceId);
    try {
      const res = await fetch(`/api/resources/${encodeURIComponent(resourceId)}/bookmark`, {
        method: 'POST',
      });
      if (!res.ok) {
        setToastMessage('Could not update bookmark right now.');
        return;
      }
      setBookmarksList((prev) => prev.filter((item) => item.id !== resourceId));
      setToastMessage('Removed from saved bookmarks.');
    } catch {
      setToastMessage('Network error while updating bookmark.');
    } finally {
      setRemovingBookmarkId(null);
    }
  };

  const statCards = [
    {
      label: 'Total Uploads',
      value: initialData.stats.totalUploads,
      sub: 'Submitted materials',
      icon: Upload,
    },
    {
      label: 'Approved',
      value: initialData.stats.approvedUploads,
      sub: 'Live in library',
      icon: FileCheck2,
    },
    {
      label: 'Pending Review',
      value: initialData.stats.pendingUploads,
      sub: 'Awaiting moderation',
      icon: Clock,
    },
    {
      label: 'Helpful Votes',
      value: initialData.stats.helpfulVotes,
      sub: 'Peer appreciations',
      icon: HeartHandshake,
    },
    {
      label: 'Bookmarks',
      value: bookmarksList.length,
      sub: 'Saved resources',
      icon: Bookmark,
    },
  ];

  const memberSince = formatDateLabel(context.profile.createdAt);

  return (
    <div className="relative min-h-[82vh] overflow-hidden border-b border-[var(--glass-stroke)] py-5 sm:py-10">
      <div className="mx-auto max-w-[1380px] space-y-5 px-4 sm:space-y-6 sm:px-8 lg:px-12">
        {/* 1. Profile Hero Section */}
        <motion.section
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          className="liquid-card overflow-hidden"
        >
          {/* Wide Cover / Banner */}
          <div className="relative h-24 w-full overflow-hidden border-b border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] sm:h-48">
            <div className="editorial-grid-bg absolute inset-0 opacity-75" />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(120deg, var(--accent-soft) 0%, transparent 55%, rgba(16, 27, 53, 0.06) 100%)',
              }}
            />
            <div className="relative flex h-full items-start justify-between p-3.5 sm:p-7">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-2.5 py-1 font-mono text-[10px] font-semibold tracking-[0.1em] uppercase text-[var(--accent)] backdrop-blur-md sm:px-3 sm:tracking-[0.16em]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Academic Profile</span>
              </span>

              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] backdrop-blur-xl transition-all hover:border-[var(--accent)] hover:text-[var(--accent)] sm:gap-1.5 sm:px-3.5"
              >
                <span>Dashboard</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Overlapping Avatar + Identity + Quick Actions */}
          <div className="px-4 pb-5 sm:px-8 sm:pb-8">
            <div className="flex flex-col gap-4 sm:gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-5">
                <div className="group/avatar relative -mt-10 shrink-0 self-start sm:-mt-16">
                  <div className="transition-transform duration-200 group-hover/avatar:scale-[1.03]">
                    <UserAvatar
                      name={fullName}
                      avatarUrl={avatarUrl}
                      size="hero"
                      className="ring-4 ring-[var(--glass-surface-strong)] shadow-lg"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditModalOpen(true)}
                    aria-label="Update profile picture"
                    title="Change profile photo"
                    className="absolute right-0.5 bottom-0.5 inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] text-[var(--text-primary)] shadow-md backdrop-blur-md transition-all duration-200 hover:scale-110 hover:rotate-6 hover:border-[var(--accent)] hover:text-[var(--accent)] active:scale-95"
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="space-y-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="font-serif text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-4xl">
                      {fullName}
                    </h1>
                    {username && (
                      <Link
                        href={`/@${username}`}
                        className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-0.5 font-mono text-[11px] font-medium text-[var(--accent)] hover:border-[var(--accent)]"
                      >
                        @{username}
                      </Link>
                    )}
                    <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-0.5 font-mono text-[10px] font-semibold tracking-wider uppercase text-[var(--accent)]">
                      {getRoleDesignation(context.profile.role)}
                    </span>
                    {context.profile.isVerified ? (
                      <span className="rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-emerald-700 dark:text-emerald-300">
                        Verified Student
                      </span>
                    ) : (
                      <Link
                        href="/dashboard/verification"
                        className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                      >
                        Get Verified (Optional)
                      </Link>
                    )}
                  </div>

                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    {context.college.name}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                    <span className="rounded-lg bg-[var(--bg-subtle)] px-2.5 py-1 font-medium text-[var(--text-primary)]">
                      {context.branch.name}
                    </span>
                    <span className="rounded-lg bg-[var(--bg-subtle)] px-2.5 py-1 font-medium text-[var(--text-primary)]">
                      {context.semester.label} · Year {context.profile.academicYear}
                    </span>
                    <span className="inline-flex items-center gap-1 px-1 text-[var(--text-secondary)]">
                      <Calendar className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                      <span>Joined {memberSince}</span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(true)}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-5 text-xs font-semibold text-[var(--accent-foreground)] shadow-[0_8px_20px_-6px_var(--accent-glow)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-8px_var(--accent-glow)] active:scale-[0.965]"
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit Profile</span>
                </button>
                <Link
                  href="/dashboard/settings"
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 text-xs font-semibold text-[var(--text-primary)] backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent)] hover:text-[var(--accent)] active:scale-[0.965]"
                >
                  <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Account Settings</span>
                </Link>
              </div>
            </div>

            {bio ? (
              <p className="mt-5 max-w-3xl text-sm leading-relaxed text-[var(--text-secondary)]">
                {bio}
              </p>
            ) : (
              <div className="mt-5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                <span>No bio added yet.</span>
                <button
                  type="button"
                  onClick={() => setEditModalOpen(true)}
                  className="font-semibold text-[var(--accent)] hover:underline"
                >
                  Add a short academic bio
                </button>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2.5 text-xs text-[var(--text-secondary)]">
              <span className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1">
                <strong className="text-[var(--text-primary)]">
                  {context.profile.followersCount ?? 0}
                </strong>{' '}
                Followers
              </span>
              <span className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1">
                <strong className="text-[var(--text-primary)]">
                  {context.profile.followingCount ?? 0}
                </strong>{' '}
                Following
              </span>
              {skills.slice(0, 5).map((skill) => (
                <span
                  key={skill}
                  className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)]"
                >
                  {skill}
                </span>
              ))}
              {interests.slice(0, 3).map((interest) => (
                <span
                  key={interest}
                  className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)]"
                >
                  {interest}
                </span>
              ))}
            </div>
          </div>
        </motion.section>

        {/* 2. Student Activity Statistics */}
        <section aria-label="Student Activity Statistics">
          <StaggerContainer
            immediate
            staggerDelay={0.05}
            className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4"
          >
            {statCards.map((stat, idx) => {
              const Icon = stat.icon;
              return (
                <StaggerItem
                  key={stat.label}
                  className={idx === statCards.length - 1 ? 'col-span-2 sm:col-span-1' : undefined}
                >
                  <div className="liquid-card liquid-card-hover group h-full p-3.5 sm:p-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold tracking-[0.06em] uppercase text-[var(--text-muted)] sm:text-[10px] sm:tracking-[0.14em]">
                        {stat.label}
                      </span>
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] transition-transform duration-200 group-hover:scale-110">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                    <p className="mt-2 font-serif text-2xl font-medium tabular-nums text-[var(--text-primary)] sm:mt-3 sm:text-3xl">
                      <AnimatedCounter value={stat.value} />
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)] sm:mt-1 sm:text-[11px]">{stat.sub}</p>
                  </div>
                </StaggerItem>
              );
            })}
          </StaggerContainer>
        </section>

        {/* 3. Organized Profile Sections / Tabs */}
        <section className="liquid-panel-strong">
          <div className="border-b border-[var(--glass-stroke)] px-4 sm:px-6">
            <div
              role="tablist"
              aria-label="Profile sections"
              className="flex gap-1 overflow-x-auto py-3"
            >
              {PROFILE_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition-all duration-200',
                      active
                        ? 'border-[var(--glass-stroke-accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[var(--glass-highlight),0_0_18px_-6px_var(--accent-glow)]'
                        : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--glass-surface-subtle)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-4 sm:p-8">
            {/* TAB 1: OVERVIEW */}
            {activeTab === 'overview' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Student Information Card */}
                <div className="space-y-6 lg:col-span-7">
                  <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-6">
                    <div className="flex items-center justify-between gap-3 border-b border-[var(--border-default)] pb-4">
                      <div>
                        <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-[var(--accent)]">
                          Academic Profile
                        </p>
                        <h2 className="mt-1 font-serif text-xl font-medium text-[var(--text-primary)]">
                          Student Information
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditModalOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                      >
                        <Edit3 className="h-3 w-3" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                    </div>

                    <dl className="mt-5 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
                      <div>
                        <dt className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                          Full Name
                        </dt>
                        <dd className="mt-1 font-medium text-[var(--text-primary)]">{fullName}</dd>
                      </div>
                      <div>
                        <dt className="flex items-center gap-1 font-mono text-[10px] uppercase text-[var(--text-muted)]">
                          <Mail className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                          <span>Email (Private to you)</span>
                        </dt>
                        <dd className="mt-1 truncate font-medium text-[var(--text-primary)]">
                          {context.email}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                          College
                        </dt>
                        <dd className="mt-1 font-medium text-[var(--text-primary)]">
                          {context.college.name}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                          Engineering Branch
                        </dt>
                        <dd className="mt-1 font-medium text-[var(--text-primary)]">
                          {context.branch.name}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                          Current Semester
                        </dt>
                        <dd className="mt-1 font-medium text-[var(--text-primary)]">
                          {context.semester.label}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                          Academic Year
                        </dt>
                        <dd className="mt-1 font-medium text-[var(--text-primary)]">
                          Year {context.profile.academicYear}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                          Account Created
                        </dt>
                        <dd className="mt-1 font-medium text-[var(--text-primary)]">
                          {memberSince}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                          Privacy Protection
                        </dt>
                        <dd className="mt-1 inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-300">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          <span>Enrollment & phone hidden publicly</span>
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-5 border-t border-[var(--border-default)] pt-4">
                      <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                        Bio
                      </span>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {bio || 'Tell branch peers what subjects or technologies you focus on.'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Right Column: Recent Uploads + Quick Actions */}
                <div className="space-y-6 lg:col-span-5">
                  <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-6">
                    <div className="flex items-center justify-between gap-2 border-b border-[var(--border-default)] pb-3.5">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        Recent Contributions
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('resources')}
                        className="text-xs font-medium text-[var(--accent)] hover:underline"
                      >
                        View all
                      </button>
                    </div>

                    {initialData.uploads.length > 0 ? (
                      <ul className="mt-3 divide-y divide-[var(--border-default)]">
                        {initialData.uploads.slice(0, 3).map((item) => (
                          <li key={item.id} className="py-3">
                            <Link
                              href={`/resources/${item.id}`}
                              className="group flex items-start justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)]">
                                  {item.title}
                                </p>
                                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                                  {item.categoryName} · {item.subjectName}
                                </p>
                              </div>
                              <StatusBadge status={item.status} />
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="mt-4 space-y-3 text-xs text-[var(--text-secondary)]">
                        <p>
                          You haven’t submitted any academic resources yet. Share notes, PYQs, or
                          lab records to earn contributor recognition.
                        </p>
                        <Link
                          href="/dashboard/upload"
                          className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-4 py-2 text-xs font-semibold text-[var(--accent-foreground)] shadow-[0_6px_16px_-6px_var(--accent-glow)]"
                        >
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Submit First Resource</span>
                        </Link>
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-6">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      Quick Workspace Shortcuts
                    </h3>
                    <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <Link
                        href="/dashboard/upload"
                        className="flex items-center justify-between rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 py-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                      >
                        <span className="flex items-center gap-2">
                          <Upload className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                          Upload Resource
                        </span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                      <Link
                        href="/resources"
                        className="flex items-center justify-between rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 py-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                      >
                        <span className="flex items-center gap-2">
                          <BookOpen className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                          Resource Library
                        </span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                      <Link
                        href="/ai-assistant"
                        className="flex items-center justify-between rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 py-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                      >
                        <span className="flex items-center gap-2">
                          <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                          AI Assistant
                        </span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                      <Link
                        href="/dashboard/settings"
                        className="flex items-center justify-between rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 py-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                      >
                        <span className="flex items-center gap-2">
                          <Settings className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                          Settings & Theme
                        </span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: MY RESOURCES */}
            {activeTab === 'resources' && (
              <div className="space-y-6">
                <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-default)] pb-4 sm:flex-row sm:items-center">
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: 'all', label: `All (${initialData.uploads.length})` },
                        { id: 'approved', label: `Approved (${initialData.stats.approvedUploads})` },
                        {
                          id: 'pending_review',
                          label: `Pending (${initialData.stats.pendingUploads})`,
                        },
                        { id: 'rejected', label: `Rejected (${initialData.stats.rejectedUploads})` },
                      ] as const
                    ).map((filter) => (
                      <button
                        key={filter.id}
                        type="button"
                        onClick={() => setResourceFilter(filter.id)}
                        className={cn(
                          'rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
                          resourceFilter === filter.id
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                        )}
                      >
                        {filter.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Link
                      href="/dashboard/uploads"
                      className="inline-flex h-9 items-center rounded-xl border border-[var(--border-default)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
                    >
                      Manage Uploads
                    </Link>
                    <Link
                      href="/dashboard/upload"
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-4 text-xs font-semibold text-[var(--accent-foreground)] shadow-[0_6px_16px_-6px_var(--accent-glow)]"
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Upload New</span>
                    </Link>
                  </div>
                </div>

                {filteredUploads.length > 0 ? (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {filteredUploads.map((resource) => (
                      <div
                        key={resource.id}
                        className="flex flex-col justify-between rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-5 transition-all hover:border-[var(--accent-border)]"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-mono text-[10px] tracking-wider uppercase text-[var(--accent)]">
                              {resource.categoryName} · {resource.semesterLabel}
                            </span>
                            <StatusBadge status={resource.status} />
                          </div>
                          <Link
                            href={`/resources/${resource.id}`}
                            className="mt-2 block font-serif text-lg font-medium text-[var(--text-primary)] hover:text-[var(--accent)]"
                          >
                            {resource.title}
                          </Link>
                          <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                            {resource.description}
                          </p>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-default)] pt-3 text-[11px] text-[var(--text-secondary)]">
                          <span>{resource.subjectName}</span>
                          <div className="flex items-center gap-3 font-mono">
                            <span className="inline-flex items-center gap-1">
                              <Download className="h-3 w-3" aria-hidden="true" />
                              {resource.downloadCount}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <HeartHandshake className="h-3 w-3" aria-hidden="true" />
                              {resource.helpfulCount}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-10 text-center">
                    <FolderOpen
                      className="mx-auto h-8 w-8 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                    <h3 className="mt-3 font-serif text-lg font-medium text-[var(--text-primary)]">
                      No matching resources found
                    </h3>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      Upload notes, PYQs, or lab manuals for your branch to build your academic
                      portfolio.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: MY ACTIVITY */}
            {activeTab === 'activity' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                {/* Recently Viewed */}
                <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-5">
                  <div className="mb-4 flex items-center gap-2 border-b border-[var(--border-default)] pb-3">
                    <Clock className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      Recently Viewed
                    </h3>
                  </div>
                  {initialData.recentlyViewed.length > 0 ? (
                    <ul className="space-y-3">
                      {initialData.recentlyViewed.map((item) => (
                        <li key={item.id}>
                          <Link
                            href={`/resources/${item.id}`}
                            className="group block rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-3 hover:border-[var(--accent)]"
                          >
                            <p className="text-xs font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)]">
                              {item.title}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                              {item.categoryName} · {item.subjectName}
                            </p>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-[var(--text-secondary)]">
                      Resources you inspect in the library will appear here.
                    </p>
                  )}
                </div>

                {/* Notifications */}
                <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-5">
                  <div className="mb-4 flex items-center gap-2 border-b border-[var(--border-default)] pb-3">
                    <Bell className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      Notifications
                    </h3>
                  </div>
                  {initialData.notifications.length > 0 ? (
                    <ul className="space-y-3">
                      {initialData.notifications.map((note) => (
                        <li
                          key={note.id}
                          className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-3"
                        >
                          <p className="text-xs font-semibold text-[var(--text-primary)]">
                            {note.title}
                          </p>
                          <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                            {note.body}
                          </p>
                          <p className="mt-1.5 font-mono text-[10px] text-[var(--text-muted)]">
                            {formatDateLabel(note.createdAt)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-[var(--text-secondary)]">
                      Moderation updates and platform notices appear here.
                    </p>
                  )}
                </div>

                {/* Branch Discussions */}
                <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-5">
                  <div className="mb-4 flex items-center gap-2 border-b border-[var(--border-default)] pb-3">
                    <MessageSquare className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      Branch Discussions
                    </h3>
                  </div>
                  {initialData.discussions.length > 0 ? (
                    <ul className="space-y-3">
                      {initialData.discussions.map((disc) => (
                        <li
                          key={disc.id}
                          className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-3"
                        >
                          <p className="text-xs font-semibold text-[var(--text-primary)]">
                            {disc.title}
                          </p>
                          <p className="mt-1 line-clamp-2 text-[11px] text-[var(--text-secondary)]">
                            {disc.body}
                          </p>
                          <p className="mt-1.5 font-mono text-[10px] text-[var(--accent)]">
                            {disc.replyCount} replies
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-[var(--text-secondary)]">
                      No active discussions in {context.branch.shortName} yet.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: BOOKMARKS */}
            {activeTab === 'bookmarks' && (
              <div>
                {bookmarksList.length > 0 ? (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {bookmarksList.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-start justify-between gap-4 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-mono text-[10px] tracking-wider uppercase text-[var(--accent)]">
                            {item.categoryName} · {item.semesterLabel}
                          </p>
                          <Link
                            href={`/resources/${item.id}`}
                            className="mt-1.5 block font-serif text-lg font-medium text-[var(--text-primary)] hover:text-[var(--accent)]"
                          >
                            {item.title}
                          </Link>
                          <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                            {item.subjectName} — {item.description}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={removingBookmarkId === item.id}
                          onClick={() => void handleRemoveBookmark(item.id)}
                          aria-label={`Remove ${item.title} from bookmarks`}
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] text-[var(--text-secondary)] hover:border-red-500/40 hover:text-red-600 disabled:opacity-50 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-10 text-center">
                    <Bookmark
                      className="mx-auto h-8 w-8 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                    <h3 className="mt-3 font-serif text-lg font-medium text-[var(--text-primary)]">
                      No saved bookmarks yet
                    </h3>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      Save approved notes, PYQs, and manuals while browsing the library for fast
                      revision later.
                    </p>
                    <Link
                      href="/resources"
                      className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-foreground)]"
                    >
                      <span>Browse Resource Library</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                )}
              </div>
            )}

            {/* TAB 5: ABOUT ME */}
            {activeTab === 'about' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-6 lg:col-span-7">
                  <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-4">
                    <h3 className="font-serif text-xl font-medium text-[var(--text-primary)]">
                      About {fullName}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setEditModalOpen(true)}
                      className="text-xs font-semibold text-[var(--accent)] hover:underline"
                    >
                      Edit bio
                    </button>
                  </div>
                  <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {bio ||
                      'Add an academic bio to help fellow students in your branch learn about your engineering interests, core subjects, or study projects.'}
                  </p>

                  <div className="mt-6 grid grid-cols-1 gap-3 border-t border-[var(--border-default)] pt-5 text-xs sm:grid-cols-2">
                    <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-3.5">
                      <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                        Institution
                      </span>
                      <p className="mt-1 font-medium text-[var(--text-primary)]">
                        {context.college.name}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-3.5">
                      <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                        Branch & Semester
                      </span>
                      <p className="mt-1 font-medium text-[var(--text-primary)]">
                        {context.branch.name} · {context.semester.label}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-6 lg:col-span-5">
                  <div className="flex items-center gap-2 border-b border-[var(--border-default)] pb-4">
                    <Lock className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                    <h3 className="font-serif text-xl font-medium text-[var(--text-primary)]">
                      Visibility Summary
                    </h3>
                  </div>

                  <ul className="mt-4 space-y-2.5 text-xs">
                    <li className="flex items-center justify-between rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 py-2.5">
                      <span className="text-[var(--text-primary)]">Show College Name</span>
                      <span className="font-mono text-[10px] font-semibold uppercase text-[var(--accent)]">
                        {visibility.showCollegePublicly ? 'Visible' : 'Hidden'}
                      </span>
                    </li>
                    <li className="flex items-center justify-between rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 py-2.5">
                      <span className="text-[var(--text-primary)]">Show Branch</span>
                      <span className="font-mono text-[10px] font-semibold uppercase text-[var(--accent)]">
                        {visibility.showBranchPublicly ? 'Visible' : 'Hidden'}
                      </span>
                    </li>
                    <li className="flex items-center justify-between rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 py-2.5">
                      <span className="text-[var(--text-primary)]">Show Semester</span>
                      <span className="font-mono text-[10px] font-semibold uppercase text-[var(--accent)]">
                        {visibility.showSemesterPublicly ? 'Visible' : 'Hidden'}
                      </span>
                    </li>
                    <li className="flex items-center justify-between rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 py-2.5">
                      <span className="text-[var(--text-primary)]">Enrollment & Phone</span>
                      <span className="font-mono text-[10px] font-semibold uppercase text-emerald-700 dark:text-emerald-300">
                        Strictly Private
                      </span>
                    </li>
                  </ul>

                  <button
                    type="button"
                    onClick={() => setEditModalOpen(true)}
                    className="mt-5 inline-flex h-10 w-full items-center justify-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                  >
                    Manage Privacy & Edit Profile
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Edit Profile & Avatar Modal */}
      <EditProfileModal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        initialFullName={fullName}
        initialUsername={username}
        initialAvatarUrl={avatarUrl}
        initialBio={bio}
        initialSkills={skills}
        initialInterests={interests}
        initialVisibility={visibility}
        academicSummary={{
          collegeName: context.college.name,
          branchName: context.branch.name,
          semesterLabel: context.semester.label,
          academicYear: context.profile.academicYear,
        }}
        onProfileSaved={(next) => {
          setFullName(next.fullName);
          if (next.username !== undefined) setUsername(next.username ?? '');
          setAvatarUrl(next.avatarUrl);
          setBio(next.bio);
          if (next.skills) setSkills(next.skills);
          if (next.interests) setInterests(next.interests);
          setVisibility({
            showCollegePublicly: next.showCollegePublicly,
            showBranchPublicly: next.showBranchPublicly,
            showSemesterPublicly: next.showSemesterPublicly,
          });
        }}
        onToast={(msg) => setToastMessage(msg)}
      />

      {/* Non-blocking Toast */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            role="status"
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.95 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="liquid-glass-strong fixed left-4 right-4 bottom-24 z-50 flex items-center justify-center gap-2.5 rounded-2xl px-4 py-3 text-xs font-medium text-[var(--text-primary)] sm:left-auto sm:right-6 sm:w-auto"
          >
            <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
