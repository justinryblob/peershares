const SB_URL = 'https://wyvzumzirhbltwpaelcm.supabase.co';
const SB_KEY = 'sb_publishable_CKLBZqGs1n05gPZ4wv_dDA_RzYXxqw7';
const EMAIL_DOMAIN = 'players.peershares.local';
const WEIGHTS = { quiz: 0.5, assignment: 0.75, test: 1.25, exam: 2 };
const MARKET_KEYS = ['baseline_n', 'noise_pct', 'noise_hours'];
const TRADE_KEYS = ['cooldown', 'fee'];
const RULE_KEYS = [
  'grade_scale',
  'filings_day',
  'move_cap',
  'daily_cap',
  'hold_hours',
  'position_cap',
  'dividend',
  'max_players',
  ...MARKET_KEYS,
  ...TRADE_KEYS,
];
const PRESET_KEYS = RULE_KEYS.filter((k) => k !== 'max_players' && !MARKET_KEYS.includes(k) && !TRADE_KEYS.includes(k));
const NOISE_EVERY = [0, 1, 2, 4, 6];
const PRESETS = {
  fair: {
    name: 'Fair play',
    blurb:
      'The standard rules. Big swings, honest marks, hard to game. Any league within these limits counts as Fair play.',
    grade_scale: 1,
    filings_day: 8,
    move_cap: 200,
    daily_cap: 1000,
    hold_hours: 6,
    position_cap: 500,
    dividend: 50,
  },
  strict: {
    name: 'Strict',
    blurb: 'For serious study pacts. Calmer prices, no flipping.',
    grade_scale: 1,
    filings_day: 4,
    move_cap: 50,
    daily_cap: 100,
    hold_hours: 24,
    position_cap: 300,
    dividend: 50,
  },
  chaos: {
    name: 'Chaos',
    blurb: 'Anything goes. No limits on filings, price moves or position size. Owners can set their own.',
    grade_scale: 1,
    filings_day: 1000000,
    move_cap: 1000000,
    daily_cap: 1000000,
    hold_hours: 0,
    position_cap: 1000000000,
    dividend: 80,
  },
};
/* ---------- growth model (same numbers as private.grade_move in the database) ----------
   surprise z = (score − usual) ÷ your usual swing (σ, at least 5 points)
   move (log) = weight × 0.12 × sign(z)·|z|^1.5   (misses ×1.15, repeated real beats up to ×1.6)
              + 0.0012 × weight × points above 80 (unless you missed by more than one swing)
              + streak bonus: weight × 2% × 1.25^(n−1), capped at weight × 15%, for 95%+ on a 90%+ usual
   then × grade scaling, soft-capped so one filing can at most multiply by (1 + cap) or divide by it. */
const GM = { K: 0.12, P: 1.5, MISS: 1.15, SFLOOR: 5, DRIFT: 0.0012, MOM: 0.15, OVER: 0.25 };
/* ---------- price discovery (same numbers as private.grade_dev / settle_rate, supabase/price_discovery.sql) ----------
   After a beat the price moves NOW_LO–NOW_HI of the way to the new fair value at once (NOW_AVG on average) and
   closes the rest with a half-life of HL_LO–HL_HI hours; a miss lands almost all at once. Until that file is run,
   the database still overshoots by GM.OVER and bounces back: pdLive() says which one is live. */
