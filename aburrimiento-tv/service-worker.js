/* ABURRIMIENTO TV — service worker: guarda la app para abrirla sin conexión.
   Tus vídeos y tu música no pasan por aquí: se leen directamente del aparato. */
const VERSION = 'atv-v1.0.0';
const RECURSOS = ['./', './index.html', './app.html', './styles.css', './app.js', './nucleo.js', './almacen.js', './plataformas.js', './manifest.json', './icono.svg', './icono-192.png', './icono-512.png'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.allSettled(RECURSOS.map(r => cache.add(r)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    try {
      const red = await fetch(e.request);
      if (red.ok) cache.put(e.request, red.clone());
      return red;
    } catch {
      return (await cache.match(e.request, { ignoreSearch: true })) || (await cache.match('./app.html')) || Response.error();
    }
  })());
});
