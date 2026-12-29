/* Só agenda avisos. Não guarda páginas nem ficheiros: um cache antigo impedia o escritório de abrir. */
self.addEventListener('install', (event) => { event.waitUntil(self.skipWaiting()); });
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => caches.delete(key)));
    await self.clients.claim();
    await flushDue();
  })());
});

function openPlan() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('adv-alerts', 1);
    req.onupgradeneeded = () => { req.result.createObjectStore('plan'); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function savePlan(alerts) {
  const db = await openPlan();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('plan', 'readwrite');
    tx.objectStore('plan').put(alerts, 'current');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

async function loadPlan() {
  const db = await openPlan();
  const alerts = await new Promise((resolve, reject) => {
    const tx = db.transaction('plan', 'readonly');
    const req = tx.objectStore('plan').get('current');
    req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return alerts;
}

function show(title, body, tag, when) {
  const opts = {
    body,
    tag,
    renotify: true,
    requireInteraction: true,
    silent: false,
    vibrate: [400, 160, 400, 160, 700],
    data: { tag, href: './' },
    actions: [{ action: 'stop', title: 'Desligar alarme' }],
  };
  const Trigger = self.TimestampTrigger;
  if (when > Date.now() + 15000 && typeof Trigger === 'function') {
    return self.registration.showNotification(title, { ...opts, showTrigger: new Trigger(when) });
  }
  if (when <= Date.now() + 15000) return self.registration.showNotification(title, opts);
  return Promise.resolve();
}

async function flushDue() {
  const alerts = await loadPlan();
  const now = Date.now();
  await Promise.all(alerts.map((a) => {
    const when = new Date(a.when).getTime();
    if (!Number.isFinite(when) || when > now + 15000) return Promise.resolve();
    return show(a.title, a.body, a.id, when);
  }));
}

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'flush') {
    event.waitUntil(flushDue());
    return;
  }
  if (data.type !== 'schedule' || !Array.isArray(data.alerts)) return;
  event.waitUntil((async () => {
    await savePlan(data.alerts);
    const ordered = [...data.alerts].sort((a, b) => String(a.when).localeCompare(String(b.when)));
    await Promise.all(ordered.map((a) => {
      const when = new Date(a.when).getTime();
      return show(a.title, a.body, a.id, Number.isFinite(when) ? when : Date.now());
    }));
  })());
});

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'adv-alerts') event.waitUntil(flushDue());
});

self.addEventListener('push', (event) => {
  let payload = { title: 'Moreira Rêgo', body: 'Há um aviso do escritório.', tag: 'adv-push', href: './' };
  try { payload = { ...payload, ...(event.data ? event.data.json() : {}) }; } catch { /* o aviso segue com o texto geral */ }
  event.waitUntil(self.registration.showNotification(payload.title, {
    body: payload.body,
    tag: payload.tag,
    renotify: true,
    requireInteraction: true,
    silent: false,
    vibrate: [400, 160, 400, 160, 700],
    data: { href: payload.href || './' },
    actions: [{ action: 'stop', title: 'Desligar alarme' }],
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'stop') return;
  const href = event.notification.data?.href || './';
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => 'focus' in c);
    if (open) {
      if ('navigate' in open && href && href !== './') open.navigate(href);
      return open.focus();
    }
    return self.clients.openWindow(href);
  }));
});
