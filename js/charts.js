/* ---------- charts ---------- */
function niceTicks(lo, hi, n) {
  const span = hi - lo || 1,
    step0 = span / n,
    mag = 10 ** Math.floor(Math.log10(step0)),
    step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n) || mag * 10;
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(r2(v));
  return out;
}
function candlesFromPts(pts, iv, maxN) {
  if (!pts.length) return [];
  const sp = [...pts].sort((a, b) => a.t - b.t);
  const last = bucketStart(Date.now(), iv),
    first = bucketStart(sp[0].t, iv);
  let i = 0,
    price = sp[0].v;
  const out = [];
  for (let b = first; b <= last; b = bucketNext(b, iv)) {
    const e = bucketNext(b, iv),
      o = price;
    let h = o,
      l = o,
      c = o;
    const mk = [];
    while (i < sp.length && sp[i].t < e) {
      const v = sp[i].v;
      h = Math.max(h, v);
      l = Math.min(l, v);
      c = v;
      if (sp[i].m !== undefined) mk.push(sp[i]);
      i++;
    }
    price = c;
    out.push({ t: b, o, h, l, c, mk });
  }
  return out.slice(-maxN);
}
/* every other price chart (index fund, league index, your price bubble) uses the same black candle style */
function drawChart(fig, obs = S.observers) {
  const svg = fig.querySelector('svg'),
    leg = fig.querySelector('.pc-leg'),
    all = JSON.parse(fig.dataset.pts || '[]'),
    name = fig.dataset.label || '';
  const draw = () => {
    const W = svg.clientWidth,
      H = svg.clientHeight;
    if (!W || !H) return;
    const iv = pcIv(),
      small = H < 220,
      R = small ? 52 : 62,
      L = 6,
      T = (fig.querySelector('.pc-iv') ? (small ? 36 : 40) : small ? 24 : 34) + (fig.querySelector('.pc-sty') ? 34 : 0),
      B = small ? 18 : 22;
    const sty = fig.querySelector('.pc-sty') ? cStyle() : 'candles',
      asPct = !!fig.querySelector('.pc-sty') && cOpt('pct');
    let C = candlesFromPts(all, iv, W < 520 ? 40 : small ? 60 : 100);
    const fmt = asPct
      ? (v) =>
          (v > 0 ? '+' : v < 0 ? '−' : '') +
          (isBig(v) ? abbr(Math.abs(v)) : Math.abs(v).toFixed(Math.abs(v) >= 100 ? 0 : 1)) +
          '%'
      : (v) => (isBig(v) ? abbr(v) : v >= 1000 ? Math.round(v).toLocaleString() : v.toFixed(2));
    if (asPct && C.length) {
      const b0 = C[0].o || 1,
        tv = (v) => (v / b0 - 1) * 100;
      C = C.map((c) => ({ ...c, o: tv(c.o), h: tv(c.h), l: tv(c.l), c: tv(c.c) }));
    }
    if (!C.length) {
      svg.innerHTML = '';
      if (leg) leg.innerHTML = '';
      return;
    }
    let lo = Math.min(...C.map((c) => c.l)),
      hi = Math.max(...C.map((c) => c.h));
    const pad = Math.max((hi - lo) * 0.1, Math.abs(hi) * 0.01, 0.5);
    lo = asPct ? lo - pad : Math.max(0, lo - pad);
    hi += pad;
    const n = C.length,
      slot = (W - R - L) / n,
      bw = Math.max(1, Math.min(14, slot * 0.68)),
      x = (i) => L + slot * (i + 0.5),
      y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - B - T - 4);
    const last = C[n - 1],
      lc = last.c >= last.o ? PC.up : PC.down,
      ticks = niceTicks(lo, hi, small ? 3 : 4),
      step = Math.max(1, Math.ceil(n / (W < 520 ? 3 : small ? 4 : 6)));
    let s = `<rect width="${W}" height="${H}" fill="#000"/>`;
    s += ticks
      .map(
        (v) =>
          `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${PC.grid}"/><text x="${W - R + 7}" y="${y(v) + 4}" font-size="11" fill="${PC.axis}">${fmt(v)}</text>`,
      )
      .join('');
    for (let i = 0; i < n; i += step) {
      const d = new Date(C[i].t);
      s +=
        `<line x1="${x(i)}" x2="${x(i)}" y1="${T - 6}" y2="${H - B}" stroke="${PC.grid}"/>` +
        (small
          ? ''
          : `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="${PC.axis}">${esc(iv === '1D' || d.getHours() === 0 ? d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }) : d.toLocaleTimeString('en-US', { hour: 'numeric' }))}</text>`);
    }
    s += `<line x1="${W - R}" x2="${W - R}" y1="0" y2="${H}" stroke="#ffffff1a"/>`;
    if (sty === 'line' || sty === 'area') {
      const d = C.map((c, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(c.c).toFixed(1)).join(''),
        up = last.c >= C[0].o,
        col = up ? PC.up : PC.down;
      if (sty === 'area') {
        const gid = 'ga' + Math.random().toString(36).slice(2, 8);
        s += `<defs><linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".35"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs><path d="${d}L${x(n - 1).toFixed(1)} ${H - B}L${x(0).toFixed(1)} ${H - B}Z" fill="url(#${gid})"/>`;
      }
      s += `<path d="${d}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round"/>`;
    } else if (sty === 'bars')
      s += C.map((c, i) => {
        const col = c.c >= c.o ? PC.up : PC.down,
          tw = Math.max(2, bw / 2);
        return `<line x1="${x(i)}" x2="${x(i)}" y1="${y(c.h)}" y2="${y(c.l)}" stroke="${col}" stroke-width="1.5"/><line x1="${x(i) - tw}" x2="${x(i)}" y1="${y(c.o)}" y2="${y(c.o)}" stroke="${col}" stroke-width="1.5"/><line x1="${x(i)}" x2="${x(i) + tw}" y1="${y(c.c)}" y2="${y(c.c)}" stroke="${col}" stroke-width="1.5"/>`;
      }).join('');
    else
      s += C.map((c, i) => {
        const col = c.c >= c.o ? PC.up : PC.down,
          top = y(Math.max(c.o, c.c)),
          bot = y(Math.min(c.o, c.c));
        return `<line x1="${x(i)}" x2="${x(i)}" y1="${y(c.h)}" y2="${y(c.l)}" stroke="${col}"/><rect x="${x(i) - bw / 2}" y="${top}" width="${bw}" height="${Math.max(2, bot - top)}" fill="${col}"/>`;
      }).join('');
    if (fig.querySelector('.pc-sty') && cOpt('ma') && n >= 5) {
      const m = sma(
        C.map((c) => c.c),
        5,
      );
      let d = '',
        on = false;
      m.forEach((v, i) => {
        if (v == null) return;
        d += (on ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1);
        on = true;
      });
      s += `<path d="${d}" fill="none" stroke="#f5c542" stroke-width="1.4"/><text x="${L + 4}" y="${H - B - 6}" font-size="10" fill="#f5c542">5-candle avg</text>`;
    }
    if (fig.querySelector('.pc-sty') && cOpt('hl') && n > 1) {
      let ih = 0,
        il = 0;
      C.forEach((c, i) => {
        if (c.h > C[ih].h) ih = i;
        if (c.l < C[il].l) il = i;
      });
      s += `<circle cx="${x(ih)}" cy="${y(C[ih].h)}" r="3" fill="${PC.up}"/><text x="${Math.min(x(ih) + 5, W - R - 60)}" y="${y(C[ih].h) - 5}" font-size="10" fill="${PC.up}">High ${fmt(C[ih].h)}</text><circle cx="${x(il)}" cy="${y(C[il].l)}" r="3" fill="${PC.down}"/><text x="${Math.min(x(il) + 5, W - R - 60)}" y="${y(C[il].l) + 13}" font-size="10" fill="${PC.down}">Low ${fmt(C[il].l)}</text>`;
    }
    s += `<line x1="${L}" x2="${W - R}" y1="${y(last.c)}" y2="${y(last.c)}" stroke="${lc}" stroke-dasharray="1 3"/><rect x="${W - R + 1}" y="${y(last.c) - 10}" width="${R - 2}" height="20" rx="2" fill="${lc}"/><text x="${W - R + 5}" y="${y(last.c) + 4}" font-size="11.5" font-weight="700" fill="#000">${fmt(last.c)}</text>`;
    s += `<g class="cx" opacity="0"><line class="cxv" y1="${T - 6}" y2="${H - B}" stroke="#9598a1" stroke-dasharray="4 4"/><line class="cxh" x1="${L}" x2="${W - R}" stroke="#9598a1" stroke-dasharray="4 4"/><rect class="cxr" x="${W - R + 1}" width="${R - 2}" height="20" rx="2" fill="#363a45"/><text class="cxt" x="${W - R + 5}" font-size="11.5" fill="#fff"></text></g>`;
    svg.innerHTML = s;
    const legend = (c, hover) => {
      if (!leg) return;
      const col = c.c >= c.o ? PC.up : PC.down,
        // in % mode the candles are already % changes from the first open, so compare the levels they stand for
        ch = asPct ? ((100 + c.c) / (100 + c.o) - 1) * 100 : c.o ? (c.c / c.o - 1) * 100 : 0;
      const when = hover
        ? ` · ${esc(iv === '1D' ? new Date(c.t).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }) : new Date(c.t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric' }))}`
        : '';
      leg.innerHTML = `<span><b>${esc(name)}</b> · ${iv}${when}</span><span>O <i style="color:${col}">${fmt(c.o)}</i> H <i style="color:${col}">${fmt(c.h)}</i> L <i style="color:${col}">${fmt(c.l)}</i> C <i style="color:${col}">${fmt(c.c)}</i> <i style="color:${col}">${ch >= 0 ? '+' : ''}${pnum(ch)}%</i></span>${
        hover && c.mk.length
          ? `<span class="pc-ev">${c.mk
              .slice(-2)
              .map((m) => esc(m.label || ''))
              .join(' · ')}</span>`
          : ''
      }`;
    };
    legend(last);
    const X = svg.querySelector('.cx');
    svg.onpointermove = (ev) => {
      const r = svg.getBoundingClientRect(),
        mx = ev.clientX - r.left,
        my = ev.clientY - r.top;
      if (mx > W - R || my > H - B || my < T - 6) {
        X.setAttribute('opacity', 0);
        legend(last);
        return;
      }
      const i = Math.max(0, Math.min(n - 1, Math.floor((mx - L) / slot))),
        v = lo + (1 - (my - T) / (H - B - T - 4)) * (hi - lo);
      X.setAttribute('opacity', 1);
      const xv = X.querySelector('.cxv');
      xv.setAttribute('x1', x(i));
      xv.setAttribute('x2', x(i));
      const xh = X.querySelector('.cxh');
      xh.setAttribute('y1', my);
      xh.setAttribute('y2', my);
      X.querySelector('.cxr').setAttribute('y', my - 10);
      const t = X.querySelector('.cxt');
      t.setAttribute('y', my + 4);
      t.textContent = fmt(v);
      legend(C[i], true);
    };
    svg.onpointerleave = () => {
      X.setAttribute('opacity', 0);
      legend(last);
    };
  };
  fig._draw = draw;
  const ro = new ResizeObserver(draw);
  ro.observe(svg);
  obs.push(ro);
}
const CSTYLES = [
  ['candles', 'Candles'],
  ['line', 'Line'],
  ['area', 'Area'],
  ['bars', 'Bars'],
];
const cStyle = () => {
  const v = S.ui.cStyle || store.get('ps-cstyle');
  return CSTYLES.some(([k]) => k === v) ? v : 'candles';
};
const cOpt = (k) => {
  const o = S.ui.cOpts || store.get('ps-copts') || {};
  return !!o[k];
};
function styleBar() {
  const st = cStyle();
  return (
    `<div class="pc-sty" role="group" aria-label="Chart style">${CSTYLES.map(([k, t]) => `<button type="button" data-cstyle="${k}" aria-pressed="${k === st}">${t}</button>`).join('')}<span class="sep"></span>` +
    [
      ['ma', 'Avg', '5-candle moving average'],
      ['pct', '%', 'Show % change instead of price'],
      ['hl', 'H/L', 'Mark the highest and lowest point'],
    ]
      .map(([k, t, d]) => `<button type="button" data-copt="${k}" aria-pressed="${cOpt(k)}" title="${d}">${t}</button>`)
      .join('') +
    `</div>`
  );
}
document.addEventListener(
  'click',
  (e) => {
    const b = e.target.closest('[data-cstyle],[data-copt]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    if (b.dataset.cstyle) {
      S.ui.cStyle = b.dataset.cstyle;
      store.set('ps-cstyle', S.ui.cStyle);
    } else {
      const o = { ...(S.ui.cOpts || store.get('ps-copts') || {}) };
      o[b.dataset.copt] = !o[b.dataset.copt];
      S.ui.cOpts = o;
      store.set('ps-copts', o);
    }
    for (const x of document.querySelectorAll('[data-cstyle]'))
      x.setAttribute('aria-pressed', x.dataset.cstyle === cStyle());
    for (const x of document.querySelectorAll('[data-copt]')) x.setAttribute('aria-pressed', cOpt(x.dataset.copt));
    for (const f of document.querySelectorAll('.fig[data-pts]')) f._draw?.();
  },
  true,
);
document.addEventListener('click', (e) => {
  const b = e.target.closest('.ranges button');
  if (!b) return;
  e.stopPropagation();
  S.ui.range = b.dataset.range;
  store.set('ps-range', S.ui.range);
  for (const x of document.querySelectorAll('.ranges button'))
    x.setAttribute('aria-pressed', x.dataset.range === S.ui.range);
  for (const f of document.querySelectorAll('.fig[data-pts]')) f._draw?.();
});
function mountCharts() {
  for (const f of document.querySelectorAll('.fig[data-pts]')) drawChart(f);
  pcMount();
}

