// Sparar appen och ledens linje i mobilen så att de fungerar utan täckning.
// Bakgrundskartan sparas etapp för etapp när man ber om det, se js/savemap.js.
const CACHE = 'etapp-1-v16';
const FILES = [
  './', 'style.css', 'manifest.webmanifest', 'icon.svg', 'icon.png', 'data/etapper.json',
  'js/app.js', 'js/geo.js', 'js/status.js', 'js/places.js', 'js/stops.js', 'js/departures.js', 'js/timetable.js', 'js/cache.js', 'js/services.js',
  'js/icons.js', 'js/items.js', 'js/cluster.js', 'js/filter.js', 'js/dom.js', 'js/panel.js', 'js/trailstyle.js', 'js/basemap.js', 'js/savemap.js', 'vendor/protomaps/protomaps-leaflet.js', 'js/done.js', 'js/stagelist.js', 'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('etapp-1-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});
// Sparad kopia först, så att appen öppnar direkt även med dålig täckning.
// Höj versionen i CACHE när någon fil ändras, annars får mobilen inte uppdateringen.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(caches.open(CACHE).then(async (c) => (await c.match(event.request.mode === 'navigate' ? './' : event.request, { ignoreSearch: true })) ?? fetch(event.request)));
});
