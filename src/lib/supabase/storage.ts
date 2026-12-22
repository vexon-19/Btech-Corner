import { createClient } from '@supabase/supabase-js';
import { getSupabaseConfig } from '@/lib/supabase/config';

export const RESOURCES_BUCKET = 'academic-resources';
export const RESOURCE_ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'text/csv',
  'application/csv',
  'image/png',
  'image/jpeg',
  'image/webp',
];

export function sanitizeStorageSegment(raw: string | null | undefined, fallback = 'general'): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}
export const AVATARS_BUCKET = 'profile-avatars';
export const BUG_ATTACHMENTS_BUCKET = 'bug-report-attachments';
export const TEAMS_MEDIA_BUCKET = 'teams-projects-media';
export const NETWORK_MEDIA_BUCKET = 'network-media';
export const VERIFICATION_DOCS_BUCKET = 'verification-documents';
export const EVENT_POSTERS_BUCKET = 'event-posters';

function getStorageAdminClient() {
  const cfg = getSupabaseConfig();
  if (!cfg || !cfg.serviceRoleKey) {
    return null;
  }

  return createClient(cfg.url, cfg.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export async function ensureResourcesBucket(maxSizeMb = 25): Promise<{ ok: boolean; error?: string }> {
  const client = getStorageAdminClient();
  if (!client) {
    return { ok: false, error: 'Supabase storage admin credentials are missing.' };
  }

  const clampedMb = Math.max(1, Math.min(Math.round(maxSizeMb), 100));
  const limitBytes = clampedMb * 1024 * 1024;

  const { data: buckets, error: listError } = await client.storage.listBuckets();
  if (listError) {
    return { ok: false, error: listError.message };
  }

  const existing = buckets?.find((b) => b.id === RESOURCES_BUCKET || b.name === RESOURCES_BUCKET);
  if (existing) {
    const existingMimes = Array.isArray(existing.allowed_mime_types)
      ? existing.allowed_mime_types
      : [];
    const missingMime = RESOURCE_ALLOWED_MIME_TYPES.some((m) => !existingMimes.includes(m));
    const sizeChanged =
      typeof existing.file_size_limit === 'number' && existing.file_size_limit !== limitBytes;
    if (sizeChanged || missingMime || existing.public) {
      await client.storage.updateBucket(RESOURCES_BUCKET, {
        public: false,
        fileSizeLimit: limitBytes,
        allowedMimeTypes: RESOURCE_ALLOWED_MIME_TYPES,
      });
    }
    return { ok: true };
  }

  const { error: createError } = await client.storage.createBucket(RESOURCES_BUCKET, {
    public: false,
    fileSizeLimit: limitBytes,
    allowedMimeTypes: RESOURCE_ALLOWED_MIME_TYPES,
  });

  if (createError) {
    return { ok: false, error: createError.message };
  }

  return { ok: true };
}

export async function createPrivateResourceSignedUploadUrl(
  objectPath: string,
  maxSizeMb = 25,
): Promise<
  { ok: true; signedUrl: string; token: string; path: string } | { ok: false; error: string }
> {
  const client = getStorageAdminClient();
  if (!client) {
    return { ok: false, error: 'Storage service is not configured.' };
  }

  const bucketReady = await ensureResourcesBucket(maxSizeMb);
  if (!bucketReady.ok) {
    return { ok: false, error: bucketReady.error || 'Could not verify private storage bucket.' };
  }

  const { data, error } = await client.storage
    .from(RESOURCES_BUCKET)
    .createSignedUploadUrl(objectPath, { upsert: false });

  if (error || !data?.signedUrl) {
    return {
      ok: false,
      error: error?.message || 'Could not initialize direct private storage upload.',
    };
  }

  return {
    ok: true,
    signedUrl: data.signedUrl,
    token: data.token,
    path: data.path,
  };
}

export async function uploadPrivateResourceObject(
  objectPath: string,
  buffer: Buffer,
  contentType: string,
  maxSizeMb = 25,
): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const client = getStorageAdminClient();
  if (!client) {
    return { ok: false, error: 'Storage service is not configured.' };
  }

  const bucketReady = await ensureResourcesBucket(maxSizeMb);
  if (!bucketReady.ok) {
    return { ok: false, error: bucketReady.error || 'Could not verify private storage bucket.' };
  }

  const { data, error } = await client.storage
    .from(RESOURCES_BUCKET)
    .upload(objectPath, buffer, {
      contentType,
      upsert: false,
      cacheControl: '3600',
    });

  if (error || !data) {
    return { ok: false, error: error?.message || 'Storage upload failed.' };
  }

  return { ok: true, path: data.path };
}

export async function downloadPrivateResourceObject(
  objectPath: string,
): Promise<{ ok: true; data: Blob } | { ok: false; error: string }> {
  const client = getStorageAdminClient();
  if (!client) {
    return { ok: false, error: 'Storage service is not configured.' };
  }

  const { data, error } = await client.storage.from(RESOURCES_BUCKET).download(objectPath);
  if (error || !data) {
    return { ok: false, error: error?.message || 'Resource file could not be retrieved.' };
  }

  return { ok: true, data };
}

export async function removePrivateResourceObjects(objectPaths: string[]): Promise<void> {
  const filtered = objectPaths.filter(Boolean);
  if (filtered.length === 0) return;

  const client = getStorageAdminClient();
  if (!client) return;

  await client.storage.from(RESOURCES_BUCKET).remove(filtered);
}

export async function createPrivateResourceSignedUrl(
  objectPath: string,
  expiresInSeconds = 120,
  downloadFilename?: string,
): Promise<{ ok: true; signedUrl: string } | { ok: false; error: string }> {
  const client = getStorageAdminClient();
  if (!client) {
    return { ok: false, error: 'Storage service is not configured.' };
  }

  const { data, error } = await client.storage
    .from(RESOURCES_BUCKET)
    .createSignedUrl(objectPath, Math.max(30, Math.min(expiresInSeconds, 600)), {
      download: downloadFilename,
    });

  if (error || !data?.signedUrl) {
    return { ok: false, error: error?.message || 'Could not generate short-lived signed URL.' };
  }

  return { ok: true, signedUrl: data.signedUrl };
}

export async function ensureBugAttachmentsBucket(): Promise<{ ok: boolean; error?: string }> {
  const client = getStorageAdminClient();
  if (!client) {
    return { ok: false, error: 'Supabase storage admin credentials are missing.' };
  }

  const { data: buckets, error: listError } = await client.storage.listBuckets();
  if (listError) {
    return { ok: false, error: listError.message };
  }

  const exists = buckets?.some(
    (b) => b.id === BUG_ATTACHMENTS_BUCKET || b.name === BUG_ATTACHMENTS_BUCKET,
  );
  if (exists) {
    return { ok: true };
  }

  const { error: createError } = await client.storage.createBucket(BUG_ATTACHMENTS_BUCKET, {
    public: false,
    fileSizeLimit: 10485760,
    allowedMimeTypes: [
      'image/png',
      'image/jpeg',
      'image/webp',
      'application/pdf',
      'text/plain',
      'video/mp4',
      'video/webm',
    ],
  });

  if (createError) {
    return { ok: false, error: createError.message };
  }

  return { ok: true };
}

export async function uploadBugAttachmentObject(
  objectPath: string,
  buffer: Buffer,
  contentType: string,
): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const client = getStorageAdminClient();
  if (!client) {
    return { ok: false, error: 'Storage service is not configured.' };
  }

  const ready = await ensureBugAttachmentsBucket();
  if (!ready.ok) {
    return { ok: false, error: ready.error || 'Could not verify bug attachment bucket.' };
  }

  const { data, error } = await client.storage
    .from(BUG_ATTACHMENTS_BUCKET)
    .upload(objectPath, buffer, {
      contentType,
      upsert: false,
      cacheControl: '3600',
    });

  if (error || !data) {
    return { ok: false, error: error?.message || 'Attachment upload failed.' };
  }

  return { ok: true, path: data.path };
}

