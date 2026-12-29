/* Offline cache: serves the app shell when there is no network. Bump VERSION on each release, and the ?v= on css/hud.css (here and in index.html) to match. */
const VERSION = 'growroom-v182';
const SHELL = ['./', './index.html', './css/hud.css?v=182', './manifest.webmanifest', './icons/herbalist-logo-v168.webp', './js/plants.js', './js/catalog.js', './js/gourds.js', './js/maize.js', './js/melons.js', './js/library.js', './js/blooms.js', './js/looks.js', './js/timing.js', './js/econ.js', './js/pheno.js', './js/scent.js', './js/guide.js', './js/sim.js', './js/breed.js', './js/genes.js', './js/hunt.js', './js/modes.js', './js/podshape.js', './js/fruit3d.js', './js/gourd3d.js', './js/maize3d.js', './js/melon3d.js', './js/capsicum.js', './js/cross.js', './js/tomato.js', './js/tomshape.js', './js/cropgenes.js', './js/melongenes.js', './js/strains.js', './js/diary.js', './js/reel.js', './js/process.js', './js/orders.js', './js/eshop.js', './js/blend.js', './js/daily.js', './js/garden.js', './js/nursery.js', './js/mroom.js', './js/sfx.js', './js/render.js', './js/vendor/three.min.js', './js/leafpaint.js', './js/cropleaf.js', './js/bloom3d.js', './js/plant3d.js', './js/podcut.js', './js/fruitcut.js', './js/mini.js', './js/comic.js', './js/cine.js', './js/setpiece.js', './js/clinic.js', './js/saga.js', './js/crew.js', './js/comps.js', './js/coop.js', './js/weekly.js', './js/crossui.js', './js/ui.js', './icons/herbalist-badge-96-v168.png', './icons/herbalist-touch-180-v168.png', './icons/herbalist-app-192-v168.png', './icons/herbalist-app-512-v168.png', './icons/herbalist-maskable-512-v168.png', './icons/herbalist-fav-32-v168.png', './icons/herbalist-fav-64-v168.png'];
// v1.27: each file is cached on its own, so one missing file can never stop the worker installing (v1.25 renamed the icons, the old names 404'd,
// addAll failed, and with no working worker Android dropped the installed app back to a Chrome shortcut with the Chrome badge)
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => { })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// game files and styles: network first (so one refresh gets the new version), cache when offline. Everything else: cache first.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url), same = url.origin === location.origin;
  if (/firebaseio\.com$|firebasedatabase\.app$/.test(url.hostname) || /event-stream/.test(e.request.headers.get('accept') || '')) return; // co-op room traffic goes straight to the network
  if (/\/audio\//.test(url.pathname)) return; // the theme song streams in byte ranges, which the cache cannot store
  const fresh = same && (e.request.mode === 'navigate' || /\.(html|js|css|webmanifest)$/.test(url.pathname) || url.pathname.endsWith('/')) && !/vendor\//.test(url.pathname);
  const put = res => { if (res.ok && same) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); } return res; };
  if (fresh) {
    e.respondWith(Promise.race([fetch(e.request, { cache: 'no-cache' }).then(put), new Promise((_, rej) => setTimeout(rej, 3500))])
      .catch(() => caches.match(e.request).then(hit => hit || caches.match('./index.html'))));
    return;
  }
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(put).catch(() => caches.match('./index.html'))));
});
// care reminders: the game saves its next reminder here; on phones that allow periodic background sync, show it when due
self.addEventListener('periodicsync', e => { if (e.tag !== 'care') return; e.waitUntil(caches.open('growroom-remind').then(c => c.match('remind.json').then(r => r && r.json()).then(rem => {
  if (!rem || rem.shown || Date.now() < rem.at) return; rem.shown = true;
  return c.put('remind.json', new Response(JSON.stringify(rem))).then(() => self.registration.showNotification(rem.title, { body: rem.body, icon: 'icons/herbalist-app-192-v168.png', badge: 'icons/herbalist-badge-96-v168.png', tag: 'care' }));
}))); });
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => { const c = cs.find(x => 'focus' in x); return c ? c.focus() : self.clients.openWindow('./'); })); });
