// BTech Corner — Privacy-Safe Static Asset Service Worker
// Caches ONLY public static assets (icons, images, fonts, Next.js hashed static bundles)
// and the dedicated /offline fallback page.
//
// NEVER caches:
// - Authenticated/private HTML pages or RSC payloads
// - /api/* requests (including SHREE AI, auth, resources, admin)
// - /auth/* OAuth callbacks
// - Any cross-origin request (Supabase, Google, Gemini, etc.)
// - Any response marked Cache-Control: private or no-store

const CACHE_VERSION = 'btech-corner-static-v1';
const OFFLINE_URL = '/offline';

const PRECACHE_ASSETS = [
  OFFLINE_URL,
  '/favicon.ico',
  '/manifest.webmanifest',
  '/icons/favicon-32x32.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/images/btech-corner-mark.png',
];

const STATIC_PATH_PREFIXES = ['/_next/static/', '/icons/', '/images/'];
const STATIC_EXACT_PATHS = new Set([
  '/favicon.ico',
  '/icon.png',
  '/apple-icon.png',
  '/manifest.webmanifest',
]);
const STATIC_EXTENSIONS = /\.(?:woff2?|ttf|otf|png|jpg|jpeg|webp|avif|gif|svg|ico|css|js|mjs)$/i;

const PRIVATE_PATH_PREFIXES = [
  '/api/',
  '/auth/',
  '/admin',
  '/dashboard',
  '/profile',
  '/notifications',
  '/moderator',
  '/rep',
  '/onboarding',
  '/login',
  '/register',
  '/ai-assistant',
];

function isPrivateOrDynamicRequest(url, request) {
  if (request.method !== 'GET') return true;
  if (url.origin !== self.location.origin) return true;
  if (request.headers.has('authorization')) return true;
  if (request.headers.get('rsc') === '1') return true;
  if (url.searchParams.has('_rsc')) return true;
  if (request.headers.has('next-router-state-tree')) return true;

  for (const prefix of PRIVATE_PATH_PREFIXES) {
    if (url.pathname.startsWith(prefix)) return true;
  }
  return false;
}

function isCacheableStaticAsset(url) {
  if (STATIC_EXACT_PATHS.has(url.pathname)) return true;
  for (const prefix of STATIC_PATH_PREFIXES) {
    if (url.pathname.startsWith(prefix)) return true;
  }
  return STATIC_EXTENSIONS.test(url.pathname) && !url.pathname.startsWith('/pdfjs/');
}

function isSafeToStore(response) {
  if (!response || response.status !== 200 || response.type !== 'basic') return false;
  const cc = (response.headers.get('cache-control') || '').toLowerCase();
  if (cc.includes('no-store') || cc.includes('private')) return false;
  return true;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_ASSETS.map((asset) =>
            cache.add(new Request(asset, { cache: 'reload' })).catch(() => undefined),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('btech-corner-') && key !== CACHE_VERSION)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Only handle same-origin GET requests that are never auth/API/private
  if (request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  // Navigation requests: strictly network-first, never cache SSR/authenticated HTML
  if (request.mode === 'navigate') {
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) {
      return;
    }
    event.respondWith(
      fetch(request).catch(async () => {
        const cachedOffline = await caches.match(OFFLINE_URL);
        if (cachedOffline) return cachedOffline;
        return new Response(
          '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline · BTech Corner</title></head><body style="font-family:system-ui,sans-serif;padding:2rem;text-align:center;"><h1>You are offline</h1><p>Check your internet connection and try again.</p></body></html>',
          {
            status: 503,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          },
        );
      }),
    );
    return;
  }

  // Strict privacy guard for all non-navigation fetches
  if (isPrivateOrDynamicRequest(url, request)) {
    return;
  }

  if (!isCacheableStaticAsset(url)) {
    return;
  }

  // Cache-first for immutable hashed Next.js assets; stale-while-revalidate for icons/images
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (isSafeToStore(response)) {
            const clone = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, clone)).catch(() => undefined);
          }
          return response;
        });
      }),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const networkPromise = fetch(request)
        .then((response) => {
          if (isSafeToStore(response)) {
            const clone = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, clone)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkPromise;
    }),
  );
});