export async function downloadBugAttachmentObject(
  objectPath: string,
): Promise<{ ok: true; data: Blob } | { ok: false; error: string }> {
  const client = getStorageAdminClient();
  if (!client) {
    return { ok: false, error: 'Storage service is not configured.' };
  }

  const { data, error } = await client.storage.from(BUG_ATTACHMENTS_BUCKET).download(objectPath);
  if (error || !data) {
    return { ok: false, error: error?.message || 'Attachment could not be retrieved.' };
  }

  return { ok: true, data };
}

export async function removeBugAttachmentObjects(objectPaths: string[]): Promise<void> {
  const filtered = objectPaths.filter(Boolean);
  if (filtered.length === 0) return;

  const client = getStorageAdminClient();
  if (!client) return;

  await client.storage.from(BUG_ATTACHMENTS_BUCKET).remove(filtered);
}

function getStorageUserClient(accessToken: string) {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;

  return createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

async function ensureAvatarsBucket(): Promise<{ ok: boolean; error?: string }> {
  const adminClient = getStorageAdminClient();
  if (!adminClient) {
    return { ok: true };
  }

  const { data: buckets, error: listError } = await adminClient.storage.listBuckets();
  if (listError) {
    return { ok: false, error: listError.message };
  }

  const exists = buckets?.some((b) => b.id === AVATARS_BUCKET || b.name === AVATARS_BUCKET);
  if (exists) {
    return { ok: true };
  }

  const { error: createError } = await adminClient.storage.createBucket(AVATARS_BUCKET, {
    public: true,
    fileSizeLimit: 3145728,
    allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
  });

  if (createError) {
    return { ok: false, error: createError.message };
  }

  return { ok: true };
}

export async function removeUserAvatarObjects(
  userId: string,
  accessToken: string,
): Promise<void> {
  const userClient = getStorageUserClient(accessToken);
  const adminClient = getStorageAdminClient();
  const client = userClient ?? adminClient;
  if (!client) return;

  const { data: listed } = await client.storage.from(AVATARS_BUCKET).list(userId, { limit: 25 });
  if (listed?.length) {
    const paths = listed.map((item) => `${userId}/${item.name}`);
    const { error } = await client.storage.from(AVATARS_BUCKET).remove(paths);
    if (error && adminClient) {
      await adminClient.storage.from(AVATARS_BUCKET).remove(paths);
    }
    return;
  }

  if (adminClient && userClient) {
    const { data: adminListed } = await adminClient.storage
      .from(AVATARS_BUCKET)
      .list(userId, { limit: 25 });
    if (adminListed?.length) {
      await adminClient.storage
        .from(AVATARS_BUCKET)
        .remove(adminListed.map((item) => `${userId}/${item.name}`));
    }
  }
}

export async function uploadUserAvatarObject(params: {
  userId: string;
  accessToken: string;
  extension: string;
  buffer: Buffer;
  contentType: string;
}): Promise<{ ok: true; publicUrl: string } | { ok: false; error: string }> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    return { ok: false, error: 'Storage service is not configured.' };
  }

  await ensureAvatarsBucket();

  const objectPath = `${params.userId}/avatar-${Date.now()}.${params.extension}`;

  // Remove older avatar objects in user's own folder first so bucket stays tidy
  await removeUserAvatarObjects(params.userId, params.accessToken);

  // Attempt owner-scoped upload under the authenticated user's JWT (storage RLS enforced).
  const userClient = getStorageUserClient(params.accessToken);
  if (userClient) {
    const { data, error } = await userClient.storage
      .from(AVATARS_BUCKET)
      .upload(objectPath, params.buffer, {
        contentType: params.contentType,
        upsert: true,
        cacheControl: '3600',
      });

    if (!error && data) {
      const { data: urlData } = userClient.storage.from(AVATARS_BUCKET).getPublicUrl(data.path);
      return { ok: true, publicUrl: urlData.publicUrl };
    }
  }

  // Fallback on trusted server ONLY if storage RLS policies from 0006 have not yet been applied
  // in SQL Editor; path remains strictly locked to authenticated params.userId.
  const adminClient = getStorageAdminClient();
  if (!adminClient) {
    return {
      ok: false,
      error:
        'Avatar storage permission denied. Ensure the 0006_profile_avatars_storage.sql migration has been executed in Supabase.',
    };
  }

  const { data, error } = await adminClient.storage
    .from(AVATARS_BUCKET)
    .upload(objectPath, params.buffer, {
      contentType: params.contentType,
      upsert: true,
      cacheControl: '3600',
    });

  if (error || !data) {
    return { ok: false, error: error?.message || 'Could not upload profile picture.' };
  }

  const { data: urlData } = adminClient.storage.from(AVATARS_BUCKET).getPublicUrl(data.path);
  return { ok: true, publicUrl: urlData.publicUrl };
}