const PD = { NOW_LO: 0.7, NOW_HI: 1, NOW_AVG: 0.85, HL_LO: 3, HL_HI: 10 };
const pdLive = () => {
  const p = S.me || S.players?.[0];
  return !!p && 'dev_rate' in p;
};
function gradeMove(score, ref, sigma, momf, w, streak) {
  let z = 0,
    core = 0,
    drift = 0,
    bonus = 0;
  if (ref != null) {
    z = (score - ref) / Math.max(sigma ?? 6, GM.SFLOOR);
    core = w * GM.K * Math.sign(z) * Math.abs(z) ** GM.P;
    if (z < 0) core *= GM.MISS;
    else if (z > 0) core *= momf || 1;
  }
  if (z > -1) drift = GM.DRIFT * w * Math.max(0, score - 80);
  if (streak > 0) bonus = Math.min(w * 0.02 * 1.25 ** (streak - 1), w * 0.15);
  return { z, core, drift, bonus, raw: core + drift + bonus };
}
const cappedMove = (raw, scale, cap) => {
  const c = Math.log(1 + cap / 100);
  return c * Math.tanh((raw * scale) / c);
};
const lpct = (r) => (Math.exp(r) - 1) * 100;
const mult = (r) => {
  const m = Math.exp(r);
  return m >= 1 ? '×' + m.toFixed(2) : '÷' + (1 / m).toFixed(2);
};
const RULE_DEFAULTS = {
  ...PRESETS.fair,
  max_players: 1000000,
  baseline_n: 10,
  noise_pct: 1,
  noise_hours: 1,
  cooldown: 30,
  fee: 1,
};
const RULE_INFO = {
  grade_scale: { label: 'Grade scaling', min: 0.5, max: 10, step: 0.05, unit: '×' },
  filings_day: { label: 'Filings that move prices, per day', min: 1, max: 1000000, step: 1, unit: '' },
  move_cap: { label: 'Biggest rise from one filing', min: 15, max: 1000000, step: 5, unit: '%' },
  daily_cap: { label: 'Biggest rise from grades, per day', min: 100, max: 1000000, step: 10, unit: '%' },
  hold_hours: { label: 'Hold time before selling', min: 0, max: 48, step: 1, unit: ' h' },
  position_cap: { label: 'Most shares of one player', min: 50, max: 1000000000, step: 50, unit: '' },
  dividend: { label: 'Dividend payout (of earnings)', min: 0, max: 100, step: 5, unit: '%' },
  max_players: { label: 'Max players', min: 1, max: 1000000, step: 1, unit: '' },
  baseline_n: { label: 'Usual = average of last … marks', min: 5, max: 50, step: 1, unit: '' },
  noise_pct: { label: 'Market noise, biggest nudge', min: 0, max: 10, step: 0.5, unit: '%' },
  noise_hours: { label: 'Market noise runs', min: 0, max: 6, step: 1, unit: '' },
  cooldown: { label: 'Time between trades', min: 0, max: 600, step: 5, unit: ' s' },
  fee: { label: 'Trading fee', min: 0, max: 5, step: 0.1, unit: '%' },
};
// limits a commissioner can switch off: their top value (RULE_INFO max) means "no limit"
const NO_LIMIT_RULES = ['filings_day', 'move_cap', 'daily_cap', 'position_cap'];
const WHOLE_RULES = ['filings_day', 'position_cap', 'max_players', 'baseline_n', 'cooldown', 'noise_hours'];
// one rule value in words, short: "15%", "0.5×", "48 h", "1,000,000"
const ruleAmt = (k, v) => Number(v).toLocaleString('en-CA', { maximumFractionDigits: 2 }) + RULE_INFO[k].unit;
// what's wrong with one rule value, in words for the player, or '' if it's fine
function ruleProblem(k, v) {
  const I = RULE_INFO[k],
    top = NO_LIMIT_RULES.includes(k) ? 'no limit' : ruleAmt(k, I.max);
  if (!Number.isFinite(v)) return `Enter a number from ${ruleAmt(k, I.min)} to ${top}.`;
  if (v < I.min) return `Too low. The least is ${ruleAmt(k, I.min)}.`;
  if (v > I.max)
    return NO_LIMIT_RULES.includes(k)
      ? `Too high. Tick "No limit" instead.`
      : `Too high. The most is ${ruleAmt(k, I.max)}.`;
  if (WHOLE_RULES.includes(k) && v !== Math.round(v)) return 'Use a whole number.';
  if (k === 'noise_hours' && !NOISE_EVERY.includes(v)) return 'Pick off, or every 1, 2, 4 or 6 hours.';
  return '';
}
const rulesOf = (L) =>
  L
    ? 'rules' in L && L.rules
      ? Object.fromEntries(RULE_KEYS.map((k) => [k, Number(L.rules[k] ?? RULE_DEFAULTS[k])]))
      : Object.fromEntries(RULE_KEYS.map((k) => [k, Number(L['rule_' + k] ?? RULE_DEFAULTS[k])]))
    : { ...RULE_DEFAULTS };
