import { getSupabaseConfig } from '@/lib/supabase/config';

export interface SupabaseAuthUser {
  id: string;
  email?: string;
  email_confirmed_at?: string | null;
  app_metadata?: {
    provider?: string;
    providers?: string[];
  };
  user_metadata?: Record<string, unknown>;
}

export interface SupabaseAuthSession {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: string;
  user: SupabaseAuthUser;
}

export interface SupabaseRestResult<T> {
  data: T | null;
  error: string | null;
  code: string | null;
  details: string | null;
  hint: string | null;
  status: number;
  count?: number | null;
}

function isModernOpaqueApiKey(key: string): boolean {
  return key.startsWith('sb_publishable_') || key.startsWith('sb_secret_');
}

function extractStringField(payload: unknown, keys: string[]): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as Record<string, unknown>;
  for (const key of keys) {
    const desc = Object.getOwnPropertyDescriptor(obj, key);
    const value = desc ? desc.value : obj[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      return String(value);
    }
  }
  return null;
}

function extractSafeTarget(path: string): string {
  const withoutQuery = path.split('?')[0] || path;
  return withoutQuery.replace(/^\/+/, '') || 'root';
}

function extractSafePath(path: string): string {
  const [pathname, query = ''] = path.split('?');
  if (!query) return pathname || '/';
  const sanitizedParams = query
    .split('&')
    .map((part) => {
      const eqIdx = part.indexOf('=');
      if (eqIdx === -1) return part;
      const key = part.slice(0, eqIdx);
      if (/^(email|contact_number|enrollment_number|password|token|token_hash|secret)$/i.test(key)) {
        return `${key}=[REDACTED]`;
      }
      return part;
    })
    .join('&');
  return `${pathname}?${sanitizedParams}`;
}

function formatCaughtError(err: unknown): {
  name: string | null;
  message: string;
  code: string | null;
  details: string | null;
} {
  if (err instanceof Error) {
    const errWithMeta = err as Error & { code?: unknown; cause?: unknown };
    const causeObj =
      errWithMeta.cause && typeof errWithMeta.cause === 'object'
        ? (errWithMeta.cause as Record<string, unknown>)
        : null;
    const rawCode =
      typeof errWithMeta.code === 'string'
        ? errWithMeta.code
        : causeObj && typeof causeObj.code === 'string'
          ? causeObj.code
          : null;
    const causeMsg =
      causeObj && typeof causeObj.message === 'string' ? causeObj.message : null;

    return {
      name: err.name || 'Error',
      message: err.message || 'Network request error',
      code: rawCode,
      details: causeMsg,
    };
  }

  if (err && typeof err === 'object') {
    return {
      name: extractStringField(err, ['name']),
      message: extractStringField(err, ['message', 'error']) ?? 'Unexpected error object',
      code: extractStringField(err, ['code']),
      details: extractStringField(err, ['details', 'hint']),
    };
  }

  return {
    name: null,
    message: typeof err === 'string' && err.trim() ? err.trim() : 'Unexpected error',
    code: null,
    details: null,
  };
}

function parseSupabaseError(payload: unknown, rawText: string, fallback: string): string {
  const fromJson = extractStringField(payload, ['error_description', 'msg', 'message', 'error']);
  const raw = fromJson || (rawText.trim() ? rawText.trim().slice(0, 300) : '');

  if (!raw) return fallback;
  const lower = raw.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Invalid email or password.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please verify your email address before signing in.';
  }
  if (lower.includes('already registered') || lower.includes('user already exists')) {
    return 'An account with this email address already exists.';
  }
  if (lower.includes('password should be at least')) {
    return 'Password does not meet minimum security length requirements.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }

  return raw;
}

async function safeParseResponse(res: Response): Promise<{
  payload: unknown;
  rawText: string;
}> {
  const rawText = await res.text();
  if (!rawText) return { payload: null, rawText: '' };
  try {
    return { payload: JSON.parse(rawText), rawText };
  } catch {
    return { payload: null, rawText };
  }
}