/* ---------- PRO CHART (TradingView-style candles) ----------
   Built from price_events. Extras are league features, all off until the commissioner turns them on. */
const FEATURES = [
  ['volume', 'Volume', 'Shares traded under each candle.'],
  ['ma', 'Moving averages', '5- and 20-candle average price lines.'],
  ['bands', 'Bollinger bands', 'A band two standard deviations around the 20-candle average.'],
  ['vwap', 'VWAP', 'The average price people actually paid, weighted by shares.'],
  ['daylevels', 'Day high and low', "Dashed lines at today's highest and lowest price."],
  ['compare', 'Compare with the league', "Overlays the league average so you can see who's beating the market."],
  ['rsi', 'RSI', 'Momentum gauge from 0 to 100. Over 70 is running hot, under 30 is cold.'],
  ['shock', 'Move distribution', 'How big the up moves are next to the down moves, with averages and a verdict.'],
  ['stats', 'Stats strip', 'Day high and low, all-time high and low, volatility, average and biggest moves.'],
  ['ownership', 'Ownership breakdown', 'Who owns what share of each stock, as a bar.'],
  ['heatmap', 'Market heatmap', 'Every stock in the league as a tile coloured by its week.'],
];
const feat = (k) => !!(S.league?.chart_features || {})[k];
const PC = { up: '#00f08a', down: '#ff2e5b', grid: '#ffffff0d', axis: '#787b86', text: '#d1d4dc' };
const PC_IV = { '1H': 36e5, '4H': 144e5, '1D': 864e5 };
const pcIv = () => {
  const v = S.ui.pcIv || store.get('ps-pciv');
  return PC_IV[v] ? v : '4H';
};
// 4H candles line up with the local clock (00:00, 04:00, 08:00 ...), like the 1D candles already did. They used to
// line up with UTC, so in Alberta no 4H candle started at midnight and the axis never showed a date.
// (1H stays on absolute hours: the same thing in whole-hour time zones, and safe on the repeated DST hour.)
const bucketStart = (t, iv) => {
  const d = new Date(t);
  if (iv === '1D') return d.setHours(0, 0, 0, 0);
  if (iv !== '4H') return Math.floor(t / PC_IV[iv]) * PC_IV[iv];
  d.setMinutes(0, 0, 0);
  return d.setHours(d.getHours() - (d.getHours() % 4));
};
const bucketNext = (b, iv) => {
  if (iv === '1H') return b + PC_IV[iv];
  if (iv === '4H') return bucketStart(b + PC_IV[iv] * 1.5, iv); // 6 h on, then round down: right across DST changes
  const d = new Date(b);
  d.setDate(d.getDate() + 1);
  return d.getTime();
};

