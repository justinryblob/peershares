/* ---------- MARKET ---------- */
function viewMarket() {
  const ps = [...S.players].map((p) => ({ p, c: change7(p) }));
  const cur = {};
  const idx = [];
  for (const e of evs()) {
    cur[e.player_id] = e.new_price;
    const vals = Object.values(cur);
    idx.push({ t: e.t, v: r2(vals.reduce((a, b) => a + b, 0) / vals.length), label: 'League index' });
  }
  const movers = [...ps].sort((a, b) => b.c - a.c);
  const top = movers[0];
  const title =
    ps.length < 2
      ? 'The floor is open. Bring in some traders.'
      : !top || Math.abs(top.c) < 0.01
        ? 'Quiet in the pit. The first good grade moves the market.'
        : top.c > 0
          ? `${esc(top.p.display_name)} leads the pit this week, ${pct(top.c)}`
          : `Red across the board. Time to buy low?`;
  const rows = [...ps]
    .sort((a, b) => b.p.price - a.p.price)
    .map(({ p, c }) => {
      const h = holding(S.me.id, p.id);
      return `<tr class="click ${p.id === S.me.id ? 'me' : ''}" data-go="#stock-${esc(p.ticker)}" tabindex="0">
      <td><div class="who">${tk(p)}<span class="nm">${esc(p.display_name)}</span>${p.id === S.me.id ? '<span class="note hide-s">you!</span>' : ''}</div></td>
      <td class="hide-s">${spark(p.id, cls(c) === 'flat' ? 'mute' : cls(c))}</td>
      <td class="n price">${money(p.price)}</td><td class="n ${cls(c)}">${pct(c)}</td>
      <td class="n hide-s">${h ? h.shares : '–'}</td>${S.isAdmin ? `<td class="n" data-sort="${Number(S.standings[p.id]?.nw ?? p.cash) || 0}">${money(S.standings[p.id]?.nw ?? p.cash)}</td>` : ''}</tr>`;
    })
    .join('');
  const st = S.myStand[S.active] || {},
    mine = S.standings[S.me.id] || { nw: st.nw, cash: S.me.cash, stock: 0 },
    nw = mine.nw,
    ret = (nw / startNW(S.league) - 1) * 100;
  const ranked = [...S.players].map((p) => ({ p, nw: S.standings[p.id]?.nw ?? p.cash })).sort((a, b) => b.nw - a.nw),
    ri = ranked.findIndex((r) => r.p.id === S.me.id);
  const chase =
    ri > 0
      ? `<div class="s">Next up: ${tk(ranked[ri - 1].p)} <span class="muted">${money(ranked[ri - 1].nw - nw)} ahead</span> <span class="note sm">${ri === 1 ? 'take the crown!' : "chase 'em!"}</span></div>`
      : ri === 0 && ranked.length > 1
        ? `<div class="s">Leading ${tk(ranked[1].p)} <span class="muted">by ${money(nw - ranked[1].nw)}</span> <span class="note sm">top dog.</span></div>`
        : '';
  return `<div class="head"><h1>${title}</h1></div>
  <div class="widgets" data-wl="dash">
    <div class="w"><h3>Your net worth</h3><div class="v">${money(nw)}</div><div class="s ${cls(ret)}">${pct(ret)} since you listed</div>
      <div class="s muted" style="margin-top:12px">${money(mine.cash)} cash<br>${money(mine.stock)} in stocks</div></div>
    <div class="w"><h3>Your rank</h3><div class="v">${st.rank ? ord(st.rank) : '–'} <span class="muted" style="font-size:16px;font-weight:600;letter-spacing:0">of ${st.of || ps.length}</span></div>${chase}
      <a class="btn small" href="#league" style="margin-top:12px">Standings</a></div>
    ${
      ps.length < 2
        ? `<div class="w wide"><h3>Bring in your friends</h3><div class="v" style="letter-spacing:.06em">${esc(S.league?.code)}</div><div class="s muted">Friends open All leagues and enter this code.</div><button class="btn primary small" data-copy style="margin-top:10px">Copy invite code</button></div>`
        : ''
    }
    ${
      ps.length
        ? (() => {
            const lead = ranked[0],
              topPx = [...ps].sort((a, b) => b.p.price - a.p.price)[0];
            const tg = movers.filter((x) => x.c > 0.004).slice(0, 4);
            const gr = (arr, empty) =>
              arr.length
                ? `<div class="gg" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:6px">${arr.map(({ p, c }) => `<a href="#stock-${esc(p.ticker)}" style="text-decoration:none;color:inherit;display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:6px 8px;border:1px solid var(--line,#26272b);border-radius:10px;min-width:0">${tk(p)}<span class="pill ${cls(c)}">${pct(c)}</span></a>`).join('')}</div>`
                : `<p class="hint">${empty}</p>`;
            const lret = (lead.nw / startNW(S.league) - 1) * 100;
            return `<div class="w wide"><h3>Leading by net worth</h3><div class="v" style="white-space:normal;overflow-wrap:anywhere">${money(lead.nw)}</div><div class="s">${tk(lead.p)} <span class="muted">${esc(lead.p.display_name)}</span></div><div class="s ${cls(lret)}">${pct(lret)} total return</div></div>
    <div class="w wide gain"><h3>Top gainers <span class="muted" style="font-weight:500">· 7 days</span></h3>${gr(tg, 'No gainers this week.')}</div>
    <div class="w wide"><h3>Leading by stock price</h3><div class="v" style="white-space:normal;overflow-wrap:anywhere">${money(topPx.p.price)}</div><div class="s">${tk(topPx.p)} <span class="muted">${esc(topPx.p.display_name)}</span></div><div class="s ${cls(topPx.c)}">${pct(topPx.c)} this week</div></div>`;
          })()
        : ''
    }
    <div class="w full" data-wid="fund"><h3 style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${FUND_TK} ${esc(fundName(S.league))} fund ${fundOn() ? '' : '<span class="tag off">Closed to new buys</span>'}</h3>
      <div style="display:flex;gap:14px;align-items:baseline;flex-wrap:wrap"><div class="v">${money(S.idxLevel)}</div><div class="s ${cls(fundChange7())}">${pct(fundChange7())} this week</div>
      <span class="s muted" style="margin-left:auto">${myFund() ? `You own ${myFund().shares}` : 'Bet on the whole league at once'}</span><a class="btn small ${fundOn() ? 'primary' : ''}" href="#fund">${myFund() || !fundOn() ? 'Open the fund' : 'Buy the index'}</a></div>
      ${chartFig(fundPts(), 170, 'Index fund price over time')}
      <p class="hint" style="margin-top:8px">Moves with the whole league: when anyone's stock moves, the fund moves by that much divided by the number of players.</p></div>

  </div>
  ${calendarHTML()}
  ${heatmapHTML((p) => '#stock-' + esc(p.ticker))}
  ${levTableHTML(false)}
  <section class="block"><h2>All stocks</h2><div class="scroll"><table>
    <thead><tr><th>Player</th><th class="hide-s">Trend</th><th class="n">Price</th><th class="n">7 days</th><th class="n hide-s">You own</th>${S.isAdmin ? '<th class="n">Net worth</th>' : ''}</tr></thead>
    <tbody>${rows}</tbody></table></div>
    <p class="hint">Select a stock to see its chart and trade.</p></section>`;
}

/* ---------- LEVERAGED TABLE (market page + admin view) ---------- */
function levTableHTML(host) {
  const L = S.league,
    href = (f) => (host ? hostHref(L.id, 'lev', String(f.id)) : '#lev-' + f.id),
    fundHref = host ? hostHref(L.id, 'index') : '#fund';
  const fundOpen = L.rule_index_fund !== false,
    idxC = host ? null : fundChange7();
  const rows = [
    { one: true, price: S.idxLevel ?? 100, c: idxC },
    ...(S.levFunds || []).map((f) => ({ f, price: f.price, c: levChangeOf(f.id) })),
  ].sort((a, b) => b.price - a.price);
  const own = (f) =>
    host
      ? (S.levPos || []).filter((h) => h.fund_id === f.id).reduce((a, h) => a + h.shares, 0)
      : myLevPos(f.id)?.shares || 0;
  const body = rows
    .map((r) => {
      if (r.one) {
        const mine = host ? (S.idxHold || []).reduce((a, h) => a + h.shares, 0) : myFund()?.shares || 0;
        return `<tr class="click" data-go="${esc(fundHref)}" tabindex="0"><td><div class="who">${ONE_X}<span class="nm">${esc(fundName(L))} fund</span>${fundOpen ? '' : '<span class="tag off">Off</span>'}</div>${fundOpen ? '' : '<div class="hint" style="margin:2px 0 0">Off in this league. The owner can turn it on in League settings.</div>'}</td>
        <td class="hide-s"></td><td class="n price">${money(r.price)}</td><td class="n ${r.c == null ? '' : cls(r.c)}">${r.c == null ? '–' : pct(r.c)}</td><td class="n hide-s">${mine || '–'}</td></tr>`;
      }
      const f = r.f,
        frozen = f.kind === 'stock' && !S.byId[f.stock_id];
      return `<tr class="click" data-go="${esc(href(f))}" tabindex="0"><td><div class="who">${levChip(f)}<span class="nm">${esc(f.name)}</span>${!f.open ? '<span class="tag off">Closed</span>' : ''}${frozen ? '<span class="tag off">Frozen</span>' : ''}</div></td>
      <td class="hide-s">${levSpark(f.id, cls(r.c) === 'flat' ? 'mute' : cls(r.c))}</td><td class="n price">${money(f.price)}</td><td class="n ${cls(r.c)}">${pct(r.c)}</td><td class="n hide-s">${own(f) || '–'}</td></tr>`;
    })
    .join('');
  const none = (S.levFunds || []).length
    ? ''
    : `<tr><td colspan="5"><p class="hint" style="margin:4px 0">No leveraged funds in this league yet.${regPreset(L) === 'chaos' ? '' : ' The owner can create one in League settings.'}</p></td></tr>`;
  const foot =
    !host && canCreateLev(L)
      ? `<tfoot><tr><td colspan="5"><button type="button" class="btn small primary" data-levcreate>+ Create a leveraged fund or ETF</button></td></tr></tfoot>`
      : '';
  const hid = !!store.get('ps-hide-lev'),
    tog = `<button type="button" class="btn small ghost" data-levhide style="margin-left:auto;font-size:13px">${hid ? 'Show' : 'Hide'}</button>`;
  if (hid)
    return `<section class="block"><h2 style="display:flex;align-items:center;gap:10px">Leveraged ${tog}</h2><p class="hint" style="margin-top:0">Hidden. Only you see this choice.</p></section>`;
  return `<section class="block"><h2 style="display:flex;align-items:center;gap:10px">Leveraged ${tog}</h2><div class="scroll"><table>
    <thead><tr><th>Fund</th><th class="hide-s">Trend</th><th class="n">Price</th><th class="n">7 days</th><th class="n hide-s">${host ? 'Shares held' : 'You own'}</th></tr></thead>
    <tbody>${body}${none}</tbody>${foot}</table></div>
    <p class="hint">Leveraged funds move a multiple of what they follow, both ways. They can drop fast. Prices never go below P$5.</p></section>`;
}
function createLevDialog() {
  riskGate._k = null;
  const L = S.league,
    chaos = regPreset(L) === 'chaos',
    max = maxLev(L);
  dialog({
    title: 'Create a leveraged product',
    ok: 'List it at P$100',
    body: `<label for="lvKind">What should it follow?</label><select id="lvKind"><option value="index">The whole league (index fund)</option>${chaos ? S.players.map((p) => `<option value="${esc(p.id)}">${esc(p.ticker)}: ${esc(p.display_name)}</option>`).join('') : ''}</select>
      <div id="lvNameRow"><label for="lvName">Fund name</label><input type="text" id="lvName" maxlength="40" placeholder="Moon Mission Fund"></div>
      <p class="hint" id="lvNameNote" hidden></p>
      <label for="lvMult">Leverage</label><input type="number" id="lvMult" min="1.01" max="${max}" step="0.01" value="${Math.min(3, max)}" inputmode="decimal">
      <p class="hint">More than 1× and up to ${fmtMult(max)}× in this league. Moves that many times what it follows, both ways. Price never goes below P$5.</p>`,
    onOpen: () => {
      const k = $('#lvKind'),
        sync = () => {
          const st = k.value !== 'index';
          $('#lvNameRow').hidden = st;
          const n = $('#lvNameNote');
          n.hidden = !st;
          if (st) n.textContent = `It'll be called "${S.byId[k.value]?.ticker} Leveraged ETF".`;
        };
      k.onchange = sync;
      sync();
    },
    onOk: async () => {
      const k = $('#lvKind').value,
        st = k !== 'index',
        mv = Number($('#lvMult').value);
      {
        const w = [];
        if (mv > 5)
          w.push(
            `${fmtMult(mv)}× is far beyond Fair play's 5× cap; a single grade filing can move this fund's price enormously.`,
          );
        if (st)
          w.push('An ETF on a player stock lets that player (or their friends) profit from moving their own grades.');
        if (w.length) riskGate('lev:' + k + ':' + mv, w);
      }
      const { data, error } = await sb.rpc('create_lev_fund', {
        p_league: L.id,
        p_kind: st ? 'stock' : 'index',
        p_stock: st ? k : null,
        p_name: st ? null : $('#lvName').value,
        p_mult: Number($('#lvMult').value),
      });
      if (error) throw error;
      toast(`${data.name} is listed at P$100.`, false, { title: 'New fund listed', scrawl: 'to the moon?' });
      await loadAll();
      location.hash = '#lev-' + data.id;
      render();
    },
  });
}
document.addEventListener(
  'click',
  (e) => {
    if (!e.target.closest('[data-levhide]')) return;
    e.preventDefault();
    e.stopPropagation();
    store.set('ps-hide-lev', !store.get('ps-hide-lev'));
    const y = window.scrollY;
    if (typeof H !== 'undefined' && H.on) hostRender();
    else renderView();
    window.scrollTo(0, y);
  },
  true,
);
document.addEventListener(
  'click',
  (e) => {
    if (e.target.closest('[data-levcreate]')) {
      e.preventDefault();
      e.stopPropagation();
      createLevDialog();
    }
  },
  true,
);

