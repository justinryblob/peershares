/* ---------- data ----------
   Each load is split into its queries (...Queries) and the code that turns their results into S (apply...), so the
   queries of a load can all start together, and a saved copy of the results can be replayed (instant start). */
const mineQueries = (uid) => [
  sb.from('players').select('*').eq('user_id', uid),
  sb.from('leagues').select('*'),
  sb.from('league_standings').select('*'),
  sb.from('join_requests').select('*').eq('user_id', uid),
  rpcNow('am_i_admin'),
  rpcNow('my_account'),
];
function applyMine(q) {
  const bad = q.slice(0, 3).find((r) => r.error);
  if (bad) throw bad.error;
  S.myRequests = q[3].data || [];
  S.isAdmin = q[4].data === true;
  S.account = q[5].data || S.account || null;
  S.mine = (q[0].data || [])
    .map((p) => ({ ...p, price: Number(p.price), cash: Number(p.cash) }))
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  S.leagues = {};
  for (const l of q[1].data || []) S.leagues[l.id] = l;
  const byL = {};
  for (const s of q[2].data || []) (byL[s.league_id] ||= []).push({ id: s.id, nw: Number(s.net_worth) });
  S.myStand = {};
  for (const p of S.mine) {
    const rows = (byL[p.league_id] || []).sort((a, b) => b.nw - a.nw);
    const i = rows.findIndex((r) => r.id === p.id);
    S.myStand[p.league_id] = { nw: rows[i]?.nw ?? p.cash, rank: i + 1, of: rows.length };
  }
  const saved = store.get('ps-active');
  if (!S.mine.some((p) => p.league_id === S.active))
    S.active = S.mine.some((p) => p.league_id === saved) ? saved : (S.mine[0]?.league_id ?? null);
}
async function loadMine() {
  applyMine(await Promise.all(mineQueries(S.uid)));
}
// The API returns at most 1000 rows per request no matter what .limit() says, so long histories are fetched in pages.
// (Without this the index fund and 3x fund froze once a league passed 1000 recorded moves.)
// The pages are requested together: as many as this history needed last time (remembered per league, key), at most
// 6 at once, then more while the last page comes back full. newestFirst: rows added while the pages load push the
// later pages down by a row or two, so a row can arrive twice; it is kept once.
async function pageAll(make, cap, key, newestFirst) {
  const seen = store.get('ps-rows') || {},
    known = seen[key];
  let n = Math.min(6, known == null ? 2 : Math.ceil((known + 1) / 1000)),
    out = [],
    from = 0,
    more = true;
  while (more && from < cap) {
    const batch = [];
    for (let k = 0; k < n && from < cap; k++, from += 1000)
      batch.push(make().range(from, Math.min(from + 999, cap - 1)));
    const rs = await Promise.all(batch);
    const bad = rs.find((r) => r.error);
    if (bad) return bad;
    for (const r of rs) {
      out = out.concat(r.data || []);
      if ((r.data || []).length < 1000) {
        more = false;
        break;
      }
    }
    n = 2;
  }
  if (newestFirst) {
    const ids = new Set();
    out = out.filter((r) => !ids.has(r.id) && ids.add(r.id));
  }
  // re-read before writing: the league's four histories finish at about the same time
  if (known !== out.length) store.set('ps-rows', { ...(store.get('ps-rows') || {}), [key]: out.length });
  return { data: out, error: null };
}
// who: { meId, commish } for this player in league L, or a promise of it (null: not in the league). Payouts and
// the commissioner-only lists wait for it; every other query starts at once.
const leagueQueries = (L, who) => {
  const w = Promise.resolve(who);
  return [
    sb.from('players').select('*').eq('league_id', L),
    sb.from('league_standings').select('*').eq('league_id', L),
    sb.from('holdings').select('*'),
    pageAll(
      () =>
        sb
          .from('price_events')
          .select('*')
          .eq('league_id', L)
          .not('event', 'in', '(tick,noise,trade)')
          .order('created_at', { ascending: false })
          .order('id', { ascending: false }),
      3000,
      L + ':events',
      true,
    ),
    sb.from('trades').select('*').eq('league_id', L).order('created_at', { ascending: false }).limit(300),
    w.then((x) =>
      x
        ? sb.from('payouts').select('*').eq('player_id', x.meId).order('created_at', { ascending: false }).limit(150)
        : { data: [] },
    ),
    w.then((x) =>
      x?.commish ? sb.from('join_requests').select('*').eq('league_id', L).order('created_at') : { data: [] },
    ),
    w.then((x) =>
      x?.commish
        ? sb.from('league_bans').select('*').eq('league_id', L).order('created_at', { ascending: false })
        : { data: [] },
    ),
    sb.from('league_log').select('*').eq('league_id', L).order('created_at', { ascending: false }).limit(10),
    pageAll(
      () =>
        sb
          .from('index_events')
          .select('factor,created_at,player_id')
          .eq('league_id', L)
          .order('created_at')
          .order('id'),
      20000,
      L + ':index',
    ),
    sb.from('index_holdings').select('*'),
    sb.from('index_trades').select('*').eq('league_id', L).order('created_at', { ascending: false }).limit(300),
    // the after-filing bounce: lots of small moves, so only the last 8 days, loaded apart from the real history
    pageAll(
      () =>
        sb
          .from('price_events')
          .select('id,player_id,league_id,event,old_price,new_price,move_pct,created_at,counted')
          .eq('league_id', L)
          .in('event', ['tick', 'noise', 'trade'])
          .gte('created_at', new Date(Date.now() - 8 * 864e5).toISOString())
          .order('created_at', { ascending: false })
          .order('id', { ascending: false }),
      6000,
      L + ':ticks',
      true,
    ),
    sb.from('lev_positions').select('*'),
    sb
      .from('lev_trades')
      .select('*')
      .eq('league_id', L)
      .not('fund_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(300),
    sb.from('lev_funds').select('*').eq('league_id', L).order('created_at'),
    pageAll(
      () =>
        sb
          .from('lev_events')
          .select('fund_id,old_price,new_price,created_at')
          .eq('league_id', L)
          .order('created_at')
          .order('id'),
      20000,
      L + ':lev',
    ),
    sb.from('bear_positions').select('*').eq('league_id', L).order('opened_at', { ascending: false }).limit(200),
    rpcNow('short_interest', { p_league: L }),
  ];
};
function applyLeague(q) {
  const bad = q.find((r) => r.error);
  if (bad) throw bad.error;
  // real moves + the last 8 days of bounce, newest first (merged here: q itself is kept as it came, for instant start)
  const events = [...(q[3].data || []), ...(q[12].data || [])].sort(
    (a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id,
  );
  S.players = q[0].data || [];
  S.byId = {};
  S.byTk = {};
  for (const p of S.players) {
    p.price = Number(p.price);
    p.cash = Number(p.cash);
    S.byId[p.id] = p;
    S.byTk[p.ticker] = p;
  }
  S.me = S.byId[S.me.id] || S.me;
  S.standings = {};
  for (const s of q[1].data || [])
    S.standings[s.id] = {
      cash: Number(s.cash),
      stock: Number(s.stock_value),
      nw: Number(s.net_worth),
      bear: Number(s.bear_value || 0),
    };
  S.holdings = (q[2].data || []).filter((h) => S.byId[h.owner_id]).map((h) => ({ ...h, cost: Number(h.cost) }));
  S.events = events.reverse().map((e) => ({
    ...e,
    assignment: asgTitle(e.assignment, e.subject),
    old_price: Number(e.old_price),
    new_price: Number(e.new_price),
    move_pct: Number(e.move_pct),
    t: new Date(e.created_at).getTime(),
  }));
  S.trades = (q[4].data || []).map((t) => ({ ...t, price: Number(t.price), total: Number(t.total) }));
  S.payouts = (q[5].data || []).map((p) => ({ ...p, amount: Number(p.amount) }));
  S.requests = q[6].data || [];
  S.bans = q[7].data || [];
  S.leagueLog = q[8].data || [];
  // index fund: level = 100 × product of every recorded move (same rule as the database)
  let lv = 100;
  S.idxSeries = [];
  for (const e of q[9].data || []) {
    lv *= Number(e.factor);
    S.idxSeries.push({ t: new Date(e.created_at).getTime(), v: r2(lv), pid: e.player_id });
  }
  if (!S.idxSeries.length) S.idxSeries = [{ t: new Date(S.league?.created_at || Date.now()).getTime(), v: 100 }];
  S.idxLevel = r2(lv);
  S.idxHold = (q[10].data || [])
    .filter((h) => S.byId[h.owner_id])
    .map((h) => ({ ...h, shares: Number(h.shares), cost: Number(h.cost) }));
  S.idxTrades = (q[11].data || []).map((t) => ({
    ...t,
    price: Number(t.price),
    total: Number(t.total),
    shares: Number(t.shares),
  }));
  // 3x fund: every index move since it was switched on, tripled (a single step can lose at most 95%), never below P$5 (same rule as the database)
  loadLev(q[15].data, q[16].data, q[13].data, q[14].data);
  loadBears(q[17]?.data, q[18]?.data);
}
async function loadLeague() {
  const L = S.active;
  S.league = S.leagues[L];
  S.me = S.mine.find((p) => p.league_id === L) || (H.on ? spectatorMe(L) : undefined);
  const q = H.on
    ? hostLeagueQ()
    : await Promise.all(leagueQueries(L, { meId: S.me.id, commish: S.league?.created_by === S.uid }));
  applyLeague(q);
  applyExtras(await leagueExtras(L), L);
}
function loadLev(funds, events, pos, trades) {
  // deleted_at comes with supabase/delete_lev_fund.sql: until it's there, funds can't be deleted (no button)
  S.levDelOn = (funds || []).some((f) => 'deleted_at' in f);
  S.levFunds = (funds || [])
    .filter((f) => !f.deleted_at)
    .map((f) => ({
      ...f,
      id: Number(f.id),
      mult: Number(f.mult),
      price: Number(f.price),
      t0: new Date(f.created_at).getTime(),
    }));
  S.levById = {};
  for (const f of S.levFunds) S.levById[f.id] = f;
  S.levEv = {};
  for (const e of events || []) {
    const k = Number(e.fund_id);
    (S.levEv[k] ||= []).push({ t: new Date(e.created_at).getTime(), o: Number(e.old_price), v: Number(e.new_price) });
  }
  S.levPos = (pos || [])
    .filter((h) => S.byId[h.owner_id] && S.levById[Number(h.fund_id)])
    .map((h) => ({ ...h, fund_id: Number(h.fund_id), shares: Number(h.shares), cost: Number(h.cost) }));
  S.levTrades = (trades || [])
    .filter((t) => t.fund_id != null && S.levById[Number(t.fund_id)])
    .map((t) => ({
      ...t,
      fund_id: Number(t.fund_id),
      price: Number(t.price),
      total: Number(t.total),
      shares: Number(t.shares),
    }));
}
const FUND_TK =
  '<span class="tk idx"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V10M10 19V5M16 19v-7M22 19H2"/></svg>INDEX</span>';
const fundName = (L) => `${L?.name || 'League'} index`;
const fundOn = () => S.league?.rule_index_fund !== false;
const myFund = () => S.idxHold.find((h) => h.owner_id === S.me?.id);
const REGS = [
  ['quiet_file', 'Quiet period after filing', 'No trading your own stock for 6 hours after filing a grade.'],
  [
    'quiet_buy',
    'Quiet period after buying yourself',
    'No filing or fixing grades for 6 hours after buying your own stock.',
  ],
  ['own_cap', 'Own-stock limit', 'Your own stock can be at most 25% of your net worth.'],
  [
    'lev_quiet',
    'Leveraged fund quiet period',
    'No trading leveraged funds or ETFs for 6 hours after filing, and no filing for 6 hours after buying one.',
  ],
];
const regPreset = (L) => presetOf(rulesOf(L)) || 'custom';
const regOn = (L, k) => {
  const pre = regPreset(L);
  if (pre === 'strict') return true;
  const v = L?.['reg_' + k];
  return v == null ? pre !== 'chaos' : !!v;
};
const levCap = () => Math.max(10, Math.floor(rulesOf(S.league).position_cap / 4));
const maxLev = (L) => ({ chaos: 999999, strict: 3 })[regPreset(L)] ?? 5;
const playersMayCreate = (L) => regPreset(L) === 'chaos' && L?.allow_player_funds === true;
const canCreateLev = (L) => !!S.me && regPreset(L) === 'chaos' && (playersMayCreate(L) || isCommish());
const fmtMult = (m) => {
  const n = Number(m);
  return isBig(n) ? abbr(n) : n >= 1000 ? Math.round(n).toLocaleString() : String(Math.round(n * 100) / 100);
};
const levChip = (f) => `<span class="tk idx" style="background:#ff9800;color:#000">${fmtMult(f.mult)}X</span>`;
const ONE_X = '<span class="tk idx">1X</span>';
const isLevPid = (pid) => typeof pid === 'string' && pid.startsWith('LEV:');
const levOfPid = (pid) => S.levById?.[Number(String(pid).slice(4))];
const myLevPos = (id) => (S.levPos || []).find((h) => h.owner_id === S.me?.id && h.fund_id === id);
/* ---------- BEAR POSITIONS: capped-loss bets that a stock falls (same rules as the database) ---------- */
function loadBears(rows, si) {
  S.bears = (rows || []).map((b) => ({
    ...b,
    id: Number(b.id),
    stake: Number(b.stake),
    open_price: Number(b.open_price),
    fee_per_day: Number(b.fee_per_day || 0),
    open_fee: Number(b.open_fee || 0),
    payout: b.payout == null ? null : Number(b.payout),
    close_price: b.close_price == null ? null : Number(b.close_price),
  }));
  S.shortInt = {};
  for (const x of si || [])
    S.shortInt[x.stock_id] = { stake: Number(x.bear_stake), pct: x.pct == null ? null : Number(x.pct) };
}
function hostShortInt(D) {
  const by = {},
    price = {},
    held = {};
  for (const p of D.players || []) price[p.id] = Number(p.price);
  for (const h of D.holdings || [])
    if (h.shares > 0) held[h.stock_id] = (held[h.stock_id] || 0) + h.shares * (price[h.stock_id] || 0);
  for (const b of D.bear_positions || [])
    if (b.status === 'open' && b.stock_id) by[b.stock_id] = (by[b.stock_id] || 0) + Number(b.stake);
  return Object.entries(by).map(([id, st]) => ({
    stock_id: id,
    bear_stake: st,
    pct: held[id] > 0 ? Math.round((st / held[id]) * 1000) / 10 : null,
  }));
}
const bearRules = (L) => {
  const pre = regPreset(L);
  if (pre === 'strict') return { on: false, tier: 'strict' };
  if (pre === 'chaos')
    return { on: L?.allow_bears !== false, tier: 'chaos', total: 1, stock: 1, maxOpen: null, feeDay: 0, days: null };
  return { on: L?.allow_bears === true, tier: 'fair', total: 0.15, stock: 0.1, maxOpen: 3, feeDay: 1, days: 7 };
};
const bearRulesText = (R) =>
  !R || R.tier === 'strict'
    ? 'Strict leagues never allow bear positions.'
    : R.tier === 'chaos'
      ? 'No limits: put up as much of your net worth as you like, with no daily fee and no expiry.'
      : `Up to ${Math.round(R.total * 100)}% of your net worth in bear positions, ${Math.round(R.stock * 100)}% against any one stock, ${R.maxOpen} open at a time. P$${R.feeDay} a day per position, and each one closes itself after ${R.days} days.`;
const bearDays = (b) => Math.max(0, Math.floor((Date.now() - new Date(b.opened_at)) / 864e5));
const bearVal = (b, price = S.byId[b.stock_id]?.price ?? b.open_price) =>
  r2(Math.max(0, Math.min(2 * b.stake, b.stake * (2 - price / b.open_price)) - b.fee_per_day * bearDays(b)));
const myBears = (stock) =>
  (S.bears || []).filter(
    (b) => b.owner_id === S.me?.id && b.status === 'open' && (stock == null || b.stock_id === stock),
  );
const BEAR_STATUS = {
  closed: 'closed',
  expired: 'expired after 7 days',
  stopped: 'stopped out at P$0',
  delisted: 'stock left the league',
  voided: 'profit voided by review',
};
const untilT = (d) => {
  const s = (new Date(d) - Date.now()) / 1000;
  if (s <= 60) return 'soon';
  if (s < 3600) return 'in ' + Math.ceil(s / 60) + 'm';
  if (s < 86400) return 'in ' + Math.floor(s / 3600) + 'h';
  return 'in ' + Math.floor(s / 86400) + 'd';
};
const bearLi = (b, withTk) => {
  const p = S.byId[b.stock_id],
    v = bearVal(b),
    pl = r2(v - b.stake);
  return `<li>${withTk && p ? `<a href="#stock-${esc(p.ticker)}" style="text-decoration:none">${tk(p)}</a>` : ''}<span class="grow">${money(b.stake)} from ${money(b.open_price)}<span class="muted"> · now ${money(p?.price ?? b.open_price)}${b.fee_per_day ? ` · P$${b.fee_per_day}/day` : ''}${b.expires_at ? ` · closes ${untilT(b.expires_at)}` : ''}</span></span><b class="pill ${pl >= 0 ? 'up' : 'down'}" title="${pl >= 0 ? '+' : '−'}${money(Math.abs(pl))}">${money(v)}</b><button type="button" class="btn small ghost" data-bclose="${b.id}">Close</button></li>`;
};
function bearPanelHTML(p, R, mine) {
  return `${
    R.on
      ? `<label for="bStake">Stake (P$)</label>
      <div style="display:flex;gap:8px"><input type="number" id="bStake" min="10" step="10" value="${S.ui.bStake || 100}" inputmode="decimal"><button type="button" class="btn ghost" id="bMax">Max</button></div>
      <div class="stat" style="margin:16px 0 4px"><div>Cost<b id="bCost">–</b></div><div>If ${esc(p.ticker)} drops 50%<b id="bWin" class="up">–</b></div></div>
      <p class="hint" id="bHint"></p>
      <button class="btn sell" id="bGo" style="width:100%;margin-top:10px">Open bear position</button>
      <p class="hint" style="margin-top:12px">You profit if ${esc(p.ticker)} falls: you get your stake back plus the same percentage it drops. If it rises you lose that percentage, and if it doubles the position closes at P$0. You can never lose more than your stake or win more than 2× it. ${esc(bearRulesText(R))} Nobody else can see who holds bear positions.</p>`
      : `<p class="hint">Bear positions are turned off in this league. You can still close the ones you have.</p>`
  }
      ${mine.length ? `<h3 style="margin-top:16px">Your bear positions on ${esc(p.ticker)}</h3><ul class="list">${mine.map((b) => bearLi(b)).join('')}</ul>` : ''}`;
}
function bindBear(p) {
  const R = bearRules(S.league),
    inp = $('#bStake'),
    go = $('#bGo');
  if (!inp || !go) return;
  const feePct = rulesOf(S.league).fee;
  const room = () => {
    const nw = S.standings[S.me.id]?.nw ?? S.me.cash,
      open = myBears(),
      tot = open.reduce((a, b) => a + b.stake, 0),
      on = open.filter((b) => b.stock_id === p.id).reduce((a, b) => a + b.stake, 0);
    return {
      total: r2(R.total * nw - tot),
      stock: r2(R.stock * nw - on),
      cash: Math.floor((S.me.cash / (1 + feePct / 100)) * 100) / 100,
      n: open.length,
    };
  };
  const upd = () => {
    const s = r2(Number(inp.value) || 0),
      fee = r2((s * feePct) / 100),
      rm = room();
    S.ui.bStake = s || 100;
    $('#bCost').textContent = money(s + fee);
    $('#bWin').textContent = money(s * 1.5);
    let ok = s >= 10,
      msg = '';
    if (!ok) msg = 'Put up at least P$10.';
    else if (R.maxOpen != null && rm.n >= R.maxOpen) {
      ok = false;
      msg = `This league allows ${R.maxOpen} open bear positions at a time. Close one first.`;
    } else if (s + fee > S.me.cash) {
      ok = false;
      msg = `You have ${money(S.me.cash)} cash.`;
    } else if (s > rm.total) {
      ok = false;
      msg = `Your bear positions can add up to ${Math.round(R.total * 100)}% of your net worth. You can put up ${money(Math.max(0, rm.total))} more.`;
    } else if (s > rm.stock) {
      ok = false;
      msg = `At most ${Math.round(R.stock * 100)}% of your net worth can go against one stock. You can put up ${money(Math.max(0, rm.stock))} more against ${p.ticker}.`;
    } else
      msg = `Locks in ${p.ticker} at ${money(p.price)}.${fee ? ` Fee ${money(fee)} (${feePct}%).` : ''} Cash after: ${money(S.me.cash - s - fee)}.`;
    const wait = myCooldownLeft();
    if (ok && wait > 0) {
      ok = false;
      msg = `Next trade in ${wait} s. This league allows one trade every ${rulesOf(S.league).cooldown} s.`;
      cooldownRetick(go, upd);
    }
    $('#bHint').textContent = msg;
    go.disabled = !ok;
  };
  inp.addEventListener('input', upd);
  $('#bMax').onclick = () => {
    const rm = room();
    inp.value = Math.max(10, Math.floor(Math.min(rm.total, rm.stock, rm.cash)));
    upd();
  };
  go.onclick = async () => {
    const s = r2(Number(inp.value));
    const { data, error } = await busy(go, 'Opening…', () => sb.rpc('open_bear', { p_stock: p.id, p_stake: s }));
    if (error) {
      toast(msgOf(error), true);
      upd();
      return;
    }
    toast(`${money(data.stake)} against ${p.ticker} from ${money(data.open_price)}`, false, {
      title: 'Bear position opened',
      scrawl: 'bearish.',
    });
    await loadAll();
    render();
  };
  upd();
}
function bindBearClose() {
  for (const b of document.querySelectorAll('[data-bclose]'))
    b.onclick = async () => {
      const id = Number(b.dataset.bclose);
      const { data, error } = await busy(b, '…', () => sb.rpc('close_bear', { p_id: id }));
      if (error) {
        toast(msgOf(error), true);
        return;
      }
      const pl = r2(Number(data.payout) - Number(data.stake));
      toast(
        `Paid out ${money(data.payout)} (${pl >= 0 ? '+' : '−'}${money(Math.abs(pl))} on a ${money(data.stake)} stake)`,
        false,
        { title: 'Bear position closed', scrawl: pl >= 0 ? 'called it.' : 'lesson learned.' },
      );
      await loadAll();
      render();
    };
}
function levPtsOf(id) {
  const f = S.levById[id];
  if (!f) return [];
  const ev = S.levEv[id] || [],
    out = [{ t: f.t0, v: 100, label: 'Listed at P$100' }];
  for (const e of ev) {
    const m = (e.v / e.o - 1) * 100;
    out.push({ t: e.t, v: e.v, label: `${f.name} ${pctT(m)}`, m });
  }
  if (!ev.length && Math.abs(f.price - 100) > 0.005) out.push({ t: Date.now(), v: f.price, label: f.name });
  return out;
}
function levChangeOf(id) {
  const pts = levPtsOf(id),
    f = S.levById[id],
    cut = Date.now() - 7 * 864e5;
  let base = pts[0]?.v ?? 100;
  for (const p of pts) {
    if (p.t > cut) break;
    base = p.v;
  }
  return ((f?.price ?? 100) / base - 1) * 100;
}
function levSpark(id, c) {
  const s = levPtsOf(id).map((p) => p.v);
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
const levWhat = (f) =>
  f.kind === 'stock'
    ? S.byId[f.stock_id]
      ? `${S.byId[f.stock_id].ticker}`
      : 'a stock that left the league'
    : 'the index';
function fundChange7() {
  const cut = Date.now() - 7 * 864e5;
  let base = S.idxSeries[0]?.v ?? 100;
  for (const p of S.idxSeries) {
    if (p.t > cut) break;
    base = p.v;
  }
  return (S.idxLevel / base - 1) * 100;
}
function fundPts() {
  let prev = null;
  return S.idxSeries.map((p) => {
    const who = S.byId[p.pid],
      m = prev == null ? 0 : (p.v / prev - 1) * 100;
    prev = p.v;
    return {
      t: p.t,
      v: p.v,
      label: who ? `${who.ticker} moved the fund ${pctT(m)}` : p.pid ? 'A player who left' : 'Fund opened',
      m: p.pid ? m : undefined,
    };
  });
}
const personalQueries = (uid) => [
  sb.from('grade_entries').select('*').order('created_at', { ascending: false }).limit(300),
  sb.from('subject_baselines').select('*').order('subject'),
  sb.from('study_sessions').select('*').order('started_at', { ascending: false }).limit(40),
  sb.from('assignments').select('*').order('created_at', { ascending: false }).limit(400),
  sb.from('assignment_petitions').select('*').order('created_at', { ascending: false }).limit(200),
  sb.from('petition_votes').select('petition_id,yes').eq('user_id', uid),
  rpcNow('my_subjects'),
  sb.from('account_subjects').select('user_id,subject'),
];
async function loadPersonal() {
  applyPersonal(H.on ? hostPersonalQ() : await Promise.all(personalQueries(S.uid)));
}
function applyPersonal(q) {
  const bad = q.find((r) => r.error);
  if (bad) throw bad.error;
  S.subj = q[6].data || { subjects: [], suggested: [] };
  S.mateSubjects = {};
  for (const r of q[7].data || []) (S.mateSubjects[r.user_id] ||= []).push(r.subject);
  S.petitions = (q[4].data || []).map((p) => ({
    ...p,
    new_out_of: p.new_out_of == null ? null : Number(p.new_out_of),
  }));
  S.myVotes = {};
  for (const v of q[5].data || []) S.myVotes[v.petition_id] = v.yes;
  S.grades = (q[0].data || []).map((g) => ({
    ...g,
    score: Number(g.score),
    move_pct: Number(g.move_pct),
    label: asgTitle(g.title, g.subject),
  }));
  S.baselines = (q[1].data || []).map((b) => ({ ...b, ema: Number(b.ema) }));
  S.sessions = (q[2].data || []).map((s) => ({ ...s, reward: s.reward == null ? null : Number(s.reward) }));
  S.assignments = (q[3].data || []).map((a) => ({
    ...a,
    out_of: Number(a.out_of),
    title: asgTitle(a.name, a.subject),
  }));
  for (const v of S.petitions) {
    const a = S.assignments.find((x) => x.id === v.assignment_id);
    if (a) v.assignment_name = asgTitle(v.assignment_name, a.subject);
  }
}
// Loads run one at a time: a realtime reload still in flight when the player switches league
// (or two quick reloads) could otherwise finish last and leave the old league's data on screen.
// A load that never settles (a hung request) only holds the next one up for 15 s.
let loadQueue = Promise.resolve();
function loadAll() {
  const prev = Promise.race([loadQueue, new Promise((r) => setTimeout(r, 15000))]);
  const run = prev.then(loadAllNow);
  loadQueue = run.catch(() => {});
  return run;
}
async function loadAllNow() {
  if (H.on) {
    // the admin view feeds personal and league data from its own snapshot: keep the step-by-step order
    await loadMine();
    await loadPersonal();
    if (S.active) {
      store.set('ps-active', S.active);
      await loadLeague();
    } else {
      S.me = null;
      S.league = null;
    }
    return;
  }
  // One round instead of three: the player's leagues, their personal data and the league they had open last time all
  // load together. (The league's payouts and commissioner-only lists still wait for the player list, which says
  // who the player is there.) If the open league turns out to be a different one, its queries start then.
  // this tab's league first: another tab on another league rewrites the saved ps-active
  const uid = S.uid,
    guess = S.active ?? store.get('ps-active');
  const mineP = Promise.all(mineQueries(uid)),
    personalP = Promise.all(personalQueries(uid));
  const whoIn = (qm, L) => {
    const me = (qm[0].data || []).find((p) => p.league_id === L);
    return me ? { meId: me.id, commish: (qm[1].data || []).find((l) => l.id === L)?.created_by === uid } : null;
  };
  const early = guess
    ? Promise.all(
        leagueQueries(
          guess,
          mineP.then((qm) => whoIn(qm, guess)),
        ),
      )
    : null;
  const extrasEarly = guess ? leagueExtras(guess) : null;
  const [qm, qp] = await Promise.all([mineP, personalP]);
  applyMine(qm);
  applyPersonal(qp);
  let ql = null,
    qx = null;
  if (S.active) {
    store.set('ps-active', S.active);
    S.league = S.leagues[S.active];
    S.me = S.mine.find((p) => p.league_id === S.active);
    const same = S.active === guess;
    [ql, qx] = await Promise.all([
      same ? early : Promise.all(leagueQueries(S.active, { meId: S.me.id, commish: S.league?.created_by === uid })),
      same ? extrasEarly : leagueExtras(S.active),
    ]);
  }
  if (ql) {
    applyLeague(ql);
    applyExtras(qx, S.active);
  } else {
    S.me = null;
    S.league = null;
  }
  // only a load that fully worked is saved (applying it again is safe: it only turns number strings into numbers)
  snapSave({ uid, qm, qp, L: S.active, ql });
}
/* Extras: league data for features whose database functions are added by an .sql file the owner may not have run
   yet (supabase/earnings_calendar.sql, supabase/limit_orders.sql). They load with the league but are not part of
   the saved copy (no SNAP_V bump), and a missing function only turns its feature off (S.calOn, S.limOn). Any other
   error keeps what was there before. */
const leagueExtras = (L) =>
  H.on
    ? Promise.resolve(null)
    : Promise.all([rpcNow('league_calendar', { p_league: L }), rpcNow('my_limit_orders', { p_league: L })]).catch(
        () => null,
      );
const fnMissing = (e) =>
  !!e && (e.code === 'PGRST202' || e.code === '42883' || /could not find the function/i.test(e.message || ''));
function applyExtras(q, L) {
  if (S.extrasFor !== L) [S.cal, S.lims] = [[], []]; // never show another league's dates or orders
  S.extrasFor = L;
  if (!q) {
    if (H.on) S.calOn = S.limOn = false;
    return;
  }
  const [cal, lim] = q;
  if (!cal.error) [S.cal, S.calOn] = [cal.data || [], true];
  else if (fnMissing(cal.error)) [S.cal, S.calOn] = [[], false];
  if (!lim.error)
    [S.lims, S.limOn] = [
      (lim.data || []).map((o) => ({
        ...o,
        limit_price: Number(o.limit_price),
        fill_price: o.fill_price == null ? null : Number(o.fill_price),
      })),
      true,
    ];
  else if (fnMissing(lim.error)) [S.lims, S.limOn] = [[], false];
  limNotify();
}
// Replays a saved load (instant start). False if it no longer fits (a different league would open now).
function applySnapshot(s) {
  applyMine(s.qm);
  if ((S.active ?? null) !== (s.L ?? null)) {
    S.active = null;
    return false;
  }
  applyPersonal(s.qp);
  if (S.active) {
    S.league = S.leagues[S.active];
    S.me = S.mine.find((p) => p.league_id === S.active);
    applyLeague(s.ql);
  } else {
    S.me = null;
    S.league = null;
  }
  return true;
}
const evs = () => S.events.filter((e) => e.event !== 'study');
const seriesOf = (pid) => evs().filter((e) => e.player_id === pid);
function priceAt(pid, t) {
  let p = null;
  for (const e of S.events) {
    if (e.t > t) break;
    if (e.player_id === pid) p = e.new_price;
  }
  return p;
}
function change7(p) {
  const base = priceAt(p.id, Date.now() - 7 * 864e5) ?? 100;
  return (p.price / base - 1) * 100;
}
/* the league index / index fund treated like a stock, so it gets the same pro chart and stats */
const IDX = '__IDX';
function leagueIdxPts() {
  const cur = {},
    out = [];
  let prev = null;
  for (const e of evs()) {
    cur[e.player_id] = e.new_price;
    const vals = Object.values(cur),
      v = r2(vals.reduce((a, b) => a + b, 0) / vals.length),
      who = S.byId[e.player_id];
    const m = prev == null ? undefined : (v / prev - 1) * 100;
    if (prev != null && Math.abs(v - prev) < 0.005) {
      continue;
    }
    out.push({
      t: e.t,
      v,
      label: prev == null ? 'Index opened' : `${who?.ticker || 'A player'} moved the index ${pctT(m)}`,
      m,
    });
    prev = v;
  }
  if (!out.length) out.push({ t: Date.now(), v: 100, label: 'Index opened' });
  return out;
}
const idxPts = () => (typeof H !== 'undefined' && H.on ? leagueIdxPts() : fundPts());
function idxPseudo() {
  const pts = idxPts(),
    last = pts[pts.length - 1]?.v ?? 100,
    hostIdx = typeof H !== 'undefined' && H.on;
  return {
    id: IDX,
    ticker: hostIdx ? 'INDEX' : 'FUND',
    display_name: hostIdx ? 'League index' : fundName(S.league) + ' fund',
    price: last,
  };
}
function levPseudoOf(pid) {
  const f = levOfPid(pid);
  return {
    id: pid,
    ticker: f ? fmtMult(f.mult) + 'X' : 'LEV',
    display_name: f?.name || 'Leveraged fund',
    price: f?.price ?? 100,
  };
}
function evOf(pid) {
  if (pid !== IDX && !isLevPid(pid)) return S.events.filter((e) => e.player_id === pid);
  const pts = isLevPid(pid) ? levPtsOf(Number(pid.slice(4))) : idxPts();
  return pts.map((p, i) => ({
    t: p.t,
    player_id: pid,
    event: i === 0 ? 'ipo' : 'filing',
    old_price: i ? pts[i - 1].v : p.v,
    new_price: p.v,
    move_pct: p.m ?? 0,
    assignment: p.label,
  }));
}
function idxChange7() {
  const pts = idxPts(),
    cut = Date.now() - 7 * 864e5;
  let base = pts[0]?.v ?? 100;
  for (const p of pts) {
    if (p.t > cut) break;
    base = p.v;
  }
  return ((pts[pts.length - 1]?.v ?? 100) / base - 1) * 100;
}
const holding = (owner, stock) => S.holdings.find((h) => h.owner_id === owner && h.stock_id === stock);
