/* ===== widgets + floating bubble ===== */

/* ---------- widget library (player dashboard) ---------- */
const WX = (() => {
  const g = (k) => {
    try {
      return k();
    } catch (e) {
      return null;
    }
  };
  const byTk = (t) => S.players.find((p) => p.ticker === t),
    nwOf = (id) => S.standings[id]?.nw ?? S.byId[id]?.cash ?? 0;
  const ranked = () => [...S.players].map((p) => ({ p, nw: nwOf(p.id) })).sort((a, b) => b.nw - a.nw);
  const ago1 = (p) => {
    const b = priceAt(p.id, Date.now() - 864e5) ?? p.price;
    return (p.price / b - 1) * 100;
  };
  const myHold = () =>
    S.holdings
      .filter((h) => h.owner_id === S.me.id && h.shares > 0 && S.byId[h.stock_id])
      .map((h) => {
        const p = S.byId[h.stock_id];
        return {
          h,
          p,
          val: h.shares * p.price,
          day: h.shares * (p.price - (priceAt(p.id, Date.now() - 864e5) ?? p.price)),
        };
      })
      .sort((a, b) => b.val - a.val);
  const H = (t, extra = '') =>
    `<h3>${t}${extra ? ` <span class="muted" style="font-weight:500">· ${extra}</span>` : ''}</h3>`;
  const nm = (p) => `${tk(p)} <span class="muted">${esc(p.display_name)}</span>`;
  function mini(pid, h = 56) {
    const s = seriesOf(pid)
      .slice(-60)
      .map((e) => e.new_price);
    const cur = S.byId[pid]?.price;
    if (cur != null) s.push(cur);
    if (s.length < 2) s.unshift(100);
    const lo = Math.min(...s),
      hi = Math.max(...s) || 1,
      n = s.length,
      W = 300,
      y = (v) => h - 4 - ((v - lo) / (hi - lo || 1)) * (h - 8),
      x = (i) => (i / (n - 1)) * W;
    const d = s.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(''),
      c = s[n - 1] >= s[0] ? 'var(--up,#30d158)' : 'var(--down,#ff453a)';
    return `<svg class="wx-ch" viewBox="0 0 ${W} ${h}" preserveAspectRatio="none" style="height:${h}px"><path d="${d}L${W} ${h}L0 ${h}Z" fill="${c}" opacity=".14"/><path d="${d}" fill="none" stroke="${c}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
  }
  const rows = (arr, f) => `<ul class="wx-rows">${arr.map(f).join('')}</ul>`;
  const empty = (t) => `<p class="hint">${t}</p>`;
  const pickStock = (cfg) =>
    byTk(cfg?.ticker) || [...S.players].filter((p) => p.id !== S.me.id).sort((a, b) => b.price - a.price)[0] || S.me;

  const T = {
    portfolio: {
      name: 'Portfolio',
      icon: '💼',
      desc: "Your net worth, today's change and your biggest holdings.",
      sizes: ['s', 'm', 'l'],
      href: () => '#portfolio',
      render(c, sz) {
        const hs = myHold(),
          day = hs.reduce((a, x) => a + x.day, 0),
          nw = nwOf(S.me.id);
        let o =
          H('Portfolio') +
          `<div class="v">${money(nw)}</div><div class="s ${cls(day)}">${day >= 0 ? '+' : '−'}${money(Math.abs(day))} today</div>`;
        if (sz === 's') return o;
        const list = sz === 'm' ? hs.slice(0, 3) : hs.slice(0, 8);
        return (
          o +
          (list.length
            ? rows(
                list,
                (x) =>
                  `<li>${tk(x.p)}<span class="muted">${x.h.shares} sh</span>${sz === 'l' ? mini(x.p.id, 22).replace('class="wx-ch"', 'class="wx-ch wx-sp"') : ''}<b>${money(x.val)}</b></li>`,
              )
            : empty("You don't own any stocks yet."))
        );
      },
    },
    cash: {
      name: 'Cash vs. invested',
      icon: '🥧',
      desc: 'How much of your money is in cash and how much is in stocks.',
      sizes: ['s', 'm'],
      href: () => '#portfolio',
      render(c, sz) {
        const m = S.standings[S.me.id] || {},
          cash = m.cash ?? S.me.cash,
          nw = nwOf(S.me.id),
          inv = Math.max(0, nw - cash),
          f = nw ? inv / nw : 0,
          C = 2 * Math.PI * 30;
        const ring = `<svg viewBox="0 0 80 80" class="wx-ring"><circle cx="40" cy="40" r="30" fill="none" stroke="var(--line,#333)" stroke-width="10"/><circle cx="40" cy="40" r="30" fill="none" stroke="var(--accent,#0a84ff)" stroke-width="10" stroke-linecap="round" stroke-dasharray="${(f * C).toFixed(1)} ${C}" transform="rotate(-90 40 40)"/><text x="40" y="45" text-anchor="middle" font-size="15" font-weight="800" fill="currentColor">${Math.round(f * 100)}%</text></svg>`;
        return (
          H('Invested') +
          `<div class="wx-flex">${ring}${sz === 'm' ? `<div><div class="s">${money(inv)} <span class="muted">in stocks</span></div><div class="s">${money(cash)} <span class="muted">cash to spend</span></div></div>` : ''}</div>`
        );
      },
    },
    mystock: {
      name: 'My stock',
      icon: '📈',
      desc: 'Your own ticker: price, chart and who holds your shares.',
      sizes: ['s', 'm', 'l'],
      href: () => '#stock-' + S.me.ticker,
      render(c, sz) {
        const p = S.me,
          c7 = change7(p),
          hs = S.holdings.filter((h) => h.stock_id === p.id && h.owner_id !== p.id && h.shares > 0);
        let o =
          H('My stock') +
          `<div class="s">${tk(p)}</div><div class="v">${money(p.price)}</div><div class="s ${cls(c7)}">${pct(c7)} this week</div>`;
        if (sz === 's') return o;
        o += mini(p.id, sz === 'l' ? 110 : 50);
        return (
          o +
          (sz === 'l'
            ? `<div class="s muted" style="margin-top:6px">${hs.length} other player${hs.length === 1 ? '' : 's'} hold ${hs.reduce((a, h) => a + h.shares, 0)} of your shares</div>`
            : '')
        );
      },
    },
    stock: {
      name: 'Stock',
      icon: '🔎',
      desc: "Follow any stock you choose. You'll pick a ticker after adding it.",
      sizes: ['s', 'm', 'l'],
      cfg: 'ticker',
      href: (c) => '#stock-' + (pickStock(c)?.ticker || ''),
      render(c, sz) {
        const p = pickStock(c);
        if (!p) return H('Stock') + empty('No stocks yet.');
        const c7 = change7(p),
          h = holding(S.me.id, p.id);
        let o =
          H(esc(p.display_name)) +
          `<div class="s">${tk(p)}</div><div class="v">${money(p.price)}</div><div class="s ${cls(c7)}">${pct(c7)} this week</div>`;
        if (sz === 's') return o;
        o += mini(p.id, sz === 'l' ? 120 : 46);
        return (
          o +
          `<div class="wx-flex" style="margin-top:8px"><span class="s muted">${h ? `You own ${h.shares}` : "You don't own any"}</span><a class="btn small primary" href="#stock-${esc(p.ticker)}" style="margin-left:auto">Trade</a></div>`
        );
      },
    },
    watchlist: {
      name: 'Watchlist',
      icon: '👀',
      desc: 'A short list of stocks you pick, like the Stocks app.',
      sizes: ['m', 'l'],
      cfg: 'tickers',
      href: () => '#market',
      render(c, sz) {
        let ps = (c?.tickers || []).map(byTk).filter(Boolean);
        if (!ps.length) ps = [...S.players].sort((a, b) => b.price - a.price).slice(0, 4);
        ps = ps.slice(0, sz === 'm' ? 3 : 8);
        return (
          H('Watchlist') +
          rows(ps, (p) => {
            const c7 = change7(p);
            return `<li><a href="#stock-${esc(p.ticker)}">${tk(p)}</a>${mini(p.id, 22).replace('class="wx-ch"', 'class="wx-ch wx-sp"')}<b>${money(p.price)}</b><span class="pill ${cls(c7)}">${pct(c7)}</span></li>`;
          })
        );
      },
    },
    h2h: {
      name: 'Head-to-head',
      icon: '⚔️',
      desc: "You against one rival you choose: who's ahead and by how much.",
      sizes: ['m', 'l'],
      cfg: 'rival',
      href: () => '#league',
      render(c, sz) {
        const r =
          byTk(c?.ticker) && byTk(c.ticker).id !== S.me.id
            ? byTk(c.ticker)
            : (() => {
                const R = ranked(),
                  i = R.findIndex((x) => x.p.id === S.me.id);
                return (R[i - 1] || R[i + 1])?.p;
              })();
        if (!r) return H('Head-to-head') + empty('Invite a friend to get a rival.');
        const a = nwOf(S.me.id),
          b = nwOf(r.id),
          mx = Math.max(a, b) || 1,
          lead = a >= b;
        const bar = (p, v) =>
          `<div class="wx-h2h"><span>${tk(p)}</span><div><i style="width:${((v / mx) * 100).toFixed(1)}%;--h:${Number(p.hue) || 0}"></i></div><b>${money(v)}</b></div>`;
        return (
          H('Head-to-head') +
          bar(S.me, a) +
          bar(r, b) +
          `<div class="s" style="margin-top:8px">${lead ? `You're ahead by ${money(a - b)}` : `${esc(r.display_name)} is ahead by ${money(b - a)}. Catch up!`}</div>` +
          (sz === 'l'
            ? `<div class="wx-flex" style="margin-top:10px"><div style="flex:1"><div class="s muted">You</div>${mini(S.me.id, 60)}</div><div style="flex:1"><div class="s muted">${esc(r.ticker)}</div>${mini(r.id, 60)}</div></div>`
            : '')
        );
      },
    },
    alert: {
      name: 'Price alert',
      icon: '🔔',
      desc: 'Pick a stock and a target price. The widget lights up when it gets there.',
      sizes: ['s', 'm'],
      cfg: 'alert',
      href: (c) => '#stock-' + (pickStock(c)?.ticker || ''),
      render(c, sz) {
        const p = pickStock(c);
        if (!p) return H('Price alert') + empty('No stocks yet.');
        const tg = Number(c?.target) || Math.round(p.price * 1.1),
          up = (c?.dir || 'above') === 'above',
          hit = up ? p.price >= tg : p.price <= tg;
        return (
          `<div class="wx-alert ${hit ? 'hit' : ''}">` +
          H(hit ? '🔔 Target hit!' : 'Price alert') +
          `<div class="s">${tk(p)}</div><div class="v">${money(p.price)}</div><div class="s muted">Alert ${up ? 'at or above' : 'at or below'} ${money(tg)}</div>${sz === 'm' && !hit ? `<div class="wx-prog"><i style="width:${Math.max(3, Math.min(100, up ? (p.price / tg) * 100 : (tg / p.price) * 100)).toFixed(0)}%"></i></div>` : ''}</div>`
        );
      },
      hit(c) {
        const p = pickStock(c);
        if (!p) return false;
        const tg = Number(c?.target) || Infinity;
        return (c?.dir || 'above') === 'above' ? p.price >= tg : p.price <= tg;
      },
    },
    leaders: {
      name: 'Leaderboard',
      icon: '🏆',
      desc: 'The top players by net worth, with your own spot always shown.',
      sizes: ['m', 'l'],
      href: () => '#league',
      render(c, sz) {
        const R = ranked(),
          n = sz === 'm' ? 3 : 5,
          i = R.findIndex((x) => x.p.id === S.me.id),
          top = R.slice(0, n).map((x, k) => ({ ...x, k }));
        if (i >= n) top.push({ ...R[i], k: i });
        return (
          H('Leaderboard') +
          rows(
            top,
            (x) =>
              `<li class="${x.p.id === S.me.id ? 'me' : ''}"><span class="wx-rk">${x.k + 1}</span>${nm(x.p)}<b>${money(x.nw)}</b></li>`,
          )
        );
      },
    },
    today: {
      name: "Today's gainers",
      icon: '🚀',
      desc: 'The stocks climbing the most in the last 24 hours.',
      sizes: ['s', 'm', 'l'],
      href: () => '#market',
      render(c, sz) {
        const ps = S.players
          .map((p) => ({ p, c: ago1(p) }))
          .filter((x) => x.c > 0.004)
          .sort((a, b) => b.c - a.c)
          .slice(0, sz === 's' ? 1 : sz === 'm' ? 3 : 6);
        if (!ps.length) return H("Today's gainers") + empty('Nothing has climbed yet today.');
        if (sz === 's')
          return (
            H("Today's top") +
            `<div class="s">${tk(ps[0].p)}</div><div class="v ${cls(ps[0].c)}" style="font-size:28px">${pct(ps[0].c)}</div><div class="s muted">${money(ps[0].p.price)}</div>`
          );
        return (
          H("Today's gainers") +
          rows(
            ps,
            (x) =>
              `<li><a href="#stock-${esc(x.p.ticker)}">${tk(x.p)}</a><span class="muted wx-nm">${esc(x.p.display_name)}</span><span class="pill up">${pct(x.c)}</span></li>`,
          )
        );
      },
    },
    news: {
      name: 'Good news',
      icon: '📰',
      desc: 'Recent grade filings that pushed a stock up.',
      sizes: ['m', 'l'],
      href: () => '#league',
      render(c, sz) {
        const ev = evs()
          .filter((e) => e.event === 'filing' && S.byId[e.player_id] && Number(e.move_pct) > 0)
          .slice(-(sz === 'm' ? 3 : 7))
          .reverse();
        return (
          H('Good news') +
          (ev.length
            ? rows(
                ev,
                (e) =>
                  `<li>${tk(S.byId[e.player_id])}<span class="wx-nm">${esc(e.subject || e.assignment || 'Grade filed')}</span><span class="pill up">${pct(Number(e.move_pct))}</span></li>`,
              )
            : empty('No filings yet. File a good grade to be first!'))
        );
      },
    },
    feed: {
      name: 'Activity',
      icon: '⚡',
      desc: 'The latest trades in your league as they happen.',
      sizes: ['m', 'l'],
      href: () => '#league',
      render(c, sz) {
        const tr = S.trades.slice(0, sz === 'm' ? 3 : 7);
        return (
          H('Activity') +
          (tr.length
            ? rows(tr, (t) => {
                const a = S.byId[t.player_id],
                  s = S.byId[t.stock_id];
                return a && s
                  ? `<li>${tk(a)}<span class="wx-nm">${t.side === 'buy' ? 'bought' : 'sold'} ${t.shares} ${esc(s.ticker)}</span><span class="muted">${g(() => ago(t.created_at)) || ''}</span></li>`
                  : '';
              })
            : empty('No trades yet.'))
        );
      },
    },
    streak: {
      name: 'Streak',
      icon: '🔥',
      desc: 'Your run of high scores in a row. Keep it going for bigger price jumps.',
      sizes: ['s', 'm'],
      href: () => '#file',
      render(c, sz) {
        const n = Number(S.grades?.[0]?.hi_streak) || 0;
        return (
          H('Streak') +
          `<div class="v">${n ? '🔥 ' : ''}${n}</div><div class="s muted">${n ? `high score${n === 1 ? '' : 's'} in a row` : 'No streak yet'}</div>${sz === 'm' ? `<div class="s" style="margin-top:6px">File a 95%+ (with a 90%+ average) to ${n ? 'keep it going' : 'start one'}.</div>` : ''}`
        );
      },
    },
    whatif: {
      name: 'What if',
      icon: '💭',
      desc: "What you'd have made buying this week's best stock a week ago.",
      sizes: ['s', 'm'],
      href: (c) => {
        const b = WX.best();
        return b ? '#stock-' + b.p.ticker : '#market';
      },
      render(c, sz) {
        const b = WX.best();
        if (!b) return H('What if') + empty('No stock has climbed this week yet.');
        const base = b.p.price / (1 + b.c / 100),
          gain = 10 * (b.p.price - base);
        return (
          H('What if') +
          `<div class="s">10 shares of ${tk(b.p)} a week ago</div><div class="v up">+${money(gain)}</div>${sz === 'm' ? `<div class="s muted">From ${money(base)} to ${money(b.p.price)}. Spot the next one!</div>` : ''}`
        );
      },
    },
    countdown: {
      name: 'Trade timer',
      icon: '⏱️',
      desc: 'Time left until you can trade again.',
      sizes: ['s', 'm'],
      tick: true,
      href: () => '#market',
      render(c, sz) {
        const cd = g(() => rulesOf(S.league).cooldown),
          left = g(myCooldownLeft) || 0;
        if (!cd)
          return H('Trade timer') + `<div class="v">∞</div><div class="s muted">No cooldown in this league</div>`;
        const m = Math.floor(left / 60),
          s = left % 60;
        return (
          H('Trade timer') +
          (left
            ? `<div class="v">${m}:${String(s).padStart(2, '0')}</div><div class="s muted">until your next trade</div>${sz === 'm' ? `<div class="wx-prog"><i style="width:${(100 - (left / cd) * 100).toFixed(0)}%"></i></div>` : ''}`
            : `<div class="v up">Ready</div><div class="s muted">You can trade now</div>`)
        );
      },
    },
    badges: {
      name: 'Achievements',
      icon: '🏅',
      desc: "Badges you've earned playing PeerShares.",
      sizes: ['m', 'l'],
      href: () => '#portfolio',
      render(c, sz) {
        const B = WX.badges(),
          got = B.filter((b) => b.on),
          list = sz === 'm' ? [...got, ...B.filter((b) => !b.on)].slice(0, 4) : B;
        return (
          H('Achievements', `${got.length}/${B.length}`) +
          `<div class="wx-badges">${list.map((b) => `<div class="${b.on ? 'on' : ''}" title="${esc(b.d)}"><span>${b.i}</span><small>${esc(b.n)}</small></div>`).join('')}</div>`
        );
      },
    },
  };
  return {
    T,
    best() {
      return S.players
        .map((p) => ({ p, c: change7(p) }))
        .filter((x) => x.c > 0.004)
        .sort((a, b) => b.c - a.c)[0];
    },
    badges() {
      const id = S.me.id,
        tr = S.trades.filter((t) => t.player_id === id),
        own = myHold().length,
        st = S.myStand[S.active] || {},
        ret = (nwOf(id) / startNW(S.league) - 1) * 100,
        n = S.grades?.length || 0,
        sk = Number(S.grades?.[0]?.hi_streak) || 0;
      return [
        { i: '🛒', n: 'First trade', d: 'Make your first trade', on: tr.length > 0 },
        { i: '📚', n: 'Filed', d: 'File your first grade', on: n > 0 },
        { i: '🧺', n: 'Diversified', d: 'Own 5 different stocks', on: own >= 5 },
        { i: '💯', n: 'Active trader', d: 'Make 25 trades', on: tr.length >= 25 },
        { i: '📈', n: 'Up 10%', d: 'Grow your net worth 10%', on: ret >= 10 },
        { i: '💎', n: 'Up 50%', d: 'Grow your net worth 50%', on: ret >= 50 },
        { i: '🥉', n: 'Podium', d: 'Reach the top 3', on: st.rank > 0 && st.rank <= 3 },
        { i: '👑', n: 'Top dog', d: 'Reach 1st place', on: st.rank === 1 },
        { i: '🔥', n: 'On fire', d: '3 high scores in a row', on: sk >= 3 },
      ];
    },
  };
})();
(() => {
  const ALL = ['s', 'm', 'l', 'xl'],
    LBL = { s: 'S', m: 'M', l: 'L', xl: 'XL' };
  const W = { edit: false };
  const done = document.createElement('button');
  done.className = 'wl-done-fix';
  done.textContent = 'Done';
  done.onclick = () => setEdit(false);
  const addDone = () => {
    if (!done.isConnected) document.body.appendChild(done);
  };
  document.body ? addDone() : document.addEventListener('DOMContentLoaded', addDone);
  const slug = (t) =>
    (t || '')
      .toLowerCase()
      .replace(/[^a-z ]+/g, ' ')
      .trim()
      .split(/\s+/)
      .slice(0, 4)
      .join('-') || 'w';
  const items = (c) => [...c.children].filter((e) => e.classList.contains('w'));
  const keyOf = (c) =>
    c.dataset.wl
      ? 'psw:' + c.dataset.wl
      : 'psw:' +
        (location.hash.slice(1).split(/[-/?=&]/)[0] || 'home') +
        ':' +
        [...document.querySelectorAll('.widgets')].indexOf(c);
  const load = (k) => {
    try {
      return JSON.parse(localStorage.getItem(k)) || null;
    } catch (e) {
      return null;
    }
  };
  const lib = (c) => c.dataset.wl === 'dash' && typeof WX !== 'undefined' && typeof S !== 'undefined' && S.me;
  const typeOf = (e) => (e.dataset.type && typeof WX !== 'undefined' ? WX.T[e.dataset.type] : null);
  const save = (c) => {
    const its = items(c);
    const d = {
      order: its.map((e) => e.dataset.wid),
      hidden: its.filter((e) => e.classList.contains('wl-hide')).map((e) => e.dataset.wid),
      size: {},
      extras: c._ex || [],
    };
    its.forEach((e) => {
      if (e.dataset.size !== e.dataset.wdef) d.size[e.dataset.wid] = e.dataset.size;
    });
    try {
      localStorage.setItem(c.dataset.wkey, JSON.stringify(d));
    } catch (e) {}
  };
  const nameOf = (e) => {
    const t = typeOf(e);
    if (t) return t.name;
    const h = e.querySelector('h3');
    return (h ? h.textContent : 'Widget').replace(/\s+/g, ' ').trim().slice(0, 48);
  };
  const safe = (f) => {
    try {
      return f();
    } catch (err) {
      console.warn('widget', err);
      return '<h3>Widget</h3><p class="hint">Couldn\'t load this widget.</p>';
    }
  };
  function paint(e) {
    const t = typeOf(e);
    if (!t) return;
    const x = e.closest('.widgets')?._ex?.find((z) => z.id === e.dataset.wid);
    let b = e.querySelector(':scope>.wl-body');
    if (!b) {
      b = document.createElement('div');
      b.className = 'wl-body';
      e.prepend(b);
    }
    b.innerHTML = safe(() => t.render(x?.cfg || {}, e.dataset.size));
    e.dataset.href = safe(() => t.href(x?.cfg || {}));
  }
  function makeExtra(c, x, size) {
    const t = WX.T[x.type];
    if (!t) return null;
    const e = document.createElement('div');
    e.className = 'w wx';
    e.dataset.wid = x.id;
    e.dataset.type = x.type;
    e.dataset.wdef = t.sizes[0];
    e.dataset.size = size && t.sizes.includes(size) ? size : t.sizes.includes('m') ? 'm' : t.sizes[0];
    e.addEventListener('pointerdown', down);
    c.appendChild(e);
    paint(e);
    return e;
  }

  function init(c) {
    if (c.dataset.wkey) return;
    c.dataset.wkey = keyOf(c);
    const seen = {};
    items(c).forEach((e) => {
      let id = e.dataset.wid || slug(e.querySelector('h3')?.textContent);
      seen[id] = (seen[id] || 0) + 1;
      if (seen[id] > 1) id += '-' + seen[id];
      e.dataset.wid = id;
      const def =
        e.dataset.size ||
        (e.classList.contains('full') || e.classList.contains('span3')
          ? 'xl'
          : e.classList.contains('wide')
            ? 'm'
            : 's');
      e.dataset.wdef = def;
      e.dataset.size = def;
      e.addEventListener('pointerdown', down);
    });
    const d = load(c.dataset.wkey) || {};
    c._ex = lib(c) ? (d.extras || []).filter((x) => WX.T[x.type]) : [];
    c._ex.forEach((x) => makeExtra(c, x, d.size?.[x.id]));
    if (d.order) {
      const its = items(c),
        pos = (id) => {
          const i = d.order.indexOf(id);
          return i < 0 ? 1e3 : i;
        };
      its
        .map((e, i) => ({ e, k: pos(e.dataset.wid), i }))
        .sort((a, b) => a.k - b.k || a.i - b.i)
        .forEach(({ e }) => c.appendChild(e));
    }
    items(c).forEach((e) => {
      if (!e.dataset.type && d.size && ALL.includes(d.size[e.dataset.wid])) e.dataset.size = d.size[e.dataset.wid];
      if (d.hidden && d.hidden.includes(e.dataset.wid)) e.classList.add('wl-hide');
    });
    const eb = document.createElement('button');
    eb.className = 'wl-edit-btn';
    eb.textContent = 'Edit widgets';
    eb.onclick = () => setEdit(true);
    const bar = document.createElement('div');
    bar.className = 'wl-bar';
    bar.innerHTML =
      '<button class="wl-add">+ Add widget</button><button class="wl-reset">Reset layout</button><button class="wl-done">Done</button>';
    bar.querySelector('.wl-add').onclick = () => gallery(c);
    bar.querySelector('.wl-done').onclick = () => setEdit(false);
    bar.querySelector('.wl-reset').onclick = () => {
      if (!confirm('Reset this page to the default widgets? Widgets you added will be removed.')) return;
      try {
        localStorage.removeItem(c.dataset.wkey);
      } catch (e) {}
      rebuild();
    };
    c.after(eb, bar);
    if (W.edit) decorate(c);
  }
  function rebuild() {
    document.querySelectorAll('.wl-edit-btn,.wl-bar').forEach((x) => x.remove());
    try {
      typeof render === 'function' && render();
    } catch (e) {}
    setTimeout(scan, 0);
  }
  function decorate(c) {
    items(c).forEach((e) => {
      if (e.querySelector(':scope>.wl-ctl')) return;
      const t = typeOf(e),
        sz = t ? t.sizes : ALL,
        k = document.createElement('div');
      k.className = 'wl-ctl';
      k.innerHTML =
        '<button class="wl-min" aria-label="Remove widget">−</button>' +
        (sz.length > 1
          ? '<div class="wl-sz">' + sz.map((s) => `<button data-s="${s}">${LBL[s]}</button>`).join('') + '</div>'
          : '') +
        (t?.cfg ? '<button class="wl-cfg">Edit</button>' : '') +
        (sz.length > 1
          ? '<button class="wl-rz" aria-label="Resize widget: drag the corner, or use the arrow keys"></button>'
          : '');
      k.querySelector('.wl-min').onclick = (ev) => {
        ev.stopPropagation();
        flip(c, () => {
          if (t) {
            c._ex = c._ex.filter((x) => x.id !== e.dataset.wid);
            e.remove();
          } else e.classList.add('wl-hide');
        });
        save(c);
      };
      k.querySelectorAll('.wl-sz button').forEach(
        (b) =>
          (b.onclick = (ev) => {
            ev.stopPropagation();
            setSize(c, e, b.dataset.s);
          }),
      );
      const cf = k.querySelector('.wl-cfg');
      if (cf)
        cf.onclick = (ev) => {
          ev.stopPropagation();
          configure(c, e);
        };
      k.querySelectorAll('button').forEach((b) => b.addEventListener('pointerdown', (ev) => ev.stopPropagation()));
      const rh = k.querySelector('.wl-rz');
      if (rh) {
        rh.addEventListener('pointerdown', (ev) => resize(ev, c, e, sz));
        rh.onkeydown = (ev) => {
          const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
          if (!d) return;
          ev.preventDefault();
          const i = sz.indexOf(e.dataset.size) + d;
          if (i >= 0 && i < sz.length) setSize(c, e, sz[i]);
        };
      }
      e.appendChild(k);
      // the corner handle follows the card's own corner curve, like the Control Centre edit marker
      const rr = parseFloat(getComputedStyle(e).borderBottomRightRadius) || 0;
      k.style.setProperty('--wl-r', rr + 'px');
      mark(e);
    });
  }
  function setSize(c, e, s) {
    if (e.dataset.size === s) return;
    flip(c, () => {
      e.dataset.size = s;
      paint(e);
    });
    mark(e);
    save(c);
  }
  const SZN = { s: 'Small', m: 'Medium', l: 'Large', xl: 'Full width' };
  /* drag the corner handle: the card snaps to whichever of its sizes is closest to where the pointer is.
     Worked out from how far the pointer has moved (in grid cells), not from where the card sits, because a
     card that grows can be moved to the next row by the grid and that would make it jump back and forth. */
  function resize(ev, c, e, sz) {
    if (ev.button > 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    const cs = getComputedStyle(c),
      n = cs.gridTemplateColumns.split(' ').filter(Boolean).length || 1,
      gx = parseFloat(cs.columnGap) || 0,
      gy = parseFloat(cs.rowGap) || 0,
      gw = c.getBoundingClientRect().width,
      colW = (gw - gx * (n - 1)) / n,
      // under 860px (or 2 columns) medium and large cards already take the full row
      two = n <= 2 || matchMedia('(max-width:860px)').matches ? n : Math.min(2, n),
      foot = { s: [1, 1], m: [two, 1], l: [two, 2], xl: [n, 1] },
      s0 = e.dataset.size,
      [fw, fh] = foot[s0] || [1, 1],
      r0 = e.getBoundingClientRect(),
      rowH = (r0.height - gy * (fh - 1)) / fh,
      x0 = ev.clientX,
      y0 = ev.clientY;
    e.classList.add('wl-rzing');
    const gh = document.createElement('div');
    gh.className = 'wl-rzg';
    gh.innerHTML = '<span></span>';
    const lab = gh.firstChild;
    document.body.appendChild(gh);
    const place = (dx, dy) => {
      const r = e.getBoundingClientRect();
      Object.assign(gh.style, {
        left: r.left + 'px',
        top: r.top + 'px',
        width: Math.max(48, r0.width + dx) + 'px',
        height: Math.max(48, r0.height + dy) + 'px',
      });
      lab.textContent = SZN[e.dataset.size] || '';
    };
    place(0, 0);
    let raf = 0,
      last = null;
    const mv = (m) => {
      last = m;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const dx = last.clientX - x0,
          dy = last.clientY - y0,
          cw = fw + dx / (colW + gx),
          ch = fh + dy / (rowH + gy),
          d = (s) => (foot[s][0] - cw) ** 2 + (foot[s][1] - ch) ** 2,
          cur = e.dataset.size;
        let best = cur;
        for (const s of sz) if (d(s) < d(best) - 0.05) best = s;
        if (best !== cur) {
          setSize(c, e, best);
          navigator.vibrate && navigator.vibrate(5);
        }
        place(dx, dy);
      });
    };
    const up = () => {
      removeEventListener('pointermove', mv);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      cancelAnimationFrame(raf);
      e.classList.remove('wl-rzing');
      const r = e.getBoundingClientRect();
      gh.classList.add('wl-rzg-end');
      Object.assign(gh.style, {
        width: r.width + 'px',
        height: r.height + 'px',
        left: r.left + 'px',
        top: r.top + 'px',
      });
      setTimeout(() => gh.remove(), 200);
    };
    addEventListener('pointermove', mv);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  }
  const mark = (e) =>
    e.querySelectorAll('.wl-sz button').forEach((b) => b.classList.toggle('on', b.dataset.s === e.dataset.size));
  function setEdit(on) {
    W.edit = on;
    document.body.classList.toggle('wl-edit', on);
    document.querySelectorAll('.widgets').forEach((c) => {
      if (on) decorate(c);
      else c.querySelectorAll('.wl-ctl').forEach((x) => x.remove());
    });
  }
  function flip(c, fn) {
    const r = new Map(items(c).map((e) => [e, e.getBoundingClientRect()]));
    fn();
    items(c).forEach((e) => {
      const a = r.get(e),
        b = e.getBoundingClientRect();
      if (!a || e.classList.contains('wl-drag') || e.classList.contains('wl-hide')) return;
      const dx = a.left - b.left,
        dy = a.top - b.top;
      if (!dx && !dy) return;
      e.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], {
        duration: 220,
        easing: 'cubic-bezier(.2,.8,.2,1)',
      });
    });
  }

  /* ---- sheets ---- */
  function sheet(html) {
    document.querySelector('.wl-sheet')?.remove();
    const s = document.createElement('div');
    s.className = 'wl-sheet';
    s.innerHTML = `<div class="wl-pane">${html}</div>`;
    s.addEventListener('click', (ev) => {
      if (ev.target === s) s.remove();
    });
    document.body.appendChild(s);
    return s;
  }
  const E = (s) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch],
    );
  function gallery(c, q = '') {
    const hid = items(c).filter((e) => e.classList.contains('wl-hide')),
      types = lib(c) ? Object.entries(WX.T) : [];
    const f = (s) => !q || s.toLowerCase().includes(q.toLowerCase());
    const s = sheet(`<div class="wl-gh"><h3>Widgets</h3><button class="wl-x" aria-label="Close">✕</button></div>
   <input class="wl-q" type="search" placeholder="Search widgets" value="${E(q)}">
   ${
     hid.filter((e) => f(nameOf(e))).length
       ? `<div class="wl-sec">Removed from this page</div>${hid
           .filter((e) => f(nameOf(e)))
           .map(
             (e) =>
               `<button class="wl-gi" data-back="${E(e.dataset.wid)}"><span class="wl-ic">↩︎</span><span><b>${E(nameOf(e))}</b><small>Put it back</small></span></button>`,
           )
           .join('')}`
       : ''
   }
   ${
     types.length
       ? `<div class="wl-sec">Add a widget</div>${types
           .filter(([k, t]) => f(t.name + ' ' + t.desc))
           .map(
             ([k, t]) =>
               `<button class="wl-gi" data-type="${k}"><span class="wl-ic">${t.icon}</span><span><b>${E(t.name)}</b><small>${E(t.desc)}</small></span></button>`,
           )
           .join('')}`
       : ''
   }
   ${!hid.length && !types.length ? '<p class="muted">Every widget is already on this page.</p>' : ''}`);
    s.querySelector('.wl-x').onclick = () => s.remove();
    const qi = s.querySelector('.wl-q');
    qi.oninput = () => {
      const v = qi.value,
        p = qi.selectionStart;
      gallery(c, v);
      const n = document.querySelector('.wl-q');
      n.focus();
      n.setSelectionRange(p, p);
    };
    s.querySelectorAll('[data-back]').forEach(
      (b) =>
        (b.onclick = () => {
          const e = items(c).find((x) => x.dataset.wid === b.dataset.back);
          flip(c, () => {
            e.classList.remove('wl-hide');
            c.appendChild(e);
          });
          if (W.edit) decorate(c);
          save(c);
          s.remove();
        }),
    );
    s.querySelectorAll('[data-type]').forEach((b) => (b.onclick = () => detail(c, b.dataset.type)));
  }
  function detail(c, type) {
    const t = WX.T[type];
    const pv = t.sizes
      .map(
        (sz) =>
          `<div class="wl-pvs" data-s="${sz}"><div class="wl-pvbox wl-pv-${sz}"><div class="w wx" data-size="${sz}"><div class="wl-body">${safe(() => t.render({}, sz))}</div></div></div><div class="wl-pvl">${{ s: 'Small', m: 'Medium', l: 'Large', xl: 'Extra large' }[sz]}</div></div>`,
      )
      .join('');
    const s =
      sheet(`<div class="wl-gh"><button class="wl-bk">‹ Widgets</button><button class="wl-x" aria-label="Close">✕</button></div>
   <div class="wl-dt"><span class="wl-ic big">${t.icon}</span><h3>${E(t.name)}</h3><p class="muted">${E(t.desc)}</p></div>
   <div class="wl-car">${pv}</div><div class="wl-dots">${t.sizes.map((z, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>
   <button class="wl-addbtn">⊕ Add Widget</button>`);
    const car = s.querySelector('.wl-car'),
      dots = [...s.querySelectorAll('.wl-dots i')],
      cur = () => Math.round(car.scrollLeft / car.clientWidth);
    car.onscroll = () => dots.forEach((d, i) => d.classList.toggle('on', i === cur()));
    s.querySelector('.wl-x').onclick = () => s.remove();
    s.querySelector('.wl-bk').onclick = () => gallery(c);
    s.querySelector('.wl-addbtn').onclick = () => {
      const sz = t.sizes[Math.min(cur(), t.sizes.length - 1)],
        x = { id: 'x' + Date.now().toString(36), type, cfg: {} };
      c._ex.push(x);
      let e;
      flip(c, () => {
        e = makeExtra(c, x, sz);
        c.prepend(e);
      });
      if (!W.edit) setEdit(true);
      else decorate(c);
      save(c);
      s.remove();
      e.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (t.cfg) configure(c, e);
    };
  }
  function configure(c, e) {
    const t = typeOf(e),
      x = c._ex.find((z) => z.id === e.dataset.wid);
    if (!t?.cfg || !x) return;
    const cfg = { ...x.cfg };
    const multi = t.cfg === 'tickers',
      ps = [...S.players]
        .filter((p) => t.cfg !== 'rival' || p.id !== S.me.id)
        .sort((a, b) => a.ticker.localeCompare(b.ticker));
    let sel = new Set(multi ? cfg.tickers || [] : cfg.ticker ? [cfg.ticker] : []);
    const s =
      sheet(`<div class="wl-gh"><h3>Edit ${E(t.name)}</h3><button class="wl-x" aria-label="Close">✕</button></div>
   <p class="muted" style="margin:0 0 8px">${multi ? 'Pick up to 8 stocks.' : t.cfg === 'rival' ? 'Pick your rival.' : 'Pick a stock.'}</p>
   <input class="wl-q" type="search" placeholder="Search ticker or name">
   <div class="wl-pick"></div>
   ${t.cfg === 'alert' ? `<div class="wl-al"><select class="wl-dir"><option value="above">At or above</option><option value="below">At or below</option></select><input class="wl-tg" type="number" min="0" step="0.01" placeholder="Target P$"></div>` : ''}
   <button class="wl-addbtn wl-save">Done</button>`);
    const box = s.querySelector('.wl-pick'),
      qi = s.querySelector('.wl-q');
    const draw = () => {
      const q = qi.value.trim().toLowerCase();
      box.innerHTML =
        ps
          .filter((p) => !q || p.ticker.toLowerCase().includes(q) || String(p.display_name).toLowerCase().includes(q))
          .map(
            (p) =>
              `<button data-t="${E(p.ticker)}" class="${sel.has(p.ticker) ? 'on' : ''}">${tk(p)}<span>${E(p.display_name)}</span><b>${money(p.price)}</b><i>${sel.has(p.ticker) ? '✓' : ''}</i></button>`,
          )
          .join('') || '<p class="muted">No match.</p>';
      box.querySelectorAll('button').forEach(
        (b) =>
          (b.onclick = () => {
            const v = b.dataset.t;
            if (multi) {
              sel.has(v) ? sel.delete(v) : sel.size < 8 && sel.add(v);
            } else {
              sel = new Set([v]);
              const tg = s.querySelector('.wl-tg');
              if (tg && !tg.value) {
                const p = ps.find((z) => z.ticker === v);
                tg.value = (p.price * 1.1).toFixed(2);
              }
            }
            draw();
          }),
      );
    };
    qi.oninput = draw;
    draw();
    if (t.cfg === 'alert') {
      s.querySelector('.wl-dir').value = cfg.dir || 'above';
      if (cfg.target) s.querySelector('.wl-tg').value = cfg.target;
    }
    s.querySelector('.wl-x').onclick = () => s.remove();
    s.querySelector('.wl-save').onclick = () => {
      if (multi) cfg.tickers = [...sel];
      else if (sel.size) cfg.ticker = [...sel][0];
      if (t.cfg === 'alert') {
        cfg.dir = s.querySelector('.wl-dir').value;
        const v = parseFloat(s.querySelector('.wl-tg').value);
        if (v > 0) cfg.target = v;
      }
      x.cfg = cfg;
      paint(e);
      save(c);
      s.remove();
    };
  }

  /* ---- drag / long-press ---- */
  let lp = null,
    sx = 0,
    sy = 0,
    suppress = false;
  function down(ev) {
    const e = ev.currentTarget;
    if (ev.button > 0) return;
    sx = ev.clientX;
    sy = ev.clientY;
    if (!W.edit) {
      clearTimeout(lp);
      lp = setTimeout(() => {
        suppress = true;
        setEdit(true);
        navigator.vibrate && navigator.vibrate(10);
      }, 550);
      const cancel = (m) => {
          if (Math.hypot(m.clientX - sx, m.clientY - sy) > 8) end();
        },
        end = () => {
          clearTimeout(lp);
          // the long press's own click (if the browser sends one) comes right after pointerup; on touch there is
          // often none, and the flag would then swallow the player's next tap anywhere
          if (suppress) setTimeout(() => (suppress = false), 350);
          removeEventListener('pointermove', cancel);
          removeEventListener('pointerup', end);
          removeEventListener('pointercancel', end);
        };
      addEventListener('pointermove', cancel);
      addEventListener('pointerup', end);
      addEventListener('pointercancel', end);
      return;
    }
    ev.preventDefault();
    const c = e.parentElement;
    let g = null,
      ox = 0,
      oy = 0;
    const mv = (m) => {
      if (!g) {
        if (Math.hypot(m.clientX - sx, m.clientY - sy) < 5) return;
        const r = e.getBoundingClientRect();
        ox = sx - r.left;
        oy = sy - r.top;
        g = e.cloneNode(true);
        g.classList.add('wl-ghost');
        g.querySelector('.wl-ctl')?.remove();
        Object.assign(g.style, { width: r.width + 'px', height: r.height + 'px' });
        document.body.appendChild(g);
        e.classList.add('wl-drag');
      }
      g.style.left = m.clientX - ox + 'px';
      g.style.top = m.clientY - oy + 'px';
      if (m.clientY < 70) scrollBy(0, -12);
      else if (m.clientY > innerHeight - 70) scrollBy(0, 12);
      const t = document.elementFromPoint(m.clientX, m.clientY)?.closest('.w');
      if (!t || t === e || t.parentElement !== c) return;
      const its = items(c),
        a = its.indexOf(e),
        b = its.indexOf(t);
      flip(c, () => {
        if (a < b) t.after(e);
        else t.before(e);
      });
    };
    const up = () => {
      removeEventListener('pointermove', mv);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      if (g) {
        const r = e.getBoundingClientRect();
        g.style.transition = 'left .18s,top .18s,transform .18s';
        g.style.left = r.left + 'px';
        g.style.top = r.top + 'px';
        g.style.transform = 'none';
        setTimeout(() => {
          g.remove();
          e.classList.remove('wl-drag');
        }, 180);
        if (c.isConnected) save(c);
      } else if (typeOf(e)?.cfg) configure(c, e);
    };
    addEventListener('pointermove', mv);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  }
  document.addEventListener(
    'click',
    (ev) => {
      if (suppress || (W.edit && ev.target.closest('.widgets>.w') && !ev.target.closest('.wl-ctl'))) {
        suppress = false;
        ev.preventDefault();
        ev.stopPropagation();
        return;
      }
      const w = ev.target.closest('.widgets>.w[data-href]');
      if (w && !W.edit && !ev.target.closest('a,button')) {
        location.hash = w.dataset.href;
      }
    },
    true,
  );
  document.addEventListener('contextmenu', (ev) => {
    if (ev.target.closest('.widgets>.w') && (W.edit || suppress)) ev.preventDefault();
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      const s = document.querySelector('.wl-sheet');
      if (s) s.remove();
      else if (W.edit) setEdit(false);
    }
  });
  document.addEventListener('pointerdown', (ev) => {
    if (W.edit && !ev.target.closest('.widgets,.wl-bar,.wl-sheet,.wl-done-fix')) setEdit(false);
  });
  addEventListener('hashchange', () => {
    document.querySelector('.wl-sheet')?.remove();
    W.edit && setEdit(false);
  });
  setInterval(() => {
    document.querySelectorAll('.widgets>.wx[data-type]').forEach((e) => {
      const t = typeOf(e);
      if (t?.tick || t?.hit) paint(e);
    });
  }, 1000);
  function scan() {
    document.querySelectorAll('.widgets').forEach(init);
  }
  let q = 0;
  new MutationObserver(() => {
    if (!q)
      q = requestAnimationFrame(() => {
        q = 0;
        scan();
      });
  }).observe(document.documentElement, { childList: true, subtree: true });
  scan();
})();
