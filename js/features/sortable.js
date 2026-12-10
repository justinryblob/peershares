/* ===== every table is sortable: click a column header ===== */
(() => {
  const yr = new Date().getFullYear();
  function val(td) {
    if (!td) return { n: null, s: '' };
    const ds = td.hasAttribute('data-sort')
      ? td.getAttribute('data-sort')
      : td.querySelector('[data-sort]')?.getAttribute('data-sort');
    if (ds != null && ds !== '' && !isNaN(+ds)) return { n: +ds, s: ds };
    const t = td.textContent.replace(/\s+/g, ' ').trim();
    if (!t || t === '—' || t === '-') return { n: null, s: '' };
    const neg = /^[−-]/.test(t) || !!td.querySelector('.down,.dn,svg.tri.dn') || /^▼/.test(t);
    const m = t
      .replace(/[▲▼+]/g, '')
      .match(/^[−-]?\s*(?:P\$)?\s*([\d,]+(?:\.\d+)?(?:e\d+)?)\s*(%|[KMBTkmbt]|Qa|Qi|Sx|Sp|Oc|No|Dc)?(?:\s|$)/);
    if (m) {
      let n = parseFloat(m[1].replace(/,/g, ''));
      const u = (m[2] || '').toUpperCase();
      // abbreviated sizes from abbr() (P$1.23M ... P$4.5Dc) scale back to their real size
      n *= u === 'K' ? 1e3 : ABBR.find(([, s]) => s.toUpperCase() === u)?.[0] || 1;
      return { n: neg ? -n : n, s: t };
    }
    const rk = t.match(/^#(\d+)/);
    if (rk) return { n: +rk[1], s: t };
    if (/^[A-Z][a-z]{2} \d{1,2},/.test(t)) {
      const d = Date.parse(
        t
          .replace(/a\.m\./, 'AM')
          .replace(/p\.m\./, 'PM')
          .replace(/^([A-Z][a-z]{2} \d{1,2}),/, '$1 ' + yr + ','),
      );
      if (!isNaN(d)) return { n: d, s: t };
    }
    return { n: null, s: t.toLowerCase() };
  }
  document.addEventListener(
    'click',
    (ev) => {
      const th = ev.target.closest('table thead th');
      if (!th || th.classList.contains('nosort') || ev.target.closest('button,a,input,select,label')) return;
      const table = th.closest('table'),
        tb = table.tBodies[0];
      if (!tb) return;
      // tables with their own sorting (features/tables.js, the admin table): a click beside the header's
      // button must not re-sort behind their back and leave their arrows and saved order wrong
      if (table.dataset.sortable != null || table.querySelector('[data-asort]')) return;
      const row = th.parentElement,
        col = [...row.children].reduce((a, c, i) => (c === th ? i : a), -1);
      if (col < 0) return;
      let ci = 0;
      for (const c of [...row.children].slice(0, col)) ci += c.colSpan || 1;
      const dir =
        th.getAttribute('aria-sort') === 'ascending'
          ? 'descending'
          : th.getAttribute('aria-sort') === 'descending'
            ? 'ascending'
            : null;
      row.querySelectorAll('th[aria-sort]').forEach((x) => x.removeAttribute('aria-sort'));
      const groups = [];
      for (const tr of [...tb.rows]) {
        if (groups.length && (tr.classList.contains('pi-drow') || tr.dataset.attach != null))
          groups[groups.length - 1].push(tr);
        else groups.push([tr]);
      }
      let out;
      {
        const d =
          dir ||
          (() => {
            const v = groups.map((g) => val(g[0].cells[ci]));
            return v.some((x) => x.n != null) ? 'descending' : 'ascending';
          })();
        th.setAttribute('aria-sort', d);
        th.dataset.sorted = '1';
        const k = d === 'ascending' ? 1 : -1;
        out = groups
          .map((g, i) => ({ g, i, v: val(g[0].cells[ci]) }))
          .sort((a, b) => {
            const x = a.v,
              y = b.v;
            if (x.n != null && y.n != null) return (x.n - y.n) * k || a.i - b.i;
            if (x.n != null) return -1;
            if (y.n != null) return 1;
            if (!x.s && y.s) return 1;
            if (x.s && !y.s) return -1;
            return x.s.localeCompare(y.s, undefined, { numeric: true }) * k || a.i - b.i;
          })
          .map((o) => o.g);
      }
      const f = document.createDocumentFragment();
      out.forEach((g) => g.forEach((r) => f.appendChild(r)));
      tb.appendChild(f);
    },
    true,
  );
})();
