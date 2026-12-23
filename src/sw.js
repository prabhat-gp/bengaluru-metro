/* Lets the app open without network, for example on an underground platform. The build fills in FILES and the versions (vite.config.js).
   The dev server does not use this file. */
const MINE = 'metro3d-',
  APP = `${MINE}app-__VERSION__`,
  CITY = `${MINE}city-__DATA__`, // the parts of the city somebody has seen
  FILES = ['__FILES__'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(APP).then((c) => c.addAll(FILES))));

// A new version waits until the last tab of the old one is closed, so an open page never gets files that don't fit it.
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith(MINE) && k != APP && k != CITY) await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);

// the page: the newest one, or the kept one when the network is gone, broken or very slow
const page = async (r) => {
  const own = await (await caches.open(APP)).match('index.html'),
    net = fetch(r);
  if (!own) return net;
  const fresh = net.then(
    (a) => (a.ok || a.type == 'opaqueredirect' ? a : own),
    () => own,
  );
  return Promise.race([fresh, new Promise((ok) => setTimeout(() => ok(own), 2500))]);
};

// files with a version in their name never change: the kept copy is always right
const kept = async (e, name, r) => {
  const c = await caches.open(name),
    hit = await c.match(r, { ignoreVary: true });
  if (hit) return hit;
  const a = await fetch(r);
  if (a.ok) e.waitUntil(c.put(r, a.clone()).catch(() => {})); // no space left: it works without
  return a;
};

// where a file is kept; null: not our business
const place = (u) =>
  u.origin != self.location.origin
    ? null
    : u.pathname.includes('/data/city/')
      ? CITY
      : u.search.startsWith('?v=') || u.pathname.includes('/assets/')
        ? APP
        : null;

self.addEventListener('fetch', (e) => {
  const r = e.request,
    name = place(new URL(r.url));
  if (r.method != 'GET') return;
  if (r.mode == 'navigate') e.respondWith(page(r));
  else if (name) e.respondWith(kept(e, name, r));
});

// what the page had loaded before this was running
self.addEventListener('message', (e) =>
  e.waitUntil(
    Promise.all(
      e.data.map(async (u) => {
        const name = place(new URL(u));
        if (name) await kept(e, name, u).catch(() => {});
      }),
    ),
  ),
);
