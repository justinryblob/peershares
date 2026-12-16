/* ---------- boot ---------- */
const noSnap = () => null;
let bootStarted = false, // boot() has run at least once
  shownSaved = null; // the account whose saved copy is on screen (instant start), until live data replaces it
// Draws a saved copy of a player's data (instant start). False if it doesn't fit; the live load still comes.
function drawSaved(snap) {
  const uid0 = S.uid;
  try {
    S.uid = snap.uid; // drawing reads S.uid (commissioner checks, onboarding)
    if (!applySnapshot(snap)) {
      S.uid = uid0;
      return false;
    }
    setStale(true);
    show('app');
    study.restore();
    render();
    shownSaved = snap.uid;
    perfMark('cached');
    // if live data takes long (bad connection, or sign-in never answers), say what's on screen
    setTimeout(() => {
      if (shownSaved && freshGate)
        toast('Still getting live prices. What you see is from your last visit.', false, {
          title: 'Hold on',
          scrawl: 'loading…',
        });
    }, 10000);
    return true;
  } catch (e) {
    S.uid = uid0;
    setStale(false);
    staleBarOff();
    return false;
  }
}
async function boot(session) {
  bootStarted = true;
  S.session = session;
  S.uid = session?.user.id ?? null;
  if (shownSaved && shownSaved !== S.uid) {
    // the saved copy on screen isn't this account's (signed out meanwhile, or another account): take it down
    shownSaved = null;
    setStale(false);
    staleBarOff();
    $('#app').hidden = true;
    $('#boot').hidden = false;
  }
  S.staffOf = {}; // co-owner status is per account: don't carry it over to the next one on this device
  if (!session) {
    snapClear(); // logged out: the saved copy of this player's data goes too
    pushNotif.signedOut();
    if (S.chan) {
      sb.removeChannel(S.chan);
      S.chan = null;
    }
    S.me = null;
    S.active = null;
    S.account = null;
    setMode('login');
    show('auth');
    if (S_oauthErr) {
      $('#aGErr').textContent = S_oauthErr;
      S_oauthErr = '';
    }
    return;
  }
  await enterApp();
}
async function enterApp() {
  perfMark('boot');
  const live = loadAll(); // the live load starts now; the saved copy (instant start) only fills the wait
  live.catch(() => {}); // handled below
  let early = shownSaved === S.uid; // already drawn from the saved copy while sign-in was being checked (main.js)
  if (!early && !H.on) {
    const snap = await Promise.race([snapRead(S.uid), live.then(noSnap, noSnap)]);
    if (snap) early = drawSaved(snap);
  }
  try {
    await live;
  } catch (e) {
    shownSaved = null;
    setStale(false);
    staleBarOff();
    show('app');
    $('#view').innerHTML = `<div class="head"><h1>The market is closed for a moment</h1><p>${esc(msgOf(e))}</p></div>`;
    return;
  }
  perfMark('data');
  shownSaved = null;
  setStale(false);
  show('app');
  subscribe();
  if (early) {
    // swap the saved copy for live data without pulling the page out from under someone typing (like queueReload)
    renderChrome();
    const a = document.activeElement;
    if (a && $('#view').contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) pendingView = true;
    else renderView();
  } else {
    study.restore();
    render();
  }
  perfMark('live');
  pushNotif.sync();
  if (S_oauthErr) {
    toast(
      /already|exists|linked/i.test(S_oauthErr)
        ? 'That Google account is already used by another PeerShares account.'
        : S_oauthErr,
      true,
      { title: 'Google' },
    );
    S_oauthErr = '';
  }
  if (S.account?.needs_username) return usernameDialog();
  if (S.me && !mySubjects().length && !sessionStorage.getItem('ps-subj-asked')) {
    sessionStorage.setItem('ps-subj-asked', '1');
    setTimeout(() => subjectsDialog({ first: true }), 600);
  }
}
function usernameDialog() {
  const d = $('#dlg');
  dialog({
    title: 'Pick a username',
    ok: 'Save username',
    cancel: '',
    body: `<p>This is the name other players see. Your Google name and email stay private.</p>
      <label for="unNew">Username</label><input type="text" id="unNew" maxlength="20" autocapitalize="none" spellcheck="false" placeholder="mathlete_maya">
      <p class="hint">3 to 20 letters, numbers or underscores. No real names. It can't be changed later.</p>
      <p class="hint" style="margin-top:14px">Wrong Google account? <button type="button" class="linkbtn" data-logout>Log out</button></p>`,
    onOpen: () => {
      d.oncancel = (e) => e.preventDefault();
      $('#unNew').oninput = (e) => {
        e.target.value = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '');
      };
    },
    onOk: async () => {
      const v = $('#unNew').value.trim();
      if (!/^[a-z0-9_]{3,20}$/.test(v)) throw new Error('Usernames are 3 to 20 letters, numbers or underscores.');
      const { data, error } = await sb.rpc('claim_username', { p_username: v });
      if (error) throw error;
      d.oncancel = null;
      S.account = { ...S.account, username: data, needs_username: false };
      toast(`Welcome, ${data}`, false, { title: 'Account ready', scrawl: "let's trade." });
      render();
      if (S.me && !mySubjects().length) setTimeout(() => subjectsDialog({ first: true }), 400);
    },
  });
}
async function switchLeague(id) {
  S.active = id;
  store.set('ps-active', id);
  S.ui.qty = 1;
  S.ui.board.sel = null;
  S.ui.board.mode = 'view';
  await loadAll();
  subscribe();
  if (/^(stock-|lev-|leagues)/.test(route())) location.hash = '#market'; // those pages belong to the old league
  render();
  window.scrollTo(0, 0);
}
/* Live updates: each change in the league reloads this tab's data (all of it), so:
   - a hidden tab (another tab, a phone in a pocket) only notes it's out of date, and reloads once when it's seen again;
   - a tab that was hidden for over a minute always reloads when it's seen again: a sleeping laptop or phone drops the
     live connection, and changes made meanwhile never arrive (before, only a refresh caught up);
   - reloads asked for while one is running fold into one more afterwards, not one each;
   - changes the server makes for every league at once (hourly market noise, the half-hourly tick) wait a random few
     seconds (spread, ms), so every open tab doesn't hit the database in the same instant. */
