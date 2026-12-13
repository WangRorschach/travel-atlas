const CACHE = 'travel-atlas-routes-v3.1';
const SHELL = [
  './', './index.html', './data.json', './atlas-core.js', './routes.js', './route-snapshots.json', './mobile.css', './install.js',
  './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './vendor/maplibre-gl.css', './vendor/maplibre-gl.js'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('travel-atlas-') && key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  // Cache only this release's assets. Never cache tokens, GitHub requests or map tiles.
  const relative = url.pathname.slice(new URL(self.registration.scope).pathname.length);
  if (!(SHELL.includes('./' + relative) || relative.startsWith('vendor/'))) return;
  event.respondWith(caches.open(CACHE).then(async cache => {
    const cached = await cache.match(event.request, {ignoreSearch:true});
    if (relative === 'data.json'){
      try {
        const response = await fetch(event.request, {signal:AbortSignal.timeout(5000)});
        if (!response.ok) throw new Error('Itinerary network response: ' + response.status);
        await cache.put(event.request, response.clone());
        return response;
      } catch(error){
        if (cached) return cached;
        throw error;
      }
    }
    if (cached) return cached;
    const response = await fetch(event.request);
    if (response.ok) await cache.put(event.request, response.clone());
    return response;
  }));
});
