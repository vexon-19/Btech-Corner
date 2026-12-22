'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Loader2,
  Maximize2,
  Minimize2,
  Presentation,
  RefreshCw,
  Search,
  StickyNote,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { PdfCanvasViewer } from '@/features/resources/PdfCanvasViewer';
import { cn } from '@/lib/utils';
import type { DocumentPreviewPayload, PptxSlidePreview } from '@/types/preview';

interface DocumentPreviewViewerProps {
  resourceId: string;
  title: string;
  mimeType: string;
  fileSizeBytes: number;
  allowDownload: boolean;
  isModeratorOrAdmin: boolean;
  viewerWatermark: string;
}

function formatBytesSimple(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function WatermarkOverlay({
  viewerWatermark,
  resourceId,
}: {
  viewerWatermark: string;
  resourceId: string;
}) {
  const shortTag = resourceId.slice(0, 8).toUpperCase();
  const stamp = `${viewerWatermark} · #${shortTag} · BTech Corner`;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden select-none"
    >
      <div className="grid h-full w-full grid-cols-2 grid-rows-3 place-items-center gap-8 opacity-[0.12] dark:opacity-[0.16]">
        {Array.from({ length: 6 }).map((_, idx) => (
          <span
            key={idx}
            className="-rotate-24 whitespace-nowrap font-mono text-[11px] font-semibold tracking-[0.16em] uppercase text-[var(--text-primary)]"
          >
            {stamp}
          </span>
        ))}
      </div>
    </div>
  );
}

