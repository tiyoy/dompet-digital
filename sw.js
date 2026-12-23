/**
 * Service Worker — Offline-First with Fresh Updates
 * Uses Network-First (updating cache) when online, falling back seamlessly to Cache when offline.
 */

const CACHE_NAME = 'dompet-digital-v17';
const FONT_ORIGINS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './favicon.ico',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/css/variables.css',
  './assets/css/main.css',
  './assets/css/components.css',
  './js/app.js',
  './js/db/db.js',
  './js/utils/constants.js',
  './js/modules/ui.js',
  './js/modules/reports.js',
  './js/modules/backup.js',
  './js/modules/ocr.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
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
  const isFontOrigin = FONT_ORIGINS.includes(url.origin);
  if (url.origin !== self.location.origin && !isFontOrigin) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        const cacheable = response && (response.status === 200 || (isFontOrigin && response.type === 'opaque'));
        if (cacheable) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => {
          if (cached) return cached;
          if (request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return new Response('Offline', { status: 503, statusText: 'Offline' });
        })
      )
  );
});
