/* ---------- WHAT'S NEW ----------
   A small card that tells everyone about an update once, the next time they're logged in. Closing it (either button
   or ✕) remembers NEWS.id on this device, so it doesn't come back. For the next update: change id and the text. It
   waits for the tutorial and any dialog to finish first, and stays out of the way of the Floating Bubble's panel. */
const NEWS = {
  id: 'glass-2026-12',
  key: 'ps_news_seen',
  tag: 'New look',
  title: 'Meet Liquid Glass',
  text: "PeerShares can now look like clear glass over a wallpaper you choose. Set how frosted the glass is, the background and the text colour, and give the Floating Bubble and the stock tables their own glass too. It's a beta, so it stays off until you turn it on in Settings.",
};
const news = (() => {
  let el = null,
    since = 0;
  function close() {
    store.set(NEWS.key, NEWS.id);
    el?.remove();
    el = null;
    document.removeEventListener('keydown', key);
  }
  function key(e) {
    if (e.key === 'Escape' && el && !$('#dlg').open && !document.querySelector('.tr')) close();
  }
  function tryIt() {
    close();
    location.hash = '#settings';
    // once Settings has drawn, bring the Liquid Glass panel into view
    let n = 0;
    const t = setInterval(() => {
      const g = document.getElementById('stGlass');
      if (g || ++n > 20) clearInterval(t);
      if (!g) return;
      g.scrollIntoView({ behavior: 'smooth', block: 'start' });
      g.classList.add('news-flash');
      setTimeout(() => g.classList.remove('news-flash'), 2400);
    }, 150);
  }
  function show() {
    const on = document.documentElement.dataset.glass === 'on';
    el = document.createElement('section');
    el.className = 'news-card';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-labelledby', 'newsT');
    el.innerHTML = `<button type="button" class="news-x" aria-label="Close">✕</button>
      <div class="news-art" aria-hidden="true"><i></i><i></i><i></i></div>
      <span class="news-tag">${esc(NEWS.tag)}</span>
      <h3 id="newsT">${esc(NEWS.title)}</h3>
      <p>${esc(NEWS.text)}</p>
      <div class="news-row"><button type="button" class="btn small ghost news-no">Not now</button><button type="button" class="btn small primary news-go">${on ? 'Open Settings' : 'Try Liquid Glass'}</button></div>`;
    el.querySelector('.news-x').onclick = close;
    el.querySelector('.news-no').onclick = close;
    el.querySelector('.news-go').onclick = tryIt;
    document.body.append(el);
    document.addEventListener('keydown', key);
  }
  // shown once someone is logged in and the app is up, after the tutorial (which starts within a couple of seconds)
  setInterval(() => {
    if (el) {
      el.hidden = !!document.querySelector('.tr'); // never on top of the tutorial
      return;
    }
    const seen = store.get(NEWS.key);
    const ready = S.uid && !$('#app').hidden && !$('#dlg').open && !document.querySelector('.tr, .fb-warn');
    if (seen === NEWS.id || !ready) {
      since = 0;
      return;
    }
    if (!since) since = Date.now();
    else if (Date.now() - since > 3000) show();
  }, 1000);
  return { show, close };
})();
