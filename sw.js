/* Service Worker for 한 곡 (PWA).
   Caches the app shell, hashed bundles, track catalogue, and album cover art so the installed app
   launches instantly on phones and laptops, while never interfering with Spotify OAuth or playback APIs. */
const SHELL = 'hangok-shell-v26';
const ART = 'hangok-art-v4';
const MAX_ART = 360;

const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './data/tracks.json',
  './data/taste.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(SHELL).then(cache => cache.addAll(PRECACHE).catch(() => {})).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => /^hangok-(?:shell|art)-v/.test(k) && k !== SHELL && k !== ART).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

let artWrites = 0;
async function trimArtCache() {
  const cache = await caches.open(ART);
  const keys = await cache.keys();
  if (keys.length > MAX_ART) {
    await Promise.all(keys.slice(0, keys.length - MAX_ART).map(k => cache.delete(k)));
  }
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Never touch Spotify auth, API, SDK, or embedded iframe player traffic
  if (
    url.hostname.endsWith('spotify.com') ||
    url.hostname === 'sdk.scdn.co' ||
    url.hostname.includes('spotifycdn.com')
  ) {
    return;
  }

  // Album cover URLs contain a content hash. Reuse them between visits.
  if (url.hostname === 'i.scdn.co') {
    event.respondWith(
      caches.open(ART).then(async cache => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok || res.type === 'opaque') {
          const saveArt = cache.put(req, res.clone()).then(() => {
            if (artWrites++ % 16 === 0) return trimArtCache();
          });
          event.waitUntil(saveArt.catch(() => {}));
        }
        return res;
      }),
    );
    return;
  }

  // Same-origin files only
  if (url.origin !== self.location.origin) return;

  const isNav = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  const isData = url.pathname.endsWith('/data/tracks.json') || url.pathname.endsWith('/data/taste.json') || url.pathname.endsWith('/manifest.webmanifest');

  if (isNav || isData) {
    // Network-first so fresh deployments arrive immediately, with instant offline fallback
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL).then(c => c.put(isNav ? './index.html' : req, copy));
          }
          return res;
        })
        .catch(() => caches.match(isNav ? './index.html' : req)),
    );
    return;
  }

  // Hashed build assets & icons: cache-first
  if (url.pathname.includes('/assets/') || url.pathname.includes('/icons/')) {
    event.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(SHELL).then(c => c.put(req, copy));
        }
        return res;
      })),
    );
  }
});
