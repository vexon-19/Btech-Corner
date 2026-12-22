export type DetectedDocFormat =
  | 'pdf'
  | 'image'
  | 'pptx'
  | 'ppt'
  | 'docx'
  | 'doc'
  | 'xlsx'
  | 'xls'
  | 'txt'
  | 'csv'
  | 'unknown';

export function detectDocumentFormat(mimeType: string, filePath?: string | null): DetectedDocFormat {
  const mime = (mimeType || '').toLowerCase().split(';')[0].trim();
  const ext = (filePath || '').toLowerCase().split('?')[0].split('.').pop() || '';

  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return 'image';
  if (
    mime === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
    ext === 'pptx'
  ) {
    return 'pptx';
  }
  if (mime === 'application/vnd.ms-powerpoint' || ext === 'ppt') return 'ppt';
  if (
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    ext === 'docx'
  ) {
    return 'docx';
  }
  if (mime === 'application/msword' || ext === 'doc') return 'doc';
  if (
    mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    ext === 'xlsx'
  ) {
    return 'xlsx';
  }
  if (mime === 'application/vnd.ms-excel' && ext !== 'csv') return 'xls';
  if (ext === 'xls') return 'xls';
  if (mime === 'text/csv' || mime === 'application/csv' || ext === 'csv') return 'csv';
  if (mime === 'text/plain' || ext === 'txt') return 'txt';
  return 'unknown';
}