function pcCandles(pid, iv, maxN = 120) {
  const ev = evOf(pid).filter((e) => e.event !== 'study');
  if (!ev.length) return [];
  const last = bucketStart(Date.now(), iv),
    first = bucketStart(ev[0].t, iv);
  let i = 0,
    price = ev[0].old_price || ev[0].new_price || 100;
  const trades = (
    pid === IDX
      ? S.idxTrades || []
      : isLevPid(pid)
        ? (S.levTrades || []).filter((t) => t.fund_id === Number(pid.slice(4)))
        : S.trades.filter((t) => t.stock_id === pid)
  ).map((t) => ({ t: new Date(t.created_at).getTime(), sh: Number(t.shares), px: Number(t.price) }));
  const out = [];
  for (let b = first; b <= last; b = bucketNext(b, iv)) {
    const e = bucketNext(b, iv),
      o = price;
    let h = o,
      l = o,
      c = o;
    const moves = [];
    while (i < ev.length && ev[i].t < e) {
      const x = ev[i];
      h = Math.max(h, x.old_price || x.new_price, x.new_price);
      l = Math.min(l, x.old_price || x.new_price, x.new_price);
      c = x.new_price;
      if (/^(filing|correction)$/.test(x.event)) moves.push(x);
      i++;
    }
    price = c;
    const tr = trades.filter((t) => t.t >= b && t.t < e),
      vol = tr.reduce((a, t) => a + t.sh, 0),
      pv = tr.reduce((a, t) => a + t.sh * t.px, 0);
    out.push({ t: b, o, h, l, c, vol, pv, moves });
  }
  return out.slice(-maxN);
}
const sma = (arr, n) =>
  arr.map((_, i) => (i < n - 1 ? null : arr.slice(i - n + 1, i + 1).reduce((a, b) => a + b, 0) / n));
