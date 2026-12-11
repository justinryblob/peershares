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
let sb = null;
try {
  sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { flowType: 'pkce' } });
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
