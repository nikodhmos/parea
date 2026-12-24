// Keeps the app opening without a connection, and shows alerts when it's closed.
const CACHE = 'parea-1';
const SHELL = ['/', '/app.css', '/app.js', '/geo.js', '/i18n.js', '/icons.js', '/ui.js', '/net.js', '/mapview.js', '/map-style.js', '/demo.js',
  '/vendor/maplibre.js', '/vendor/maplibre-worker.js', '/vendor/maplibre.css', '/vendor/qrcode.js', '/fonts/latin.woff2', '/fonts/greek.woff2', '/icon-192.png', '/app.webmanifest'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((all) => Promise.all(all.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !SHELL.includes(url.pathname)) return;
  const fixed = /^\/(vendor|fonts)\//.test(url.pathname);
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), hit = await cache.match(url.pathname);
    if (fixed && hit) return hit;
    // The newest version when the network answers quickly, the saved one otherwise.
    const fresh = fetch(e.request).then((r) => { if (r.ok) cache.put(url.pathname, r.clone()); return r; });
    if (!hit) return fresh;
    return Promise.race([fresh, new Promise((r) => setTimeout(r, 2500, hit))]).catch(() => hit);
  })());
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* empty */ }
  const urgent = d.type === 'sos';
  e.waitUntil(self.registration.showNotification(d.title || 'Parea', {
    body: d.body || '', tag: d.tag, renotify: !!d.tag, icon: '/icon-192.png', badge: '/badge.png', timestamp: d.ts,
    requireInteraction: urgent, vibrate: urgent ? [500, 200, 500, 200, 900] : [120, 60, 120], data: { url: d.url || '/' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((all) => {
    const open = all.find((c) => 'focus' in c);
    if (!open) return self.clients.openWindow(url);
    open.postMessage({ open: url });
    return open.focus();
  }));
});
