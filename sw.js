// Terrafall service worker: a file that hasn't changed is never asked for again, a new version shows up the next time the game is opened,
// and the game opens from its own copy when the server can't be reached or turns it away.
//
// Publishing writes files.json (tools/files-list.js, .github/workflows/pages.yml): each file's fingerprint. It is fetched once each time the game
// is opened, and a file whose copy here has that fingerprint is used with no request at all. Until Dec 27 2026 every file was asked about each
// time, some 2,300 requests, and a few reloads in a row ran into the host's limit ("Rate limit exceeded").
//
// With no list (a local server), it works as it did before the list: code is asked for each time, a picture once each time the game is opened.
const CACHE = 'botfall-v1'; // the game's first name, kept for the cache
const LIST = 'files.json', MARK = 'x-terrafall-print'; // (MARK: a kept copy's own fingerprint, on its headers)
const ART_WAIT = 3000;      // ms: a changed picture comes from the cache if the server takes longer (the newer one is kept for next time)
const LIST_WAIT = 5000;     // ms: the last list is used if the new one takes longer
const base = new URL('./', location.href).pathname;
let checked = new Set();    // (no list) art checked with the server since the game was last opened
let list = null;            // a promise of the list in use: { path: fingerprint }, or null for none

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

const kept = (req) => caches.open(CACHE).then((c) => c.match(req)).catch(() => undefined);
async function print(buf) { // (as tools/files-list.js: the first 12 digits of the SHA-1)
  return [...new Uint8Array(await crypto.subtle.digest('SHA-1', buf))].slice(0, 6).map((b) => b.toString(16).padStart(2, '0')).join('');
}
/** Keep a copy of a good answer, marked with the fingerprint of what really came (just after a release that may still be the old file: it is asked for again then). */
async function keep(req, res) {
  if (res.status !== 200) return;
  const buf = await res.arrayBuffer(), h = new Headers(res.headers); h.delete('content-encoding'); h.delete('content-length');
  h.set(MARK, await print(buf)); await (await caches.open(CACHE)).put(req, new Response(buf, { status: 200, headers: h }));
}
/** Ask the server (never the browser's own cache), and keep a copy. An answer that is no good (turned away, not found) counts as none if there is a copy. */
async function fromNetwork(e, hit) {
  const res = await fetch(e.request, { cache: 'no-cache' });
  if (!res.ok) { if (hit) throw new Error(res.status); return res; }
  const copy = res.clone(); e.waitUntil(keep(e.request, copy).catch(() => {}));
  return res;
}
const lastList = () => kept(LIST).then((r) => (r ? r.json() : null)).catch(() => null);
/** The list as published now: { files, res }; files null when there is none. It throws when the server can't be reached or turns us away. */
async function freshList() {
  const res = await fetch(LIST, { cache: 'no-cache' });
  if (res.status === 404) return { files: null }; if (!res.ok) throw new Error(res.status);
  const copy = res.clone(); return { files: await res.json(), res: copy };
}

/** The game is being opened: the page itself from the server, and with it the new list. When the page doesn't come, the kept one, with the list that goes with it. */
async function openPage(e) {
  checked = new Set(); const fresh = freshList(); fresh.catch(() => {}); let took; list = new Promise((ok) => { took = ok; });
  let res = null; try { res = await fetch(e.request, { cache: 'no-cache' }); } catch (err) { /* offline */ }
  if (res && res.ok) {
    const copy = res.clone(); e.waitUntil(keep(e.request, copy).catch(() => {}));
    const L = Promise.race([fresh, new Promise((ok, no) => setTimeout(() => no(new Error('slow')), LIST_WAIT))]).then(async (f) => {
      const c = await caches.open(CACHE); if (f.res) await c.put(LIST, f.res); else await c.delete(LIST); return f.files;
    }).catch(lastList);
    took(L); e.waitUntil(L); return res;
  }
  took(lastList()); // (a page that was never kept falls back to the game itself)
  return (await kept(e.request)) || (await kept('./')) || (await kept('./index.html')) || res || Response.error();
}

async function answer(e, url) {
  const req = e.request, art = /\/art\/.+\.(webp|png|jpe?g|svg)$/.test(url.pathname);
  const L = await (list || (list = lastList())); // (the browser stops this worker when it's idle, and starts it again: then the kept list)
  const want = L && !url.search && url.pathname.startsWith(base) ? L[decodeURIComponent(url.pathname.slice(base.length))] : undefined, hit = await kept(req);
  if (hit && want) {
    const has = hit.headers.get(MARK); if (has === want) return hit;
    if (!has) { // (a copy from before the list: its fingerprint is taken now)
      const buf = await hit.clone().arrayBuffer(); if ((await print(buf)) === want) { e.waitUntil(keep(req, hit.clone()).catch(() => {})); return hit; }
    }
  }
  if (art && hit && !want && checked.has(url.href)) return hit;
  if (art) checked.add(url.href);
  const net = fromNetwork(e, hit); if (!hit) return net;
  const safe = net.catch(() => hit); if (!art) return safe;
  e.waitUntil(safe); return Promise.race([safe, new Promise((done) => setTimeout(() => done(hit), ART_WAIT))]);
}

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || req.headers.has('range')) return;
  e.respondWith(req.mode === 'navigate' ? openPage(e) : answer(e, url));
});
