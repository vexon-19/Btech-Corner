import crypto from 'node:crypto';

export const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_COVER_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_AVATAR_BYTES = 3 * 1024 * 1024; // 3 MB
export const MAX_DEMO_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_TEAM_FILE_BYTES = 20 * 1024 * 1024; // 20 MB

export interface ValidatedUploadFile {
  buffer: Buffer;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  originalName: string;
}

interface AllowedFormatSpec {
  extensions: string[];
  mimeTypes: string[];
  canonicalMime: string;
  matchesMagic: (buf: Buffer) => boolean;
}

function matchesPdf(buf: Buffer): boolean {
  return buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
}

function matchesZipOrPptx(buf: Buffer): boolean {
  return (
    buf.length >= 4 &&
    buf[0] === 0x50 &&
    buf[1] === 0x4b &&
    (buf[2] === 0x03 || buf[2] === 0x05 || buf[2] === 0x07) &&
    (buf[3] === 0x04 || buf[3] === 0x06 || buf[3] === 0x08)
  );
}

function matchesOle2Ppt(buf: Buffer): boolean {
  return (
    buf.length >= 8 &&
    buf[0] === 0xd0 &&
    buf[1] === 0xcf &&
    buf[2] === 0x11 &&
    buf[3] === 0xe0 &&
    buf[4] === 0xa1 &&
    buf[5] === 0xb1 &&
    buf[6] === 0x1a &&
    buf[7] === 0xe1
  );
}

function matchesPng(buf: Buffer): boolean {
  return (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  );
}

function matchesJpeg(buf: Buffer): boolean {
  return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

function matchesWebp(buf: Buffer): boolean {
  return (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  );
}

function matchesMp4(buf: Buffer): boolean {
  return buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp';
}

function matchesWebm(buf: Buffer): boolean {
  return (
    buf.length >= 4 &&
    buf[0] === 0x1a &&
    buf[1] === 0x45 &&
    buf[2] === 0xdf &&
    buf[3] === 0xa3
  );
}

function matchesPlainText(buf: Buffer): boolean {
  return buf.length > 0 && !buf.subarray(0, Math.min(buf.length, 4096)).includes(0x00);
}

const DOCUMENT_FORMATS: AllowedFormatSpec[] = [
  {
    extensions: ['pdf'],
    mimeTypes: ['application/pdf', 'application/octet-stream'],
    canonicalMime: 'application/pdf',
    matchesMagic: matchesPdf,
  },
  {
    extensions: ['pptx'],
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/zip',
      'application/octet-stream',
    ],
    canonicalMime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    matchesMagic: matchesZipOrPptx,
  },
  {
    extensions: ['ppt'],
    mimeTypes: ['application/vnd.ms-powerpoint', 'application/octet-stream'],
    canonicalMime: 'application/vnd.ms-powerpoint',
    matchesMagic: matchesOle2Ppt,
  },
  {
    extensions: ['docx'],
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/zip',
      'application/octet-stream',
    ],
    canonicalMime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    matchesMagic: matchesZipOrPptx,
  },
  {
    extensions: ['doc'],
    mimeTypes: ['application/msword', 'application/octet-stream'],
    canonicalMime: 'application/msword',
    matchesMagic: matchesOle2Ppt,
  },
  {
    extensions: ['xlsx'],
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/zip',
      'application/octet-stream',
    ],
    canonicalMime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    matchesMagic: matchesZipOrPptx,
  },
  {
    extensions: ['xls'],
    mimeTypes: ['application/vnd.ms-excel', 'application/octet-stream'],
    canonicalMime: 'application/vnd.ms-excel',
    matchesMagic: matchesOle2Ppt,
  },
  {
    extensions: ['txt'],
    mimeTypes: ['text/plain', 'application/octet-stream'],
    canonicalMime: 'text/plain',
    matchesMagic: matchesPlainText,
  },
  {
    extensions: ['csv'],
    mimeTypes: [
      'text/csv',
      'application/csv',
      'text/plain',
      'application/vnd.ms-excel',
      'application/octet-stream',
    ],
    canonicalMime: 'text/csv',
    matchesMagic: matchesPlainText,
  },
  {
    extensions: ['png'],
    mimeTypes: ['image/png'],
    canonicalMime: 'image/png',
    matchesMagic: matchesPng,
  },
  {
    extensions: ['jpg', 'jpeg'],
    mimeTypes: ['image/jpeg', 'image/jpg'],
    canonicalMime: 'image/jpeg',
    matchesMagic: matchesJpeg,
  },
  {
    extensions: ['webp'],
    mimeTypes: ['image/webp'],
    canonicalMime: 'image/webp',
    matchesMagic: matchesWebp,
  },
];

