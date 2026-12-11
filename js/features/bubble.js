(() => {
  try {
    if (!localStorage.getItem('ps-bubble') && localStorage.getItem('ps-island')) {
      localStorage.setItem('ps-bubble', localStorage.getItem('ps-island'));
      localStorage.removeItem('ps-island');
    }
  } catch (e) {} // keep settings saved under the old name
  const K = 'ps-bubble',
    D = {
      hide: false,
      opacity: 0.85,
      tint: 0,
      size: 'xl',
      mode: 'me',
      ticker: '',
      league: '',
      style: 'glass',
      pos: 'top',
    };
  const P = () => {
    try {
      return { ...D, ...JSON.parse(localStorage.getItem(K) || '{}') };
    } catch (e) {
      return { ...D };
    }
  };
  const put = (p) => {
    try {
      localStorage.setItem(K, JSON.stringify(p));
    } catch (e) {}
    draw();
  };
  const E = (s) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const fm = (n) => 'P$' + num(n, 2);
  const host = () => typeof H !== 'undefined' && H.on;
  const ok = () => typeof S !== 'undefined' && (host() ? !!(H.data && S.players?.length) : !!S.me);
  const realMe = () => (S.me && S.me.id !== '__spectator' && S.players.some((p) => p.id === S.me.id) ? S.me : null);
  const el = document.createElement('div');
  el.id = 'fb';
  el.setAttribute('role', 'button');
  el.setAttribute('aria-label', 'Live ticker. Tap to customize.');
  el.tabIndex = 0;
  el.innerHTML = '<span class="fb-tn"></span><div class="fb-c"></div><div class="fb-p"></div>';
  const mount = () => {
    if (!el.isConnected) document.body.appendChild(el);
    draw();
  };
  setTimeout(() => (document.body ? mount() : document.addEventListener('DOMContentLoaded', mount)), 0);
  function spark(vals) {
    if (vals.length < 2) vals = [vals[0] ?? 100, vals[0] ?? 100];
    vals = vals.slice(-40);
    const lo = Math.min(...vals),
      hi = Math.max(...vals),
      n = vals.length;
    const d = vals
        .map(
          (v, i) =>
            `${i ? 'L' : 'M'}${((i / (n - 1)) * 54).toFixed(1)} ${(18 - ((v - lo) / (hi - lo || 1)) * 16).toFixed(1)}`,
        )
        .join(''),
      c = vals[n - 1] >= vals[0] ? '#30d158' : '#ff453a';
    return `<svg class="fb-sp" viewBox="0 0 54 20" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
  }
  const chg = (n) =>
    `<span class="fb-ch ${n > 0.004 ? 'fb-up' : n < -0.004 ? 'fb-dn' : ''}">${n > 0 ? '+' : ''}${pnum(n, 1)}%</span>`;
  function data(p) {
    try {
      if (p.mode === 'me' && !realMe()) p = { ...p, mode: 'index' };
      if (p.mode === 'stock' && !S.players.some((x) => x.ticker === p.ticker) && !realMe()) p = { ...p, mode: 'index' };
      if (p.mode === 'stock') {
        const s = S.players.find((x) => x.ticker === p.ticker) || realMe() || S.players[0];
        return {
          tk: s.ticker,
          h: s.hue,
          vals: seriesOf(s.id)
            .map((e) => e.new_price)
            .concat(s.price),
          px: s.price,
          c: change7(s),
        };
      }
      if (p.mode === 'fund') {
        const v = (S.idxSeries || []).map((x) => x.v);
        return {
          tk: typeof FUND_TK === 'string' && !FUND_TK.includes('<') ? FUND_TK : 'ETF',
          h: 45,
          vals: v.concat(S.idxLevel),
          px: S.idxLevel,
          c: fundChange7(),
        };
      }
      if (p.mode === 'index') {
        const cur = {},
          v = [],
          cut = Date.now() - 7 * 864e5;
        let base = null;
        for (const e of evs()) {
          cur[e.player_id] = e.new_price;
          const a = Object.values(cur),
            x = a.reduce((m, y) => m + y, 0) / a.length;
          v.push(x);
          if (e.t <= cut || base == null) base = x;
        }
        const now = S.players.length ? S.players.reduce((a, x) => a + x.price, 0) / S.players.length : 100;
        return { tk: 'INDEX', h: 200, vals: v.concat(now), px: now, c: (now / (base || now) - 1) * 100 };
      }
      if (p.mode === 'league') {
        const m = S.mine.find((x) => x.league_id === p.league) || S.mine[0],
          st = S.myStand[m?.league_id] || {},
          L = S.leagues[m?.league_id];
        if (m && m.league_id === S.active)
          return {
            tk: S.me.ticker,
            h: S.me.hue,
            vals: seriesOf(S.me.id)
              .map((e) => e.new_price)
              .concat(S.me.price),
            px: S.me.price,
            c: change7(S.me),
          };
        return {
          tk: m?.ticker || '—',
          h: m?.hue,
          px: m?.price,
          rank: st.rank ? `#${st.rank} · ${E(L?.name || '')}` : E(L?.name || ''),
        };
      }
      return {
        tk: S.me.ticker,
        h: S.me.hue,
        vals: seriesOf(S.me.id)
          .map((e) => e.new_price)
          .concat(S.me.price),
        px: S.me.price,
        c: change7(S.me),
      };
    } catch (e) {
      return { tk: S.me?.ticker || '—', px: S.me?.price };
    }
  }
  const pill = (d) =>
    `<span class="fb-tk" style="--h:${Number(d.h) || 210}">${E(d.tk)}</span>${d.vals ? spark(d.vals) : d.rank ? `<span class="fb-ch" style="opacity:.75;max-width:110px;overflow:hidden;text-overflow:ellipsis">${d.rank}</span>` : ''}<span class="fb-px">${fm(d.px)}</span>${d.c != null ? chg(d.c) : ''}`;
  function tint(t) {
    t = Number(t) || 0;
    el.style.setProperty(
      '--fb-tc',
      t < 0 ? `rgba(0,0,0,${(-t * 0.85).toFixed(3)})` : `rgba(255,255,255,${(t * 0.85).toFixed(3)})`,
    );
    el.classList.toggle('fb-light', t > 0.35);
  }
  function studyNow() {
    try {
      if (typeof study !== 'undefined' && study.s) return study;
      if (host()) return null;
      // a session that's running but not ticking on this page (started on another device/tab, or before this page loaded)
      const act = (S.sessions || []).find((x) => x.status === 'active' && x.started_at);
      if (!act) return null;
      const tot = act.minutes * 60000,
        el = Math.max(0, Date.now() - new Date(act.started_at).getTime());
      if (el >= tot + 10 * 60000) return null;
      return {
        s: { minutes: act.minutes, elapsed: Math.min(el, tot) },
        remaining: () => Math.max(0, tot - Math.min(el, tot)),
        fmt: (m) => study.fmt(m),
        paused: () => false,
      };
    } catch (e) {
      return null;
    }
  }
  function studyPill(st) {
    const tot = st.s.minutes * 60000,
      left = st.remaining(),
      f = Math.max(0, Math.min(1, 1 - left / tot)),
      C = 2 * Math.PI * 9,
      pz = st.paused();
    return `<span class="fb-st"><span class="fb-dot${pz ? ' p' : ''}"></span><svg class="fb-ring" viewBox="0 0 22 22"><circle cx="11" cy="11" r="9" fill="none" stroke="currentColor" stroke-opacity=".2" stroke-width="3"/><circle cx="11" cy="11" r="9" fill="none" stroke="#ff9f0a" stroke-width="3" stroke-linecap="round" stroke-dasharray="${(f * C).toFixed(1)} ${C}" transform="rotate(-90 11 11)"/></svg><b style="font-size:13px">${pz ? 'Paused' : 'Studying'}</b></span><span class="fb-tm">${E(st.fmt(left))}</span><span class="fb-ch" style="opacity:.6">${st.s.minutes} min</span>`;
  }
  function go() {
    const p = P(),
      ph = el.querySelector('.fb-c')?.dataset.ph,
      hl = host() ? H.data?.league?.id : null;
    const stockH = (t) => (hl ? hostHref(hl, 'stock', t) : '#stock-' + t);
    if (ph === 'study') {
      location.hash = '#study';
      return;
    }
    let m = p.mode;
    if (m === 'me' && !realMe()) m = 'index';
    if (m === 'me') {
      location.hash = stockH(realMe().ticker);
      return;
    }
    if (m === 'stock') {
      const s = S.players.find((x) => x.ticker === p.ticker) || realMe() || S.players[0];
      if (s) {
        location.hash = stockH(s.ticker);
        return;
      }
    }
    if (m === 'fund') {
      location.hash = hl ? hostHref(hl, 'index') : '#fund';
      return;
    }
    if (m === 'league' && p.league && p.league !== S.active) {
      const ls = document.getElementById('lsel');
      if (ls && [...ls.options].some((o) => o.value === p.league)) {
        ls.value = p.league;
        ls.dispatchEvent(new Event('change'));
        return;
      }
    }
    location.hash = hl ? hostHref(hl) : '#market';
  }
  function draw() {
    const p = P();
    const on = ok() && !p.hide;
    document.body.classList.toggle('fb-on', on);
    if (!on) {
      el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    el.className = el.className.replace(/\b(glass|black|bottom)\b/g, '').trim();
    el.classList.add(p.style);
    if (p.pos === 'bottom') el.classList.add('bottom');
    el.style.setProperty('--fb-op', p.opacity);
    tint(p.tint);
    // Liquid Glass on: the bubble's look comes from its own glass settings (css/glass.css) instead
    place();
    fbInk();
    const c = el.querySelector('.fb-c'),
      ss = studyNow(),
      ph = ss ? Math.floor(Date.now() / 5000) % 2 : 0,
      key = ph ? 'study' : 'info';
    if (c.dataset.ph && c.dataset.ph !== key) {
      c.classList.remove('fb-swap');
      void c.offsetWidth;
      c.classList.add('fb-swap');
    }
    c.dataset.ph = key;
    // redrawn every second: only touch the page when the ticker actually changed, so an unchanged bubble costs nothing
    const html =
      (ph ? studyPill(ss) : pill(data(p))) +
      '<span class="fb-g" role="button" aria-label="Customize the Floating Bubble" title="Customize">⚙︎</span>';
    const mk = html + '|' + (document.documentElement.dataset.text || ''), // text size changes its width
      same = c.fbKey === mk && c.innerHTML !== '';
    c.fbKey = mk;
    if (c.fbHtml !== html) c.innerHTML = c.fbHtml = html;
    el.setAttribute(
      'aria-label',
      (ph ? 'Study session running. Press Enter to open it' : 'Live ticker. Press Enter to open it') +
        ', Space to customize.',
    );
    el.title = 'Click to open · hold or right-click to customize';
    if (!el.classList.contains('open') && !same) {
      meas.innerHTML = c.innerHTML;
      el.dataset.nw = Math.ceil(meas.offsetWidth + 1);
      sizeW();
    }
  }
  const glassOn = () => document.documentElement.dataset.glass === 'on';
  // dark or light text: at rest at the top it sits on the page, so it takes the page's text colour
  function fbInk() {
    const r = document.documentElement.dataset;
    if (!glassOn()) return;
    const ink = el.classList.contains('flat')
      ? r.gink
      : r.fbink || (r.fbbg === 'none' || r.fbbg === 'page' ? r.gink : '');
    el.classList.toggle('fb-light', ink === 'dark');
  }
  function panel() {
    const gl = glassOn() && typeof glassControls === 'function';
    const p = P(),
      b = (k, v, t) =>
        `<button data-k="${k}" data-v="${v}" class="${String(p[k]) === String(v) ? 'on' : ''}">${t}</button>`;
    const ps = [...S.players].sort((a, b) => a.ticker.localeCompare(b.ticker)),
      lg = host() ? [] : S.mine.filter((m) => S.leagues[m.league_id]);
    el.querySelector('.fb-p').innerHTML =
      `<div class="fb-hd"><b>Floating Bubble</b><button class="fb-x" aria-label="Close">✕</button></div>
   <div class="fb-pv">${pill(data(p))}</div>
   <div class="fb-l">Show</div><div class="fb-seg">${realMe() ? b('mode', 'me', host() ? 'Viewed player' : 'My stock') : ''}${b('mode', 'stock', 'Another stock')}${b('mode', 'fund', 'Index fund (ETF)')}${b('mode', 'index', 'League index')}${lg.length > 1 ? b('mode', 'league', 'Another league') : ''}</div>
   ${p.mode === 'stock' ? `<div class="fb-l">Ticker</div><select data-sel="ticker">${ps.map((s) => `<option value="${E(s.ticker)}" ${s.ticker === p.ticker ? 'selected' : ''}>${E(s.ticker)} · ${E(s.display_name)}</option>`).join('')}</select>` : ''}
   ${p.mode === 'league' ? `<div class="fb-l">League</div><select data-sel="league">${lg.map((m) => `<option value="${E(m.league_id)}" ${m.league_id === p.league ? 'selected' : ''}>${E(S.leagues[m.league_id].name)}</option>`).join('')}</select>` : ''}
   ${
     gl
       ? `${glassControls(prefs(), 'fb', 'gb')}<p class="fb-gnote">Also in Settings › Liquid Glass. Only the bubble changes, not the page.</p>`
       : `<div class="fb-l">Look</div><div class="fb-seg">${b('style', 'glass', 'Liquid Glass')}${b('style', 'black', 'Classic black')}</div>
   <div class="fb-l">${p.style === 'glass' ? 'Glass strength' : 'Opacity'} · ${Math.round(p.opacity * 100)}%</div><input type="range" class="fb-or" min="0.2" max="1" step="0.05" value="${p.opacity}">
   <div class="fb-l fb-tl">Tint · ${tintTxt(p.tint)}</div><div class="fb-tw"><span>Black</span><input type="range" class="fb-tr" min="-1" max="1" step="0.05" value="${p.tint || 0}"><span>White</span></div>`
   }
   <div class="fb-l">Position</div><div class="fb-seg">${b('pos', 'top', 'Top')}${b('pos', 'bottom', 'Bottom')}</div>
   ${p.pos !== 'bottom' ? `<div class="fb-l">Size at the top of the page</div><div class="fb-seg">${b('size', 's', 'Small')}${b('size', 'm', 'Medium')}${b('size', 'l', 'Large')}${b('size', 'xl', 'Expanded')}</div><p style="margin:6px 0 0;font-size:12px;opacity:.6">Shrinks to Small once you scroll. Expanded matches the widgets below.</p>` : ''}
   <button class="fb-hide">Hide Floating Bubble</button>`;
    const q = el.querySelector('.fb-p');
    q.querySelector('.fb-x').onclick = (ev) => {
      ev.stopPropagation();
      close();
    };
    q.querySelectorAll('[data-k]').forEach(
      (x) =>
        (x.onclick = (ev) => {
          ev.stopPropagation();
          const n = P();
          n[x.dataset.k] = x.dataset.v;
          if (n.mode === 'stock' && !n.ticker) n.ticker = ps.find((s) => s.id !== S.me?.id)?.ticker || ps[0]?.ticker;
          if (n.mode === 'league' && !n.league) n.league = lg.find((m) => m.league_id !== S.active)?.league_id || '';
          put(n);
          panel();
          size();
        }),
    );
    q.querySelectorAll('[data-sel]').forEach(
      (x) =>
        (x.onchange = () => {
          const n = P();
          n[x.dataset.sel] = x.value;
          put(n);
          panel();
        }),
    );
    if (gl) bindGlassControls(q, 'fb', 'gb');
    const r = q.querySelector('.fb-or');
    if (r)
      r.oninput = () => {
        const n = P();
        n.opacity = +r.value;
        put(n);
        q.querySelectorAll('.fb-l')[p.mode === 'stock' || p.mode === 'league' ? 3 : 2].textContent =
          `${n.style === 'glass' ? 'Glass strength' : 'Opacity'} · ${Math.round(n.opacity * 100)}%`;
        q.querySelector('.fb-pv').innerHTML = pill(data(n));
      };
    const tr = q.querySelector('.fb-tr');
    if (tr)
      tr.oninput = () => {
        const n = P();
        n.tint = Math.abs(+tr.value) < 0.03 ? 0 : +tr.value;
        try {
          localStorage.setItem(K, JSON.stringify(n));
        } catch (e) {}
        tint(n.tint);
        q.querySelector('.fb-tl').textContent = 'Tint · ' + tintTxt(n.tint);
      };
    if (tr)
      tr.ondblclick = () => {
        tr.value = 0;
        tr.oninput();
      };
    q.querySelector('.fb-hide').onclick = (ev) => {
      ev.stopPropagation();
      warn();
    };
  }
  const tintTxt = (t) => {
    t = Number(t) || 0;
    return Math.abs(t) < 0.03 ? 'None' : `${Math.round(Math.abs(t) * 100)}% ${t < 0 ? 'black' : 'white'}`;
  };
  const size = () => {
    const q = el.querySelector('.fb-p'),
      t = el.classList.contains('bottom') ? 20 : el.getBoundingClientRect().top + 10;
    el.style.setProperty('--fb-h', Math.min(innerHeight - t - 10, q.scrollHeight) + 'px');
  };
  // while the bubble grows or shrinks: no scrollbar, and the size it's heading to is set before it starts, so it
  // moves once instead of setting off toward the old size and changing course
  function moving(ms = 650) {
    el.classList.add('fb-moving');
    clearTimeout(el.fbMoveT);
    el.fbMoveT = setTimeout(() => el.classList.remove('fb-moving'), ms);
  }
  el.addEventListener('transitionend', (ev) => {
    if (ev.target === el && ev.propertyName === 'width' && !el.fbMorph) el.classList.remove('fb-moving');
  });
  /* open and close without animating the bubble's size: it jumps to its new size at once and a clip-path (drawn,
     not laid out) grows or shrinks between the pill and the panel. Resizing a blurred box every frame was the lag. */
  const calmFb = () =>
    matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduce';
  const fbEase = () =>
    getComputedStyle(el).getPropertyValue('--fb-spring').trim() || 'cubic-bezier(0.25, 1.15, 0.45, 1)';
  // the clip that shows only a pill of w x h inside the bubble's current box (top or bottom edge kept)
  function pillClip(w, h) {
    const W = el.offsetWidth,
      H = el.offsetHeight,
      dx = Math.max(0, (W - w) / 2),
      dy = Math.max(0, H - h);
    return el.classList.contains('bottom')
      ? `inset(${dy}px ${dx}px 0px ${dx}px round ${h / 2}px)`
      : `inset(0px ${dx}px ${dy}px ${dx}px round ${h / 2}px)`;
  }
  function morph(from, to, ms, done) {
    el.fbMorph?.cancel();
    el.classList.add('fb-snap');
    moving(ms + 80);
    const a = (el.fbMorph = el.animate([{ clipPath: from }, { clipPath: to }], { duration: ms, easing: fbEase() }));
    a.onfinish = a.oncancel = () => {
      if (el.fbMorph !== a) return;
      el.fbMorph = null;
      el.classList.remove('fb-snap');
      done?.();
    };
  }
  function open() {
    if (el.classList.contains('open')) return;
    const w0 = el.offsetWidth,
      h0 = el.offsetHeight;
    panel();
    size(); // the panel is laid out at its open width already (css/bubble.css), so this is its real height
    el.classList.add('fb-snap');
    el.classList.add('open');
    place(); // held open it floats (fixed), even from its resting place in the page
    el.scrollTop = 0;
    if (calmFb() || !el.animate) return el.classList.remove('fb-snap');
    const R = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 34;
    morph(pillClip(w0, h0), `inset(0px 0px 0px 0px round ${R}px)`, 560);
  }
  function close() {
    if (!el.classList.contains('open') || el.fbClosing) return;
    const finish = () => {
      el.fbClosing = false;
      el.classList.add('fb-snap');
      el.classList.remove('open');
      el.scrollTop = 0;
      draw();
      requestAnimationFrame(() => {
        el.scrollTop = 0;
        el.classList.remove('fb-snap');
      });
    };
    if (calmFb() || !el.animate) return finish();
    el.fbClosing = true;
    const R = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 34,
      w = Number(getComputedStyle(el).getPropertyValue('--fb-w').replace('px', '')) || Number(el.dataset.nw) || 220,
      h = el.querySelector('.fb-c').offsetHeight || 38;
    el.scrollTop = 0;
    morph(`inset(0px 0px 0px 0px round ${R}px)`, pillClip(Math.min(w, el.offsetWidth), h), 380, finish);
  }
  function warn() {
    const w = document.createElement('div');
    w.className = 'fb-warn';
    w.innerHTML =
      '<div role="alertdialog" aria-labelledby="diw"><h4 id="diw">Hide the Floating Bubble?</h4><p>It won\'t show on any page on this device. You can turn it back on any time in <b>Settings</b> → <b>Floating Bubble</b>.</p><div class="b"><button class="c">Cancel</button><button class="h">Hide</button></div></div>';
    w.querySelector('.c').onclick = () => w.remove();
    w.onclick = (ev) => {
      if (ev.target === w) w.remove();
    };
    w.querySelector('.h').onclick = () => {
      w.remove();
      close();
      const n = P();
      n.hide = true;
      put(n);
      syncSettings();
    };
    document.body.appendChild(w);
    w.querySelector('.c').focus();
  }
  let fbT = null,
    fbX = 0,
    fbY = 0,
    fbLP = false;
  el.addEventListener('pointerdown', (ev) => {
    if (el.classList.contains('open')) return;
    fbX = ev.clientX;
    fbY = ev.clientY;
    fbLP = false;
    clearTimeout(fbT);
    fbT = setTimeout(() => {
      fbLP = true;
      navigator.vibrate && navigator.vibrate(12);
      open();
    }, 420);
  });
  el.addEventListener('pointermove', (ev) => {
    if (Math.hypot(ev.clientX - fbX, ev.clientY - fbY) > 10) clearTimeout(fbT);
  });
  el.addEventListener('pointerup', (ev) => {
    clearTimeout(fbT);
    if (el.classList.contains('open') || fbLP) return;
    if (Math.hypot(ev.clientX - fbX, ev.clientY - fbY) <= 10) {
      ev.preventDefault();
      if (ev.target.closest('.fb-g')) open();
      else go();
    }
  });
  el.addEventListener('pointercancel', () => clearTimeout(fbT));
  el.addEventListener('contextmenu', (ev) => {
    ev.preventDefault();
    if (!el.classList.contains('open') && !fbLP) {
      clearTimeout(fbT);
      open();
    }
  });
  el.addEventListener('click', (ev) => {
    ev.stopPropagation();
  });
  el.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !el.classList.contains('open')) {
      ev.preventDefault();
      go();
    }
    if (ev.key === ' ' && !el.classList.contains('open')) {
      ev.preventDefault();
      open();
    }
    if (ev.key === 'Escape') close();
  });
  document.addEventListener('pointerdown', (ev) => {
    if (
      el.classList.contains('open') &&
      !el.contains(ev.target) &&
      !ev.target.closest('#fb') &&
      !ev.target.closest('.fb-warn') &&
      !ev.target.closest('.ssel') // a dropdown's search list (js/features/selsearch.js)
    )
      close();
  });
  /* Settings page toggle */
  function syncSettings() {
    const ap = document.getElementById('stAppear');
    if (!ap) return;
    const g = ap.closest('.set-grid') || ap;
    let s = document.getElementById('fbSet');
    if (!s) {
      s = document.createElement('div');
      s.id = 'fbSet';
      s.className = 'fb-set';
      (g.querySelector('#stAppear') || g).append(s);
    }
    const p = P();
    s.innerHTML = `<label class="sw" for="fbShow"><span class="t">Floating Bubble<small>The live ticker that floats at the ${p.pos === 'bottom' ? 'bottom' : 'top'} of every page. Tap it to choose what it shows and how it looks.</small></span><input type="checkbox" id="fbShow" ${p.hide ? '' : 'checked'}></label>`;
    s.querySelector('#fbShow').onchange = (e) => {
      const n = P();
      n.hide = !e.target.checked;
      put(n);
    };
  }
  window.psBubbleSettings = syncSettings;
  // Settings > Liquid Glass changed: redraw (and, if it's held open, rebuild its panel to match)
  window.psBubbleDraw = () => {
    if (el.classList.contains('open') && !el.querySelector('.fb-p').contains(document.activeElement)) panel();
    draw();
  };
  let q = 0;
  new MutationObserver((records) => {
    // draw() rewrites the bubble and its measuring box; reacting to those changes
    // redrew the bubble on every animation frame, forever
    if (records.every((m) => el.contains(m.target) || measBox.contains(m.target))) return;
    if (!q)
      q = requestAnimationFrame(() => {
        q = 0;
        if (document.getElementById('stAppear') && !document.getElementById('fbShow')) syncSettings();
        if (!el.classList.contains('open')) draw();
      });
  }).observe(document.body, { childList: true, subtree: true });
  setInterval(() => {
    if (!el.classList.contains('open')) draw();
  }, 1000);
  /* sit just under the header + ticker tape; once that scrolls away, stick 10px from the top */
  const meas = document.createElement('div');
  meas.className = 'fb-c';
  meas.setAttribute('aria-hidden', 'true');
  const measBox = document.createElement('div');
  measBox.id = 'fbMeas';
  measBox.appendChild(meas);
  setTimeout(() => document.body.appendChild(measBox), 0);
  function sizeW() {
    if (el.classList.contains('open')) return;
    const sl = document.getElementById('fbSlot');
    const nat = Number(el.dataset.nw) || 220;
    let w = nat;
    if (el.classList.contains('flat') && sl) {
      const full = Math.max(nat, Math.round(sl.getBoundingClientRect().width)),
        f = { s: 0, m: 1 / 3, l: 2 / 3, xl: 1 }[P().size] ?? 1;
      w = Math.round(nat + (full - nat) * f);
    }
    if (el.style.getPropertyValue('--fb-w') !== w + 'px') el.style.setProperty('--fb-w', w + 'px');
    if (el.classList.contains('wide') !== w > nat + 8) el.classList.toggle('wide', w > nat + 8);
  }
  function slot() {
    let sl = document.getElementById('fbSlot');
    const m = document.querySelector('#app:not([hidden]) main.wrap') || document.querySelector('main.wrap');
    if (m && (!sl || sl.parentElement !== m)) {
      sl?.remove();
      sl = document.createElement('div');
      sl.id = 'fbSlot';
      sl.setAttribute('aria-hidden', 'true');
      m.prepend(sl);
    }
    return sl;
  }
  let fbPosQ = 0;
  function place() {
    fbPosQ = 0;
    const sl = slot(),
      useSlot =
        document.body.classList.contains('fb-on') &&
        !el.classList.contains('bottom') &&
        !el.classList.contains('hidden');
    document.body.classList.toggle('fb-slot', !!(sl && useSlot));
    if (el.classList.contains('bottom')) {
      el.style.top = '';
      el.classList.remove('flat');
      return;
    }
    const hs = [...document.querySelectorAll('header.top, #adminBar, .adminbar')].filter(
        (h) => h.offsetParent !== null,
      ),
      b = hs.length ? Math.max(...hs.map((h) => h.getBoundingClientRect().bottom)) : 0;
    let top = Math.max(10, Math.round(b + 8)),
      flat = false,
      docked = false;
    const open = el.classList.contains('open');
    if (sl && useSlot && sl.offsetParent !== null) {
      const r = sl.getBoundingClientRect(),
        st = Math.round(r.top + (r.height - (open ? 38 : el.offsetHeight || 38)) / 2);
      if (st >= top) {
        top = st;
        // resting in its slot under the header: it blends in (.flat) and scrolls with the page by itself
        // (position: absolute), so the browser moves it while scrolling instead of this script, a frame late
        docked = !open;
        flat = !open;
      }
    }
    // only what changed: rewriting the same styles on every scroll still costs a restyle
    const set = (k, v) => el.style.getPropertyValue(k) !== v && el.style.setProperty(k, v);
    set('position', docked ? 'absolute' : '');
    set('top', (docked ? top + Math.round(scrollY) : top) + 'px');
    // for Match page (css/glass.css): where the bubble sits, so its copy of the page background lines up
    set('--fb-top', String(top));
    set('--fb-vw', document.documentElement.clientWidth + 'px');
    set('--fb-vh', innerHeight + 'px');
    if (el.classList.contains('flat') !== flat) {
      moving();
      el.classList.toggle('flat', flat);
      fbInk();
    }
    sizeW();
  }
  const placeSoon = () => {
    if (!fbPosQ) fbPosQ = requestAnimationFrame(place);
  };
  addEventListener('scroll', placeSoon, { passive: true });
  addEventListener('resize', placeSoon);
  setInterval(place, 1000);
  addEventListener('hashchange', () => setTimeout(syncSettings, 0));
})();
