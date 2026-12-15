/* Re-fits every widget whenever the page re-renders, a price/number changes, or the window/column is resized. */
(() => {
  const MIN = 14;
  let queued = false;
  const fitV = (v) => {
    v.classList.remove('fit-wrap');
    v.style.fontSize = '';
    let f = parseFloat(getComputedStyle(v).fontSize) || 38;
    while (v.scrollWidth > v.clientWidth + 1 && f > MIN) {
      f = Math.max(MIN, f - 1);
      v.style.fontSize = f + 'px';
    }
    if (v.scrollWidth > v.clientWidth + 1) v.classList.add('fit-wrap');
  };
  // keep the grid a clean matrix: if a row ends early, the last card in it stretches to the edge
  const fillRows = (g) => {
    const items = [...g.children].filter((e) => e.classList.contains('w') && e.offsetParent);
    items.forEach((e) => {
      if (e.dataset.fill) {
        e.style.gridColumn = '';
        delete e.dataset.fill;
      }
    });
    const cs = getComputedStyle(g),
      cols = cs.gridTemplateColumns.split(' ').filter(Boolean).length;
    if (cols < 2) return;
    const gap = parseFloat(cs.columnGap) || 0,
      gr = g.getBoundingClientRect(),
      colW = (gr.width - gap * (cols - 1)) / cols;
    const rows = new Map();
    for (const e of items) {
      const r = e.getBoundingClientRect();
      const k = Math.round(r.top);
      (rows.get(k) || rows.set(k, []).get(k)).push({ e, r });
    }
    for (const row of rows.values()) {
      const last = row.reduce((a, b) => (b.r.right > a.r.right ? b : a));
      if (gr.right - last.r.right > colW / 2 && !/span\s*2/.test(getComputedStyle(last.e).gridRowEnd)) {
        const start = Math.round((last.r.left - gr.left) / (colW + gap)) + 1;
        last.e.style.gridColumn = `${start} / -1`;
        last.e.dataset.fill = '1';
      }
    }
  };
  const run = () => {
    queued = false;
    document.querySelectorAll('.widgets').forEach((g) => {
      if (g.closest('.wl-edit')) return;
      fillRows(g);
      g.querySelectorAll(':scope>.w .v').forEach(fitV);
      ro.observe(g);
    });
    document.querySelectorAll('.wl-pvbox > .w .v').forEach(fitV); // the add-widget preview
  };
  const schedule = () => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(run);
    }
  };
  const ro = new ResizeObserver(schedule);
  const FITS = '.widgets, .wl-sheet';
  new MutationObserver((ms) => {
    for (const m of ms) {
      const t = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      if (
        t &&
        (t.closest?.(FITS) ||
          [...m.addedNodes].some((n) => n.nodeType === 1 && (n.matches?.(FITS) || n.querySelector?.(FITS))))
      ) {
        schedule();
        return;
      }
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  addEventListener('resize', schedule);
  document.fonts?.ready.then(schedule);
  schedule();
})();