const stdev = (a) => {
  if (a.length < 2) return 0;
  const m = a.reduce((x, y) => x + y, 0) / a.length;
  return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1));
};
function rsi(closes, n = 14) {
  const out = closes.map(() => null);
  let g = 0,
    l = 0;
  for (let i = 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1],
      up = Math.max(d, 0),
      dn = Math.max(-d, 0);
    if (i <= n) {
      g += up;
      l += dn;
      if (i === n) {
        g /= n;
        l /= n;
        out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
      }
    } else {
      g = (g * (n - 1) + up) / n;
      l = (l * (n - 1) + dn) / n;
      out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
    }
  }
  return out;
}
function leagueAvgAt(t) {
  const ps = S.players;
  if (!ps.length) return null;
  let s = 0;
  for (const p of ps) {
    s += priceAt(p.id, t) ?? (S.events.some((e) => e.player_id === p.id && e.t <= t) ? p.price : 100);
  }
  return s / ps.length;
}
function moveStats(pid) {
  const mv = evOf(pid)
    .filter((e) => /^(filing|correction)$/.test(e.event))
    .map((e) => Number(e.move_pct))
    .filter((x) => Math.abs(x) > 0.004);
  const up = mv.filter((x) => x > 0),
    dn = mv.filter((x) => x < 0).map(Math.abs),
    avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  return {
    mv,
    up,
    dn,
    avgUp: avg(up),
    avgDn: avg(dn),
    maxUp: up.length ? Math.max(...up) : 0,
    maxDn: dn.length ? Math.max(...dn) : 0,
    sd: stdev(mv),
  };
}

