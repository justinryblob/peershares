/* ---------- SETTINGS ---------- */
const PREF_KEY = 'ps_prefs';
const prefs = () => store.get(PREF_KEY) || {};
function applyPrefs(P = prefs()) {
  const d = document.documentElement;
  const th = P.theme || 'dark';
  if (th === 'light' || th === 'dark') d.dataset.theme = th;
  else delete d.dataset.theme;
  if (P.text && P.text !== 'normal') d.dataset.text = P.text;
  else delete d.dataset.text;
  if (P.motion === 'reduce') d.dataset.motion = 'reduce';
  else delete d.dataset.motion;
  if (P.tape === false) d.dataset.tape = 'off';
  else delete d.dataset.tape;
  if (P.compact) d.dataset.density = 'compact';
  else delete d.dataset.density;
  const dark = th === 'dark' || (th !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  glassApply(P);
  // index.html has two theme-color tags: light first, then dark
  document.querySelectorAll('meta[name=theme-color]').forEach((m, i) => {
    if (th === 'light' || th === 'dark') {
      m.removeAttribute('media');
      m.content = dark ? '#000000' : '#F3F4F5';
    } else {
      // back to System: follow the device again (before, the last forced colour stuck until a reload)
      m.media = i ? '(prefers-color-scheme: dark)' : '(prefers-color-scheme: light)';
      m.content = i ? '#000000' : '#F3F4F5';
    }
  });
}
function setPref(k, v) {
  const P = prefs();
  P[k] = v;
  store.set(PREF_KEY, P);
  applyPrefs(P);
}
/* ---------- Liquid Glass (beta) ----------
   Off by default. The look itself is css/glass.css; this sets the switches it reads on <html>. The inline script in
   index.html repeats the page's few lines (from the saved _gbg / _gink) so the glass is there before first paint.
   Three surfaces are styled separately, each with its own glass slider, background and text colour:
     page  the whole app (default background: images/glass-default.jpg)
     fb    the Floating Bubble (default: fully see-through with an outline); also set by holding the bubble
     tb    the stock tables (default: fully see-through) */
const GLASS_IMG = 'ps_glass_img'; // the page's uploaded photo (a resized JPEG data URL), kept on this device only
const GLASS_SURF = {
  page: { p: 'glass', a: 'g', def: 'violet', img: GLASS_IMG, max: 2000 },
  fb: { p: 'fb', a: 'fb', def: 'page', img: 'ps_glass_img_fb', max: 900 },
  tb: { p: 'tb', a: 'tb', def: 'none', img: 'ps_glass_img_tb', max: 1400 },
};
// the pref names of a surface: glassBg, glassOp, … for the page; fbBg, fbOp, … for the bubble
const gk = (s, k) => GLASS_SURF[s].p + k;
const GLASS_BGS = [
  ['violet', 'Violet'],
  ['steel', 'Steel'],
  ['silver', 'Silver'],
  ['aurora', 'Aurora'],
  ['ocean', 'Ocean'],
  ['sunset', 'Sunset'],
  ['black', 'Black'],
  ['white', 'White'],
];
const GLASS_STOPS = ['Clear', 'Light', 'Medium', 'Heavy', 'Frosted'];
const glassStop = (v) => GLASS_STOPS[Math.round((Number(v) || 0) / 25)] || 'Clear';
// how bright a #rrggbb colour is, 0 to 1
function glassLum(hex) {
  const n = parseInt(String(hex || '').slice(1), 16);
  if (isNaN(n)) return 0;
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}
const glassImg = (s) => {
  try {
    return localStorage.getItem(GLASS_SURF[s].img);
  } catch {
    return null;
  }
};
// background and resolved text colour of a surface ('light' = white text). Auto: black on light backgrounds.
function glassState(P, s) {
  const bg = P[gk(s, 'Bg')] || GLASS_SURF[s].def,
    set = P[gk(s, 'Ink')];
  const light =
    bg === 'silver' ||
    bg === 'white' ||
    (bg === 'color' && glassLum(P[gk(s, 'Color')]) > 0.62) ||
    (bg === 'photo' && (P[gk(s, 'PhotoLum')] ?? 0) > 0.62);
  const ink = set === 'light' || set === 'dark' ? set : bg === 'none' || bg === 'page' ? '' : light ? 'dark' : 'light';
  return { bg, ink, op: Number(P[gk(s, 'Op')]) || 0 };
}
function glassApply(P) {
  const d = document.documentElement;
  if (P.glass !== true) {
    for (const k of ['glass', 'gbg', 'gink', 'fbbg', 'fbink', 'fbline', 'tbbg', 'tbink']) delete d.dataset[k];
    for (const s in GLASS_SURF)
      for (const k of ['f', 'color', 'img']) d.style.removeProperty(`--${GLASS_SURF[s].a}-${k}`);
    window.psBubbleDraw?.();
    return;
  }
  d.dataset.glass = 'on';
  const page = glassState(P, 'page');
  page.ink ||= 'light';
  for (const s in GLASS_SURF) {
    const a = GLASS_SURF[s].a,
      st = s === 'page' ? page : glassState(P, s);
    d.dataset[a + 'bg'] = st.bg;
    if (st.ink) d.dataset[a + 'ink'] = st.ink;
    else delete d.dataset[a + 'ink']; // see-through and Auto: same text colour as the page
    d.style.setProperty(`--${a}-f`, String(st.op / 100));
    const c = P[gk(s, 'Color')];
    if (c) d.style.setProperty(`--${a}-color`, c);
    // set even when another background is picked, so the Photo swatch in Settings shows it
    const img = glassImg(s);
    if (img) d.style.setProperty(`--${a}-img`, `url("${img}")`);
    else d.style.removeProperty(`--${a}-img`);
  }
  if (P.fbLine === false) d.dataset.fbline = 'off';
  else delete d.dataset.fbline;
  window.psBubbleDraw?.();
  // remembered for the inline script in index.html, which can't work these out itself
  if (P._gbg !== page.bg || P._gink !== page.ink) {
    P._gbg = page.bg;
    P._gink = page.ink;
    store.set(PREF_KEY, P);
  }
}
// a picked photo: shrunk to fit `max` px, saved as a JPEG under `key`; returns how bright it is (for Auto text)
async function glassPhoto(file, key, max) {
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => bad(new Error("That file isn't a picture this browser can open."));
      i.src = url;
    });
    const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.naturalWidth * k));
    c.height = Math.max(1, Math.round(im.naturalHeight * k));
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const t = document.createElement('canvas');
    t.width = t.height = 12;
    const tc = t.getContext('2d');
    tc.drawImage(c, 0, 0, 12, 12);
    const px = tc.getImageData(0, 0, 12, 12).data;
    let sum = 0;
    for (let i = 0; i < px.length; i += 4) sum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
    const lum = sum / (px.length / 4) / 255;
    for (const q of [0.82, 0.7, 0.55]) {
      try {
        localStorage.setItem(key, c.toDataURL('image/jpeg', q));
        return lum;
      } catch {}
    }
    throw new Error('That picture is too big to save on this device. Try a smaller one.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
// the slider, background swatches and text choice for one surface (s: 'page', 'fb' or 'tb')
// pre keeps ids apart when the same surface is shown twice (Settings and the bubble's own panel)
function glassControls(P, s, pre = 'g') {
  const st = glassState(P, s),
    id = (x) => `${pre}_${s}_${x}`,
    hasImg = !!glassImg(s);
  const chip = (v, l, extra = '') =>
    `<label><input type="radio" name="${id('bg')}" value="${v}" ${v === st.bg ? 'checked' : ''}><span class="g-sw" data-bg="${v}" data-s="${s}">${extra}</span><span>${l}</span></label>`;
  return `<div class="g-ctl" data-s="${s}">
     <div class="g-lbl"><label for="${id('op')}">Glass</label><output id="${id('out')}">${glassStop(st.op)}</output></div>
     <div class="g-slider"><span>Clear</span><input type="range" class="g-range" id="${id('op')}" min="0" max="100" step="25" value="${st.op}" style="--gp:${st.op}" aria-valuetext="${glassStop(st.op)}"><span>Frosted</span></div>
     <div class="g-ticks" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
     <label>Background</label>
     <div class="g-bgs" role="radiogroup" aria-label="Background">
      ${s === 'fb' ? chip('page', 'Match page') : ''}
      ${s === 'page' ? '' : chip('none', 'See-through')}
      ${GLASS_BGS.map(([v, l]) => chip(v, l)).join('')}
      ${chip('color', 'Colour', `<input type="color" class="g-color" id="${id('color')}" value="${esc(P[gk(s, 'Color')] || '#2b59c3')}" aria-label="Pick a colour">＋`)}
      ${chip('photo', 'Photo', hasImg ? '' : '↑')}
     </div>
     <input type="file" id="${id('file')}" accept="image/*" hidden>
     ${s === 'fb' ? swHTML(id('line'), P.fbLine !== false, 'Outline', 'A thin white edge around the bubble.') : ''}
     <label>Text</label>${segHTML(id('ink'), P[gk(s, 'Ink')] || 'auto', [
       ['auto', 'Auto'],
       ['light', 'White'],
       ['dark', 'Black'],
     ])}
    </div>`;
}
function glassSet(k, v) {
  const P = prefs();
  if (v == null) delete P[k];
  else P[k] = v;
  store.set(PREF_KEY, P);
  applyPrefs(P);
}
function bindGlassControls(root, s, pre = 'g') {
  const box = root.querySelector(`.g-ctl[data-s="${s}"]`);
  if (!box) return;
  const q = (x) => box.querySelector(`#${pre}_${s}_${x}`),
    file = q('file'),
    a = GLASS_SURF[s].a;
  const r = q('op');
  let last = r.value;
  r.oninput = () => {
    r.style.setProperty('--gp', r.value);
    q('out').textContent = glassStop(r.value);
    r.setAttribute('aria-valuetext', glassStop(r.value));
    document.documentElement.style.setProperty(`--${a}-f`, String(r.value / 100)); // live while dragging
    if (r.value !== last) navigator.vibrate?.(8); // a tick at each stop, on phones that can
    last = r.value;
  };
  r.onchange = () => glassSet(gk(s, 'Op'), Number(r.value) || null);
  const radios = box.querySelectorAll(`input[name="${pre}_${s}_bg"]`);
  for (const i of radios)
    i.onchange = () => {
      if (i.value === 'photo') {
        if (glassImg(s)) glassSet(gk(s, 'Bg'), 'photo');
        file.click(); // pick a (new) picture
      } else if (i.value === 'color') {
        glassSet(gk(s, 'Bg'), 'color');
        q('color').click();
      } else glassSet(gk(s, 'Bg'), i.value === GLASS_SURF[s].def ? null : i.value);
    };
  // tapping an already-chosen Photo or Colour opens the picker again
  for (const i of radios)
    if (i.value === 'photo' || i.value === 'color')
      i.parentElement.onclick = (e) => {
        if (i.checked && e.target !== q('color')) {
          e.preventDefault();
          if (i.value === 'photo') file.click();
          else q('color').click();
        }
      };
  q('color').oninput = (e) => {
    const P = prefs();
    P[gk(s, 'Color')] = e.target.value;
    P[gk(s, 'Bg')] = 'color';
    store.set(PREF_KEY, P);
    applyPrefs(P);
  };
  file.onchange = async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    try {
      const lum = await glassPhoto(f, GLASS_SURF[s].img, GLASS_SURF[s].max);
      const P = prefs();
      P[gk(s, 'Bg')] = 'photo';
      P[gk(s, 'PhotoLum')] = Math.round(lum * 100) / 100;
      store.set(PREF_KEY, P);
      applyPrefs(P);
      box.querySelector(`input[name="${pre}_${s}_bg"][value=photo]`).checked = true;
      box.querySelector('.g-sw[data-bg=photo]').textContent = '';
      toast('Background set', false, { title: 'Liquid Glass', scrawl: 'looking good.' });
    } catch (e) {
      toast(msgOf(e), true, { title: 'Liquid Glass' });
    }
  };
  for (const i of box.querySelectorAll(`input[name="${pre}_${s}_ink"]`))
    i.onchange = () => glassSet(gk(s, 'Ink'), i.value === 'auto' ? null : i.value);
  if (q('line')) q('line').onchange = (e) => glassSet('fbLine', e.target.checked ? null : false);
}
function glassPanel(P) {
  const on = P.glass === true;
  return `<section class="panel" id="stGlass"><h2>Liquid Glass <span class="tag beta">Beta</span></h2>
    ${swHTML('stGlassOn', on, 'Liquid Glass', 'See-through glass panels over a background you choose. Off keeps the classic look.')}
    <div class="g-opts" id="stGlassOpts" ${on ? '' : 'hidden'}>
     ${on ? glassControls(P, 'page') : ''}
     <p class="hint">Photo uses a picture from your device. It's saved on this device only and never uploaded.</p>
     <h3 class="g-h">Floating Bubble</h3>
     <p class="hint g-sub">Its own glass, separate from the page. You can also change it by holding the bubble.</p>
     ${on ? glassControls(P, 'fb') : ''}
     <h3 class="g-h">Stock tables</h3>
     <p class="hint g-sub">The tables of stocks, standings and holdings.</p>
     ${on ? glassControls(P, 'tb') : ''}
    </div>
   </section>`;
}
function bindGlass() {
  const box = $('#stGlassOn');
  if (!box) return;
  box.onchange = () => {
    if (!box.checked) {
      setPref('glass', null);
      $('#stGlassOpts').hidden = true;
      return;
    }
    box.checked = false; // only on once they've read the warning and said yes
    let yes = false;
    dialog({
      title: 'Turn on Liquid Glass?',
      ok: 'Turn it on',
      body: `<p><b>Liquid Glass is a beta feature.</b> It's still being worked on, so you may run into bugs: text that's hard to read on some backgrounds, panels that look off, or a slower page on older phones and Chromebooks.</p>
        <p>It only changes how PeerShares looks on this device. Your money, trades and leagues aren't affected, and you can switch it off here any time.</p>`,
      onOk: () => {
        yes = true;
        setPref('glass', true);
        renderView();
      },
    });
    $('#dlg').addEventListener('close', () => yes || (box.checked = false), { once: true });
  };
  for (const s in GLASS_SURF) bindGlassControls($('#stGlass'), s);
}
const segHTML = (name, cur, opts) =>
  `<div class="seg" role="radiogroup">${opts.map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" ${v === cur ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
const swHTML = (id, on, title, sub) =>
  `<label class="sw" for="${id}"><span class="t">${title}${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" role="switch" id="${id}" ${on ? 'checked' : ''}></label>`;
function viewSettings() {
  const P = prefs(),
    u = S.session?.user,
    uname = S.account?.username || u?.user_metadata?.username || (u?.email || '').split('@')[0],
    viaGoogle = S.account?.provider === 'google';
  return `<div class="head"><h1>Settings</h1><p>Appearance settings are saved on this device. Account changes apply everywhere you log in.</p></div>
  <div class="set-grid">
   <section class="panel"><h2>Account</h2>
    <p class="hint" style="margin-top:0">Logged in as <b style="color:var(--ink)">${esc(uname)}</b>${u?.created_at ? ` · joined ${esc(dstr(u.created_at))}` : ''}</p>
    <h3 style="margin:20px 0 0">Sign-in methods</h3><div id="stLinks"><p class="hint">Checking…</p></div>
    ${S.me ? `<div class="set-row"><button type="button" class="btn small" id="stProfile">Edit league profile</button><button type="button" class="btn small" data-subjects>My subjects</button></div>` : ''}
    ${
      viaGoogle
        ? '<p class="hint" style="margin-top:18px">You sign in with Google, so there\'s no PeerShares password to change. Manage your password in your Google account.</p>'
        : `<form id="stPw" autocomplete="on" novalidate>
     <input type="text" name="username" autocomplete="username" value="${esc(uname)}" hidden readonly>
     <h3 style="margin:22px 0 0">Change password</h3>
     <label for="stCur">Current password</label><input type="password" id="stCur" autocomplete="current-password" required>
     <label for="stNew">New password</label><input type="password" id="stNew" autocomplete="new-password" minlength="8" required>
     <label for="stNew2">Confirm new password</label><input type="password" id="stNew2" autocomplete="new-password" minlength="8" required>
     <p class="hint">At least 8 characters. There's no email reset, so pick one you'll remember.</p>
     <p class="set-err" id="stPwErr" role="alert"></p>
     <button type="submit" class="btn primary" id="stPwBtn">Update password</button>
    </form>`
    }
   </section>
   <section class="panel" id="stAppear"><h2>Appearance</h2>
    <label>Theme</label>${segHTML('stTheme', P.theme || 'dark', [
      ['dark', 'Dark'],
      ['light', 'Light'],
      ['system', 'System'],
    ])}
    <label>Text size</label>${segHTML('stText', P.text || 'normal', [
      ['normal', 'Normal'],
      ['large', 'Large'],
      ['larger', 'Larger'],
    ])}
    ${swHTML('stCompact', !!P.compact, 'Compact layout', 'Less space between sections.')}
    ${swHTML('stTape', P.tape !== false, 'Ticker tape', 'The scrolling prices under the menu.')}
    ${swHTML('stMotion', P.motion === 'reduce', 'Reduce motion', 'Turns off animations. Your device setting is always respected too.')}
    <div id="fbSet" class="fb-set"></div>
    <div class="set-row"><button type="button" class="btn small ghost" id="stReset">Reset appearance</button></div>
   </section>
   ${glassPanel(P)}
   <section class="panel"><h2>Privacy</h2>
    <p class="hint" style="margin-top:0">Choose what other players can see, in every league you're in. Your price, net worth and rank always stay public. The site admin can still see everything, and other players see a note saying which of these you've hidden.</p>
    ${swHTML('pvTrades', !!S.account?.privacy?.trades, 'Hide my trades', 'Your buys and sells stay off the trading floor and your stock page.')}
    ${swHTML('pvHoldings', !!S.account?.privacy?.holdings, 'Hide my holdings', 'Nobody sees which stocks you own or how many shares.')}
    ${swHTML('pvSubjects', !!S.account?.privacy?.subjects, 'Hide my classes', 'Your subjects are not shown on your stock page.')}
    ${swHTML('pvStudy', !!S.account?.privacy?.study, 'Hide my study sessions', 'Finished sessions are not posted to the league.')}
   </section>
   ${appInstall.panel()}
   <section class="panel"><h2>Notifications</h2>
    <div id="stPushBox"></div>
    ${swHTML('stQuiet', !!P.quiet, 'Quiet league pop-ups', 'Hide pop-ups when other players file grades, study or list. Votes, rule changes and your own confirmations still show.')}
   </section>
   <section class="panel"><h2>Help and school</h2>
    <p class="hint" style="margin-top:0">${S.account?.school ? `Your school: <b style="color:var(--ink)">${esc(S.account.school.name)}</b>.` : "You haven't picked a school."} The tutorial shows where to buy, sell, file grades and find these settings.</p>
    <div class="set-row"><button type="button" class="btn small" id="stTour" ${S.me ? '' : 'disabled'}>Replay tutorial</button><a class="btn small ghost" href="#school">${S.account?.school ? 'Change school' : 'Find my school'}</a></div>${S.me ? '' : '<p class="hint">Join a league first to take the tutorial.</p>'}
   </section>
   <section class="panel"><h2>Sessions</h2>
    <p class="hint" style="margin-top:0">Logged in on a shared or school computer? Log out everywhere to end every session, including this one.</p>
    <div class="set-row"><button type="button" class="btn small" data-logout>Log out</button><button type="button" class="btn small sell" id="stAll">Log out everywhere</button></div>
   </section>
   <section class="panel"><h2>Delete account</h2>
    <p class="hint" style="margin-top:0">Permanently deletes your account. You leave every league: your stocks are delisted and everyone holding them is paid the current price. Leagues you run pass to their longest-standing member; empty ones are deleted. This can't be undone.</p>
    <div class="set-row"><button type="button" class="btn small sell" id="stDelete">Delete my account</button></div>
   </section>
  </div>`;
}
function bindSettings() {
  const on = (n, f) => {
    for (const i of document.querySelectorAll(`input[name=${n}]`)) i.onchange = () => f(i.value);
  };
  on('stTheme', (v) => setPref('theme', v === 'dark' ? null : v));
  on('stText', (v) => setPref('text', v === 'normal' ? null : v));
  $('#stCompact').onchange = (e) => setPref('compact', e.target.checked || null);
  $('#stTape').onchange = (e) => setPref('tape', e.target.checked ? null : false);
  $('#stMotion').onchange = (e) => setPref('motion', e.target.checked ? 'reduce' : null);
  $('#stQuiet').onchange = (e) => setPref('quiet', e.target.checked || null);
  $('#stDelete')?.addEventListener('click', () => {
    const uname = S.account?.username || '';
    dialog({
      title: 'Delete your account?',
      ok: 'Delete forever',
      okClass: 'sell',
      body: `<p>This permanently deletes <b>${esc(uname)}</b>. You leave all ${S.mine.length} of your leagues, your stocks are delisted, and your grades, subjects and study history are erased. There's no way to get it back.</p>
        <label for="delConf">Type your username to confirm</label><input type="text" id="delConf" autocapitalize="none" spellcheck="false" autocomplete="off" placeholder="${esc(uname)}">`,
      onOk: async () => {
        if ($('#delConf').value.trim().toLowerCase() !== uname.toLowerCase())
          throw new Error('Type your username exactly to confirm.');
        const { error } = await sb.rpc('delete_my_account', { p_confirm: $('#delConf').value.trim() });
        if (error) throw error;
        study.halt();
        await pushNotif.signedOut(); // the account and its devices are gone from the database; tidy up this one
        try {
          for (const k of Object.keys(localStorage)) if (k.includes(S.uid)) localStorage.removeItem(k);
        } catch (e) {}
        await sb.auth.signOut();
        toast('Your account has been deleted.', false, { title: 'Account deleted', scrawl: 'farewell.' });
      },
    });
  });
  $('#stTour')?.addEventListener('click', () => {
    location.hash = '#market';
    setTimeout(() => tour.replay(), 350);
  });
  renderLinks();
  bindGlass();
  appInstall.bind();
  pushNotif.bind();
  window.psBubbleSettings?.();
  for (const id of ['pvTrades', 'pvHoldings', 'pvSubjects', 'pvStudy'])
    $('#' + id).onchange = async (e) => {
      const box = e.target;
      const { data, error } = await sb.rpc('set_privacy', {
        p_trades: $('#pvTrades').checked,
        p_holdings: $('#pvHoldings').checked,
        p_subjects: $('#pvSubjects').checked,
        p_study: $('#pvStudy').checked,
      });
      if (error) {
        box.checked = !box.checked;
        return toast(msgOf(error), true);
      }
      S.account = { ...(S.account || {}), privacy: data };
      toast(box.checked ? 'Hidden from other players' : 'Visible to other players again', false, {
        title: 'Privacy',
        scrawl: box.checked ? 'hush.' : 'out in the open.',
      });
    };
  $('#stReset').onclick = () => {
    const q = prefs().quiet;
    store.set(PREF_KEY, q ? { quiet: true } : {});
    try {
      for (const g of Object.values(GLASS_SURF)) localStorage.removeItem(g.img);
    } catch {}
    applyPrefs();
    renderView();
    toast('Appearance reset');
  };
  if ($('#stProfile')) $('#stProfile').onclick = () => $('#hProfile').click();
  $('#stAll').onclick = () =>
    dialog({
      title: 'Log out everywhere?',
      ok: 'Log out everywhere',
      okClass: 'sell',
      body: '<p>Every device logged in to this account, including this one, will be signed out.</p>',
      onOk: async () => {
        study.halt();
        await pushNotif.logout(true); // no more notifications on any of them
        const { error } = await sb.auth.signOut({ scope: 'global' });
        if (error) throw error;
      },
    });
  if ($('#stPw'))
    $('#stPw').onsubmit = async (e) => {
      e.preventDefault();
      const err = $('#stPwErr');
      err.textContent = '';
      const cur = $('#stCur').value,
        n1 = $('#stNew').value,
        n2 = $('#stNew2').value;
      if (!cur) return (err.textContent = 'Enter your current password.');
      if (n1.length < 8) return (err.textContent = 'New passwords need at least 8 characters.');
      if (n1 !== n2) return (err.textContent = "The new passwords don't match.");
      if (n1 === cur) return (err.textContent = "That's the same as your current password.");
      await busy($('#stPwBtn'), 'Updating…', async () => {
        try {
          const email = S.session.user.email;
          const chk = await sb.auth.signInWithPassword({ email, password: cur });
          if (chk.error)
            throw new Error(/invalid/i.test(chk.error.message) ? 'Your current password is wrong.' : chk.error.message);
          const { error } = await sb.auth.updateUser({ password: n1 });
          if (error) throw error;
          for (const id of ['stCur', 'stNew', 'stNew2']) $('#' + id).value = '';
          toast('Password updated', false, { title: 'Account', scrawl: 'locked in.' });
        } catch (x) {
          err.textContent = msgOf(x);
        }
      });
    };
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => applyPrefs());
applyPrefs();

async function renderLinks() {
  const box = $('#stLinks');
  if (!box) return;
  const { data, error } = await sb.auth.getUserIdentities();
  if (!$('#stLinks')) return;
  if (error) {
    box.innerHTML = `<p class="hint">Couldn't check your sign-in methods. ${esc(msgOf(error))}</p>`;
    return;
  }
  const ids = data?.identities || [],
    g = ids.find((x) => x.provider === 'google'),
    hasPw = ids.some((x) => x.provider === 'email');
  const gmail = g?.identity_data?.email;
  box.innerHTML = `<ul class="list" style="margin-top:6px">
    ${hasPw ? `<li><span class="grow"><b>Username and password</b></span><span class="tag">On</span></li>` : ''}
    <li><span class="grow"><b>Google</b>${g && gmail ? `<br><span class="muted" style="font-size:13px">${esc(gmail)} · only you can see this</span>` : ''}</span>
      ${
        g
          ? hasPw
            ? `<span class="tag">Linked</span><button type="button" class="btn small ghost" id="stUnlink">Unlink</button>`
            : '<span class="tag">On</span>'
          : `<button type="button" class="btn small" id="stLink">Link Google account</button>`
      }</li></ul>
    <p class="hint">${g ? (hasPw ? 'You can log in with either one. Both open the same account, with the same leagues and money.' : 'You sign in with Google.') : 'Link Google to log in with one tap. Your username, leagues and money stay the same, and your password keeps working. Linking also lets you join Google-only leagues.'}</p>`;
  const lk = $('#stLink');
  if (lk)
    lk.onclick = async () => {
      const { error } = await busy(lk, 'Opening Google…', () =>
        sb.auth.linkIdentity({
          provider: 'google',
          options: { redirectTo: location.origin + location.pathname + '#settings' },
        }),
      );
      if (error)
        toast(
          /manual linking/i.test(error.message) ? "Linking Google isn't switched on for PeerShares yet." : msgOf(error),
          true,
          { title: 'Google' },
        );
    };
  const ul = $('#stUnlink');
  if (ul)
    ul.onclick = () =>
      dialog({
        title: 'Unlink Google?',
        ok: 'Unlink',
        okClass: 'sell',
        body: `<p>You won't be able to log in with Google anymore. Your username and password keep working, and nothing in your leagues changes. If you're in a Google-only league you stay in it, but you couldn't join a new one.</p>`,
        onOk: async () => {
          const { error } = await sb.auth.unlinkIdentity(g);
          if (error) throw error;
          toast('Google unlinked');
          renderLinks();
        },
      });
}
