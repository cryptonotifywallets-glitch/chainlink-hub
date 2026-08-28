/* ============================================================
   ChainLink Hub — Unified Service Worker
   Merges caching strategies from both modules:
     - Wallet Link Generator  (cache-first static assets)
     - ChainTrack Tracker     (network-only for live RPC data)
   Key rule: NEVER cache blockchain RPC / price API calls.
   ============================================================ */

const CACHE_NAME = 'chainlink-hub-v2';

const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './receiver.html',
  './manifest.json',
  './css/linkgen.css',
  './css/tracker.css',
  './css/hub.css',
  './js/auth.js',
  './js/api.js',
  './js/qr.js',
  './js/linkgen.js',
  './js/tracker.js',
  './js/hub.js',
  './icons/icon-192.png',
  './icons/icon-256.png',
  './icons/icon-384.png',
  './icons/icon-512.png',
  './icons/icon-192-maskable.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
  './icons/favicon-16.png',
  'https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js',
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap'
];

/* ---- Hosts that must NEVER be cached (live blockchain data) ---- */
const NEVER_CACHE_HOSTS = [
  'llamarpc.com',
  'ankr.com',
  'cloudflare-eth.com',
  'blockchain.info',
  'blockstream.info',
  'solana.com',
  'polygon-rpc.com',
  'binance.org',
  'arb1.arbitrum.io',
  'base.org',
  'min-api.cryptocompare.com',
  'api.coingecko.com',
  'eth.llamarpc.com',
  'rpc.ankr.com',
  'api.mainnet-beta.solana.com',
  'publicnode.com',
  'blxrbdn.com'
];

function isNeverCache(url) {
  return NEVER_CACHE_HOSTS.some(function (h) {
    return url.hostname.indexOf(h) !== -1;
  });
}

/* ---- Install: pre-cache core assets (tolerate individual failures) ---- */
self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.allSettled(
        ASSETS_TO_CACHE.map(function (url) {
          return cache.add(url).catch(function (err) {
            console.warn('[SW] Failed to cache:', url, err);
          });
        })
      );
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

/* ---- Activate: purge old caches from previous versions / modules ---- */
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keyList) {
      return Promise.all(
        keyList.map(function (key) {
          if (key !== CACHE_NAME) {
            console.log('[SW] Deleting old cache:', key);
            return caches.delete(key);
          }
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

/* ---- Fetch: smart strategy per request type ---- */
self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }

  /* 1) Live blockchain RPC / price APIs — network ONLY, never cache.
        If offline, return a JSON error so the tracker UI degrades
        gracefully instead of crashing. */
  if (isNeverCache(url)) {
    event.respondWith(
      fetch(req).catch(function () {
        return new Response('{"error":"offline","message":"Network unavailable — live blockchain data requires a connection."}', {
          status: 503,
          headers: { 'Content-Type': 'application/json' }
        });
      })
    );
    return;
  }

  /* 2) Navigation requests — network-first, fall back to cached shell
        so the PWA works offline. */
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(function (res) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(function (c) { c.put(req, copy); });
          return res;
        })
        .catch(function () {
          return caches.match(req).then(function (r) {
            return r || caches.match('./index.html');
          });
        })
    );
    return;
  }

  /* 3) Everything else — cache-first with background update. */
  event.respondWith(
    caches.match(req).then(function (cached) {
      if (cached) {
        // Update cache in background (stale-while-revalidate style)
        fetch(req)
          .then(function (response) {
            if (response && response.status === 200) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then(function (cache) {
                cache.put(req, clone);
              });
            }
          })
          .catch(function () {});
        return cached;
      }
      // Not cached — try network, cache same-origin successes
      return fetch(req)
        .then(function (response) {
          if (response && response.status === 200 && url.origin === self.location.origin) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(function (cache) {
              cache.put(req, clone);
            });
          }
          return response;
        })
        .catch(function () {
          // Final offline fallback
          if (req.mode === 'navigate') return caches.match('./index.html');
          return new Response('Offline', {
            status: 503,
            statusText: 'Service Unavailable',
            headers: { 'Content-Type': 'text/plain' }
          });
        });
    })
  );
});

/* ---- Push notifications (transaction status changes) ---- */
self.addEventListener('push', function (event) {
  const data = event.data ? event.data.json() : {};
  const title = data.title || 'ChainLink Hub Update';
  const options = {
    body: data.body || 'Your transaction status changed.',
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    data: data.url || './index.html?action=history'
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  event.waitUntil(clients.openWindow(event.notification.data));
});

/* ---- Message: allow page to trigger skipWaiting ---- */
self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
