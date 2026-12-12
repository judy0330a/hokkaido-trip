/* 新版離線快取：只管 /next/ 底下（和舊版的快取分開）。
   - 頁面與程式：網路優先，離線時用快取（所以永遠是最新版）
   - 圖片、帶版本號的程式檔：快取優先（檔名改了就是新檔案）
   - 雲端資料庫的連線從不經過這裡 */
const C = 'hk-next-v1';
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(C);
    const r = await fetch('./index.html', { cache: 'reload' });
    const html = await r.clone().text();
    await c.put('./index.html', r);
    const assets = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map(m => m[1]);
    const extra = ['../env.js', './manifest.webmanifest', './icon-192.png', './img/navplan.webp', './img/navspots.webp', './img/navledger.webp', './img/navmemo.webp', './img/headpig.webp', './img/headgoat.webp'];
    await Promise.all([...new Set([...assets, ...extra])].map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('hk-next-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  const envJs = u.pathname === new URL('../env.js', self.registration.scope).pathname;
  if (r.method !== 'GET' || u.origin !== self.location.origin || (!envJs && !u.pathname.startsWith(new URL('./', self.registration.scope).pathname))) return;
  const immutable = /\/assets\/.+-[\w-]{8,}\.\w+$/.test(u.pathname) || /\/img\//.test(u.pathname);
  if (immutable) {
    e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(C).then(c => c.put(r, cp)); } return res; })));
    return;
  }
  e.respondWith(fetch(new Request(r.url, { cache: 'no-cache', credentials: 'same-origin' })).then(res => {
    if (res.ok) { const cp = res.clone(); caches.open(C).then(c => c.put(r.mode === 'navigate' ? './index.html' : r, cp)); }
    return res;
  }).catch(() => caches.match(r.mode === 'navigate' ? './index.html' : r, { ignoreSearch: true }).then(m => m || caches.match('./index.html'))));
});
