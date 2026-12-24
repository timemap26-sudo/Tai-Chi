// 大檔（模型、辨識引擎）快取優先；程式碼網路優先，離線時才用快取。
const V = 'taiji-v1', BIG = 'taiji-big-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('taiji-') && x !== V && x !== BIG).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const big = /\/(models|vendor|fonts)\//.test(u.pathname);
  e.respondWith((async () => {
    const c = await caches.open(big ? BIG : V);
    const put = r => { if (r.ok && r.status === 200) c.put(e.request, r.clone()).catch(() => {}); return r; };
    if (big) return (await c.match(e.request)) || put(await fetch(e.request));
    try { return put(await fetch(e.request)); } catch (x) { const m = await c.match(e.request, { ignoreSearch: true }); if (m) return m; throw x; }
  })());
});
