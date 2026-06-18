/**
 * sw.js — Service Worker "brise-cache" pour photo2kml.
 *
 * Principe :
 *  - Le nom du cache embarque un numéro de VERSION.
 *  - À chaque nouveau déploiement, on incrémente VERSION : le navigateur crée
 *    alors un tout nouveau cache et l'étape "activate" détruit les anciens,
 *    ce qui "brise" (invalide) le cache précédent et garantit que les
 *    utilisateurs récupèrent bien les derniers fichiers.
 *  - Tant que VERSION ne change pas, l'application reste disponible hors-ligne
 *    avec les fichiers déjà mis en cache.
 */

const VERSION = '1.0.0';
const CACHE_NAME = `photo2kml-v${VERSION}`;

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/app.js',
  './js/map.js',
  './js/kml.js',
  './js/gpx.js',
  './js/kmz.js',
  './js/exif-gps.js',
  './js/vendor/leaflet/leaflet.js',
  './js/vendor/leaflet/leaflet.css',
  './js/vendor/leaflet/images/marker-icon.png',
  './js/vendor/leaflet/images/marker-icon-2x.png',
  './js/vendor/leaflet/images/marker-shadow.png',
  './js/vendor/leaflet/images/layers.png',
  './js/vendor/leaflet/images/layers-2x.png',
  './js/vendor/jszip/jszip.min.js',
  './icons/icon192.png',
  './icons/icon512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(
        names
          .filter((name) => name.startsWith('photo2kml-') && name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // On ne touche qu'aux requêtes same-origin : les tuiles de carte (OSM/IGN)
  // et les polices Google Fonts restent gérées nativement par le navigateur.
  if (new URL(req.url).origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(networkFirst(req));
  } else {
    event.respondWith(cacheFirst(req));
  }
});

async function networkFirst(req) {
  try {
    const fresh = await fetch(req);
    const cache = await caches.open(CACHE_NAME);
    cache.put(req, fresh.clone());
    return fresh;
  } catch (err) {
    const cached = await caches.match(req);
    return cached || caches.match('./index.html');
  }
}

async function cacheFirst(req) {
  const cached = await caches.match(req);
  if (cached) return cached;
  try {
    const fresh = await fetch(req);
    const cache = await caches.open(CACHE_NAME);
    cache.put(req, fresh.clone());
    return fresh;
  } catch (err) {
    return cached; // undefined si jamais mis en cache : la requête échoue normalement
  }
}
