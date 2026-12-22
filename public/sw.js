// Pages: network first, so a new version shows up at once. Everything else: cached on first use.
// Pyodide (about 13 MB) is only stored after the first Python exercise, in its own cache.
// Only 'ztb-' caches are touched: on GitHub Pages the origin is shared with other projects.
const params = new URL(self.location.href).searchParams
const APP = `ztb-app-${params.get('build')}`
const PYODIDE = `ztb-pyodide-${params.get('pyodide')}`
const cacheOf = (url) => caches.open(url.includes('/pyodide/') ? PYODIDE : APP)

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('ztb-') && k !== APP && k !== PYODIDE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())))
self.addEventListener('message', (e) => e.waitUntil(
  Promise.allSettled(e.data.map(async (url) => { const c = await cacheOf(url); if (!(await c.match(url))) await c.add(url) }))))
self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  e.respondWith((async () => {
    const cache = await cacheOf(request.url)
    const load = async () => {
      const r = await fetch(request)
      if (r.ok) e.waitUntil(cache.put(request, r.clone()).catch(() => {}))
      return r
    }
    if (request.mode !== 'navigate') return (await cache.match(request, { ignoreVary: true })) ?? load()
    try { return await load() } catch { return (await cache.match(request, { ignoreSearch: true, ignoreVary: true })) ?? Response.error() }
  })())
})