let reloadTimer = null,
  pendingView = false,
  reloadStale = false,
  reloading = false,
  reloadAgain = false,
  hiddenAt = document.hidden ? Date.now() : 0;
function queueReload(spread = 0) {
  if (document.hidden) {
    reloadStale = true;
    return;
  }
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(runReload, 400 + Math.random() * spread);
}
async function runReload() {
  if (reloading) {
    reloadAgain = true;
    return;
  }
  reloading = true;
  try {
    await loadAll();
    renderChrome();
    const a = document.activeElement;
    if (a && $('#view').contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) pendingView = true;
    else renderView();
  } catch (e) {
  } finally {
    reloading = false;
    if (reloadAgain) {
      reloadAgain = false;
      queueReload();
    }
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    hiddenAt = Date.now();
    return;
  }
  const away = hiddenAt && Date.now() - hiddenAt > 60000;
  hiddenAt = 0;
  if ((reloadStale || away) && S.uid && !H.on && !freshGate) {
    reloadStale = false;
    queueReload();
  }
});
$('#view').addEventListener('focusout', () => {
  setTimeout(() => {
    if (pendingView && !$('#view').contains(document.activeElement)) {
      pendingView = false;
      renderView();
    }
  }, 50);
});
function subscribe() {
  if (S.chan) {
    sb.removeChannel(S.chan);
    S.chan = null;
  }
  if (!S.active) return;
  const f = 'league_id=eq.' + S.active;
  S.chan = sb
    .channel('league-' + S.active)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'price_events', filter: f }, ({ new: e }) => {
      const p = S.byId[e.player_id];
      if (p && p.user_id !== S.uid && e.event === 'filing')
        feedToast(
          `${p.ticker} ${pctT(Number(e.move_pct))} on ${asgTitle(e.assignment, e.subject) || 'a ' + e.subject + ' ' + String(e.kind || '').toLowerCase()}`,
          false,
          {
            title: 'On the tape',
            scrawl:
              Number(e.move_pct) > 3 ? 'buy buy buy!' : Number(e.move_pct) > 0 ? 'steady gains.' : 'ouch. buy the dip?',
          },
        );
      if (p && p.user_id !== S.uid && e.event === 'study')
        feedToast(`${p.ticker} just studied for ${e.minutes} minutes`, false, {
          title: 'On the tape',
          scrawl: 'grinding.',
        });
      if (!p && e.event === 'ipo')
        feedToast('A new stock just listed in your league', false, { title: 'Fresh IPO', scrawl: 'get in early!' });
      queueReload(e.event === 'noise' || e.event === 'tick' ? 8000 : 0);
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'trades', filter: f }, () => queueReload())
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'index_trades', filter: f }, () =>
      queueReload(),
    )
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'lev_trades', filter: f }, () => queueReload())
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'lev_funds', filter: f }, () => queueReload())
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'league_log', filter: f }, ({ new: g }) => {
      if (g.user_id !== S.uid)
        toast(`New rules: ${g.summary}.`, false, { title: 'House rules changed', scrawl: 'read the fine print.' });
      queueReload();
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'join_requests', filter: f }, ({ new: r }) => {
      if (isCommish())
        toast(`${r.display_name} (${r.ticker}) wants to join`, false, { title: 'At the door', scrawl: 'let them in?' });
      queueReload();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'assignments', filter: f }, () => queueReload())
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'assignment_petitions', filter: f },
      ({ eventType, new: v }) => {
        if (eventType === 'INSERT' && v.proposed_by !== S.uid)
          toast(
            `${v.action === 'delete' ? 'Delete' : 'Change'} "${S.assignments.find((x) => x.id === v.assignment_id)?.title || v.assignment_name}"? Your vote counts.`,
            false,
            { title: 'Motion on the floor', scrawl: 'democracy!' },
          );
        if (eventType === 'UPDATE' && v.status === 'passed')
          toast(
            `The vote on "${S.assignments.find((x) => x.id === v.assignment_id)?.title || v.assignment_name}" passed. ${v.action === 'delete' ? "It's been deleted" : 'The change is in'}, and prices are corrected.`,
            false,
            { title: 'Motion carried', scrawl: 'so ordered.' },
          );
        queueReload();
      },
    )
    .subscribe();
}

