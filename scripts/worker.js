// Each install is atomic. Do not capture other apps on the shared Pages origin.
self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const c = await caches.open(version)
      await c.addAll(assets.map((s) => new Request(s, { cache: 'reload' })))
    })(),
  ),
)
self.addEventListener('message', (e) => {
  if (e.data === 'activate') self.skipWaiting()
})
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith('sillage-') && k !== version) await caches.delete(k)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return
  e.respondWith(
    (async () => {
      const c = await caches.open(version)
      const key =
        e.request.mode === 'navigate' ? new URL('index.html', self.registration.scope) : e.request
      // Vite varies static files by Origin. Only these same-origin precached assets
      // can match; module requests can carry Origin when the install fetch did not.
      return (await c.match(key, { ignoreSearch: true, ignoreVary: true })) || fetch(e.request)
    })(),
  )
})
