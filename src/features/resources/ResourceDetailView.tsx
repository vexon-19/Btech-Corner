'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  Download,
  Eye,
  EyeOff,
  Flag,
  Globe2,
  Loader2,
  Lock,
  ShieldAlert,
  ThumbsUp,
} from 'lucide-react';
import { PopIn } from '@/components/ui/MotionPrimitives';
import { IdentityBadge } from '@/components/ui/IdentityBadge';
import { DocumentPreviewViewer } from '@/features/resources/DocumentPreviewViewer';
import type { LibraryResourceItem, ResourceDetailData } from '@/types/resources';
import { REPORT_REASONS } from '@/lib/validations/resource';
import { cn } from '@/lib/utils';

export function ResourceDetailView({
  detail,
  relatedResources = [],
  viewerWatermark = 'Guest Preview · BTech Corner',
}: {
  detail: ResourceDetailData;
  relatedResources?: LibraryResourceItem[];
  viewerWatermark?: string;
}) {
  const { resource, viewerState } = detail;

  const [bookmarked, setBookmarked] = useState(viewerState.hasBookmarked);
  const [voted, setVoted] = useState(viewerState.hasVoted);
  const [helpfulCount, setHelpfulCount] = useState(resource.helpfulCount);
  const [downloadCount, setDownloadCount] = useState(resource.downloadCount);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const isPreviewOnly = !resource.allowDownload;

  const handleBookmark = async () => {
    setActionNotice(null);
    try {
      const res = await fetch(`/api/resources/${resource.id}/bookmark`, { method: 'POST' });
      const json = (await res.json().catch(() => ({}))) as { bookmarked?: boolean; error?: string };
      if (!res.ok) {
        setActionNotice(json.error || 'Sign in to bookmark resources.');
        return;
      }
      setBookmarked(Boolean(json.bookmarked));
      setActionNotice(json.bookmarked ? 'Saved to your bookmarks.' : 'Removed from bookmarks.');
    } catch {
      setActionNotice('Network error while updating bookmark.');
    }
  };

  const handleVote = async () => {
    setActionNotice(null);
    try {
      const res = await fetch(`/api/resources/${resource.id}/vote`, { method: 'POST' });
      const json = (await res.json().catch(() => ({}))) as {
        voted?: boolean;
        helpfulCount?: number;
        error?: string;
      };
      if (!res.ok) {
        setActionNotice(json.error || 'Sign in to vote helpful.');
        return;
      }
      setVoted(Boolean(json.voted));
      if (typeof json.helpfulCount === 'number') {
        setHelpfulCount(json.helpfulCount);
      }
    } catch {
      setActionNotice('Network error while updating helpful vote.');
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingReport(true);
    setActionNotice(null);
    try {
      const res = await fetch(`/api/resources/${resource.id}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reportReason, details: reportDetails }),
      });
      const json = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) {
        setActionNotice(json.error || 'Sign in to report resources.');
        return;
      }
      setReportOpen(false);
      setReportDetails('');
      setActionNotice(json.message || 'Report submitted.');
    } catch {
      setActionNotice('Network error while submitting report.');
    } finally {
      setSubmittingReport(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/resources"
          className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--accent)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Resource Library</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {isPreviewOnly && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/10 px-3 py-1 font-mono text-[10px] tracking-[0.14em] uppercase text-amber-700 dark:text-amber-300">
              <Lock className="h-3 w-3" aria-hidden="true" />
              <span>Preview-Only Policy</span>
            </span>
          )}
          {!resource.showIdentity && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3 py-1 font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--text-secondary)]">
              <EyeOff className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
              <span>Anonymous Submission</span>
            </span>
          )}
          {resource.status !== 'approved' && (
            <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--accent)]">
              Preview Mode · Status: {resource.status.replace('_', ' ')}
            </span>
          )}
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Metadata & Document Viewer */}
        <div className="space-y-6 lg:col-span-8">
          <div className="liquid-card p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.14em]">
              <span className="text-[var(--accent)]">{resource.categoryName}</span>
              <span className="text-[var(--text-muted)]">·</span>
              <span className="text-[var(--text-secondary)]">{resource.resourceType}</span>
              <span className="text-[var(--text-muted)]">·</span>
              <span className="text-[var(--text-secondary)]">{resource.academicSession}</span>
            </div>

            <h1 className="mt-3 font-serif text-3xl leading-tight font-medium text-[var(--text-primary)] sm:text-4xl">
              {resource.title}
            </h1>

            <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
              {resource.description}
            </p>

            {resource.tags.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-2">
                {resource.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1 font-mono text-[11px] text-[var(--text-secondary)]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Inline Multi-Format Document Preview */}
          <div className="space-y-2">
            <DocumentPreviewViewer
              resourceId={resource.id}
              title={resource.title}
              mimeType={resource.fileMimeType}
              fileSizeBytes={resource.fileSizeBytes}
              allowDownload={resource.allowDownload}
              isModeratorOrAdmin={viewerState.isModeratorOrAdmin}
              viewerWatermark={viewerWatermark}
            />

            {isPreviewOnly && (
              <div className="liquid-card flex items-start gap-2 px-5 py-3 text-[11px] text-[var(--text-secondary)]">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                <span>
                  Preview-only mode is enabled for this resource. Direct downloads are restricted by
                  the uploader or administrator, and a viewer watermark overlay is active. Visual
                  watermarks deter casual copying but cannot prevent OS or device screenshots.
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Actions & Academic Spec */}
        <aside className="space-y-6 lg:col-span-4">
          <div className="liquid-card p-6">
            <div className="space-y-3">
              {resource.allowDownload ? (
                <a
                  href={`/api/resources/${resource.id}/file?mode=download`}
                  onClick={() => {
                    if (resource.status === 'approved') {
                      setDownloadCount((prev) => prev + 1);
                    }
                  }}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-5 text-xs font-semibold tracking-wider uppercase text-[var(--accent-foreground)] shadow-[0_8px_20px_-6px_var(--accent-glow)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-8px_var(--accent-glow)] active:scale-[0.965]"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Download Resource</span>
                </a>
              ) : (
                <div className="rounded-2xl border border-amber-500/35 bg-amber-500/8 p-4 text-xs text-[var(--text-primary)]">
                  <div className="flex items-center gap-2 font-semibold text-amber-700 dark:text-amber-300">
                    <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Preview-Only Material</span>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-[var(--text-secondary)]">
                    Downloading has been disabled for this resource by the contributor or
                    administrator. You can read and review it directly in the preview viewer.
                  </p>
                </div>
              )}

              {resource.status === 'approved' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleVote}
                    className={cn(
                      'inline-flex h-10 items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-all',
                      voted
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)]',
                    )}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Helpful ({helpfulCount})</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleBookmark}
                    className={cn(
                      'inline-flex h-10 items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-all',
                      bookmarked
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)]',
                    )}
                  >
                    <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{bookmarked ? 'Saved' : 'Bookmark'}</span>
                  </button>
                </div>
              )}
            </div>

            {actionNotice && (
              <PopIn
                immediate
                scale={0.95}
                className="mt-4 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]"
              >
                {actionNotice}
              </PopIn>
            )}

            <dl className="mt-6 divide-y divide-[var(--glass-stroke)] border-t border-[var(--glass-stroke)] text-xs">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[var(--text-secondary)]">Subject</dt>
                <dd className="text-right font-medium text-[var(--text-primary)]">
                  {resource.subjectName}
                </dd>
              </div>
              {resource.unitLabel && (
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-[var(--text-secondary)]">Unit</dt>
                  <dd className="text-right font-medium text-[var(--text-primary)]">
                    {resource.unitLabel}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[var(--text-secondary)]">College</dt>
                <dd className="text-right font-medium text-[var(--text-primary)]">
                  {resource.collegeShortName}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[var(--text-secondary)]">Branch</dt>
                <dd className="text-right font-medium text-[var(--text-primary)]">
                  {resource.branchName}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[var(--text-secondary)]">Visibility</dt>
                <dd className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
                  {resource.isCollegeWide ? (
                    <>
                      <Globe2 className="h-3 w-3 text-sky-500" aria-hidden="true" />
                      <span>All Branches</span>
                    </>
                  ) : (
                    <span>Specific Branch</span>
                  )}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[var(--text-secondary)]">Semester</dt>
                <dd className="text-right font-medium text-[var(--text-primary)]">
                  {resource.semesterLabel}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[var(--text-secondary)]">Download Access</dt>
                <dd className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
                  {resource.allowDownload ? (
                    <>
                      <Download className="h-3 w-3 text-emerald-500" aria-hidden="true" />
                      <span>Allowed</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-3 w-3 text-amber-500" aria-hidden="true" />
                      <span>Preview Only</span>
                    </>
                  )}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[var(--text-secondary)]">Contributor</dt>
                <dd className="text-right font-medium text-[var(--text-primary)]">
                  {resource.uploaderId && (resource.showIdentity || viewerState.isModeratorOrAdmin) ? (
                    <Link
                      href={`/contributors/${resource.uploaderId}`}
                      className="inline-flex items-center gap-1 hover:text-[var(--accent)] hover:underline"
                    >
                      <span>{resource.contributorName}</span>
                      <IdentityBadge
                        isSuperAdmin={resource.uploaderIsVerifiedSuperAdmin}
                        isCollegeRep={resource.uploaderIsVerifiedRep}
                        size="xs"
                      />
                    </Link>
                  ) : (
                    <span>{resource.contributorName}</span>
                  )}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[var(--text-secondary)]">Downloads</dt>
                <dd className="font-mono font-semibold text-[var(--text-primary)]">
                  {downloadCount}
                </dd>
              </div>
            </dl>

            {resource.status === 'approved' && (
              <div className="mt-5 border-t border-[var(--glass-stroke)] pt-4">
                <button
                  type="button"
                  onClick={() => setReportOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-red-500"
                >
                  <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Report an issue with this file</span>
                </button>

                {reportOpen && (
                  <form
                    onSubmit={handleReportSubmit}
                    className="mt-4 space-y-3 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4"
                  >
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--text-primary)]">
                        Reason
                      </label>
                      <select
                        value={reportReason}
                        onChange={(e) => setReportReason(e.target.value)}
                        className="liquid-input mt-1 h-9 w-full px-2.5 text-xs"
                      >
                        {REPORT_REASONS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--text-primary)]">
                        Additional Details
                      </label>
                      <textarea
                        rows={2}
                        value={reportDetails}
                        onChange={(e) => setReportDetails(e.target.value)}
                        placeholder="Describe what is incorrect or needs review..."
                        className="liquid-input mt-1 w-full p-2 text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submittingReport}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-red-600 px-4 text-[11px] font-semibold uppercase text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-red-700 active:scale-[0.965] disabled:opacity-60"
                    >
                      {submittingReport && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      )}
                      <span>{submittingReport ? 'Submitting...' : 'Submit Report'}</span>
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {relatedResources.length > 0 && (
        <section className="space-y-4 border-t border-[var(--glass-stroke)] pt-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">
                Continue Studying
              </p>
              <h2 className="mt-1 font-serif text-2xl font-medium text-[var(--text-primary)]">
                Related Resources
              </h2>
            </div>
            <Link
              href="/resources"
              className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[var(--accent)] hover:underline"
            >
              <span>Browse Library</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {relatedResources.map((item) => (
              <Link
                key={item.id}
                href={`/resources/${item.id}`}
                className="liquid-card liquid-card-hover group flex flex-col justify-between p-5"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5 font-mono text-[10px] uppercase tracking-wider">
                    <span className="text-[var(--accent)]">{item.categoryName}</span>
                    {item.isCollegeWide ? (
                      <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-300">
                        <Globe2 className="h-2.5 w-2.5" aria-hidden="true" />
                        <span>All Branches</span>
                      </span>
                    ) : (
                      <span className="text-[var(--text-muted)]">{item.branchShortName}</span>
                    )}
                  </div>
                  <h3 className="mt-2 line-clamp-2 font-serif text-base font-medium leading-snug text-[var(--text-primary)] group-hover:text-[var(--accent)]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
                    {item.subjectName} · {item.semesterLabel}
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-[var(--glass-stroke)] pt-2.5 font-mono text-[10px] text-[var(--text-muted)]">
                  <span>{item.downloadCount} downloads</span>
                  <span className="text-[var(--accent)]">Open →</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