export async function ensureTeamsMediaBucket(): Promise<{ ok: boolean; error?: string }> {
  const client = getStorageAdminClient();
  if (!client) {
    return { ok: false, error: 'Supabase storage admin credentials are missing.' };
  }

  const { data: buckets, error: listError } = await client.storage.listBuckets();
  if (listError) {
    return { ok: false, error: listError.message };
  }

  const exists = buckets?.some(
    (b) => b.id === TEAMS_MEDIA_BUCKET || b.name === TEAMS_MEDIA_BUCKET,
  );
  if (exists) {
    return { ok: true };
  }

  const { error: createError } = await client.storage.createBucket(TEAMS_MEDIA_BUCKET, {
    public: false,
    fileSizeLimit: 26214400, // 25 MB
    allowedMimeTypes: [
      'image/png',
      'image/jpeg',
      'image/webp',
      'video/mp4',
      'video/webm',
      'application/pdf',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/zip',
      'application/x-zip-compressed',
      'text/plain',
      'text/markdown',
    ],
  });

  if (createError) {
    return { ok: false, error: createError.message };
  }

  return { ok: true };
}

export async function uploadTeamsMediaObject(
  objectPath: string,
  buffer: Buffer,
  contentType: string,
): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const client = getStorageAdminClient();
  if (!client) {
    return { ok: false, error: 'Storage service is not configured.' };
  }

  const ready = await ensureTeamsMediaBucket();
  if (!ready.ok) {
    return { ok: false, error: ready.error || 'Could not verify teams media storage bucket.' };
  }

  const { data, error } = await client.storage
    .from(TEAMS_MEDIA_BUCKET)
    .upload(objectPath, buffer, {
      contentType,
      upsert: false,
      cacheControl: '3600',
    });

  if (error || !data) {
    return { ok: false, error: error?.message || 'Teams media upload failed.' };
  }

  return { ok: true, path: data.path };
}

