/* ---------- NET WORTH HISTORY (admin market view only) ----------
   On a player's page in #host: their net worth over time, with a numbered sticker on each big rise or fall that
   names the exact event behind it (a trade, a filing on a stock they hold, a dividend, an index or 3X fund move,
   a bear position, a payout, a cheat-correction top-up...). The list under the chart repeats the stickers, and
   "Every change" has the full ledger.
   Data comes from host_nw_history (supabase/networth_history.sql), which only site admins can call. Until that
   function exists the section stays hidden. The browser replays the ledger in time order, the same way the
   database values a player (league_standings): cash + shares × price + index fund + 3X funds + bear positions. */
const NWH = { by: {}, missing: false, busy: {} };
const nwhRange = () => store.get('ps-nwh-range') || 'All';
const NWH_RANGES = { '1W': 7 * 864e5, '1M': 30 * 864e5, All: Infinity };
const nwhMoney = (n) => (n < 0 ? '−' : '') + money(Math.abs(n));
const nwhSigned = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + money(Math.abs(n));

function nwhSection(p) {
  if (NWH.missing) return '';
  return `<section class="block nwh" id="nwh" data-pid="${esc(p.id)}"><h2>Net worth over time</h2>
    <div class="nwh-body"><p class="muted">Loading ${esc(p.display_name)}'s history…</p></div></section>`;
}

