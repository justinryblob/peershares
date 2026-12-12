// Coming back from Google with an error (for example, sign-ups locked): keep the message and clean the URL
// before createClient. supabase-js reads the URL when it initialises (asynchronously); in the old single script
// this cleanup always ran first, and it has to stay first now that the code is split into files.
let S_oauthErr = '';
{
  const q = new URLSearchParams(location.search),
    h = new URLSearchParams((location.hash || '').replace(/^#/, ''));
  const msg = q.get('error_description') || h.get('error_description');
  if (msg) {
    S_oauthErr = msg.replace(/\+/g, ' ');
    history.replaceState(null, '', location.pathname);
  }
}
/* Slow first load: before every database request, supabase-js takes a sign-in lock shared by all PeerShares tabs, and
   when a player comes back after an hour or more it first refreshes their sign-in while holding it. This version
   (2.49) waits for that lock with no time limit, and its requests have no timeout. So one stuck holder (another
   PeerShares tab asleep in the background, or a refresh sent on a connection that died while a Chromebook or phone
   slept) left the page on the saved copy ("Hold on, still getting live prices") until a reload. */
// The lock: a holder that keeps it past SB_LOCK_WAIT is overtaken instead of waited on forever, as newer supabase-js
// does itself (lockAcquireTimeout, 5 s). A normal refresh takes well under a second.
const SB_LOCK_WAIT = 5000;
function sbLock(name, wait, fn) {
  if (!navigator.locks?.request) return fn();
  const busy = () => Object.assign(new Error(`Sign-in lock "${name}" is busy`), { isAcquireTimeout: true });
  // wait 0: only if free right now (supabase-js's background refresh tick skips quietly when busy)
  if (wait === 0)
    return navigator.locks.request(name, { mode: 'exclusive', ifAvailable: true }, (l) => {
      if (!l) throw busy();
      return fn();
    });
  const ac = new AbortController(),
    t = setTimeout(() => ac.abort(), wait > 0 ? wait : SB_LOCK_WAIT);
  let got = false;
  return navigator.locks
    .request(name, { mode: 'exclusive', signal: ac.signal }, () => {
      got = true;
      clearTimeout(t);
      return fn();
    })
    .catch((e) => {
      if (got || e?.name !== 'AbortError') throw e; // an error from fn itself, not from waiting
      if (wait > 0) throw busy(); // the caller set its own limit
      return navigator.locks.request(name, { mode: 'exclusive', steal: true }, () => fn());
    });
}
// Requests: one sent on a dead connection can hang with no answer. Sign-in refreshes give up after 8 s (supabase-js
// then retries them itself; requests in this tab queue behind its refresh, so this is what frees them); reads give up after 15 s without a first byte and are sent once more. Writes (trades,
// filings: POST) are never cut off or repeated, so nothing can happen twice.
function sbFetch(input, init = {}) {
  const url = String(input?.url ?? input),
    method = String(init.method || input?.method || 'GET').toUpperCase(),
    refresh = /\/auth\/v1\/token\b/.test(url),
    read = method === 'GET' || method === 'HEAD';
  if (!refresh && !read) return fetch(input, init);
  const once = () => {
    const ac = new AbortController(),
      t = setTimeout(() => ac.abort(), refresh ? 8000 : 15000);
    init.signal?.addEventListener('abort', () => ac.abort(), { once: true });
    // the timer only covers waiting for the answer to start: a big page of rows can take longer to arrive
    return fetch(input, { ...init, signal: ac.signal }).finally(() => clearTimeout(t));
  };
  return read
    ? once().catch((e) => {
        if (e?.name === 'AbortError' && !init.signal?.aborted) return once();
        throw e;
      })
    : once();
}
let sb = null;
try {
  sb = window.supabase.createClient(SB_URL, SB_KEY, {
    auth: { flowType: 'pkce', lock: sbLock },
    global: { fetch: sbFetch },
  });
} catch (e) {
  $('#boot').textContent = 'Could not load PeerShares. Check your internet connection and refresh.';
}

/* Admin view sandbox: reads are live. Admin and moderation controls really run (the database checks who may use each one).
   Player gameplay (trading, filing, voting, joining, your own profile) stays blocked here: in admin view it would act as YOUR
   account, not the player you're viewing, so it never leaves the page. */
const ADMIN_READS = new Set([
  'host_snapshot',
  'host_nw_history',
  'am_i_admin',
  'my_account',
  'league_flags',
  'league_staff_list',
  'my_flags',
  'can_inspect',
  'short_interest',
  'admin_overview',
  'admin_feedback',
  'admin_find_league',
  'admin_league_view',
  'list_public_leagues',
  'school_leagues',
  'my_subjects',
]);
const ADMIN_WRITES = new Set([
  // cheat judging and corrections
  'mark_cheat',
  'clear_cheat',
  'admin_reverse_trade',
  'admin_void_filing',
  'admin_set_player',
  // site-wide admin
  'admin_set_lockdown',
  'admin_delete_league',
  'admin_delete_account',
  'admin_feedback_status',
  // league moderation
  'kick_player',
  'unban_player',
  'answer_request',
  'set_lev_open',
  // league settings (only work if you're the admin or that league's commissioner)
  'set_league_rules',
  'set_market_rules',
  'set_trade_rules',
  'set_regulations',
  'set_bears',
  'set_player_funds',
  'set_index_fund',
  'set_staff_inspect',
  'set_chart_features',
  'set_google_only',
  'set_league_password',
  'set_max_players',
  'set_league_school',
  'update_league',
  'new_invite_code',
  'create_lev_fund',
]);
const ADMIN_BLOCK = {
  data: null,
  error: {
    message:
      "Admin view: player actions like trading, filing and voting are off here, because they would act as your own account, not the player you're viewing. Nothing was posted.",
  },
};
if (sb) {
  const _rpc = sb.rpc.bind(sb),
    _from = sb.from.bind(sb);
  sb.rpc = (fn, args, opts) =>
    typeof H !== 'undefined' && H.on && !ADMIN_READS.has(fn) && !ADMIN_WRITES.has(fn)
      ? Promise.resolve(ADMIN_BLOCK)
      : _rpc(fn, args, opts);
  sb.from = (t) => {
    const q = _from(t);
    if (typeof H !== 'undefined' && H.on)
      for (const m of ['insert', 'update', 'upsert', 'delete'])
        q[m] = () => {
          const r = Promise.resolve(ADMIN_BLOCK);
          const ch = {
            then: (a, b) => r.then(a, b),
            select: () => ch,
            eq: () => ch,
            single: () => ch,
            maybeSingle: () => ch,
            in: () => ch,
            match: () => ch,
          };
          return ch;
        };
    return q;
  };
}
const S = {
  session: null,
  uid: null,
  mine: [],
  leagues: {},
  myStand: {},
  active: null,
  me: null,
  league: null,
  players: [],
  requests: [],
  bans: [],
  leagueLog: [],
  myRequests: [],
  isAdmin: false,
  subj: { subjects: [], suggested: [] },
  mateSubjects: {},
  admin: null,
  byId: {},
  byTk: {},
  standings: {},
  holdings: [],
  events: [],
  trades: [],
  payouts: [],
  grades: [],
  baselines: [],
  sessions: [],
  assignments: [],
  petitions: [],
  myVotes: {},
  publicLeagues: [],
  ui: {
    range: (() => {
      try {
        return JSON.parse(localStorage.getItem('ps-range')) || '1W';
      } catch {
        return '1W';
      }
    })(),
    side: 'buy',
    qty: 1,
    board: {
      q: '',
      subject: '',
      kind: '',
      sort: 'closing',
      closed: false,
      mineOnly: true,
      sel: null,
      mode: 'view',
      got: '',
      out: null,
      newName: '',
      newSubject: '',
      newKind: 'test',
      newOut: '100',
      newLeague: null,
    },
    studyMin: 25,
  },
  chan: null,
  observers: [],
};
