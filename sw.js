// Service worker for the published site: the app opens offline from the home screen.
// Files are served from the cache at once and refreshed in the background, so an update
// arrives on the next launch. Street tiles and other sites are left to the network.
const cacheName = 'transit-map-shell-v1'
const shell = ['./', 'index.html', 'styles.css', 'dist/app.js', 'mark.svg', 'manifest.webmanifest',
  'icons/app.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png']

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shell)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key !== cacheName).map(key => caches.delete(key))))
    .then(() => self.clients.claim()))
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  event.respondWith(caches.open(cacheName).then(async cache => {
    const cached = await cache.match(request, { ignoreSearch: true })
    const fresh = fetch(request).then(response => {
      if (response.ok) cache.put(request, response.clone())
      return response
    })
    if (!cached) return fresh
    // Keep the worker alive until the background refresh is stored.
    event.waitUntil(fresh.catch(() => {}))
    return cached
  }))
})
