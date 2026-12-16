// On It service worker: offline shell + push notifications that open the app when tapped.
const CACHE = 'onit-v2';
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html']).catch(() => {}))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // Network first, falling back to cache, so updates arrive but the app still opens offline.
  e.respondWith(fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res; }).catch(() => caches.match(req).then((r) => r || caches.match('./index.html'))));
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  // Nudges from the PA carry Yes / Not now buttons.
  const actions = d.nudge ? [{ action: 'yes', title: d.yes || 'Yes' }, { action: 'no', title: 'Not now' }] : [];
  e.waitUntil(self.registration.showNotification(d.title || 'On It', {
    body: d.body || '', icon: 'icons/icon-192.png', badge: 'icons/badge.png', tag: d.tag || 'onit', actions,
    data: { url: d.url || './#home', nudge: d.nudge || null, open: d.open || null },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const data = e.notification.data || {};
  if (e.action === 'no') return; // Not now: nothing to do
  // Yes on "join": open the meeting link itself. Other Yes answers are carried out by the app.
  if (e.action === 'yes' && data.open) { e.waitUntil(self.clients.openWindow(data.open)); return; }
  const target = e.action === 'yes' && data.nudge ? './#nudge/' + encodeURIComponent(data.nudge) + '/yes' : data.url || './';
  const url = new URL(target, self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if (c.url.startsWith(self.registration.scope)) { c.navigate(url); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
