/**
 * Validates and normalizes an internal relative redirect path to prevent
 * open-redirect vulnerabilities (`//evil.com`, `/\evil.com`, `javascript:`,
 * malformed URI encoding, control characters, or auth self-redirect loops).
 */
export function sanitizeInternalRedirectPath(
  raw: string | null | undefined,
  fallback = '/dashboard',
): string {
  if (!raw || typeof raw !== 'string') return fallback;

  let candidate = raw.trim();
  if (!candidate) return fallback;

  // Reject raw control chars or backslashes before decoding
  if (/[\u0000-\u001f\u007f\\]/.test(candidate)) return fallback;

  // Decode at most once to catch encoded bypasses like %2f%2fevil.com
  try {
    const decoded = decodeURIComponent(candidate);
    if (decoded !== candidate) {
      if (/[\u0000-\u001f\u007f\\]/.test(decoded)) return fallback;
      candidate = decoded.trim();
    }
  } catch {
    return fallback;
  }

  if (!candidate.startsWith('/') || candidate.startsWith('//')) {
    return fallback;
  }

  // Ensure parsing against a dummy origin stays strictly on the same origin
  try {
    const base = 'https://btechcorner.local';
    const parsed = new URL(candidate, base);
    if (parsed.origin !== base) return fallback;
    const normalized = `${parsed.pathname}${parsed.search}${parsed.hash}`;

    // Avoid looping back onto login/register/onboarding routes
    if (
      normalized === '/login' ||
      normalized.startsWith('/login?') ||
      normalized === '/register' ||
      normalized.startsWith('/register?') ||
      normalized === '/onboarding' ||
      normalized.startsWith('/onboarding?') ||
      normalized === '/admin/login' ||
      normalized.startsWith('/admin/login?')
    ) {
      return fallback;
    }

    return normalized;
  } catch {
    return fallback;
  }
}