function pcHTML(pid, label) {
  const iv = pcIv();
  return `<div class="pc" data-pc="${esc(pid)}" aria-label="${esc(label || 'Price chart')}">
    <div class="pc-leg" aria-live="off"></div>
    <div class="pc-iv" role="group" aria-label="Candle size">${Object.keys(PC_IV)
      .map((k) => `<button type="button" data-pciv="${k}" aria-pressed="${k === iv}">${k}</button>`)
      .join('')}</div>
    <svg role="img" aria-label="${esc(label || 'Price chart')}" style="height:${360 + (feat('rsi') ? 100 : 0) + (feat('shock') ? 190 : 0)}px"></svg>
    <div class="pc-tbl" hidden></div>
  </div>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-pciv]');
  if (!b) return;
  S.ui.pcIv = b.dataset.pciv;
  store.set('ps-pciv', S.ui.pcIv);
  for (const x of document.querySelectorAll('[data-pciv]'))
    x.setAttribute('aria-pressed', x.dataset.pciv === S.ui.pcIv);
  for (const f of document.querySelectorAll('.pc,.pcf')) f._draw?.();
});

function pcMount(obs = S.observers) {
  for (const f of document.querySelectorAll('.pc[data-pc]')) pcDraw(f, obs);
}
function pcDraw(box, obs) {
  const svg = box.querySelector('svg'),
    leg = box.querySelector('.pc-leg'),
    tbl = box.querySelector('.pc-tbl'),
    pid = box.dataset.pc,
    p = S.byId[pid] || (pid === IDX ? idxPseudo() : isLevPid(pid) ? levPseudoOf(pid) : null);
  const draw = () => {
    const W = svg.clientWidth;
    let H = svg.clientHeight;
    if (!W || !p) return;
    const iv = pcIv(),
      C = pcCandles(pid, iv, W < 520 ? 60 : 120),
      R = 62,
      L = 8,
      T = (feat('ma') || feat('vwap') || feat('compare') ? 58 : 40) + (W < 600 ? 30 : 0),
      mainH = 360 + (W < 600 ? 30 : 0),
      B = 24;
    const tot = mainH + (feat('rsi') ? 100 : 0) + (feat('shock') ? 190 : 0);
    if (svg.clientHeight !== tot) svg.style.height = tot + 'px';
    H = tot;
    const fmt = (v) => (isBig(v) ? abbr(v) : v >= 1000 ? Math.round(v).toLocaleString() : v.toFixed(2));
    if (!C.length) {
      svg.innerHTML = `<text x="${W / 2}" y="${mainH / 2}" text-anchor="middle" fill="${PC.axis}" font-size="13">No price history yet.</text>`;
      leg.innerHTML = `<b>${esc(p.ticker)}</b>`;
      return;
    }
    const closes = C.map((c) => c.c),
      ma5 = feat('ma') ? sma(closes, 5) : null,
      ma20 = feat('ma') || feat('bands') ? sma(closes, 20) : null;
    const bandU = feat('bands')
        ? closes.map((_, i) => (i < 19 ? null : ma20[i] + 2 * stdev(closes.slice(i - 19, i + 1))))
        : null,
      bandL = feat('bands')
        ? closes.map((_, i) => (i < 19 ? null : ma20[i] - 2 * stdev(closes.slice(i - 19, i + 1))))
        : null;
    let cv = 0,
      cp = 0;
    const vwap = feat('vwap')
      ? C.map((c) => {
          cv += c.vol;
          cp += c.pv;
          return cv ? cp / cv : null;
        })
      : null;
    const cmp = feat('compare')
      ? (() => {
          const raw = C.map((c) => leagueAvgAt(bucketNext(c.t, iv) - 1));
          const base = raw.find((x) => x);
          return base ? raw.map((x) => (x == null ? null : (x / base) * C[0].o)) : null;
        })()
      : null;
    const now0 = bucketStart(Date.now(), '1D'),
      today = evOf(pid).filter((e) => e.event !== 'study' && e.t >= now0);
    const dayH = today.length ? Math.max(...today.map((e) => Math.max(e.old_price || e.new_price, e.new_price))) : null,
      dayL = today.length ? Math.min(...today.map((e) => Math.min(e.old_price || e.new_price, e.new_price))) : null;
    const vals = [...C.flatMap((c) => [c.h, c.l])];
    for (const s of [ma5, ma20, bandU, bandL, vwap, cmp]) if (s) for (const v of s) if (v != null) vals.push(v);
    let lo = Math.min(...vals),
      hi = Math.max(...vals);
    const pad = Math.max((hi - lo) * 0.08, hi * 0.01, 0.5);
    lo = Math.max(0, lo - pad);
    hi += pad;
    const volH = feat('volume') ? Math.round((mainH - T - B) * 0.18) : 0,
      plotB = mainH - B,
      n = C.length,
      slot = (W - R - L) / n,
      bw = Math.max(1, Math.min(14, slot * 0.68));
    const x = (i) => L + slot * (i + 0.5),
      y = (v) => T + (1 - (v - lo) / (hi - lo)) * (plotB - T - 6);
    const ticks = niceTicks(lo, hi, 5),
      last = C[n - 1],
      lastUp = last.c >= last.o,
      lastCol = lastUp ? PC.up : PC.down;
    const line = (s, col, w = 1.4, dash = '') => {
      let d = '',
        on = false;
      s.forEach((v, i) => {
        if (v == null) {
          on = false;
          return;
        }
        d += (on ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1);
        on = true;
      });
      return d
        ? `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`
        : '';
    };
    const tl = [];
    const step = Math.max(1, Math.ceil(n / (W < 520 ? 4 : 7)));
    for (let i = 0; i < n; i += step) {
      const d = new Date(C[i].t);
      tl.push(
        `<text x="${x(i)}" y="${mainH - 7}" text-anchor="middle" font-size="11" fill="${PC.axis}">${iv === '1D' ? esc(d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })) : esc(d.getHours() === 0 ? d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }) : d.toLocaleTimeString('en-US', { hour: 'numeric' }))}</text>`,
      );
    }
    const vmax = Math.max(1, ...C.map((c) => c.vol));
    let s = `<rect x="0" y="0" width="${W}" height="${H}" fill="#000"/>`;
    s += ticks
      .map(
        (v) =>
          `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${PC.grid}"/><text x="${W - R + 8}" y="${y(v) + 4}" font-size="11" fill="${PC.axis}">${fmt(v)}</text>`,
      )
      .join('');
    for (let i = 0; i < n; i += step)
      s += `<line x1="${x(i)}" x2="${x(i)}" y1="${T - 10}" y2="${plotB}" stroke="${PC.grid}"/>`;
    s += `<line x1="${W - R}" x2="${W - R}" y1="0" y2="${H}" stroke="#ffffff1a"/>`;
    if (volH)
      s += C.map((c, i) =>
        c.vol
          ? `<rect x="${x(i) - bw / 2}" y="${plotB - (c.vol / vmax) * volH}" width="${bw}" height="${(c.vol / vmax) * volH}" fill="${c.c >= c.o ? PC.up : PC.down}" opacity=".35"/>`
          : '',
      ).join('');
    if (bandU) {
      let up = '',
        dn = '';
      C.forEach((_, i) => {
        if (bandU[i] == null) return;
        up += (up ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(bandU[i]).toFixed(1);
      });
      for (let i = n - 1; i >= 0; i--) {
        if (bandL[i] == null) continue;
        dn += 'L' + x(i).toFixed(1) + ' ' + y(bandL[i]).toFixed(1);
      }
      if (up)
        s +=
          `<path d="${up + dn}Z" fill="#2962ff" opacity=".08"/>` +
          line(bandU, '#2962ff', 1) +
          line(bandL, '#2962ff', 1);
    }
    if (cmp) s += line(cmp, '#b0b6c3', 1.3, '4 3');
    if (ma20 && feat('ma')) s += line(ma20, '#ab47bc', 1.4);
    if (ma5) s += line(ma5, '#f5c542', 1.4);
    if (vwap) s += line(vwap, '#ff9800', 1.4);
    s += C.map((c, i) => {
      const col = c.c >= c.o ? PC.up : PC.down,
        top = y(Math.max(c.o, c.c)),
        bot = y(Math.min(c.o, c.c));
      return (
        `<line x1="${x(i)}" x2="${x(i)}" y1="${y(c.h)}" y2="${y(c.l)}" stroke="${col}" stroke-width="1"/><rect x="${x(i) - bw / 2}" y="${top}" width="${bw}" height="${Math.max(2, bot - top)}" fill="${col}"/>` +
        (c.moves.length
          ? `<circle cx="${x(i)}" cy="${Math.min(plotB - 4, y(c.l) + 9)}" r="2.6" fill="${c.moves.reduce((a, m) => a + Number(m.move_pct), 0) >= 0 ? PC.up : PC.down}"/>`
          : '')
      );
    }).join('');
    if (feat('daylevels') && dayH != null) {
      s +=
        `<line x1="${L}" x2="${W - R}" y1="${y(dayH)}" y2="${y(dayH)}" stroke="${PC.up}" stroke-dasharray="2 3" opacity=".7"/><text x="${L + 4}" y="${y(dayH) - 4}" font-size="10" fill="${PC.up}">Day high ${fmt(dayH)}</text>` +
        `<line x1="${L}" x2="${W - R}" y1="${y(dayL)}" y2="${y(dayL)}" stroke="${PC.down}" stroke-dasharray="2 3" opacity=".7"/><text x="${L + 4}" y="${y(dayL) + 12}" font-size="10" fill="${PC.down}">Day low ${fmt(dayL)}</text>`;
    }
    s += `<line x1="${L}" x2="${W - R}" y1="${y(last.c)}" y2="${y(last.c)}" stroke="${lastCol}" stroke-dasharray="1 3"/><rect x="${W - R + 1}" y="${y(last.c) - 10}" width="${R - 2}" height="20" rx="2" fill="${lastCol}"/><text x="${W - R + 6}" y="${y(last.c) + 4}" font-size="11.5" font-weight="700" fill="#fff">${fmt(last.c)}</text>`;
    s += tl.join('');
    let yy = mainH;
    if (feat('rsi')) {
      const r = rsi(closes),
        ph = 100,
        py = (v) => yy + 8 + (1 - v / 100) * (ph - 16);
      s +=
        `<line x1="0" x2="${W}" y1="${yy}" y2="${yy}" stroke="#ffffff1f"/><text x="${L + 4}" y="${yy + 16}" font-size="11" fill="${PC.axis}">RSI 14</text>` +
        `<rect x="${L}" y="${py(70)}" width="${W - R - L}" height="${py(30) - py(70)}" fill="#7e57c2" opacity=".08"/>` +
        [70, 30]
          .map(
            (v) =>
              `<line x1="${L}" x2="${W - R}" y1="${py(v)}" y2="${py(v)}" stroke="${PC.axis}" stroke-dasharray="3 3" opacity=".6"/><text x="${W - R + 8}" y="${py(v) + 4}" font-size="11" fill="${PC.axis}">${v}</text>`,
          )
          .join('');
      let d = '',
        on = false;
      r.forEach((v, i) => {
        if (v == null) return;
        d += (on ? 'L' : 'M') + x(i).toFixed(1) + ' ' + py(v).toFixed(1);
        on = true;
      });
      s += d
        ? `<path d="${d}" fill="none" stroke="#7e57c2" stroke-width="1.5"/>`
        : `<text x="${(W - R) / 2}" y="${yy + ph / 2}" text-anchor="middle" font-size="11" fill="${PC.axis}">Needs 15 candles of history</text>`;
      yy += ph;
    }
    tbl.hidden = true;
    if (feat('shock')) {
      const ph = 190,
        M = moveStats(pid),
        cx = (W - R) / 2,
        base = yy + 118,
        span = Math.max(1, (W - R) / 2 - 24);
      s += `<line x1="0" x2="${W}" y1="${yy}" y2="${yy}" stroke="#ffffff1f"/><text x="${L + 4}" y="${yy + 16}" font-size="11" fill="${PC.axis}">Move distribution</text>`;
      if (M.mv.length < 2) {
        s += `<text x="${cx}" y="${yy + ph / 2}" text-anchor="middle" font-size="12" fill="${PC.axis}">Needs at least 2 filed grades that moved the price.</text>`;
      } else {
        const mx = Math.max(M.maxUp, M.maxDn, 1) * 1.15,
          bwid = Math.max(0.6, 1.06 * (M.sd || 1) * Math.pow(M.mv.length, -0.2)),
          K = 60;
        const dens = (a) =>
          Array.from({ length: K + 1 }, (_, k) => {
            const v = (k / K) * mx;
            return a.reduce((acc, m) => acc + Math.exp(-0.5 * ((v - m) / bwid) ** 2), 0);
          });
        const du = dens(M.up),
          dd = dens(M.dn),
          top = Math.max(...du, ...dd, 1e-9),
          hgt = 78;
        const path = (d, dir, scale, flip) => {
          let q = `M${cx} ${base}`;
          d.forEach((v, k) => {
            q += `L${(cx + ((dir * k) / K) * span).toFixed(1)} ${(base - (((flip ? -1 : 1) * v) / top) * hgt * scale).toFixed(1)}`;
          });
          return q + `L${cx + dir * span} ${base}Z`;
        };
        s += `<defs><linearGradient id="gU${esc(pid)}" x1="0" x2="1"><stop offset="0" stop-color="${PC.up}" stop-opacity=".15"/><stop offset="1" stop-color="${PC.up}" stop-opacity=".7"/></linearGradient><linearGradient id="gD${esc(pid)}" x1="1" x2="0"><stop offset="0" stop-color="#ec407a" stop-opacity=".15"/><stop offset="1" stop-color="#ec407a" stop-opacity=".7"/></linearGradient></defs>`;
        s += `<path d="${path(dd, -1, 1)}" fill="url(#gD${esc(pid)})" stroke="#ec407a" stroke-width="1.4"/><path d="${path(du, 1, 1)}" fill="url(#gU${esc(pid)})" stroke="${PC.up}" stroke-width="1.4"/>`;
        s += `<path d="${path(dd, -1, 0.38, true)}" fill="#ec407a" opacity=".18"/><path d="${path(du, 1, 0.38, true)}" fill="${PC.up}" opacity=".18"/>`;
        s += `<line x1="${L}" x2="${W - R}" y1="${base}" y2="${base}" stroke="#ffffff26"/><line x1="${cx}" x2="${cx}" y1="${yy + 26}" y2="${yy + ph - 8}" stroke="#ffffffb3"/>`;
        s += `<text x="${cx - span / 2}" y="${yy + 30}" text-anchor="middle" font-size="10" font-weight="700" fill="#ec407a" letter-spacing=".06em">DOWN MOVES</text><text x="${cx + span / 2}" y="${yy + 30}" text-anchor="middle" font-size="10" font-weight="700" fill="${PC.up}" letter-spacing=".06em">UP MOVES</text>`;
        s += `<text x="${cx - span}" y="${base + 14}" font-size="10" fill="${PC.axis}">${mx.toFixed(1)}%</text><text x="${cx + span}" y="${base + 14}" text-anchor="end" font-size="10" fill="${PC.axis}">${mx.toFixed(1)}%</text><text x="${cx}" y="${yy + 22}" text-anchor="middle" font-size="10" fill="${PC.axis}">0%</text>`;
        const heavier =
          M.avgUp && M.avgDn
            ? M.avgDn > M.avgUp
              ? `Drops ${(M.avgDn / M.avgUp).toFixed(1)}× bigger`
              : `Gains ${(M.avgUp / M.avgDn).toFixed(1)}× bigger`
            : M.up.length
              ? 'Only up moves'
              : 'Only down moves';
        tbl.hidden = false;
        tbl.innerHTML = `<table><tr><td style="color:${PC.up}">Up</td><td>${M.up.length} moves</td><td>Avg ${M.avgUp.toFixed(2)}%</td><td>Max ${M.maxUp.toFixed(2)}%</td></tr>
          <tr><td style="color:#ec407a">Down</td><td>${M.dn.length} moves</td><td>Avg ${M.avgDn.toFixed(2)}%</td><td>Max ${M.maxDn.toFixed(2)}%</td></tr>
          <tr><td>Verdict</td><td colspan="2" style="color:${M.avgDn > M.avgUp ? '#ec407a' : PC.up}">${heavier}</td><td>${M.mv.length} total</td></tr>
          <tr><td>Volatility</td><td colspan="3">σ ${M.sd.toFixed(2)}% per filing</td></tr></table>`;
      }
      yy += ph;
    }
    s += `<g id="pcX" opacity="0"><line id="pcXv" y1="${T - 10}" y2="${plotB}" stroke="#9598a1" stroke-dasharray="4 4"/><line id="pcXh" x1="${L}" x2="${W - R}" stroke="#9598a1" stroke-dasharray="4 4"/><rect id="pcXr" x="${W - R + 1}" width="${R - 2}" height="20" rx="2" fill="#363a45"/><text id="pcXt" x="${W - R + 6}" font-size="11.5" fill="#fff"></text><rect id="pcXbr" y="${mainH - 20}" height="18" rx="2" fill="#363a45"/><text id="pcXbt" y="${mainH - 7}" font-size="11" fill="#fff" text-anchor="middle"></text></g>`;
    svg.innerHTML = s;
    const legend = (c, hover) => {
      const up = c.c >= c.o,
        col = up ? PC.up : PC.down,
        ch = c.o ? (c.c / c.o - 1) * 100 : 0;
      const extra = [
        ma5 ? `<span style="color:#f5c542">MA5 ${ma5[C.indexOf(c)]?.toFixed(2) ?? '–'}</span>` : '',
        ma20 && feat('ma') ? `<span style="color:#ab47bc">MA20 ${ma20[C.indexOf(c)]?.toFixed(2) ?? '–'}</span>` : '',
        vwap ? `<span style="color:#ff9800">VWAP ${vwap[C.indexOf(c)]?.toFixed(2) ?? '–'}</span>` : '',
        cmp ? '<span style="color:#b0b6c3">-- League avg</span>' : '',
      ]
        .filter(Boolean)
        .join(' ');
      leg.innerHTML = `<span><b>${esc(p.ticker)}</b> · ${iv} · PeerShares</span><span>O <i style="color:${col}">${fmt(c.o)}</i> H <i style="color:${col}">${fmt(c.h)}</i> L <i style="color:${col}">${fmt(c.l)}</i> C <i style="color:${col}">${fmt(c.c)}</i> <i style="color:${col}">${ch >= 0 ? '+' : ''}${pnum(ch)}%</i>${feat('volume') ? ` Vol <i>${c.vol}</i>` : ''}</span>${extra ? `<span>${extra}</span>` : ''}${
        hover && c.moves.length
          ? `<span class="pc-ev">${c.moves
              .slice(-3)
              .map((m) => esc(eventLabel(m)))
              .join(' · ')}</span>`
          : ''
      }`;
    };
    legend(last);
    const X = svg.querySelector('#pcX');
    svg.onpointermove = (ev) => {
      const r = svg.getBoundingClientRect(),
        mx = ev.clientX - r.left,
        my = ev.clientY - r.top;
      if (mx > W - R || my > plotB) {
        X.setAttribute('opacity', 0);
        legend(last);
        return;
      }
      const i = Math.max(0, Math.min(n - 1, Math.floor((mx - L) / slot))),
        c = C[i],
        v = lo + (1 - (my - T) / (plotB - T - 6)) * (hi - lo);
      X.setAttribute('opacity', 1);
      X.querySelector('#pcXv').setAttribute('x1', x(i));
      X.querySelector('#pcXv').setAttribute('x2', x(i));
      X.querySelector('#pcXh').setAttribute('y1', my);
      X.querySelector('#pcXh').setAttribute('y2', my);
      X.querySelector('#pcXr').setAttribute('y', my - 10);
      const t = X.querySelector('#pcXt');
      t.setAttribute('y', my + 4);
      t.textContent = fmt(v);
      const lbl =
        iv === '1D'
          ? new Date(c.t).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' })
          : new Date(c.t).toLocaleString('en-US', {
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            });
      const bt = X.querySelector('#pcXbt'),
        bw2 = lbl.length * 6.4 + 12;
      bt.textContent = lbl;
      bt.setAttribute('x', Math.min(Math.max(x(i), bw2 / 2), W - R - bw2 / 2));
      const br = X.querySelector('#pcXbr');
      br.setAttribute('x', Math.min(Math.max(x(i), bw2 / 2), W - R - bw2 / 2) - bw2 / 2);
      br.setAttribute('width', bw2);
      legend(c, true);
    };
    svg.onpointerleave = () => {
      X.setAttribute('opacity', 0);
      legend(last);
    };
  };
  box._draw = draw;
  const ro = new ResizeObserver(draw);
  ro.observe(svg);
  obs.push(ro);
}