export async function supabaseAuthRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    body?: unknown;
    accessToken?: string;
    useServiceRole?: boolean;
    timeoutMs?: number;
  } = {},
): Promise<SupabaseRestResult<T>> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    return {
      data: null,
      error: 'Authentication backend is not configured yet.',
      code: 'CONFIG_MISSING',
      details: null,
      hint: null,
      status: 503,
    };
  }

  const accessToken =
    typeof options.accessToken === 'string' && options.accessToken.trim()
      ? options.accessToken.trim()
      : undefined;

  const key = options.useServiceRole ? cfg.serviceRoleKey : cfg.anonKey;
  if (!key) {
    return {
      data: null,
      error: 'Server administrative credentials are missing.',
      code: 'ADMIN_KEY_MISSING',
      details: null,
      hint: null,
      status: 503,
    };
  }

  const headers: Record<string, string> = {
    apikey: key,
    'Content-Type': 'application/json',
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  } else if (options.useServiceRole && !isModernOpaqueApiKey(key)) {
    headers.Authorization = `Bearer ${key}`;
  }

  const timeoutMs =
    typeof options.timeoutMs === 'number' && Number.isFinite(options.timeoutMs)
      ? Math.max(500, Math.min(20_000, Math.trunc(options.timeoutMs)))
      : DEFAULT_REST_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${cfg.url}/auth/v1${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: 'no-store',
      signal: controller.signal,
    });

    const { payload, rawText } = await safeParseResponse(res);

    if (!res.ok) {
      const code = extractStringField(payload, ['code', 'error_code']);
      const details = extractStringField(payload, ['details']);
      const hint = extractStringField(payload, ['hint']);
      const message = parseSupabaseError(payload, rawText, 'Authentication request failed.');
      if (process.env.NODE_ENV === 'development' && res.status >= 500) {
        console.error(
          `[BTech Corner Supabase Auth Error] ${JSON.stringify({
            endpoint: extractSafeTarget(path),
            method: options.method ?? 'GET',
            status: res.status,
            code,
            details,
            hint,
            message,
          })}`,
        );
      }
      return {
        data: null,
        error: message,
        code,
        details,
        hint,
        status: res.status,
      };
    }

    return {
      data: payload as T,
      error: null,
      code: null,
      details: null,
      hint: null,
      status: res.status,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    const caught = isTimeout
      ? {
          code: 'AUTH_TIMEOUT',
          message: `Authentication request timed out after ${timeoutMs}ms`,
          details: null,
        }
      : formatCaughtError(err);
    if (process.env.NODE_ENV === 'development') {
      console.error(
        `[BTech Corner Supabase Auth Network Error] ${JSON.stringify({
          endpoint: extractSafeTarget(path),
          method: options.method ?? 'GET',
          code: caught.code ?? 'NETWORK_ERROR',
          timeoutMs,
          message: caught.message,
          details: caught.details,
        })}`,
      );
    }
    return {
      data: null,
      error: isTimeout
        ? 'Authentication service took too long to respond. Please retry.'
        : 'Unable to reach authentication service.',
      code: caught.code ?? 'NETWORK_ERROR',
      details: caught.details,
      hint: null,
      status: isTimeout ? 504 : 502,
    };
  } finally {
    clearTimeout(timer);
  }
}

const DEFAULT_REST_TIMEOUT_MS = 10_000;
const MIN_REST_TIMEOUT_MS = 2_000;
const MAX_REST_TIMEOUT_MS = 20_000;
const DEFAULT_GET_MAX_RETRIES = 2;
const DEFAULT_RETRY_BASE_DELAY_MS = 250;
const RETRYABLE_HTTP_STATUSES = new Set([502, 503, 504]);
const inflightReadRequests = new Map<string, Promise<SupabaseRestResult<unknown>>>();

function getDefaultRestTimeoutMs(): number {
  const raw = process.env.SUPABASE_REST_TIMEOUT_MS?.trim();
  if (!raw) return DEFAULT_REST_TIMEOUT_MS;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return DEFAULT_REST_TIMEOUT_MS;
  return Math.max(MIN_REST_TIMEOUT_MS, Math.min(Math.round(parsed), MAX_REST_TIMEOUT_MS));
}

