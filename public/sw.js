// Keeps the app opening without a connection, and shows alerts when it's closed.
const CACHE = 'parea-12';                                           // the number in web.js
const SHELL = ['/', '/app.css', '/app.js', '/geo.js', '/i18n.js', '/icons.js', '/ui.js', '/net.js', '/mapview.js', '/map-style.js', '/demo.js', '/fx.js', '/photo.js', '/rides.js', '/version.js', '/steady.js', '/history.js', '/streets.js', '/roads.js', '/web.js', '/pbf.js', '/towns.js', '/friends.js', '/ready.js', '/heading.js',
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
  const urgent = d.type === 'sos' || d.type === 'trial', shake = urgent ? 3 : d.type === 'drill' ? 1 : 0;      // a test shakes once
  // "SOS" in Morse code, for phones that shake: ... --- ...
  const dot = [110, 110], dash = [330, 110], gap = (x) => [...x, ...x, x[0], 330], sos = [...gap(dot), ...gap(dash), ...gap(dot)];
  // Several messages of one conversation become one notice with all of them in it.
  const before = d.type === 'chat' && d.tag ? self.registration.getNotifications({ tag: d.tag }).then((all) => all[0]?.body || '', () => '') : Promise.resolve('');
  e.waitUntil(before.then((was) => self.registration.showNotification(d.title || 'Parea', {
    body: was ? [...was.split('\n').slice(-5), d.body].join('\n') : d.body || '', tag: d.tag, renotify: !!d.tag, icon: '/icon-192.png', badge: '/badge.png', timestamp: d.ts,
    requireInteraction: urgent, vibrate: shake ? Array(shake).fill(sos).flat() : [120, 60, 120], data: { url: d.url || '/', ack: d.ack },
  // Tells the friend who sent an SOS that it has rung here. "Is OK" takes the SOS away.
  })).then(() => receipt(d.ack)).then(() => d.type === 'safe' && self.registration.getNotifications({ tag: d.tag.replace(/^safe-/, 'sos-') }).then((all) => all.forEach((n) => n.close()))));
});
const receipt = (ack, saw) => ack && fetch('/api/got', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...ack, saw }) }).catch(() => {});
// Swept away: that is somebody who has seen it.
self.addEventListener('notificationclose', (e) => e.waitUntil(Promise.resolve(receipt(e.notification.data?.ack, true))));

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url || '/';
  e.waitUntil(Promise.resolve(receipt(e.notification.data?.ack, true)));
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((all) => {
    const open = all.find((c) => 'focus' in c);
    if (!open) return self.clients.openWindow(url);
    open.postMessage({ open: url });
    return open.focus();
  }));
});
