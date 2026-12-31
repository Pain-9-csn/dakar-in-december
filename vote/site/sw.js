// Reçoit l'annonce du résultat, même quand la page est fermée
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.titre || 'Dakar in December', { body: d.texte || 'Le résultat du vote est arrivé.', icon: '/assets/icone.png', badge: '/assets/badge.png', tag: d.tag || 'vote', renotify: true, lang: 'fr' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => { const p = l.find((c) => new URL(c.url).pathname === '/'); return p ? p.focus() : self.clients.openWindow('/'); }));
});
