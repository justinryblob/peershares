/* ---------- LIMIT ORDERS ----------
   "Buy ABC if it drops to P$X" / "Sell ABC if it rises to P$Y". The Limit tab on a stock page places them, and the
   portfolio lists them. The database fills an order the moment a price change reaches its limit, as a normal trade
   by its owner (so every league rule applies), even if nobody is online (supabase/limit_orders.sql).
   Data: S.lims, from my_limit_orders, loaded with the league (leagueExtras in js/data.js). S.limOn is false until
   that function exists, and then nothing here is drawn. Nothing is set aside while an order waits: it fills only if
   the trade can go through at that moment, and says why when it couldn't (last_error). */
const LIM_DAYS = [1, 3, 7, 14];
const limOpen = (stockId) => (S.lims || []).filter((o) => o.status === 'open' && (!stockId || o.stock_id === stockId));
// days left rounded (untilT rounds down, so a fresh 7-day order would say 6d)
const limEnds = (d) => {
  const s = (new Date(d) - Date.now()) / 1000;
  return s >= 86400 ? `in ${Math.round(s / 86400)}d` : untilT(d);
};
function limStatus(o) {
  if (o.status === 'open') return `waiting · ends ${limEnds(o.expires_at)}`;
  if (o.status === 'filled') return `filled at ${money(o.fill_price)} · ${ago(o.closed_at)}`;
  return `${o.status === 'expired' ? 'expired' : 'cancelled'} · ${ago(o.closed_at || o.created_at)}`;
}
function limLi(o, withTk) {
  const p = S.byId[o.stock_id],
    buy = o.side === 'buy';
  return `<li class="lim-item">${withTk ? (p ? `<a href="#stock-${esc(p.ticker)}" class="lim-tk">${tk(p)}</a>` : '<span class="muted">Left the league</span>') : ''}
    <span class="grow"><b>${buy ? 'Buy' : 'Sell'} ${num(o.shares)}</b> at ${money(o.limit_price)} or ${buy ? 'less' : 'more'}<span class="muted"> · ${p ? `now ${money(p.price)} · ` : ''}${limStatus(o)}</span>${
      o.status === 'open' && o.last_error
        ? `<span class="lim-wait">Couldn't fill ${ago(o.last_try_at)}: ${esc(o.last_error)}</span>`
        : ''
    }</span>
    ${o.status === 'open' && !H.on ? `<button type="button" class="btn small ghost" data-lim-cancel="${Number(o.id)}">Cancel</button>` : `<span class="pill ${o.status === 'filled' ? (buy ? 'up' : 'down') : 'flat'}">${esc(o.status)}</span>`}</li>`;
}

// the Limit tab's panel on a stock page
function limitPanelHTML(p) {
  const side = S.ui.limSide === 'sell' ? 'sell' : 'buy',
    open = limOpen(p.id),
    done = (S.lims || []).filter((o) => o.stock_id === p.id && o.status !== 'open').slice(0, 5);
  const def = r2(p.price * (side === 'buy' ? 0.95 : 1.05));
  return `<div class="seg lim-side" role="radiogroup" aria-label="Order side" style="margin-top:12px">
      <label><input type="radio" name="limSide" value="buy" ${side === 'buy' ? 'checked' : ''}><span>Buy if it drops</span></label>
      <label><input type="radio" name="limSide" value="sell" ${side === 'sell' ? 'checked' : ''}><span>Sell if it rises</span></label></div>
    <div class="lim-row"><div><label for="lQty">Shares</label><input type="number" id="lQty" min="1" max="1000" step="1" value="${S.ui.qty}" inputmode="numeric"></div>
      <div><label for="lPx">${side === 'buy' ? 'Buy at or below' : 'Sell at or above'} (P$)</label><input type="number" id="lPx" min="0.01" step="0.01" value="${S.ui.limPx?.[p.id + side] ?? def}" inputmode="decimal"></div></div>
    <label for="lDays">Lasts</label><select id="lDays">${LIM_DAYS.map((d) => `<option value="${d}" ${d === (S.ui.limDays || 7) ? 'selected' : ''}>${d} day${d > 1 ? 's' : ''}</option>`).join('')}</select>
    <p class="hint" id="lHint"></p>
    <button class="btn ${side}" id="lGo" style="width:100%;margin-top:10px"></button>
    <p class="hint" style="margin-top:12px">Fills the moment ${esc(p.ticker)} reaches your price, even if you're offline, as a normal trade with this league's rules and fees. Your cash isn't set aside: if you can't afford it (or a rule says no) when the price gets there, it waits and tries again at the next move.</p>
    ${open.length ? `<h3 style="margin-top:16px">Your open orders on ${esc(p.ticker)}</h3><ul class="list">${open.map((o) => limLi(o)).join('')}</ul>` : ''}
    ${done.length ? `<h3 style="margin-top:16px">Recently closed</h3><ul class="list">${done.map((o) => limLi(o)).join('')}</ul>` : ''}`;
}
function bindLimit(p) {
  const q = $('#lQty'),
    px = $('#lPx'),
    go = $('#lGo');
  if (!q || !px || !go) return;
  const side = S.ui.limSide === 'sell' ? 'sell' : 'buy',
    R = rulesOf(S.league);
  for (const r of document.querySelectorAll('input[name=limSide]'))
    r.onchange = () => {
      S.ui.limSide = r.value;
      renderView();
    };
  const upd = () => {
    const n = Math.floor(Number(q.value)),
      lim = r2(Number(px.value)),
      own = holding(S.me.id, p.id)?.shares || 0,
      gross = r2((n || 0) * (lim || 0)),
      fee = r2((gross * R.fee) / 100);
    S.ui.qty = n || 1;
    (S.ui.limPx ||= {})[p.id + side] = px.value;
    let ok = n >= 1 && n <= 1000 && lim >= 0.01,
      msg = '';
    if (!(n >= 1 && n <= 1000)) msg = 'Orders are for 1 to 1000 shares.';
    else if (!(lim >= 0.01)) msg = 'Set a limit price.';
    else if (side === 'buy' && p.price <= lim) {
      ok = false;
      msg = `${p.ticker} is already at ${money(p.price)}, at or below that. Use the Buy tab to buy it now.`;
    } else if (side === 'sell' && p.price >= lim) {
      ok = false;
      msg = `${p.ticker} is already at ${money(p.price)}, at or above that. Use the Sell tab to sell it now.`;
    } else if (side === 'sell' && n > own) {
      ok = false;
      msg = own ? `You own ${own} shares.` : `You don't own any ${p.ticker}.`;
    } else if (limOpen().length >= 10) {
      ok = false;
      msg = 'You have 10 open orders in this league. Cancel one first.';
    } else {
      // the order itself pushes the price (0.05% a share, max 5%) and fills at the average of before and after (as
      // in the trade panel), so it can only fill once the price is far enough past the limit for that average to fit
      const k = Math.min(0.05, 0.0005 * n) * (side === 'buy' ? 1 : -1),
        at = r2((2 * lim) / (1 + Math.exp(k))),
        pushes = Math.abs(at / lim - 1) >= 0.001, // worth a mention only when it shifts the price by 0.1% or more
        away = Math.abs((pushes ? at : lim) / p.price - 1) * 100;
      msg =
        side === 'buy'
          ? `Waits for a ${pnum(away)}% drop from ${money(p.price)}. Costs up to ${money(gross + fee)}${fee ? ` with the ${R.fee}% fee` : ''}; you have ${money(S.me.cash)} cash.`
          : `Waits for a ${pnum(away)}% rise from ${money(p.price)}. Brings in at least ${money(gross - fee)}${fee ? ` after the ${R.fee}% fee` : ''}.`;
      if (pushes)
        msg += ` Your own order moves the price, so ${n} share${n === 1 ? '' : 's'} fill${n === 1 ? 's' : ''} once ${p.ticker} is at ${money(at)} or ${side === 'buy' ? 'less' : 'more'}.`;
      if (side === 'buy' && gross + fee > S.me.cash) msg += ' You need more cash by then for it to fill.';
    }
    $('#lHint').textContent = msg;
    go.disabled = !ok;
    go.textContent = `Place order: ${side === 'buy' ? 'buy' : 'sell'} ${n || 0} ${p.ticker} at ${money(lim || 0)}`;
  };
  q.addEventListener('input', upd);
  px.addEventListener('input', upd);
  $('#lDays').onchange = (e) => (S.ui.limDays = Number(e.target.value));
  go.onclick = async () => {
    const n = Math.floor(Number(q.value)),
      lim = r2(Number(px.value));
    const { error } = await busy(go, 'Placing…', () =>
      sb.rpc('place_limit_order', {
        p_stock: p.id,
        p_side: side,
        p_shares: n,
        p_limit: lim,
        p_days: Number($('#lDays').value),
      }),
    );
    if (error) {
      toast(msgOf(error), true);
      upd();
      return;
    }
    toast(
      `${side === 'buy' ? 'Buy' : 'Sell'} ${n} ${p.ticker} at ${money(lim)} or ${side === 'buy' ? 'less' : 'more'}`,
      false,
      {
        title: 'Order placed',
        scrawl: side === 'buy' ? 'waiting for the dip.' : 'patience pays.',
      },
    );
    delete S.ui.limPx[p.id + side];
    await loadAll();
    render();
  };
  upd();
}

