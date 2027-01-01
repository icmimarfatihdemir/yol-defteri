// Uygulama dosyalarını saklar: internet yokken de açılır. Harita karoları bilerek saklanmaz.
const SURUM = 'yd-5';
const DOSYALAR = ['./', 'index.html', 'style.css', 'app.js', 'core.js', 'plan.js', 'vendor/leaflet.js', 'vendor/leaflet.css', 'data/iller.json', 'data/ulkeler.json', 'data/yollar.json',
  'fonts/overpass-latin-wght-normal.woff2', 'fonts/overpass-latin-ext-wght-normal.woff2', 'manifest.webmanifest', 'icons/180.png', 'icons/192.png', 'icons/512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(SURUM).then(c => c.addAll(DOSYALAR.map(d => new Request(d, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('yd-') && x !== SURUM).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(SURUM).then(async c => (await c.match(e.request, { ignoreSearch: true })) || fetch(e.request)));
});