/* replay the ledger: one entry per change, oldest first */
function nwhReplay(R) {
  const T = (d) => new Date(d).getTime(),
    stock = {};
  for (const s of R.stocks || []) stock[s.id] = s;
  for (const p of S.players || []) stock[p.id] ||= p;
  const fund = {};
  for (const f of R.lev_funds || []) fund[f.id] = f;
  const tkOf = (id) => stock[id]?.ticker || 'a removed stock',
    items = [];
  const add = (t, ord, k, x) => items.push({ t: T(t), ord, k, ...x });
  add(R.created_at, 0, 'start', {});
  for (const e of R.events || []) add(e.created_at, 1, 'ev', { e });
  for (const x of R.price_sets || []) add(x.created_at, 1, 'pset', { x });
  for (const x of R.index_events || []) add(x.created_at, 2, 'idx', { x });
  for (const x of R.lev_events || []) add(x.created_at, 2, 'lev', { x });
  for (const x of R.trades || []) add(x.created_at, 3, 'trade', { x });
  for (const x of R.index_trades || []) add(x.created_at, 3, 'itrade', { x });
  for (const x of R.lev_trades || []) add(x.created_at, 3, 'ltrade', { x });
  for (const x of R.bears || []) {
    add(x.opened_at, 3, 'bopen', { x });
    if (x.status !== 'open' && x.closed_at) add(x.closed_at, 4, 'bclose', { x });
  }
  for (const x of R.payouts || []) add(x.created_at, 4, 'pay', { x });
  for (const x of R.comps || []) add(x.created_at, 4, 'comp', { x });
  items.sort((a, b) => a.t - b.t || a.ord - b.ord);

  const price = {},
    sh = {},
    lp = {},
    lsh = {},
    bears = {};
  let cash = 0,
    ish = 0,
    lvl = Number(R.index_base) || 100;
  const bearV = (b, t) => {
    const p = price[b.stock_id] ?? b.open_price,
      days = Math.max(0, Math.floor((t - T(b.opened_at)) / 864e5));
    return Math.max(0, Math.min(2 * b.stake, b.stake * (2 - p / b.open_price)) - b.fee_per_day * days);
  };
  const worth = (t) => {
    let v = cash + ish * lvl;
    for (const id in sh) if (sh[id]) v += sh[id] * (price[id] ?? 100);
    for (const id in lsh) if (lsh[id]) v += lsh[id] * (lp[id] || 0);
    for (const id in bears) v += bearV(bears[id], t);
    return v;
  };
  const out = [];
  let prev = null,
    drift = null;
  const push = (it, label, kind, extra = {}) => {
    const nw = worth(it.t),
      d = prev == null ? 0 : nw - prev;
    prev = nw;
    if (kind === 'drift') {
      if (Math.abs(d) < 0.005) return;
      if (!drift) out.push((drift = { t: it.t, t0: it.t, d: 0, nw, kind, n: 0, src: {} }));
      drift.t = it.t;
      drift.d += d;
      drift.nw = nw;
      drift.n++;
      drift.src[label] = (drift.src[label] || 0) + d;
      return;
    }
    drift = null;
    out.push({ t: it.t, d, nw, kind, label, ...extra });
  };
  for (const it of items) {
    const x = it.x;
    if (it.k === 'start') {
      cash = Number(R.start_cash) || 0;
      sh[R.player] = Number(R.start_shares) || 0;
      price[R.player] = 100;
      push(it, `Joined the league with ${money(cash)} and ${sh[R.player]} shares of their own stock`, 'start');
    } else if (it.k === 'ev') {
      const e = it.e,
        id = e.player_id,
        held = sh[id] || 0,
        bet = Object.values(bears).some((b) => b.stock_id === id);
      price[id] = Number(e.new_price);
      if (!held && !bet) continue;
      const t = tkOf(id),
        own = id === R.player ? ' (their own stock)' : '',
        mv = pctT(Number(e.move_pct) || (Number(e.old_price) ? (e.new_price / e.old_price - 1) * 100 : 0));
      const what =
        e.event === 'filing'
          ? `${t}${own} filed ${e.assignment || `${e.subject || ''} ${String(KIND[e.kind] || e.kind || '').toLowerCase()}`.trim()}, ${mv}`
          : e.event === 'correction'
            ? `${t}${own}: ${e.assignment || e.subject || 'a grade'} was corrected, ${mv}`
            : e.event === 'dividend'
              ? `${t}${own} went ex-dividend (price drops by the payout)`
              : e.event === 'ipo'
                ? `${t} listed`
                : null;
      if (what) push(it, what, e.event === 'dividend' ? 'div' : 'move', { tk: id, held, bet });
      else
        push(
          it,
          `${t}${own} ${e.event === 'trade' ? 'trading pressure' : e.event === 'noise' ? 'market noise' : 'market moves'}`,
          'drift',
        );
    } else if (it.k === 'pset') {
      price[x.stock_id] = Number(x.price_after);
      if (sh[x.stock_id])
        push(
          it,
          `${tkOf(x.stock_id)}'s price was reset by a cheat correction (${money(x.price_before)} → ${money(x.price_after)})`,
          'move',
          { tk: x.stock_id },
        );
    } else if (it.k === 'idx') {
      lvl *= Number(x.factor) || 1;
      if (ish) push(it, `League index (driven by ${tkOf(x.player_id)})`, 'drift');
    } else if (it.k === 'lev') {
      lp[x.fund_id] = Number(x.new_price);
      if (lsh[x.fund_id]) push(it, `${fund[x.fund_id]?.name || '3X fund'} (driven by ${tkOf(x.cause)})`, 'drift');
    } else if (it.k === 'trade') {
      const n = Number(x.shares),
        id = x.stock_id;
      if (price[id] == null) price[id] = Number(x.price);
      if (x.side === 'buy') {
        cash -= Number(x.total);
        sh[id] = (sh[id] || 0) + n;
      } else {
        cash += Number(x.total);
        sh[id] = (sh[id] || 0) - n;
      }
      push(
        it,
        `${x.side === 'buy' ? 'Bought' : 'Sold'} ${n} ${tkOf(id)} @ ${money(x.price)}${Number(x.fee) ? `, fee ${money(x.fee)}` : ''}`,
        'trade',
        { tk: id },
      );
    } else if (it.k === 'itrade') {
      const n = Number(x.shares);
      cash += x.side === 'buy' ? -Number(x.total) : Number(x.total);
      ish += x.side === 'buy' ? n : -n;
      push(
        it,
        `${x.side === 'buy' ? 'Bought' : 'Sold'} ${n} of the league index fund @ ${money(x.price)}${Number(x.fee) ? `, fee ${money(x.fee)}` : ''}`,
        'trade',
      );
    } else if (it.k === 'ltrade') {
      const n = Number(x.shares);
      if (lp[x.fund_id] == null) lp[x.fund_id] = Number(x.price);
      cash += x.side === 'buy' ? -Number(x.total) : Number(x.total);
      lsh[x.fund_id] = (lsh[x.fund_id] || 0) + (x.side === 'buy' ? n : -n);
      push(
        it,
        `${x.side === 'buy' ? 'Bought' : 'Sold'} ${n} ${fund[x.fund_id]?.name || '3X fund'} @ ${money(x.price)}${Number(x.fee) ? `, fee ${money(x.fee)}` : ''}`,
        'trade',
      );
    } else if (it.k === 'bopen') {
      const b = {
        ...x,
        stake: Number(x.stake),
        open_price: Number(x.open_price),
        fee_per_day: Number(x.fee_per_day) || 0,
      };
      cash -= b.stake + (Number(x.open_fee) || 0);
      if (price[b.stock_id] == null) price[b.stock_id] = b.open_price;
      bears[x.id] = b;
      push(
        it,
        `Opened a ${money(b.stake)} bear position against ${tkOf(b.stock_id)}${Number(x.open_fee) ? `, fee ${money(x.open_fee)}` : ''}`,
        'bear',
        { tk: b.stock_id },
      );
    } else if (it.k === 'bclose') {
      delete bears[x.id];
      cash += Number(x.payout) || 0;
      push(
        it,
        `Bear position against ${tkOf(x.stock_id)} closed (${x.status}), paid out ${money(x.payout || 0)}`,
        'bear',
        { tk: x.stock_id },
      );
    } else if (it.k === 'pay') {
      const a = Number(x.amount) || 0;
      cash += a;
      // a buyout pays for shares of a stock that was removed; those shares (and their trades) are gone from the records
      push(
        it,
        x.reason === 'dividend'
          ? `Dividend from ${tkOf(x.stock_id)}: ${money(a)}`
          : x.reason === 'honesty'
            ? `Honesty bonus for filing: ${money(a)}`
            : x.reason === 'study'
              ? `Study reward: ${money(a)}`
              : x.reason === 'buyout'
                ? `Bought out of a removed stock: ${money(a)}`
                : `${initcap(x.reason || 'Payout')}: ${money(a)}`,
        'pay',
        { tk: x.stock_id },
      );
    } else if (it.k === 'comp') {
      cash += Number(x.cash) || 0;
      push(it, `Top-up after a cheat correction: ${money(x.cash)}`, 'pay');
    }
  }
  // the live figure is the truth: anything the records can't explain shows up as its own step, never hidden
  const live = R.now ? Number(R.now.net_worth) : null;
  if (live != null && prev != null && Math.abs(live - prev) >= 0.5) {
    out.push({
      t: Date.now(),
      d: live - prev,
      nw: live,
      kind: 'gap',
      label:
        "Changes the records don't explain (an admin edit, a removed stock's trades, or a bear position's daily fee)",
    });
    prev = live;
  }
  for (const o of out)
    if (o.kind === 'drift') {
      const src = Object.entries(o.src).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
      o.label =
        `Market moves (${o.n} small move${o.n === 1 ? '' : 's'}): ` +
        src
          .slice(0, 3)
          .map(([k, v]) => `${k} ${nwhSigned(v)}`)
          .join(', ') +
        (src.length > 3 ? ` and ${src.length - 3} more` : '');
    }
  return { rows: out, now: live ?? prev ?? 0 };
}

