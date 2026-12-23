// Keeps the whole app on the phone, so it works without internet, and brings new versions in.
// tools/build.mjs fills in the two lines below; any change to any file changes VERSION.
const VERSION = '__VERSION__';
const FILES = __FILES__; // [address, fingerprint]
const CACHE = `siddur-${VERSION}`;

// GitHub's servers ignore the "?v=" and may give the previous file for some minutes after a new version is published.
// Such a file, kept under the new name, left a tablet on the old version for good (2026-12-23). So every file is
// checked against its fingerprint; when one does not match, the installation stops and is tried again later (main.js).
async function isRight(res, hash) {
  const d = await crypto.subtle.digest('SHA-256', await res.clone().arrayBuffer());
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('').startsWith(hash);
}

self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  const old = (await caches.keys()).filter(k => k.startsWith('siddur-') && k !== CACHE);
  for (const [url, hash] of FILES) {
    const key = `${url}?v=${hash}`;
    // A file that did not change (the 13MB PDF, for example) is copied from the previous version, not downloaded again.
    let res = await cache.match(key);
    if (res) continue; // checked before it was kept
    for (const k of old) { res = await (await caches.open(k)).match(key); if (res && await isRight(res, hash)) break; res = null; }
    res ??= await fetch(key, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    if (!await isRight(res, hash)) throw new Error(`${url}: not the new file yet`);
    await cache.put(key, res);
  }
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('siddur-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('message', e => { if (e.data === 'activate') self.skipWaiting(); });

const byPath = new Map(FILES.map(([url, hash]) => [new URL(url, self.registration.scope).pathname, `${url}?v=${hash}`]));

self.addEventListener('fetch', event => {
  const u = new URL(event.request.url);
  if (event.request.method !== 'GET' || u.origin !== location.origin) return;
  let path = u.pathname;
  if (path === new URL('./', self.registration.scope).pathname) path += 'index.html';
  // The Torah reading: from the internet when there is one, and saved, so a portion read once opens offline too.
  if (path.includes('/torah/') || path.includes('/library/') || path.includes('/chok/')) {
    event.respondWith((async () => {
      const cache = await caches.open('torah');
      try { const res = await fetch(event.request); if (res.ok) cache.put(event.request, res.clone()); return res; }
      catch (e) { return (await cache.match(event.request)) ?? Promise.reject(e); }
    })());
    return;
  }
  const key = byPath.get(path);
  if (!key) return;
  event.respondWith((async () => (await (await caches.open(CACHE)).match(key)) ?? fetch(event.request))());
});
