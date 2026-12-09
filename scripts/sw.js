/* Saves the app's own files so it opens offline. It never touches the budget. */
const NAME = '__NAME__';
const VERSION = '__VERSION__';
const FILES = /*FILES*/[];
const CACHE = NAME + '-' + VERSION;
const HOME = 'index.html';
const url = (f) => new URL(f, self.registration.scope).href;

async function hash(buffer) {
  const d = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, '0')).join('');
}

async function saveAll() {
  const cache = await caches.open(CACHE);
  const list = FILES.slice();
  const worker = async () => {
    for (let item = list.shift(); item; item = list.shift()) {
      const [file, want] = item;
      /* The page itself is asked for by its folder address, because some hosts redirect index.html. */
      const r = await fetch(file === HOME ? url('./') : url(file), { cache: 'no-store' });
      if (!r.ok) throw new Error('Could not download ' + file);
      const body = await r.arrayBuffer();
      if ((await hash(body)) !== want) throw new Error('Wrong file: ' + file);
      await cache.put(url(file), new Response(body, { headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream' } }));
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
}

async function checkAll() {
  const cache = await caches.open(CACHE);
  for (const [file, want] of FILES) {
    const r = await cache.match(url(file));
    if (!r || (await hash(await r.arrayBuffer())) !== want) return false;
  }
  return FILES.length > 0;
}

self.addEventListener('install', (e) => {
  e.waitUntil(saveAll().catch(async (err) => {
    await caches.delete(CACHE);
    throw err;
  }));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith(NAME + '-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'use-update') self.skipWaiting();
  if (e.data === 'check') e.waitUntil(checkAll().then((ready) => e.ports[0]?.postMessage({ ready, version: VERSION, files: FILES.length })));
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const asked = r.url.split(/[?#]/)[0];
    /* bill photo reading (ocr/, about 7 MB): not part of the app download; kept the first time it is used, across app updates */
    if (asked.startsWith(url('ocr/'))) {
      const keep = await caches.open('ocr-' + NAME);
      const hit = await keep.match(asked);
      if (hit) return hit;
      const got = await fetch(r);
      if (got.ok) await keep.put(asked, got.clone());
      return got;
    }
    const file = r.mode === 'navigate' && asked !== url('licences.txt') ? url(HOME) : asked;
    return (await cache.match(file)) || fetch(r);
  })());
});
