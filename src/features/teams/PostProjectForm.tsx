'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Film,
  ImagePlus,
  Loader2,
  Plus,
  Rocket,
  Upload,
  X,
} from 'lucide-react';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { PROJECT_CATEGORIES, PROJECT_STATUS_OPTIONS } from '@/lib/validations/teams';
import { cn } from '@/lib/utils';
import type { ProjectCardItem, ProjectStatus, TeamSummaryItem } from '@/types/teams';

const QUICK_TECH_CHIPS = [
  'Next.js',
  'TypeScript',
  'React',
  'Tailwind CSS',
  'Python',
  'Supabase',
  'PostgreSQL',
  'Node.js',
  'TensorFlow',
  'Docker',
  'Cybersecurity',
  'C++',
];

export function PostProjectForm({
  myTeams,
  initialProject,
  onSuccess,
  onCancel,
}: {
  myTeams: TeamSummaryItem[];
  initialProject?: ProjectCardItem | null;
  onSuccess?: (projectId: string) => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const isEditing = Boolean(initialProject);

  const eligibleTeams = myTeams.filter(
    (t) => t.viewerRole && t.viewerRole !== 'viewer' && t.status === 'active',
  );

  const [title, setTitle] = useState(initialProject?.title ?? '');
  const [description, setDescription] = useState(initialProject?.description ?? '');
  const [category, setCategory] = useState<string>(
    initialProject?.category ?? PROJECT_CATEGORIES[0],
  );
  const [projectStatus, setProjectStatus] = useState<ProjectStatus>(
    initialProject?.projectStatus ?? 'in_progress',
  );
  const [technologies, setTechnologies] = useState<string[]>(
    initialProject?.technologies ?? ['Next.js', 'TypeScript'],
  );
  const [techInput, setTechInput] = useState('');
  const [teamId, setTeamId] = useState(initialProject?.teamId ?? '');
  const [teamMembersText, setTeamMembersText] = useState(
    initialProject?.teamMembersDisplay?.map((m) => `${m.name} (${m.role})`).join(', ') ?? '',
  );
  const [githubUrl, setGithubUrl] = useState(initialProject?.githubUrl ?? '');
  const [liveUrl, setLiveUrl] = useState(initialProject?.liveUrl ?? '');
  const [demoVideoUrl, setDemoVideoUrl] = useState(initialProject?.demoVideoUrl ?? '');

  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [screenshots, setScreenshots] = useState<File[]>([]);
  const [demoVideoFile, setDemoVideoFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const addTech = (raw: string) => {
    const clean = raw.trim().slice(0, 36);
    if (!clean) return;
    if (technologies.some((t) => t.toLowerCase() === clean.toLowerCase())) return;
    if (technologies.length >= 20) return;
    setTechnologies((prev) => [...prev, clean]);
    setTechInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const formData = new FormData();
      formData.append('title', title);
      formData.append('description', description);
      formData.append('category', category);
      formData.append('projectStatus', projectStatus);
      formData.append('technologies', technologies.join(','));
      formData.append('teamId', teamId);
      formData.append('teamMembersText', teamMembersText);
      formData.append('githubUrl', githubUrl);
      formData.append('liveUrl', liveUrl);
      formData.append('demoVideoUrl', demoVideoUrl);

      if (thumbnailFile) formData.append('thumbnail', thumbnailFile);
      for (const shot of screenshots.slice(0, 4)) {
        formData.append('screenshots', shot);
      }
      if (demoVideoFile) formData.append('demoVideo', demoVideoFile);

      const endpoint = isEditing
        ? `/api/teams/projects/${initialProject!.id}`
        : '/api/teams/projects';
      const res = await fetch(endpoint, {
        method: isEditing ? 'PATCH' : 'POST',
        body: formData,
      });
      const json = (await res.json()) as {
        success?: boolean;
        projectId?: string;
        detailPath?: string;
        error?: string;
      };

      if (!res.ok || !json.success) {
        setErrorMsg(json.error || 'Could not save project.');
        return;
      }

      const targetId = json.projectId ?? initialProject!.id;
      setSuccessMsg(
        isEditing
          ? 'Project details updated cleanly!'
          : 'Project showcased cleanly! Redirecting to showcase...',
      );
      router.refresh();
      if (onSuccess) {
        onSuccess(targetId);
      } else if (!isEditing && json.detailPath) {
        router.push(json.detailPath);
      }
    } catch {
      setErrorMsg('Network error submitting project.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="liquid-panel p-6 sm:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--glass-stroke)] pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-[var(--accent)]">
            <Rocket className="h-3 w-3" aria-hidden="true" />
            <span>{isEditing ? 'Edit Project Showcase' : 'Post & Showcase Project'}</span>
          </span>
          <h2 className="mt-2 font-serif text-2xl font-medium text-[var(--text-primary)]">
            {isEditing ? 'Update Project Details' : 'Publish Your Engineering Project'}
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Share builds, live demos, GitHub repositories, and screenshots with IPS Academy &amp; BTech Corner peers.
          </p>
        </div>
        {onCancel && (
          <LiquidButton type="button" variant="secondary" size="sm" onClick={onCancel}>
            Cancel
          </LiquidButton>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/35 bg-red-500/12 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300"
        >
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/12 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="md:col-span-2">
          <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
            Project Title *
          </label>
          <input
            required
            minLength={3}
            maxLength={140}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., CampusNet AI — Smart Attendance & Study Analytics"
            className="liquid-input h-11 px-3.5 text-sm"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
            Category *
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="liquid-input h-11 px-3 text-sm"
          >
            {PROJECT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
            Project Status *
          </label>
          <select
            value={projectStatus}
            onChange={(e) => setProjectStatus(e.target.value as ProjectStatus)}
            className="liquid-input h-11 px-3 text-sm"
          >
            {PROJECT_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
            Project Description *
          </label>
          <textarea
            required
            rows={4}
            minLength={20}
            maxLength={4000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the engineering problem you solved, system architecture, key features, and learnings..."
            className="liquid-input p-3.5 text-sm"
          />
        </div>

        {/* Technologies */}
        <div className="md:col-span-2 space-y-2.5">
          <label className="block text-xs font-semibold text-[var(--text-primary)]">
            Technologies Used *
          </label>
          <div className="flex gap-2">
            <input
              value={techInput}
              onChange={(e) => setTechInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addTech(techInput);
                }
              }}
              placeholder="Type a technology and press Enter (e.g., Next.js, FastAPI)"
              className="liquid-input h-10 flex-1 px-3 text-xs"
            />
            <LiquidButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => addTech(techInput)}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </LiquidButton>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {technologies.map((tech) => (
              <span
                key={tech}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent)]"
              >
                <span>{tech}</span>
                <button
                  type="button"
                  onClick={() => setTechnologies((prev) => prev.filter((item) => item !== tech))}
                  aria-label={`Remove ${tech}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {QUICK_TECH_CHIPS.map((chip) => {
              const selected = technologies.some((t) => t.toLowerCase() === chip.toLowerCase());
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => !selected && addTech(chip)}
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 text-[11px] transition-colors',
                    selected
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-border)]',
                  )}
                >
                  + {chip}
                </button>
              );
            })}
          </div>
        </div>

        {/* Linked Team & Credits */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
            Linked Team (Optional)
          </label>
          <select
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
            className="liquid-input h-11 px-3 text-sm"
          >
            <option value="">Solo / Individual Showcase</option>
            {eligibleTeams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.username})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
            Team Members / Contributors
          </label>
          <input
            value={teamMembersText}
            onChange={(e) => setTeamMembersText(e.target.value)}
            placeholder="e.g., Shivanshu Soni (Backend), Aditi Sharma (UI/UX)"
            className="liquid-input h-11 px-3.5 text-sm"
          />
        </div>

        {/* Links */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
            GitHub Repository URL
          </label>
          <input
            type="url"
            value={githubUrl}
            onChange={(e) => setGithubUrl(e.target.value)}
            placeholder="https://github.com/username/project-repo"
            className="liquid-input h-11 px-3.5 text-sm"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
            Live Project URL
          </label>
          <input
            type="url"
            value={liveUrl}
            onChange={(e) => setLiveUrl(e.target.value)}
            placeholder="https://your-project.vercel.app"
            className="liquid-input h-11 px-3.5 text-sm"
          />
        </div>

        {/* Media Uploads */}
        <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
            <ImagePlus className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Project Thumbnail (PNG/JPEG/WEBP, max 5 MB)</span>
          </label>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => setThumbnailFile(e.target.files?.[0] ?? null)}
            className="mt-1 block w-full text-xs text-[var(--text-secondary)] file:mr-3 file:rounded-full file:border file:border-[var(--accent-border)] file:bg-[var(--accent-soft)] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[var(--accent)]"
          />
          {thumbnailFile && (
            <p className="mt-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
              Selected: {thumbnailFile.name}
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
            <ImagePlus className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Screenshots (Up to 4 images, max 5 MB each)</span>
          </label>
          <input
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => setScreenshots(Array.from(e.target.files ?? []).slice(0, 4))}
            className="mt-1 block w-full text-xs text-[var(--text-secondary)] file:mr-3 file:rounded-full file:border file:border-[var(--accent-border)] file:bg-[var(--accent-soft)] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[var(--accent)]"
          />
          {screenshots.length > 0 && (
            <p className="mt-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
              {screenshots.length} screenshot(s) ready
            </p>
          )}
        </div>

        <div>
          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
            <Film className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Optional Demo Video Upload (MP4/WebM, max 25 MB)</span>
          </label>
          <input
            type="file"
            accept="video/mp4,video/webm"
            onChange={(e) => setDemoVideoFile(e.target.files?.[0] ?? null)}
            className="liquid-input h-11 p-2 text-xs text-[var(--text-secondary)] file:mr-3 file:rounded-full file:border file:border-[var(--accent-border)] file:bg-[var(--accent-soft)] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-[var(--accent)]"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
            Or External Demo Video URL (YouTube / Loom)
          </label>
          <input
            type="url"
            value={demoVideoUrl}
            onChange={(e) => setDemoVideoUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=..."
            className="liquid-input h-11 px-3.5 text-sm"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--glass-stroke)] pt-4">
        <LiquidButton type="submit" variant="primary" size="lg" disabled={submitting}>
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{isEditing ? 'Saving Changes...' : 'Publishing Project...'}</span>
            </>
          ) : (
            <>
              <Upload className="h-4 w-4" />
              <span>{isEditing ? 'Save Project Updates' : 'Publish Project Showcase'}</span>
            </>
          )}
        </LiquidButton>
      </div>
    </form>
  );
}
