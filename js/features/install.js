/* ---------- INSTALL AS AN APP ----------
   PeerShares is a progressive web app: manifest.webmanifest (name, icons, opens without the browser bars) plus
   sw.js (opens it from saved files). Chrome and Edge (Android, Chromebooks, Windows, Mac) fire
   `beforeinstallprompt` once the site can be installed; it's kept so Settings → App can offer an Install button.
   The browser's own install banner is left alone. Safari on iPhone and iPad has no such event: players add it from
   the Share menu, so Settings shows those steps instead. */
const appInstall = (() => {
  let ask = null; // the saved beforeinstallprompt event
  const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const apple = () =>
    /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function body() {
    if (installed())
      return '<p class="hint" style="margin-top:0">You\'re using the installed app. Updates arrive on their own, the same as on the website.</p>';
    if (ask)
      return `<p class="hint" style="margin-top:0">Put PeerShares on your home screen or in your app launcher. It opens in its own window, without the browser bars, and updates on its own.</p>
      <div class="set-row"><button type="button" class="btn small primary" id="stInstallBtn">Install PeerShares</button></div>`;
    if (apple())
      return '<p class="hint" style="margin-top:0">Put PeerShares on your home screen: in Safari, tap <b style="color:var(--ink)">Share</b> (the square with an arrow), then <b style="color:var(--ink)">Add to Home Screen</b>. It opens full-screen, like an app.</p>';
    return '<p class="hint" style="margin-top:0">Put PeerShares on your home screen or in your app launcher: in Chrome or Edge, open the browser menu and choose <b style="color:var(--ink)">Install PeerShares</b> (on Android: <b style="color:var(--ink)">Add to Home screen</b>). If it isn\'t there, this browser or your school doesn\'t allow installing apps; the website works the same.</p>';
  }
  function bind() {
    const btn = document.getElementById('stInstallBtn');
    if (!btn || !ask) return;
    btn.onclick = async () => {
      const ev = ask;
      ask = null; // a saved prompt can only be shown once
      try {
        await ev.prompt();
        await ev.userChoice;
      } catch (e) {}
      refresh();
    };
  }
  function refresh() {
    const box = document.getElementById('stInstall');
    if (!box) return;
    box.innerHTML = body();
    bind();
  }
  addEventListener('beforeinstallprompt', (e) => {
    ask = e;
    refresh();
  });
  addEventListener('appinstalled', () => {
    ask = null;
    refresh();
    toast('PeerShares is on your home screen now.', false, { title: 'App installed' });
  });
  return {
    panel: () => `<section class="panel"><h2>App</h2><div id="stInstall">${body()}</div></section>`,
    bind,
    apple,
    installed,
  };
})();
