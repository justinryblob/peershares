/* ---------- instant start ----------
   The last data loaded for a player is kept on this device (IndexedDB), so the next visit can draw the market at
   once from it while live data loads (marked by a thin moving bar at the top). It is replaced on every load and
   deleted on log out. While saved data is on screen, anything that changes the game waits for the live data. */
const SNAP_V = 1; // bump when the queries in data.js change shape, so old saved copies are ignored
const SNAP_MAX_AGE = 7 * 864e5;
let snapDb = null;
const snapOpen = new Promise((ok) => {
  try {
    const r = indexedDB.open('peershares', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('snap');
    r.onsuccess = () => ok((snapDb = r.result));
    r.onerror = r.onblocked = () => ok(null);
  } catch {
    ok(null); // no IndexedDB (some locked-down browsers): start the normal way
  }
});
// the copy saved for this account, if there is a usable one
const snapRead = (uid) =>
  snapOpen.then(
    (db) =>
      db &&
      new Promise((ok) => {
        try {
          const g = db.transaction('snap').objectStore('snap').get('last');
          g.onsuccess = () => {
            const s = g.result;
            ok(s && s.v === SNAP_V && s.uid === uid && Date.now() - s.at < SNAP_MAX_AGE ? s : null);
          };
          g.onerror = () => ok(null);
        } catch {
          ok(null);
        }
      }),
  );
// put() copies the data straight away, so later changes to the same objects don't leak into the saved copy
function snapSave(s) {
  try {
    snapDb
      ?.transaction('snap', 'readwrite')
      .objectStore('snap')
      .put({ ...s, v: SNAP_V, at: Date.now() }, 'last');
  } catch {}
}
function snapClear() {
  snapOpen.then((db) => {
    try {
      db?.transaction('snap', 'readwrite').objectStore('snap').clear();
    } catch {}
  });
}

let freshGate = null, // a promise while saved data is on screen; it resolves once live data has replaced it
  freshDone = null;
// on: saved data is on screen (bar shown, game-changing calls wait). off: live data is in (they go ahead). The bar
// itself stays until the view has been redrawn with live data (renderView calls staleBarOff), because the view is
// left alone while someone is typing in it.
function setStale(on) {
  if (on) {
    document.documentElement.setAttribute('data-stale', '');
    $('#main')?.setAttribute('aria-busy', 'true');
    if (!freshGate) freshGate = new Promise((r) => (freshDone = r));
  } else if (freshGate) {
    freshDone();
    freshGate = null;
  }
}
function staleBarOff() {
  document.documentElement.removeAttribute('data-stale');
  $('#main')?.removeAttribute('aria-busy');
}
// sb.rpc waits while saved data is on screen. The load that ends that wait calls its RPCs with rpcNow, which never
// waits: an RPC of the load waiting for the load to finish would hold it up for good. (A list of exempt names was
// used before; the calendar and limit-order loads were added later without joining it, so every return that drew
// the saved copy before sign-in answered, which is most returns after the hourly sign-in refresh, stayed on the
// saved copy until a reload.)
let rpcNow = null;
if (sb) {
  const _rpc = sb.rpc;
  rpcNow = _rpc;
  sb.rpc = (fn, args, opts) => (freshGate ? freshGate.then(() => _rpc(fn, args, opts)) : _rpc(fn, args, opts));
}
