// Offline cache. VERSION is stamped by tools/build.mjs; change it by hand if you edit files without Node.
const VERSION = '8256184e34';
const CACHE = 'daje-' + VERSION;
const SHELL = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'js/app.js', 'js/ui.js', 'js/art.js', 'js/audio.js', 'js/content.js', 'js/learn.js', 'js/play.js', 'js/schedule.js', 'js/screens.js', 'js/store.js', 'js/text.js',
  'content/index.json', 'content/rewards.json', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
const fresh = u => new Request(u, { cache: 'reload' });

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE); await c.addAll(SHELL.map(fresh));
  const ix = await (await c.match('content/index.json')).json();          // packs listed in the index are cached automatically
  await c.addAll([ix.topics, ...ix.packs.map(p => p.file)].map(f => fresh('content/' + f)));
  if (!self.registration.active) self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('daje-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), hit = await c.match(e.request, { ignoreSearch: true }); if (hit) return hit;
    try { return await fetch(e.request); } catch (err) { if (e.request.mode === 'navigate') return (await c.match('index.html')) || Response.error(); throw err; }
  })());
});
