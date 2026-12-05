/* Offline cache: serves the app shell when there is no network. Bump VERSION on each release. */
const VERSION = 'growroom-v20';
const SHELL = ['./', './index.html', './manifest.webmanifest', './js/plants.js', './js/catalog.js', './js/library.js', './js/pheno.js', './js/guide.js', './js/sim.js', './js/process.js', './js/garden.js', './js/nursery.js', './js/sfx.js', './js/render.js', './js/vendor/three.min.js', './js/plant3d.js', './js/ui.js', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
    if (res.ok && new URL(e.request.url).origin === location.origin) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match('./index.html'))));
});
