const $ = (s) => document.querySelector(s);
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
/* Big-number shorthand: 1M+ becomes M, B, T, Qa, Qi, Sx, Sp, Oc, No, Dc (3 significant figures),
   and past 999Dc (10^36) powers of ten: 1.23e40. Money goes up to about 10^298 (see supabase/unlimited_money.sql). */
const ABBR = [
  [1e6, 'M'],
  [1e9, 'B'],
  [1e12, 'T'],
  [1e15, 'Qa'],
  [1e18, 'Qi'],
  [1e21, 'Sx'],
  [1e24, 'Sp'],
  [1e27, 'Oc'],
  [1e30, 'No'],
  [1e33, 'Dc'],
];
const abbr = (n) => {
  n = Number(n) || 0;
  const a = Math.abs(n),
    sg = n < 0 ? '-' : '';
  let i = ABBR.length - 1;
  while (i > 0 && a < ABBR[i][0]) i--;
  let q = Number((a / ABBR[i][0]).toPrecision(3));
  if (q >= 1000 && i < ABBR.length - 1) {
    i++;
    q = Number((a / ABBR[i][0]).toPrecision(3));
  }
  if (q >= 1000) return sg + Number(a.toPrecision(3)).toExponential().replace('+', '');
  return sg + q + ABBR[i][1];
};
const isBig = (n) => Math.abs(Number(n) || 0) >= 1e6;
const num = (n, d = 0) =>
  isBig(n) ? abbr(n) : Number(n || 0).toLocaleString('en-CA', { minimumFractionDigits: d, maximumFractionDigits: d });
const pnum = (n, d = 2) => (isBig(n) ? abbr(n) : Number(n || 0).toFixed(d));
const money = (n) => 'P$' + num(n, 2);
const cls = (n) => (n > 0.004 ? 'up' : n < -0.004 ? 'down' : 'flat');
const TRI = '<svg class="tri" viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1 9.5 9H.5z"/></svg>';
const pct = (n) =>
  (n > 0.004
    ? TRI + '<span class="sr">up </span>'
    : n < -0.004
      ? TRI.replace('class="tri"', 'class="tri dn"') + '<span class="sr">down </span>'
      : '') +
  pnum(Math.abs(n)) +
  '%';
const pctT = (n) => (n > 0.004 ? '+' : n < -0.004 ? '−' : '') + pnum(Math.abs(n)) + '%';
const r2 = (n) => Math.round(n * 100) / 100;
const initcap = (s) =>
  String(s || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/(^|[^a-z0-9])([a-z])/g, (m, a, b) => a + b.toUpperCase());
const ago = (d) => {
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + 'm ago';
  if (s < 86400) return Math.floor(s / 3600) + 'h ago';
  if (s < 604800) return Math.floor(s / 86400) + 'd ago';
  return new Date(d).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
};
const dstr = (d) => new Date(d).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
const ord = (n) => n + (['th', 'st', 'nd', 'rd'][((n % 100) - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
const store = {
  get(k) {
    try {
      return JSON.parse(localStorage.getItem(k));
    } catch {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  },
  del(k) {
    try {
      localStorage.removeItem(k);
    } catch {}
  },
};
