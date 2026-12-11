/* ---------- search in dropdowns ----------
   Any dropdown (<select>) with a list long enough to hunt through (SELSEARCH_MIN options or more, e.g. the league
   picker, the admin "view as" picker, the bubble's ticker list) opens a list with a search box on top instead of the
   browser's own list: typing filters it at once. Picking an option sets the <select> and fires its usual 'change', so
   the code that owns each dropdown doesn't change. Arrow keys on a closed dropdown still step through it as usual.
   The list sits in the top layer (popover) so it shows over dialogs and the Floating Bubble. */
const SELSEARCH_MIN = 6;
const selSearch = (() => {
  let box = null, // the open list: { sel, wrap, input, list, items, at }
    touchMoved = false;
  const wanted = (s) =>
    s instanceof HTMLSelectElement &&
    !s.multiple &&
    !s.disabled &&
    (s.size || 1) <= 1 &&
    !s.closest('.g-mag') &&
    !s.hasAttribute('data-nosearch') &&
    s.options.length >= SELSEARCH_MIN;
  const norm = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  function close(refocus) {
    if (!box) return;
    const { sel, wrap } = box;
    box = null;
    try {
      wrap.hidePopover?.();
    } catch (e) {}
    wrap.remove();
    sel.setAttribute('aria-expanded', 'false');
    if (refocus) sel.focus({ preventScroll: true });
  }
  function pick(o) {
    const sel = box.sel;
    close(true);
    if (!o || o.disabled || o.selected) return;
    sel.value = o.value;
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function mark(i) {
    const vis = box.items.filter((x) => !x.li.hidden);
    if (!vis.length) return (box.at = -1);
    i = Math.max(0, Math.min(vis.length - 1, i));
    box.at = i;
    for (const x of box.items) x.li.classList.toggle('on', x === vis[i]);
    vis[i].li.scrollIntoView({ block: 'nearest' });
    box.input.setAttribute('aria-activedescendant', vis[i].li.id);
  }
  function filter() {
    const q = norm(box.input.value.trim());
    let n = 0;
    for (const x of box.items) {
      x.li.hidden = !!q && !x.key.includes(q);
      if (!x.li.hidden) n++;
    }
    box.none.hidden = n > 0;
    mark(0);
  }
  function open(sel) {
    close(false);
    const wrap = document.createElement('div');
    wrap.className = 'ssel';
    const input = document.createElement('input');
    input.type = 'search';
    input.className = 'ssel-q';
    input.placeholder = 'Search';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-expanded', 'true');
    input.setAttribute(
      'aria-label',
      'Search ' + (sel.getAttribute('aria-label') || sel.labels?.[0]?.textContent || ''),
    );
    const list = document.createElement('ul');
    list.className = 'ssel-list';
    list.setAttribute('role', 'listbox');
    list.id = 'sselList';
    input.setAttribute('aria-controls', list.id);
    const none = document.createElement('p');
    none.className = 'ssel-none';
    none.textContent = 'No matches';
    none.hidden = true;
    const items = [];
    [...sel.options].forEach((o, i) => {
      if (o.hidden) return;
      const li = document.createElement('li');
      li.id = 'sselOpt' + i;
      li.setAttribute('role', 'option');
      li.textContent = o.textContent; // text only: option labels come from the database
      if (o.selected) li.setAttribute('aria-selected', 'true');
      if (o.disabled) li.setAttribute('aria-disabled', 'true');
      const g = o.parentElement instanceof HTMLOptGroupElement ? o.parentElement.label : '';
      li.addEventListener('click', () => pick(o));
      items.push({ o, li, key: norm(o.textContent + ' ' + g) });
      list.append(li);
    });
    wrap.append(input, list, none);
    if (wrap.showPopover) wrap.popover = 'manual';
    document.body.append(wrap);
    try {
      wrap.showPopover?.();
    } catch (e) {}
    box = { sel, wrap, input, list, items, none, at: 0 };
    sel.setAttribute('aria-expanded', 'true');
    place();
    input.addEventListener('input', filter);
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        mark(box.at + (ev.key === 'ArrowDown' ? 1 : -1));
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        const vis = box.items.filter((x) => !x.li.hidden);
        pick(vis[box.at]?.o);
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        close(true);
      } else if (ev.key === 'Tab') close(false);
    });
    // start on the chosen option
    const cur = items.findIndex((x) => x.o.selected);
    mark(cur < 0 ? 0 : cur);
    // phones: don't pop the keyboard up over a short list straight away; desktops type at once
    if (!matchMedia('(pointer: coarse)').matches) input.focus({ preventScroll: true });
  }
  // under the dropdown (or above it, if there's more room there); a sheet at the bottom on phones
  function place() {
    if (!box) return;
    const { sel, wrap } = box,
      r = sel.getBoundingClientRect(),
      vw = document.documentElement.clientWidth,
      vh = innerHeight;
    if (vw <= 720) {
      wrap.classList.add('sheet');
      wrap.style.cssText = '';
      return;
    }
    const w = Math.min(vw - 16, Math.max(r.width, 260)),
      below = vh - r.bottom - 12,
      above = r.top - 12,
      up = below < 240 && above > below,
      h = Math.min(420, up ? above : below);
    wrap.style.cssText = `left:${Math.max(8, Math.min(r.left, vw - w - 8))}px;width:${w}px;max-height:${Math.max(160, h)}px;${up ? `bottom:${vh - r.top + 6}px` : `top:${r.bottom + 6}px`}`;
  }
  const opener = (ev) => {
    const sel = ev.target;
    if (!wanted(sel)) return false;
    ev.preventDefault();
    if (box?.sel === sel) close(true);
    else open(sel);
    return true;
  };
  document.addEventListener(
    'mousedown',
    (ev) => {
      if (ev.button === 0 && !opener(ev) && box && !box.wrap.contains(ev.target)) close(false);
    },
    true,
  );
  // touch: let a scroll that starts on a dropdown be a scroll; a tap opens the searchable list
  document.addEventListener('touchstart', () => (touchMoved = false), { capture: true, passive: true });
  document.addEventListener('touchmove', () => (touchMoved = true), { capture: true, passive: true });
  document.addEventListener(
    'touchend',
    (ev) => {
      if (touchMoved) return;
      if (!opener(ev) && box && !box.wrap.contains(ev.target)) close(false);
    },
    true,
  );
  document.addEventListener(
    'keydown',
    (ev) => {
      const sel = ev.target;
      if (!wanted(sel) || ev.ctrlKey || ev.metaKey) return;
      if (ev.key === 'Enter' || ev.key === ' ' || (ev.altKey && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp'))) {
        ev.preventDefault();
        open(sel);
      }
    },
    true,
  );
  addEventListener('resize', () => place());
  addEventListener(
    'scroll',
    (ev) => {
      if (box && !box.wrap.contains(ev.target)) close(false);
    },
    true,
  );
  // the page redrew and the dropdown is gone
  setInterval(() => box && !box.sel.isConnected && close(false), 500);
  return { open, close };
})();
