/* PeerShares service worker: opens the site from a saved copy of its own files.
   GitHub Pages lets browsers reuse files for only 10 minutes; after that every visit first re-checks index.html and
   its ~50 css/js files with the server before anything runs. This serves them from a saved, complete set instead,
   then re-downloads the set in the background after each visit and swaps it in whole for the next visit (only if
   every file arrived and something changed), so old and new files are never mixed. So: a new deploy reaches each
   player on their next visit after it's out.
   Only the site's own files are touched; the database, CDNs and fonts go to the network as always.
   It also shows push notifications and opens the right page when one is tapped (end of this file).
   To turn it off for everyone: see README ("Service worker"). */
const PREFIX = 'ps-site-'; // one cache per saved set
const META = 'ps-meta'; // names the current complete set; only moved once a new set is fully written
const ROOT = new URL(self.registration.scope).pathname; // e.g. /peershares/
const INDEX = ROOT; // the page itself, saved under the folder URL
const POINTER = ROOT + '__current-set';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim().then(refresh))); // first set right away

// the current complete saved set, if any
async function currentSet() {
  const m = await (await caches.open(META)).match(POINTER);
  const name = m && (await m.text());
  return name && (await caches.has(name)) ? caches.open(name) : null;
}

self.addEventListener('fetch', (e) => {
  const req = e.request,
    url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(ROOT)) return;
  const page = req.mode === 'navigate';
  // the page: only the site's start page (any ?query, e.g. coming back from Google sign-in); other pages: network
  if (page && url.pathname !== ROOT && url.pathname !== ROOT + 'index.html') return;
  if (!page && (url.search || req.headers.has('range'))) return;
  if (page) e.waitUntil(refresh()); // fetch the newest files for next time
  e.respondWith(
    (async () => {
      const set = await currentSet();
      return (set && (await set.match(page ? INDEX : url.pathname))) || fetch(req);
    })().catch(() => fetch(req)),
  );
});

// Re-download index.html and every file it refers to; save them as a new set if all arrived and anything changed.
let refreshing = null;
const refresh = () =>
  (refreshing ||= saveSet()
    .catch(() => {})
    .finally(() => (refreshing = null)));
async function saveSet() {
  const get = (path) => fetch(path, { cache: 'no-cache' }); // ask GitHub Pages; unchanged files come back cheaply
  const index = await get(INDEX);
  if (!index.ok || index.redirected) return; // a redirected response can't be used to open the page
  const html = await index.clone().text();
  let files = [...new Set([...html.matchAll(/(?:src|href)="([^"#?:]+)"/g)].map((m) => m[1]))]
    .filter((f) => !f.startsWith('/'))
    .map((f) => ROOT + f);
  // A linked file that doesn't load (a typo, or a deploy still going out) is left out of the set: the page then gets
  // it from the network, as it would without this worker, and the rest of the new set still goes in.
  const all = await Promise.all(files.map((f) => get(f).catch(() => null)));
  const ok = all.map((r, i) => (r?.ok && !r.redirected ? i : -1)).filter((i) => i >= 0);
  files = ok.map((i) => files[i]);
  const resps = ok.map((i) => all[i]);
  // only save when something changed: compare a hash of every file with the current set's
  const sum = async (rs) => {
    const bufs = await Promise.all(rs.map((r) => r.clone().arrayBuffer()));
    const joined = new Uint8Array(bufs.reduce((n, b) => n + b.byteLength + 1, 0));
    let at = 0;
    for (const b of bufs) {
      joined.set(new Uint8Array(b), at);
      at += b.byteLength + 1;
    }
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', joined))]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('');
  };
  const fresh = await sum([index, ...resps]);
  const set = await currentSet();
  if (set) {
    const old = await Promise.all([INDEX, ...files].map((f) => set.match(f)));
    if (old.every(Boolean) && (await sum(old)) === fresh) return;
  }
  const name = PREFIX + String(Date.now()).padStart(15, '0');
  const c = await caches.open(name);
  await c.put(INDEX, index);
  await Promise.all(files.map((f, i) => c.put(f, resps[i])));
  const prev = await (await (await caches.open(META)).match(POINTER))?.text();
  await (await caches.open(META)).put(POINTER, new Response(name)); // switch only now that the set is complete
  // keep the previous set too (a page that started loading from it can finish); drop anything older
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== name && k !== prev) await caches.delete(k);
  // a newer version replaced the one open pages are running: tell them (main.js reloads or says so)
  if (prev) for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage('ps-new-version');
}

/* ---------- notifications ----------
   Sent by supabase/functions/push: { title, body, tag, league, hash }. The switch is in js/features/push.js. */
self.addEventListener('push', (e) => {
  let d = {};
  try {
    d = e.data.json();
  } catch {}
  // always show something: browsers take the permission away from sites that receive a push and show nothing
  e.waitUntil(
    self.registration.showNotification(d.title || 'PeerShares', {
      body: d.body || '',
      tag: d.tag,
      icon: ROOT + 'icons/icon-192.png',
      data: { league: d.league || null, hash: d.hash || '' },
    }),
  );
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const { league = null, hash = '' } = e.notification.data || {};
  e.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: 'window' }),
        page = open.find((c) => c.focused) || open.find((c) => c.visibilityState === 'visible') || open[0];
      if (page) {
        try {
          await page.focus();
          page.postMessage({ type: 'ps-open', league, hash }); // js/features/push.js goes to the league and page
          return;
        } catch {} // it closed meanwhile
      }
      await self.clients.openWindow(ROOT + (league ? '?l=' + encodeURIComponent(league) : '') + hash);
    })(),
  );
});
