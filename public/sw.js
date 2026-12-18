// Teyvat Nexus — Service Worker de Cache Permanente em Disco para Artes & Assets (estilo jogo)
const ASSET_CACHE = 'teyvat-nexus-assets-v1';

const CACHEABLE_IMAGE_HOSTS = [
  'enka.network',
  'gi.yatta.moe',
  'act-webstatic.hoyoverse.com',
  'upload-os-bbs.hoyolab.com',
  'fastcdn.hoyoverse.com',
  'static.wikia.nocookie.net'
];

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('teyvat-nexus-assets-') && k !== ASSET_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // Nunca intercepta rotas da própria API ou chunks de dev do Next.js
  if (url.origin === self.location.origin) return;

  const isGameAsset = CACHEABLE_IMAGE_HOSTS.some((host) =>
    url.hostname === host || url.hostname.endsWith(`.${host}`)
  );
  if (!isGameAsset) return;

  // Cache-First em disco: leu uma vez da internet, nos próximos F5 sai instantâneo do aparelho!
  event.respondWith(
    caches.open(ASSET_CACHE).then(async (cache) => {
      const cached = await cache.match(req);
      if (cached) return cached;
      try {
        const res = await fetch(req);
        if (res && (res.ok || res.type === 'opaque')) {
          cache.put(req, res.clone()).catch(() => {});
        }
        return res;
      } catch {
        return cached || Response.error();
      }
    })
  );
});
