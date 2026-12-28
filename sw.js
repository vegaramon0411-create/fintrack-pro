/* FinTrack Pro: service worker minimo. Red primero (siempre la version nueva), salvo /icons/ que sale del celular; si no hay internet, lo ultimo que se vio.
   Nunca toca /api ni lo que no sea GET. Subir VERSION fuerza a limpiar el cache viejo. */
var VERSION = 'ft-v2';
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.indexOf('/api/') === 0) return;
  // Iconos (3D, logo, imagenes de arranque): casi nunca cambian, asi que salen al instante del celular; si no estan, se piden y se guardan.
  if (u.pathname.indexOf('/icons/') === 0) {
    e.respondWith(caches.match(r).then(function (hit) {
      return hit || fetch(r).then(function (res) { if (res && res.ok) { var cp = res.clone(); caches.open(VERSION).then(function (c) { c.put(r, cp); }); } return res; });
    }));
    return;
  }
  e.respondWith(fetch(r).then(function (res) {
    if (res && res.ok) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(r, copy); }); }
    return res;
  }).catch(function () { return caches.match(r); }));
});