/* stats strip, ownership, heatmap (league features) */
function statsStrip(p, force) {
  if (!feat('stats') && !force) return '';
  const ev = evOf(p.id).filter((e) => e.event !== 'study'),
    now0 = bucketStart(Date.now(), '1D');
  const today = ev.filter((e) => e.t >= now0),
    prices = ev.flatMap((e) => [e.old_price || e.new_price, e.new_price]).filter(Boolean);
  const dH = today.length ? Math.max(...today.flatMap((e) => [e.old_price || e.new_price, e.new_price])) : p.price,
    dL = today.length ? Math.min(...today.flatMap((e) => [e.old_price || e.new_price, e.new_price])) : p.price;
  const M = moveStats(p.id),
    avg = M.mv.length ? M.mv.reduce((a, b) => a + b, 0) / M.mv.length : 0;
  const cell = (k, v, c = '') => `<div><span>${k}</span><b class="${c}">${v}</b></div>`;
  return `<div class="pc-stats">${cell('Day high', money(dH))}${cell('Day low', money(dL))}${cell('All-time high', money(prices.length ? Math.max(...prices) : p.price))}${cell('All-time low', money(prices.length ? Math.min(...prices) : p.price))}${cell('Volatility (σ)', M.mv.length > 1 ? M.sd.toFixed(2) + '%' : '–')}${cell('Average move', M.mv.length ? pctT(avg) : '–', cls(avg))}${cell('Biggest jump', M.maxUp ? '+' + pnum(M.maxUp) + '%' : '–', 'up')}${cell('Biggest drop', M.maxDn ? '−' + pnum(M.maxDn) + '%' : '–', M.maxDn ? 'down' : '')}${cell('Price moves', M.mv.length)}</div>`;
}
function ownershipHTML(p) {
  if (!feat('ownership')) return '';
  const hs = S.holdings.filter((h) => h.stock_id === p.id && h.shares > 0).sort((a, b) => b.shares - a.shares),
    tot = hs.reduce((a, h) => a + h.shares, 0);
  if (!tot) return `<section class="block"><h2>Ownership</h2><p class="muted">Nobody owns shares yet.</p></section>`;
  const top = hs.slice(0, 6),
    rest = tot - top.reduce((a, h) => a + h.shares, 0);
  const seg = (w, h, lbl) => `<span style="flex:${w};background:hsl(${h} 62% 50%)" title="${esc(lbl)}"></span>`;
  return `<section class="block"><h2>Ownership</h2><div class="panel"><div class="own-bar">${top
    .map((h) => {
      const o = S.byId[h.owner_id];
      return seg(h.shares, Number(o?.hue) || 0, `${o?.ticker || '?'} ${((h.shares / tot) * 100).toFixed(1)}%`);
    })
    .join('')}${rest ? seg(rest, 0, 'Others').replace('hsl(0 62% 50%)', 'var(--mute)') : ''}</div>
    <ul class="list" style="margin-top:10px">${top
      .map((h) => {
        const o = S.byId[h.owner_id];
        return `<li>${tk(o)}<span class="nm">${esc(o?.display_name || '')}${h.owner_id === p.id ? ' <span class="muted">(founder)</span>' : ''}</span><span class="num" style="margin-left:auto">${((h.shares / tot) * 100).toFixed(1)}%</span><span class="num muted">${h.shares} sh</span></li>`;
      })
      .join(
        '',
      )}${rest ? `<li><span class="muted">Everyone else</span><span class="num" style="margin-left:auto">${((rest / tot) * 100).toFixed(1)}%</span></li>` : ''}</ul>
    <p class="hint">Of the ${num(tot)} shares held by players who show their holdings.</p></div></section>`;
}
function heatmapHTML(hrefOf) {
  if (!feat('heatmap') || !S.players.length) return '';
  const tiles = [...S.players].map((p) => ({ p, c: change7(p) })).sort((a, b) => b.c - a.c);
  const col = (c) => {
    const a = Math.min(1, Math.abs(c) / 60);
    return c > 0.004
      ? `color-mix(in srgb,${PC.up} ${Math.round(25 + a * 65)}%,#000)`
      : c < -0.004
        ? `color-mix(in srgb,${PC.down} ${Math.round(25 + a * 65)}%,#000)`
        : '#26282e';
  };
  return `<section class="block"><h2>Heatmap</h2><div class="heat">${tiles.map(({ p, c }) => `<a href="${hrefOf(p)}" style="background:${col(c)}"><b>${esc(p.ticker)}</b><span>${pctT(c)}</span><small>${money(p.price)}</small></a>`).join('')}</div><p class="hint">Coloured by the last 7 days. Brighter means a bigger move.</p></section>`;
}
function featuresDialog(L) {
  const cur = L.chart_features || {};
  dialog({
    title: 'Chart and stats extras',
    ok: 'Save extras',
    body: `<p>Extra tools for everyone in ${esc(L.name)}. They're all off unless you turn them on. Each change is posted to the league.</p>${FEATURES.map(([k, t, d]) => swHTML('cf-' + k, !!cur[k], t, d)).join('')}
      <div class="set-row"><button type="button" class="btn small ghost" id="cfAll">Turn all on</button><button type="button" class="btn small ghost" id="cfNone">Turn all off</button></div>`,
    onOpen: () => {
      $('#cfAll').onclick = () => {
        for (const [k] of FEATURES) $('#cf-' + k).checked = true;
      };
      $('#cfNone').onclick = () => {
        for (const [k] of FEATURES) $('#cf-' + k).checked = false;
      };
    },
    onOk: async () => {
      const f = {};
      for (const [k] of FEATURES) f[k] = $('#cf-' + k).checked;
      const { error } = await sb.rpc('set_chart_features', { p_league: L.id, p_features: f });
      if (error) throw error;
      toast('Chart extras updated. Everyone in the league sees the change.', false, {
        title: 'Trading desk upgraded',
        scrawl: 'fancy.',
      });
      await loadAll();
      render();
    },
  });
}

