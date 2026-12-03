const CACHE_NAME = 'push-up-bros-v2';
const APP_SHELL = ['/push-up-bros/', '/push-up-bros/manifest.webmanifest', '/push-up-bros/icons/icon-192.svg', '/push-up-bros/icons/icon-512.svg', '/push-up-bros/icons/icon-maskable.svg'];
self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL))); self.skipWaiting(); });
self.addEventListener('activate', event => { event.waitUntil((async () => { const keys = await caches.keys(); await Promise.all(keys.filter(key => key.startsWith('push-up-bros-') && key !== CACHE_NAME).map(key => caches.delete(key))); await self.clients.claim(); })()); });
self.addEventListener('fetch', event => {
 const request = event.request;
 if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
 if (request.mode === 'navigate') { event.respondWith(fetch(request).then(response => { if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put('/push-up-bros/', response.clone())); return response; }).catch(async () => (await caches.match(request)) || (await caches.match('/push-up-bros/')))); return; }
 event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => { if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone())); return response; })));
});