/* ---------- chrome ---------- */
function renderChrome() {
  $('#app').classList.toggle('lobby', !S.me);
  const lh = S.league?.hue ?? 222;
  document.documentElement.style.setProperty('--lh', lh);
  document.documentElement.style.setProperty('--bl', lh >= 35 && lh <= 195 ? 29 : 41); // keeps white text on the band at 4.5:1 or better
  $('#lsel').innerHTML =
    S.mine
      .map(
        (p) =>
          `<option value="${esc(p.league_id)}" ${p.league_id === S.active ? 'selected' : ''}>${esc(S.leagues[p.league_id]?.name || 'League')}</option>`,
      )
      .join('') + `<option value="__hub">Join or start a league…</option>`;
  if (!$('.nav').childElementCount)
    $('.nav').innerHTML = NAV.map(
      ([h, l, ic, more]) =>
        `<a href="#${h}" ${more === 1 ? 'data-more' : more === 2 ? 'data-mobile' : ''}><svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ic}</svg>${l}</a>`,
    ).join('');
  if (S.me) {
    $('#hTk').innerHTML = icon(S.me.icon) + esc(S.me.ticker);
    $('#hTk').style.setProperty('--h', S.me.hue);
  }
  if (S.me) {
    const news = S.events
      .filter((e) => e.event === 'filing')
      .slice(-3)
      .reverse()
      .map((e) => {
        const p = S.byId[e.player_id];
        return p
          ? `<a class="news" href="#stock-${esc(p.ticker)}" tabindex="-1">On the tape: <b>${esc(p.ticker)}</b>${esc(e.assignment || e.subject)} <span class="${cls(e.move_pct)}">${pct(e.move_pct)}</span></a>`
          : '';
      })
      .join('');
    const items =
      news +
      `<a href="#fund" tabindex="-1"><b>INDEX</b>${money(S.idxLevel)} <span class="${cls(fundChange7())}">${pct(fundChange7())}</span></a>` +
      [...S.players]
        .sort((a, b) => a.ticker.localeCompare(b.ticker))
        .map((p) => {
          const m = change7(p);
          return `<a href="#stock-${esc(p.ticker)}" tabindex="-1"><b>${esc(p.ticker)}</b>${money(p.price)} <span class="${cls(m)}">${pct(m)}</span></a>`;
        })
        .join('');
    $('#tape').innerHTML = items.repeat(Math.max(2, Math.ceil(12 / Math.max(1, S.players.length))) * 2);
  }
  renderLive(true);
}
function bigSpark(pid, w = 140, h = 30) {
  const s = seriesOf(pid).map((e) => e.new_price);
  if (s.length < 2) s.unshift(100);
  const lo = Math.min(...s),
    hi = Math.max(...s),
    n = s.length;
  const pts = s.map((v, i) => [
    (i / (n - 1)) * (w - 4) + 2,
    h - 3 - (hi === lo ? 0.5 : (v - lo) / (hi - lo)) * (h - 6),
  ]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  const c = cls(change7(S.byId[pid] || { price: 100, id: pid }));
  const col = c === 'down' ? 'var(--down)' : c === 'up' ? 'var(--up)' : 'var(--mute)';
  return `<svg class="lv-s" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" fill="none" stroke="${col}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
}
function renderLive(full) {
  const box = $('#live');
  if (!box) return;
  if (!S.me || S.me.id === '__spectator') {
    box.innerHTML = '';
    return;
  }
  if (study.s) {
    if (!full && $('#lvTime')) {
      $('#lvTime').textContent = study.fmt(study.remaining());
      $('#lvState').textContent = study.paused() ? 'Paused' : 'Studying';
      $('#lvFill').style.width = Math.min(1, study.s.elapsed / (study.s.minutes * 60000)) * 100 + '%';
      return;
    }
    box.innerHTML = `<div class="lv study"><a class="lv-row" href="#study" style="color:inherit;text-decoration:none"><svg class="ic" viewBox="0 0 24 24" style="width:26px;height:26px" aria-hidden="true">${NAV[3][2]}</svg>
      <span class="lv-p" id="lvTime">${study.fmt(study.remaining())}</span><span class="muted" id="lvState">${study.paused() ? 'Paused' : 'Studying'}</span><span class="muted" style="margin-left:auto">${study.s.minutes}-min session</span></a>
      <div class="lv-bar"><i id="lvFill" style="width:${Math.min(1, study.s.elapsed / (study.s.minutes * 60000)) * 100}%"></i></div></div>`;
    return;
  }
  if (!full && box.querySelector('.lv:not(.study)')) return;
  const me = S.me,
    c = change7(me),
    open = !!S.ui.liveOpen;
  box.innerHTML = `<div class="lv" data-open="${open}">
    <button type="button" class="lv-row" id="lvBtn" aria-expanded="${open}" aria-controls="lvX">${tk(me)}<span class="lv-name muted">You</span><span class="lv-p">${money(me.price)}</span><span class="lv-c ${cls(c)}">${pct(c)}<span class="lv-wk">this week</span></span>${bigSpark(me.id)}</button>
    <div class="lv-x" id="lvX"><div>
      <div style="padding-top:12px">${chartFig(
        seriesOf(me.id).map((e) => ({
          t: e.t,
          v: e.new_price,
          label: eventLabel(e),
          m: /^(filing|correction)$/.test(e.event) ? e.move_pct : undefined,
        })),
        130,
        'Your price history',
      )}</div>
      <div class="lv-act"><a class="btn primary small" href="#file">File a grade</a><a class="btn small" href="#study">Start studying</a><a class="btn small" href="#stock-${esc(me.ticker)}">My stock</a></div>
    </div></div></div>`;
  for (const o of S.liveObs || []) o.disconnect();
  S.liveObs = [];
  for (const f of box.querySelectorAll('.fig[data-pts]')) drawChart(f, S.liveObs);
  $('#lvBtn').onclick = () => {
    S.ui.liveOpen = !S.ui.liveOpen;
    const l = box.querySelector('.lv');
    l.dataset.open = S.ui.liveOpen;
    $('#lvBtn').setAttribute('aria-expanded', S.ui.liveOpen);
  };
  for (const a of box.querySelectorAll('.lv-act a'))
    a.addEventListener('click', () => {
      S.ui.liveOpen = false;
    });
}
$('.nav').addEventListener('click', (e) => {
  const a = e.target.closest('a[data-mobile]');
  if (a) {
    e.preventDefault();
    $('#hProfile').click();
  }
});
$('#lsel').addEventListener('change', (e) => {
  const v = e.target.value;
  if (H.on) {
    location.hash = v === '__hub' ? '#host' : hostHref(v);
    return;
  }
  if (v === '__hub') {
    e.target.value = S.active;
    location.hash = '#leagues';
  } else switchLeague(v);
});

function profileFields(cur = {}) {
  return `<label for="pName">Display name</label><input type="text" id="pName" maxlength="24" value="${esc(cur.display_name || '')}">
   ${cur.id ? '' : `<label for="pTicker">Ticker symbol</label><input type="text" id="pTicker" maxlength="5" autocapitalize="characters" spellcheck="false" value="${esc(cur.ticker || '')}"><p class="hint">3 to 5 letters, unique in the league. It can't change later.</p>`}
   <label>Colour</label>${swatchHTML('phue', cur.hue ?? 215)}
   <label>Icon</label>${iconHTML('picon', cur.icon || 'star')}
   <label for="pMotto">Motto (optional)</label><input type="text" id="pMotto" maxlength="60" value="${esc(cur.motto || '')}" placeholder="Slow and steady wins the semester">
   <div class="preview-tk" id="pPrev"></div>`;
}
function bindProfilePreview() {
  const upd = () => {
    const t = $('#pTicker');
    if (t) t.value = t.value.toUpperCase().replace(/[^A-Z]/g, '');
    $('#pPrev').innerHTML = tk({
      hue: radio('phue'),
      icon: radio('picon'),
      ticker: (t ? t.value : S.me?.ticker) || 'YOU',
    });
  };
  $('#dlgBody').oninput = upd;
  $('#dlgBody').onchange = upd;
  upd();
}
const profileArgs = () => ({
  p_display_name: $('#pName').value.trim(),
  p_ticker: ($('#pTicker')?.value || '').trim(),
  p_player_hue: Number(radio('phue') || 215),
  p_icon: radio('picon') || 'star',
  p_motto: $('#pMotto').value.trim() || null,
});
function profileCheck(a) {
  if (!a.p_display_name) throw new Error('Add a display name.');
  if (!/^[A-Z]{3,5}$/.test(a.p_ticker)) throw new Error('Tickers are 3 to 5 letters.');
}
function defaultProfile() {
  const last = S.mine[S.mine.length - 1];
  const uname = S.account?.username || S.session.user.user_metadata?.username || S.session.user.email.split('@')[0];
  let t =
    last?.ticker ||
    uname
      .toUpperCase()
      .replace(/[^A-Z]/g, '')
      .slice(0, 4);
  while (t.length < 3) t += 'X';
  return {
    display_name: last?.display_name || uname.slice(0, 24),
    ticker: t,
    hue: last?.hue ?? HUES[Math.floor(Math.random() * HUES.length)],
    icon: last?.icon || 'star',
    motto: last?.motto || '',
  };
}
$('#hProfile').onclick = () => {
  const me = S.me;
  dialog({
    title: `Your profile in ${S.league?.name || 'this league'}`,
    ok: 'Save changes',
    body:
      `<div style="display:flex;gap:8px;flex-wrap:wrap;margin:4px 0 6px"><a class="btn small" href="#leagues" data-close>All leagues</a><a class="btn small" href="#rules" data-close>How it works</a>${S.isAdmin ? '<a class="btn small" href="#admin" data-close>Front office</a>' : ''}<button type="button" class="btn small" data-close data-subjects>My subjects</button><a class="btn small" href="#settings" data-close>Settings</a><button type="button" class="btn ghost small" data-logout>Log out</button></div>` +
      profileFields(me) +
      `<p class="hint">Each league has its own profile. Your ticker ${esc(me.ticker)} can't change.</p>`,
    onOpen: bindProfilePreview,
    focus: false, // also the phone's More menu: don't jump into the name field and pop up the keyboard
    onOk: async () => {
      const a = profileArgs();
      if (!a.p_display_name) throw new Error('Add a display name.');
      const { error } = await sb.rpc('update_profile', {
        p_player: me.id,
        p_display_name: a.p_display_name,
        p_hue: a.p_player_hue,
        p_icon: a.p_icon,
        p_motto: a.p_motto,
      });
      if (error) throw error;
      toast('Profile saved');
      await loadAll();
      render();
    },
  });
};

