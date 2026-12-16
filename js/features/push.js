/* ---------- NOTIFICATIONS ON THIS DEVICE ----------
   Web push: a notification on the phone or computer while PeerShares is closed. What gets sent and when is decided in
   the database (supabase/push_notifications.sql); supabase/functions/push sends it; sw.js shows it. This file is the
   switch in Settings, plus keeping the device's subscription tied to the player logged in on it.
   The switch is only drawn once push_key() exists and returns a key (the database and the sender are both set up).
   It's off until the player turns it on, separately on each device, and logging out turns it off: the next person on
   a shared Chromebook must never see someone else's notifications. */
const pushNotif = (() => {
  const FLAG = 'ps-push'; // { uid, ep, at }: who switched it on here, the saved address, and when it was last saved
  let key = null, // the sender's public key, once known
    asked = null; // the request for it
  const can = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const isOn = () => can() && Notification.permission === 'granted' && store.get(FLAG)?.uid === S.uid;
  const bytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const within = (ms, p, msg) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(msg)), ms))]);
  const reg = () => navigator.serviceWorker.getRegistration();
  const getSub = async () => (await reg())?.pushManager.getSubscription();

  function loadKey() {
    asked ||= sb.rpc('push_key').then(
      ({ data, error }) => {
        key = (!error && data) || null;
        if (!key) asked = null; // not set up yet, or no connection: ask again next time Settings opens
      },
      () => (asked = null),
    );
    return asked;
  }

  // gets this device's address from the browser and saves it for the player
  async function subscribe() {
    const r = await reg();
    if (!r) throw new Error('Reload the page and try again.');
    let s = await r.pushManager.getSubscription();
    const old = s?.options?.applicationServerKey;
    if (old && String(new Uint8Array(old)) !== String(bytes(key))) {
      await s.unsubscribe(); // made for a key that's no longer used: nothing can be sent to it
      s = null;
    }
    s ||= await within(
      15000,
      r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }),
      "Your browser couldn't reach its notification service. School networks sometimes block it; try again on other Wi-Fi.",
    );
    const { keys } = s.toJSON();
    const { error } = await sb.rpc('save_push_sub', {
      p_endpoint: s.endpoint,
      p_p256dh: keys.p256dh,
      p_auth: keys.auth,
    });
    if (error) throw error;
    store.set(FLAG, { uid: S.uid, ep: s.endpoint, at: Date.now() });
    return r;
  }
  async function turnOn() {
    if ((await Notification.requestPermission()) !== 'granted') {
      if (Notification.permission === 'denied') return; // the panel now says how to undo it
      throw new Error('Notifications stay off until you choose Allow.');
    }
    const r = await subscribe();
    toast('This device will get notifications now.', false, { title: 'Notifications on', scrawl: 'ding!' });
    // a first one straight away, so a block in the phone's or computer's own settings shows up now
    r.showNotification('Notifications are on', {
      body: "This is what they'll look like.",
      tag: 'hello',
      icon: 'icons/icon-192.png',
    }).catch(() => {});
  }
  // Takes this device off. Dropping the browser's side is enough by itself (its address stops working); telling the
  // database as well just tidies up. all: every device of this player.
  async function turnOff({ all = false, tell = true } = {}) {
    const s = can() ? await getSub().catch(() => null) : null,
      ep = s?.endpoint || store.get(FLAG)?.ep;
    const told = tell && (all || ep) ? rpcNow('remove_push_sub', all ? {} : { p_endpoint: ep }) : null;
    if (s) await s.unsubscribe();
    store.del(FLAG);
    await told;
  }

  // ---------- Settings ----------
  function body() {
    if (!key) return '';
    if (!can())
      return appInstall.apple() && !appInstall.installed()
        ? '<p class="hint" style="margin-top:0">To get notifications on an iPhone or iPad, add PeerShares to your home screen first (see App), open it from there and come back to this page.</p>'
        : '<p class="hint" style="margin-top:0">This browser can\'t show notifications from PeerShares.</p>';
    if (Notification.permission === 'denied')
      return '<p class="hint" style="margin-top:0">Notifications from PeerShares are blocked on this device. Allow them in your browser\'s or device\'s settings for this site, then come back. On a school Chromebook, your school may have turned them off.</p>';
    return swHTML(
      'stPush',
      isOn(),
      'Notifications on this device',
      'When a limit order fills, when a classmate puts a new assignment on the board in one of your classes, when a stock you own rises or falls a lot (not just market noise), the evening before something on your calendar, when someone asks to join your league, and when a league lets you in. They wait until after school and never come at night. They never show marks or class names. Logging out turns them off.',
    );
  }
  function draw() {
    const box = $('#stPushBox');
    if (!box) return;
    box.innerHTML = body();
    const sw = $('#stPush');
    if (!sw) return;
    sw.onchange = async () => {
      const want = sw.checked;
      sw.disabled = true;
      try {
        if (want) await turnOn();
        else {
          await turnOff();
          toast("This device won't get notifications.", false, {
            title: 'Notifications off',
            scrawl: 'peace and quiet.',
          });
        }
      } catch (e) {
        toast(msgOf(e), true, { title: 'Notifications' });
      }
      draw();
    };
  }
  function bind() {
    if (H.on) return;
    draw();
    if (!key) loadKey().then(draw);
  }

  // ---------- keeping it right ----------
  // After start-up: browsers can replace a device's address, so save it again when it changed, and once a day.
  async function sync() {
    const f = store.get(FLAG);
    if (!f || H.on || !can()) return;
    try {
      if (f.uid !== S.uid) return await turnOff({ tell: false }); // left over from another player on this device
      if (Notification.permission !== 'granted') return;
      const s = await getSub();
      if (s && s.endpoint === f.ep && Date.now() - f.at < 864e5) return;
      await loadKey();
      if (key) await subscribe();
    } catch {}
  }
  // before logging out, while the database still knows who this is. Never holds the log out up for long.
  const logout = (all = false) =>
    all || store.get(FLAG) ? within(2500, turnOff({ all }), 'slow').catch(() => {}) : Promise.resolve();
  // signed out some other way (from another device, or the sign-in expired)
  const signedOut = () => store.get(FLAG) && turnOff({ tell: false }).catch(() => {});

  // ---------- opening one ----------
  const pageOf = (h) => (/^#[\w/-]+$/.test(h || '') ? h : '#market');
  // sw.js opens ./?l=<league>#page when PeerShares was closed: start in that league
  {
    const l = new URLSearchParams(location.search).get('l');
    if (l) {
      if (/^[0-9a-f-]{36}$/i.test(l)) store.set('ps-active', l);
      history.replaceState(null, '', location.pathname + location.hash);
    }
  }
  // ...and tells the page when it was already open
  navigator.serviceWorker?.addEventListener('message', async ({ data }) => {
    if (data?.type !== 'ps-open' || H.on || !S.uid) return;
    const { league } = data;
    try {
      if (league && !S.mine.some((p) => p.league_id === league)) await loadAll(); // just let in
      if (league && league !== S.active && S.mine.some((p) => p.league_id === league)) await switchLeague(league);
    } catch {}
    location.hash = pageOf(data.hash);
  });
  return { bind, sync, logout, signedOut };
})();
