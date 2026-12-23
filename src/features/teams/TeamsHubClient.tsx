'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Award,
  Bookmark,
  Compass,
  Flame,
  FolderGit2,
  PlusCircle,
  Rocket,
  Search,
  Sparkles,
  Trophy,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { LiquidLinkButton } from '@/components/ui/LiquidButton';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import { CreateTeamWizard } from '@/features/teams/CreateTeamWizard';
import { ExploreJoinTeamsSection } from '@/features/teams/ExploreJoinTeamsSection';
import { PostProjectForm } from '@/features/teams/PostProjectForm';
import { ProjectCard } from '@/features/teams/ProjectCard';
import { buildTeamsMediaUrl } from '@/lib/teams-media-url';
import { PROJECT_CATEGORIES, PROJECT_STATUS_OPTIONS } from '@/lib/validations/teams';
import { cn } from '@/lib/utils';
import type { AcademicCatalog, AuthenticatedContext } from '@/types/auth';
import type { ProjectCardItem, ProjectSortOption, TeamsHubBundle } from '@/types/teams';

export type TeamsSectionTab = 'explore' | 'post' | 'create' | 'my-teams';

export function TeamsHubClient({
  initialSection,
  initialBundle,
  authContext,
  catalog,
}: {
  initialSection: TeamsSectionTab;
  initialBundle: TeamsHubBundle;
  authContext: AuthenticatedContext | null;
  catalog: AcademicCatalog;
}) {
  const router = useRouter();
  const [section, setSection] = useState<TeamsSectionTab>(initialSection);
  const [deletedIds, setDeletedIds] = useState<string[]>([]);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const bundle = useMemo<TeamsHubBundle>(() => {
    if (deletedIds.length === 0) return initialBundle;
    const removed = new Set(deletedIds);
    return {
      ...initialBundle,
      projects: initialBundle.projects.filter((p) => !removed.has(p.id)),
      trendingProjects: initialBundle.trendingProjects.filter((p) => !removed.has(p.id)),
      featuredProjects: initialBundle.featuredProjects.filter((p) => !removed.has(p.id)),
      bookmarkedProjects: initialBundle.bookmarkedProjects.filter((p) => !removed.has(p.id)),
    };
  }, [deletedIds, initialBundle]);

  // Project explorer filters
  const [q, setQ] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [techFilter, setTechFilter] = useState('');
  const [sort, setSort] = useState<ProjectSortOption>('latest');

  // Edit / delete state
  const [editingProject, setEditingProject] = useState<ProjectCardItem | null>(null);
  const [deletingProject, setDeletingProject] = useState<ProjectCardItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const switchSection = (next: TeamsSectionTab) => {
    setSection(next);
    const target = next === 'explore' ? '/teams' : `/teams?section=${next}`;
    window.history.replaceState(null, '', target);
  };

  const computeScore = (p: ProjectCardItem) =>
    p.likesCount * 4 + p.bookmarksCount * 3 + p.commentsCount * 2 + p.viewsCount;

  const filteredProjects = useMemo(() => {
    const qLower = q.trim().toLowerCase();
    const techLower = techFilter.trim().toLowerCase();
    return [...bundle.projects]
      .filter((p) => {
        if (categoryFilter && p.category !== categoryFilter) return false;
        if (statusFilter && p.projectStatus !== statusFilter) return false;
        if (techLower && !p.technologies.some((t) => t.toLowerCase().includes(techLower))) {
          return false;
        }
        if (qLower) {
          const hay = [
            p.title,
            p.description,
            p.category,
            p.ownerName,
            p.teamName ?? '',
            p.teamUsername ?? '',
            ...p.technologies,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(qLower)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sort === 'most_liked') return b.likesCount - a.likesCount;
        if (sort === 'most_viewed') return b.viewsCount - a.viewsCount;
        if (sort === 'trending') return computeScore(b) - computeScore(a);
        if (sort === 'featured') {
          if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
          return computeScore(b) - computeScore(a);
        }
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [bundle.projects, categoryFilter, q, sort, statusFilter, techFilter]);

  const myPostedProjects = useMemo(() => {
    if (!authContext) return [];
    return bundle.projects.filter((p) => p.ownerId === authContext.userId);
  }, [authContext, bundle.projects]);

  const handleConfirmDeleteProject = async () => {
    if (!deletingProject) return;
    setDeleteBusy(true);
    try {
      const res = await fetch(`/api/teams/projects/${deletingProject.id}`, {
        method: 'DELETE',
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        setToast({ type: 'err', text: json.error || 'Could not delete project.' });
        return;
      }
      setDeletedIds((prev) => [...prev, deletingProject.id]);
      setToast({ type: 'ok', text: `Deleted project "${deletingProject.title}".` });
      setDeletingProject(null);
      router.refresh();
    } catch {
      setToast({ type: 'err', text: 'Network error deleting project.' });
    } finally {
      setDeleteBusy(false);
    }
  };

  const mainSections: {
    id: TeamsSectionTab;
    label: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'post', label: 'POST', subtitle: 'Showcase a project', icon: Upload },
    { id: 'create', label: 'CREATE', subtitle: 'Launch a team', icon: PlusCircle },
    { id: 'explore', label: 'JOIN / EXPLORE', subtitle: 'Teams & projects', icon: Compass },
    {
      id: 'my-teams',
      label: 'MY TEAMS',
      subtitle: `${bundle.myTeams.length} workspace${bundle.myTeams.length === 1 ? '' : 's'}`,
      icon: FolderGit2,
    },
  ];

  return (
    <div className="relative min-h-[84vh] overflow-x-clip border-b border-[var(--glass-stroke)]">
      {/* Ambient Accent Wash */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 left-1/4 h-96 w-96 rounded-full bg-[var(--ambient-sky)] blur-3xl opacity-75" />
        <div className="absolute top-1/3 right-1/5 h-80 w-80 rounded-full bg-[var(--ambient-violet)] blur-3xl opacity-65" />
      </div>

      <div className="relative mx-auto max-w-[1380px] space-y-6 px-4 py-6 sm:px-8 sm:py-8 lg:px-12 lg:py-10">
        {/* Hero Header + Four Section Navigation */}
        <section className="liquid-panel space-y-5 p-4 sm:space-y-6 sm:p-8">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.16em] uppercase text-[var(--accent)]">
                <Rocket className="h-3 w-3" aria-hidden="true" />
                <span>Cross-College Engineering Hub</span>
              </span>
              <h1 className="font-serif text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-4xl">
                Teams &amp; Projects
              </h1>
              <p className="hidden max-w-2xl text-sm text-[var(--text-secondary)] sm:block">
                Build single-campus or cross-college engineering teams across India, manage sprint tasks and shared files, invite peers by handle or invite code, and showcase standout student projects.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3 py-1.5 font-medium">
                {bundle.exploreTeams.length} Public Teams
              </span>
              <span className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3 py-1.5 font-medium">
                {bundle.projects.length} Published Projects
              </span>
            </div>
          </div>

          {/* Mobile Simplified Actions: 1 prominent Explore Teams, secondary Create Team, compact My Teams / Post */}
          <div className="space-y-2.5 sm:hidden" role="tablist" aria-label="Teams and Projects Actions">
            <div className="flex gap-2">
              <button
                type="button"
                role="tab"
                aria-selected={section === 'explore'}
                onClick={() => switchSection('explore')}
                className={cn(
                  'inline-flex h-11 flex-[1.3] items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold transition',
                  section === 'explore'
                    ? 'bg-[var(--accent)] text-[var(--accent-foreground)] shadow-sm'
                    : 'border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]',
                )}
              >
                <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Explore Teams</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={section === 'create'}
                onClick={() => switchSection('create')}
                className={cn(
                  'inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition',
                  section === 'create'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] text-[var(--text-primary)]',
                )}
              >
                <PlusCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Create Team</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                role="tab"
                aria-selected={section === 'my-teams'}
                onClick={() => switchSection('my-teams')}
                className={cn(
                  'inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition',
                  section === 'my-teams'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)]',
                )}
              >
                <FolderGit2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>My Teams ({bundle.myTeams.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={section === 'post'}
                onClick={() => switchSection('post')}
                className={cn(
                  'inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition',
                  section === 'post'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)]',
                )}
              >
                <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Post Project</span>
              </button>
            </div>
          </div>

          {/* Desktop 4 Main Sections Switcher (unchanged) */}
          <div
            role="tablist"
            aria-label="Teams and Projects Sections"
            className="hidden gap-3 sm:grid sm:grid-cols-2 lg:grid-cols-4"
          >
            {mainSections.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => switchSection(item.id)}
                  className={cn(
                    'flex min-w-0 items-center gap-2.5 rounded-2xl border p-3 text-left transition-all duration-200 sm:gap-3 sm:p-3.5',
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-[0_8px_24px_-10px_var(--accent-glow)]'
                      : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] hover:border-[var(--accent-border)]',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border',
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)]'
                        : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--accent)]',
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-bold tracking-wider text-[var(--text-primary)]">
                      {item.label}
                    </p>
                    <p className="truncate text-[11px] text-[var(--text-secondary)]">
                      {item.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Schema Migration Warning if SQL 0013 is not applied yet */}
        {bundle.schemaMissing && (
          <div className="liquid-panel border-amber-500/35 bg-amber-500/10 p-6">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-amber-700 dark:text-amber-300">
              SQL Migration Pending
            </p>
            <h2 className="mt-1 font-serif text-xl font-medium text-[var(--text-primary)]">
              Apply 0013_teams_and_projects_module.sql to Enable Live Storage &amp; Database Tables
            </h2>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
              Execute{' '}
              <code className="rounded bg-[var(--glass-surface-strong)] px-1.5 py-0.5 font-mono text-[var(--accent)]">
                supabase/migrations/0013_teams_and_projects_module.sql
              </code>{' '}
              in your Supabase SQL Editor to activate teams, team workspaces, invitations, projects showcase, likes, views, bookmarks, and admin moderation.
            </p>
          </div>
        )}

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
            <button type="button" onClick={() => setToast(null)} aria-label="Dismiss toast">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* SECTION 1: POST PROJECT */}
        {section === 'post' && (
          <div className="space-y-8">
            {!authContext ? (
              <div className="liquid-panel p-8 text-center space-y-4">
                <Upload className="mx-auto h-10 w-10 text-[var(--accent)]" />
                <h2 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
                  Sign In to Post &amp; Showcase Projects
                </h2>
                <p className="mx-auto max-w-md text-xs text-[var(--text-secondary)]">
                  Verified IPS Academy &amp; BTech Corner accounts can upload thumbnails, screenshots, demo videos, and GitHub links.
                </p>
                <div className="flex justify-center gap-3">
                  <LiquidLinkButton href="/login?next=/teams?section=post" variant="primary">
                    Sign In
                  </LiquidLinkButton>
                  <LiquidLinkButton href="/register" variant="secondary">
                    Create Student Account
                  </LiquidLinkButton>
                </div>
              </div>
            ) : (
              <>
                <PostProjectForm
                  myTeams={bundle.myTeams}
                  initialProject={editingProject}
                  onCancel={editingProject ? () => setEditingProject(null) : undefined}
                  onSuccess={(projectId) => {
                    setEditingProject(null);
                    router.push(`/teams/projects/${projectId}`);
                    router.refresh();
                  }}
                />

                {myPostedProjects.length > 0 && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
                        Your Showcased Projects ({myPostedProjects.length})
                      </h3>
                    </div>
                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                      {myPostedProjects.map((project) => (
                        <ProjectCard
                          key={project.id}
                          project={project}
                          isAuthenticated
                          onToast={setToast}
                          onEdit={(p) => {
                            setEditingProject(p);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          onDelete={(p) => setDeletingProject(p)}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* SECTION 2: CREATE TEAM */}
        {section === 'create' && (
          <div>
            {!authContext ? (
              <div className="liquid-panel p-8 text-center space-y-4">
                <Users className="mx-auto h-10 w-10 text-[var(--accent)]" />
                <h2 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
                  Sign In to Create Your Project Team
                </h2>
                <p className="mx-auto max-w-md text-xs text-[var(--text-secondary)]">
                  Your verified name, department, and academic year are retrieved automatically for your Team Leader identity.
                </p>
                <div className="flex justify-center gap-3">
                  <LiquidLinkButton href="/login?next=/teams?section=create" variant="primary">
                    Sign In
                  </LiquidLinkButton>
                  <LiquidLinkButton href="/register" variant="secondary">
                    Get Started
                  </LiquidLinkButton>
                </div>
              </div>
            ) : (
              <CreateTeamWizard authContext={authContext} catalog={catalog} />
            )}
          </div>
        )}

        {/* SECTION 3: JOIN / EXPLORE (Teams Discovery + Projects Showcase + Leaderboard) */}
        {section === 'explore' && (
          <div className="space-y-8">
            <ExploreJoinTeamsSection
              exploreTeams={bundle.exploreTeams}
              isAuthenticated={Boolean(authContext)}
              onToast={setToast}
              onJoinedOrRequested={() => router.refresh()}
            />

            {/* Featured Projects Spotlight */}
            {bundle.featuredProjects.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-amber-500" />
                    <h2 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
                      Featured Projects
                    </h2>
                  </div>
                  <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                    Admin Spotlight
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {bundle.featuredProjects.map((project) => (
                    <ProjectCard
                      key={`feat-${project.id}`}
                      project={project}
                      isAuthenticated={Boolean(authContext)}
                      onToast={setToast}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Trending Strip */}
            {bundle.trendingProjects.length > 0 && (
              <section className="liquid-panel p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Flame className="h-5 w-5 text-orange-500" />
                    <h2 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
                      Trending Projects
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSort('trending')}
                    className="text-xs font-semibold text-[var(--accent)] hover:underline"
                  >
                    Sort gallery by trending
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {bundle.trendingProjects.slice(0, 3).map((project) => (
                    <ProjectCard
                      key={`trend-${project.id}`}
                      project={project}
                      isAuthenticated={Boolean(authContext)}
                      onToast={setToast}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Searchable Projects Showcase + Leaderboard */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-8">
                <div className="liquid-panel p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
                      Explore Student Projects
                    </h2>
                    <span className="font-mono text-xs text-[var(--text-muted)]">
                      {filteredProjects.length} showing
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <div className="relative sm:col-span-2">
                      <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                      <input
                        type="search"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder="Search project, stack, creator..."
                        className="liquid-input h-10 pl-9 pr-3 text-xs"
                      />
                    </div>
                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      className="liquid-input h-10 px-2.5 text-xs"
                    >
                      <option value="">All Categories</option>
                      {PROJECT_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="liquid-input h-10 px-2.5 text-xs"
                    >
                      <option value="">All Statuses</option>
                      {PROJECT_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={sort}
                      onChange={(e) => setSort(e.target.value as ProjectSortOption)}
                      className="liquid-input h-10 px-2.5 text-xs"
                    >
                      <option value="latest">Latest</option>
                      <option value="trending">Trending</option>
                      <option value="most_liked">Most Liked</option>
                      <option value="most_viewed">Most Viewed</option>
                      <option value="featured">Featured First</option>
                    </select>
                  </div>

                  {techFilter && (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-[var(--text-muted)]">Tech filter:</span>
                      <button
                        type="button"
                        onClick={() => setTechFilter('')}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[var(--accent)]"
                      >
                        <span>{techFilter}</span>
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>

                {filteredProjects.length === 0 ? (
                  <div className="liquid-panel p-10 text-center space-y-3">
                    <Rocket className="mx-auto h-9 w-9 text-[var(--text-muted)]" />
                    <h3 className="font-serif text-xl font-medium text-[var(--text-primary)]">
                      No projects published for this query yet
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Be the first student or team to showcase a project in this category.
                    </p>
                    <button
                      type="button"
                      onClick={() => switchSection('post')}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-foreground)]"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Post a Project</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    {filteredProjects.map((project) => (
                      <ProjectCard
                        key={project.id}
                        project={project}
                        isAuthenticated={Boolean(authContext)}
                        onToast={setToast}
                        onEdit={(p) => {
                          setEditingProject(p);
                          switchSection('post');
                        }}
                        onDelete={(p) => setDeletingProject(p)}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Sidebar: Project Leaderboard & Tech Quick Filters */}
              <aside className="space-y-6 lg:col-span-4">
                <div className="liquid-panel p-5 space-y-4">
                  <div className="flex items-center gap-2 border-b border-[var(--glass-stroke)] pb-3">
                    <Trophy className="h-4 w-4 text-amber-500" />
                    <h3 className="font-serif text-xl font-medium text-[var(--text-primary)]">
                      Project Leaderboard
                    </h3>
                  </div>

                  {bundle.leaderboard.length === 0 ? (
                    <p className="text-xs text-[var(--text-secondary)]">
                      Publish a project and gather likes, bookmarks, and unique views to rank here.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {bundle.leaderboard.slice(0, 7).map((entry) => (
                        <Link
                          key={entry.projectId}
                          href={`/teams/projects/${entry.projectId}`}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-3 transition-colors hover:border-[var(--accent-border)]"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={cn(
                                'flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold',
                                entry.rank <= 3
                                  ? 'bg-amber-500/18 text-amber-700 dark:text-amber-300'
                                  : 'bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)]',
                              )}
                            >
                              #{entry.rank}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                                {entry.title}
                              </p>
                              <p className="truncate text-[11px] text-[var(--text-muted)]">
                                {entry.teamUsername || entry.ownerName}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-[11px] font-semibold text-[var(--accent)]">
                            {entry.score} pts
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                {/* Popular Stack Filter Chips */}
                <div className="liquid-panel p-5 space-y-3">
                  <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
                    Filter by Technology
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {['Next.js', 'Python', 'React', 'TypeScript', 'Supabase', 'AI/ML', 'Cybersecurity', 'Docker'].map(
                      (tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setTechFilter(techFilter === tag ? '' : tag)}
                          className={cn(
                            'rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
                            techFilter === tag
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                              : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-border)]',
                          )}
                        >
                          {tag}
                        </button>
                      ),
                    )}
                  </div>
                </div>
              </aside>
            </div>
          </div>
        )}

        {/* SECTION 4: MY TEAMS + BOOKMARKS + ACHIEVEMENT BADGES */}
        {section === 'my-teams' && (
          <div className="space-y-8">
            {!authContext ? (
              <div className="liquid-panel p-8 text-center space-y-4">
                <FolderGit2 className="mx-auto h-10 w-10 text-[var(--accent)]" />
                <h2 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
                  Sign In to Open Your Teams &amp; Workspaces
                </h2>
                <p className="mx-auto max-w-md text-xs text-[var(--text-secondary)]">
                  Access sprint task boards, team discussions, shared files, role management, and bookmarked projects.
                </p>
                <LiquidLinkButton href="/login?next=/teams?section=my-teams" variant="primary">
                  Sign In
                </LiquidLinkButton>
              </div>
            ) : (
              <>
                {/* My Teams Grid */}
                <section className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
                      My Teams &amp; Workspaces ({bundle.myTeams.length})
                    </h2>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => switchSection('create')}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-foreground)]"
                      >
                        <PlusCircle className="h-3.5 w-3.5" />
                        <span>Create Team</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => switchSection('explore')}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 text-xs font-semibold text-[var(--text-primary)]"
                      >
                        Join Existing
                      </button>
                    </div>
                  </div>

                  {bundle.myTeams.length === 0 ? (
                    <div className="liquid-panel p-10 text-center space-y-3">
                      <Users className="mx-auto h-9 w-9 text-[var(--text-muted)]" />
                      <h3 className="font-serif text-xl font-medium text-[var(--text-primary)]">
                        You haven&apos;t joined or created a team yet
                      </h3>
                      <p className="mx-auto max-w-md text-xs text-[var(--text-secondary)]">
                        Launch a 4-step team workspace or enter an invitation code in Join / Explore.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                      {bundle.myTeams.map((team) => {
                        const logoUrl = buildTeamsMediaUrl(team.logoPath);
                        return (
                          <div
                            key={team.id}
                            className="liquid-card liquid-card-hover flex flex-col justify-between p-5 space-y-4"
                          >
                            <div className="space-y-3">
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                  {logoUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={logoUrl}
                                      alt={team.name}
                                      className="h-11 w-11 rounded-2xl border border-[var(--glass-stroke)] object-cover"
                                    />
                                  ) : (
                                    <UserAvatar name={team.name} size="md" className="rounded-2xl" />
                                  )}
                                  <div className="min-w-0">
                                    <h3 className="truncate font-serif text-lg font-medium text-[var(--text-primary)]">
                                      {team.name}
                                    </h3>
                                    <p className="truncate font-mono text-xs text-[var(--accent)]">
                                      {team.username}
                                    </p>
                                  </div>
                                </div>

                                <span className="shrink-0 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[var(--accent)]">
                                  {team.viewerRole?.replace('_', ' ')}
                                </span>
                              </div>

                              <p className="text-xs font-medium text-[var(--text-primary)]">
                                {team.projectTitle}
                              </p>

                              {/* Progress Bar */}
                              <div>
                                <div className="mb-1 flex justify-between text-[11px] text-[var(--text-secondary)]">
                                  <span>Project Progress</span>
                                  <span className="font-mono font-semibold text-[var(--text-primary)]">
                                    {team.projectProgress}%
                                  </span>
                                </div>
                                <div className="h-2 overflow-hidden rounded-full bg-[var(--glass-surface-subtle)]">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)]"
                                    style={{ width: `${team.projectProgress}%` }}
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center justify-between border-t border-[var(--glass-stroke)] pt-3">
                              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                                {team.memberCount}/{team.maxMembers} members
                              </span>
                              <Link
                                href={`/teams/${team.id}`}
                                className="inline-flex h-8 items-center gap-1 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-3.5 text-xs font-semibold text-white shadow-sm"
                              >
                                <span>Open Workspace</span>
                                <ArrowRight className="h-3.5 w-3.5" />
                              </Link>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Achievement Badges */}
                <section className="liquid-panel p-6 space-y-4">
                  <div className="flex items-center gap-2">
                    <Award className="h-5 w-5 text-[var(--accent)]" />
                    <h2 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
                      Builder Achievement Badges
                    </h2>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {bundle.achievements.map((badge) => (
                      <div
                        key={badge.slug}
                        className={cn(
                          'rounded-2xl border p-4 transition-all',
                          badge.earned
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                            : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] opacity-80',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-[var(--text-primary)]">
                            {badge.name}
                          </span>
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase',
                              badge.earned
                                ? 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300'
                                : 'bg-[var(--glass-surface-strong)] text-[var(--text-muted)]',
                            )}
                          >
                            {badge.earned ? 'Earned' : 'Locked'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">
                          {badge.description}
                        </p>
                        <p className="mt-2 font-mono text-[10px] text-[var(--accent)]">
                          {badge.progressText}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Bookmarked Projects */}
                <section className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Bookmark className="h-5 w-5 text-[var(--accent)]" />
                    <h2 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
                      Bookmarked Projects ({bundle.bookmarkedProjects.length})
                    </h2>
                  </div>
                  {bundle.bookmarkedProjects.length === 0 ? (
                    <p className="liquid-panel p-6 text-xs text-[var(--text-secondary)]">
                      Projects you bookmark across the showcase appear here for quick access.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                      {bundle.bookmarkedProjects.map((project) => (
                        <ProjectCard
                          key={`saved-${project.id}`}
                          project={project}
                          isAuthenticated
                          onToast={setToast}
                        />
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        )}
      </div>

      {/* Delete Project Confirm Modal */}
      <AdminConfirmModal
        open={Boolean(deletingProject)}
        title="Delete Showcased Project?"
        description={
          deletingProject
            ? `Remove "${deletingProject.title}" and its uploaded screenshots/videos permanently?`
            : ''
        }
        confirmLabel="Delete Project"
        destructive
        busy={deleteBusy}
        onCancel={() => !deleteBusy && setDeletingProject(null)}
        onConfirm={handleConfirmDeleteProject}
      />
    </div>
  );
}