// presets are limits: Strict if every rule is within Strict's limits, else Fair play if within Fair's, else Chaos (same as private.preset_rank)
const presetOf = (r) => {
  const n = (k) => Number(r[k]),
    within = (P) =>
      n('grade_scale') <= P.grade_scale &&
      n('filings_day') <= P.filings_day &&
      n('move_cap') <= P.move_cap &&
      n('daily_cap') <= P.daily_cap &&
      n('hold_hours') >= P.hold_hours &&
      n('position_cap') <= P.position_cap &&
      n('dividend') <= P.dividend;
  return within(PRESETS.strict) ? 'strict' : within(PRESETS.fair) ? 'fair' : 'chaos';
};
const scaleText = (v) => `${+Number(v).toFixed(2)}×`;
const rulesBadge = (r) => {
  const k = presetOf(r);
  return `<span class="tag ${k === 'chaos' ? 'vote' : ''}">${k ? PRESETS[k].name : 'Custom rules'}</span>`;
};
const ruleText = (k, v) =>
  /^(filings_day|move_cap|daily_cap|position_cap)$/.test(k) && Number(v) >= 1e6
    ? 'no limit'
    : k === 'cooldown'
      ? v
        ? `one trade every ${v} s`
        : 'none'
      : k === 'fee'
        ? v
          ? `${v}% of every trade`
          : 'none'
        : k === 'baseline_n'
          ? `average of last ${v} marks`
          : k === 'noise_pct'
            ? v
              ? `up to ±${v}%`
              : 'off'
            : k === 'noise_hours'
              ? v
                ? `every ${v === 1 ? 'hour' : v + ' hours'}, 7 AM–10 PM`
                : 'off'
              : k === 'grade_scale'
                ? v === 1
                  ? '1× (standard)'
                  : `${scaleText(v)} ${v < 1 ? '(steadier stocks)' : '(wilder stocks)'}`
                : k === 'max_players'
                  ? Number(v) >= 1e6
                    ? 'no limit'
                    : `${v} player${v === 1 ? '' : 's'}`
                  : k === 'hold_hours'
                    ? v
                      ? `${v} hour${v === 1 ? '' : 's'}`
                      : 'none'
                    : k === 'position_cap'
                      ? `${num(v)} shares`
                      : k === 'filings_day'
                        ? `${v} a day`
                        : k === 'move_cap'
                          ? `+${v}% (×${+(1 + v / 100).toFixed(2)}, or ÷${+(1 + v / 100).toFixed(2)} down)`
                          : k === 'daily_cap'
                            ? `+${v}% (×${+(1 + v / 100).toFixed(2)})`
                            : k === 'dividend'
                              ? `${v}% of earnings, weekly`
                              : `${v}%`;
const COMMON_SUBJECTS = [
  'Math',
  'English',
  'Science',
  'Social Studies',
  'Physics',
  'Chemistry',
  'Biology',
  'French',
  'Spanish',
  'Phys Ed',
  'Health',
  'Computer Science',
  'Art',
  'Music',
  'Drama',
  'CTS',
];
const mySubjects = () => S.subj?.subjects || [];
const takes = (subject) => mySubjects().includes(initcap(subject));
const KIND = { quiz: 'Quiz', assignment: 'Assignment', test: 'Test', exam: 'Exam' };
const HUES = [0, 24, 45, 95, 150, 180, 205, 230, 265, 300, 330];
const STUDY_RATE = 4,
  STUDY_CAP = 120,
  STUDY_MIN = 15,
  STUDY_MAX = 120;