export async function downloadTeamsMediaObject(
  objectPath: string,
): Promise<{ ok: true; data: Blob } | { ok: false; error: string }> {
  const client = getStorageAdminClient();
  if (!client) {
    return { ok: false, error: 'Storage service is not configured.' };
  }

  const { data, error } = await client.storage.from(TEAMS_MEDIA_BUCKET).download(objectPath);
  if (error || !data) {
    return { ok: false, error: error?.message || 'Requested media file could not be retrieved.' };
  }

  return { ok: true, data };
}

export async function removeTeamsMediaObjects(objectPaths: string[]): Promise<void> {
  const filtered = objectPaths.filter(Boolean);
  if (filtered.length === 0) return;

  const client = getStorageAdminClient();
  if (!client) return;

  await client.storage.from(TEAMS_MEDIA_BUCKET).remove(filtered);
}

async function ensureCustomBucket(
  bucketName: string,
  allowedMimeTypes: string[],
  maxBytes: number,
): Promise<{ ok: boolean; error?: string }> {
  const client = getStorageAdminClient();
  if (!client) return { ok: false, error: 'Supabase storage admin credentials are missing.' };

  const { data: buckets, error: listError } = await client.storage.listBuckets();
  if (listError) return { ok: false, error: listError.message };
  if (buckets?.some((b) => b.id === bucketName || b.name === bucketName)) {
    return { ok: true };
  }

  const { error: createError } = await client.storage.createBucket(bucketName, {
    public: false,
    fileSizeLimit: maxBytes,
    allowedMimeTypes,
  });
  return createError ? { ok: false, error: createError.message } : { ok: true };
}