function PptxSlideCanvas({
  slide,
  aspectRatio,
  previewOnly,
}: {
  slide: PptxSlidePreview;
  aspectRatio: number;
  previewOnly: boolean;
}) {
  return (
    <div
      style={{
        aspectRatio: `${aspectRatio}`,
        background: slide.backgroundCss || '#FFFFFF',
      }}
      className={cn(
        'relative w-full overflow-hidden rounded-xl border border-[var(--glass-stroke)] shadow-md',
        previewOnly && 'select-none',
      )}
    >
      {slide.elements.map((el, idx) => {
        const posStyle: React.CSSProperties = {
          position: 'absolute',
          left: `${el.xPct}%`,
          top: `${el.yPct}%`,
          width: `${el.wPct}%`,
          height: `${el.hPct}%`,
        };

        if (el.type === 'image') {
          return (
            <div key={idx} style={posStyle} className="overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={el.src}
                alt={el.alt}
                draggable={!previewOnly}
                className="h-full w-full object-contain"
              />
            </div>
          );
        }

        if (el.type === 'table') {
          return (
            <div key={idx} style={posStyle} className="overflow-auto">
              <table className="h-full w-full border-collapse text-[10px] sm:text-xs">
                <tbody>
                  {el.rows.map((row, ri) => (
                    <tr key={ri}>
                      {row.map((cell, ci) => (
                        <td
                          key={ci}
                          colSpan={cell.colSpan}
                          rowSpan={cell.rowSpan}
                          style={{
                            backgroundColor: cell.fillColor || (ri === 0 ? '#E5E7EB' : '#FFFFFF'),
                            color: cell.color || '#111827',
                          }}
                          className={cn(
                            'border border-slate-300/80 px-1.5 py-1 align-top whitespace-pre-wrap',
                            cell.bold && 'font-semibold',
                          )}
                        >
                          {cell.text}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        const justify =
          el.verticalAlign === 'middle'
            ? 'justify-center'
            : el.verticalAlign === 'bottom'
              ? 'justify-end'
              : 'justify-start';

        return (
          <div
            key={idx}
            style={{
              ...posStyle,
              backgroundColor: el.fillColor || 'transparent',
              border: el.borderColor ? `1px solid ${el.borderColor}` : undefined,
            }}
            className={cn('flex flex-col overflow-hidden px-1.5 py-0.5', justify)}
          >
            {el.paragraphs.map((p, pi) => (
              <p
                key={pi}
                style={{
                  textAlign: p.align || 'left',
                  paddingLeft: p.level ? `${p.level * 12}px` : undefined,
                }}
                className="leading-snug break-words text-slate-900"
              >
                {p.bullet && <span className="mr-1.5 opacity-80">{p.bullet}</span>}
                {p.runs.map((r, ri) => {
                  const fontSize = r.fontSizePt
                    ? `${Math.max(8, Math.min(44, r.fontSizePt * 0.72))}px`
                    : 'clamp(10px, 1.35vw, 16px)';
                  return (
                    <span
                      key={ri}
                      style={{
                        color: r.color || '#111827',
                        fontSize,
                        fontWeight: r.bold ? 700 : undefined,
                        fontStyle: r.italic ? 'italic' : undefined,
                        textDecoration: r.underline ? 'underline' : undefined,
                      }}
                    >
                      {r.text}
                    </span>
                  );
                })}
              </p>
            ))}
          </div>
        );
      })}
    </div>
  );
}

export function DocumentPreviewViewer({
  resourceId,
  title,
  mimeType,
  fileSizeBytes,
  allowDownload,
  isModeratorOrAdmin,
  viewerWatermark,
}: DocumentPreviewViewerProps) {
  const isPdf = mimeType === 'application/pdf';
  const isImage = mimeType.startsWith('image/');
  const isPreviewOnly = !allowDownload;

  const [payload, setPayload] = useState<DocumentPreviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mediaLoadError, setMediaLoadError] = useState(false);
  const [imageTriedFallback, setImageTriedFallback] = useState(false);

  // Interactive viewer state
  const [slideIdx, setSlideIdx] = useState(0);
  const [showNotes, setShowNotes] = useState(false);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [textQuery, setTextQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  const parsePreviewResponse = useCallback(
    async (res: Response): Promise<{ ok: true; data: DocumentPreviewPayload } | { ok: false; message: string }> => {
      const contentType = res.headers.get('content-type') || 'unknown';
      const contentLength = res.headers.get('content-length') || 'unknown';
      const rawText = await res.text();
      let parsed: (DocumentPreviewPayload & { error?: string; code?: string }) | null = null;
      if (rawText.trim().length > 0) {
        try {
          parsed = JSON.parse(rawText) as DocumentPreviewPayload & { error?: string; code?: string };
        } catch {
          parsed = null;
        }
      }

      if (!res.ok) {
        const message =
          parsed?.error ||
          (rawText.trim().length === 0
            ? `Preview endpoint returned HTTP ${res.status} with an empty response.`
            : `Preview endpoint returned HTTP ${res.status} (${contentType}).`);
        console.error('[BTech Corner Preview API Error]', {
          resourceId,
          status: res.status,
          contentType,
          contentLength,
          code: parsed?.code ?? null,
          bodyPreview: parsed ? undefined : rawText.slice(0, 160),
        });
        return { ok: false, message };
      }

      if (!parsed || typeof parsed !== 'object' || !('kind' in parsed)) {
        console.error('[BTech Corner Preview Invalid Payload]', {
          resourceId,
          status: res.status,
          contentType,
          contentLength,
          bodyPreview: rawText.slice(0, 160),
        });
        return {
          ok: false,
          message: `Preview endpoint returned an unexpected response format (HTTP ${res.status}, ${contentType}).`,
        };
      }

      return { ok: true, data: parsed };
    },
    [resourceId],
  );

  const loadServerPreview = useCallback(async () => {
    setLoading(true);
    setError(null);
    setMediaLoadError(false);
    setImageTriedFallback(false);
    try {
      const res = await fetch(`/api/resources/${resourceId}/preview`, { cache: 'no-store' });
      const result = await parsePreviewResponse(res);
      if (!result.ok) {
        setError(result.message);
        setPayload(null);
        return;
      }
      setPayload(result.data);
      setSlideIdx(0);
      setSheetIdx(0);
    } catch (err) {
      const detail = err instanceof Error ? `${err.name}: ${err.message}` : 'Unknown fetch error';
      console.error('[BTech Corner Preview Fetch Error]', { resourceId, detail });
      setError(`Could not reach the preview endpoint (${detail.slice(0, 140)}). Please retry.`);
      setPayload(null);
    } finally {
      setLoading(false);
    }
  }, [parsePreviewResponse, resourceId]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    fetch(`/api/resources/${resourceId}/preview`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        const result = await parsePreviewResponse(res);
        if (!active) return;
        if (!result.ok) {
          setError(result.message);
          setPayload(null);
          return;
        }
        setPayload(result.data);
        setSlideIdx(0);
        setSheetIdx(0);
        setError(null);
        setMediaLoadError(false);
        setImageTriedFallback(false);
      })
      .catch((err) => {
        if (!active || (err instanceof Error && err.name === 'AbortError')) return;
        const detail = err instanceof Error ? `${err.name}: ${err.message}` : 'Unknown fetch error';
        console.error('[BTech Corner Preview Fetch Error]', { resourceId, detail });
        setError(`Could not reach the preview endpoint (${detail.slice(0, 140)}). Please retry.`);
        setPayload(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [parsePreviewResponse, resourceId]);

  // Keyboard navigation for PPTX slides
  useEffect(() => {
    if (payload?.kind !== 'pptx') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        setSlideIdx((i) => Math.min(payload.slides.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setSlideIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [payload]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    if (!stageContainerRef.current) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await stageContainerRef.current.requestFullscreen();
      }
    } catch {
      // Ignore unsupported fullscreen API
    }
  };

  const textLines = useMemo(() => {
    if (payload?.kind !== 'text') return [];
    const lines = payload.text.split(/\r?\n/);
    const q = textQuery.trim().toLowerCase();
    if (!q) return lines.map((line, i) => ({ lineNumber: i + 1, line }));
    return lines
      .map((line, i) => ({ lineNumber: i + 1, line }))
      .filter((item) => item.line.toLowerCase().includes(q));
  }, [payload, textQuery]);

  const HeaderIcon =
    payload?.kind === 'pptx'
      ? Presentation
      : payload?.kind === 'spreadsheet'
        ? FileSpreadsheet
        : FileText;

  return (
    <div
      ref={stageContainerRef}
      className={cn(
        'liquid-card overflow-hidden',
        isFullscreen && 'bg-[var(--bg-primary)] p-2',
      )}
      onContextMenu={(e) => {
        if (isPreviewOnly) e.preventDefault();
      }}
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-5 py-3.5">
        <div className="flex items-center gap-2 font-mono text-[11px] uppercase text-[var(--text-secondary)]">
          <HeaderIcon className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          <span>Document Preview ({formatBytesSimple(fileSizeBytes)})</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(payload?.kind === 'pdf' || payload?.kind === 'pptx' || payload?.kind === 'image') && (
            <div className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-2 py-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(75, z - 25))}
                aria-label="Zoom out"
                className="p-0.5 text-[var(--text-secondary)] hover:text-[var(--accent)]"
              >
                <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span className="min-w-[38px] text-center font-mono text-[10px]">{zoom}%</span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(200, z + 25))}
                aria-label="Zoom in"
                className="p-0.5 text-[var(--text-secondary)] hover:text-[var(--accent)]"
              >
                <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {(payload?.kind === 'pdf' ||
            payload?.kind === 'image' ||
            payload?.kind === 'pptx' ||
            payload?.kind === 'docx' ||
            payload?.kind === 'spreadsheet') && (
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen preview'}
              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          )}

          {allowDownload && (
            <a
              href={`/api/resources/${resourceId}/file?mode=download`}
              className="inline-flex h-7 items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-2.5 font-mono text-[10px] font-semibold uppercase text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              <Download className="h-3 w-3" aria-hidden="true" />
              <span className="hidden sm:inline">Download</span>
            </a>
          )}

          {(isPdf || isImage) && (!isPreviewOnly || isModeratorOrAdmin) && (
            <a
              href={`/api/resources/${resourceId}/file?mode=preview`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-mono text-[11px] uppercase text-[var(--accent)] hover:underline"
            >
              <span>{isPreviewOnly ? 'Staff Full View' : 'Open Full View'}</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>

      {/* Body */}
      {loading ? (
        <div className="flex h-[420px] flex-col items-center justify-center gap-3 p-8 text-center">
          <Loader2 className="h-7 w-7 animate-spin text-[var(--accent)]" aria-hidden="true" />
          <p className="text-sm font-medium text-[var(--text-primary)]">
            Rendering secure in-platform preview...
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Files are parsed strictly on BTech Corner’s server — never sent to third-party sites.
          </p>
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center gap-3 p-10 text-center">
          <AlertTriangle className="h-8 w-8 text-amber-500" aria-hidden="true" />
          <p className="text-sm font-semibold text-[var(--text-primary)]">Preview Unavailable</p>
          <p className="max-w-lg text-xs leading-relaxed text-[var(--text-secondary)]">{error}</p>
          <div className="mt-2 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadServerPreview()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry Preview
            </button>
            {allowDownload && (
              <a
                href={`/api/resources/${resourceId}/file?mode=download`}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-foreground)]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" /> Download Original
              </a>
            )}
          </div>
        </div>
      ) : payload?.kind === 'pdf' ? (
        <PdfCanvasViewer
          previewUrl={payload.previewUrl}
          fallbackUrl={payload.fallbackUrl}
          resourceId={resourceId}
          title={title}
          zoom={zoom}
          allowDownload={allowDownload}
          isPreviewOnly={isPreviewOnly}
          isModeratorOrAdmin={isModeratorOrAdmin}
          viewerWatermark={viewerWatermark}
          onRetry={() => void loadServerPreview()}
          onResetZoom={() => setZoom(100)}
        />
      ) : payload?.kind === 'image' ? (
        <div className="relative flex justify-center overflow-auto bg-slate-100/80 p-4 select-none dark:bg-slate-950/75">
          <WatermarkOverlay viewerWatermark={viewerWatermark} resourceId={resourceId} />
          {mediaLoadError ? (
            <div className="py-16 text-center">
              <p className="text-xs text-[var(--text-secondary)]">Image preview failed to load.</p>
              <button
                type="button"
                onClick={() => void loadServerPreview()}
                className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] px-3.5 py-1.5 text-xs font-semibold"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry
              </button>
            </div>
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={
                imageTriedFallback && payload.fallbackUrl
                  ? payload.fallbackUrl
                  : payload.previewUrl
              }
              alt={title}
              onError={() => {
                if (
                  !imageTriedFallback &&
                  payload.fallbackUrl &&
                  payload.fallbackUrl !== payload.previewUrl
                ) {
                  setImageTriedFallback(true);
                } else {
                  setMediaLoadError(true);
                }
              }}
              draggable={!isPreviewOnly}
              style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}
              className="relative z-0 max-h-[620px] w-auto rounded-lg bg-white object-contain shadow-md transition-transform"
            />
          )}
        </div>
      ) : payload?.kind === 'pptx' ? (
        <div className="space-y-4 p-4 sm:p-5">
          {payload.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-[11px] text-amber-800 dark:text-amber-200">
              {payload.warnings.join(' ')}
            </div>
          )}

          {payload.slides.length === 0 ? (
            <p className="py-12 text-center text-xs text-[var(--text-secondary)]">
              No renderable slides were detected in this presentation.
            </p>
          ) : (
            <>
              <div className="relative overflow-x-auto rounded-2xl bg-[var(--glass-surface-subtle)] p-3 sm:p-4">
                <div
                  style={{ width: `${Math.max(100, zoom)}%`, margin: '0 auto' }}
                  className="relative max-w-[1100px]"
                >
                  <WatermarkOverlay viewerWatermark={viewerWatermark} resourceId={resourceId} />
                  <PptxSlideCanvas
                    slide={payload.slides[slideIdx] ?? payload.slides[0]}
                    aspectRatio={payload.aspectRatio || 16 / 9}
                    previewOnly={isPreviewOnly}
                  />
                </div>
              </div>

              {/* Slide Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={slideIdx <= 0}
                    onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /> Prev
                  </button>
                  <span className="font-mono text-xs text-[var(--text-secondary)]">
                    Slide{' '}
                    <strong className="text-[var(--text-primary)]">{slideIdx + 1}</strong> /{' '}
                    {payload.slides.length}
                    {payload.truncated ? ` (of ${payload.slideCount})` : ''}
                  </span>
                  <button
                    type="button"
                    disabled={slideIdx >= payload.slides.length - 1}
                    onClick={() => setSlideIdx((i) => Math.min(payload.slides.length - 1, i + 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-40"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                {payload.slides[slideIdx]?.notes && (
                  <button
                    type="button"
                    onClick={() => setShowNotes((v) => !v)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] px-3 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                  >
                    <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{showNotes ? 'Hide Notes' : 'Speaker Notes'}</span>
                  </button>
                )}
              </div>

              {showNotes && payload.slides[slideIdx]?.notes && (
                <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <p className="mb-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                    Speaker Notes — Slide {slideIdx + 1}
                  </p>
                  <p className="whitespace-pre-wrap">{payload.slides[slideIdx].notes}</p>
                </div>
              )}

              {/* Thumbnail Strip */}
              <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Slide selector">
                {payload.slides.map((s, idx) => (
                  <button
                    key={s.number}
                    type="button"
                    onClick={() => setSlideIdx(idx)}
                    className={cn(
                      'shrink-0 rounded-lg border px-3 py-2 font-mono text-[10px] font-semibold transition-all',
                      idx === slideIdx
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] shadow-sm'
                        : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-border)]',
                    )}
                  >
                    Slide {s.number}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      ) : payload?.kind === 'docx' ? (
        <div className="relative p-5 sm:p-6">
          <WatermarkOverlay viewerWatermark={viewerWatermark} resourceId={resourceId} />
          {payload.warnings.length > 0 && (
            <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-[11px] text-amber-800 dark:text-amber-200">
              Some advanced Word formatting simplified during preview.
            </div>
          )}
          <div
            className={cn(
              'relative z-0 max-h-[620px] overflow-y-auto rounded-2xl border border-[var(--glass-stroke)] bg-white p-6 text-slate-900 shadow-inner sm:p-8',
              '[&_h1]:mb-3 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:mt-4 [&_h3]:mb-1.5 [&_h3]:text-base [&_h3]:font-semibold',
              '[&_p]:mb-3 [&_p]:text-sm [&_p]:leading-relaxed [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:mb-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:mb-1 [&_li]:text-sm',
              '[&_table]:my-4 [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-100 [&_th]:p-2 [&_th]:text-left [&_th]:text-xs [&_td]:border [&_td]:border-slate-300 [&_td]:p-2 [&_td]:text-xs',
              '[&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:border-slate-300 [&_blockquote]:pl-4 [&_blockquote]:italic [&_img]:my-4 [&_img]:max-w-full [&_img]:rounded-lg',
              isPreviewOnly && 'select-none',
            )}
            // Sanitized strictly server-side with `sanitize-html` allowlist
            dangerouslySetInnerHTML={{ __html: payload.html }}
          />
        </div>
      ) : payload?.kind === 'spreadsheet' ? (
        <div className="relative space-y-3 p-4 sm:p-5">
          <WatermarkOverlay viewerWatermark={viewerWatermark} resourceId={resourceId} />
          {payload.sheets.length > 1 && (
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Spreadsheet sheets">
              {payload.sheets.map((sh, idx) => (
                <button
                  key={`${sh.name}-${idx}`}
                  type="button"
                  role="tab"
                  aria-selected={idx === sheetIdx}
                  onClick={() => setSheetIdx(idx)}
                  className={cn(
                    'rounded-full border px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider',
                    idx === sheetIdx
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--glass-stroke)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {sh.name}
                </button>
              ))}
            </div>
          )}

          {payload.warnings.length > 0 && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300">
              {payload.warnings.join(' ')}
            </p>
          )}

          {(() => {
            const activeSheet = payload.sheets[sheetIdx] ?? payload.sheets[0];
            if (!activeSheet || activeSheet.rows.length === 0) {
              return (
                <p className="py-12 text-center text-xs text-[var(--text-secondary)]">
                  This sheet has no visible rows.
                </p>
              );
            }
            const [headerRow, ...bodyRows] = activeSheet.rows;
            return (
              <div className="space-y-2">
                <div
                  className={cn(
                    'relative z-0 max-h-[540px] overflow-auto rounded-xl border border-[var(--glass-stroke)] bg-[var(--bg-primary)]',
                    isPreviewOnly && 'select-none',
                  )}
                >
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 bg-[var(--glass-surface-strong)]">
                      <tr>
                        <th className="border-b border-r border-[var(--glass-stroke)] px-2.5 py-2 font-mono text-[10px] text-[var(--text-muted)]">
                          #
                        </th>
                        {headerRow.map((h, ci) => (
                          <th
                            key={ci}
                            className="border-b border-r border-[var(--glass-stroke)] px-3 py-2 font-semibold whitespace-nowrap text-[var(--text-primary)]"
                          >
                            {h || `Col ${ci + 1}`}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--glass-stroke)]">
                      {bodyRows.map((row, ri) => (
                        <tr key={ri} className="hover:bg-[var(--glass-surface-subtle)]">
                          <td className="border-r border-[var(--glass-stroke)] px-2.5 py-1.5 font-mono text-[10px] text-[var(--text-muted)]">
                            {ri + 2}
                          </td>
                          {headerRow.map((_, ci) => (
                            <td
                              key={ci}
                              className="border-r border-[var(--glass-stroke)] px-3 py-1.5 whitespace-nowrap text-[var(--text-secondary)]"
                            >
                              {row[ci] ?? ''}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {activeSheet.truncated && (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Showing first {activeSheet.rows.length} of {activeSheet.rowCount} rows (capped
                    at 40 columns for preview performance).
                  </p>
                )}
              </div>
            );
          })()}
        </div>
      ) : payload?.kind === 'text' ? (
        <div className="relative space-y-3 p-4 sm:p-5">
          <WatermarkOverlay viewerWatermark={viewerWatermark} resourceId={resourceId} />
          <div className="relative z-0 flex flex-wrap items-center justify-between gap-2">
            <div className="relative min-w-[200px] flex-1 max-w-sm">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={textQuery}
                onChange={(e) => setTextQuery(e.target.value)}
                placeholder="Search lines..."
                aria-label="Search text preview"
                className="liquid-input h-8 w-full pl-8 pr-3 text-xs"
              />
            </div>

            {!isPreviewOnly && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(payload.text);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  } catch {
                    // Ignore clipboard rejection
                  }
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{copied ? 'Copied' : 'Copy Text'}</span>
              </button>
            )}
          </div>

          <div
            className={cn(
              'relative z-0 max-h-[540px] overflow-auto rounded-xl border border-[var(--glass-stroke)] bg-slate-950/95 p-4 font-mono text-xs leading-relaxed text-slate-100',
              isPreviewOnly && 'select-none',
            )}
          >
            {textLines.length === 0 ? (
              <p className="text-slate-400">No matching lines.</p>
            ) : (
              textLines.map(({ lineNumber, line }) => (
                <div key={lineNumber} className="flex gap-4">
                  <span className="w-10 shrink-0 text-right text-slate-500 select-none">
                    {lineNumber}
                  </span>
                  <span className="whitespace-pre-wrap break-all">{line || ' '}</span>
                </div>
              ))
            )}
          </div>

          {payload.truncated && (
            <p className="text-[11px] text-[var(--text-muted)]">
              Preview truncated at 200 KB of {formatBytesSimple(payload.byteLength)}.
            </p>
          )}
        </div>
      ) : payload?.kind === 'unsupported_legacy' ? (
        <div className="p-10 text-center">
          <FileText className="mx-auto h-8 w-8 text-[var(--accent)]" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">{payload.label}</p>
          <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-[var(--text-secondary)]">
            {payload.message}
          </p>
          {allowDownload && (
            <a
              href={`/api/resources/${resourceId}/file?mode=download`}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-foreground)]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> Download Original
            </a>
          )}
        </div>
      ) : null}
    </div>
  );
}
