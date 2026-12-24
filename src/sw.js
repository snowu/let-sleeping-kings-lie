// The build writes the version and the list of files in here: see vite.config.ts.
const NAME = `kings-${'BUILD'}`;
const FILES = ['FILES'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});

// Other games share this address, so only our own old versions go.
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((n) => n.startsWith('kings-') && n !== NAME).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  // The page itself comes from the network when there is one, so a new version shows at once.
  if (request.mode === 'navigate') {
    e.respondWith(fetch(request).catch(() => caches.open(NAME).then((c) => c.match('./', { ignoreVary: true }))));
    return;
  }
  e.respondWith(caches.open(NAME).then((c) => c.match(request, { ignoreVary: true })).then((hit) => hit || fetch(request)));
});
