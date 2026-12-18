// Service Worker: App offline, Bilder dauerhaft im Cache, Wetter/APIs netzwerk-zuerst
const VERSION = 'madeira26-v11';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'data.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'vendor/leaflet.js', 'vendor/leaflet.css'];

self.addEventListener('install', e => {
  // cache: 'reload' umgeht den HTTP-Cache (GitHub Pages: 10 Min.), sonst landen alte Dateien im neuen Cache
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== 'madeira26-img' && k !== 'madeira26-tiles').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Bilder von Wikimedia: Cache zuerst
  if (/(^|\.)wikimedia\.org$/.test(url.hostname) && !url.pathname.startsWith('/w/api.php')) {
    e.respondWith(caches.open('madeira26-img').then(async c => {
      const hit = await c.match(req.url); if (hit) return hit;
      try { const r = await fetch(req); if (r.ok || r.type === 'opaque') c.put(req.url, r.clone()); return r; } catch { return Response.error(); }
    }));
    return;
  }
  // Kartenkacheln (OpenStreetMap): angesehene Kacheln dauerhaft offline
  if (url.hostname === 'tile.openstreetmap.org') {
    e.respondWith(caches.open('madeira26-tiles').then(async c => {
      const hit = await c.match(req.url); if (hit) return hit;
      try {
        const r = await fetch(req);
        // Gesperrte Kacheln („Access blocked“) kommen mit Status 200, aber cache-control: no-cache → nicht speichern
        if (r.ok && !/no-cache|no-store/i.test(r.headers.get('cache-control') || '')) c.put(req.url, r.clone());
        return r;
      } catch { return Response.error(); }
    }));
    return;
  }
  // Eigene Dateien: Cache sofort, im Hintergrund aktualisieren
  if (url.origin === location.origin) {
    e.respondWith(caches.open(VERSION).then(async c => {
      const hit = await c.match(req, { ignoreSearch: true });
      const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  // APIs (Open-Meteo, Commons-Suche): Netz zuerst, sonst Cache
  e.respondWith(fetch(req).then(r => { const cl = r.clone(); caches.open(VERSION).then(c => c.put(req, cl)); return r; })
    .catch(() => caches.match(req)));
});
