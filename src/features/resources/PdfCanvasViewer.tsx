'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface PdfCanvasViewerProps {
  previewUrl: string;
  fallbackUrl?: string;
  resourceId: string;
  title: string;
  zoom: number;
  allowDownload: boolean;
  isPreviewOnly: boolean;
  isModeratorOrAdmin: boolean;
  viewerWatermark: string;
  onRetry: () => void;
  onResetZoom: () => void;
}

function PdfWatermarkOverlay({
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
      <div className="grid h-full w-full grid-cols-2 grid-rows-3 place-items-center gap-6 opacity-[0.09]">
        {Array.from({ length: 6 }).map((_, idx) => (
          <span
            key={idx}
            className="-rotate-24 whitespace-nowrap font-mono text-[11px] font-semibold tracking-[0.14em] uppercase text-slate-900"
          >
            {stamp}
          </span>
        ))}
      </div>
    </div>
  );
}

export function PdfCanvasViewer({
  previewUrl,
  fallbackUrl,
  resourceId,
  title,
  zoom,
  allowDownload,
  isPreviewOnly,
  isModeratorOrAdmin,
  viewerWatermark,
  onRetry,
  onResetZoom,
}: PdfCanvasViewerProps) {
  const viewportBoxRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);
  const loadingTaskRef = useRef<PDFDocumentLoadingTask | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);

  const [docReadyVersion, setDocReadyVersion] = useState(0);
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [containerWidth, setContainerWidth] = useState(760);
  const [loadingDoc, setLoadingDoc] = useState(true);
  const [progressPct, setProgressPct] = useState<number | null>(null);
  const [renderingPage, setRenderingPage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [useIframeFallback, setUseIframeFallback] = useState(false);

  // Measure container width responsively for Fit-Width scaling on mobile & desktop
  useEffect(() => {
    const el = viewportBoxRef.current;
    if (!el) return;
    const updateWidth = () => {
      const measured = Math.floor(el.clientWidth - 24);
      if (measured > 200) setContainerWidth(measured);
    };
    updateWidth();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateWidth);
      return () => window.removeEventListener('resize', updateWidth);
    }

    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Load PDF document via pdfjs-dist using the authorized short-lived signed URL
  useEffect(() => {
    let cancelled = false;
    let activeTask: PDFDocumentLoadingTask | null = null;

    async function loadDocument() {
      try {
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';

        const task = pdfjsLib.getDocument({
          url: previewUrl,
          withCredentials: false,
          disableRange: false,
          disableAutoFetch: false,
        });
        activeTask = task;
        loadingTaskRef.current = task;

        task.onProgress = (progress: { loaded: number; total: number }) => {
          if (cancelled) return;
          if (progress.total > 0) {
            const pct = Math.min(100, Math.round((progress.loaded / progress.total) * 100));
            setProgressPct(pct);
          }
        };

        const loadedDoc = await task.promise;
        if (cancelled) {
          void task.destroy().catch(() => {});
          return;
        }

        pdfDocRef.current = loadedDoc;
        setNumPages(loadedDoc.numPages);
        setPageNumber(1);
        setPageInput('1');
        setError(null);
        setUseIframeFallback(false);
        setLoadingDoc(false);
        setProgressPct(null);
        setDocReadyVersion((v) => v + 1);
      } catch (err) {
        if (cancelled) return;
        const errorName = err instanceof Error ? err.name : 'Error';
        const rawMsg = err instanceof Error ? err.message : 'Unable to load PDF document.';
        let safeUrlTarget = 'invalid-url';
        try {
          const parsedUrl = new URL(previewUrl, window.location.origin);
          safeUrlTarget = `${parsedUrl.origin}${parsedUrl.pathname}`;
        } catch {
          safeUrlTarget = 'relative-or-invalid-url';
        }
        console.error('[BTech Corner PDF.js Load Error]', {
          resourceId,
          target: safeUrlTarget,
          workerSrc: '/pdfjs/pdf.worker.min.mjs',
          errorName,
          message: rawMsg.slice(0, 220),
        });
        const isExpired = /401|403|expired|invalid|missing/i.test(rawMsg);
        const isWorkerError = /worker|dynamically imported module|pdf\.worker/i.test(rawMsg);
        setError(
          isExpired
            ? `The secure preview link expired or was rejected (${rawMsg.slice(0, 120)}). Click Retry to issue a fresh preview link.`
            : isWorkerError
              ? `PDF worker failed to initialize (${rawMsg.slice(0, 140)}). You can retry or switch to browser PDF fallback.`
              : `PDF renderer encountered an issue (${errorName}: ${rawMsg.slice(0, 140)}). You can retry or switch to browser PDF fallback.`,
        );
        setLoadingDoc(false);
        setProgressPct(null);
      }
    }

    const startTimer = window.setTimeout(() => {
      if (cancelled) return;
      setLoadingDoc(true);
      setError(null);
      setProgressPct(null);
      setUseIframeFallback(false);
      void loadDocument();
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
      pdfDocRef.current = null;
      if (activeTask) {
        void activeTask.destroy().catch(() => {});
        if (loadingTaskRef.current === activeTask) {
          loadingTaskRef.current = null;
        }
      }
    };
  }, [previewUrl, resourceId]);

  // Cleanup loaded PDF document task on unmount
  useEffect(() => {
    return () => {
      pdfDocRef.current = null;
      if (loadingTaskRef.current) {
        void loadingTaskRef.current.destroy().catch(() => {});
        loadingTaskRef.current = null;
      }
    };
  }, []);

  // Render active page onto high-DPI canvas
  useEffect(() => {
    const doc = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!doc || !canvas || useIframeFallback || docReadyVersion === 0) return;

    let cancelled = false;

    async function renderActivePage() {
      if (!doc || !canvas) return;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }

      setRenderingPage(true);
      try {
        const safePage = Math.max(1, Math.min(pageNumber, doc.numPages));
        const page = await doc.getPage(safePage);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const targetCssWidth = Math.max(240, Math.min(containerWidth, 980));
        const fitScale = targetCssWidth / baseViewport.width;
        const effectiveScale = fitScale * (zoom / 100);
        const outputScale = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: effectiveScale });

        canvas.width = Math.max(1, Math.floor(viewport.width * outputScale));
        canvas.height = Math.max(1, Math.floor(viewport.height * outputScale));
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const task = page.render({
          canvas,
          viewport,
          transform: outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined,
          background: 'rgb(255,255,255)',
        });
        renderTaskRef.current = task;
        await task.promise;
        if (!cancelled) {
          setRenderingPage(false);
        }
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof Error ? err.name : '';
        if (name === 'RenderingCancelledException') return;
        setRenderingPage(false);
        setError('Could not render this PDF page. Click Retry or switch to browser fallback.');
      }
    }

    const timer = window.setTimeout(() => {
      if (!cancelled) void renderActivePage();
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
    };
  }, [containerWidth, docReadyVersion, pageNumber, useIframeFallback, zoom]);

  const goToPage = useCallback(
    (next: number) => {
      if (numPages <= 0) return;
      const clamped = Math.max(1, Math.min(next, numPages));
      setPageNumber(clamped);
      setPageInput(String(clamped));
    },
    [numPages],
  );

  // Keyboard page navigation
  useEffect(() => {
    if (numPages <= 1 || useIframeFallback) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') goToPage(pageNumber + 1);
      else if (e.key === 'ArrowLeft') goToPage(pageNumber - 1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goToPage, numPages, pageNumber, useIframeFallback]);

  const handlePageJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(pageInput, 10);
    if (Number.isFinite(parsed)) {
      goToPage(parsed);
    } else {
      setPageInput(String(pageNumber));
    }
  };

  if (useIframeFallback) {
    const iframeBase = fallbackUrl || previewUrl;
    const iframeSrc = isPreviewOnly ? `${iframeBase}${iframeBase.includes('#') ? '' : '#toolbar=0&navpanes=0'}` : iframeBase;
    return (
      <div className="space-y-3 bg-slate-100/90 p-3 dark:bg-slate-900/80">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 py-2 text-xs text-[var(--text-secondary)]">
          <span>Browser PDF fallback active.</span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" /> Retry PDF.js Viewer
            </button>
            {(!isPreviewOnly || isModeratorOrAdmin) && (
              <a
                href={fallbackUrl || previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)] hover:underline"
              >
                <ExternalLink className="h-3 w-3" aria-hidden="true" /> Open Tab
              </a>
            )}
          </div>
        </div>
        <div className="relative overflow-hidden rounded-xl border border-[var(--glass-stroke)] bg-white shadow-sm">
          <PdfWatermarkOverlay viewerWatermark={viewerWatermark} resourceId={resourceId} />
          <iframe
            src={iframeSrc}
            title={title}
            className="relative z-0 h-[620px] w-full bg-white"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      {/* Reading Stage */}
      <div
        ref={viewportBoxRef}
        className={cn(
          'relative flex min-h-[420px] max-h-[760px] w-full justify-center overflow-auto bg-slate-200/80 p-3 sm:p-5 dark:bg-slate-950/75',
          isPreviewOnly && 'select-none',
        )}
      >
        {loadingDoc ? (
          <div className="flex w-full flex-col items-center justify-center gap-3 py-20 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-[var(--accent)]" aria-hidden="true" />
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Loading PDF preview{progressPct !== null ? ` (${progressPct}%)` : '...'}
            </p>
            {progressPct !== null && (
              <div className="h-1.5 w-48 overflow-hidden rounded-full bg-slate-300/70 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-all duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}
            <p className="text-xs text-[var(--text-secondary)]">
              Streaming securely from private storage.
            </p>
          </div>
        ) : error ? (
          <div className="flex w-full flex-col items-center justify-center gap-3 px-4 py-16 text-center">
            <AlertTriangle className="h-8 w-8 text-amber-500" aria-hidden="true" />
            <p className="text-sm font-semibold text-[var(--text-primary)]">PDF Preview Issue</p>
            <p className="max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">{error}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry Preview
              </button>
              <button
                type="button"
                onClick={() => setUseIframeFallback(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 py-2 text-xs font-semibold text-[var(--accent)] hover:border-[var(--accent)]"
              >
                Try Browser Fallback
              </button>
              {allowDownload && (
                <a
                  href={`/api/resources/${resourceId}/file?mode=download`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-foreground)]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" /> Download PDF
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className="relative my-auto inline-block overflow-hidden rounded-lg border border-slate-300/80 bg-white shadow-lg">
            <PdfWatermarkOverlay viewerWatermark={viewerWatermark} resourceId={resourceId} />
            {renderingPage && (
              <div className="pointer-events-none absolute top-2.5 right-2.5 z-20 inline-flex items-center gap-1.5 rounded-full bg-slate-900/75 px-2.5 py-1 text-[10px] font-medium text-white">
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> Rendering
              </div>
            )}
            <canvas
              ref={canvasRef}
              aria-label={`${title} — Page ${pageNumber} of ${numPages}`}
              className="relative z-0 block bg-white"
            />
          </div>
        )}
      </div>

      {/* Bottom PDF Controls */}
      {!loadingDoc && !error && numPages > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={pageNumber <= 1}
              onClick={() => goToPage(pageNumber - 1)}
              aria-label="Previous page"
              className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Prev</span>
            </button>

            <form onSubmit={handlePageJumpSubmit} className="inline-flex items-center gap-1.5 px-1">
              <label htmlFor={`pdf-page-${resourceId}`} className="sr-only">
                Go to page number
              </label>
              <input
                id={`pdf-page-${resourceId}`}
                type="number"
                min={1}
                max={numPages}
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={() => {
                  const parsed = Number.parseInt(pageInput, 10);
                  if (Number.isFinite(parsed)) goToPage(parsed);
                  else setPageInput(String(pageNumber));
                }}
                className="h-8 w-14 rounded-lg border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-2 text-center font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
              <span className="font-mono text-xs text-[var(--text-secondary)]">/ {numPages}</span>
            </form>

            <button
              type="button"
              disabled={pageNumber >= numPages}
              onClick={() => goToPage(pageNumber + 1)}
              aria-label="Next page"
              className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-40"
            >
              <span className="hidden sm:inline">Next</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            {zoom !== 100 && (
              <button
                type="button"
                onClick={onResetZoom}
                className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-2.5 py-1 font-mono text-[10px] font-semibold text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                Fit Width
              </button>
            )}
            <span className="hidden font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] md:inline">
              Use ← / → keys
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