/* the numbered stickers: the biggest rises and falls in the range, at most a dozen or so */
function nwhPick(rows, max) {
  const moves = rows.filter((r) => r.kind !== 'start' && Math.abs(r.d) >= 0.01);
  const top = [...moves].sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, max);
  const biggest = Math.abs(top[0]?.d || 0);
  return top.filter((r) => Math.abs(r.d) >= biggest * 0.02).sort((a, b) => a.t - b.t);
}

function nwhRender(box, pid) {
  const H0 = NWH.by[pid];
  if (!H0) return;
  const body = box.querySelector('.nwh-body');
  if (H0.err) {
    body.innerHTML = `<p class="muted">${esc(H0.err)}</p>`;
    return;
  }
  const all = H0.rows,
    rg = nwhRange(),
    from = rg === 'All' ? -Infinity : Date.now() - NWH_RANGES[rg];
  let rows = all.filter((r) => r.t >= from);
  const before = all.filter((r) => r.t < from).pop();
  if (before)
    rows = [{ ...before, t: from, d: 0, kind: 'start', label: `Net worth at the start of this range` }, ...rows];
  const wide = box.clientWidth >= 560,
    picks = nwhPick(rows, wide ? 12 : 7);
  picks.forEach((r, i) => (r.no = i + 1));
  for (const r of rows) if (!picks.includes(r)) delete r.no;
  const first = rows[0]?.nw ?? 0,
    ch = H0.now - first,
    chp = first ? (ch / Math.abs(first)) * 100 : 0;
  const li = (r) =>
    `<li data-nwhrow="${r.no}"><span class="nwh-no ${r.d >= 0 ? 'nwh-up' : 'nwh-dn'}" aria-hidden="true">${r.d >= 0 ? '▲' : '▼'}${r.no}</span><span class="grow">${esc(r.label)}<br><span class="muted nwh-when">${esc(nwhWhen(r))} · net worth after ${esc(nwhMoney(r.nw))}</span></span><span class="pill ${cls(r.d)}">${esc(nwhSigned(r.d))}</span></li>`;
  const ledger = all
    .filter((r) => r.kind !== 'start' || r === all[0])
    .slice(-400)
    .reverse();
  body.innerHTML = `<div class="nwh-top"><div class="stat"><div>Now<b>${esc(nwhMoney(H0.now))}</b></div><div>${rg === 'All' ? 'Since joining' : 'In the last ' + (rg === '1W' ? 'week' : 'month')}<b class="${cls(chp)}">${pct(chp)}</b></div><div>Change<b class="${cls(ch)}">${esc(nwhSigned(ch))}</b></div></div>
    <div class="nwh-rg" role="group" aria-label="Time range">${Object.keys(NWH_RANGES)
      .map((k) => `<button type="button" data-nwhrg="${k}" aria-pressed="${k === rg}">${k}</button>`)
      .join('')}</div></div>
    <div class="fig nwh-fig"><div class="nwh-tip" aria-live="polite"></div><svg role="img" aria-label="${esc(`Net worth over time, ${picks.length} biggest moves marked`)}"></svg></div>
    <p class="hint">Each numbered sticker points at the exact moment a big rise (▲) or fall (▼) happened. Hover, tap or tab to one to see what caused it.</p>
    ${picks.length ? `<h3 style="margin-top:14px">What moved it</h3><ul class="list nwh-list">${picks.map(li).join('')}</ul>` : '<p class="muted">No changes in this range.</p>'}
    <details class="nwh-all"><summary>Every change (${ledger.length}${all.length > 400 ? ' most recent' : ''})</summary><div class="scroll"><table>
      <thead><tr><th>When</th><th>What happened</th><th class="n">Change</th><th class="n">Net worth after</th></tr></thead><tbody>${ledger
        .map(
          (r) =>
            `<tr><td data-sort="${r.t}">${esc(nwhWhen(r))}</td><td>${esc(r.label)}</td><td class="n ${cls(r.d)}" data-sort="${r.d}">${esc(nwhSigned(r.d))}</td><td class="n" data-sort="${r.nw}">${esc(nwhMoney(r.nw))}</td></tr>`,
        )
        .join('')}</tbody></table></div></details>`;
  for (const b of body.querySelectorAll('[data-nwhrg]'))
    b.onclick = () => {
      store.set('ps-nwh-range', b.dataset.nwhrg);
      nwhRender(box, pid);
    };
  const fig = body.querySelector('.nwh-fig');
  const draw = () => nwhDraw(fig, rows, picks);
  const ro = new ResizeObserver(draw);
  ro.observe(fig);
  S.observers.push(ro);
  for (const l of body.querySelectorAll('[data-nwhrow]')) {
    l.onmouseenter = () => nwhFocus(fig, l.dataset.nwhrow);
    l.onclick = () => nwhFocus(fig, l.dataset.nwhrow, true);
  }
}
const nwhWhen = (r) =>
  new Date(r.t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

// a step line: flat until each change, then straight up or down to the new value
function nwhStep(pts, x, y, xEnd) {
  let d = `M${x(pts[0].t).toFixed(1)} ${y(pts[0].v).toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) d += `H${x(pts[i].t).toFixed(1)}V${y(pts[i].v).toFixed(1)}`;
  return d + `H${xEnd.toFixed(1)}`;
}
function nwhDraw(fig, rows, picks) {
  const svg = fig.querySelector('svg'),
    W = svg.clientWidth,
    Hh = svg.clientHeight;
  if (!W || !Hh || !rows.length) return;
  const small = W < 520,
    L = 8,
    R = small ? 58 : 70,
    T = 44,
    B = 24;
  const t0 = rows[0].t,
    t1 = Math.max(Date.now(), rows[rows.length - 1].t + 1);
  const vals = rows.map((r) => r.nw);
  let lo = Math.min(...vals),
    hi = Math.max(...vals);
  const pad = Math.max((hi - lo) * 0.18, Math.abs(hi) * 0.02, 1);
  lo -= pad;
  hi += pad;
  const x = (t) => L + ((t - t0) / (t1 - t0 || 1)) * (W - L - R),
    y = (v) => T + (1 - (v - lo) / (hi - lo)) * (Hh - T - B);
  const fmt = (v) => (isBig(v) ? abbr(v) : Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : v.toFixed(2));
  let s = `<rect width="${W}" height="${Hh}" fill="#000"/>`;
  for (const v of niceTicks(lo, hi, small ? 3 : 4))
    s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${PC.grid}"/><text x="${W - R + 7}" y="${y(v) + 4}" font-size="11" fill="${PC.axis}">${fmt(v)}</text>`;
  const nT = small ? 3 : 5;
  for (let i = 0; i <= nT; i++) {
    const t = t0 + ((t1 - t0) * i) / nT;
    s += `<text x="${Math.min(W - R - 24, Math.max(L + 24, x(t)))}" y="${Hh - 6}" text-anchor="middle" font-size="11" fill="${PC.axis}">${esc(new Date(t).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }))}</text>`;
  }
  const pts = rows.map((r) => ({ t: r.t, v: r.nw }));
  const line = nwhStep(pts, x, y, x(t1)),
    up = rows[rows.length - 1].nw >= rows[0].nw,
    col = up ? PC.up : PC.down;
  s += `<path d="${line}L${x(t1).toFixed(1)} ${Hh - B}L${x(t0).toFixed(1)} ${Hh - B}Z" fill="${col}" fill-opacity=".08"/><path d="${line}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round"/>`;
  const last = rows[rows.length - 1].nw;
  s += `<rect x="${W - R + 1}" y="${y(last) - 10}" width="${R - 2}" height="20" rx="2" fill="${col}"/><text x="${W - R + 5}" y="${y(last) + 4}" font-size="11.5" font-weight="700" fill="#000">${fmt(last)}</text>`;
  // stickers: above the line for a rise, below for a fall, nudged apart so neighbours don't cover each other
  const placed = [];
  for (const r of picks) {
    const px = x(r.t),
      py = y(r.nw),
      upm = r.d >= 0,
      c = upm ? PC.up : PC.down,
      w = 14 + String(r.no).length * 7;
    // a rise sits above the line and a fall below it; when that side is full or off the chart, try the other side
    let best = null;
    for (const side of [upm, !upm])
      for (let dy = 22; dy <= 76 && !best; dy += 18) {
        const sy = side ? py - dy : py + dy;
        if (sy < T - 26 || sy > Hh - B - 10) continue;
        if (placed.some((p) => Math.abs(p.x - px) < w + 2 && Math.abs(p.sy - sy) < 17)) continue;
        best = sy;
      }
    const sy = best ?? Math.max(T - 26, Math.min(Hh - B - 10, upm ? py - 22 : py + 22));
    placed.push({ x: px, sy });
    const bx = Math.max(L, Math.min(W - R - w, px - w / 2));
    s += `<g class="nwh-mk" data-nwhmk="${r.no}" tabindex="0" role="button" aria-label="${esc(`${r.no}: ${upm ? 'rise' : 'fall'} of ${nwhSigned(r.d)}. ${r.label}`)}">
      <line x1="${px}" x2="${px}" y1="${py}" y2="${sy < py ? sy + 8 : sy - 8}" stroke="${c}" stroke-width="1"/>
      <circle cx="${px}" cy="${py}" r="3" fill="${c}" stroke="#000"/>
      <rect x="${bx}" y="${sy - 8}" width="${w}" height="16" rx="8" fill="${c}"/>
      <text x="${bx + w / 2}" y="${sy + 4}" text-anchor="middle" font-size="10.5" font-weight="800" fill="#000">${upm ? '▲' : '▼'}${r.no}</text></g>`;
  }
  svg.innerHTML = s;
  const tip = fig.querySelector('.nwh-tip');
  fig._picks = picks;
  for (const g of svg.querySelectorAll('[data-nwhmk]')) {
    const show = () => nwhFocus(fig, g.dataset.nwhmk);
    g.onpointerenter = show;
    g.onfocus = show;
    g.onclick = () => nwhFocus(fig, g.dataset.nwhmk, true);
    g.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        nwhFocus(fig, g.dataset.nwhmk, true);
      }
    };
  }
  tip.innerHTML = `<b>Net worth</b> <span>${esc(nwhMoney(last))}</span>`;
}
function nwhFocus(fig, no, jump) {
  const r = (fig._picks || []).find((x) => String(x.no) === String(no));
  if (!r) return;
  fig.querySelector('.nwh-tip').innerHTML =
    `<b>${r.d >= 0 ? '▲' : '▼'}${r.no} ${esc(nwhSigned(r.d))}</b> <span>${esc(r.label)}</span> <span class="nwh-tipw">${esc(nwhWhen(r))} · now ${esc(nwhMoney(r.nw))}</span>`;
  for (const g of fig.querySelectorAll('[data-nwhmk]')) g.classList.toggle('on', g.dataset.nwhmk === String(no));
  const box = fig.closest('.nwh');
  for (const l of box.querySelectorAll('[data-nwhrow]')) l.classList.toggle('on', l.dataset.nwhrow === String(no));
  if (jump) {
    const l = box.querySelector(`[data-nwhrow="${no}"]`);
    l?.scrollIntoView({
      block: 'nearest',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }
}

/* called after the admin player page renders; the 30 s auto-refresh re-renders, so a load is reused for 2 minutes */
async function nwhMount(ticker) {
  const box = $('#nwh'),
    p = S.byTk[ticker];
  if (!box || !p || !H.on) return;
  const pid = p.id,
    have = NWH.by[pid];
  if (have && Date.now() - have.at < 120000) return nwhRender(box, pid);
  if (have) nwhRender(box, pid);
  if (NWH.busy[pid]) return;
  NWH.busy[pid] = true;
  try {
    const { data, error } = await sb.rpc('host_nw_history', { p_player: pid });
    if (error) {
      if (fnMissing(error)) {
        NWH.missing = true;
        $('#nwh')?.remove();
        return;
      }
      NWH.by[pid] = { at: Date.now(), err: "Couldn't load the history: " + msgOf(error) };
    } else NWH.by[pid] = { at: Date.now(), ...nwhReplay(data) };
  } catch (e) {
    NWH.by[pid] = { at: Date.now(), err: "Couldn't load the history: " + msgOf(e) };
  } finally {
    NWH.busy[pid] = false;
  }
  const b = $('#nwh');
  if (b && b.dataset.pid === String(pid)) nwhRender(b, pid);
}
