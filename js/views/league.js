/* ---------- LEAGUE ---------- */
function viewLeague() {
  const L = S.league,
    rows = [...S.players].map((p) => ({ p, nw: S.standings[p.id]?.nw ?? p.cash })).sort((a, b) => b.nw - a.nw);
  const feedAll = [
      ...S.events
        .filter((e) => !isMarketEv(e))
        .slice(-80)
        .map((e) => ({ t: e.t, e })),
      ...S.trades.slice(0, 60).map((t) => ({ t: new Date(t.created_at).getTime(), tr: t })),
      ...S.idxTrades.slice(0, 30).map((t) => ({ t: new Date(t.created_at).getTime(), tr: { ...t, fund: true } })),
    ]
      .sort((a, b) => b.t - a.t)
      .slice(0, 50),
    feed = S.ui.feedAll ? feedAll : feedAll.slice(0, 15);
  const myRank = rows.findIndex((r) => r.p.id === S.me.id) + 1,
    boss = isCommish(),
    manage = boss && S.ui.manage,
    commish = S.players.find((p) => p.user_id === L.created_by);
  return `<div class="head"><h1 style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><span class="lg" style="--h:${Number(L.hue) || 0};font-size:inherit"><i style="width:.45em;height:.45em;border-radius:.12em"></i>${esc(L.name)}</span></h1>
    ${L.description ? `<p class="motto">${esc(L.description)}</p>` : ''}
    <p>${myRank ? `You're ${ord(myRank)} of ${rows.length} by net worth. ` : ''}Everyone started at ${money(startNW(L))}. <span class="tag">${L.is_public ? 'Public' : 'Private'}</span> ${L.google_only ? '<span class="tag">Google only</span> ' : ''}${L.require_screenshot ? '<span class="tag">Screenshots (beta)</span> ' : ''}${L.school_id ? '<span class="tag" id="lgSchool">School league</span> ' : ''}${L.password_on ? '<span class="tag">Password to join</span> ' : ''}${commish ? `<span class="tag">Run by ${esc(commish.display_name)}</span>` : ''}</p></div>
  <div class="grid2">
   <section><div class="scroll"><table><thead><tr><th class="n">Rank</th><th>Player</th><th class="n">Net worth</th><th class="n">Return</th>${manage ? '<th></th>' : ''}</tr></thead><tbody>
    ${rows
      .map((r, i) => {
        const ret = (r.nw / startNW(L) - 1) * 100;
        return `<tr class="click ${r.p.id === S.me.id ? 'me' : ''}" data-go="#stock-${esc(r.p.ticker)}" tabindex="0"><td class="n"><b>${i + 1}</b></td><td><div class="who">${tk(r.p)}<span class="nm">${esc(r.p.display_name)}</span>${lockTag(r.p)}</div></td><td class="n">${money(r.nw)}</td><td class="n ${cls(ret)}">${pct(ret)}</td>${manage ? `<td class="n">${r.p.user_id !== S.uid ? `<button class="btn small ghost" data-kick="${esc(r.p.id)}">Remove</button>` : ''}</td>` : ''}</tr>`;
      })
      .join('')}
   </tbody></table></div></section>
   <div style="display:grid;gap:20px;align-content:start"><div class="panel"><h2>Invite friends</h2><p>${L.is_public ? 'Anyone can find this league under <b>All leagues</b>, or you can share the code.' : 'Share this code. Friends create an account, open <b>All leagues</b>, and enter it.'}</p>
    <div class="big" style="letter-spacing:.08em">${esc(L.code)}</div>
    <button class="btn primary" data-copy style="margin-top:14px">Copy invite code</button>
    <p class="hint">${noLimit(rulesOf(L).max_players) ? `No player limit (${S.players.length} now)` : `This league holds up to ${rulesOf(L).max_players} players (${S.players.length} now)${S.players.length >= rulesOf(L).max_players ? ", so it's full" : ''}`}. Only members can see the stocks in this league.${L.require_approval ? ' You approve everyone who joins.' : ''}</p>
    ${boss ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px"><a class="btn" href="#lset">League settings</a><button class="btn ghost" id="lCode">New invite code</button><button class="btn ghost" id="lManage" aria-pressed="${!!manage}">${manage ? 'Done managing' : 'Manage players'}</button></div>` : S.staffOf[S.active] ? '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px"><a class="btn" href="#lset">League settings</a></div>' : ''}</div>
   ${(() => {
     const r = rulesOf(L),
       k = presetOf(r);
     return `<div class="panel"><h2 style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">House rules ${rulesBadge(r)}</h2>
     <p class="hint" style="margin-top:0">${k ? PRESETS[k].blurb : 'The commissioner has set custom limits for this league.'}</p>
     <dl class="rules">${RULE_KEYS.map((x) => `<div><dt>${RULE_INFO[x].label}</dt><dd>${ruleText(x, r[x])}</dd></div>`).join('')}<div><dt>Index fund</dt><dd>${L.rule_index_fund === false ? 'closed to new buys' : 'open'}</dd></div><div><dt>Leveraged funds</dt><dd>${(S.levFunds || []).length} listed, up to ${fmtMult(maxLev(L))}×${regPreset(L) === 'chaos' ? (L.allow_player_funds === true ? '; players can create their own' : '; commissioner only') : ''}</dd></div>${REGS.map(([k, t]) => `<div><dt>${t}</dt><dd>${regOn(L, k) ? 'on' : 'off'}</dd></div>`).join('')}<div><dt>Chart extras</dt><dd>${((f) => (f.length ? esc(f.join(', ')) : 'none'))(FEATURES.filter(([k]) => feat(k)).map(([, t]) => t))}</dd></div></dl>
     ${
       S.leagueLog.length
         ? `<h3 style="font-size:15px;margin:14px 0 4px">Rule changes</h3><ul class="past" style="list-style:none;padding:0;margin:0;font-size:13px;display:grid;gap:6px">${S.leagueLog
             .slice(0, 4)
             .map((g) => `<li>${esc(g.summary)} <span class="muted">· ${ago(g.created_at)}</span></li>`)
             .join('')}</ul>`
         : ''
     }</div>`;
   })()}
   </div>
  </div>
  ${boss && (S.requests.length || L.require_approval) ? `<section class="block"><h2>Waiting to join</h2>${S.requests.length ? `<ul class="list">${S.requests.map((r) => `<li><span class="tk" style="--h:${Number(r.hue) || 0}">${esc(r.ticker)}</span><span class="grow"><b>${esc(r.display_name)}</b>${r.motto ? ` <span class="muted">“${esc(r.motto)}”</span>` : ''}<br><span class="muted" style="font-size:13px">asked ${ago(r.created_at)}</span></span><button class="btn small buy" data-req="${esc(r.user_id)}" data-ok="1">Let in</button><button class="btn small ghost" data-req="${esc(r.user_id)}" data-ok="0">Turn away</button></li>`).join('')}</ul>` : '<p class="muted">Nobody waiting. New join requests show up here.</p>'}</section>` : ''}
  ${boss && S.bans.length ? `<section class="block"><h2>Removed players</h2><p class="hint" style="margin-top:-4px">They can't rejoin, even with the invite code, unless you let them back.</p><ul class="list">${S.bans.map((b) => `<li><span class="grow"><b>${esc(b.display_name || 'Player')}</b> <span class="muted">${esc(b.ticker || '')} · removed ${ago(b.created_at)}</span></span><button class="btn small ghost" data-unban="${esc(b.user_id)}">Allow back</button></li>`).join('')}</ul></section>` : ''}
  <section class="block"><h2>Trading floor</h2>${
    feed.length
      ? `<ul class="list feed">${feed
          .map((x) => {
            let p, title, body;
            if (x.e) {
              const e = x.e;
              p = S.byId[e.player_id];
              if (!p) return '';
              title =
                e.event === 'ipo'
                  ? `${esc(p.display_name)} listed`
                  : e.event === 'baseline'
                    ? `${esc(p.display_name)} set a ${esc(e.subject)} baseline`
                    : e.event === 'study'
                      ? `${esc(p.display_name)} finished a study session`
                      : e.event === 'correction'
                        ? `${esc(p.display_name)}'s ${esc(e.assignment || e.subject)} was corrected`
                        : e.event === 'dividend'
                          ? `${esc(p.display_name)} paid a dividend`
                          : `${esc(p.display_name)} filed ${esc(e.assignment || e.subject + ' ' + String(KIND[e.kind] || '').toLowerCase())}`;
              body =
                e.event === 'ipo'
                  ? 'Opened at P$100.00'
                  : e.event === 'baseline'
                    ? e.assignment
                      ? esc(e.assignment)
                      : 'First mark in this subject'
                    : e.event === 'study'
                      ? `${Number(e.minutes)} minutes of focus`
                      : e.event === 'dividend'
                        ? `${divYield(e)} to shareholders · now ${money(e.new_price)}`
                        : `<span class="${cls(e.move_pct)}">${pct(e.move_pct)}</span> · now ${money(e.new_price)}`;
            } else if (x.tr.fund) {
              const t = x.tr,
                a = S.byId[t.player_id];
              if (!a) return '';
              p = a;
              title = `${esc(a.display_name)} ${t.side === 'buy' ? 'bought' : 'sold'} the index fund`;
              body = fundSlip(t);
            } else {
              const t = x.tr,
                a = S.byId[t.player_id],
                st = S.byId[t.stock_id];
              if (!a || !st) return '';
              p = a;
              title = `${esc(a.display_name)} ${t.side === 'buy' ? 'bought' : 'sold'} ${esc(st.display_name)}`;
              body = slipHTML(t);
            }
            return x.tr
              ? `<li class="trade">${tk(p)}<div class="grow"><b>${title}</b>${body}</div></li>`
              : `<li>${tk(p)}<div class="grow"><b>${title}</b><span class="muted">${body}</span></div><span class="when">${ago(x.e.created_at)}</span></li>`;
          })
          .join('')}</ul>
    ${feedAll.length > feed.length ? `<button class="btn small" id="lMore" style="margin-top:12px">Show earlier activity</button>` : ''}`
      : '<p class="muted">Nothing has happened yet.</p>'
  }</section>
  <section class="block"><h2>Leave ${esc(L.name)}</h2><p class="hint" style="margin-top:-4px">Your stock is delisted and everyone holding it is paid the current price for their shares. Your cash and holdings here are gone. Your grades and other leagues aren't affected.</p>
   <button class="btn ghost" id="lLeave">Leave league</button></section>`;
}
function bindLeague() {
  if (S.league?.school_id)
    schoolOf(S.league.school_id).then((x) => {
      const t = $('#lgSchool');
      if (t && x) t.textContent = x.name;
    });
  if (!isCommish() && !(S.active in S.staffOf))
    checkStaff(S.active).then((v) => {
      if (v && route() === 'league') renderView();
    });
  const mg = $('#lManage');
  if (mg)
    mg.onclick = () => {
      S.ui.manage = !S.ui.manage;
      renderView();
    };
  const more = $('#lMore');
  if (more)
    more.onclick = () => {
      S.ui.feedAll = true;
      renderView();
    };
  for (const b of document.querySelectorAll('[data-kick]'))
    b.onclick = (e) => {
      e.stopPropagation();
      const p = S.byId[b.dataset.kick];
      const held = S.holdings
        .filter((h) => h.stock_id === p.id && h.owner_id !== p.id)
        .reduce((a, h) => a + h.shares, 0);
      dialog({
        title: `Remove ${p.display_name}?`,
        ok: 'Remove player',
        okClass: 'sell',
        body: `<p>${tk(p)} will be delisted. Its ${held} outside shares are paid out at ${money(p.price)} each, so nobody loses their investment. ${esc(p.display_name)} can't rejoin unless you allow them back from the Removed players list.</p>`,
        onOk: async () => {
          const { error } = await sb.rpc('kick_player', { p_player: p.id });
          if (error) throw error;
          toast(`${p.ticker} removed`);
          await loadAll();
          render();
        },
      });
    };

  $('#lRules')?.addEventListener('click', () => rulesDialog(S.league));
  $('#lExtras')?.addEventListener('click', () => featuresDialog(S.league));
  $('#lCode')?.addEventListener('click', () =>
    dialog({
      title: 'Make a new invite code?',
      ok: 'New code',
      body: `<p>The old code (${esc(S.league.code)}) stops working right away. Anyone already in stays in. Share the new code with people you still want to invite.</p>`,
      onOk: async () => {
        const { data, error } = await sb.rpc('new_invite_code', { p_league: S.league.id });
        if (error) throw error;
        toast(`New code: ${data}`, false, { title: 'Locks changed', scrawl: 'fresh keys.' });
        await loadAll();
        render();
      },
    }),
  );
  for (const b of document.querySelectorAll('[data-req]'))
    b.onclick = async () => {
      const r = S.requests.find((x) => x.user_id === b.dataset.req),
        ok = b.dataset.ok === '1';
      const { error } = await busy(b, ok ? 'Letting in…' : 'Turning away…', () =>
        sb.rpc('answer_request', { p_league: S.league.id, p_user: r.user_id, p_approve: ok }),
      );
      if (error) return toast(msgOf(error), true);
      toast(ok ? `${r.ticker} is listed` : `Turned away ${r.display_name}`);
      await loadAll();
      render();
    };
  for (const b of document.querySelectorAll('[data-unban]'))
    b.onclick = async () => {
      const { error } = await busy(b, 'Working…', () =>
        sb.rpc('unban_player', { p_league: S.league.id, p_user: b.dataset.unban }),
      );
      if (error) return toast(msgOf(error), true);
      toast('They can rejoin now');
      await loadAll();
      render();
    };
  $('#lLeave').onclick = () => {
    const L = S.league,
      held = S.holdings
        .filter((h) => h.stock_id === S.me.id && h.owner_id !== S.me.id)
        .reduce((a, h) => a + h.shares, 0);
    dialog({
      title: `Leave ${L.name}?`,
      ok: 'Leave league',
      okClass: 'sell',
      body: `<p>Your ${esc(S.me.ticker)} stock is delisted and its ${held} outside shares are paid out at ${money(S.me.price)} each. You lose your ${money(S.standings[S.me.id]?.nw)} net worth in this league. This can't be undone, but you can rejoin later as a brand-new stock.</p>${isCommish() && S.players.length > 1 ? '<p>You run this league, so the longest-standing member takes over.</p>' : ''}`,
      onOk: async () => {
        const { error } = await sb.rpc('leave_league', { p_league: L.id });
        if (error) throw error;
        toast(`You left ${L.name}`);
        S.active = null;
        store.del('ps-active');
        await loadAll();
        subscribe();
        location.hash = S.me ? '#market' : '#leagues';
        render();
      },
    });
  };
}

