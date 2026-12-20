'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, Loader2, Trash2, Upload, X } from 'lucide-react';
import { notifyAuthSessionUpdated } from '@/lib/auth-events';
import { UserAvatar } from '@/components/ui/UserAvatar';

const ACCEPTED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
const MAX_AVATAR_MB = 3;

interface AvatarManagerControlProps {
  fullName: string;
  currentAvatarUrl: string | null;
  onAvatarUpdated: (nextUrl: string | null) => void;
  onToast?: (message: string) => void;
}

export function AvatarManagerControl({
  fullName,
  currentAvatarUrl,
  onAvatarUpdated,
  onToast,
}: AvatarManagerControlProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const clearPreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ACCEPTED_MIME_TYPES.includes(file.type.toLowerCase())) {
      setError('Please select a PNG, JPG, or WEBP image file.');
      return;
    }

    if (file.size > MAX_AVATAR_MB * 1024 * 1024) {
      setError(`Profile photo must be under ${MAX_AVATAR_MB} MB.`);
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleUpload = async () => {
    if (!selectedFile || uploading) return;
    setUploading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append('avatar', selectedFile);

      const res = await fetch('/api/profile/avatar', {
        method: 'POST',
        body: formData,
      });

      const json = (await res.json()) as { avatarUrl?: string; error?: string };
      if (!res.ok || !json.avatarUrl) {
        setError(json.error || 'Could not upload profile photo.');
        return;
      }

      clearPreview();
      onAvatarUpdated(json.avatarUrl);
      notifyAuthSessionUpdated();
      onToast?.('Profile photo updated.');
      router.refresh();
    } catch {
      setError('Network error occurred while uploading photo.');
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = async () => {
    if (removing || !currentAvatarUrl) return;
    setRemoving(true);
    setError(null);

    try {
      const res = await fetch('/api/profile/avatar', { method: 'DELETE' });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Could not remove profile photo.');
        return;
      }

      clearPreview();
      onAvatarUpdated(null);
      notifyAuthSessionUpdated();
      onToast?.('Profile photo removed. Returned to initials avatar.');
      router.refresh();
    } catch {
      setError('Network error occurred while removing photo.');
    } finally {
      setRemoving(false);
    }
  };

  const activeDisplayUrl = previewUrl ?? currentAvatarUrl;

  return (
    <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-5">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="relative shrink-0 self-start">
          <UserAvatar
            name={fullName}
            avatarUrl={activeDisplayUrl}
            size="xl"
            className="ring-4 ring-[var(--bg-elevated)] shadow-sm"
          />
          {previewUrl && (
            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-2.5 py-0.5 font-mono text-[9px] font-semibold tracking-wider uppercase text-white shadow-md">
              Preview
            </span>
          )}
        </div>

        <div className="flex-1 space-y-3">
          <div>
            <p className="text-sm font-semibold text-[var(--text-primary)]">Profile Picture</p>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              PNG, JPG, or WEBP up to {MAX_AVATAR_MB} MB. Shown across the navbar, your profile,
              and branch peer cards.
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Choose profile photo"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={uploading || removing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 text-xs font-medium text-[var(--text-primary)] backdrop-blur-md transition-all hover:-translate-y-0.5 hover:border-[var(--accent)] hover:text-[var(--accent)] active:scale-[0.965] disabled:opacity-60"
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{currentAvatarUrl || previewUrl ? 'Choose New Photo' : 'Upload Photo'}</span>
            </button>

            {previewUrl && (
              <>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => void handleUpload()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-4 text-xs font-semibold text-[var(--accent-foreground)] shadow-[0_6px_16px_-6px_var(--accent-glow)] transition-all hover:-translate-y-0.5 active:scale-[0.965] disabled:opacity-60"
                >
                  {uploading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{uploading ? 'Saving Photo...' : 'Save Photo'}</span>
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={clearPreview}
                  className="inline-flex h-9 items-center gap-1 rounded-full border border-[var(--glass-stroke)] px-3 text-xs text-[var(--text-secondary)] transition-all hover:bg-[var(--glass-surface)] hover:text-[var(--text-primary)] active:scale-[0.965]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              </>
            )}

            {currentAvatarUrl && !previewUrl && (
              <button
                type="button"
                disabled={removing || uploading}
                onClick={() => void handleRemove()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-500/15 disabled:opacity-60 dark:text-red-400"
              >
                {removing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{removing ? 'Removing...' : 'Remove Photo'}</span>
              </button>
            )}
          </div>

          {error && (
            <p
              role="alert"
              className="animate-error-shake text-xs font-medium text-red-600 dark:text-red-400"
            >
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