function chartFig(pts, h = 320, label = 'Price chart', ranges = true) {
  const iv = pcIv(),
    nm = label.replace(/ (price history|price over time|over time|history)$/i, '');
  return `<div class="fig pcf${ranges ? ' sty' : ''}" style="height:${h + (ranges ? 58 : 0)}px" data-label="${esc(nm)}" data-pts='${esc(JSON.stringify(pts))}'><div class="pc-leg"></div>${ranges ? styleBar() : ''}${
    ranges
      ? `<div class="pc-iv" role="group" aria-label="Candle size">${Object.keys(PC_IV)
          .map((k) => `<button type="button" data-pciv="${k}" aria-pressed="${k === iv}">${k}</button>`)
          .join('')}</div>`
      : ''
  }<svg role="img" aria-label="${esc(label)}"></svg></div>`;
}
function spark(pid, c) {
  const s = seriesOf(pid).map((e) => e.new_price);
  if (s.length < 2) s.unshift(100);
  const lo = Math.min(...s),
    hi = Math.max(...s),
    n = s.length;
  const pts = s
    .map(
      (v, i) =>
        `${((i / (n - 1)) * 94 + 1).toFixed(1)},${(26 - (hi === lo ? 0.5 : (v - lo) / (hi - lo)) * 24).toFixed(1)}`,
    )
    .join(' ');
  return `<svg class="spark" viewBox="0 0 96 28" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="var(--${c})" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
}
const isMarketEv = (e) => e.event === 'tick' || e.event === 'noise' || e.event === 'trade'; // market moves: on charts, not in feeds
const divYield = (e) => `${Number(e.move_pct).toFixed(2)}% yield`;
function reportHTML(e) {
  return `<li><span>${e.event === 'correction' ? `<b>${esc(e.assignment || e.subject)}</b> <span class="muted">corrected after a vote or fix</span>` : e.event === 'filing' ? (e.assignment ? `<b>${esc(e.assignment)}</b>` : `<b>${esc(e.subject)}</b> ${esc(String(KIND[e.kind] || '').toLowerCase())}`) : e.event === 'baseline' ? `<b>${esc(e.subject)}</b> baseline set` : e.event === 'study' ? `Studied for ${Number(e.minutes)} minutes` : e.event === 'dividend' ? `<b>Dividend paid</b> <span class="muted">${divYield(e)}, price goes ex-dividend</span>` : 'Listed at P$100.00'}</span>${/^(filing|correction)$/.test(e.event) ? `<span class="pill ${cls(e.move_pct)}">${pct(e.move_pct)}</span><span class="num muted">${money(e.new_price)}</span>` : ''}<span class="when">${ago(e.created_at)}</span></li>`;
}
function eventLabel(e) {
  if (e.player_id === IDX || isLevPid(e.player_id)) return e.assignment || 'Index move';
  if (e.event === 'ipo') return 'Listed';
  if (e.event === 'tick') return 'Market move';
  if (e.event === 'noise') return `Market noise ${pctT(e.move_pct)}`;
  if (e.event === 'trade') return `Trading pressure ${pctT(e.move_pct)}`;
  if (e.event === 'dividend') return `Ex-dividend, ${divYield(e)}`;
  if (e.event === 'baseline') return `${e.subject} baseline set`;
  if (e.event === 'study') return `Studied ${e.minutes} min`;
  if (e.event === 'correction') return `${e.assignment || e.subject} correction ${pctT(e.move_pct)}`;
  return `${e.assignment || e.subject + ' ' + String(KIND[e.kind] || e.kind).toLowerCase()} ${pctT(e.move_pct)}`;
}