/* ---------- LEAGUES HUB ---------- */
function viewHub() {
  const lobby = !S.mine.length;
  const pub = S.publicLeagues.filter((l) => !l.joined);
  return `<div class="head"><h1>${lobby ? 'Pick a league to play in' : 'All your leagues'}</h1>
    ${S.isAdmin ? '<p><a class="btn small" href="#admin">Front office</a></p>' : ''}<p>${lobby ? "Join a friend's league with their invite code, hop into a public league, or start your own." : 'Each league has its own cash, prices and shareholders, so money never moves between leagues. Your grades count in all of them.'}</p></div>
  <div class="panel hub-school"><p style="margin:0">${S.account?.school ? `<b>Your school:</b> ${schoolLine(S.account.school)}` : store.get(onbKey()) === 'unaffiliated' ? "You're playing without a school, so here are the public leagues, biggest first." : 'Pick your school to see the leagues your classmates are in.'}</p>
   <a class="btn small" href="#school">${S.account?.school ? 'Leagues at my school' : 'Find my school'}</a></div>
  ${
    lobby
      ? ''
      : `<div class="scroll"><table class="stack"><thead><tr><th>League</th><th>You</th><th class="n">Net worth</th><th class="n">Rank</th><th></th></tr></thead><tbody>
    ${S.mine
      .map((p) => {
        const L = S.leagues[p.league_id],
          st = S.myStand[p.league_id] || {};
        return `<tr class="click ${p.league_id === S.active ? 'me' : ''}" data-switch="${esc(p.league_id)}" tabindex="0"><td>${lg(L)} <span class="tag">${L?.is_public ? 'Public' : 'Private'}</span></td><td>${tk(p)}</td><td class="n">${money(st.nw)}</td><td class="n">${st.rank ? `${ord(st.rank)} of ${st.of}` : '–'}</td><td class="n">${p.league_id === S.active ? '<span class="tag">You\'re here</span>' : '<span class="muted">Open</span>'}</td></tr>`;
      })
      .join('')}
  </tbody></table></div><p class="hint">${S.mine.length}/5 leagues.</p>`
  }
  ${S.myRequests.length ? `<section class="block"><h2>Waiting for approval</h2><ul class="list">${S.myRequests.map((r) => `<li><span class="grow">${lg(S.leagues[r.league_id] || { name: 'A league', hue: 0 })}<br><span class="muted" style="font-size:13px">as ${esc(r.ticker)} · asked ${ago(r.created_at)}</span></span><button class="btn small ghost" data-cancelreq="${esc(r.league_id)}">Cancel request</button></li>`).join('')}</ul><p class="hint">The commissioner lets people in. You'll see the league in your list once they do.</p></section>` : ''}
  <div class="grid2">
   <section class="block" style="margin-top:20px"><h2>Public leagues</h2><p class="hint" style="margin:-6px 0 10px">Only public leagues are listed here, most players first.</p>
    ${
      pub.length
        ? `<ul class="list">${pub.map((l) => `<li><span class="grow">${lg(l)}<br><span class="muted" style="font-size:0.875rem">${esc(l.description || 'No description')}</span>${l.school_name ? `<br><span class="muted" style="font-size:0.8125rem">${esc(l.school_name)}${l.school_place ? ' · ' + esc(l.school_place) : ''}</span>` : ''}</span><span class="tag">${playersText(l.members, rulesOf(l).max_players)}</span>${l.needs_password ? '<span class="tag">Password</span>' : ''}<span class="tag">${money(l.start_cash)} start</span>${rulesBadge(rulesOf(l))}${l.google_only ? '<span class="tag">Google only</span>' : ''}${l.require_screenshot ? '<span class="tag">Screenshots (beta)</span>' : ''}${!noLimit(rulesOf(l).max_players) && l.members >= rulesOf(l).max_players ? '<button class="btn small" disabled>Full</button>' : `<button class="btn small primary" data-joinpub="${esc(l.id)}">Join</button>`}${S.isAdmin ? `<a class="btn small ghost" href="#host/${esc(l.id)}">Join as admin</a>` : ''}</li>`).join('')}</ul>`
        : '<p class="muted">No public leagues to join right now. Start one and make it public.</p>'
    }</section>
   <div style="margin-top:20px;display:grid;gap:20px">
    <form class="panel" id="joinForm" novalidate><h2>Join with a code</h2>
     <label for="jCode">Invite code</label><input type="text" id="jCode" maxlength="6" autocapitalize="characters" spellcheck="false" placeholder="ABC234">
     <p class="err" id="jErr" role="alert"></p><button class="btn primary" style="width:100%">Find league</button>${S.isAdmin ? '<button type="button" class="btn ghost" id="jAdmin" style="width:100%;margin-top:8px">Join as admin</button>' : ''}</form>
    <form class="panel" id="newForm" novalidate><h2>Start a league</h2>
     <label for="nName">League name</label><input type="text" id="nName" maxlength="40" placeholder="Grade 8 Bulls">
     <label for="nDesc">Description (optional)</label><input type="text" id="nDesc" maxlength="140" placeholder="Our homeroom's market">
     <label>League colour</label>${swatchHTML('nhue', 215)}
     <label for="nCash">Starting cash (P$)</label><input type="number" id="nCash" min="1000" max="1000000" step="1000" value="10000" inputmode="numeric">
     <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${[5000, 10000, 25000, 100000, 1000000].map((v) => `<button type="button" class="btn small ghost" data-cash="${v}">${money(v).replace('.00', '')}</button>`).join('')}</div>
     <p class="hint">Any whole amount from P$1,000 to P$1,000,000. It can't change once the league starts.</p>
     <label for="nRules">House rules</label><select id="nRules">${Object.entries(PRESETS)
       .map(([k, v]) => `<option value="${k}">${v.name}: ${v.blurb}</option>`)
       .join(
         '',
       )}</select><p class="hint" id="nRulesNote" hidden style="margin-top:4px">Screenshot leagues always use Strict rules.</p>
     <p class="hint" style="margin-top:4px">You can fine-tune each limit later from the League page.</p>
     <label class="toggle"><input type="checkbox" id="nPub"> Public: anyone can find and join</label>
     <label class="toggle"><input type="checkbox" id="nGoog"> Google accounts only: players must sign in with Google</label>
     <label class="toggle"><input type="checkbox" id="nShot"> Requires Screenshot (Beta): every grade needs a PowerSchool screenshot</label>
     <p class="hint" style="margin-top:4px">Players scan their PowerSchool homepage to join (it sets their classes and averages), and every mark they file is read from a screenshot. Screenshots are read on each player's device and never uploaded, so nobody (including you) can see them. This can't be changed once the league is made.</p>
     <p class="err" id="nErr" role="alert"></p><button class="btn primary" style="width:100%">Next: set up your stock</button></form>
   </div>
  </div>`;
}
/* ---- house rules editor: every limit is checked as you type, with its allowed range and the preset it fits ---- */
const rxRange = (k) =>
  `${ruleAmt(k, RULE_INFO[k].min)} to ${NO_LIMIT_RULES.includes(k) ? 'no limit' : ruleAmt(k, RULE_INFO[k].max)}`;
function rxField(k, v, label = RULE_INFO[k].label) {
  const I = RULE_INFO[k],
    nl = NO_LIMIT_RULES.includes(k),
    off = nl && Number(v) >= I.max;
  return `<div class="rx-field"><label for="r-${k}">${label}</label>
   <div class="rx-row"><input type="number" id="r-${k}" data-rule="${k}" min="${I.min}" max="${I.max}" step="${I.step}" value="${off ? '' : esc(v)}" ${off ? 'disabled placeholder="No limit"' : ''} inputmode="decimal" aria-describedby="rn-${k}">${nl ? `<label class="rx-nolim"><input type="checkbox" data-nolim="${k}" ${off ? 'checked' : ''}> No limit</label>` : ''}</div>
   <p class="rx-note" id="rn-${k}"></p></div>`;
}
function rulesFields(r) {
  return `<div class="tabs" role="tablist" aria-label="Presets" style="margin-bottom:10px">${Object.entries(PRESETS)
    .map(
      ([k, v]) =>
        `<button type="button" role="tab" data-preset="${k}" aria-selected="${presetOf(r) === k}">${v.name}</button>`,
    )
    .join('')}</div>
   <div class="rx-status" id="rBlurb" aria-live="polite"></div>
   <div class="rx-grid">${PRESET_KEYS.map((k) => rxField(k, r[k])).join('')}</div><input type="hidden" id="r-max_players" data-rule="max_players" value="${r.max_players}">
   <h3 style="font-size:0.9375rem;margin:16px 0 0">Market</h3>
   <div class="rx-grid">
    ${rxField('baseline_n', r.baseline_n, "Each student's usual = average of their last … marks")}
    ${rxField('noise_pct', r.noise_pct, 'Biggest nudge (%)')}
    <div class="rx-field"><label for="r-noise_hours">Noise runs</label><select id="r-noise_hours" data-rule="noise_hours">${NOISE_EVERY.map((h) => `<option value="${h}" ${Number(r.noise_hours) === h ? 'selected' : ''}>${h ? `every ${h === 1 ? 'hour' : h + ' hours'}` : 'off'}</option>`).join('')}</select></div>
   </div>
   <h3 style="font-size:0.9375rem;margin:16px 0 0">Trading</h3>
   <div class="rx-grid">${rxField('cooldown', r.cooldown, 'Seconds between trades')}${rxField('fee', r.fee, 'Trading fee (%)')}</div>
   <p class="hint">Each player can make one trade (stock or index fund) per this many seconds, and every buy or sell costs this share of the order. Together they stop bots and rapid flipping from out-trading real players. 0 turns either one off.</p>
   <p class="hint">Fewer marks in the usual make it react fast to recent results; more make it steady, so one mark barely moves it. Market noise randomly nudges every stock up or down by at most this much on the schedule you pick (7 AM to 10 PM), and buying or selling a stock pushes its price 0.05% per share. Both fade back toward the grade-based price over about a day.</p>
   <p class="hint">Biggest rise from one filing: +200% means a stock can at most triple on one mark, and at most lose two thirds. Dividend payout is the share of each student's hidden weekly earnings paid to shareholders every Friday. Grade scaling multiplies every mark's move before the caps. Below 1× makes stocks steadier; above 1× makes them more volatile. The player limit (no limit by default) is under League settings → Players.</p>
   <div class="rx-risk" id="rRisk" hidden></div>`;
}
// the rule keys (of the preset ones) that are past Fair play, so they make a league Chaos
const pastFair = (r) =>
  PRESET_KEYS.filter((k) => (k === 'hold_hours' ? r[k] < PRESETS.fair[k] : r[k] > PRESETS.fair[k]));
function rxHint(k, v) {
  if (!PRESET_KEYS.includes(k)) return { t: rxRange(k) + '.' };
  const lo = k === 'hold_hours',
    F = PRESETS.fair[k],
    St = PRESETS.strict[k];
  const lim = (x) => (lo ? 'at least ' : 'up to ') + (x >= RULE_INFO[k].max ? 'no limit' : ruleAmt(k, x));
  if (lo ? v < F : v > F) return { warn: true, t: `⚠ Past Fair play (${lim(F)}), so this makes the league Chaos.` };
  return {
    t: `${rxRange(k)}. ${F === St ? `Fair play and Strict: ${lim(F)}.` : `Fair play: ${lim(F)}. Strict: ${lim(St)}.`}`,
  };
}
function readRules() {
  // a cleared field is invalid (NaN), not 0: Number('') would quietly save e.g. a 0 h hold time
  const val = (k) => {
    if (document.querySelector(`[data-nolim="${k}"]`)?.checked) return RULE_INFO[k].max;
    const v = $('#r-' + k).value.trim();
    return v === '' ? NaN : Number(v);
  };
  return Object.fromEntries(RULE_KEYS.map((k) => [k, val(k)]));
}
const rulesProblems = (r) => RULE_KEYS.map((k) => ({ k, msg: ruleProblem(k, r[k]) })).filter((p) => p.msg);
function checkRules(r) {
  const bad = rulesProblems(r);
  if (!bad.length) return;
  const i = $('#r-' + bad[0].k);
  if (i && !i.disabled && i.type !== 'hidden') i.focus();
  throw new Error(
    `${bad.length === 1 ? 'Fix the marked limit' : `Fix the ${bad.length} marked limits`} first. ${RULE_INFO[bad[0].k].label}: ${bad[0].msg}`,
  );
}
// what saving these rules loosens, compared with the league's current ones (shown before saving, not after)
function rulesRisk(L, r) {
  const from = regPreset(L),
    to = presetOf(r),
    cur = rulesOf(L),
    lines = [];
  const nm = (k) => PRESETS[k]?.name || k;
  if (from !== to)
    lines.push(
      `Your league changes from ${nm(from)} to ${nm(to)}.` +
        ({
          chaos:
            " Leveraged funds can go up to 999999×, leveraged ETFs on player stocks are allowed, bear positions turn on unless you've turned them off, player reports switch off, and players can create funds if that's on.",
          fair: ' Leveraged funds are capped at 5×.',
          strict: ' Leveraged funds are capped at 3×; bear positions are off.',
        }[to] || '') +
        ' Existing funds above the new cap stay listed until you close them.',
    );
  const up = ['grade_scale', 'filings_day', 'move_cap', 'daily_cap', 'position_cap', 'dividend'],
    down = ['hold_hours', 'cooldown', 'fee'];
  const loose = [
    ...up.filter((k) => Number(r[k]) > Number(cur[k])),
    ...down.filter((k) => Number(r[k]) < Number(cur[k])),
  ];
  if (loose.length)
    lines.push(
      'Looser limits: ' +
        loose.map((k) => `${RULE_INFO[k].label} ${ruleText(k, cur[k])} → ${ruleText(k, r[k])}`).join('; ') +
        '.',
    );
  return {
    lines,
    chaos: to === 'chaos' && from !== 'chaos',
    loose: loose.length > 0 || (from !== to && to === 'chaos'),
  };
}
// o: { L: league being edited (for the warning), school: Chaos not allowed, locked: screenshot league (Strict only) }
function bindRulesFields(o = {}) {
  const body = $('#dlgBody'),
    okb = $('#dlgOk');
  if (o.locked) {
    for (const b of document.querySelectorAll('[data-preset]')) b.disabled = b.dataset.preset !== 'strict';
    for (const k of PRESET_KEYS) {
      const i = $('#r-' + k),
        c = document.querySelector(`[data-nolim="${k}"]`);
      if (c) c.checked = false;
      i.value = PRESETS.strict[k];
      i.disabled = true;
      i.placeholder = '';
      if (c) c.disabled = true;
    }
  }
  if (o.school) {
    const c = document.querySelector('[data-preset="chaos"]');
    if (c) {
      c.disabled = true;
      c.title = "School leagues can't use Chaos rules";
    }
  }
  const setNoLimit = (k, on, back) => {
    const i = $('#r-' + k),
      c = document.querySelector(`[data-nolim="${k}"]`);
    if (!c) return;
    c.checked = on;
    if (on) {
      if (i.value !== '') i.dataset.prev = i.value;
      i.value = '';
      i.placeholder = 'No limit';
    } else {
      i.placeholder = '';
      if (i.value === '') i.value = back ?? i.dataset.prev ?? PRESETS.fair[k] ?? RULE_INFO[k].min;
    }
    i.disabled = on || !!o.locked;
  };
  const sync = () => {
    const r = readRules(),
      bad = rulesProblems(r);
    for (const i of body.querySelectorAll('input[type=number][data-rule]')) {
      const k = i.dataset.rule,
        msg = ruleProblem(k, r[k]),
        h = msg ? { bad: true, t: msg } : rxHint(k, r[k]),
        n = $('#rn-' + k);
      i.setAttribute('aria-invalid', !!msg);
      n.textContent = h.t;
      n.classList.toggle('rx-bad', !!h.bad);
      n.classList.toggle('rx-warn', !!h.warn);
    }
    const k = bad.length ? null : presetOf(r);
    for (const b of document.querySelectorAll('[data-preset]')) b.setAttribute('aria-selected', b.dataset.preset === k);
    const st = $('#rBlurb');
    let html, cls;
    if (bad.length) {
      cls = 'rx-bad';
      html = `<b>${bad.length === 1 ? '1 limit needs' : bad.length + ' limits need'} fixing</b> before you can save. Each one says what's allowed.`;
    } else if (o.locked) {
      html = `<b>Strict</b>, always: screenshot leagues can't change these limits. You can still change the market and trading settings here.`;
    } else if (k === 'chaos') {
      const why = pastFair(r).map((x) => RULE_INFO[x].label.toLowerCase());
      cls = o.school ? 'rx-bad' : 'rx-warn';
      html = o.school
        ? `<b>School leagues can't use Chaos rules.</b> Bring ${esc(andJoin(why))} back within Fair play, or unlink the school in League settings first.`
        : `These limits make a <b>Chaos</b> league${why.length ? ` because ${esc(andJoin(why))} ${why.length === 1 ? 'is' : 'are'} past Fair play` : ''}. ${esc(PRESETS.chaos.blurb)}`;
    } else html = `These limits make a <b>${esc(PRESETS[k].name)}</b> league. ${esc(PRESETS[k].blurb)}`;
    st.className = 'rx-status' + (cls ? ' ' + cls : '');
    st.innerHTML = html;
    const box = $('#rRisk');
    const risk = o.L && !bad.length && !(o.school && k === 'chaos') ? rulesRisk(o.L, r) : { lines: [] };
    box.hidden = !risk.lines.length;
    box.innerHTML = risk.lines.length
      ? `<p class="rx-risk-h">${risk.loose ? '<span aria-hidden="true">⚠</span> Saving loosens the rules. Players could make huge, unfair gains.' : "Saving changes your league's preset."}</p><ul>${risk.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul><p>Everyone in the league sees the change.</p>`
      : '';
    if (o.L && !okb.disabled)
      okb.textContent = risk.chaos ? 'Switch to Chaos' : risk.loose ? 'Save looser rules' : 'Save rules';
  };
  for (const b of document.querySelectorAll('[data-preset]'))
    b.onclick = () => {
      const P = PRESETS[b.dataset.preset];
      for (const k of PRESET_KEYS) {
        if (NO_LIMIT_RULES.includes(k) && P[k] >= RULE_INFO[k].max) setNoLimit(k, true);
        else {
          setNoLimit(k, false, P[k]);
          $('#r-' + k).value = P[k];
        }
      }
      $('#dlgErr').textContent = '';
      sync();
    };
  body.oninput = sync;
  body.onchange = (e) => {
    const k = e.target.dataset?.nolim;
    if (k) {
      setNoLimit(k, e.target.checked);
      if (!e.target.checked) $('#r-' + k).focus();
    }
    sync();
  };
  sync();
}
const rulesArgs = (L, r) => ({
  p_league: L,
  p_filings_day: Math.round(r.filings_day),
  p_move_cap: r.move_cap,
  p_daily_cap: r.daily_cap,
  p_hold_hours: r.hold_hours,
  p_position_cap: Math.round(r.position_cap),
  p_dividend: r.dividend,
  p_grade_scale: r.grade_scale ?? 1,
  p_max_players: Math.round(r.max_players ?? 1000000),
});
function viewLeagueSettings() {
  const L = S.league;
  if (!L) return '<div class="head"><h1>No league selected</h1></div>';
  if (!isCommish()) {
    if (S.staffOf[L.id])
      return `<div class="head"><p style="margin:0"><a href="#league">League</a> / Settings</p><h1>League settings</h1><p>As a co-owner you can change the player limit. Everything else is up to the league's owner.</p></div><div class="set-grid">${playersPanelHTML(L)}</div>`;
    if (!(L.id in S.staffOf))
      checkStaff(L.id).then((v) => {
        if (v && route() === 'lset') renderView();
      });
    return `<div class="head"><p style="margin:0"><a href="#league">League</a> / Settings</p><h1>League settings</h1><p>Only the league's owner and co-owners can change settings.</p></div>`;
  }
  const r = rulesOf(L),
    pre = regPreset(L),
    strict = pre === 'strict',
    preName = pre === 'custom' ? 'Custom rules' : PRESETS[pre].name;
  const sw = (id, on, title, desc, dis) =>
    `<label class="toggle" style="align-items:flex-start"><input type="checkbox" id="${id}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}><span><b>${title}</b><br><span class="muted" style="font-weight:500">${desc}</span></span></label>`;
  return `<div class="head"><p style="margin:0"><a href="#league">League</a> / Settings</p><h1>League settings</h1><p>Changes are posted to the league so everyone knows the rules they're playing under.</p></div>
  <div class="set-grid">
   <section class="panel"><h2>General</h2><p class="hint" style="margin-top:0">${esc(L.name)} · ${L.is_public ? 'Public' : 'Private'}${L.require_approval ? ' · Approval needed' : ''}${L.google_only ? ' · Google only' : ''}</p>
     <button class="btn" id="sGeneral">Name, colour and joining</button></section>
   <section class="panel"><h2 style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">House rules ${rulesBadge(r)}</h2><p class="hint" style="margin-top:0">${pre === 'custom' ? 'Custom limits.' : PRESETS[pre].blurb}</p>
     <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="sRules">Edit house rules</button><button class="btn ghost" id="sExtras">Chart extras</button></div></section>
   <section class="panel"><h2>Fair play</h2>
     <p class="hint" style="margin-top:0">${strict ? 'Strict leagues always have every fair-play rule on. Switch the house rules to another preset to change them.' : pre === 'chaos' ? 'Chaos leagues start with these off. Turn on any you want.' : `${esc(preName)} leagues start with these on. Turn off any you don't want.`}</p>
     ${REGS.map(([k, t, d]) => sw('reg-' + k, regOn(L, k), t, d, strict)).join('')}
     ${strict ? '' : '<button class="btn primary" id="sRegs" style="margin-top:10px">Save fair-play rules</button>'}</section>
   <section class="panel"><h2>Index funds</h2>
     ${sw('sFund', L.rule_index_fund !== false, 'Index fund', 'Players can buy one share that follows the whole league. Closing it stops new buys; holders can still sell.')}
     <button class="btn primary" id="sFunds" style="margin-top:10px">Save funds</button></section>
   <section class="panel"><h2>Leveraged funds</h2>
     <p class="hint" style="margin-top:0">Up to ${fmtMult(maxLev(L))}× in ${esc(preName)} leagues${pre === 'chaos' ? '' : '. ETFs on player stocks are Chaos-only'}. New funds list at P$100.</p>
     ${(S.levFunds || []).length ? `<ul class="list">${S.levFunds.map((f) => `<li>${levChip(f)}<span class="nm">${esc(f.name)}</span><span class="num muted" style="margin-left:auto">${money(f.price)}</span><button type="button" class="btn small ghost" data-levtoggle="${f.id}">${f.open ? 'Close' : 'Reopen'}</button>${S.levDelOn ? `<button type="button" class="btn small ghost" data-levdel="${f.id}" aria-label="Delete ${esc(f.name)}">Delete</button>` : ''}</li>`).join('')}</ul>` : '<p class="muted">None yet.</p>'}
     <button class="btn" data-levcreate style="margin-top:10px">Create a leveraged fund</button>
     ${pre === 'chaos' ? sw('sPlayers', L.allow_player_funds === true, 'Players can create their own', 'Anyone in the league can list leveraged index funds and leveraged ETFs on any player stock, up to 999999×.') + '<button class="btn primary" id="sPlayersSave" style="margin-top:10px">Save</button>' : ''}</section>
   <section class="panel"><h2>Bear positions</h2>
     <p class="hint" style="margin-top:0">${strict ? 'Strict leagues never allow bear positions. Switch the house rules to another preset to offer them.' : esc(bearRulesText(bearRules(L))) + (pre === 'chaos' ? ' On by default in Chaos leagues.' : ' Off until you turn it on.')}</p>
     ${sw('sBears', bearRules(L).on, 'Allow bear positions', "Players can bet that someone else's stock will fall, risking only what they put up. Nobody sees who holds them. Turning this off stops new ones; open ones stay until they close or expire.", strict)}
     ${strict ? '' : '<button class="btn primary" id="sBearsSave" style="margin-top:10px">Save</button>'}</section>
   ${(() => {
     const okPre = pre === 'strict' || pre === 'fair';
     return `<section class="panel"><h2>Player reports for league staff</h2>
     <p class="hint" style="margin-top:0">${okPre ? "Lets you and your co-leagues click any player's name or ticker to open a read-only report: their flags, suspicious patterns, trades, filings, holdings and graphs. Players never see this. Off until you turn it on." : "Only Strict and Fair play leagues can use player reports. Chaos leagues can't turn this on."}</p>
     ${sw('sInspect', okPre && !!L.staff_inspect, 'Allow player reports for the commissioner and co-leagues', 'Read-only. Nobody can trade or change anything from a report.', !okPre)}
     ${okPre ? '<button class="btn primary" id="sInspectSave" style="margin-top:10px">Save</button>' : ''}</section>`;
   })()}
   ${playersPanelHTML(L)}
   ${schoolPanelsHTML(L)}
  </div>`;
}
function bindLeagueSettings() {
  const L = S.league;
  if (!L) return;
  if (!isCommish()) {
    if (S.staffOf[L.id]) bindPlayersPanel(L);
    return;
  }
  bindSchoolPanels(L);
  $('#sGeneral')?.addEventListener('click', generalDialog);
  $('#sRules')?.addEventListener('click', () => rulesDialog(S.league));
  $('#sExtras')?.addEventListener('click', () => featuresDialog(S.league));
  const rg = $('#sRegs');
  if (rg)
    rg.onclick = async () => {
      const v = (k) => $('#reg-' + k).checked;
      {
        const off = REGS.filter(([k]) => regOn(L, k) && !v(k));
        if (
          off.length &&
          !(await riskConfirm(
            'Turn off fair-play protections?',
            off
              .map(([k, t, d]) => `${t} turns off. Right now: ${d}`)
              .concat(['Players could pump and dump their own stock or trade around their own grade filings.']),
            'Turn them off',
          ))
        )
          return;
      }
      const { data, error } = await busy(rg, 'Saving…', () =>
        sb.rpc('set_regulations', {
          p_league: L.id,
          p_quiet_file: v('quiet_file'),
          p_quiet_buy: v('quiet_buy'),
          p_own_cap: v('own_cap'),
          p_lev_quiet: v('lev_quiet'),
        }),
      );
      if (error) {
        toast(msgOf(error), true);
        return;
      }
      toast(data?.changed ? 'Fair-play rules saved. Everyone in the league sees the change.' : 'Nothing changed.');
      await loadAll();
      render();
    };
  for (const b of document.querySelectorAll('[data-levtoggle]'))
    b.onclick = async () => {
      const f = S.levById[Number(b.dataset.levtoggle)];
      if (
        !f.open &&
        Number(f.mult) > maxLev(L) &&
        !(await riskConfirm(
          'Reopen a fund above the cap?',
          [
            `${f.name} is ${fmtMult(f.mult)}×, above this league's ${fmtMult(maxLev(L))}× cap.`,
            'Players could buy into it again and make or lose huge amounts.',
          ],
          'Reopen it',
        ))
      )
        return;
      const { error } = await busy(b, '…', () => sb.rpc('set_lev_open', { p_fund: f.id, p_open: !f.open }));
      if (error) {
        toast(msgOf(error), true);
        return;
      }
      await loadAll();
      render();
    };
  for (const b of document.querySelectorAll('[data-levdel]'))
    b.onclick = () => {
      const f = S.levById[Number(b.dataset.levdel)];
      if (!f) return;
      dialog({
        title: `Delete ${f.name}?`,
        ok: 'Delete fund',
        okClass: 'sell',
        body: `<p>${levChip(f)} ${esc(f.name)} is taken off the market for everyone. Anyone who holds it is paid in cash at today's price, ${money(f.price)} a share, with no fee, so nobody loses what it's worth now.</p><p>This can't be undone. Everyone in the league sees it in the rule changes.</p>`,
        onOk: async () => {
          const { data, error } = await sb.rpc('delete_lev_fund', { p_fund: f.id });
          if (error) {
            if (fnMissing(error))
              throw new Error("Deleting funds isn't switched on yet. Close it to new buys instead.");
            throw error;
          }
          const n = Number(data?.holders) || 0;
          toast(
            `${f.name} deleted.${n ? ` ${n} holder${n === 1 ? ' was' : 's were'} paid ${money(data.paid)} in cash.` : ''}`,
          );
          await loadAll();
          render();
        },
      });
    };
  const si = $('#sInspectSave');
  if (si)
    si.onclick = async () => {
      const on = $('#sInspect').checked;
      if (on === !!L.staff_inspect) {
        toast('Nothing changed.');
        return;
      }
      const { error } = await busy(si, 'Saving…', () => sb.rpc('set_staff_inspect', { p_league: L.id, p_on: on }));
      if (error) {
        toast(msgOf(error), true);
        return;
      }
      toast(on ? 'Player reports are on for you and your co-leagues.' : 'Player reports are off.');
      S.inspectKey = null;
      await loadAll();
      render();
    };
  const bs = $('#sBearsSave');
  if (bs)
    bs.onclick = async () => {
      const on = $('#sBears').checked;
      if (on === bearRules(L).on) {
        toast('Nothing changed.');
        return;
      }
      if (
        on &&
        !(await riskConfirm(
          'Allow bear positions?',
          [
            "Players can secretly bet that someone else's stock will fall.",
            regPreset(L) === 'chaos'
              ? 'In Chaos leagues there are no limits on size, count or length.'
              : 'Limits for this preset still apply.',
            'Players could team up to profit from a friend filing a bad grade on purpose.',
          ],
          'Allow bears',
        ))
      )
        return;
      const { error } = await busy(bs, 'Saving…', () => sb.rpc('set_bears', { p_league: L.id, p_on: on }));
      if (error) {
        toast(msgOf(error), true);
        return;
      }
      toast('Saved. Everyone in the league sees the change.');
      await loadAll();
      render();
    };
  const ps = $('#sPlayersSave');
  if (ps)
    ps.onclick = async () => {
      const on = $('#sPlayers').checked;
      if (on === (L.allow_player_funds === true)) {
        toast('Nothing changed.');
        return;
      }
      if (
        on &&
        !(await riskConfirm(
          'Let players create leveraged funds?',
          [
            'Anyone in the league can list funds up to 999999×, including ETFs on their own stock.',
            "One grade filing could swing a fund's price enormously and wreck or inflate balances.",
            'You can close or delete funds afterwards, but trades already made stay.',
          ],
          'Let players create funds',
        ))
      )
        return;
      const { error } = await busy(ps, 'Saving…', () => sb.rpc('set_player_funds', { p_league: L.id, p_on: on }));
      if (error) {
        toast(msgOf(error), true);
        return;
      }
      toast('Saved. Everyone in the league sees the change.');
      await loadAll();
      render();
    };
  const fb = $('#sFunds');
  if (fb)
    fb.onclick = async () => {
      const f = $('#sFund').checked;
      let changed = false;
      try {
        await busy(fb, 'Saving…', async () => {
          if (f !== (L.rule_index_fund !== false)) {
            const x = await sb.rpc('set_index_fund', { p_league: L.id, p_on: f });
            if (x.error) throw x.error;
            changed = true;
          }
          return {};
        });
      } catch (e) {
        toast(msgOf(e), true);
        return;
      }
      toast(changed ? 'Funds updated. Everyone in the league sees the change.' : 'Nothing changed.');
      await loadAll();
      render();
    };
}
function generalDialog() {
  riskGate._k = null;
  const L = S.league;
  dialog({
    title: 'Name, colour and joining',
    ok: 'Save settings',
    body: `<label for="lName">League name</label><input type="text" id="lName" maxlength="40" value="${esc(L.name)}">
        <label for="lDesc">Description (optional)</label><input type="text" id="lDesc" maxlength="140" value="${esc(L.description || '')}" placeholder="Grade 8 homeroom. Study hard, trade harder.">
        <label>League colour</label>${swatchHTML('lhue', L.hue)}
        <label class="toggle"><input type="checkbox" id="lPub" ${L.is_public ? 'checked' : ''}> Public: anyone can find and join</label>
        <label class="toggle"><input type="checkbox" id="lAppr" ${L.require_approval ? 'checked' : ''}> Approve new members: people ask to join and you let them in</label>
        <label class="toggle"><input type="checkbox" id="lGoog" ${L.google_only ? 'checked' : ''}> Google accounts only: new players must sign in with Google</label>
        <p class="hint">Players already in the league stay, whatever account they use.</p>
        <p class="hint">Starting cash (${money(L.start_cash)}) is set when a league starts and can't change.</p>`,
    onOk: async () => {
      {
        const w = [];
        if ($('#lPub').checked && !$('#lAppr').checked && (L.require_approval || !L.is_public))
          w.push(
            'Anyone can find and join instantly, including alt accounts that can be used to pump stocks or dump cash onto one player.',
          );
        if (w.length) riskGate('gen:' + L.id, w);
      }
      const { error } = await sb.rpc('update_league', {
        p_league: L.id,
        p_name: $('#lName').value,
        p_description: $('#lDesc').value,
        p_hue: Number(radio('lhue') ?? L.hue),
        p_is_public: $('#lPub').checked,
        p_require_approval: $('#lAppr').checked,
      });
      if (error) throw error;
      if ($('#lGoog').checked !== !!L.google_only) {
        const g = await sb.rpc('set_google_only', { p_league: L.id, p_on: $('#lGoog').checked });
        if (g.error) throw g.error;
      }
      toast('League settings saved');
      await loadAll();
      render();
    },
  });
}
function rulesDialog(L) {
  dialog({
    title: `House rules for ${L.name}`,
    ok: 'Save rules',
    body: `<p>Pick a preset or tune each limit. Each limit shows what's allowed as you type, and every change is posted to the league, so players always know the rules they're playing under.</p>${rulesFields(rulesOf(L))}<p class="hint">Index funds and fair-play rules are on the League settings page.</p>`,
    onOpen: () => bindRulesFields({ L, school: !!L.school_id, locked: !!L.require_screenshot }),
    onOk: async () => {
      const r = readRules();
      checkRules(r);
      if (L.school_id && presetOf(r) === 'chaos')
        throw new Error(
          "School leagues can't use Chaos rules. Keep every limit within Fair play, or unlink the school in League settings first.",
        );
      // any loosening was already spelled out in the dialog (#rRisk) before this press, so it saves in one go
      const { data, error } = await sb.rpc('set_league_rules', rulesArgs(L.id, r));
      if (error) throw error;
      const cur = rulesOf(L);
      // the limits are saved by now: if a later part fails, say so and show the saved state behind the dialog
      const partial = (what, e) => {
        loadAll().then(render);
        return new Error(
          `${data.changed ? 'Your limits were saved, but the' : 'The'} ${what} didn't save: ${msgOf(e)}`,
        );
      };
      if (MARKET_KEYS.some((k) => Number(r[k]) !== Number(cur[k]))) {
        const m = await sb.rpc('set_market_rules', {
          p_league: L.id,
          p_baseline_n: Math.round(r.baseline_n),
          p_noise_pct: r.noise_pct,
          p_noise_hours: r.noise_hours,
        });
        if (m.error) throw partial('market settings', m.error);
        data.changed = true;
      }
      if (TRADE_KEYS.some((k) => Number(r[k]) !== Number(cur[k]))) {
        const t = await sb.rpc('set_trade_rules', { p_league: L.id, p_cooldown: Math.round(r.cooldown), p_fee: r.fee });
        if (t.error) throw partial('trading settings', t.error);
        data.changed = true;
      }

      toast(
        data.changed ? 'House rules updated. Everyone sees the change.' : 'No changes.',
        false,
        data.changed ? { title: 'Rulebook amended', scrawl: 'new house, new rules.' } : undefined,
      );
      await loadAll();
      render();
    },
  });
}
function subjectsDialog({ first = false } = {}) {
  if (shotsOn()) return homeDialog();
  const cur = mySubjects(),
    pick = new Set(cur.length ? cur : (S.subj?.suggested || []).filter((x) => !/^zz/i.test(x)));
  const all = () => [...new Set([...COMMON_SUBJECTS, ...cur, ...pick])];
  const locked = S.subj?.next_change,
    freeUntil = S.subj?.free_until;
  const chips = () =>
    all()
      .map((x) => `<button type="button" data-subj="${esc(x)}" aria-pressed="${pick.has(x)}">${esc(x)}</button>`)
      .join('');
  const avg = {},
    known = (x) => S.baselines.find((b) => b.subject === x);
  const avgs = () => {
    const need = [...pick].filter((x) => !known(x)),
      have = [...pick].filter(known);
    return (
      (need.length
        ? `<h3 style="font-size:15px;margin:14px 0 2px">Your current average</h3><p class="hint" style="margin-top:0">Roughly where your mark sits in each class right now. It's your starting point, so your very next mark moves your stock.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px">${need.map((x) => `<div><label for="av-${esc(x)}">${esc(x)}</label><div style="display:flex;align-items:center;gap:6px"><input type="number" id="av-${esc(x)}" data-avg="${esc(x)}" min="0" max="100" step="1" inputmode="numeric" placeholder="78" value="${avg[x] ?? ''}"><span class="muted">%</span></div></div>`).join('')}</div>`
        : '') +
      (have.length
        ? `<p class="hint">Already tracked from your marks: ${have.map((x) => `${esc(x)} ${known(x).ema.toFixed(0)}%`).join(', ')}.</p>`
        : '')
    );
  };
  dialog({
    title: first ? 'What classes are you taking?' : 'Your subjects',
    ok: locked ? 'Close' : 'Save subjects',
    cancel: first ? 'Later' : 'Cancel',
    body: locked
      ? `<p>You take ${cur.map(esc).join(', ')}.</p><p class="hint">Subjects can change once every 30 days. Your next change opens ${new Date(locked).toLocaleDateString([], { month: 'short', day: 'numeric' })}.</p>`
      : `<p>Pick 3 to 10, then add your current average in each. You can only file grades, and create assignments, in these classes.</p>
     <div class="chips" id="sjChips">${chips()}</div>
     <div style="display:flex;gap:8px;align-items:end"><div style="flex:1"><label for="sjNew">Something else</label><input type="text" id="sjNew" maxlength="30" placeholder="Math 20-1, Law, Psychology"></div><button type="button" class="btn ghost" id="sjAdd" style="margin-bottom:2px">Add</button></div>
     <p class="hint" id="sjCount"></p>
     <div id="sjAvgs"></div>
     <p class="hint">${cur.length && freeUntil ? `Free changes until ${new Date(freeUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} today. After that, ` : 'Change them freely for your first day. After that, '}once every 30 days, so new semesters are covered but nobody can invent a subject per filing.</p>`,
    onOpen: () => {
      if (locked) return;
      const count = () => {
        $('#sjCount').textContent =
          `${pick.size} picked${pick.size < 3 ? ` (pick ${3 - pick.size} more)` : pick.size > 10 ? ' (10 is the most)' : ''}`;
        $('#sjAvgs').innerHTML = avgs();
        for (const i of document.querySelectorAll('[data-avg]'))
          i.oninput = () => {
            avg[i.dataset.avg] = i.value;
          };
      };
      const bind = () => {
        for (const b of document.querySelectorAll('#sjChips [data-subj]'))
          b.onclick = () => {
            const x = b.dataset.subj;
            pick.has(x) ? pick.delete(x) : pick.add(x);
            b.setAttribute('aria-pressed', pick.has(x));
            count();
          };
      };
      const add = () => {
        const v = initcap($('#sjNew').value);
        if (v.length < 2) return;
        pick.add(v);
        $('#sjNew').value = '';
        $('#sjChips').innerHTML = chips();
        bind();
        count();
      };
      $('#sjAdd').onclick = add;
      $('#sjNew').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          add();
        }
      });
      bind();
      count();
    },
    onOk: async () => {
      if (locked) return;
      if (pick.size < 3) throw new Error('Pick at least 3 subjects.');
      if (pick.size > 10) throw new Error('Pick at most 10 subjects.');
      const list = [...pick],
        need = list.filter((x) => !known(x));
      const blank = need.filter(
        (x) => avg[x] == null || avg[x] === '' || !(Number(avg[x]) >= 0 && Number(avg[x]) <= 100),
      );
      if (blank.length) throw new Error(`Add your current average (0 to 100) for ${blank.join(', ')}.`);
      const { data, error } = await sb.rpc('set_subjects', {
        p_subjects: list,
        p_averages: list.map((x) => (known(x) ? null : Number(avg[x]))),
      });
      if (error) throw error;
      S.subj = data;
      toast(`${data.subjects.length} subjects on file`, false, { title: 'Prospectus filed', scrawl: 'class act.' });
      await loadAll();
      render();
    },
  });
}
const pwField = () =>
  `<label for="jdPw">League password</label><input type="password" id="jdPw" maxlength="64" autocomplete="off"><p class="hint">The league's owner set a join password. Ask them for it.</p>`;
