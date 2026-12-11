/* ---------- STOCK ---------- */
function viewStock(ticker) {
  const p = S.byTk[ticker];
  if (!p)
    return `<div class="head"><h1>No stock called ${esc(ticker)} in this league</h1><p><a href="#market">Back to the market</a></p></div>`;
  const mine = p.id === S.me.id,
    ev = S.events.filter((e) => e.player_id === p.id),
    c = change7(p),
    all = (p.price / 100 - 1) * 100;
  const holders = S.holdings.filter((h) => h.stock_id === p.id && h.shares > 0).sort((a, b) => b.shares - a.shares);
  const totalSh = holders.reduce((a, h) => a + h.shares, 0);
  const h = holding(S.me.id, p.id),
    own = h ? h.shares : 0;
  const reports = ev
    .filter((e) => !isMarketEv(e))
    .reverse()
    .slice(0, 25);
  const BR = bearRules(S.league),
    mineB = myBears(p.id),
    bearTab = !mine && (BR.on || mineB.length > 0),
    si = S.shortInt?.[p.id];
  const limTab = S.limOn && !H.on;
  if ((S.ui.side === 'bear' && !bearTab) || (S.ui.side === 'limit' && !limTab)) S.ui.side = 'buy';
  const green = S.ui.side === 'buy' || (S.ui.side === 'limit' && S.ui.limSide !== 'sell');
  return `<div class="head"><p style="margin:0"><a href="#market">Market</a> / ${esc(p.ticker)}</p>
    <h1 style="margin-top:8px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">${tk(p)} ${esc(p.display_name)} ${mine ? '<span class="note lg">that\'s you. invest in yourself!</span>' : ''}</h1>
    ${p.motto ? `<p class="motto">“${esc(p.motto)}”</p>` : ''}
    ${!mine && hiddenList(p).length ? `<p class="hint">${LOCK}${esc(p.display_name)} has ${esc(andJoin(hiddenList(p)))} hidden.</p>` : ''}
    ${(S.mateSubjects[p.user_id] || []).length ? `<p class="muted" style="margin:6px 0 0">Takes ${S.mateSubjects[p.user_id].sort().map(esc).join(', ')}</p>` : ''}</div>
  <div class="grid2">
    <div><div class="stat"><div>Price<b>${money(p.price)}</b></div><div>7 days<b class="${cls(c)}">${pct(c)}</b></div><div>Since listing<b class="${cls(all)}">${pct(all)}</b></div><div>Shares held<b>${totalSh}</b></div>${BR.on || si ? `<div title="Money in open bear positions on ${esc(p.ticker)}, as a share of the value of all ${esc(p.ticker)} shares players hold">Short interest<b>${si ? (si.pct != null ? si.pct.toFixed(1) + '%' : money(si.stake)) : '0%'}</b></div>` : ''}</div>
      ${statsStrip(p)}${pcHTML(p.id, p.ticker + ' price chart')}
      <p class="hint">Each candle shows where the price opened, went highest and lowest, and closed. Dots under a candle are filed grades. Raw grades stay private.</p></div>
    <div class="panel" style="border-color:var(--${green ? 'up' : 'down'})">
      <h2>Trade ${esc(p.ticker)}</h2>
      <div class="tabs" role="tablist" style="margin-top:8px"><button type="button" role="tab" data-side="buy" aria-selected="${S.ui.side === 'buy'}">Buy</button><button type="button" role="tab" data-side="sell" aria-selected="${S.ui.side === 'sell'}">Sell</button>${limTab ? `<button type="button" role="tab" data-side="limit" aria-selected="${S.ui.side === 'limit'}">Limit</button>` : ''}${bearTab ? `<button type="button" role="tab" data-side="bear" aria-selected="${S.ui.side === 'bear'}">Bear</button>` : ''}</div>
      ${
        S.ui.side === 'bear'
          ? bearPanelHTML(p, BR, mineB)
          : S.ui.side === 'limit'
            ? limitPanelHTML(p)
            : `<label for="qty">Shares</label>
      <div style="display:flex;gap:8px"><button type="button" class="btn ghost" data-q="-1" aria-label="One fewer"><svg class="ic" viewBox="0 0 24 24" style="margin:0"><path d="M5 12h14"/></svg></button><input type="number" id="qty" min="1" max="1000" step="1" value="${S.ui.qty}" inputmode="numeric"><button type="button" class="btn ghost" data-q="1" aria-label="One more"><svg class="ic" viewBox="0 0 24 24" style="margin:0"><path d="M5 12h14M12 5v14"/></svg></button><button type="button" class="btn ghost" data-q="max">Max</button></div>
      <div class="stat" style="margin:16px 0 4px"><div>Total<b id="tTotal">–</b></div><div>You own<b>${own}</b></div></div>
      <p class="hint" id="tHint"></p>
      <button class="btn ${S.ui.side}" id="tGo" style="width:100%;margin-top:10px"></button>`
      }
    </div>
  </div>
  ${quoteHTML(p)}
  ${stockCalendarHTML(p)}
  <div class="grid2" style="margin-top:10px">
    <section class="block"><h2>Earnings reports</h2>${reports.length ? `<ul class="list">${reports.map(reportHTML).join('')}</ul>` : '<p class="muted">No reports yet.</p>'}</section>
    <section class="block"><h2>Shareholders</h2>${
      holders.length
        ? `<ul class="list">${holders
            .map((x) => {
              const o = S.byId[x.owner_id];
              return `<li>${tk(o)}<span>${esc(o?.display_name)}</span><span class="num" style="margin-left:auto">${x.shares} sh</span></li>`;
            })
            .join('')}</ul>`
        : '<p class="muted">Nobody owns this yet. Be the first.</p>'
    }</section>
  </div>${typeof H !== 'undefined' && H.on ? nwhSection(p) : ''}${ownershipHTML(p)}`;
}
// seconds until this player may trade again (stocks + index fund share one cooldown; the server has the final say)
function myCooldownLeft() {
  const cd = rulesOf(S.league).cooldown;
  if (!cd || !S.me) return 0;
  let last = 0;
  for (const t of [...S.trades, ...S.idxTrades, ...(S.levTrades || [])])
    if (t.player_id === S.me.id) last = Math.max(last, +new Date(t.created_at));
  for (const b of S.bears || [])
    if (b.owner_id === S.me.id) {
      last = Math.max(last, +new Date(b.opened_at));
      if (b.status === 'closed' && b.closed_at) last = Math.max(last, +new Date(b.closed_at));
    }
  return last ? Math.max(0, Math.ceil((last + cd * 1000 - Date.now()) / 1000)) : 0;
}
const feeOf = (gross) => r2((gross * rulesOf(S.league).fee) / 100);
let CD_TIMER = null;
const cooldownRetick = (el, fn) => {
  clearTimeout(CD_TIMER);
  CD_TIMER = setTimeout(() => {
    if (document.body.contains(el)) fn();
  }, 1000);
};
function bindStock(ticker) {
  const p = S.byTk[ticker];
  if (!p) return;
  for (const b of document.querySelectorAll('[data-side]'))
    b.onclick = () => {
      S.ui.side = b.dataset.side;
      renderView();
    };
  bindBearClose();
  if (S.ui.side === 'bear') {
    bindBear(p);
    return;
  }
  if (S.ui.side === 'limit') {
    bindLimit(p);
    return;
  }
  const q = $('#qty'),
    go = $('#tGo');
  const own = () => holding(S.me.id, p.id)?.shares || 0;
  const fresh = () =>
    S.trades
      .filter(
        (t) =>
          t.player_id === S.me.id &&
          t.stock_id === p.id &&
          t.side === 'buy' &&
          Date.now() - new Date(t.created_at) < rulesOf(S.league).hold_hours * 3600e3,
      )
      .reduce((a, t) => a + t.shares, 0);
  const sellable = () => Math.max(0, own() - fresh());
  // each share pushes the price 0.05% (max 5% a trade); the order fills at the average of the before and after price
  // the league's trading fee is added to buys and taken off sells
  const quote = (n, side) => {
    const after = Math.min(
        1e6,
        Math.max(5, r2(p.price * Math.exp(Math.min(0.05, 0.0005 * n) * (side === 'buy' ? 1 : -1)))),
      ),
      fill = r2((p.price + after) / 2),
      gross = r2(n * fill),
      fee = feeOf(gross);
    return { after, fill, fee, total: side === 'buy' ? r2(gross + fee) : r2(gross - fee) };
  };
  const maxBuy = () => {
    let n = Math.max(0, Math.min(1000, Math.floor(S.me.cash / p.price), rulesOf(S.league).position_cap - own()));
    while (n > 0 && quote(n, 'buy').total > S.me.cash) n--;
    return n;
  };
  const upd = () => {
    let n = Math.floor(Number(q.value));
    const side = S.ui.side;
    S.ui.qty = n || 1;
    const qt = quote(n || 0, side),
      total = qt.total;
    $('#tTotal').textContent = money(total);
    let msg = '',
      ok = n >= 1 && n <= 1000;
    if (side === 'buy') {
      if (total > S.me.cash) {
        ok = false;
        msg = `You have ${money(S.me.cash)} cash.`;
      } else if (own() + n > rulesOf(S.league).position_cap) {
        ok = false;
        msg = `This league's limit: ${num(rulesOf(S.league).position_cap)} shares of any one player.`;
      } else msg = `Cash after: ${money(S.me.cash - total)}`;
    } else {
      if (n > own()) {
        ok = false;
        msg = own()
          ? `You own ${own()} shares.`
          : `You don't own any ${p.ticker}.${bearRules(S.league).on && p.id !== S.me.id ? ' To bet on a drop, use the Bear tab.' : ''}`;
      } else if (n > sellable()) {
        ok = false;
        msg = `In this league, shares can be sold ${rulesOf(S.league).hold_hours} hours after you buy them. You can sell ${sellable()} now.`;
      } else msg = `Cash after: ${money(S.me.cash + total)}`;
    }
    if (ok && n > 0)
      msg = `Fills around ${money(qt.fill)} a share; your order ${side === 'buy' ? 'pushes' : 'pulls'} ${p.ticker} to ${money(qt.after)}.${qt.fee ? ` Fee ${money(qt.fee)} (${rulesOf(S.league).fee}%).` : ''} ${msg}`;
    const wait = myCooldownLeft();
    if (ok && wait > 0) {
      ok = false;
      msg = `Next trade in ${wait} s. This league allows one trade every ${rulesOf(S.league).cooldown} s.`;
      cooldownRetick(go, upd);
    }
    $('#tHint').textContent = msg;
    go.disabled = !ok;
    go.textContent = `${side === 'buy' ? 'Buy' : 'Sell'} ${n || 0} ${p.ticker}`;
  };
  q.addEventListener('input', upd);
  for (const b of document.querySelectorAll('[data-q]'))
    b.onclick = () => {
      const v = b.dataset.q;
      q.value =
        v === 'max'
          ? (S.ui.side === 'buy' ? maxBuy() : sellable()) || 1
          : Math.max(1, (Math.floor(Number(q.value)) || 0) + Number(v));
      upd();
    };
  for (const b of document.querySelectorAll('[data-side]'))
    b.onclick = () => {
      S.ui.side = b.dataset.side;
      renderView();
    };
  go.onclick = async () => {
    const n = Math.floor(Number(q.value));
    const { data, error } = await busy(go, S.ui.side === 'buy' ? 'Buying…' : 'Selling…', () =>
      sb.rpc('trade', { p_stock: p.id, p_side: S.ui.side, p_shares: n }),
    );
    if (error) {
      toast(msgOf(error), true);
      upd();
      return;
    }
    toast(`${S.ui.side === 'buy' ? 'Bought' : 'Sold'} ${n} ${p.ticker} at ${money(data.price)}`, false, {
      title: 'Order filled',
      scrawl: S.ui.side === 'buy' ? 'to the moon?' : 'cashed out!',
    });
    S.ui.qty = 1;
    await loadAll();
    render();
  };
  upd();
}