// The database only accepts these names (players_icon_check). Adding one needs a new
// supabase/*.sql that updates that check, like supabase/more_icons.sql.
const ICONS = {
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  leaf: '<path d="M5 20c0-9 6-15 15-15 0 9-6 15-14 15"/><path d="M5 20l8-8"/>',
  rocket:
    '<path d="M9 15c1-6 5-10 11-11-1 6-5 10-11 11z"/><path d="M9 15l-4-1 3-4h3M9 15l1 4 4-3v-3"/><path d="M4 20l3-3"/>',
  book: '<path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z"/><path d="M5 18a2 2 0 0 1 2-2h12M9 8h6"/>',
  atom: '<circle cx="12" cy="12" r="1.5"/><ellipse cx="12" cy="12" rx="9.5" ry="3.8"/><ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(120 12 12)"/>',
  note: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  crown: '<path d="M4 17 3 7l5 4 4-7 4 7 5-4-1 10z"/><path d="M4 20h16"/>',
  flame: '<path d="M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-4 5-4 8-1-1-2-2-2-4-2 2-3 5-3 8 0 4 3 7 7 7z"/>',
  paw: '<circle cx="6.5" cy="10" r="1.8"/><circle cx="10" cy="5.8" r="1.8"/><circle cx="14" cy="5.8" r="1.8"/><circle cx="17.5" cy="10" r="1.8"/><path d="M12 11c-3 0-6 4-6 6.5 0 1.6 1.6 2.6 3.2 2l2.8-1 2.8 1c1.6.6 3.2-.4 3.2-2C18 15 15 11 12 11z"/>',
  planet: '<circle cx="12" cy="12" r="5.5"/><path d="M16.9 6.9A10 3.4-25 1 1 4.9 12.5"/>',
  pencil: '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>',
  heart: '<path d="M12 20.5 4.6 13.3A4.9 4.9 0 0 1 12 6.6a4.9 4.9 0 0 1 7.4 6.7z"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.6 6.6 0 0 0 10.5 10.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M2.5 12h2M19.5 12h2M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  flask: '<path d="M9 3h6M10 3v6.5L5 18a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-8.5V3"/><path d="M7.4 15h9.2"/>',
  dna: '<path d="M8 2.5c0 4.8 8 4.7 8 9.5s-8 4.7-8 9.5M16 2.5c0 4.8-8 4.7-8 9.5s8 4.7 8 9.5"/><path d="M10.5 3.5h3M10 12h4M10.5 20.5h3"/>',
  gem: '<path d="M6.5 3.5h11l4 5.5L12 20.5 2.5 9z"/><path d="M2.5 9h19M9.5 3.5 8 9l4 11.5L16 9l-1.5-5.5"/>',
  snowflake:
    '<path d="M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6"/><path d="M9.5 4.5 12 6l2.5-1.5M9.5 19.5 12 18l2.5 1.5"/>',
  mountain: '<path d="M2.5 19.5 9 7l4.5 8 2.5-4 5.5 8.5z"/><path d="M6.8 11.2 9 12.5l1.8-1.3"/>',
  compass: '<circle cx="12" cy="12" r="9.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  gamepad:
    '<path d="M7 7.5h10a4.5 4.5 0 0 1 4.5 4.5v2a3.5 3.5 0 0 1-6.3 2.1L14 14.5h-4l-1.2 1.6A3.5 3.5 0 0 1 2.5 14v-2A4.5 4.5 0 0 1 7 7.5z"/><path d="M7.5 10v3.5M5.8 11.8h3.4M15.5 11h0M17.5 13h0"/>',
  anchor: '<circle cx="12" cy="5" r="2.5"/><path d="M12 7.5v14M8 11h8M4 13.5a8 8 0 0 0 16 0"/>',
  cup: '<path d="M4.5 9h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z"/><path d="M16.5 10.5h1.5a2.5 2.5 0 0 1 0 5h-1.9M8.5 3v3M12.5 3v3"/>',
};
const NAV = [
  ['market', 'Market', '<path d="M4 19V10M10 19V5M16 19v-7M22 19H2"/>'],
  ['portfolio', 'Portfolio', '<path d="M3 7h18v13H3z"/><path d="M8 7V4h8v3M3 12h18"/>'],
  ['file', 'File', '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M12 11v6M9 14h6"/>'],
  ['study', 'Study', '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/>'],
  [
    'league',
    'League',
    '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  ],
  [
    'leagues',
    'All leagues',
    '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
    1,
  ],
  ['rules', 'How it works', '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>', 1],
  [
    'settings',
    'Settings',
    '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    1,
  ],
  [
    'more',
    'More',
    '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    2,
  ],
];
const icon = (k, c = 'ic') =>
  `<svg class="${c}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k] || ICONS.star}</svg>`;
