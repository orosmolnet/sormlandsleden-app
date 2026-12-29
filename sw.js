// Saves the app and the trail line on the phone so that they work without coverage.
// The base map is saved stage by stage on request, see js/savemap.js.
const CACHE = 'etapp-1-local';
const FILES = [
  './', 'style.css', 'manifest.webmanifest', 'icon.svg', 'icon.png', 'data/etapper.json',
  'js/app.js', 'js/geo.js', 'js/status.js', 'js/places.js', 'js/stops.js', 'js/departures.js', 'js/timetable.js', 'js/cache.js', 'js/services.js',
  'js/icons.js', 'js/items.js', 'js/cluster.js', 'js/filter.js', 'js/dom.js', 'js/panel.js', 'js/trailstyle.js', 'js/basemap.js', 'js/savemap.js', 'vendor/protomaps/protomaps-leaflet.js', 'js/done.js', 'js/stagelist.js', 'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css',
];

// no-cache asks the server whether a file has changed, so that unchanged files are not downloaded again.
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'no-cache' })))));
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('etapp-1-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});
// Saved copy first, so that the app opens right away even with poor coverage.
// Phones get an update when CACHE changes. The workflow replaces "local" with the commit when publishing.
self.addEventListener('fetch', (event) => {
  const { origin, pathname } = new URL(event.request.url);
  if (event.request.method !== 'GET' || origin !== location.origin) return;
  const home = self.registration.scope;
  if (event.request.mode === 'navigate' && ![home, `${home}index.html`].includes(origin + pathname)) {
    // Unknown addresses get the 404 page from the server. Without coverage the user is sent to the map.
    event.respondWith(fetch(event.request).catch(() => Response.redirect(home)));
    return;
  }
  event.respondWith(caches.open(CACHE).then(async (c) => (await c.match(event.request.mode === 'navigate' ? './' : event.request, { ignoreSearch: true })) ?? fetch(event.request)));
});
