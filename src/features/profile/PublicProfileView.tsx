'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Award,
  BadgeCheck,
  Building2,
  Calendar,
  ExternalLink,
  Eye,
  Heart,
  MapPin,
  MessageSquare,
  Rocket,
  Share2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type { PublicStudentProfileData } from '@/lib/student-profiles';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { IdentityBadge } from '@/components/ui/IdentityBadge';
import { cn } from '@/lib/utils';

interface PublicProfileViewProps {
  profile: PublicStudentProfileData;
  isAuthenticated: boolean;
}

export function PublicProfileView({ profile, isAuthenticated }: PublicProfileViewProps) {
  const [following, setFollowing] = useState(profile.isFollowedByViewer);
  const [followersCount, setFollowersCount] = useState(profile.followersCount);
  const [followLoading, setFollowLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'projects' | 'posts' | 'credentials'>('overview');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const handleToggleFollow = async () => {
    if (!isAuthenticated) {
      showToast('Please sign in to follow students.');
      return;
    }
    if (followLoading) return;
    setFollowLoading(true);
    try {
      const res = await fetch('/api/profile/follow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUserId: profile.id }),
      });
      const json = (await res.json()) as {
        following?: boolean;
        followersCount?: number;
        error?: string;
      };
      if (!res.ok) {
        showToast(json.error || 'Could not update follow status.');
        return;
      }
      setFollowing(Boolean(json.following));
      if (typeof json.followersCount === 'number') setFollowersCount(json.followersCount);
      showToast(json.following ? `Following ${profile.fullName}` : `Unfollowed ${profile.fullName}`);
    } catch {
      showToast('Network error updating follow status.');
    } finally {
      setFollowLoading(false);
    }
  };

  const handleShare = async () => {
    const sharePath = profile.username ? `/@${profile.username}` : `/u/${profile.id}`;
    const fullUrl = `${window.location.origin}${sharePath}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      showToast('Profile link copied to clipboard.');
    } catch {
      showToast(fullUrl);
    }
  };

  const achievements = profile.credentials.filter((c) => c.entryType === 'achievement');
  const certificates = profile.credentials.filter((c) => c.entryType === 'certificate');
  const joinedLabel = new Intl.DateTimeFormat('en-IN', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(profile.createdAt));

  return (
    <div className="relative min-h-[82vh] overflow-hidden border-b border-[var(--glass-stroke)] py-8 sm:py-12">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 left-1/4 h-96 w-96 rounded-full bg-[var(--ambient-sky)] blur-3xl opacity-70" />
        <div className="absolute right-1/4 bottom-0 h-80 w-80 rounded-full bg-[var(--ambient-violet)] blur-3xl opacity-65" />
      </div>

      {toast && (
        <div
          role="status"
          className="fixed right-5 bottom-6 z-50 rounded-full border border-[var(--accent-border)] bg-[var(--glass-surface-strong)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] shadow-lg backdrop-blur-xl"
        >
          {toast}
        </div>
      )}

      <div className="relative mx-auto max-w-[1200px] space-y-6 px-5 sm:px-8">
        {/* Profile Header Card */}
        <section className="liquid-card overflow-hidden">
          <div className="relative h-40 w-full overflow-hidden border-b border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] sm:h-56">
            {profile.coverImageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.coverImageUrl}
                alt={`${profile.fullName} cover banner`}
                className="h-full w-full object-cover"
              />
            ) : (
              <>
                <div className="editorial-grid-bg absolute inset-0 opacity-70" />
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(125deg, var(--accent-soft) 0%, transparent 55%, rgba(99, 102, 241, 0.14) 100%)',
                  }}
                />
              </>
            )}
            <div className="absolute top-4 right-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleShare()}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 text-xs font-medium text-[var(--text-primary)] backdrop-blur-xl transition hover:border-[var(--accent)]"
              >
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Share</span>
              </button>
            </div>
          </div>

          <div className="px-6 pb-7 sm:px-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
                <div className="-mt-14 shrink-0 self-start sm:-mt-16">
                  <UserAvatar
                    name={profile.fullName}
                    avatarUrl={profile.avatarUrl}
                    size="hero"
                    className="ring-4 ring-[var(--glass-surface-strong)] shadow-lg"
                  />
                </div>
                <div className="space-y-1.5 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-serif text-3xl font-medium tracking-tight text-[var(--text-primary)]">
                      {profile.fullName}
                    </h1>
                    <IdentityBadge
                      isSuperAdmin={profile.isVerifiedSuperAdmin}
                      isCollegeRep={profile.isVerifiedCollegeRep}
                      size="md"
                      showLabel
                    />
                    {profile.isVerified && (
                      <span
                        title="Verified engineering student"
                        className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                      >
                        <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Verified Student
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
                    {profile.username && (
                      <span className="font-mono font-medium text-[var(--accent)]">
                        @{profile.username}
                      </span>
                    )}
                    <span>
                      {profile.courseType}
                      {profile.branchLabel ? ` · ${profile.branchLabel}` : ''}
                    </span>
                    {profile.academicYear && (
                      <span>
                        Year {profile.academicYear}
                        {profile.graduationYear ? ` · Class of ${profile.graduationYear}` : ''}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-[var(--text-secondary)]">
                    {profile.college && (
                      <Link
                        href={`/colleges/${encodeURIComponent(profile.college.id)}`}
                        className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)] hover:text-[var(--accent)]"
                      >
                        {profile.college.logoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={profile.college.logoUrl}
                            alt=""
                            className="h-4 w-4 rounded-sm object-cover"
                          />
                        ) : (
                          <Building2 className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                        )}
                        <span>{profile.college.name}</span>
                      </Link>
                    )}
                    {(profile.cityName || profile.stateName) && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                        {[profile.cityName, profile.stateName].filter(Boolean).join(', ')}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                      Joined {joinedLabel}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {profile.isOwner ? (
                  <Link
                    href="/profile"
                    className="inline-flex h-10 items-center gap-2 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-5 text-xs font-semibold text-[var(--accent-foreground)] shadow-[0_8px_20px_-6px_var(--accent-glow)]"
                  >
                    Manage My Profile
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled={followLoading}
                    onClick={() => void handleToggleFollow()}
                    className={cn(
                      'inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold transition',
                      following
                        ? 'border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] text-[var(--accent-foreground)] shadow-[0_8px_20px_-6px_var(--accent-glow)]',
                    )}
                  >
                    {following ? (
                      <>
                        <UserCheck className="h-4 w-4" aria-hidden="true" />
                        Following
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-4 w-4" aria-hidden="true" />
                        Follow
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {profile.bio && (
              <p className="mt-5 max-w-3xl text-sm leading-relaxed text-[var(--text-secondary)]">
                {profile.bio}
              </p>
            )}

            {/* Social Counters */}
            <div className="mt-5 flex flex-wrap gap-3 border-t border-[var(--glass-stroke)] pt-4 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1">
                <Users className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                <strong className="text-[var(--text-primary)]">{followersCount}</strong> Followers
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1">
                <strong className="text-[var(--text-primary)]">{profile.followingCount}</strong> Following
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1">
                <Rocket className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                <strong className="text-[var(--text-primary)]">{profile.projects.length}</strong> Projects
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1">
                <MessageSquare className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                <strong className="text-[var(--text-primary)]">{profile.posts.length}</strong> Posts
              </span>
            </div>

            {/* Tabs */}
            <div className="mt-5 flex flex-wrap gap-2">
              {(
                [
                  { id: 'overview', label: 'Overview' },
                  { id: 'projects', label: `Projects (${profile.projects.length})` },
                  { id: 'posts', label: `Posts (${profile.posts.length})` },
                  {
                    id: 'credentials',
                    label: `Achievements & Certs (${profile.credentials.length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'rounded-full border px-4 py-1.5 text-xs font-semibold transition',
                    activeTab === tab.id
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Tab Content */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-1">
              <div className="liquid-card p-5">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Skills</h2>
                {profile.skills.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {profile.skills.map((s) => (
                      <span
                        key={s}
                        className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 text-xs font-medium text-[var(--text-primary)]"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[var(--text-muted)]">No skills listed yet.</p>
                )}
              </div>

              <div className="liquid-card p-5">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Interests</h2>
                {profile.interests.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {profile.interests.map((i) => (
                      <span
                        key={i}
                        className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1 text-xs text-[var(--text-secondary)]"
                      >
                        {i}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[var(--text-muted)]">No interests listed yet.</p>
                )}
              </div>

              <div className="liquid-card p-5">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Teams Joined</h2>
                {profile.teams.length > 0 ? (
                  <div className="mt-3 space-y-2.5">
                    {profile.teams.map((t) => (
                      <Link
                        key={t.id}
                        href={`/teams/${encodeURIComponent(t.id)}`}
                        className="block rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3 transition hover:border-[var(--accent-border)]"
                      >
                        <p className="text-xs font-semibold text-[var(--text-primary)]">{t.name}</p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                          @{t.username.replace(/^@/, '')} · {t.role}
                        </p>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[var(--text-muted)]">No public teams yet.</p>
                )}
              </div>
            </div>

            <div className="space-y-6 lg:col-span-2">
              <div className="liquid-card p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Featured Projects
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('projects')}
                    className="text-xs font-semibold text-[var(--accent)] hover:underline"
                  >
                    View all
                  </button>
                </div>
                {profile.projects.length > 0 ? (
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {profile.projects.slice(0, 4).map((p) => (
                      <Link
                        key={p.id}
                        href={`/teams/projects/${encodeURIComponent(p.id)}`}
                        className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 transition hover:border-[var(--accent-border)]"
                      >
                        <p className="text-sm font-semibold text-[var(--text-primary)]">{p.title}</p>
                        <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{p.category}</p>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {p.technologies.slice(0, 3).map((tech) => (
                            <span
                              key={tech}
                              className="rounded-full bg-[var(--glass-surface)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]"
                            >
                              {tech}
                            </span>
                          ))}
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-[var(--text-muted)]">No projects showcased yet.</p>
                )}
              </div>

              <div className="liquid-card p-5">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Recent Posts</h2>
                {profile.posts.length > 0 ? (
                  <div className="mt-3 space-y-3">
                    {profile.posts.slice(0, 4).map((d) => (
                      <Link
                        key={d.id}
                        href={`/community/${encodeURIComponent(d.id)}`}
                        className="block rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 transition hover:border-[var(--accent-border)]"
                      >
                        <div className="flex items-center gap-2 text-[10px] font-mono uppercase text-[var(--accent)]">
                          <span>{d.postCategory}</span>
                          <span>·</span>
                          <span>{d.feedScope === 'india' ? 'India Feed' : 'College Feed'}</span>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">{d.title}</p>
                        <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">{d.body}</p>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-[var(--text-muted)]">No community posts yet.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'projects' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {profile.projects.length > 0 ? (
              profile.projects.map((p) => (
                <Link
                  key={p.id}
                  href={`/teams/projects/${encodeURIComponent(p.id)}`}
                  className="liquid-card flex flex-col justify-between p-5 transition hover:border-[var(--accent-border)]"
                >
                  <div>
                    <span className="font-mono text-[10px] uppercase text-[var(--accent)]">
                      {p.category} · {p.status}
                    </span>
                    <h3 className="mt-1 text-base font-semibold text-[var(--text-primary)]">
                      {p.title}
                    </h3>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {p.technologies.map((tech) => (
                        <span
                          key={tech}
                          className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 text-[10px]"
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="mt-4 flex items-center gap-4 text-xs text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1">
                      <Heart className="h-3.5 w-3.5" aria-hidden="true" /> {p.likesCount}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" /> {p.viewsCount}
                    </span>
                  </div>
                </Link>
              ))
            ) : (
              <div className="liquid-card col-span-full p-8 text-center text-sm text-[var(--text-secondary)]">
                No public projects posted yet.
              </div>
            )}
          </div>
        )}

        {activeTab === 'posts' && (
          <div className="space-y-3">
            {profile.posts.length > 0 ? (
              profile.posts.map((d) => (
                <Link
                  key={d.id}
                  href={`/community/${encodeURIComponent(d.id)}`}
                  className="liquid-card block p-5 transition hover:border-[var(--accent-border)]"
                >
                  <div className="flex items-center gap-2 font-mono text-[10px] uppercase text-[var(--accent)]">
                    <span>{d.postCategory}</span>
                    <span>·</span>
                    <span>{d.feedScope === 'india' ? 'India Feed' : 'College Feed'}</span>
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-[var(--text-primary)]">{d.title}</h3>
                  <p className="mt-1.5 text-sm text-[var(--text-secondary)]">{d.body}</p>
                  <div className="mt-3 flex items-center gap-4 text-xs text-[var(--text-muted)]">
                    <span>{d.likesCount} likes</span>
                    <span>{d.replyCount} replies</span>
                  </div>
                </Link>
              ))
            ) : (
              <div className="liquid-card p-8 text-center text-sm text-[var(--text-secondary)]">
                No community posts published yet.
              </div>
            )}
          </div>
        )}

        {activeTab === 'credentials' && (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="liquid-card p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Award className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                Achievements ({achievements.length})
              </h2>
              <div className="mt-3 space-y-3">
                {achievements.length > 0 ? (
                  achievements.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3.5"
                    >
                      <p className="text-sm font-semibold text-[var(--text-primary)]">{item.title}</p>
                      {item.issuer && (
                        <p className="text-xs text-[var(--text-secondary)]">{item.issuer}</p>
                      )}
                      {item.description && (
                        <p className="mt-1 text-xs text-[var(--text-muted)]">{item.description}</p>
                      )}
                      {item.credentialUrl && (
                        <a
                          href={item.credentialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline"
                        >
                          View link <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">No achievements added yet.</p>
                )}
              </div>
            </div>

            <div className="liquid-card p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <BadgeCheck className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                Certificates ({certificates.length})
              </h2>
              <div className="mt-3 space-y-3">
                {certificates.length > 0 ? (
                  certificates.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3.5"
                    >
                      <p className="text-sm font-semibold text-[var(--text-primary)]">{item.title}</p>
                      {item.issuer && (
                        <p className="text-xs text-[var(--text-secondary)]">{item.issuer}</p>
                      )}
                      {item.description && (
                        <p className="mt-1 text-xs text-[var(--text-muted)]">{item.description}</p>
                      )}
                      {item.credentialUrl && (
                        <a
                          href={item.credentialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline"
                        >
                          Verify certificate <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">No certificates added yet.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