function joinDialog(title, intro, call, o = {}) {
  const extra =
    (o.code
      ? `<label for="jdCode">Invite code</label><input type="text" id="jdCode" maxlength="6" autocapitalize="characters" spellcheck="false" placeholder="ABC234">`
      : '') + `<div id="jdPwSlot">${o.pw ? pwField() : ''}</div>`;
  dialog({
    title,
    ok: 'List my stock',
    body: `<p>${intro}</p>` + extra + profileFields(defaultProfile()),
    onOpen: () => {
      bindProfilePreview();
      $('#jdCode')?.addEventListener('input', (e) => {
        e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      });
    },
    onOk: async () => {
      const a = profileArgs();
      profileCheck(a);
      const x = { pw: $('#jdPw')?.value || null, code: ($('#jdCode')?.value || '').trim() || null };
      if (o.code && !/^[A-Z0-9]{6}$/.test(x.code || '')) throw new Error('Invite codes are 6 letters and numbers.');
      if ($('#jdPw') && !x.pw) throw new Error('Type the league password.');
      const { data, error } = await call(a, x);
      if (error && /PASSWORD_REQUIRED/.test(msgOf(error))) {
        if (!$('#jdPw')) {
          $('#jdPwSlot').innerHTML = pwField();
          setTimeout(() => $('#jdPw')?.focus(), 30);
        }
        throw new Error('This league needs a password to join. Type it above.');
      }
      if (error && /PowerSchool homepage/i.test(msgOf(error))) {
        toast('This league requires screenshots. Scan your PowerSchool homepage, then join again.', true, {
          title: 'One step first',
        });
        setTimeout(() => homeDialog(), 300);
        return;
      }
      if (error) throw error;
      if (data.pending) {
        toast(`Asked to join ${data.name}. The commissioner will let you in.`, false, {
          title: 'Request sent',
          scrawl: 'fingers crossed.',
        });
        store.del('ps-invite');
        await loadAll();
        o.onDone?.(data);
        return render();
      }
      store.del('ps-invite');
      tour.queue();
      toast(`${a.p_ticker} is listed at P$100.00`);
      await switchLeague(data.league_id);
      location.hash = '#market';
      o.onDone?.(data);
      if (!mySubjects().length) setTimeout(() => subjectsDialog({ first: true }), 400);
    },
  });
}
async function bindHub() {
  for (const tr of document.querySelectorAll('[data-switch]')) {
    const go = () => {
      const id = tr.dataset.switch;
      if (id === S.active) location.hash = '#market';
      else {
        location.hash = '#market';
        switchLeague(id);
      }
    };
    tr.onclick = go;
    tr.onkeydown = (e) => {
      if (e.key === 'Enter') go();
    };
  }
  $('#jCode').addEventListener('input', (e) => {
    e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  });
  if (!$('#jCode').value && store.get('ps-invite')) $('#jCode').value = store.get('ps-invite');
  for (const b of document.querySelectorAll('[data-cancelreq]'))
    b.onclick = async () => {
      const { error } = await busy(b, 'Cancelling…', () => sb.rpc('cancel_request', { p_league: b.dataset.cancelreq }));
      if (error) return toast(msgOf(error), true);
      toast('Request cancelled');
      await loadAll();
      render();
    };
  $('#jAdmin')?.addEventListener('click', async () => {
    const code = $('#jCode').value.trim();
    if (!code) {
      $('#jErr').textContent = 'Enter an invite code.';
      return;
    }
    const { data, error } = await sb.rpc('admin_find_league', { p_code: code });
    if (error) {
      $('#jErr').textContent = msgOf(error);
      return;
    }
    location.hash = '#host/' + data;
  });
  $('#joinForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const code = $('#jCode').value.trim();
    if (!/^[A-Z0-9]{6}$/.test(code)) return ($('#jErr').textContent = 'Invite codes are 6 letters and numbers.');
    joinDialog(
      'Join with code ' + code,
      'Set up your stock for this league. You can use a different name, colour and icon in every league.',
      (a, x) => joinRpc(code, null, a, x.pw),
    );
  });
  for (const b of document.querySelectorAll('[data-joinpub]'))
    b.onclick = () => {
      const l = S.publicLeagues.find((x) => x.id === b.dataset.joinpub);
      joinDialog(
        'Join ' + l.name,
        `You'll start with ${money(l.start_cash)} cash and 20 founder shares.${l.needs_password ? ' The owner set a join password.' : ''}`,
        (a, x) => joinRpc(null, l.id, a, x.pw),
        { pw: !!l.needs_password },
      );
    };
  for (const b of document.querySelectorAll('[data-cash]'))
    b.onclick = () => {
      $('#nCash').value = b.dataset.cash;
    };
  $('#nShot')?.addEventListener('change', (e) => {
    const on = e.target.checked,
      sel = $('#nRules');
    if (!sel) return;
    if (on) {
      sel.dataset.prev = sel.value;
      sel.value = 'strict';
    } else if (sel.dataset.prev) sel.value = sel.dataset.prev;
    sel.disabled = on;
    $('#nRulesNote').hidden = !on;
  });
  $('#newForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#nName').value.trim();
    if (name.length < 2) return ($('#nErr').textContent = 'Give your league a name.');
    const cash = Number($('#nCash').value);
    if (!(cash >= 1000 && cash <= 1000000) || cash !== Math.round(cash))
      return ($('#nErr').textContent = 'Starting cash must be a whole number from P$1,000 to P$1,000,000.');
    const L = {
      p_name: name,
      p_description: $('#nDesc').value.trim() || null,
      p_hue: Number(radio('nhue') || 215),
      p_is_public: $('#nPub').checked,
      p_start_cash: cash,
      p_require_screenshot: $('#nShot').checked,
    };
    // read the rest of the form now: a realtime reload can redraw this page (back to defaults) while the next dialogs are open
    const pre = L.p_require_screenshot ? 'strict' : $('#nRules')?.value || 'fair',
      goog = !!$('#nGoog')?.checked;
    if (L.p_require_screenshot && !S.subj?.home_verified_at) {
      $('#nErr').textContent = 'Screenshot leagues need your PowerSchool homepage scanned first.';
      return homeDialog();
    }
    (async () => {
      if (
        pre === 'chaos' &&
        !(await riskConfirm(
          'Start a Chaos league?',
          [
            'Leveraged funds can go up to 999999×, including ETFs on player stocks.',
            'Bear positions are on with no limits, and there are no caps on filings, price moves or position size.',
            'Players can make or lose absurd amounts quickly. Fair play is the standard choice.',
          ],
          'Make it Chaos',
        ))
      )
        return;
      joinDialog(
        'Your stock in ' + name,
        `You'll run ${esc(name)} as its commissioner and start with ${money(L.p_start_cash)} cash.`,
        async (a) => {
          const r = await sb.rpc('create_league', {
            ...L,
            p_display_name: a.p_display_name,
            p_ticker: a.p_ticker,
            p_player_hue: a.p_player_hue,
            p_icon: a.p_icon,
            p_motto: a.p_motto,
          });
          if (!r.error && goog) {
            const g = await sb.rpc('set_google_only', { p_league: r.data.league_id, p_on: true });
            if (g.error) toast(`League made, but Google-only didn't save: ${msgOf(g.error)}`, true);
          }
          if (r.error || pre === 'fair') return r;
          const x = await sb.rpc('set_league_rules', rulesArgs(r.data.league_id, PRESETS[pre]));
          if (x.error) toast(`League made, but the rules didn't save: ${msgOf(x.error)}`, true);
          return r;
        },
      );
    })();
  });
  // public list loads after first paint
  const { data } = await sb.rpc('list_public_leagues');
  const pubs = (data || [])
    .map((l) => ({ ...l, start_cash: Number(l.start_cash) }))
    .sort((a, b) => b.members - a.members); // most players first
  const fresh = JSON.stringify(pubs) !== JSON.stringify(S.publicLeagues);
  S.publicLeagues = pubs;
  if ((fresh && route() === 'leagues') || (fresh && !S.me)) renderView();
}
