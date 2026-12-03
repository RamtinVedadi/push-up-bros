const CACHE_NAME = 'push-up-bros-v3';
const APP_SHELL = [
  '/push-up-bros/',
  '/push-up-bros/manifest.webmanifest',
  '/push-up-bros/icons/icon-192.svg',
  '/push-up-bros/icons/icon-512.svg',
  '/push-up-bros/icons/icon-maskable.svg'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter(key => key.startsWith('push-up-bros-') && key !== CACHE_NAME)
        .map(key => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  // Only cache page navigations. Let scripts, styles, API calls and other assets
  // use the browser's normal network path to avoid consuming/duplicating bodies.
  if (request.mode !== 'navigate') return;

  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok) {
        try {
          const cachedCopy = response.clone();
          event.waitUntil(
            caches.open(CACHE_NAME)
              .then(cache => cache.put('/push-up-bros/', cachedCopy))
              .catch(error => console.warn('PWA navigation cache failed:', error))
          );
        } catch (cacheError) {
          console.warn('PWA response could not be cloned for caching:', cacheError);
        }
      }
      return response;
    } catch (networkError) {
      return (await caches.match(request)) || (await caches.match('/push-up-bros/'));
    }
  })());
});
