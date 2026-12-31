/* VLR HSE – service worker : fonctionne hors ligne + envoi différé en arrière-plan */
importScripts('config.js', 'outbox.js');
const CACHE = 'vlr-hse-v2';
const FICHIERS = ['./', 'index.html', 'style.css', 'app.js', 'outbox.js', 'config.js', 'vlr-form.js', 'manifest.webmanifest', 'logo.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Cache d'abord (rapide, hors ligne), mise à jour en tâche de fond. ignoreSearch : le QR code ajoute des paramètres à l'adresse.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => {
      const reseau = fetch(req).then(r => {
        if (r && r.ok) { const copie = r.clone(); caches.open(CACHE).then(c => c.put(req.url.split('?')[0], copie)); }
        return r;
      }).catch(() => hit);
      return hit || reseau;
    })
  );
});
self.addEventListener('sync', e => {
  if (e.tag === 'vlr-envoi') e.waitUntil(VLR_OUTBOX.vider());
});
