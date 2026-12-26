// The build fills in the files and the two versions, see vite.config.js
const PREFIX = 'metro3d-',
  APP = `${PREFIX}app-__VERSION__`,
  CITY = `${PREFIX}city-__DATA__`,
  FILES = ['__FILES__'],
  SLOW_NETWORK = 2500; // milliseconds

const keepApp = async () => (await caches.open(APP)).addAll(FILES);
// all but the version before this one: a page that is still open may need its files
const dropOldVersions = async () => {
  const old = (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name != APP && name != CITY),
    before = old.findLast((name) => name.startsWith(`${PREFIX}app-`));
  await Promise.all(old.filter((name) => name != before).map((name) => caches.delete(name)));
  await self.clients.claim();
};

const isApp = ({ pathname }) => {
  const home = new URL(self.registration.scope).pathname;
  return pathname == home || pathname == `${home}index.html`;
};
/** The newest page, or the one kept here when the network is gone or slow. A wrong address gets the answer of the server */
const pageFor = async (request) => {
  if (!isApp(new URL(request.url))) return fetch(request);
  const kept = await (await caches.open(APP)).match('./'),
    network = fetch(request);
  if (!kept) return network;
  const newest = network.then(
      (response) => (response.ok || response.type == 'opaqueredirect' ? response : kept),
      () => kept,
    ),
    tooSlow = new Promise((resolve) => setTimeout(() => resolve(kept), SLOW_NETWORK));
  return Promise.race([newest, tooSlow]);
};

// what some hosts send for a file they don't have
const isPage = (response) => Boolean(response.headers.get('content-type')?.includes('text/html'));
/** Files with a version in their address never change, so each is loaded only once */
const fileFor = async (request, cacheName, event) => {
  const cache = await caches.open(cacheName),
    options = { ignoreVary: true },
    kept = (await cache.match(request, options)) ?? (await caches.match(request, options));
  if (kept && !isPage(kept)) return kept;
  const response = await fetch(request);
  if (response.ok && !isPage(response)) event.waitUntil(cache.put(request, response.clone()).catch(() => {})); // no space left
  return response;
};
const cacheFor = ({ origin, pathname, search }) => {
  if (origin != self.location.origin || pathname.endsWith('.mp4')) return null; // browsers ask for films in parts
  if (/\/data\/[^/]+\/city\//.test(pathname)) return CITY;
  return search.startsWith('?v=') || pathname.includes('/assets/') ? APP : null;
};

// takes over at once. An open page keeps getting its own files, as every address has its version in it
self.addEventListener('install', (event) => event.waitUntil(keepApp().then(() => self.skipWaiting())));
self.addEventListener('activate', (event) => event.waitUntil(dropOldVersions()));
self.addEventListener('fetch', (event) => {
  const { request } = event,
    cacheName = cacheFor(new URL(request.url));
  if (request.method != 'GET') return;
  if (request.mode == 'navigate') event.respondWith(pageFor(request));
  else if (cacheName) event.respondWith(fileFor(request, cacheName, event));
});
// the page sends the addresses of what it had loaded before this worker ran
self.addEventListener('message', (event) => {
  const keep = async (address) => {
    const cacheName = cacheFor(new URL(address));
    if (cacheName) await fileFor(address, cacheName, event).catch(() => {});
  };
  event.waitUntil(Promise.all(event.data.map(keep)));
});