// portfolio: every open order, and those closed in the last week
function limitsSectionHTML() {
  if (!S.limOn) return '';
  const open = limOpen(),
    past = (S.lims || []).filter((o) => o.status !== 'open').slice(0, 10);
  return `<section class="block"><h2>Limit orders</h2>${
    open.length || past.length
      ? `${open.length ? `<ul class="list">${open.map((o) => limLi(o, true)).join('')}</ul>` : '<p class="muted">None open.</p>'}${
          past.length
            ? `<h3 style="margin-top:16px">Closed this week</h3><ul class="list">${past.map((o) => limLi(o, true)).join('')}</ul>`
            : ''
        }`
      : '<p class="muted">None yet. Open any stock and use the Limit tab to buy on a dip or sell on a rise automatically.</p>'
  }</section>`;
}

// a toast for each order that filled since this device last looked (only fills from the last day)
function limNotify() {
  if (!S.limOn || H.on) return;
  const seen = new Set(store.get('ps-lim-seen') || []),
    fresh = (S.lims || []).filter(
      (o) => o.status === 'filled' && !seen.has(o.id) && Date.now() - new Date(o.closed_at) < 864e5,
    );
  if (!fresh.length) return;
  for (const o of fresh) {
    const p = S.byId[o.stock_id];
    toast(
      `${o.side === 'buy' ? 'Bought' : 'Sold'} ${o.shares} ${p?.ticker || 'shares'} at ${money(o.fill_price)}`,
      false,
      {
        title: 'Limit order filled',
        scrawl: o.side === 'buy' ? 'bought the dip!' : 'sold the top!',
      },
    );
    seen.add(o.id);
  }
  store.set('ps-lim-seen', [...seen].slice(-200));
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest?.('[data-lim-cancel]');
  if (!b) return;
  const { error } = await busy(b, 'Cancelling…', () =>
    sb.rpc('cancel_limit_order', { p_id: Number(b.dataset.limCancel) }),
  );
  if (error) return toast(msgOf(error), true);
  toast('Order cancelled', false, { title: 'Limit order', scrawl: 'changed my mind.' });
  await loadAll();
  render();
});