export async function uploadNetworkMediaObject(
  objectPath: string,
  buffer: Buffer,
  contentType: string,
): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const client = getStorageAdminClient();
  if (!client) return { ok: false, error: 'Storage service is not configured.' };

  const ready = await ensureCustomBucket(
    NETWORK_MEDIA_BUCKET,
    ['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/webm'],
    26214400,
  );
  if (!ready.ok) return { ok: false, error: ready.error || 'Could not initialize media bucket.' };

  const { data, error } = await client.storage
    .from(NETWORK_MEDIA_BUCKET)
    .upload(objectPath, buffer, { contentType, upsert: false, cacheControl: '3600' });
  if (error || !data) return { ok: false, error: error?.message || 'Media upload failed.' };
  return { ok: true, path: data.path };
}

export async function downloadNetworkMediaObject(
  objectPath: string,
): Promise<{ ok: true; data: Blob } | { ok: false; error: string }> {
  const client = getStorageAdminClient();
  if (!client) return { ok: false, error: 'Storage service is not configured.' };
  const { data, error } = await client.storage.from(NETWORK_MEDIA_BUCKET).download(objectPath);
  if (error || !data) return { ok: false, error: error?.message || 'Media could not be loaded.' };
  return { ok: true, data };
}

export async function uploadVerificationDocumentObject(
  objectPath: string,
  buffer: Buffer,
  contentType: string,
): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const client = getStorageAdminClient();
  if (!client) return { ok: false, error: 'Storage service is not configured.' };

  const ready = await ensureCustomBucket(
    VERIFICATION_DOCS_BUCKET,
    ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'],
    10485760,
  );
  if (!ready.ok) return { ok: false, error: ready.error || 'Could not initialize verification bucket.' };

  const { data, error } = await client.storage
    .from(VERIFICATION_DOCS_BUCKET)
    .upload(objectPath, buffer, { contentType, upsert: false, cacheControl: '3600' });
  if (error || !data) return { ok: false, error: error?.message || 'Document upload failed.' };
  return { ok: true, path: data.path };
}

export async function downloadVerificationDocumentObject(
  objectPath: string,
): Promise<{ ok: true; data: Blob } | { ok: false; error: string }> {
  const client = getStorageAdminClient();
  if (!client) return { ok: false, error: 'Storage service is not configured.' };
  const { data, error } = await client.storage.from(VERIFICATION_DOCS_BUCKET).download(objectPath);
  if (error || !data) return { ok: false, error: error?.message || 'Verification document missing.' };
  return { ok: true, data };
}

export async function uploadEventPosterObject(
  objectPath: string,
  buffer: Buffer,
  contentType: string,
): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const client = getStorageAdminClient();
  if (!client) return { ok: false, error: 'Storage service is not configured.' };

  const ready = await ensureCustomBucket(
    EVENT_POSTERS_BUCKET,
    ['image/png', 'image/jpeg', 'image/webp'],
    5242880,
  );
  if (!ready.ok) return { ok: false, error: ready.error || 'Could not initialize event poster bucket.' };

  const { data, error } = await client.storage
    .from(EVENT_POSTERS_BUCKET)
    .upload(objectPath, buffer, { contentType, upsert: false, cacheControl: '3600' });
  if (error || !data) return { ok: false, error: error?.message || 'Event poster upload failed.' };
  return { ok: true, path: data.path };
}

export async function downloadEventPosterObject(
  objectPath: string,
): Promise<{ ok: true; data: Blob } | { ok: false; error: string }> {
  const client = getStorageAdminClient();
  if (!client) return { ok: false, error: 'Storage service is not configured.' };
  const { data, error } = await client.storage.from(EVENT_POSTERS_BUCKET).download(objectPath);
  if (error || !data) return { ok: false, error: error?.message || 'Event poster not found.' };
  return { ok: true, data };
}

export async function removeEventPosterObjects(objectPaths: string[]): Promise<void> {
  const clean = objectPaths.filter(Boolean);
  if (clean.length === 0) return;
  const client = getStorageAdminClient();
  if (!client) return;
  await client.storage.from(EVENT_POSTERS_BUCKET).remove(clean);
}
