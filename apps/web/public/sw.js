/* Sem cache de páginas: só agenda avisos do sistema, mesmo com o separador fechado. */
const STATIC = 'adv-static-v2';
self.addEventListener('install', (event) => { event.waitUntil(self.skipWaiting()); });
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== STATIC).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.includes('/assets/')) return;
  event.respondWith(caches.open(STATIC).then(async (cache) => {
    const hit = await cache.match(req);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok) void cache.put(req, res.clone());
    return res;
  }));
});

function show(title, body, tag, when) {
  const opts = { body, tag, renotify: true, data: { tag } };
  const Trigger = self.TimestampTrigger;
  if (when > Date.now() + 15000 && typeof Trigger === 'function') {
    return self.registration.showNotification(title, { ...opts, showTrigger: new Trigger(when) });
  }
  if (when <= Date.now() + 15000) return self.registration.showNotification(title, opts);
  return Promise.resolve();
}

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type !== 'schedule' || !Array.isArray(data.alerts)) return;
  event.waitUntil(Promise.all(data.alerts.map((a) => {
    const when = new Date(a.when).getTime();
    return show(a.title, a.body, a.id, Number.isFinite(when) ? when : Date.now());
  })));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => 'focus' in c);
    if (open) return open.focus();
    return self.clients.openWindow('./');
  }));
});
