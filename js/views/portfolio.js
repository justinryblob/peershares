/* ---------- PORTFOLIO ---------- */
const PAYOUT = {
  dividend: (x) =>
    S.byId[x.stock_id] ? `Dividend from ${tk(S.byId[x.stock_id])}` : 'Dividend from a player who has left',
  honesty: () => 'Honesty bonus',
  study: () => 'Study bonus',
  buyout: () => 'Buyout: a player left and paid out their shareholders',
};
function viewPortfolio() {
  const me = S.me,
    st = S.standings[me.id] || { cash: me.cash, stock: 0, nw: me.cash },
    ret = (st.nw / startNW(S.league) - 1) * 100;
  const hs = S.holdings
    .filter((h) => h.owner_id === me.id && h.shares > 0 && S.byId[h.stock_id])
    .map((h) => {
      const p = S.byId[h.stock_id];
      const val = h.shares * p.price;
      return { h, p, val, pl: val - h.cost };
    })
    .sort((a, b) => b.val - a.val);
  const sum = (r) => S.payouts.filter((x) => x.reason === r).reduce((a, x) => a + x.amount, 0);
  const cashPct = st.nw ? (st.cash / st.nw) * 100 : 100;
  const myTrades = [
    ...S.trades.filter((t) => t.player_id === me.id),
    ...S.idxTrades.filter((t) => t.player_id === me.id).map((t) => ({ ...t, fund: true })),
  ]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 15);
  return `<div class="head"><h1>Your book is ${ret >= 0 ? 'up' : 'down'} ${pnum(Math.abs(ret))}% since you listed${ret >= 10 ? '. Greed is good.' : ret < 0 ? '. Hold the line.' : ''}</h1></div>
  <div class="widgets" data-wl="portfolio">
   <div class="w wide"><h3>Net worth</h3><div class="big">${money(st.nw)}</div>
    <div style="display:flex;height:10px;border-radius:9px;overflow:hidden;margin:14px 0 8px;background:var(--card2)" aria-hidden="true"><div style="width:${cashPct}%;background:color-mix(in srgb,var(--ink) 22%,var(--card2))"></div><div style="flex:1;background:var(--ink)"></div></div>
    <div class="s muted">${Math.round(cashPct)}% cash · ${Math.round(100 - cashPct)}% stocks</div></div>
   <div class="w"><h3>Cash</h3><div class="v">${money(st.cash)}</div><h3 style="margin-top:16px">In stocks</h3><div class="v">${money(st.stock)}</div>${st.bear ? `<h3 style="margin-top:16px">In bear positions</h3><div class="v">${money(st.bear)}</div>` : ''}</div>
   <div class="w"><h3>Earned from bonuses</h3><ul class="list mv"><li>Dividends<b class="pill up" style="margin-left:auto">${money(sum('dividend'))}</b></li><li>Honesty<b class="pill" style="margin-left:auto">${money(sum('honesty'))}</b></li><li>Study<b class="pill" style="margin-left:auto">${money(sum('study'))}</b></li></ul></div>
  </div>
  <section class="block"><h2>Holdings</h2>${
    hs.length || myFund()
      ? `<div class="scroll"><table class="stack"><thead><tr><th>Stock</th><th class="n">Shares</th><th class="n">Avg cost</th><th class="n">Price</th><th class="n">Value</th><th class="n">Gain</th></tr></thead><tbody>
    ${hs.map(({ h, p, val, pl }) => `<tr class="click ${p.id === me.id ? 'me' : ''}" data-go="#stock-${esc(p.ticker)}" tabindex="0"><td><div class="who">${tk(p)}<span class="nm">${esc(p.display_name)}</span></div></td><td class="n">${h.shares}</td><td class="n">${money(h.cost / h.shares)}</td><td class="n">${money(p.price)}</td><td class="n">${money(val)}</td><td class="n ${cls(pl)}">${pl >= 0 ? '+' : '−'}${money(Math.abs(pl))}</td></tr>`).join('')}
    ${((f) =>
      f
        ? (() => {
            const val = f.shares * S.idxLevel,
              pl = val - f.cost;
            return `<tr class="click" data-go="#fund" tabindex="0"><td><div class="who">${FUND_TK}<span class="nm">Index fund</span></div></td><td class="n">${f.shares}</td><td class="n">${money(f.cost / f.shares)}</td><td class="n">${money(S.idxLevel)}</td><td class="n">${money(val)}</td><td class="n ${cls(pl)}">${pl >= 0 ? '+' : '−'}${money(Math.abs(pl))}</td></tr>`;
          })()
        : '')(myFund())}
    </tbody></table></div>`
      : '<div class="empty">You don\'t own any stocks. Head to the <a href="#market">market</a> and back a friend.</div>'
  }</section>
  ${(() => {
    const open = myBears(),
      past = (S.bears || []).filter((b) => b.owner_id === me.id && b.status !== 'open').slice(0, 10);
    if (!open.length && !past.length)
      return bearRules(S.league).on
        ? '<section class="block"><h2>Bear positions</h2><p class="muted">None open. Use the Bear tab on any stock to profit if it falls.</p></section>'
        : '';
    return `<section class="block"><h2>Bear positions</h2>${open.length ? `<ul class="list">${open.map((b) => bearLi(b, true)).join('')}</ul>` : '<p class="muted">None open.</p>'}
      ${
        past.length
          ? `<h3 style="margin-top:14px">Closed</h3><ul class="list">${past
              .map((b) => {
                const p = S.byId[b.stock_id],
                  pl = r2((b.payout ?? 0) - b.stake);
                return `<li>${p ? tk(p) : '<span class="muted">Left the league</span>'}<span class="grow">${money(b.stake)} → ${money(b.payout ?? 0)}<span class="muted"> · ${esc(BEAR_STATUS[b.status] || b.status)}</span></span><b class="pill ${pl >= 0 ? 'up' : 'down'}">${pl >= 0 ? '+' : '−'}${money(Math.abs(pl))}</b><span class="when">${ago(b.closed_at || b.opened_at)}</span></li>`;
              })
              .join('')}</ul>`
          : ''
      }</section>`;
  })()}
  ${limitsSectionHTML()}
  <div class="grid2">
   <section class="block"><h2>Payouts</h2>${
     S.payouts.length
       ? `<ul class="list">${S.payouts
           .slice(0, 20)
           .map(
             (x) =>
               `<li><span class="grow">${(PAYOUT[x.reason] || (() => x.reason))(x)}</span><span class="pill up">+${money(x.amount)}</span><span class="when">${ago(x.created_at)}</span></li>`,
           )
           .join('')}</ul>`
       : '<p class="muted">Every Friday at the closing bell, stocks pay dividends to everyone who held them since Thursday. Strong students pay the most. Filing grades and finishing study sessions pay bonuses too.</p>'
   }</section>
   <section class="block"><h2>Your trades</h2>${myTrades.length ? `<ul class="list">${myTrades.map((t) => `<li class="trade"><div class="grow">${t.fund ? fundSlip(t) : slipHTML(t)}</div></li>`).join('')}</ul>` : '<p class="muted">No trades yet. The floor is waiting.</p>'}</section>
  </div>`;
}
