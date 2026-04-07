const CACHE = 'hermcord-v1';
const ASSETS = ['/manifest.json'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('message', e => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', e => {
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/')));
    return;
  }
  if (
    e.request.url.includes('/api/') ||
    e.request.url.includes('/v1/') ||
    e.request.url.includes('localhost:') ||
    e.request.url.includes('127.0.0.1')
  ) {
    return;
  }
  e.respondWith((async () => {
    if (e.request.method !== 'GET') return fetch(e.request);
    const url = new URL(e.request.url);
    const sameOrigin = url.origin === self.location.origin;
    const dest = e.request.destination;
    const isStatic = dest === 'script' || dest === 'style' || dest === 'image' || dest === 'font' || dest === 'manifest';
    if (!sameOrigin || !isStatic) return fetch(e.request);
    const cached = await caches.match(e.request, { ignoreSearch: true });
    if (cached) return cached;
    const res = await fetch(e.request);
    if (res && res.ok && res.type === 'basic') {
      const cache = await caches.open(CACHE);
      cache.put(e.request, res.clone());
    }
    return res;
  })());
});
