const CACHE_NAME = 'triple20-v1.2.0';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/icons/icon.svg',
  './css/themes.css',
  './css/base.css',
  './css/components.css',
  './css/game.css',
  './js/app.js',
  './js/core/storage.js',
  './js/core/audio.js',
  './js/core/checkout.js',
  './js/core/stats.js',
  './js/core/state.js',
  './js/ui/dartboard.js',
  './js/ui/keypad.js',
  './js/ui/visuals.js',
  './js/ui/screens.js',
  './js/ui/overlays.js',
  './js/modes/registry.js',
  './js/modes/x01.js',
  './js/modes/cricket.js',
  './js/modes/countUp.js',
  './js/modes/freePlay.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        PRECACHE_ASSETS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => null)
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return new Response('Hors ligne', { status: 503, statusText: 'Offline' });
      })
  );
});
