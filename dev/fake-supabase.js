/* Fake Supabase for dev/smoke.html: the real app, signed in to a made-up league, with no network and no database.
   It stands in for supabase-js (window.supabase.createClient) and answers the app's queries from memory, so the
   shell (tape, bubble, lens, views) and new features can be checked without logging in. Nothing here touches the
   live project. Writes that matter for testing (trades, limit orders, the earnings calendar) work in memory and
   are gone on reload; other writes just succeed and do nothing.
   Options (in the smoke page's URL): ?nofeatures  the database has no calendar / limit-order functions yet
   (the site must hide both, and the admin net worth chart); ?admin  you're a site admin, so #host opens the
   admin market view; ?move=ABC:-8  ABC's price moves -8% two seconds after start (fills limit orders);
   ?tick  the half-hourly price settle runs every 2 s (JUNE is still climbing after a good test);
   ?push[=deny]  a pretend browser notification service, so the switch in Settings works here (=deny: the player
   says no); ?push=none  a browser without one, like Safari on an iPhone before installing;
   ?slowauth  sign-in takes 1.5 s to answer, like a player coming back after the hourly sign-in refresh, so the
   saved copy from the last visit goes on screen first (load the page once without it to save one). */
(() => {
  const opts = new URLSearchParams(location.search);
  const DAY = 864e5,
    now = Date.now(),
    iso = (t) => new Date(t).toISOString();
  // a seeded random, so every load draws the same league
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const ME = '00000000-0000-4000-8000-000000000001',
    L = '10000000-0000-4000-8000-000000000001';
  const people = [
    ['YOU', 'You (smoke test)', 150],
    ['JUNE', 'June Park', 24],
    ['MAXI', 'Max Ito', 205],
    ['RIYA', 'Riya Shah', 300],
    ['OTTO', 'Otto Berg', 95],
    ['LENA', 'Lena Cruz', 330],
  ];
  const db = {
    leagues: [
      {
        id: L,
        name: 'Smoke Test League',
        code: 'SMOKE1',
        created_by: ME,
        created_at: iso(now - 30 * DAY),
        hue: 205,
        is_public: false,
        rule_index_fund: true,
      },
    ],
    players: people.map(([ticker, name, hue], i) => ({
      id: `20000000-0000-4000-8000-00000000000${i + 1}`,
      user_id: i ? `00000000-0000-4000-8000-00000000000${i + 1}` : ME,
      league_id: L,
      ticker,
      display_name: name,
      hue,
      icon: null,
      motto: i === 1 ? 'Studying is a lifestyle.' : null,
      hidden: i === 4 ? ['subjects'] : [],
      price: 100,
      fair: 100,
      dev: 0,
      mkt: 0,
      // players.dev_rate comes with supabase/price_discovery.sql; the site checks for it (pdLive)
      ...(opts.has('nofeatures') ? {} : { dev_rate: null }),
      cash: 5000,
      created_at: iso(now - 30 * DAY + i * 6e4),
    })),
    holdings: [],
    price_events: [],
    trades: [],
    account_subjects: [],
  };
  let evId = 1,
    trId = 1;
  // 20 days of filings so the charts, tape and movers have something to draw
  for (const p of db.players) {
    db.price_events.push({
      id: evId++,
      player_id: p.id,
      league_id: L,
      event: 'ipo',
      old_price: 100,
      new_price: 100,
      move_pct: 0,
      created_at: p.created_at,
      counted: true,
    });
    for (let d = 20; d > 0; d -= 1 + Math.floor(rnd() * 3)) {
      const m = Math.round((rnd() * 14 - 5) * 100) / 100,
        np = Math.round(p.price * (1 + m / 100) * 100) / 100;
      db.price_events.push({
        id: evId++,
        player_id: p.id,
        league_id: L,
        event: 'filing',
        subject: ['Math', 'English', 'Science'][d % 3],
        kind: ['quiz', 'test', 'assignment'][d % 3],
        assignment: 'Unit ' + (d % 5),
        old_price: p.price,
        new_price: np,
        move_pct: m,
        created_at: iso(now - d * DAY - rnd() * 4e7),
        counted: true,
      });
      p.price = p.fair = np;
    }
  }
  // JUNE filed a good test 40 minutes ago: fair value took the whole +30%, the price only 80% of it so far and is
  // still climbing (private.grade_dev / settle_rate in supabase/price_discovery.sql). ?tick fast-forwards the climb.
  if (!opts.has('nofeatures')) {
    const j = db.players[1],
      r = Math.log(1.3),
      t = now - 40 * 6e4;
    j.fair = Math.round(j.price * 1.3 * 100) / 100;
    j.dev = -0.2 * r;
    j.dev_rate = 1 - 0.5 ** (0.5 / 5);
    j.active_until = iso(t + 2 * DAY);
    const np = Math.round(j.fair * Math.exp(j.dev) * 100) / 100;
    db.price_events.push({
      id: evId++,
      player_id: j.id,
      league_id: L,
      event: 'filing',
      subject: 'Science',
      kind: 'test',
      assignment: 'Unit 5 test',
      old_price: j.price,
      new_price: np,
      move_pct: 30,
      created_at: iso(t),
      counted: true,
    });
    j.price = np;
  }
  for (const p of db.players)
    for (const s of ['Math', 'English', 'Science']) db.account_subjects.push({ user_id: p.user_id, subject: s });
  // two leveraged funds (one closed), held by you and June. With ?nofeatures the rows have no deleted_at, as before
  // supabase/delete_lev_fund.sql, so League settings shows no Delete button.
  const lev = (id, name, mult, price, open, stock) => ({
    id,
    league_id: L,
    name,
    kind: stock ? 'stock' : 'index',
    stock_id: stock || null,
    mult,
    price,
    open,
    created_by: ME,
    created_at: iso(now - (6 - id) * DAY),
    ...(opts.has('nofeatures') ? {} : { deleted_at: null }),
  });
  db.lev_funds = [
    lev(1, 'Moon Mission Fund', 3, 131.4, true),
    lev(2, 'JUNE Leveraged ETF', 2, 87.25, false, db.players[1].id),
  ];
  db.lev_positions = [
    { owner_id: db.players[0].id, fund_id: 1, shares: 4, cost: 400 },
    { owner_id: db.players[1].id, fund_id: 1, shares: 10, cost: 1000 },
    { owner_id: db.players[2].id, fund_id: 2, shares: 6, cost: 600 },
  ];
  db.lev_trades = [];
  db.league_log = [];
  // you hold some of everyone (bought at different times, at the price then); a couple of trades on the floor
  const priceAt = (pid, t) =>
    db.price_events
      .filter((e) => e.player_id === pid && Date.parse(e.created_at) <= t)
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .pop()?.new_price ?? 100;
  db.players.slice(1).forEach((p, i) => {
    const t = now - (14 - i * 3) * DAY,
      px = priceAt(p.id, t);
    db.holdings.push({ owner_id: db.players[0].id, stock_id: p.id, shares: 5, cost: Math.round(px * 500) / 100 });
    db.trades.push({
      id: trId++,
      league_id: L,
      player_id: db.players[0].id,
      stock_id: p.id,
      side: 'buy',
      shares: 5,
      price: px,
      total: Math.round(px * 500) / 100,
      fee: 0,
      created_at: iso(t),
    });
  });
  db.players[0].cash = 3200;
  db.payouts = [
    {
      id: 1,
      player_id: db.players[0].id,
      stock_id: db.players[1].id,
      reason: 'dividend',
      amount: 12.5,
      created_at: iso(now - 6 * DAY),
    },
    {
      id: 2,
      player_id: db.players[0].id,
      stock_id: db.players[0].id,
      reason: 'honesty',
      amount: 20,
      created_at: iso(now - 4 * DAY),
    },
  ];

  // ---------- the new features' database functions, in memory (mirror supabase/*.sql) ----------
  const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Edmonton' });
  const shift = (d, n) => {
    const t = new Date(d + 'T12:00:00Z');
    t.setUTCDate(t.getUTCDate() + n);
    return t.toISOString().slice(0, 10);
  };
  let calId = 1,
    limId = 1;
  const cal = [
    { user: 1, subject: 'Math', kind: 'test', title: 'Unit 4 test', due: 1, show: true },
    { user: 2, subject: 'Science', kind: 'quiz', title: null, due: 3, show: true },
    { user: 4, subject: 'English', kind: 'exam', title: 'Midterm', due: 3, show: false },
    { user: 0, subject: 'Math', kind: 'assignment', title: 'Problem set 7', due: 5, show: false },
    { user: 3, subject: 'English', kind: 'assignment', title: 'Essay draft', due: 9, show: true },
  ].map((e) => ({
    id: calId++,
    user_id: db.players[e.user].user_id,
    subject: e.subject,
    kind: e.kind,
    title: e.title,
    due_on: shift(today(), e.due),
    show_subject: e.show,
  }));
  const lims = [];
  const err = (message, code = 'P0001') => ({ data: null, error: { message, code } });
  const me = () => db.players.find((p) => p.user_id === ME);
  // public.trade, simplified: trading pressure 0.05%/share (max 5%), fill at the average of before and after.
  // A push toward fair value first closes the gap a filing left (players.dev); only the rest is pressure (mkt).
  function trade(uid, stockId, side, n) {
    const p = db.players.find((x) => x.id === stockId),
      who = db.players.find((x) => x.user_id === uid);
    const push = Math.min(0.05, 0.0005 * n) * (side === 'buy' ? 1 : -1),
      dev0 = p.dev || 0,
      dev = push > 0 && dev0 < 0 ? Math.min(0, dev0 + push) : push < 0 && dev0 > 0 ? Math.max(0, dev0 + push) : dev0;
    p.dev = dev;
    p.mkt = Math.max(-0.25, Math.min(0.25, (p.mkt || 0) + push - (dev - dev0)));
    const after = Math.round(p.price * Math.exp(push) * 100) / 100,
      fill = Math.round(((p.price + after) / 2) * 100) / 100,
      total = Math.round(fill * n * 100) / 100;
    let h = db.holdings.find((x) => x.owner_id === who.id && x.stock_id === stockId);
    if (side === 'buy') {
      if (who.cash < total) throw new Error(`Not enough cash: that costs P$${total.toFixed(2)}.`);
      who.cash -= total;
      if (!h) db.holdings.push((h = { owner_id: who.id, stock_id: stockId, shares: 0, cost: 0 }));
      h.shares += n;
      h.cost += total;
    } else {
      if (!h || h.shares < n)
        throw new Error(`You only own ${h?.shares || 0} shares. PeerShares has no short selling.`);
      who.cash += total;
      h.cost = (h.cost * (h.shares - n)) / h.shares;
      h.shares -= n;
    }
    db.trades.unshift({
      id: trId++,
      league_id: L,
      player_id: who.id,
      stock_id: stockId,
      side,
      shares: n,
      price: fill,
      total,
      created_at: iso(Date.now()),
    });
    setPrice(p, after, true);
    return { side, shares: n, price: fill, total, old_price: p.price, new_price: after };
  }
  // players.price changes: the fill trigger (private.fill_limit_orders) runs unless a fill is already running
  let filling = false;
  function setPrice(p, v, quiet) {
    p.price = v;
    if (!quiet || !filling) fillLimits(p);
  }
  function fillLimits(p) {
    if (filling) return;
    filling = true;
    for (const o of lims.filter((x) => x.stock_id === p.id && x.status === 'open')) {
      if ((o.side === 'buy' && p.price > o.limit_price) || (o.side === 'sell' && p.price < o.limit_price)) continue;
      try {
        const r = trade(o.user_id, o.stock_id, o.side, o.shares);
        Object.assign(o, {
          status: 'filled',
          closed_at: iso(Date.now()),
          fill_price: r.price,
          fill_total: r.total,
          last_error: null,
        });
      } catch (e) {
        Object.assign(o, { last_error: e.message, last_try_at: iso(Date.now()) });
      }
    }
    filling = false;
    fire('trades');
  }
  const pushSubs = [];
  const rpc = {
    am_i_admin: () => opts.has('admin'),
    // the admin market view (#host), only with ?admin: a read-only snapshot of the league, like supabase/host_view
    host_snapshot: () => {
      if (!opts.has('admin')) return err('Admins only');
      const st = standings(),
        lg = db.leagues.map((l) => ({ ...l, start_cash: 5000, members: db.players.length }));
      return JSON.parse(
        JSON.stringify({
          league: L,
          generated_at: iso(Date.now()),
          leagues: lg,
          all_players: db.players,
          players: db.players,
          standings: st,
          holdings: db.holdings,
          events: [...db.price_events].sort((a, b) => b.created_at.localeCompare(a.created_at)),
          trades: db.trades,
          index_events: [],
          index_holdings: [],
          index_trades: [],
          league_log: [],
          join_requests: [],
          league_bans: [],
          assignments: [],
          petitions: [],
          account_subjects: db.account_subjects,
          lev_funds: [],
          lev_events: [],
          lev_holdings: [],
          bear_positions: [],
          lev_trades: [],
        }),
      );
    },
    // supabase/networth_history.sql: one player's ledger. The fake starts players with no shares of their own stock,
    // and its start cash is worked back from today's cash so the replay lands on today's net worth.
    host_nw_history: ({ p_player }) => {
      if (!opts.has('admin')) return err('Admins only');
      if (opts.has('nofeatures'))
        return err('Could not find the function public.host_nw_history in the schema cache', 'PGRST202');
      const p = db.players.find((x) => x.id === p_player),
        trades = db.trades.filter((t) => t.player_id === p.id).sort((a, b) => a.created_at.localeCompare(b.created_at)),
        pays = db.payouts.filter((y) => y.player_id === p.id),
        stocks = new Set([p.id, ...trades.map((t) => t.stock_id), ...pays.map((y) => y.stock_id)]),
        start =
          p.cash +
          trades.reduce((a, t) => a + (t.side === 'buy' ? t.total : -t.total), 0) -
          pays.reduce((a, y) => a + y.amount, 0);
      return JSON.parse(
        JSON.stringify({
          player: p.id,
          created_at: p.created_at,
          start_cash: start,
          start_shares: 0,
          trades,
          index_trades: [],
          lev_trades: [],
          bears: [],
          payouts: pays,
          comps: [],
          price_sets: [],
          events: db.price_events
            .filter((e) => stocks.has(e.player_id))
            .sort((a, b) => a.created_at.localeCompare(b.created_at)),
          index_base: null,
          index_events: [],
          lev_funds: [],
          lev_events: [],
          stocks: db.players.filter((x) => stocks.has(x.id)),
          now: { cash: p.cash, net_worth: standings().find((x) => x.id === p.id).net_worth },
        }),
      );
    },
    my_account: () => ({ username: 'smoke', needs_username: false }),
    my_subjects: () => ({ subjects: ['Math', 'English', 'Science'], suggested: [] }),
    short_interest: () => [],
    league_calendar: ({ p_league }) =>
      cal
        .filter((e) => e.due_on >= shift(today(), -1))
        .sort((a, b) => a.due_on.localeCompare(b.due_on) || a.id - b.id)
        .map((e) => {
          const pl = db.players.find((x) => x.user_id === e.user_id && x.league_id === p_league),
            mine = e.user_id === ME;
          return {
            id: e.id,
            player_id: pl.id,
            kind: e.kind,
            due_on: e.due_on,
            mine,
            show_subject: e.show_subject,
            subject: e.show_subject || mine ? e.subject : null,
            title: e.show_subject || mine ? e.title : null,
          };
        }),
    add_earnings_date: (a) => {
      if (a.p_due < today() || a.p_due > shift(today(), 120)) return err('Pick a date from today to 120 days ahead.');
      const row = {
        id: calId++,
        user_id: ME,
        subject: a.p_subject,
        kind: a.p_kind,
        title: a.p_title,
        due_on: a.p_due,
        show_subject: !!a.p_show_subject,
      };
      cal.push(row);
      return row;
    },
    remove_earnings_date: ({ p_id }) => {
      const i = cal.findIndex((e) => e.id === p_id && e.user_id === ME);
      if (i < 0) return err('That date is not on your calendar.');
      cal.splice(i, 1);
      return true;
    },
    place_limit_order: (a) => {
      const p = db.players.find((x) => x.id === a.p_stock);
      if (a.p_side === 'buy' && p.price <= a.p_limit)
        return err(`${p.ticker} is already at P$${p.price}, at or below your limit. Buy it now instead.`);
      if (a.p_side === 'sell' && p.price >= a.p_limit)
        return err(`${p.ticker} is already at P$${p.price}, at or above your limit. Sell it now instead.`);
      const o = {
        id: limId++,
        league_id: L,
        player_id: me().id,
        user_id: ME,
        stock_id: p.id,
        side: a.p_side,
        shares: a.p_shares,
        limit_price: a.p_limit,
        status: 'open',
        expires_at: iso(Date.now() + a.p_days * DAY),
        created_at: iso(Date.now()),
        closed_at: null,
        fill_price: null,
        fill_total: null,
        last_error: null,
        last_try_at: null,
      };
      lims.unshift(o);
      return o;
    },
    cancel_limit_order: ({ p_id }) => {
      const o = lims.find((x) => x.id === p_id && x.status === 'open');
      if (!o) return err('That order is no longer open.');
      Object.assign(o, { status: 'cancelled', closed_at: iso(Date.now()) });
      return true;
    },
    my_limit_orders: () =>
      // like the real function: user_id is left out
      lims.map((o) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'user_id'))),
    trade: (a) => {
      try {
        return trade(ME, a.p_stock, a.p_side, a.p_shares);
      } catch (e) {
        return err(e.message);
      }
    },
    // the house-rules functions, with the ranges the database allows (supabase/rule_limits_match_presets.sql)
    set_league_rules: (a) => {
      const lg = db.leagues.find((x) => x.id === a.p_league),
        R = [
          ['filings_day', 1, 1e6],
          ['move_cap', 15, 1e6],
          ['daily_cap', 100, 1e6],
          ['hold_hours', 0, 48],
          ['position_cap', 50, 1e9],
          ['dividend', 0, 100],
          ['grade_scale', 0.5, 10],
          ['max_players', 1, 1e6],
        ];
      for (const [k, lo, hi] of R)
        if (!(a['p_' + k] >= lo && a['p_' + k] <= hi)) return err(`Smoke test: ${k} must be ${lo} to ${hi}.`);
      let changed = false;
      for (const [k] of R) if (lg['rule_' + k] !== a['p_' + k]) ((lg['rule_' + k] = a['p_' + k]), (changed = true));
      return { changed };
    },
    set_market_rules: (a) => {
      const lg = db.leagues.find((x) => x.id === a.p_league);
      Object.assign(lg, {
        rule_baseline_n: a.p_baseline_n,
        rule_noise_pct: a.p_noise_pct,
        rule_noise_hours: a.p_noise_hours,
      });
      return { changed: true };
    },
    set_trade_rules: (a) => {
      Object.assign(
        db.leagues.find((x) => x.id === a.p_league),
        { rule_cooldown: a.p_cooldown, rule_fee: a.p_fee },
      );
      return { changed: true };
    },
    // supabase/push_notifications.sql: devices are only listed (window.smoke.pushSubs); nothing is ever sent. The key is
    // a real P-256 point, so a browser accepts it
    push_key: () => 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
    save_push_sub: (a) => {
      if (!pushSubs.includes(a.p_endpoint)) pushSubs.push(a.p_endpoint);
      return true;
    },
    remove_push_sub: ({ p_endpoint }) => {
      for (let i = pushSubs.length; i--;) if (!p_endpoint || pushSubs[i] === p_endpoint) pushSubs.splice(i, 1);
      return true;
    },
    create_league: () => err('Smoke test: starting a league is not faked (this is as far as the form goes).'),
    set_lev_open: (a) => {
      const f = db.lev_funds.find((x) => x.id === a.p_fund);
      if (!f) return err('That fund does not exist.');
      if (!f.deleted_at) f.open = !!a.p_open;
      return null;
    },
    // like supabase/delete_lev_fund.sql: holders paid in cash at the current price, recorded as sales; the fund is
    // marked deleted, not removed
    delete_lev_fund: (a) => {
      const f = db.lev_funds.find((x) => x.id === a.p_fund);
      if (!f || f.deleted_at) return err('That fund has already been deleted.');
      if (db.leagues.find((l) => l.id === f.league_id)?.created_by !== ME)
        return err("Only the league's owner can delete a leveraged fund.");
      let n = 0,
        paid = 0;
      for (const h of db.lev_positions.filter((x) => x.fund_id === f.id && x.shares > 0)) {
        const total = Math.round(h.shares * f.price * 100) / 100;
        db.players.find((p) => p.id === h.owner_id).cash += total;
        db.lev_trades.push({
          id: trId++,
          league_id: f.league_id,
          player_id: h.owner_id,
          fund_id: f.id,
          side: 'sell',
          shares: h.shares,
          price: f.price,
          total,
          fee: 0,
          created_at: iso(Date.now()),
        });
        n++;
        paid += total;
      }
      db.lev_positions = db.lev_positions.filter((x) => x.fund_id !== f.id);
      Object.assign(f, { open: false, deleted_at: iso(Date.now()) });
      db.league_log.unshift({
        league_id: f.league_id,
        user_id: ME,
        summary: `${f.name} was deleted${n ? `; ${n} holder${n === 1 ? ' was' : 's were'} paid in cash at its last price` : ''}`,
        created_at: iso(Date.now()),
      });
      return { name: f.name, holders: n, paid };
    },
  };
  const NEW_FNS = [
    'league_calendar',
    'add_earnings_date',
    'remove_earnings_date',
    'place_limit_order',
    'cancel_limit_order',
    'my_limit_orders',
    'delete_lev_fund',
    'push_key',
    'save_push_sub',
    'remove_push_sub',
  ];

  // ---------- query builder: from(table).select().eq().order().limit()... awaited gives { data, error } ----------
  function query(table) {
    const f = [];
    let lim = Infinity,
      single = false,
      from = 0,
      to = Infinity;
    const q = {
      select: () => q,
      eq: (k, v) => (f.push((r) => r[k] === v), q),
      neq: (k, v) => (f.push((r) => r[k] !== v), q),
      in: (k, vs) => (f.push((r) => vs.includes(r[k])), q),
      not: (k, op, v) => {
        if (op === 'in') {
          const vs = String(v).replace(/[()]/g, '').split(',');
          f.push((r) => !vs.includes(r[k]));
        } else if (op === 'is') f.push((r) => r[k] != null);
        return q;
      },
      gte: (k, v) => (f.push((r) => r[k] >= v), q),
      lte: (k, v) => (f.push((r) => r[k] <= v), q),
      gt: (k, v) => (f.push((r) => r[k] > v), q),
      lt: (k, v) => (f.push((r) => r[k] < v), q),
      is: () => q,
      or: () => q,
      match: () => q,
      filter: () => q,
      contains: () => q,
      ilike: () => q,
      order: () => q,
      limit: (n) => ((lim = n), q),
      range: (a, b) => ((from = a), (to = b), q),
      single: () => ((single = true), q),
      maybeSingle: () => ((single = true), q),
      insert: () => q,
      update: () => q,
      upsert: () => q,
      delete: () => q,
      then(ok, bad) {
        let rows = (db[table] || []).filter((r) => f.every((fn) => fn(r)));
        if (table === 'price_events' || table === 'trades')
          rows = rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
        if (table === 'league_standings') rows = standings();
        rows = rows.slice(from, to + 1).slice(0, lim);
        const data = single ? (rows[0] ?? null) : JSON.parse(JSON.stringify(rows));
        return Promise.resolve({ data, error: null }).then(ok, bad);
      },
    };
    return q;
  }
  function standings() {
    return db.players.map((p) => {
      const stock = db.holdings
        .filter((h) => h.owner_id === p.id)
        .reduce((a, h) => a + h.shares * db.players.find((x) => x.id === h.stock_id).price, 0);
      return { id: p.id, league_id: p.league_id, cash: p.cash, stock_value: stock, net_worth: p.cash + stock };
    });
  }

  // ---------- realtime: channels only hear the fake's own changes ----------
  const subs = [];
  function fire(table) {
    for (const s of subs) if (s.table === table) setTimeout(() => s.cb({ new: {} }), 0);
  }
  const channel = () => {
    const c = {
      on: (_t, o, cb) => (subs.push({ table: o.table, cb }), c),
      subscribe: () => c,
    };
    return c;
  };

  const session = { user: { id: ME, email: null, identities: [] }, access_token: 'smoke' };
  const client = {
    from: query,
    rpc: (name, args = {}) => {
      if (opts.has('nofeatures') && NEW_FNS.includes(name))
        return Promise.resolve(err(`Could not find the function public.${name} in the schema cache`, 'PGRST202'));
      const fn = rpc[name];
      let r = fn ? fn(args) : null;
      if (r && r.error !== undefined && 'data' in r) return Promise.resolve(r);
      if (name !== 'my_limit_orders' && name !== 'league_calendar' && !name.includes('push') && fn) fire('trades');
      return Promise.resolve({ data: r ?? null, error: null });
    },
    channel,
    removeChannel: () => {},
    auth: {
      onAuthStateChange: (cb) => {
        setTimeout(() => cb('INITIAL_SESSION', session), opts.has('slowauth') ? 1500 : 0);
        return { data: { subscription: { unsubscribe() {} } } };
      },
      getSession: () => Promise.resolve({ data: { session } }),
      getUserIdentities: () => Promise.resolve({ data: { identities: [] }, error: null }),
      signOut: () => Promise.resolve({ error: null }),
      signInWithPassword: () => Promise.resolve({ error: { message: 'Smoke test: no sign-in.' } }),
      signInWithOAuth: () => Promise.resolve({ error: { message: 'Smoke test: no sign-in.' } }),
      updateUser: () => Promise.resolve({ error: null }),
      linkIdentity: () => Promise.resolve({ error: null }),
      unlinkIdentity: () => Promise.resolve({ error: null }),
    },
  };
  window.supabase = {
    createClient: (url) => {
      // where supabase-js keeps the sign-in: main.js reads it to draw the saved copy before sign-in answers
      if (opts.has('slowauth'))
        localStorage.setItem(`sb-${new URL(url).hostname.split('.')[0]}-auth-token`, JSON.stringify(session));
      return client;
    },
  };
  window.smoke = {
    db,
    cal,
    lims,
    pushSubs,
    setPrice: (tk, v) =>
      setPrice(
        db.players.find((p) => p.ticker === tk),
        v,
      ),
  };

  // ?tick: private.market_tick every 2 seconds instead of every half hour, to watch a stock climb to its fair value
  if (opts.has('tick'))
    setInterval(() => {
      for (const p of db.players) {
        if (!p.dev) continue;
        const sd = (Date.parse(p.active_until || 0) > Date.now() ? 0.002 : 0) + 0.03 * Math.abs(p.dev),
          eps = sd * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
        p.dev = Math.max(-0.4, Math.min(0.4, p.dev * (1 - (p.dev_rate ?? 0.083)) + eps));
        if (Math.abs(p.dev) < 0.0005) p.dev = 0;
        const np = Math.round(p.fair * Math.exp(p.dev + (p.mkt || 0)) * 100) / 100;
        if (np === p.price) continue;
        db.price_events.push({
          id: evId++,
          player_id: p.id,
          league_id: L,
          event: 'tick',
          old_price: p.price,
          new_price: np,
          move_pct: Math.round((np / p.price - 1) * 1e4) / 100,
          created_at: iso(Date.now()),
          counted: false,
        });
        setPrice(p, np);
      }
      fire('price_events');
    }, 2000);

  // ?push: localhost has no service worker (main.js), so stand in for it, the permission question and the push service
  const pushOpt = opts.get('push');
  if (pushOpt === 'none') delete window.PushManager;
  else if (pushOpt != null) {
    let sub = null;
    const perm = { now: 'default' };
    window.Notification = {
      get permission() {
        return perm.now;
      },
      requestPermission: async () => (perm.now = pushOpt === 'deny' ? 'denied' : 'granted'),
    };
    const reg = {
      showNotification: async (title, o) => console.log('notification:', title, o.body),
      pushManager: {
        getSubscription: async () => sub,
        subscribe: async () =>
          (sub = {
            endpoint: 'https://fcm.googleapis.com/fcm/send/smoke',
            toJSON: () => ({ keys: { p256dh: 'smoke', auth: 'smoke' } }),
            unsubscribe: async () => ((sub = null), true),
          }),
      },
    };
    navigator.serviceWorker.getRegistration = async () => reg;
  }

  // ?move=ABC:-8 moves ABC by -8% after start, to watch a limit order fill
  const mv = opts.get('move');
  if (mv) {
    const [tk, pc] = mv.split(':');
    setTimeout(() => {
      const p = db.players.find((x) => x.ticker === tk.toUpperCase());
      if (p) setPrice(p, Math.round(p.price * (1 + Number(pc) / 100) * 100) / 100);
    }, 2000);
  }
})();