const COVER_IMAGE_FORMATS: AllowedFormatSpec[] = DOCUMENT_FORMATS.filter((f) =>
  ['png', 'jpg', 'jpeg', 'webp'].includes(f.extensions[0]),
);

const DEMO_VIDEO_FORMATS: AllowedFormatSpec[] = [
  {
    extensions: ['mp4'],
    mimeTypes: ['video/mp4'],
    canonicalMime: 'video/mp4',
    matchesMagic: matchesMp4,
  },
  {
    extensions: ['webm'],
    mimeTypes: ['video/webm'],
    canonicalMime: 'video/webm',
    matchesMagic: matchesWebm,
  },
];

const TEAM_ATTACHMENT_FORMATS: AllowedFormatSpec[] = [
  ...DOCUMENT_FORMATS,
  {
    extensions: ['zip'],
    mimeTypes: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'],
    canonicalMime: 'application/zip',
    matchesMagic: matchesZipOrPptx,
  },
  {
    extensions: ['txt', 'md'],
    mimeTypes: ['text/plain', 'text/markdown'],
    canonicalMime: 'text/plain',
    matchesMagic: matchesPlainText,
  },
];

function getFileExtension(filename: string): string {
  const parts = filename.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export interface ValidatedUploadMetadata {
  extension: string;
  mimeType: string;
  sizeBytes: number;
  originalName: string;
}

function validateMetadataAgainstSpecs(
  meta: { name: string; size: number; type?: string },
  specs: AllowedFormatSpec[],
  maxBytes: number,
  label: string,
): { ok: true; meta: ValidatedUploadMetadata } | { ok: false; error: string } {
  if (!meta || !Number.isFinite(meta.size) || meta.size <= 0) {
    return { ok: false, error: `${label} cannot be empty.` };
  }

  if (meta.size > maxBytes) {
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    return { ok: false, error: `${label} exceeds the ${limitMb} MB size limit.` };
  }

  const ext = getFileExtension(meta.name || '');
  const matchingSpec = specs.find((spec) => spec.extensions.includes(ext));
  if (!matchingSpec) {
    return {
      ok: false,
      error: `Unsupported ${label.toLowerCase()} format (.${ext || 'unknown'}). Allowed: ${specs.flatMap((s) => s.extensions).join(', ').toUpperCase()}.`,
    };
  }

  const cleanType = (meta.type || '').trim().toLowerCase();
  if (cleanType && !matchingSpec.mimeTypes.includes(cleanType)) {
    return {
      ok: false,
      error: `${label} MIME type (${meta.type}) does not match file extension .${ext}.`,
    };
  }

  return {
    ok: true,
    meta: {
      extension: ext,
      mimeType: matchingSpec.canonicalMime,
      sizeBytes: Math.round(meta.size),
      originalName: meta.name,
    },
  };
}

function validateBufferAgainstSpecs(
  buffer: Buffer,
  filename: string,
  specs: AllowedFormatSpec[],
  maxBytes: number,
  label: string,
): { ok: true; file: ValidatedUploadFile } | { ok: false; error: string } {
  if (!buffer || buffer.length === 0) {
    return { ok: false, error: `${label} cannot be empty.` };
  }

  if (buffer.length > maxBytes) {
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    return { ok: false, error: `${label} exceeds the ${limitMb} MB size limit.` };
  }

  const ext = getFileExtension(filename);
  const matchingSpec = specs.find((spec) => spec.extensions.includes(ext));
  if (!matchingSpec) {
    return {
      ok: false,
      error: `Unsupported ${label.toLowerCase()} format (.${ext || 'unknown'}). Allowed: ${specs.flatMap((s) => s.extensions).join(', ').toUpperCase()}.`,
    };
  }

  if (!matchingSpec.matchesMagic(buffer)) {
    return {
      ok: false,
      error: `${label} file header failed server integrity verification. Ensure the file is a genuine .${ext} document.`,
    };
  }

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

  return {
    ok: true,
    file: {
      buffer,
      extension: ext,
      mimeType: matchingSpec.canonicalMime,
      sizeBytes: buffer.length,
      sha256,
      originalName: filename,
    },
  };
}

async function validateAgainstSpecs(
  file: File,
  specs: AllowedFormatSpec[],
  maxBytes: number,
  label: string,
): Promise<{ ok: true; file: ValidatedUploadFile } | { ok: false; error: string }> {
  const metaCheck = validateMetadataAgainstSpecs(
    { name: file?.name || '', size: file?.size || 0, type: file?.type || '' },
    specs,
    maxBytes,
    label,
  );
  if (!metaCheck.ok) {
    return metaCheck;
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  return validateBufferAgainstSpecs(buffer, file.name, specs, maxBytes, label);
}

export function validateDocumentMetadata(
  meta: { name: string; size: number; type?: string },
  maxBytes = MAX_DOCUMENT_BYTES,
) {
  return validateMetadataAgainstSpecs(meta, DOCUMENT_FORMATS, maxBytes, 'Resource file');
}

export function validateCoverMetadata(meta: { name: string; size: number; type?: string }) {
  return validateMetadataAgainstSpecs(meta, COVER_IMAGE_FORMATS, MAX_COVER_BYTES, 'Cover image');
}

export function validateDocumentBuffer(
  buffer: Buffer,
  filename: string,
  maxBytes = MAX_DOCUMENT_BYTES,
) {
  return validateBufferAgainstSpecs(buffer, filename, DOCUMENT_FORMATS, maxBytes, 'Resource file');
}

export function validateCoverBuffer(buffer: Buffer, filename: string) {
  return validateBufferAgainstSpecs(buffer, filename, COVER_IMAGE_FORMATS, MAX_COVER_BYTES, 'Cover image');
}

export async function validateDocumentFile(file: File, maxBytes = MAX_DOCUMENT_BYTES) {
  return validateAgainstSpecs(file, DOCUMENT_FORMATS, maxBytes, 'Resource file');
}

export async function validateCoverImageFile(file: File) {
  return validateAgainstSpecs(file, COVER_IMAGE_FORMATS, MAX_COVER_BYTES, 'Cover image');
}

export async function validateAvatarImageFile(file: File) {
  return validateAgainstSpecs(file, COVER_IMAGE_FORMATS, MAX_AVATAR_BYTES, 'Profile photo');
}

export async function validateProjectImageFile(file: File, label = 'Project image') {
  return validateAgainstSpecs(file, COVER_IMAGE_FORMATS, MAX_COVER_BYTES, label);
}

export async function validateProjectVideoFile(file: File) {
  return validateAgainstSpecs(file, DEMO_VIDEO_FORMATS, MAX_DEMO_VIDEO_BYTES, 'Demo video');
}

export async function validateTeamAttachmentFile(file: File) {
  return validateAgainstSpecs(file, TEAM_ATTACHMENT_FORMATS, MAX_TEAM_FILE_BYTES, 'Team file');
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}
