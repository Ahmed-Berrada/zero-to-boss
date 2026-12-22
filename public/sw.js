// Pages: network first, so a new version shows up at once. Everything else: cached on first use.
// Pyodide (about 13 MB) is therefore only stored after the first Python exercise.
const CACHE = 'ztb-1'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  const store = (r) => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy))) } return r }
  e.respondWith(request.mode === 'navigate'
    ? fetch(request).then(store).catch(() => caches.match(request, { ignoreSearch: true }))
    : caches.match(request).then((hit) => hit ?? fetch(request).then(store)))
})
