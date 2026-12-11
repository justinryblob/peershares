/* ---------- LIQUID GLASS LENS (segmented toggles, glass on only) ----------
   Apple-style selection for Buy/Sell, chart style and candle size, the market ranges and Settings choices. With
   Liquid Glass on, the white pill behind the chosen option is a glass lens that this file moves. Tap another option
   (or press and drag along the toggle) and the lens lifts: it grows, turns clear and magnifies what's under it while it
   slides across, then settles into the new option and turns white again. Based on the clear slab in Wesley's Liquid
   Glass reference: bright top and bottom rims and a lens that bends what's behind it.
   How: each toggle gets a .g-lens child holding a copy of the toggle (.g-mag) that's moved and scaled to line up with
   the real one, so the lens shows a magnified view at any position. Views often redraw the whole page on a tap, so
   the lens's motion is kept per toggle (by its option names) and carries on in the redrawn toggle. Springs, not CSS
   transitions, so the lens can follow a finger and still bounce into place. */
const glassLens = (() => {
  const GROUPS = '.tabs, .seg, .pc-sty, .pc-iv, .ranges, .kinds, .help-tabs, .nav';
  const live = new Map(); // toggle key -> motion, so it survives a redraw
  const shown = new Set(); // {g, lens, mag, st} for toggles on the page now
  let raf = 0,
    last = 0,
    drag = null, // {e, id, x0, y0, x, y, moved}
    eatClick = 0;
  const on = () => document.documentElement.dataset.glass === 'on';
  const calm = () =>
    matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduce';
  const items = (g) =>
    [
      ...(g.matches('.pc-sty')
        ? g.querySelectorAll(':scope > [data-cstyle]')
        : g.querySelectorAll(':scope > button, :scope > label, :scope > a')),
    ].filter((i) => i.offsetParent !== null);
  const picked = (i) =>
    i.getAttribute('aria-selected') === 'true' ||
    i.getAttribute('aria-pressed') === 'true' ||
    i.getAttribute('aria-checked') === 'true' ||
    i.getAttribute('aria-current') === 'page' ||
    !!i.querySelector('input:checked');
  const usable = (i) => !i.disabled && !i.querySelector('input:disabled');
  const keyOf = (g) =>
    g.classList[0] +
    '|' +
    items(g)
      .map((i) => i.textContent.trim())
      .join('|');
  // an option's box, relative to its toggle
  function box(g, i) {
    const a = g.getBoundingClientRect(),
      b = i.getBoundingClientRect();
    return {
      x: b.left - a.left - g.clientLeft + g.scrollLeft + b.width / 2, // a nav that scrolls sideways
      y: b.top - a.top - g.clientTop + g.scrollTop + b.height / 2,
      w: b.width,
      h: b.height,
    };
  }
  function magnifier(e) {
    e.mag?.remove();
    const m = e.g.cloneNode(true);
    // options hidden by an attribute (e.g. the phone tab bar's data-more) stay hidden once the attributes go
    [...e.g.children].forEach((c, i) => {
      if (getComputedStyle(c).display === 'none') m.children[i].style.display = 'none';
    });
    m.querySelector('.g-lens')?.remove();
    // a copy only to look at: no inputs, ids or data-/aria- attributes for the page's own code to find
    for (const x of m.querySelectorAll('input')) x.remove();
    for (const x of [m, ...m.querySelectorAll('*')])
      for (const a of [...x.attributes]) if (/^(id|name|role|data-|aria-)/.test(a.name)) x.removeAttribute(a.name);
    m.classList.add('g-mag');
    m.setAttribute('aria-hidden', 'true');
    m.inert = true;
    // layout set here as well as in css/glass.css: if the lens or its copy were ever in the page flow (e.g. a stale
    // glass.css from before the lens), the toggle would grow to fit it, the lens would grow to match, and so on
    Object.assign(m.style, { position: 'absolute', left: '0', top: '0', margin: '0' });
    m.style.width = Math.max(e.g.offsetWidth, e.g.scrollWidth) + 'px';
    m.style.height = e.g.offsetHeight + 'px';
    e.lens.append(m);
    e.mag = m;
  }
  function attach(g, key) {
    if (g.closest('.g-lens') || [...shown].some((e) => e.g === g)) return;
    const its = items(g);
    if (its.length < 2) return;
    g.classList.add('g-lensed');
    const lens = document.createElement('span');
    lens.className = 'g-lens';
    lens.setAttribute('aria-hidden', 'true');
    lens.style.position = 'absolute';
    if (getComputedStyle(g).position === 'static') g.style.position = 'relative';
    g.prepend(lens);
    let st = live.get(key);
    // a fresh toggle starts on its choice; a redrawn one carries on from where its lens was
    if (!st || Date.now() - st.t > 1500) {
      const s = its.find(picked);
      const b = s ? box(g, s) : { x: 0, y: 0, w: 0, h: 0 };
      st = { x: b.x, y: b.y, w: b.w, h: b.h, vx: 0, vy: 0, vw: 0, vh: 0, l: 0, vl: 0, t: Date.now() };
      live.set(key, st);
    }
    const e = { g, lens, mag: null, st, key };
    magnifier(e);
    shown.add(e);
  }
  function scan() {
    if (!on()) {
      for (const e of shown) {
        e.lens.remove();
        e.g.classList.remove('g-lensed', 'g-lift');
      }
      shown.clear();
      return;
    }
    for (const e of shown) if (!e.g.isConnected || !e.lens.isConnected) shown.delete(e);
    // the key names a toggle by its options plus how many toggles with the same options come before it, so that
    // look-alike toggles (Settings has a Text: Auto/White/Black for the page, the bubble and the tables) each keep
    // their own lens; sharing one made the lenses pull against each other and stay lifted, half way between options
    const seen = new Map();
    for (const g of document.querySelectorAll(GROUPS)) {
      if (g.closest('.g-lens')) continue;
      const k = keyOf(g),
        n = seen.get(k) || 0;
      seen.set(k, n + 1);
      attach(g, k + '#' + n);
    }
    kick();
  }
  const kick = () => {
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };
  // a damped spring; returns [position, velocity]
  function spring(p, v, to, k, c, dt) {
    v += (k * (to - p) - c * v) * dt;
    return [p + v * dt, v];
  }
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.034, (now - last) / 1000) || 0.016;
    last = now;
    let busy = false;
    for (const e of shown) {
      if (!e.g.isConnected) {
        shown.delete(e);
        continue;
      }
      try {
        busy = step(e, dt) || busy;
      } catch (err) {
        // one toggle going wrong must not stop every other lens mid-move (that left lenses stuck, lifted)
        shown.delete(e);
        e.lens.remove();
        e.g.classList.remove('g-lensed', 'g-lift');
      }
    }
    if (busy) raf = requestAnimationFrame(frame);
  }
  function step(e, dt) {
    const { g, lens, st } = e,
      its = items(g);
    let t;
    if (drag?.e === e) {
      // held: follow the finger along the toggle, sized like the option under it
      const a = g.getBoundingClientRect(),
        near = nearest(e, drag.x, drag.y) || its[0];
      if (!near) return false;
      t = box(g, near);
      if (drag.moved)
        t.x = Math.max(t.w / 2, Math.min(g.scrollWidth - t.w / 2, drag.x - a.left - g.clientLeft + g.scrollLeft));
    } else {
      const s = its.find(picked);
      if (!s) {
        lens.style.opacity = '0';
        return false;
      }
      t = box(g, s);
    }
    lens.style.opacity = '';
    const far = Math.hypot(t.x - st.x, t.y - st.y);
    const tl = drag?.e === e || far > 3 ? 1 : 0;
    // when the target last moved (or a finger held it): a lens that hasn't settled 1.2s after that is put in place
    const now = Date.now();
    if (drag?.e === e || !st.tgt || Math.abs(st.tgt.x - t.x) + Math.abs(st.tgt.w - t.w) > 1) {
      st.tgt = { x: t.x, w: t.w };
      st.tgtT = now;
    }
    const bad = ![st.x, st.y, st.w, st.h, st.l, st.vx, st.vy, st.vw, st.vh, st.vl].every(Number.isFinite);
    if (calm() || bad || (drag?.e !== e && now - st.tgtT > 1200)) {
      Object.assign(st, { x: t.x, y: t.y, w: t.w, h: t.h, l: 0, vx: 0, vy: 0, vw: 0, vh: 0, vl: 0 });
    } else {
      [st.x, st.vx] = spring(st.x, st.vx, t.x, 380, 26, dt); // a little overshoot, like Apple's
      [st.y, st.vy] = spring(st.y, st.vy, t.y, 380, 26, dt);
      [st.w, st.vw] = spring(st.w, st.vw, t.w, 380, 30, dt);
      [st.h, st.vh] = spring(st.h, st.vh, t.h, 380, 30, dt);
      [st.l, st.vl] = spring(st.l, st.vl, tl, tl ? 520 : 260, tl ? 34 : 22, dt);
    }
    st.t = Date.now();
    draw(e);
    return (
      drag?.e === e ||
      Math.abs(t.x - st.x) + Math.abs(t.y - st.y) + Math.abs(t.w - st.w) + Math.abs(t.h - st.h) > 0.3 ||
      Math.abs(st.vx) + Math.abs(st.vl) > 0.5 ||
      Math.abs(st.l) > 0.01
    );
  }
  function draw(e) {
    const { g, lens, st } = e,
      l = Math.max(0, Math.min(1.2, st.l));
    // lifted: taller and a bit wider than the option, and what's under it is magnified
    const w = st.w + l * Math.max(14, st.h * 0.5),
      h = st.h + l * Math.min(st.h * 0.42, 16),
      left = st.x - w / 2,
      top = st.y - h / 2,
      m = 1 + l * 0.22;
    lens.style.cssText = `position:absolute;pointer-events:none;overflow:hidden;left:${left}px;top:${top}px;width:${w}px;height:${h}px;--l:${l.toFixed(3)}`;
    lens.classList.toggle('up', l > 0.25);
    g.classList.toggle('g-lift', l > 0.25);
    if (e.mag) {
      e.mag.style.transformOrigin = `${st.x}px ${st.y}px`;
      e.mag.style.transform = `translate(${-left}px, ${-top}px) scale(${m})`;
    }
  }
  function nearest(e, x, y) {
    let best = null,
      d = Infinity;
    for (const i of items(e.g)) {
      if (!usable(i)) continue;
      const r = i.getBoundingClientRect(),
        dd = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom) * 3);
      if (dd < d) {
        d = dd;
        best = i;
      }
    }
    return best;
  }
  const entryOf = (g) => [...shown].find((e) => e.g === g);
  document.addEventListener(
    'pointerdown',
    (ev) => {
      if (!on() || ev.button) return;
      const g = ev.target.closest?.('.g-lensed'),
        e = g && entryOf(g),
        it = e && ev.target.closest('button, label, a');
      if (!e || !it || !items(g).includes(it) || !usable(it)) return;
      drag = { e, id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, x: ev.clientX, y: ev.clientY, moved: false };
      kick();
    },
    true,
  );
  document.addEventListener(
    'pointermove',
    (ev) => {
      if (!drag || ev.pointerId !== drag.id) return;
      drag.x = ev.clientX;
      drag.y = ev.clientY;
      if (Math.abs(ev.clientX - drag.x0) > 6) drag.moved = true;
      kick();
    },
    true,
  );
  function release(ev, cancel) {
    if (!drag || ev.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!cancel && d.moved) {
      // dragged: choose the option the lens was let go over (the browser's own click lands on the toggle itself)
      const it = nearest(d.e, d.x, d.y);
      if (it && !picked(it)) it.click();
      eatClick = Date.now();
    }
    kick();
  }
  document.addEventListener('pointerup', (ev) => release(ev, false), true);
  document.addEventListener('pointercancel', (ev) => release(ev, true), true);
  document.addEventListener(
    'click',
    (ev) => {
      if (eatClick && Date.now() - eatClick < 400 && ev.isTrusted && ev.target.closest?.('.g-lensed')) {
        ev.preventDefault();
        ev.stopPropagation();
      }
      eatClick = 0;
      setTimeout(kick, 0);
    },
    true,
  );
  document.addEventListener('change', () => setTimeout(kick, 0), true);
  /* on/off switches: the thumb lifts into a clear glass lens while it's held and as it slides across (css/glass.css) */
  const SWITCH = '.sw input[type=checkbox], .toggle input[type=checkbox]';
  let pressed = null;
  document.addEventListener(
    'pointerdown',
    (ev) => {
      if (!on()) return;
      const lab = ev.target.closest?.('.sw, .toggle'),
        sw = lab?.querySelector('input[type=checkbox]');
      if (!sw || sw.disabled || !sw.matches(SWITCH)) return;
      pressed = sw;
      sw.classList.add('g-press');
    },
    true,
  );
  const unpress = () => {
    pressed?.classList.remove('g-press');
    pressed = null;
  };
  document.addEventListener('pointerup', () => setTimeout(unpress, 60), true);
  document.addEventListener('pointercancel', unpress, true);
  document.addEventListener(
    'change',
    (ev) => {
      const sw = ev.target;
      if (!on() || !sw.matches?.(SWITCH)) return;
      sw.classList.remove('g-flip');
      void sw.offsetWidth; // restart the animation
      sw.classList.add('g-flip');
      setTimeout(() => sw.classList.remove('g-flip'), 650);
    },
    true,
  );
  addEventListener('resize', kick);
  // pages redraw by replacing HTML: add lenses to new toggles; and follow Liquid Glass being switched on or off
  let q = 0;
  new MutationObserver((recs) => {
    // the lens's own copies, and the Floating Bubble's ticker (redrawn every second), have no toggles
    if (recs.every((r) => r.target.closest?.('.g-lens, #fb > .fb-c, #fbMeas') || r.target.id === 'fbMeas')) return;
    if (!q)
      q = requestAnimationFrame(() => {
        q = 0;
        scan();
      });
  }).observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['data-glass', 'aria-pressed', 'aria-selected', 'aria-checked', 'aria-current'],
  });
  setTimeout(scan, 0);
  setInterval(() => on() && scan(), 1500); // toggles that were hidden when drawn
  return { scan };
})();
