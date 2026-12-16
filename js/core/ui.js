/* ---------- small UI helpers ---------- */
async function busy(btn, label, fn) {
  const t = btn.textContent;
  btn.disabled = true;
  btn.textContent = label;
  try {
    return await fn();
  } finally {
    if (btn.isConnected) {
      btn.textContent = t;
      btn.disabled = false;
    }
  }
}
const SCRAWL = ['done deal!', 'nice.', 'filled!', 'ka-ching', 'noted.'];
const TRADE_SCRAWL = {
  buy: ['bullish.', 'long and strong.', 'buy the dip!', 'to the moon?', 'believer.'],
  sell: ['cashed out.', 'taking profits.', 'paper hands?', 'see ya.', 'locked in.'],
};
const stampTime = (d) => {
  const t = new Date(d);
  return Date.now() - t < 864e5
    ? t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    : t.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
};
const slipHTML = (t) => {
  const st = S.byId[t.stock_id],
    list = TRADE_SCRAWL[t.side];
  return `<div class="oslip"><div><b>${t.side === 'buy' ? 'BUY' : 'SELL'} ${t.shares} ${esc(st?.ticker || '')} @ ${pnum(t.price)}</b><span class="scr">${list[Number(t.id) % list.length]}</span></div><span class="t">${esc(stampTime(t.created_at))}</span></div>`;
};
function toast(msg, bad, o = {}) {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  const now = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  t.innerHTML = `<div><b>${esc(o.title || (bad ? 'Order rejected' : 'Confirmed'))}</b><span class="msg"></span>${bad ? '' : `<span class="scr">${esc(o.scrawl || SCRAWL[Math.floor(Math.random() * SCRAWL.length)])}</span>`}</div><span class="t">${esc(now)}</span>`;
  t.querySelector('.msg').textContent = msg;
  const box = $('#toasts');
  box.append(t);
  try {
    if (box.matches(':popover-open')) box.hidePopover();
    box.showPopover();
  } catch (e) {}
  setTimeout(() => {
    t.remove();
    if (!box.childElementCount) {
      try {
        box.hidePopover();
      } catch (e) {}
    }
  }, 4800);
}
function show(id) {
  for (const s of ['auth', 'app', 'host']) $('#' + s).hidden = s !== id;
  $('#boot').hidden = true;
}
const tk = (p) =>
  p ? `<span class="tk" style="--h:${Number(p.hue) || 0}">${icon(p.icon)}${esc(p.ticker)}</span>` : '';
const lg = (l) => (l ? `<span class="lg" style="--h:${Number(l.hue) || 0}"><i></i>${esc(l.name)}</span>` : '');
const startNW = (l) => Number(l?.start_cash ?? 10000) + 2000;
const isCommish = () => S.league && S.league.created_by === S.uid;
function dialog({ title, body = '', ok = 'OK', okClass = 'primary', cancel = 'Cancel', onOk, onOpen, focus = true }) {
  const d = $('#dlg');
  $('#dlgTitle').textContent = title;
  $('#dlgBody').innerHTML = body;
  $('#dlgBody').oninput = null;
  $('#dlgBody').onchange = null;
  d.oncancel = null; // a dialog that blocked Esc (usernameDialog) must not keep blocking it for the next one
  $('#dlgErr').textContent = '';
  const okb = $('#dlgOk');
  okb.textContent = ok;
  okb.className = 'btn ' + okClass;
  okb.disabled = false;
  okb.hidden = !onOk;
  $('#dlgCancel').textContent = cancel;
  $('#dlgCancel').hidden = !cancel;
  okb.onclick = async (e) => {
    if (!onOk) return;
    e.preventDefault();
    try {
      const r = await busy(okb, 'Working…', onOk);
      if (r !== false) d.close();
    } catch (err) {
      $('#dlgErr').textContent = msgOf(err);
    }
  };
  d.showModal();
  if (onOpen) onOpen();
  // focus: false for dialogs people mostly open to look or navigate (the profile/More menu), so phones don't
  // pop the keyboard up over them
  const f = focus && d.querySelector('input[type=text]');
  if (f) f.focus();
}
const feedToast = (...a) => {
  if (!(store.get('ps_prefs') || {}).quiet) toast(...a);
};
const HIDE_LBL = { trades: 'trades', holdings: 'holdings', subjects: 'classes', study: 'study sessions' };
const hiddenList = (p) => (p?.hidden || []).map((k) => HIDE_LBL[k]).filter(Boolean);
const andJoin = (a) => (a.length < 2 ? a[0] || '' : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
const LOCK =
  '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
const lockTag = (p) => {
  const h = hiddenList(p);
  return h.length
    ? ` <span class="tag" title="${esc(p.display_name)} has ${esc(andJoin(h))} hidden">${LOCK}${h.length > 1 ? 'Private' : esc(h[0][0].toUpperCase() + h[0].slice(1)) + ' hidden'}</span>`
    : '';
};
const RISK_HEAD = '<p><b>⚠️ This can let players make huge, unfair gains or break the league.</b></p>';
// Resolves only once the warning has fully closed. The caller often opens the next dialog right away (Start a
// league → Make it Chaos → set up your stock); answering earlier let the warning's own close shut that next dialog.
const riskConfirm = (title, lines, ok = 'Yes, change it') =>
  new Promise((res) => {
    const d = $('#dlg');
    let done = false;
    const h = () => {
      d.removeEventListener('close', h);
      res(done);
    };
    d.addEventListener('close', h);
    dialog({
      title,
      ok,
      body:
        RISK_HEAD +
        `<ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul><p class="hint">Everyone in the league sees the change.</p>`,
      onOk: () => {
        done = true;
      },
    });
  });
// two-press warning for actions already inside a dialog: first press shows it, second press goes ahead
const riskGate = (key, lines) => {
  if (riskGate._k === key) {
    riskGate._k = null;
    return;
  }
  riskGate._k = key;
  throw new Error(
    '⚠️ This can let players make huge, unfair gains or break the league. ' +
      lines.join(' ') +
      ' Press the button again to confirm.',
  );
};
const msgOf = (e) => (e && (e.message || e.error_description || e.msg)) || 'Something went wrong. Try again.';
const swatchHTML = (name, cur) =>
  `<div class="swatches">${HUES.map((h) => `<label aria-label="Colour ${h}"><input type="radio" name="${name}" value="${h}" ${h === cur ? 'checked' : ''}><span style="--h:${h}"></span></label>`).join('')}</div>`;
const iconHTML = (name, cur) =>
  `<div class="icons">${Object.keys(ICONS)
    .map(
      (k) =>
        `<label aria-label="${k}"><input type="radio" name="${name}" value="${k}" ${k === cur ? 'checked' : ''}><span>${icon(k)}</span></label>`,
    )
    .join('')}</div>`;
const radio = (n) => document.querySelector(`input[name=${n}]:checked`)?.value;