function hashTokenForDedupeKey(token: string): string {
  // Pure-JS dual 32-bit FNV-1a hash (no node:crypto import since rest.ts is transitively referenced)
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < token.length; i++) {
    const c = token.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}_${token.length}`;
}

function buildInflightReadKey(
  roleMode: 'authenticated' | 'service_role' | 'anon',
  accessToken: string | undefined,
  method: string,
  path: string,
  body: unknown,
): string {
  const tokenHash = accessToken ? hashTokenForDedupeKey(accessToken) : 'none';
  let bodyKey = '';
  if (body !== undefined) {
    try {
      bodyKey = JSON.stringify(body);
    } catch {
      bodyKey = '[unserializable]';
    }
  }
  return `${roleMode}:${tokenHash}:${method}:${path}:${bodyKey}`;
}
const RETRYABLE_NETWORK_CODES = new Set([
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
  'UND_ERR_SOCKET',
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'EPIPE',
  'EAI_AGAIN',
  'ENOTFOUND',
  'REQUEST_TIMEOUT',
  'NETWORK_ERROR',
]);

function isTransientNetworkFailure(caught: {
  name: string | null;
  code: string | null;
  message: string;
}): boolean {
  if (caught.code && RETRYABLE_NETWORK_CODES.has(caught.code.toUpperCase())) {
    return true;
  }
  if (caught.name === 'AbortError' || caught.name === 'TimeoutError') {
    return true;
  }
  const lower = caught.message.toLowerCase();
  return (
    lower.includes('connect timeout') ||
    lower.includes('fetch failed') ||
    lower.includes('socket hang up') ||
    lower.includes('network timeout')
  );
}

function isRetryableStatusForGet(status: number): boolean {
  return RETRYABLE_HTTP_STATUSES.has(status);
}

function computeRetryDelayMs(attempt: number, baseDelayMs: number): number {
  const jitter = Math.floor(Math.random() * 150);
  return baseDelayMs * 2 ** attempt + jitter;
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchAllSupabaseRows<T>(
  basePathWithQuery: string,
  options: {
    useServiceRole?: boolean;
    accessToken?: string;
    pageSize?: number;
    maxPages?: number;
    expectedErrorCodes?: string[];
  } = {},
): Promise<SupabaseRestResult<T[]>> {
  const pageSize = Math.max(50, Math.min(1000, Math.trunc(options.pageSize ?? 1000)));
  const maxPages = Math.max(1, Math.min(20, Math.trunc(options.maxPages ?? 10)));
  const sep = basePathWithQuery.includes('?') ? '&' : '?';
  const rows: T[] = [];

  for (let page = 0; page < maxPages; page += 1) {
    const offset = page * pageSize;
    const res = await supabaseRestRequest<T[]>(
      `${basePathWithQuery}${sep}limit=${pageSize}&offset=${offset}`,
      {
        useServiceRole: options.useServiceRole,
        accessToken: options.accessToken,
        expectedErrorCodes: options.expectedErrorCodes,
      },
    );
    if (res.error) {
      return {
        data: rows.length > 0 ? rows : null,
        error: res.error,
        code: res.code,
        details: res.details,
        hint: res.hint,
        status: res.status,
      };
    }
    const chunk = res.data ?? [];
    rows.push(...chunk);
    if (chunk.length < pageSize) break;
  }

  return {
    data: rows,
    error: null,
    code: null,
    details: null,
    hint: null,
    status: 200,
  };
}

export async function supabaseRestRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    accessToken?: string;
    useServiceRole?: boolean;
    prefer?: string;
    expectedErrorCodes?: string[];
    timeoutMs?: number;
    maxRetries?: number;
    retryBaseDelayMs?: number;
    retryableRead?: boolean;
    signal?: AbortSignal;
    suppressErrorLog?: boolean;
  } = {},
): Promise<SupabaseRestResult<T>> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    return {
      data: null,
      error: 'Database service is not configured yet.',
      code: 'CONFIG_MISSING',
      details: null,
      hint: null,
      status: 503,
    };
  }

  const accessToken =
    typeof options.accessToken === 'string' && options.accessToken.trim()
      ? options.accessToken.trim()
      : undefined;

  const useService = Boolean(options.useServiceRole && !accessToken);
  if (options.useServiceRole && accessToken && process.env.NODE_ENV === 'development') {
    console.warn(
      `[BTech Corner Supabase REST] Both useServiceRole and accessToken were passed; using user accessToken to preserve RLS (table=${extractSafeTarget(path)}).`,
    );
  }

  const key = useService ? cfg.serviceRoleKey : cfg.anonKey;
  if (!key) {
    return {
      data: null,
      error: 'Server administrative credentials are missing.',
      code: 'ADMIN_KEY_MISSING',
      details: null,
      hint: null,
      status: 503,
    };
  }

  const roleMode: 'authenticated' | 'service_role' | 'anon' = accessToken
    ? 'authenticated'
    : useService
      ? 'service_role'
      : 'anon';

  const headers: Record<string, string> = {
    apikey: key,
    'Content-Type': 'application/json',
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  } else if (!isModernOpaqueApiKey(key)) {
    headers.Authorization = `Bearer ${key}`;
  }

  if (options.prefer) {
    headers.Prefer = options.prefer;
  }

  const method = options.method ?? 'GET';
  const isSafeRead = method === 'GET' || Boolean(method === 'POST' && options.retryableRead);
  const table = extractSafeTarget(path);
  const safePath = extractSafePath(path);
  const defaultTimeoutMs = getDefaultRestTimeoutMs();
  const timeoutMs =
    typeof options.timeoutMs === 'number' && Number.isFinite(options.timeoutMs)
      ? Math.max(500, Math.min(Math.round(options.timeoutMs), MAX_REST_TIMEOUT_MS))
      : defaultTimeoutMs;
  // Strictly bound retries to GET or explicitly opted-in read-only/STABLE RPC POST calls.
  // Mutations and side-effect RPCs never auto-retry.
  const maxRetries = isSafeRead
    ? typeof options.maxRetries === 'number' && Number.isFinite(options.maxRetries)
      ? Math.max(0, Math.min(Math.round(options.maxRetries), 3))
      : DEFAULT_GET_MAX_RETRIES
    : 0;
  const retryBaseDelayMs =
    typeof options.retryBaseDelayMs === 'number' && Number.isFinite(options.retryBaseDelayMs)
      ? Math.max(10, Math.min(Math.round(options.retryBaseDelayMs), 2_000))
      : DEFAULT_RETRY_BASE_DELAY_MS;
  const totalAttempts = maxRetries + 1;

  if (options.signal?.aborted) {
    return {
      data: null,
      error: 'Database request was cancelled.',
      code: 'ABORTED',
      details: null,
      hint: null,
      status: 499,
    };
  }

  const execute = async (): Promise<SupabaseRestResult<T>> => {
  for (let attempt = 0; attempt < totalAttempts; attempt++) {
    if (options.signal?.aborted) {
      return {
        data: null,
        error: 'Database request was cancelled.',
        code: 'ABORTED',
        details: null,
        hint: null,
        status: 499,
      };
    }

    const controller = new AbortController();
    let timedOut = false;
    const onCallerAbort = () => {
      controller.abort(options.signal?.reason ?? new DOMException('Request cancelled.', 'AbortError'));
    };
    if (options.signal) {
      options.signal.addEventListener('abort', onCallerAbort, { once: true });
    }
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort(new DOMException(`Request timed out after ${timeoutMs}ms`, 'TimeoutError'));
    }, timeoutMs);

    try {
      const res = await fetch(`${cfg.url}/rest/v1${path}`, {
        method,
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        cache: 'no-store',
        signal: controller.signal,
      });

      const { payload, rawText } = await safeParseResponse(res);

      if (!res.ok) {
        const code = extractStringField(payload, ['code', 'error_code']);
        const details = extractStringField(payload, ['details']);
        const hint = extractStringField(payload, ['hint']);
        const message = parseSupabaseError(
          payload,
          rawText,
          res.statusText || 'Database request failed.',
        );

        const canRetryStatus =
          isSafeRead && attempt < maxRetries && isRetryableStatusForGet(res.status);
        if (canRetryStatus) {
          const delayMs = computeRetryDelayMs(attempt, retryBaseDelayMs);
          if (process.env.NODE_ENV === 'development' && !options.suppressErrorLog) {
            console.warn(
              `[BTech Corner Supabase REST Retry] ${JSON.stringify({
                table,
                method,
                roleMode,
                status: res.status,
                attempt: attempt + 1,
                maxAttempts: totalAttempts,
                delayMs,
              })}`,
            );
          }
          await sleepMs(delayMs);
          continue;
        }

        if (process.env.NODE_ENV === 'development' && !options.suppressErrorLog) {
          const isExpectedFallback = Boolean(code && options.expectedErrorCodes?.includes(code));
          const logLine = JSON.stringify({
            table,
            path: safePath,
            method,
            roleMode,
            status: res.status,
            code,
            details,
            hint,
            attempts: attempt + 1,
            message,
          });
          if (isExpectedFallback) {
            console.warn(`[BTech Corner Supabase REST Fallback] ${logLine}`);
          } else {
            console.error(`[BTech Corner Supabase REST Error] ${logLine}`);
          }
        }

        return {
          data: null,
          error: message,
          code,
          details,
          hint,
          status: res.status,
        };
      }

      if (res.status !== 204 && rawText.trim() && payload === null && method === 'GET') {
        return {
          data: null,
          error: 'Database returned an unexpected non-JSON response.',
          code: 'INVALID_JSON_RESPONSE',
          details: null,
          hint: null,
          status: 502,
          count: null,
        };
      }

      const contentRange = res.headers.get('content-range');
      let parsedCount: number | null = null;
      if (contentRange) {
        const slashIdx = contentRange.lastIndexOf('/');
        if (slashIdx !== -1) {
          const totalStr = contentRange.slice(slashIdx + 1).trim();
          if (/^\d+$/.test(totalStr)) {
            parsedCount = Number(totalStr);
          }
        }
      }

      return {
        data: payload as T,
        error: null,
        code: null,
        details: null,
        hint: null,
        status: res.status,
        count: parsedCount,
      };
    } catch (err) {
      if (options.signal?.aborted && !timedOut) {
        return {
          data: null,
          error: 'Database request was cancelled.',
          code: 'ABORTED',
          details: null,
          hint: null,
          status: 499,
        };
      }

      const caught = formatCaughtError(err);
      const isTimeout =
        timedOut ||
        caught.name === 'TimeoutError' ||
        caught.name === 'AbortError' ||
        caught.code === 'UND_ERR_CONNECT_TIMEOUT' ||
        caught.code === 'UND_ERR_HEADERS_TIMEOUT' ||
        caught.code === 'ETIMEDOUT';
      const normalizedCode =
        caught.code ??
        (timedOut ? 'REQUEST_TIMEOUT' : isTimeout ? 'UND_ERR_CONNECT_TIMEOUT' : 'NETWORK_ERROR');
      const canRetry =
        isSafeRead && attempt < maxRetries && isTransientNetworkFailure(caught);

      if (canRetry) {
        const delayMs = computeRetryDelayMs(attempt, retryBaseDelayMs);
        if (process.env.NODE_ENV === 'development' && !options.suppressErrorLog) {
          console.warn(
            `[BTech Corner Supabase REST Retry] ${JSON.stringify({
              table,
              method,
              roleMode,
              code: normalizedCode,
              attempt: attempt + 1,
              maxAttempts: totalAttempts,
              delayMs,
            })}`,
          );
        }
        await sleepMs(delayMs);
        continue;
      }

      if (process.env.NODE_ENV === 'development' && !options.suppressErrorLog) {
        console.error(
          `[BTech Corner Supabase REST Network Error] ${JSON.stringify({
            table,
            path: safePath,
            method,
            roleMode,
            name: caught.name,
            code: normalizedCode,
            timeoutMs,
            attempts: attempt + 1,
            details: caught.details,
            message: caught.message,
          })}`,
        );
      }

      return {
        data: null,
        error: isTimeout
          ? `Database request timed out after ${timeoutMs}ms.`
          : 'Unable to reach database service.',
        code: normalizedCode,
        details: caught.details,
        hint: null,
        status: isTimeout ? 504 : 502,
      };
    } finally {
      clearTimeout(timer);
      if (options.signal) {
        options.signal.removeEventListener('abort', onCallerAbort);
      }
    }
  }

  return {
    data: null,
    error: 'Unable to reach database service.',
    code: 'NETWORK_ERROR',
    details: null,
    hint: null,
    status: 502,
  };
  };

  // Deduplicate only non-authenticated reads (never share in-flight promises across user JWTs)
  if (isSafeRead && !options.signal && !accessToken) {
    const dedupeKey = buildInflightReadKey(roleMode, accessToken, method, path, options.body);
    const existing = inflightReadRequests.get(dedupeKey);
    if (existing) {
      return existing as Promise<SupabaseRestResult<T>>;
    }
    const pending = execute().finally(() => {
      inflightReadRequests.delete(dedupeKey);
    });
    inflightReadRequests.set(dedupeKey, pending as Promise<SupabaseRestResult<unknown>>);
    return pending;
  }

  return execute();
}