/* ---------- routing ---------- */
function route() {
  if (typeof H !== 'undefined' && H.on) {
    const { sub, arg } = hostParts();
    // the admin view's own links (hostHref) use stock/T, lev/N, index, standings, activity; inside a league the
    // player app draws the page, so translate them to its routes (they all used to fall through to the market)
    if (sub === 'stock' && arg) return 'stock-' + arg;
    if (sub === 'lev' && arg) return 'lev-' + arg;
    if (sub === 'index') return 'fund';
    if (sub === 'standings' || sub === 'activity') return 'league';
    return sub ? sub + (arg ? '/' + arg : '') : 'market';
  }
  const h = (location.hash || '').slice(1);
  return h || 'market';
}
window.addEventListener('hashchange', () => {
  if (H.on && !isHostRoute() && !H.leaving) {
    const h = (location.hash || '').slice(1); // keep player links inside the admin sandbox
    if (h && H.league) {
      location.replace('#host/' + encodeURIComponent(H.league) + '/' + h);
      return;
    }
  }
  if (isHostRoute() !== H.on) {
    location.reload();
    return;
  } // switching between host view and player app starts fresh
  if (H.on) {
    hostSync();
    window.scrollTo(0, 0);
    return;
  }
  if (S.uid && !$('#app').hidden) {
    renderView();
    window.scrollTo(0, 0);
  }
});
function render() {
  renderChrome();
  renderView();
}
function renderView() {
  for (const o of S.observers) o.disconnect();
  S.observers = [];
  let r = route();
  if (needsOnboarding() && !/^(rules|settings|admin|school|leagues)$/.test(r)) r = 'school';
  if (!S.me && r !== 'rules' && r !== 'admin' && r !== 'settings' && r !== 'school' && !r.startsWith('adm-'))
    r = 'leagues';
  const base = r.startsWith('stock-') || r.startsWith('lev-') || r === 'fund' ? 'market' : r === 'lset' ? 'league' : r;
  for (const a of document.querySelectorAll('.nav a')) {
    if (a.getAttribute('href') === '#' + base) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  const v = $('#view');
  if (r.startsWith('stock-')) v.innerHTML = viewStock(r.slice(6));
  else if (r.startsWith('lev-')) v.innerHTML = viewLevFund(r.slice(4));
  else if (r.startsWith('adm-')) v.innerHTML = viewAdminLeague(r.slice(4));
  else
    v.innerHTML = (
      {
        market: viewMarket,
        portfolio: viewPortfolio,
        file: viewFile,
        study: viewStudy,
        league: viewLeague,
        leagues: viewHub,
        rules: viewRules,
        admin: viewAdmin,
        fund: viewFund,
        lset: viewLeagueSettings,
        settings: viewSettings,
        school: viewSchool,
      }[r] || viewMarket
    )();
  for (const t of v.querySelectorAll('table.stack')) {
    const hs = [...t.querySelectorAll('thead th')].map((th) => th.textContent);
    for (const tr of t.querySelectorAll('tbody tr')) [...tr.cells].forEach((c, i) => (c.dataset.l = hs[i] || ''));
  }
  mountCharts();
  bindView(r);
  if (typeof H !== 'undefined' && H.on && r.startsWith('stock-')) nwhMount(r.slice(6)); // admin only
  enhanceTables(v);
  if (!freshGate) staleBarOff(); // live data is on screen now (see setStale)
}
