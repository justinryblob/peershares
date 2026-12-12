/* ---------- ticker tape: scrolls by itself, and players can move it ----------
   Mouse wheel (or a trackpad swipe) scrolls it, a mouse can drag it, and on phones and tablets a finger can
   swipe it (with a little glide after letting go). Vertical swipes still scroll the page. It pauses while the
   mouse is over it, while it has keyboard focus, and for a moment after each drag, swipe or wheel turn.
   The strip holds its items twice over (see renderChrome / hostSync), so moving it by exactly one half and
   wrapping back is seamless in both directions. With reduced motion it never moves by itself or glides. */
function tapeScroller(wrap) {
  const strip = wrap?.firstElementChild;
  if (!strip) return;
  const SPEED = 40, // px per second when it scrolls by itself
    IDLE = 2500, // ms after a drag, swipe or wheel turn before it starts moving again
    FRICTION = 0.995; // how quickly a swipe's glide slows down (per ms)
  let x = 0, // how far the strip is moved left, in px, kept within [0, period)
    period = 0,
    v = 0, // glide speed in px per ms
    last = 0,
    resumeAt = 0,
    hover = false,
    focus = false,
    drag = null,
    dragged = false;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)'); // made once: matchMedia() on every frame added up
  const still = () => document.documentElement.dataset.motion === 'reduce' || reduce.matches;
  const apply = () => {
    if (period > 0) x = ((x % period) + period) % period;
    strip.style.transform = `translate3d(${-x}px,0,0)`;
  };
  const rest = () => {
    resumeAt = performance.now() + IDLE;
  };

  /* Scrolling by itself is handed to the browser as an endless animation (cruise), which runs off the main thread:
     moving the strip from a script on every frame kept the page busy 60 times a second for as long as it was open,
     which slow Chromebooks felt everywhere else on the page. The script loop (tick) only runs for what needs it:
     a swipe's glide, and waiting to start cruising again. Anything that takes over (a hover, a drag, the wheel, the
     keyboard, new prices, reduced motion) first stops the cruise where it is (halt). */
  let cruise = null,
    cruiseFrom = 0,
    seen = false,
    raf = 0;
  const halt = () => {
    if (!cruise) return;
    x = cruiseFrom + ((Number(cruise.currentTime) || 0) * SPEED) / 1000;
    cruise.cancel();
    cruise = null;
    apply();
  };
  const startCruise = () => {
    apply();
    cruiseFrom = x;
    cruise = strip.animate(
      [{ transform: `translate3d(${-x}px,0,0)` }, { transform: `translate3d(${-x - period}px,0,0)` }],
      { duration: (period / SPEED) * 1000, iterations: Infinity },
    );
  };
  // the loop runs only while the tape is on screen and the tab is showing (a hidden tape costs nothing)
  const run = () => {
    if (!raf && !cruise && seen && !document.hidden) {
      last = 0; // no jump for the time spent stopped
      raf = requestAnimationFrame(tick);
    }
  };
  // something took over: stop cruising, and let the loop decide what comes next
  const wake = () => {
    halt();
    run();
  };
  const tick = (t) => {
    raf = 0;
    if (!seen || document.hidden) return;
    const dt = Math.min(64, t - (last || t));
    last = t;
    if (!drag) {
      if (v && !still()) {
        x += v * dt;
        v *= FRICTION ** dt;
        if (Math.abs(v) < 0.02) v = 0;
        apply();
      } else if (!hover && !focus && t > resumeAt && !still() && period > 0) {
        v = 0;
        startCruise();
        return; // the browser moves it from here
      }
    }
    raf = requestAnimationFrame(tick);
  };
  new ResizeObserver(() => {
    // new prices, a font that finished loading, a text-size change
    const k = strip.children,
      p = k.length >= 2 ? k[Math.floor(k.length / 2)].offsetLeft - k[0].offsetLeft : 0;
    if (p === period) return;
    halt();
    period = p;
    run();
  }).observe(strip);
  new IntersectionObserver((es) => {
    seen = es[es.length - 1].isIntersecting;
    if (!seen) halt();
    run();
  }).observe(wrap);
  document.addEventListener('visibilitychange', run);
  // reduced motion switched on (Settings or the device): stop where it is
  reduce.addEventListener?.('change', wake);
  new MutationObserver(wake).observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });

  // mouse wheel / trackpad: either direction of the wheel moves the tape sideways
  wrap.addEventListener(
    'wheel',
    (e) => {
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (!d) return;
      e.preventDefault();
      wake();
      x += d * (e.deltaMode === 1 ? 20 : e.deltaMode === 2 ? wrap.clientWidth : 1);
      v = 0;
      rest();
      apply();
    },
    { passive: false },
  );

  // drag with a mouse, swipe with a finger or pen (touch-action: pan-y in the CSS leaves vertical swipes to the page)
  wrap.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    wake();
    drag = { id: e.pointerId, x0: e.clientX, from: x, lastX: e.clientX, lastT: e.timeStamp };
    dragged = false;
    v = 0;
  });
  wrap.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0;
    if (!dragged && Math.abs(dx) > 6) {
      dragged = true; // past this, letting go is a drag, not a tap on a ticker
      wrap.setPointerCapture(e.pointerId);
      wrap.classList.add('dragging');
    }
    if (!dragged) return;
    const dt = e.timeStamp - drag.lastT;
    if (dt > 0) v = 0.7 * ((drag.lastX - e.clientX) / dt) + 0.3 * v;
    drag.lastX = e.clientX;
    drag.lastT = e.timeStamp;
    x = drag.from - dx;
    apply();
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!dragged || e.type === 'pointercancel' || e.timeStamp - drag.lastT > 80) v = 0; // held still before letting go: no glide
    v = Math.max(-4, Math.min(4, v));
    drag = null;
    wrap.classList.remove('dragging');
    rest();
  };
  wrap.addEventListener('pointerup', end);
  wrap.addEventListener('pointercancel', end);
  // a drag that ends on a ticker must not open it
  wrap.addEventListener(
    'click',
    (e) => {
      if (dragged) {
        e.preventDefault();
        e.stopPropagation();
        dragged = false;
      }
    },
    true,
  );
  wrap.addEventListener('dragstart', (e) => e.preventDefault()); // no ghost image of a link while dragging
  wrap.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return;
    hover = true;
    wake();
  });
  wrap.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') hover = false;
  });

  // keyboard: Tab to the tape, then the arrow keys move it
  wrap.addEventListener('focus', () => {
    focus = true;
    wake();
  });
  wrap.addEventListener('blur', () => (focus = false));
  wrap.addEventListener('keydown', (e) => {
    const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    wake();
    if (still()) {
      x += dir * 160;
      apply();
    } else v = dir * 1.1;
  });
}
for (const w of document.querySelectorAll('.tape')) tapeScroller(w);
