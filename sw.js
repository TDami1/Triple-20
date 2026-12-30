const APP_VERSION = '2.4.1';
const CACHE_NAME = `triple20-v${APP_VERSION}`;

const ASSETS = [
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
  './js/core/training.js',
  './js/core/precision.js',
  './js/ui/visuals.js',
  './js/ui/dartboard.js',
  './js/ui/keypad.js',
  './js/ui/overlays.js',
  './js/ui/screens.js',
  './js/modes/registry.js',
  './js/modes/x01.js',
  './js/modes/cricket.js',
  './js/modes/countUp.js',
  './js/modes/aroundTheClock.js',
  './js/modes/bobs27.js',
  './js/modes/hundredDarts.js',
  './js/modes/game121.js',
  './js/modes/catch40.js',
  './js/modes/jdc.js',
  './js/modes/routine.js',
  './js/modes/shanghai.js',
  './js/modes/killer.js',
  './js/modes/halveIt.js',
  './js/modes/gotcha.js',
  './js/modes/domination.js',
  './js/modes/sniper.js',
  './js/modes/minefield.js',
  './js/modes/challenge.js',
  './js/modes/freePlay.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => {
        if (!self.registration.active) {
          return self.skipWaiting();
        }
        return undefined;
      })
  );
});

self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (event.data.type === 'GET_VERSION') {
    const port = event.ports && event.ports[0];
    if (port) {
      port.postMessage({ version: APP_VERSION });
    } else if (event.source && typeof event.source.postMessage === 'function') {
      event.source.postMessage({ type: 'VERSION', version: APP_VERSION });
    }
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => {
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return undefined;
        });
    })
  );
});
