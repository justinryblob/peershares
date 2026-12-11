/* ---------- TUTORIAL ----------
   Shown once a player is associated with a school (or chose to be unaffiliated) and is in a league.
   To add a feature to the tutorial, add a step to TOUR below. Any page added to NAV (the main menu) gets a step
   automatically, and so does any element marked data-tour="Title" data-tour-text="What it does".
   Players who already finished or skipped the tutorial get a short "New on PeerShares" tour of just the new steps. */
const TOUR = [
  {
    id: 'welcome',
    title: 'Welcome to PeerShares',
    text: 'A one-minute tour of where everything is. Skip it any time with the button at the top, and replay it from Settings.',
  },
  {
    id: 'live',
    at: ['#live .lv'],
    go: '#market',
    title: 'Your stock',
    text: "This is you: your price and this week's change. Tap it for your chart and shortcuts to file a grade or study.",
  },
  {
    id: 'market',
    at: ['.nav a[href="#market"]'],
    go: '#market',
    title: 'Market',
    text: 'Every player in your league is a stock. The market lists them all, plus the league index fund. Tap any stock to open it.',
  },
  {
    id: 'buy',
    at: ['[data-side="buy"]', '#tGo'],
    go: () => '#stock-' + tourStock(),
    title: 'Where to buy',
    text: "On any stock's page, pick Buy, choose how many shares, then press the green button. Your total and the trading fee show before you confirm.",
  },
  {
    id: 'sell',
    at: ['[data-side="sell"]'],
    go: () => '#stock-' + tourStock(),
    title: 'Where to sell',
    text: 'Same panel, Sell tab. Pick how many shares to sell. Some leagues make you hold shares for a few hours before selling.',
  },
  {
    id: 'portfolio',
    at: ['.nav a[href="#portfolio"]'],
    go: '#portfolio',
    title: 'Portfolio',
    text: "Everything you own, what it's worth, and your dividends. Open any holding from here to sell it.",
  },
  {
    id: 'file',
    at: ['.nav a[href="#file"]'],
    go: '#file',
    title: 'File a grade',
    text: 'Got a mark back? File it here. Beating your usual moves your price up; missing it moves it down.',
  },
  {
    id: 'study',
    at: ['.nav a[href="#study"]'],
    go: '#study',
    title: 'Study',
    text: "Start a focus timer. Finished sessions pay you a little P$ and show the league you're putting in the work.",
  },
  {
    id: 'league',
    at: ['.nav a[href="#league"]'],
    go: '#league',
    title: 'League',
    text: 'Standings, the trading floor, house rules and your invite code. Owners find League settings here.',
  },
  {
    id: 'leagues',
    at: ['.nav a[href="#leagues"]', '#lsel'],
    title: 'All leagues',
    text: 'Switch leagues, join public ones (biggest first) or start your own. Each league has its own money.',
  },
  {
    id: 'settings',
    at: ['.nav a[href="#settings"]', '#hProfile'],
    title: 'Settings',
    text: 'Theme, text size, privacy, password and pop-ups. On a phone, tap your ticker at the top to find Settings.',
  },
  {
    id: 'glass',
    at: ['#stGlass'],
    go: '#settings',
    title: 'Liquid Glass (beta)',
    text: 'Want a new look? Switch on Liquid Glass for see-through glass panels, then slide from Clear to Frosted, pick a background (or use your own photo) and choose white or black text. The Floating Bubble and the stock tables get their own glass settings too (hold the bubble to change it right there). Switch it off any time for the classic look.',
  },
  {
    id: 'profile',
    at: ['#hProfile'],
    title: 'Your profile',
    text: 'Your name, colour, icon and subjects for this league, plus log out.',
  },
  {
    id: 'help',
    at: ['#helpBtn'],
    title: 'Questions? Ask the ?',
    text: 'Tap the ? in the corner any time. Ask where something is ("how do I sell?") and it can take you there or point it out. You can also report bugs, leave a review or suggest a feature.',
  },
];
let TOUR_STOCK = null;
function tourStock() {
  if (TOUR_STOCK && S.byTk[TOUR_STOCK]) return TOUR_STOCK;
  const o = S.players.find((p) => p.id !== S.me?.id) || S.me;
  TOUR_STOCK = o?.ticker;
  return TOUR_STOCK;
}
function tourSteps() {
  const steps = [...TOUR],
    have = new Set(steps.map((s) => s.id));
  for (const [h, l] of NAV)
    if (!have.has(h) && h !== 'more' && h !== 'rules') {
      steps.splice(steps.length - 3, 0, {
        id: h,
        at: [`.nav a[href="#${h}"]`],
        go: '#' + h,
        title: l,
        text: `Your ${l} page.`,
      });
      have.add(h);
    }
  for (const el of document.querySelectorAll('[data-tour]')) {
    const id = 'el:' + el.dataset.tour;
    if (!have.has(id)) {
      steps.push({
        id,
        at: [`[data-tour="${CSS.escape(el.dataset.tour)}"]`],
        title: el.dataset.tour,
        text: el.dataset.tourText || '',
      });
      have.add(id);
    }
  }
  return steps;
}
const tour = (() => {
  const seenKey = () => 'ps-tour-seen:' + S.uid,
    pendKey = () => 'ps-tour-pending:' + S.uid;
  let steps = [],
    i = 0,
    el = null,
    mode = 'full';
  const visible = (e) => {
    if (!e) return false;
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden';
  };
  const target = (s) => {
    for (const q of s.at || []) {
      for (const e of document.querySelectorAll(q)) if (visible(e)) return e;
    }
    return null;
  };
  function close(markAll) {
    if (mode !== 'one' && el && typeof help !== 'undefined') setTimeout(() => help.nudge(), 400);
    const seen = new Set(store.get(seenKey()) || []);
    for (const s of markAll ? tourSteps() : steps) seen.add(s.id);
    store.set(seenKey(), [...seen]);
    store.del(pendKey());
    el?.remove();
    el = null;
    document.removeEventListener('keydown', key, true);
    window.removeEventListener('resize', place);
  }
  function key(e) {
    if (!el) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      close(mode !== 'one');
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      next();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      back();
    }
  }
  function next() {
    if (i >= steps.length - 1 && mode === 'one') {
      close(false);
      return;
    }
    if (i >= steps.length - 1) {
      close(true);
      toast(mode === 'new' ? "You're caught up." : 'Tutorial done. Replay it any time from Settings.', false, {
        title: 'Tour complete',
        scrawl: 'class dismissed.',
      });
      return;
    }
    i++;
    show();
  }
  function back() {
    if (i > 0) {
      i--;
      show();
    }
  }
  function place() {
    if (!el) return;
    const s = steps[i],
      t = target(s),
      hole = el.querySelector('.tr-hole'),
      card = el.querySelector('.tr-card');
    if (!t) {
      hole.hidden = true;
      card.classList.add('mid');
      card.style.cssText = '';
      return;
    }
    hole.hidden = false;
    card.classList.remove('mid');
    const r = t.getBoundingClientRect(),
      pad = 6;
    Object.assign(hole.style, {
      left: r.left - pad + 'px',
      top: r.top - pad + 'px',
      width: r.width + pad * 2 + 'px',
      height: r.height + pad * 2 + 'px',
    });
    const cw = Math.min(360, innerWidth - 24),
      ch = card.offsetHeight || 200;
    let left = Math.min(Math.max(12, r.left + r.width / 2 - cw / 2), innerWidth - cw - 12);
    let top = r.bottom + 14 + ch < innerHeight ? r.bottom + 14 : Math.max(70, r.top - 14 - ch);
    card.style.cssText = `left:${left}px;top:${top}px;width:${cw}px`;
  }
  async function show() {
    const s = steps[i];
    if (!el) return;
    const dest = typeof s.go === 'function' ? s.go() : s.go;
    if (dest && location.hash !== dest) {
      location.hash = dest;
      await new Promise((r) => setTimeout(r, 380));
      if (!el) return; // skipped or closed while waiting
    }
    let t = target(s);
    if (t) {
      t.scrollIntoView({ block: 'center', behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 60));
      if (!el) return;
    }
    el.querySelector('.tr-k').textContent =
      mode === 'one' ? 'Here it is' : `${mode === 'new' ? 'New · ' : ''}${i + 1} of ${steps.length}`;
    el.querySelector('.tr-t').textContent = s.title;
    el.querySelector('.tr-x').textContent = s.text;
    el.querySelector('.tr-back').disabled = i === 0;
    el.querySelector('.tr-next').textContent = i === steps.length - 1 ? 'Done' : 'Next';
    place();
    el.querySelector('.tr-next').focus();
  }
  function start(m = 'full', only = null) {
    if (el || !S.me || (typeof H !== 'undefined' && H.on)) return;
    const seen = new Set(store.get(seenKey()) || []);
    mode = m;
    steps = only
      ? tourSteps().filter((s) => s.id === only)
      : m === 'new'
        ? tourSteps().filter((s) => !seen.has(s.id))
        : tourSteps();
    if (m === 'new') steps = steps.filter((s) => s.id !== 'welcome');
    if (!steps.length) return;
    i = 0;
    el = document.createElement('div');
    el.className = 'tr';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'PeerShares tutorial');
    el.innerHTML = `<div class="tr-hole" hidden></div><button type="button" class="tr-skip">Skip tutorial ✕</button>
      <div class="tr-card"><span class="tr-k"></span><h3 class="tr-t"></h3><p class="tr-x"></p><div class="tr-row"><button type="button" class="btn small ghost tr-back">Back</button><button type="button" class="btn small primary tr-next">Next</button></div><button type="button" class="tr-skip tr-skip-in">Skip tutorial ✕</button></div>`;
    document.body.append(el);
    for (const b of el.querySelectorAll('.tr-skip')) {
      b.onclick = () => close(mode !== 'one');
      if (mode === 'one') b.textContent = 'Close ✕';
    }
    el.querySelector('.tr-next').onclick = next;
    el.querySelector('.tr-back').onclick = back;
    el.addEventListener('click', (e) => {
      if (e.target === el) e.stopPropagation();
    });
    document.addEventListener('keydown', key, true);
    window.addEventListener('resize', place);
    show();
  }
  // waits until the player is in a league with no dialog open, then runs (or shows only what's new)
  setInterval(() => {
    if (
      el ||
      !S.uid ||
      !S.me ||
      $('#app').hidden ||
      $('#dlg').open ||
      (typeof H !== 'undefined' && H.on) ||
      route() === 'school'
    )
      return;
    if (store.get(pendKey())) {
      start('full');
      return;
    }
    const seen = store.get(seenKey());
    if (Array.isArray(seen) && seen.length && tourSteps().some((s) => !seen.includes(s.id))) start('new');
  }, 1500);
  return {
    start,
    one(id) {
      start('one', id);
    },
    has(id) {
      return tourSteps().some((s) => s.id === id);
    },
    queue() {
      if (S.uid && !Array.isArray(store.get(seenKey()))) store.set(pendKey(), 1);
    },
    replay() {
      store.del(seenKey());
      start('full');
    },
  };
})();