function viewLevFund(id) {
  id = Number(id);
  const f = S.levById?.[id];
  if (!f)
    return `<div class="head"><h1>That leveraged fund isn't in this league</h1><p><a href="#market">Back to the market</a></p></div>`;
  fundSide(f.open);
  const pid = 'LEV:' + id,
    mayToggle = isCommish() || f.created_by === S.uid;
  const L = S.league,
    c = levChangeOf(id),
    all = (f.price / 100 - 1) * 100,
    h = myLevPos(id),
    own = h?.shares || 0;
  const holders = (S.levPos || []).filter((x) => x.fund_id === id && x.shares > 0).sort((a, b) => b.shares - a.shares),
    tot = holders.reduce((a, x) => a + x.shares, 0);
  const recent = (S.levTrades || []).filter((t) => t.fund_id === id).slice(0, 20);
  return `<div class="head"><p style="margin:0"><a href="#market">Market</a> / ${esc(f.name)}</p>
    <h1 style="margin-top:8px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">${levChip(f)} ${esc(f.name)} ${f.open ? '' : '<span class="tag off">Closed to new buys</span>'}</h1>
    <p>Moves <b>${fmtMult(f.mult)} times</b> as much as ${esc(levWhat(f))}, both ways. Listed ${esc(ago(f.created_at))} at P$100. Its price never goes below P$5 and can drop fast.${regOn(L, 'lev_quiet') ? ' Quiet period: no trading it for 6 hours after filing a grade, and no filing for 6 hours after buying it.' : ''}</p>${mayToggle ? `<button class="btn small ghost" id="lvToggle">${f.open ? 'Close to new buys' : 'Reopen for buys'}</button>` : ''}</div>
  <div class="grid2">
    <div><div class="stat"><div>Price<b>${money(f.price)}</b></div><div>7 days<b class="${cls(c)}">${pct(c)}</b></div><div>Since it opened<b class="${cls(all)}">${pct(all)}</b></div><div>Shares held<b>${tot}</b></div></div>
      ${statsStrip(levPseudoOf(pid))}${pcHTML(pid, f.name + ' chart')}
      <p class="hint">Each candle shows where the fund opened, went highest and lowest, and closed. Dots mark moves caused by a stock in the league. Hover to see whose.</p></div>
    <div class="panel">
      <h2>Trade ${esc(f.name)}</h2>
      ${f.open ? '' : '<p class="hint" style="margin-top:4px">Closed to new buys. You can still sell what you own.</p>'}
      <div class="tabs" role="tablist" style="margin-top:8px"><button type="button" role="tab" data-fside="buy" aria-selected="${S.ui.side === 'buy'}" ${f.open ? '' : 'disabled'}>Buy</button><button type="button" role="tab" data-fside="sell" aria-selected="${S.ui.side === 'sell'}">Sell</button></div>
      <label for="fqty">Shares</label>
      <div style="display:flex;gap:8px"><button type="button" class="btn ghost" data-fq="-1" aria-label="One fewer"><svg class="ic" viewBox="0 0 24 24" style="margin:0"><path d="M5 12h14"/></svg></button><input type="number" id="fqty" min="1" max="1000" step="1" value="${S.ui.qty}" inputmode="numeric"><button type="button" class="btn ghost" data-fq="1" aria-label="One more"><svg class="ic" viewBox="0 0 24 24" style="margin:0"><path d="M5 12h14M12 5v14"/></svg></button><button type="button" class="btn ghost" data-fq="max">Max</button></div>
      <div class="stat" style="margin:16px 0 4px"><div>Total<b id="fTotal">–</b></div><div>You own<b>${own}</b></div>${h ? `<div>Your gain<b class="${cls(own * f.price - h.cost)}">${own * f.price - h.cost >= 0 ? '+' : '−'}${money(Math.abs(own * f.price - h.cost))}</b></div>` : ''}</div>
      <p class="hint" id="fHint"></p>
      <button class="btn buy" id="fGoTrade" style="width:100%;margin-top:10px"></button>
    </div>
  </div>
  <div class="grid2" style="margin-top:10px">
    <section class="block"><h2>Recent trades</h2>${recent.length ? `<ul class="list">${recent.map((t) => `<li class="trade">${tk(S.byId[t.player_id])}<div class="grow">${fundSlip(t).replace('INDEX @', fmtMult(f.mult) + 'X @')}</div></li>`).join('')}</ul>` : '<p class="muted">Nobody has traded it yet.</p>'}</section>
    <section class="block"><h2>Who holds it</h2>${
      holders.length
        ? `<ul class="list">${holders
            .map((x) => {
              const o = S.byId[x.owner_id];
              return `<li>${tk(o)}<span>${esc(o?.display_name)}</span><span class="num" style="margin-left:auto">${x.shares} sh</span></li>`;
            })
            .join('')}</ul>`
        : '<p class="muted">Nobody owns it yet. Be the first.</p>'
    }</section>
  </div>`;
}
function bindLevFund(id) {
  id = Number(id);
  const f = S.levById?.[id];
  if (!f) return;
  const tg = $('#lvToggle');
  if (tg)
    tg.onclick = async () => {
      if (
        !f.open &&
        Number(f.mult) > maxLev(S.league) &&
        !(await riskConfirm(
          'Reopen a fund above the cap?',
          [
            `${f.name} is ${fmtMult(f.mult)}×, above this league's ${fmtMult(maxLev(S.league))}× cap.`,
            'Players could buy into it again and make or lose huge amounts.',
          ],
          'Reopen it',
        ))
      )
        return;
      const { error } = await busy(tg, 'Saving…', () => sb.rpc('set_lev_open', { p_fund: id, p_open: !f.open }));
      if (error) {
        toast(msgOf(error), true);
        return;
      }
      await loadAll();
      render();
    };
  if (!f.open && S.ui.side === 'buy') S.ui.side = 'sell';
  const q = $('#fqty'),
    go = $('#fGoTrade'),
    R = rulesOf(S.league),
    price = f.price;
  const own = () => myLevPos(id)?.shares || 0;
  const fresh = () =>
    (S.levTrades || [])
      .filter(
        (t) =>
          t.fund_id === id &&
          t.player_id === S.me.id &&
          t.side === 'buy' &&
          Date.now() - new Date(t.created_at) < R.hold_hours * 3600e3,
      )
      .reduce((a, t) => a + t.shares, 0);
  const sellable = () => Math.max(0, own() - fresh());
  const maxBuy = () =>
    Math.max(0, Math.min(1000, Math.floor(S.me.cash / (price * (1 + R.fee / 100))), levCap() - own()));
  const upd = () => {
    const n = Math.floor(Number(q.value)),
      side = S.ui.side;
    S.ui.qty = n || 1;
    const gross = r2((n || 0) * price),
      fee = feeOf(gross),
      total = side === 'buy' ? r2(gross + fee) : r2(gross - fee);
    $('#fTotal').textContent = money(total);
    let msg = '',
      ok = n >= 1 && n <= 1000;
    if (side === 'buy') {
      if (!f.open) {
        ok = false;
        msg = 'Closed to new buys.';
      } else if (total > S.me.cash) {
        ok = false;
        msg = `You have ${money(S.me.cash)} cash.`;
      } else if (own() + n > levCap()) {
        ok = false;
        msg = `This league's limit: ${levCap()} shares of any leveraged fund.`;
      } else msg = `Cash after: ${money(S.me.cash - total)}`;
    } else {
      if (n > own()) {
        ok = false;
        msg = own() ? `You own ${own()} shares.` : "You don't own any yet.";
      } else if (n > sellable()) {
        ok = false;
        msg = `In this league, shares can be sold ${R.hold_hours} hours after you buy them. You can sell ${sellable()} now.`;
      } else msg = `Cash after: ${money(S.me.cash + total)}`;
    }
    if (ok && fee) msg = `Fee ${money(fee)} (${R.fee}%). ${msg}`;
    const wait = myCooldownLeft();
    if (ok && wait > 0) {
      ok = false;
      msg = `Next trade in ${wait} s. This league allows one trade every ${R.cooldown} s.`;
      cooldownRetick(go, upd);
    }
    $('#fHint').textContent = msg;
    go.disabled = !ok;
    go.className = 'btn ' + side;
    go.textContent = `${side === 'buy' ? 'Buy' : 'Sell'} ${n || 0} ${fmtMult(f.mult)}X`;
  };
  q.addEventListener('input', upd);
  for (const b of document.querySelectorAll('[data-fq]'))
    b.onclick = () => {
      const v = b.dataset.fq;
      q.value =
        v === 'max'
          ? (S.ui.side === 'buy' ? maxBuy() : sellable()) || 1
          : Math.max(1, (Math.floor(Number(q.value)) || 0) + Number(v));
      upd();
    };
  for (const b of document.querySelectorAll('[data-fside]'))
    b.onclick = () => {
      S.ui.side = b.dataset.fside;
      renderView();
    };
  go.onclick = async () => {
    const n = Math.floor(Number(q.value));
    const { data, error } = await busy(go, S.ui.side === 'buy' ? 'Buying…' : 'Selling…', () =>
      sb.rpc('trade_lev', { p_fund: id, p_side: S.ui.side, p_shares: n }),
    );
    if (error) {
      toast(msgOf(error), true);
      upd();
      return;
    }
    toast(`${S.ui.side === 'buy' ? 'Bought' : 'Sold'} ${n} ${f.name} at ${money(data.price)}`, false, {
      title: 'Order filled',
      scrawl: S.ui.side === 'buy' ? 'triple or nothing.' : 'cashed out!',
    });
    S.ui.qty = 1;
    await loadAll();
    render();
  };
  upd();
}
