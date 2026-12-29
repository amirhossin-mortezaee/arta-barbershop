/* آرایشگاه آرتا — lightweight service worker (offline shell + static asset cache)
 * Base-path aware: works at "/" and under sub-paths like "/arta-barbershop/". */
const VERSION = 'arta-v2';
const STATIC_CACHE = `${VERSION}-static`;
const ASSET_CACHE = `${VERSION}-assets`;

const SCOPE = self.registration.scope;
const toUrl = (relative) => new URL(relative, SCOPE).href;
const SCOPE_PATH = new URL('./', SCOPE).pathname;

const INDEX_URL = toUrl('index.html');
const OFFLINE_URL = toUrl('offline.html');
const SHELL = [
  '',
  'index.html',
  'favicon.svg',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'offline.html',
].map(toUrl);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(SHELL.map((href) => new Request(href, { cache: 'reload' }))))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(SCOPE_PATH)) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin')) return;

  // Navigations: network first, fall back to cached shell / offline page.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(STATIC_CACHE).then((cache) => cache.put(INDEX_URL, copy)).catch(() => undefined);
          return response;
        })
        .catch(async () => (await caches.match(INDEX_URL)) || (await caches.match(OFFLINE_URL)) || Response.error()),
    );
    return;
  }

  // Images & build assets: cache first, then network and store a copy.
  if (
    url.pathname.startsWith(`${SCOPE_PATH}assets/`) ||
    url.pathname.startsWith(`${SCOPE_PATH}images/`) ||
    url.pathname.startsWith(`${SCOPE_PATH}icons/`)
  ) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(ASSET_CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined);
            }
            return response;
          }),
      ),
    );
  }
});
