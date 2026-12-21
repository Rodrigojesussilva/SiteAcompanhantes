const CACHE_NAME = 'fogo-paixao-shell-v1'
const APP_SHELL = ['/', '/index.html', '/admin.html', '/manifest.webmanifest', '/brand-symbol.svg']
const OFFLINE_READ_PATHS = new Set(['/api/profiles', '/api/billing/config', '/api/legal/contact'])

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('fogo-paixao-shell-') && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()))
})

self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  if (OFFLINE_READ_PATHS.has(url.pathname)) {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone()
        void caches.open(CACHE_NAME).then(cache => cache.put(request, copy))
      }
      return response
    }).catch(async () => (await caches.open(CACHE_NAME)).match(request) || Response.error()))
    return
  }
  if (url.pathname.startsWith('/api/')) return

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone()
        void caches.open(CACHE_NAME).then(cache => cache.put(url.pathname === '/admin' ? '/admin.html' : '/', copy))
      }
      return response
    }).catch(async () => {
      const cache = await caches.open(CACHE_NAME)
      return await cache.match(url.pathname === '/admin' || url.pathname === '/admin.html' ? '/admin.html' : '/') || Response.error()
    }))
    return
  }

  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/portraits/') || ['/brand-symbol.svg', '/brand-wordmark.svg', '/logo-fogo-paixao.svg', '/fogo-paixao-header.jpg', '/manifest.webmanifest'].includes(url.pathname)) {
    event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone()
        void caches.open(CACHE_NAME).then(cache => cache.put(request, copy))
      }
      return response
    })))
  }
})
