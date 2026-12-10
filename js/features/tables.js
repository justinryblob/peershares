/* ---------- SORTABLE TABLES ----------
   Every table with headings can be sorted by clicking a heading: numbers go highest first,
   words go A to Z, and a second click flips it. The choice sticks when the page refreshes. */
const TSORT = {};
const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
function sortVal(td) {
  if (!td) return null;
  if (td.dataset.sort != null) return { n: Number(td.dataset.sort) };
  const inp = td.querySelector('input[type=number]');
  if (inp) return { n: Number(inp.value) };
  const tx = td.textContent.replace(/\s+/g, ' ').trim();
  if (!tx || tx === '–' || tx === '-') return null;
  if (/^just now$/i.test(tx)) return { n: Date.now() };
  let m = tx.match(/^(\d+)\s*([mhd]) ago$/i);
  if (m) return { n: Date.now() - Number(m[1]) * { m: 6e4, h: 36e5, d: 864e5 }[m[2].toLowerCase()] };
  m = tx.match(/^([A-Za-z]{3}) (\d{1,2})$/);
  if (m && MON[m[1].toLowerCase()] != null) {
    const d = new Date(new Date().getFullYear(), MON[m[1].toLowerCase()], Number(m[2]));
    if (d > Date.now()) d.setFullYear(d.getFullYear() - 1);
    return { n: d.getTime() };
  }
  m = tx.match(
    /^(up |down )?([−+-])?(?:P\$)?([\d,]+(?:\.\d+)?(?:e\d+)?)(M|B|T|Qa|Qi|Sx|Sp|Oc|No|Dc)?(%| sh|st|nd|rd|th)?(?: of \d+)?$/i,
  );
  if (m) {
    // big numbers are shown abbreviated (P$1.23M, see abbr()): scale them back so they sort above P$999,999
    const big = m[4] ? ABBR.find(([, s]) => s.toLowerCase() === m[4].toLowerCase())[0] : 1;
    const v = Number(m[3].replace(/,/g, '')) * big;
    return { n: m[1] === 'down ' || m[2] === '−' || m[2] === '-' ? -v : v };
  }
  return { t: tx.toLowerCase() };
}
const tableKey = (t) =>
  (H.on ? (location.hash || '').split('/').slice(0, 2).join('/') : route().replace(/^stock-.*/, 'stock')) +
  '|' +
  [...t.querySelectorAll('thead th')].map((th) => th.dataset.lbl ?? th.textContent.trim()).join('|');
function sortTable(t, col, dir) {
  const tb = t.tBodies[0];
  if (!tb) return;
  const rows = [...tb.rows];
  if (rows.some((r) => [...r.cells].some((c) => c.colSpan > 1))) return;
  const keyed = rows.map((r, i) => ({ r, i, v: sortVal(r.cells[col]) }));
  keyed.sort((a, b) => {
    if (!a.v && !b.v) return a.i - b.i;
    if (!a.v) return 1;
    if (!b.v) return -1;
    if (a.v.n != null && b.v.n != null) return (a.v.n - b.v.n) * dir || a.i - b.i;
    if (a.v.n != null) return -1;
    if (b.v.n != null) return 1;
    return a.v.t.localeCompare(b.v.t) * dir || a.i - b.i;
  });
  for (const k of keyed) tb.appendChild(k.r);
}
function enhanceTables(root) {
  for (const t of root.querySelectorAll('table')) {
    if (
      t.classList.contains('nosort') ||
      t.closest('.pc') ||
      t.querySelector('[data-asort]') ||
      !t.tHead ||
      !t.tBodies[0] ||
      t.tBodies[0].rows.length < 2
    )
      continue;
    const ths = [...t.tHead.rows[0].cells];
    if (t.dataset.sortable) continue;
    t.dataset.sortable = '1';
    const key = tableKey(t),
      st = TSORT[key];
    ths.forEach((th, i) => {
      const label = th.textContent.trim();
      th.dataset.lbl = label;
      const vals = [...t.tBodies[0].rows].map((r) => sortVal(r.cells[i])).filter(Boolean);
      if (!label || !vals.length) return;
      const numeric = vals.filter((v) => v.n != null).length >= vals.length / 2;
      const on = st && st.col === i,
        arrow = on ? (numeric ? (st.dir < 0 ? ' ▼' : ' ▲') : st.dir > 0 ? ' A–Z' : ' Z–A') : '';
      th.setAttribute('aria-sort', on ? (st.dir < 0 ? 'descending' : 'ascending') : 'none');
      th.innerHTML = `<button type="button" class="ths">${esc(label)}<span class="ar">${arrow}</span></button>`;
      th.firstChild.onclick = (e) => {
        e.stopPropagation();
        const cur = TSORT[key];
        TSORT[key] =
          cur && cur.col === i
            ? { col: i, dir: -cur.dir, num: numeric }
            : { col: i, dir: numeric ? -1 : 1, num: numeric };
        t.dataset.sortable = '';
        for (const h of ths) {
          h.innerHTML = esc(h.dataset.lbl || '');
        }
        sortTable(t, i, TSORT[key].dir);
        enhanceTables(t.parentNode);
        t.tHead.rows[0].cells[i].querySelector('.ths')?.focus(); // the header was rebuilt: keep keyboard focus on it
      };
    });
    if (st) sortTable(t, st.col, st.dir);
  }
}
/* ---------- per-view binding ---------- */
function bindView(r) {
  for (const tr of document.querySelectorAll('[data-go]')) {
    tr.onclick = () => (location.hash = tr.dataset.go);
    tr.onkeydown = (e) => {
      // only when the row itself has focus: Enter on a button inside it (e.g. Remove) is that button's
      if (e.key === 'Enter' && e.target === tr) location.hash = tr.dataset.go;
    };
  }
  if (r.startsWith('stock-')) bindStock(r.slice(6));
  if (r.startsWith('adm-')) bindAdminLeague(r.slice(4));
  if (r === 'file') bindFile();
  if (r === 'study') bindStudy();
  if (r === 'league') bindLeague();
  if (r === 'leagues') bindHub();
  if (r === 'admin') bindAdmin();
  if (r === 'fund') bindFund();
  if (r.startsWith('lev-')) bindLevFund(r.slice(4));
  if (r === 'lset') bindLeagueSettings();
  if (r === 'portfolio') bindBearClose();
  if (r === 'settings') bindSettings();
  if (r === 'school') bindSchool();
  for (const b of document.querySelectorAll('[data-copy]'))
    b.onclick = async () => {
      try {
        await navigator.clipboard.writeText(S.league.code);
        toast('Invite code copied');
      } catch {
        toast('Copy failed. The code is ' + S.league.code, true);
      }
    };
  study.renderBadge();
}