/* ---------- INDEX FUND ---------- */
// Funds only have Buy and Sell: a Bear tab picked on a stock page must not carry over, and a fund
// closed to new buys opens on Sell (decided before drawing, so the selected tab matches the panel).
function fundSide(canBuy) {
  if (S.ui.side !== 'buy' && S.ui.side !== 'sell') S.ui.side = 'buy';
  if (!canBuy && S.ui.side === 'buy') S.ui.side = 'sell';
}
function viewFund() {
  fundSide(fundOn());
  const L = S.league,
    c = fundChange7(),
    all = (S.idxLevel / 100 - 1) * 100,
    h = myFund(),
    own = h?.shares || 0;
  const holders = S.idxHold.filter((x) => x.shares > 0).sort((a, b) => b.shares - a.shares),
    tot = holders.reduce((a, x) => a + x.shares, 0);
  const recent = S.idxTrades.slice(0, 20);
  return `<div class="head"><p style="margin:0"><a href="#market">Market</a> / Index fund</p>
    <h1 style="margin-top:8px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">${FUND_TK} ${esc(fundName(L))} fund</h1>
    <p>One share follows the whole league. Whenever anyone's stock moves, the fund moves by that move divided by the ${S.players.length} players here. New players joining or leaving don't move it. It pays no dividends: it's the steady option.</p></div>
  <div class="grid2">
    <div><div class="stat"><div>Price<b>${money(S.idxLevel)}</b></div><div>7 days<b class="${cls(c)}">${pct(c)}</b></div><div>Since it opened<b class="${cls(all)}">${pct(all)}</b></div><div>Shares held<b>${tot}</b></div></div>
      ${statsStrip(idxPseudo())}${pcHTML(IDX, 'Index fund chart')}
      <p class="hint">Each candle shows where the fund opened, went highest and lowest, and closed. Dots mark moves caused by a stock in the league. Hover to see whose.</p></div>
    <div class="panel">
      <h2>Trade the index</h2>
      ${fundOn() ? '' : '<p class="hint" style="margin-top:4px">The commissioner has closed the fund to new buys. You can still sell what you own.</p>'}
      <div class="tabs" role="tablist" style="margin-top:8px"><button type="button" role="tab" data-fside="buy" aria-selected="${S.ui.side === 'buy'}" ${fundOn() ? '' : 'disabled'}>Buy</button><button type="button" role="tab" data-fside="sell" aria-selected="${S.ui.side === 'sell'}">Sell</button></div>
      <label for="fqty">Shares</label>
      <div style="display:flex;gap:8px"><button type="button" class="btn ghost" data-fq="-1" aria-label="One fewer"><svg class="ic" viewBox="0 0 24 24" style="margin:0"><path d="M5 12h14"/></svg></button><input type="number" id="fqty" min="1" max="1000" step="1" value="${S.ui.qty}" inputmode="numeric"><button type="button" class="btn ghost" data-fq="1" aria-label="One more"><svg class="ic" viewBox="0 0 24 24" style="margin:0"><path d="M5 12h14M12 5v14"/></svg></button><button type="button" class="btn ghost" data-fq="max">Max</button></div>
      <div class="stat" style="margin:16px 0 4px"><div>Total<b id="fTotal">–</b></div><div>You own<b>${own}</b></div>${h ? `<div>Your gain<b class="${cls(own * S.idxLevel - h.cost)}">${own * S.idxLevel - h.cost >= 0 ? '+' : '−'}${money(Math.abs(own * S.idxLevel - h.cost))}</b></div>` : ''}</div>
      <p class="hint" id="fHint"></p>
      <button class="btn buy" id="fGoTrade" style="width:100%;margin-top:10px"></button>
    </div>
  </div>
  <div class="grid2" style="margin-top:10px">
    <section class="block"><h2>Recent fund trades</h2>${recent.length ? `<ul class="list">${recent.map((t) => `<li class="trade">${tk(S.byId[t.player_id])}<div class="grow">${fundSlip(t)}</div></li>`).join('')}</ul>` : '<p class="muted">Nobody has traded the fund yet.</p>'}</section>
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
function fundSlip(t) {
  const list = TRADE_SCRAWL[t.side];
  return `<div class="oslip"><div><b>${t.side === 'buy' ? 'BUY' : 'SELL'} ${t.shares} INDEX @ ${pnum(t.price)}</b><span class="scr">${t.side === 'buy' ? 'whole market, baby.' : list[Number(t.id) % list.length]}</span></div><span class="t">${esc(stampTime(t.created_at))}</span></div>`;
}
function bindFund() {
  if (!fundOn() && S.ui.side === 'buy') S.ui.side = 'sell';
  const q = $('#fqty'),
    go = $('#fGoTrade'),
    R = rulesOf(S.league),
    price = S.idxLevel;
  const own = () => myFund()?.shares || 0;
  const fresh = () =>
    S.idxTrades
      .filter(
        (t) =>
          t.player_id === S.me.id && t.side === 'buy' && Date.now() - new Date(t.created_at) < R.hold_hours * 3600e3,
      )
      .reduce((a, t) => a + t.shares, 0);
  const sellable = () => Math.max(0, own() - fresh());
  const maxBuy = () =>
    Math.max(0, Math.min(1000, Math.floor(S.me.cash / (price * (1 + R.fee / 100))), R.position_cap - own()));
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
      if (!fundOn()) {
        ok = false;
        msg = 'The fund is closed to new buys in this league.';
      } else if (total > S.me.cash) {
        ok = false;
        msg = `You have ${money(S.me.cash)} cash.`;
      } else if (own() + n > R.position_cap) {
        ok = false;
        msg = `This league's limit: ${num(R.position_cap)} shares of the fund.`;
      } else msg = `Cash after: ${money(S.me.cash - total)}`;
    } else {
      if (n > own()) {
        ok = false;
        msg = own() ? `You own ${own()} shares.` : "You don't own any of the fund yet.";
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
    go.textContent = `${side === 'buy' ? 'Buy' : 'Sell'} ${n || 0} INDEX`;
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
      sb.rpc('trade_index', { p_league: S.active, p_side: S.ui.side, p_shares: n }),
    );
    if (error) {
      toast(msgOf(error), true);
      upd();
      return;
    }
    toast(`${S.ui.side === 'buy' ? 'Bought' : 'Sold'} ${n} INDEX at ${money(data.price)}`, false, {
      title: 'Order filled',
      scrawl: S.ui.side === 'buy' ? 'whole market, baby.' : 'cashed out!',
    });
    S.ui.qty = 1;
    await loadAll();
    render();
  };
  upd();
}
