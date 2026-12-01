/* Só agenda avisos. Não guarda páginas nem ficheiros: um cache antigo impedia o escritório de abrir. */
self.addEventListener('install', (event) => { event.waitUntil(self.skipWaiting()); });
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const blocked = keys.includes('adv-static-v2');
    await Promise.all(keys.map((key) => caches.delete(key)));
    await self.clients.claim();
    if (!blocked) return;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    await Promise.all(windows.map((client) => client.navigate?.(client.url)));
  })());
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
