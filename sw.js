/* Reçoit les notifications, même quand l'application est fermée. */
importScripts('config.js');
/* À chaque mise à jour : augmenter le numéro v= ici et dans index.html, ainsi que celui de CACHE. */
const CACHE = 'anniv-fichiers-9', FICHIERS = ['./', 'config.js?v=9', 'app.js?v=9', 'manifest.webmanifest', 'icone-192.png'].map(f => new URL(f, self.registration.scope).href);
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS))); });
self.addEventListener('activate', e => e.waitUntil(Promise.all([clients.claim(),
  caches.keys().then(l => Promise.all(l.filter(n => n.startsWith('anniv-fichiers-') && n !== CACHE).map(n => caches.delete(n))))])));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !FICHIERS.includes(e.request.url)) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copie = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request.url, copie))); }
    return r;
  }).catch(() => caches.match(e.request.url)));
});

/* La notification arrive vide : on demande au service quoi afficher. */
async function contenu() {
  const secours = { titre: 'Registre des anniversaires', texte: 'Un anniversaire approche. Ouvre l’application pour voir qui.' };
  try {
    const memo = await caches.match('code', { cacheName: 'anniv-memo' });
    const s = await self.registration.pushManager.getSubscription();
    if (!memo || !SERVICE) return secours;
    const corps = JSON.stringify({ action: 'rappel', code: await memo.text(), adresse: s ? s.endpoint : '' });
    /* Toute la salle est réveillée en même temps : si le service est occupé, on réessaie une fois */
    for (let i = 0; i < 2; i++) {
      if (i) await new Promise(f => setTimeout(f, 2000 + Math.random() * 6000));
      try {
        const m = await (await fetch(SERVICE, { method: 'POST', signal: AbortSignal.timeout(10000), body: corps })).json();
        if (m.ok) return m;
      } catch {}
    }
    return secours;
  } catch { return secours; }
}
self.addEventListener('push', e => e.waitUntil(contenu().then(m =>
  self.registration.showNotification(m.titre, { body: m.texte, icon: 'icone-192.png', badge: 'badge.png', lang: 'fr' }))));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window' }).then(l => l[0] ? l[0].focus() : clients.openWindow(self.registration.scope + '#responsable')));
});
