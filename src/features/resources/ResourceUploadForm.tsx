'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileText,
  ImagePlus,
  Loader2,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  UploadCloud,
  UserCheck,
  X,
} from 'lucide-react';
import { PopIn } from '@/components/ui/MotionPrimitives';
import type { AuthenticatedContext, SemesterOption } from '@/types/auth';
import type { ResourceCategoryOption } from '@/types/resources';
import {
  ACADEMIC_SESSIONS,
  RESOURCE_TYPES,
  resourceMetadataSchema,
  type ResourceMetadataInput,
  type ResourceMetadataValues,
} from '@/lib/validations/resource';
import { cn } from '@/lib/utils';

interface ResourceUploadFormProps {
  context: AuthenticatedContext;
  categories: ResourceCategoryOption[];
  semesters: SemesterOption[];
  maxUploadMb?: number;
}

const ACCEPTED_DOC_EXTENSIONS = [
  '.pdf',
  '.ppt',
  '.pptx',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.txt',
  '.csv',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
];
const MAX_COVER_BYTES = 5 * 1024 * 1024;

function formatBytesClient(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function ResourceUploadForm({
  context,
  categories,
  semesters,
  maxUploadMb = 25,
}: ResourceUploadFormProps) {
  const docInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);
  const maxDocBytes = Math.max(1, maxUploadMb) * 1024 * 1024;

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedCover, setSelectedCover] = useState<File | null>(null);
  const [docDragActive, setDocDragActive] = useState(false);
  const [coverDragActive, setCoverDragActive] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);

  const [tagDraft, setTagDraft] = useState('');
  const [tagsList, setTagsList] = useState<string[]>([]);

  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadStage, setUploadStage] = useState<string>('Preparing upload...');
  const [uploading, setUploading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [uploadedResult, setUploadedResult] = useState<{
    resourceId: string;
    title: string;
    status: 'pending_review' | 'approved';
    allowDownload: boolean;
    showIdentity: boolean;
  } | null>(null);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
    setError,
    formState: { errors },
  } = useForm<ResourceMetadataInput, unknown, ResourceMetadataValues>({
    resolver: zodResolver(resourceMetadataSchema),
    defaultValues: {
      title: '',
      description: '',
      categoryId: categories[0]?.id ?? 1,
      academicYear: context.profile.academicYear,
      semesterId: context.semester.number,
      subjectName: '',
      unitLabel: '',
      resourceType: RESOURCE_TYPES[0],
      academicSession: ACADEMIC_SESSIONS[1],
      tags: '',
      isCollegeWide: false,
      allowDownload: undefined,
      showIdentity: undefined,
    },
  });

  const watchedTitle = useWatch({ control, name: 'title' });
  const watchedAllowDownload = useWatch({ control, name: 'allowDownload' });
  const watchedShowIdentity = useWatch({ control, name: 'showIdentity' });

  const filePreviewUrl = useMemo(() => {
    if (!selectedFile) return null;
    if (selectedFile.type === 'application/pdf' || selectedFile.type.startsWith('image/')) {
      return URL.createObjectURL(selectedFile);
    }
    return null;
  }, [selectedFile]);

  const coverPreviewUrl = useMemo(() => {
    if (!selectedCover) return null;
    return URL.createObjectURL(selectedCover);
  }, [selectedCover]);

  useEffect(() => {
    return () => {
      if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    };
  }, [filePreviewUrl]);

  useEffect(() => {
    return () => {
      if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    };
  }, [coverPreviewUrl]);

  const pickDocumentFile = (file: File | undefined) => {
    if (!file) return;
    setFileError(null);

    const lowerName = file.name.toLowerCase();
    const validExt = ACCEPTED_DOC_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    if (!validExt) {
      setFileError(
        'Accepted formats: PDF, PPT, PPTX, DOC, DOCX, XLS, XLSX, TXT, CSV, PNG, JPG, JPEG, WEBP.',
      );
      return;
    }

    if (file.size === 0 || file.size > maxDocBytes) {
      setFileError(`File size must be greater than 0 bytes and under ${maxUploadMb} MB.`);
      return;
    }

    setSelectedFile(file);
  };

  const pickCoverFile = (file: File | undefined) => {
    if (!file) return;
    setCoverError(null);

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setCoverError('Cover image must be PNG, JPG, or WEBP.');
      return;
    }

    if (file.size > MAX_COVER_BYTES) {
      setCoverError('Cover image must be under 5 MB.');
      return;
    }

    setSelectedCover(file);
  };

  const addTag = () => {
    const cleaned = tagDraft.trim().toLowerCase().replace(/\s+/g, ' ');
    if (cleaned.length < 2 || cleaned.length > 32) return;
    if (tagsList.includes(cleaned) || tagsList.length >= 8) {
      setTagDraft('');
      return;
    }
    const next = [...tagsList, cleaned];
    setTagsList(next);
    setValue('tags', next.join(','));
    setTagDraft('');
  };

  const removeTag = (tag: string) => {
    const next = tagsList.filter((t) => t !== tag);
    setTagsList(next);
    setValue('tags', next.join(','));
  };

  const onSubmit = async (values: ResourceMetadataValues) => {
    setSubmitError(null);
    setFileError(null);

    if (!selectedFile) {
      setFileError('Please drag and drop or select a study resource file.');
      return;
    }

    const metadataPayload = {
      title: values.title,
      description: values.description,
      categoryId: values.categoryId,
      academicYear: values.academicYear,
      semesterId: values.semesterId,
      subjectName: values.subjectName,
      unitLabel: values.unitLabel ?? '',
      resourceType: values.resourceType,
      academicSession: values.academicSession,
      tags: tagsList.length > 0 ? tagsList.join(',') : values.tags.join(','),
      isCollegeWide: values.isCollegeWide,
      allowDownload: values.allowDownload,
      showIdentity: values.showIdentity,
    };

    const parseJsonSafely = async (res: Response) => {
      const text = await res.text();
      if (!text) return {};
      try {
        return JSON.parse(text) as Record<string, unknown>;
      } catch {
        const snippet = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
        return {
          error:
            res.status === 413
              ? `File exceeds the server upload limit (HTTP 413).`
              : `Server returned HTTP ${res.status}${snippet ? `: ${snippet}` : '.'}`,
        };
      }
    };

    const uploadViaSignedUrl = (
      signedUrl: string,
      file: File,
      contentType: string,
      startPct: number,
      endPct: number,
    ) =>
      new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', signedUrl);
        xhr.timeout = 180000;
        xhr.setRequestHeader('Content-Type', contentType);
        xhr.setRequestHeader('x-upsert', 'false');
        xhr.setRequestHeader('cache-control', 'max-age=3600');

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && event.total > 0) {
            const ratio = Math.min(1, event.loaded / event.total);
            setUploadProgress(Math.round(startPct + ratio * (endPct - startPct)));
          }
        };

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve();
            return;
          }
          let detail = '';
          try {
            const parsed = JSON.parse(xhr.responseText || '{}') as {
              message?: string;
              error?: string;
            };
            detail = parsed.message || parsed.error || '';
          } catch {
            detail = (xhr.responseText || '')
              .replace(/<[^>]+>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 160);
          }
          reject(
            new Error(
              detail
                ? `Storage upload failed (HTTP ${xhr.status}): ${detail}`
                : `Storage upload failed with HTTP ${xhr.status}. Please retry.`,
            ),
          );
        };

        xhr.ontimeout = () =>
          reject(new Error('Upload timed out after 180 seconds. Please retry on a stable connection.'));
        xhr.onabort = () => reject(new Error('Upload was cancelled.'));
        xhr.onerror = () =>
          reject(new Error('Network error while uploading directly to secure storage. Please retry.'));
        xhr.send(file);
      });

    submittingRef.current = true;
    setUploading(true);
    setUploadStage('Initializing secure upload...');
    setUploadProgress(5);

    try {
      // Step 1: Validate metadata & obtain scoped single-use signed upload URL(s)
      const initRes = await fetch('/api/resources/upload/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          metadata: metadataPayload,
          file: {
            name: selectedFile.name,
            size: selectedFile.size,
            type: selectedFile.type,
          },
          coverImage: selectedCover
            ? {
                name: selectedCover.name,
                size: selectedCover.size,
                type: selectedCover.type,
              }
            : null,
        }),
      });

      const initJson = (await parseJsonSafely(initRes)) as {
        resourceId?: string;
        docObjectPath?: string;
        docSignedUrl?: string;
        docMimeType?: string;
        coverObjectPath?: string | null;
        coverSignedUrl?: string | null;
        coverMimeType?: string | null;
        error?: string;
        fieldErrors?: Record<string, string[]>;
      };

      if (!initRes.ok || !initJson.resourceId || !initJson.docSignedUrl || !initJson.docObjectPath) {
        if (initJson.fieldErrors) {
          for (const [k, msgs] of Object.entries(initJson.fieldErrors)) {
            if (msgs?.[0]) {
              setError(k as keyof ResourceMetadataInput, { message: msgs[0] });
            }
          }
        }
        throw new Error(initJson.error || `Could not initialize upload (HTTP ${initRes.status}).`);
      }

      // Step 2: Upload raw bytes directly to private Supabase Storage (no 4.5 MB proxy limit)
      setUploadStage('Uploading file to private storage...');
      setUploadProgress(10);
      await uploadViaSignedUrl(
        initJson.docSignedUrl,
        selectedFile,
        initJson.docMimeType || selectedFile.type || 'application/octet-stream',
        10,
        initJson.coverSignedUrl && selectedCover ? 74 : 85,
      );

      if (initJson.coverSignedUrl && initJson.coverObjectPath && selectedCover) {
        setUploadStage('Uploading cover thumbnail...');
        await uploadViaSignedUrl(
          initJson.coverSignedUrl,
          selectedCover,
          initJson.coverMimeType || selectedCover.type || 'image/jpeg',
          74,
          86,
        );
      }

      // Step 3: Server verifies integrity (magic bytes, SHA-256, duplicate check) & saves DB row
      setUploadStage('Verifying file integrity & saving record...');
      setUploadProgress(90);

      const completeRes = await fetch('/api/resources/upload/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resourceId: initJson.resourceId,
          docObjectPath: initJson.docObjectPath,
          docOriginalName: selectedFile.name,
          coverObjectPath: initJson.coverObjectPath ?? null,
          coverOriginalName: selectedCover?.name ?? null,
          metadata: metadataPayload,
        }),
      });

      const completeJson = (await parseJsonSafely(completeRes)) as {
        resourceId?: string;
        status?: 'pending_review' | 'approved';
        allowDownload?: boolean;
        showIdentity?: boolean;
        error?: string;
        fieldErrors?: Record<string, string[]>;
      };

      if (!completeRes.ok) {
        if (completeJson.fieldErrors) {
          for (const [k, msgs] of Object.entries(completeJson.fieldErrors)) {
            if (msgs?.[0]) {
              setError(k as keyof ResourceMetadataInput, { message: msgs[0] });
            }
          }
        }
        throw new Error(
          completeJson.error || `Could not finalize upload (HTTP ${completeRes.status}).`,
        );
      }

      setUploadProgress(100);
      setUploadedResult({
        resourceId: completeJson.resourceId || initJson.resourceId,
        title: values.title,
        status: completeJson.status === 'approved' ? 'approved' : 'pending_review',
        allowDownload: completeJson.allowDownload ?? values.allowDownload,
        showIdentity: completeJson.showIdentity ?? values.showIdentity,
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Network failure while uploading file. Please retry.',
      );
      setUploadProgress(0);
    } finally {
      submittingRef.current = false;
      setUploading(false);
    }
  };

  const resetForAnother = () => {
    setUploadedResult(null);
    setSelectedFile(null);
    setSelectedCover(null);
    setTagsList([]);
    setUploadProgress(0);
    if (docInputRef.current) docInputRef.current.value = '';
    if (coverInputRef.current) coverInputRef.current.value = '';
    reset();
  };

  if (uploadedResult) {
    return (
      <PopIn immediate scale={0.94} className="liquid-panel-strong p-8 sm:p-10">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="mt-5 font-mono text-[11px] tracking-[0.18em] uppercase text-[var(--accent)]">
          Status: {uploadedResult.status === 'approved' ? 'Published' : 'Pending Review'}
        </p>
        <h2 className="mt-2 font-serif text-3xl font-medium text-[var(--text-primary)]">
          {uploadedResult.status === 'approved'
            ? 'Resource uploaded and published'
            : 'Submission received for moderation'}
        </h2>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
          <span className="font-semibold text-[var(--text-primary)]">“{uploadedResult.title}”</span>{' '}
          {uploadedResult.status === 'approved'
            ? 'has been verified and published directly to the Study Hub.'
            : 'has been securely stored in private academic storage. Moderators and administrators will review your submission before it becomes publicly discoverable.'}
        </p>

        <div className="mt-5 flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3.5 py-1.5 font-mono text-[11px] text-[var(--text-primary)]">
            <Download className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            <span>
              Downloads: {uploadedResult.allowDownload ? 'Allowed (Yes)' : 'Preview Only (No)'}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3.5 py-1.5 font-mono text-[11px] text-[var(--text-primary)]">
            {uploadedResult.showIdentity ? (
              <UserCheck className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            ) : (
              <EyeOff className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            )}
            <span>
              Public Identity:{' '}
              {uploadedResult.showIdentity ? context.profile.fullName : 'Anonymous Contributor'}
            </span>
          </span>
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/dashboard/uploads"
            className="inline-flex h-11 items-center rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-6 text-xs font-semibold tracking-wider uppercase text-[var(--accent-foreground)] shadow-[0_8px_20px_-6px_var(--accent-glow)] transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.965]"
          >
            View My Uploads
          </Link>
          <button
            type="button"
            onClick={resetForAnother}
            className="inline-flex h-11 items-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-5 text-xs font-semibold tracking-wider uppercase text-[var(--text-primary)] backdrop-blur-md transition-all duration-200 hover:border-[var(--accent)] active:scale-[0.965]"
          >
            Upload Another Resource
          </button>
        </div>
      </PopIn>
    );
  }

  const inputClass = 'liquid-input mt-1.5 h-11 w-full px-3.5 text-sm';

  return (
    <div className="space-y-6">
      <div className="liquid-panel-strong p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--glass-stroke)] pb-5">
          <div>
            <p className="font-mono text-[11px] tracking-[0.18em] uppercase text-[var(--accent)]">
              Academic Contribution
            </p>
            <h1 className="mt-2 font-serif text-3xl font-medium text-[var(--text-primary)]">
              Submit a Study Resource
            </h1>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-4 py-2 text-xs">
            <Lock className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            <span className="text-[var(--text-secondary)]">
              Account verified as{' '}
              <strong className="font-semibold text-[var(--text-primary)]">
                {context.profile.fullName}
              </strong>
            </span>
          </div>
        </div>

        {submitError && (
          <div
            role="alert"
            className="animate-error-shake mt-6 rounded-2xl border border-red-500/35 bg-red-500/10 p-4 text-xs font-medium text-red-700 backdrop-blur-md dark:text-red-300"
          >
            {submitError}
          </div>
        )}

        <form
          onSubmit={(e) => {
            if (submittingRef.current) {
              e.preventDefault();
              return;
            }
            void handleSubmit(onSubmit)(e);
          }}
          noValidate
          className="mt-6 space-y-8"
        >
          {/* 1. Drag & Drop Primary File Upload */}
          <div>
            <label className="block text-xs font-semibold tracking-wide uppercase text-[var(--text-primary)]">
              Resource File (PDF, PPT, PPTX, or Images — max {maxUploadMb} MB)
            </label>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDocDragActive(true);
              }}
              onDragLeave={() => setDocDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDocDragActive(false);
                pickDocumentFile(e.dataTransfer.files?.[0]);
              }}
              onClick={() => docInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  docInputRef.current?.click();
                }
              }}
              className={cn(
                'mt-2 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-colors',
                docDragActive
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] hover:border-[var(--accent)]',
              )}
            >
              <UploadCloud className="h-7 w-7 text-[var(--accent)]" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-[var(--text-primary)]">
                Drag & drop your file here, or click to browse
              </p>
              <p className="mt-1 font-mono text-[11px] text-[var(--text-secondary)]">
                PDF · PPT/PPTX · DOC/DOCX · XLS/XLSX · TXT/CSV · PNG/JPG/WEBP (Max {maxUploadMb} MB · Magic-byte verified)
              </p>
              <input
                ref={docInputRef}
                type="file"
                accept=".pdf,.ppt,.pptx,.doc,.docx,.xls,.xlsx,.txt,.csv,.png,.jpg,.jpeg,.webp"
                className="sr-only"
                onChange={(e) => pickDocumentFile(e.target.files?.[0])}
              />
            </div>

            {fileError && (
              <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">{fileError}</p>
            )}

            {selectedFile && (
              <div className="mt-4 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <FileText className="h-5 w-5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                        {selectedFile.name}
                      </p>
                      <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                        {formatBytesClient(selectedFile.size)} · {selectedFile.type || 'Document'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      if (docInputRef.current) docInputRef.current.value = '';
                    }}
                    aria-label="Remove selected file"
                    className="p-1.5 text-[var(--text-secondary)] hover:text-red-500"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {filePreviewUrl && selectedFile.type === 'application/pdf' && (
                  <div className="mt-4 overflow-hidden rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)]">
                    <object
                      data={filePreviewUrl}
                      type="application/pdf"
                      className="h-64 w-full"
                      aria-label={watchedTitle || 'PDF Preview'}
                    >
                      <p className="p-4 text-xs text-[var(--text-secondary)]">
                        PDF preview ready for upload ({selectedFile.name}).
                      </p>
                    </object>
                  </div>
                )}

                {filePreviewUrl && selectedFile.type.startsWith('image/') && (
                  <div className="mt-4 overflow-hidden rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={filePreviewUrl}
                      alt="Selected document preview"
                      className="max-h-64 w-auto object-contain"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. Core Resource Details */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="res-title" className="block text-xs font-medium text-[var(--text-primary)]">
                1. Resource Title *
              </label>
              <input
                id="res-title"
                type="text"
                placeholder="e.g. Cryptography & Network Security — Unit 1-3 Handwritten Notes"
                {...register('title')}
                className={inputClass}
              />
              {errors.title && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.title.message}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="res-desc" className="block text-xs font-medium text-[var(--text-primary)]">
                2. Description *
              </label>
              <textarea
                id="res-desc"
                rows={3}
                placeholder="Summarize covered syllabus topics, exam relevance, or included solved questions..."
                {...register('description')}
                className="liquid-input mt-1.5 w-full p-3 text-sm"
              />
              {errors.description && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.description.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="res-category" className="block text-xs font-medium text-[var(--text-primary)]">
                3. Resource Category *
              </label>
              <select id="res-category" {...register('categoryId')} className={inputClass}>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
              {errors.categoryId && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.categoryId.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="res-type" className="block text-xs font-medium text-[var(--text-primary)]">
                4. Resource Type *
              </label>
              <select id="res-type" {...register('resourceType')} className={inputClass}>
                {RESOURCE_TYPES.map((typeName) => (
                  <option key={typeName} value={typeName}>
                    {typeName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 3. Academic Scope */}
          <div className="grid grid-cols-1 gap-4 border-t border-[var(--glass-stroke)] pt-6 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <span className="block text-xs font-medium text-[var(--text-primary)]">
                5. College (Verified)
              </span>
              <div className="mt-1.5 flex h-11 items-center rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3.5 text-xs font-medium text-[var(--text-primary)]">
                {context.college.shortName}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[var(--text-primary)]">
                6. Branch (Verified)
              </span>
              <div className="mt-1.5 flex h-11 items-center rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3.5 text-xs font-medium text-[var(--text-primary)]">
                {context.branch.name}
              </div>
            </div>

            <div>
              <label htmlFor="res-session" className="block text-xs font-medium text-[var(--text-primary)]">
                7. Academic Session *
              </label>
              <select id="res-session" {...register('academicSession')} className={inputClass}>
                {ACADEMIC_SESSIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="res-year" className="block text-xs font-medium text-[var(--text-primary)]">
                8. Academic Year *
              </label>
              <select id="res-year" {...register('academicYear')} className={inputClass}>
                <option value={1}>1st Year</option>
                <option value={2}>2nd Year</option>
                <option value={3}>3rd Year</option>
                <option value={4}>4th Year</option>
              </select>
            </div>

            <div>
              <label htmlFor="res-sem" className="block text-xs font-medium text-[var(--text-primary)]">
                9. Semester *
              </label>
              <select id="res-sem" {...register('semesterId')} className={inputClass}>
                {semesters.map((s) => (
                  <option key={s.id} value={s.number}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="res-subject" className="block text-xs font-medium text-[var(--text-primary)]">
                10. Subject *
              </label>
              <input
                id="res-subject"
                type="text"
                placeholder="e.g. CS-502 Operating Systems"
                {...register('subjectName')}
                className={inputClass}
              />
              {errors.subjectName && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.subjectName.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="res-unit" className="block text-xs font-medium text-[var(--text-primary)]">
                11. Unit (Where applicable)
              </label>
              <input
                id="res-unit"
                type="text"
                placeholder="e.g. Unit 1 & 2, or Complete Syllabus"
                {...register('unitLabel')}
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="res-tag-input" className="block text-xs font-medium text-[var(--text-primary)]">
                12. Tags (Up to 8 keywords)
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="res-tag-input"
                  type="text"
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                  placeholder="Type a tag (e.g. cryptography, midsem) and press Enter"
                  className="liquid-input h-11 flex-1 px-3.5 text-sm"
                />
                <button
                  type="button"
                  onClick={addTag}
                  className="inline-flex h-11 items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 text-xs font-semibold uppercase text-[var(--text-primary)] backdrop-blur-md hover:border-[var(--accent)]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add</span>
                </button>
              </div>
              {tagsList.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {tagsList.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[11px] text-[var(--accent)]"
                    >
                      <span>#{tag}</span>
                      <button
                        type="button"
                        onClick={() => removeTag(tag)}
                        aria-label={`Remove tag ${tag}`}
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 4. Optional Cover Image & College-Wide Option */}
          <div className="grid grid-cols-1 gap-6 border-t border-[var(--glass-stroke)] pt-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <label className="block text-xs font-medium text-[var(--text-primary)]">
                13. Optional Cover Image (PNG, JPG, WEBP — max 5 MB)
              </label>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setCoverDragActive(true);
                }}
                onDragLeave={() => setCoverDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setCoverDragActive(false);
                  pickCoverFile(e.dataTransfer.files?.[0]);
                }}
                onClick={() => coverInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    coverInputRef.current?.click();
                  }
                }}
                className={cn(
                  'mt-2 flex cursor-pointer items-center justify-between rounded-2xl border border-dashed p-4 transition-colors',
                  coverDragActive
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] hover:border-[var(--accent)]',
                )}
              >
                <div className="flex items-center gap-3">
                  <ImagePlus className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
                  <span className="text-xs text-[var(--text-secondary)]">
                    {selectedCover
                      ? `${selectedCover.name} (${formatBytesClient(selectedCover.size)})`
                      : 'Attach an optional cover thumbnail'}
                  </span>
                </div>
                {selectedCover && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedCover(null);
                      if (coverInputRef.current) coverInputRef.current.value = '';
                    }}
                    className="text-xs text-red-500 hover:underline"
                  >
                    Remove
                  </button>
                )}
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(e) => pickCoverFile(e.target.files?.[0])}
                />
              </div>
              {coverError && (
                <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{coverError}</p>
              )}
              {coverPreviewUrl && (
                <div className="mt-3 overflow-hidden rounded-2xl border border-[var(--glass-stroke)] p-1.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={coverPreviewUrl}
                    alt="Cover preview"
                    className="h-24 w-auto object-cover"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-5 lg:col-span-5">
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  14. Branch Visibility
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  New uploads start visible to your assigned branch ({context.branch.shortName}).
                  Administrators can enable <strong>All Branches</strong> access from the Admin
                  Dashboard after review.
                </p>
              </div>
              <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] w-fit">
                Specific Branch · {context.branch.shortName}
              </p>
            </div>
          </div>

          {/* 5. Mandatory Permission & Privacy Controls */}
          <div className="space-y-4 border-t border-[var(--glass-stroke)] pt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                <h2 className="text-xs font-semibold tracking-wide uppercase text-[var(--text-primary)]">
                  15. Mandatory Permission & Identity Controls *
                </h2>
              </div>
              <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Select Yes or No for both options
              </span>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {/* Control 1: Allow Download */}
              <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-5">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  A. Allow Student Downloads? *
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Choose whether peers can download the raw file or only inspect it in preview mode.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-3" role="radiogroup" aria-label="Allow Download">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={watchedAllowDownload === true}
                    onClick={() => setValue('allowDownload', true, { shouldValidate: true })}
                    className={cn(
                      'flex flex-col items-start rounded-2xl border p-3.5 text-left transition-all',
                      watchedAllowDownload === true
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-[0_0_0_1px_var(--accent)]'
                        : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] hover:border-[var(--accent-border)]',
                    )}
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                      <Download className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                      Yes — Allow Download
                    </span>
                    <span className="mt-1 text-[11px] text-[var(--text-secondary)]">
                      Inline preview & offline download enabled.
                    </span>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={watchedAllowDownload === false}
                    onClick={() => setValue('allowDownload', false, { shouldValidate: true })}
                    className={cn(
                      'flex flex-col items-start rounded-2xl border p-3.5 text-left transition-all',
                      watchedAllowDownload === false
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-[0_0_0_1px_var(--accent)]'
                        : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] hover:border-[var(--accent-border)]',
                    )}
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                      <Eye className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                      No — Preview Only
                    </span>
                    <span className="mt-1 text-[11px] text-[var(--text-secondary)]">
                      Server blocks direct downloads (HTTP 403).
                    </span>
                  </button>
                </div>
                {errors.allowDownload && (
                  <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
                    {errors.allowDownload.message}
                  </p>
                )}
              </div>

              {/* Control 2: Show My Identity */}
              <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-5">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  B. Show My Identity Publicly? *
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Decide whether students see your name & profile link. Administrators always verify
                  uploader identity internally.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-3" role="radiogroup" aria-label="Show My Identity">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={watchedShowIdentity === true}
                    onClick={() => setValue('showIdentity', true, { shouldValidate: true })}
                    className={cn(
                      'flex flex-col items-start rounded-2xl border p-3.5 text-left transition-all',
                      watchedShowIdentity === true
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-[0_0_0_1px_var(--accent)]'
                        : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] hover:border-[var(--accent-border)]',
                    )}
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                      <UserCheck className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                      Yes — Show Name
                    </span>
                    <span className="mt-1 text-[11px] text-[var(--text-secondary)]">
                      Credited as {context.profile.fullName}.
                    </span>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={watchedShowIdentity === false}
                    onClick={() => setValue('showIdentity', false, { shouldValidate: true })}
                    className={cn(
                      'flex flex-col items-start rounded-2xl border p-3.5 text-left transition-all',
                      watchedShowIdentity === false
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-[0_0_0_1px_var(--accent)]'
                        : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] hover:border-[var(--accent-border)]',
                    )}
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                      <EyeOff className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                      No — Post Anonymously
                    </span>
                    <span className="mt-1 text-[11px] text-[var(--text-secondary)]">
                      Shown publicly as “Anonymous Contributor”.
                    </span>
                  </button>
                </div>
                {errors.showIdentity && (
                  <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
                    {errors.showIdentity.message}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Progress & Submit */}
          {uploading && (
            <div className="space-y-2 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-2 font-mono uppercase text-[var(--text-secondary)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" aria-hidden="true" />
                  <span>{uploadStage}</span>
                </span>
                <span className="font-mono font-semibold text-[var(--accent)]">
                  {uploadProgress}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--border-default)]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--glass-stroke)] pt-6">
            <p className="text-xs text-[var(--text-secondary)]">
              Submissions enter <strong className="text-[var(--text-primary)]">Pending Review</strong>{' '}
              and publish only after moderation approval.
            </p>
            <button
              type="submit"
              disabled={uploading}
              className="inline-flex h-12 items-center gap-2 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-7 text-xs font-semibold tracking-wider uppercase text-[var(--accent-foreground)] shadow-[0_8px_20px_-6px_var(--accent-glow)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-8px_var(--accent-glow)] active:scale-[0.965] disabled:opacity-60"
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <UploadCloud className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{uploading ? 'Uploading...' : 'Submit Resource for Review'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
