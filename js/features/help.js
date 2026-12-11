/* ---------- HELP BUTTON (bottom right) ----------
   "Ask" answers questions about finding your way around PeerShares. It runs entirely in the browser, matching your
   question against the help topics below plus every tutorial step (TOUR) and menu page (NAV), so new features that get
   a tutorial step are answerable automatically. No AI service is called, so it costs nothing per question.
   The other tabs send bug reports, reviews and feature ideas to the `feedback` table (site admins read them under Inbox).
   Accounts older than 7 days can hide the button: hold it (or right-click) → Hide, or Settings → Appearance. */
const HELP = [
  {
    k: 'buy purchase invest shares stock get',
    t: 'Buying shares',
    a: "Open the Market, tap any player's stock, choose Buy, set how many shares, then press the green button. Your total and the trading fee show before you confirm.",
    go: () => '#stock-' + tourStock(),
    step: 'buy',
  },
  {
    k: 'sell cash out selling dump',
    t: 'Selling shares',
    a: 'Open a stock you own (from Portfolio or the Market), switch to Sell, choose how many shares and confirm. Some leagues make you hold shares a few hours before selling.',
    go: () => '#stock-' + tourStock(),
    step: 'sell',
  },
  {
    k: 'grade mark file filing test quiz exam assignment report card',
    t: 'Filing a grade',
    a: 'Go to File, pick the assignment (or add it), type your mark and file it. Beating your usual moves your price up; missing it moves it down.',
    go: '#file',
    step: 'file',
  },
  {
    k: 'study timer focus session',
    t: 'Studying',
    a: 'Open Study, pick a length and start the timer. Finished sessions pay a little P$ and show up for your league.',
    go: '#study',
    step: 'study',
  },
  {
    k: 'portfolio holdings own owned dividends net worth',
    t: 'Your portfolio',
    a: "Portfolio shows everything you own, what it's worth and your dividends.",
    go: '#portfolio',
    step: 'portfolio',
  },
  {
    k: 'settings theme dark light text size font bigger privacy password',
    t: 'Settings',
    a: 'Settings has theme, text size, Liquid Glass, privacy, your password and pop-ups. On a phone, tap your ticker at the top, then Settings.',
    go: '#settings',
    step: 'settings',
  },
  {
    k: 'join league invite code friend',
    t: 'Joining a league',
    a: 'Open All leagues and type the 6-character invite code, or join a public league from the list (biggest first). Some leagues need a password from their owner.',
    go: '#leagues',
    step: 'leagues',
  },
  {
    k: 'create start new league make own',
    t: 'Starting a league',
    a: 'Open All leagues and use Start a league. To start one for your school, open Leagues at my school and press N or the Start button.',
    go: '#leagues',
  },
  {
    k: 'school board district change school classmates',
    t: 'Your school',
    a: "Open Find my school (also in Settings → Help and school). Search a board or go straight to your school's name, then join its leagues.",
    go: '#school',
  },
  {
    k: 'league standings rank leaderboard rules invite',
    t: 'Your league',
    a: 'League shows standings, the trading floor, house rules and the invite code. Owners and co-owners find League settings there.',
    go: '#league',
    step: 'league',
  },
  {
    k: 'owner commissioner league settings password limit players max rules chaos',
    t: 'League settings',
    a: 'Owners open League → League settings for house rules, a join password, the player limit, school link and more. Co-owners can change the player limit.',
    go: '#lset',
  },
  {
    k: 'limit order buy dip sell rise target price automatic later offline',
    t: 'Limit orders',
    a: "Open any stock and pick the Limit tab. Choose Buy if it drops or Sell if it rises, the shares and your price. It fills by itself the moment the price gets there, even when you're offline, as a normal trade. Your open orders are on your Portfolio, where you can cancel them.",
    go: () => '#stock-' + tourStock(),
  },
  {
    k: 'calendar earnings upcoming test exam quiz assignment date report due',
    t: 'Earnings calendar',
    a: "Open your own stock page and press Add a date under Upcoming reports to mark a test or assignment ahead of time. The Market shows everyone's next two weeks. Only the type and date are public unless you choose to show the class.",
    go: () => '#stock-' + (S.me?.ticker || tourStock()),
  },
  {
    k: 'bear short bet fall drop',
    t: 'Bear positions',
    a: "If your league allows them, open someone else's stock and pick the Bear tab. You profit if it falls and can never lose more than your stake.",
    go: () => '#stock-' + tourStock(),
  },
  {
    k: 'index fund leveraged etf whole league',
    t: 'Index and leveraged funds',
    a: 'The index fund follows the whole league. Find it, and any leveraged funds, on the Market page.',
    go: '#fund',
  },
  {
    k: 'liquid glass transparent see through frosted blur background wallpaper photo picture image colour color look style beta bubble table tables outline',
    t: 'Liquid Glass',
    a: "Settings → Liquid Glass turns on see-through glass panels (it's in beta). Slide from Clear to Frosted, pick a background, a colour or your own photo, and choose Auto, White or Black text. Below that, the Floating Bubble and the stock tables have their own glass, background and text settings; both start see-through, and the bubble has a thin outline you can turn off. You can also hold the bubble to change its glass. It's saved on this device only, and switching it off brings back the classic look.",
    go: '#settings',
    step: 'glass',
  },
  {
    k: 'how price works move surprise streak momentum rules prospectus',
    t: 'How prices work',
    a: 'Your price reacts to surprises: marks above your usual push it up, misses push it down, and streaks compound. The full rules are under How it works.',
    go: '#rules',
  },
  {
    k: 'bubble floating ticker pill top',
    t: 'The Floating Bubble',
    a: 'The bubble is your live ticker. Tap it to open, hold it (or right-click) to customize. You can hide it in Settings → Appearance.',
    go: '#settings',
  },
  {
    k: 'help question ask assistant bug report review feature idea suggest feedback',
    t: 'This help',
    a: 'Ask me where anything is. The tabs above let you report a bug, leave a review or suggest a feature; the team reads every one.',
  },
  {
    k: 'tutorial tour walkthrough guide',
    t: 'The tutorial',
    a: 'Replay the tour from Settings → Help and school → Replay tutorial.',
    act: () => {
      location.hash = '#market';
      setTimeout(() => tour.replay(), 350);
    },
  },
  {
    k: 'install app home screen download phone icon add launcher pwa',
    t: 'Installing the app',
    a: 'PeerShares can live on your home screen like an app. On Android, Chromebooks and computers: Settings → App → Install PeerShares, or Install in the browser menu. On iPhone: in Safari tap Share, then Add to Home Screen.',
    go: '#settings',
  },
  {
    k: 'delete account remove close account',
    t: 'Deleting your account',
    a: "Settings → Delete account. You type your username to confirm, and it can't be undone.",
    go: '#settings',
  },
  {
    k: 'logout log out sign out',
    t: 'Logging out',
    a: "Settings → Sessions → Log out. On a computer there's also Log out at the top right.",
    go: '#settings',
  },
  {
    k: 'subjects classes courses',
    t: 'Your subjects',
    a: 'Tap your ticker at the top, then My subjects. You can only file grades in your subjects.',
    act: () => setTimeout(() => subjectsDialog(), 60),
  },
  {
    k: 'profile name colour color icon motto ticker',
    t: 'Your profile',
    a: 'Tap your ticker at the top right to change your name, colour, icon and motto for this league.',
    step: 'profile',
  },
];
const helpTopics = () => {
  const list = [...HELP],
    have = new Set(list.map((h) => h.step).filter(Boolean));
  for (const s of tourSteps())
    if (s.id !== 'welcome' && !have.has(s.id))
      list.push({
        k: `${s.title} ${s.id}`,
        t: s.title,
        a: s.text,
        step: s.id,
        go: typeof s.go === 'function' ? s.go : s.go,
      });
  return list;
};
function helpAnswer(q) {
  const words = sNorm(q)
    .split(' ')
    .filter(
      (w) =>
        w.length > 1 && !/^(how|do|i|the|a|to|can|where|is|my|what|in|on|of|it|for|you|me|and|does|get|find)$/.test(w),
    );
  if (!words.length) return null;
  let best = null,
    bestScore = 0;
  for (const h of helpTopics()) {
    const hay = sNorm(`${h.k} ${h.t} ${h.a}`).split(' ');
    let sc = 0;
    for (const w of words) {
      if (
        sNorm(h.k)
          .split(' ')
          .some((x) => x.startsWith(w) || (w.length > 3 && w.startsWith(x)))
      )
        sc += 3;
      else if (hay.some((x) => x.startsWith(w))) sc += 1;
    }
    if (sc > bestScore) {
      bestScore = sc;
      best = h;
    }
  }
  return bestScore >= 2 ? best : null;
}

const help = (() => {
  const prefKey = 'helpHide';
  const oldEnough = () => {
    const c = S.session?.user?.created_at;
    return !!c && Date.now() - new Date(c) >= 7 * 864e5;
  };
  const hidden = () => !!prefs()[prefKey] && oldEnough();
  let btn = null,
    box = null,
    tab = 'ask',
    chat = [],
    chatSeq = 0, // answers get a stable id: their buttons must still find them after old messages are trimmed
    hold = null,
    held = false;
  function mount() {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'helpBtn';
    btn.setAttribute('aria-label', 'Help: ask about PeerShares, report a bug, review or suggest a feature');
    btn.title = 'Help · hold or right-click for options';
    btn.innerHTML = '<span aria-hidden="true">?</span>';
    document.body.append(btn);
    btn.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      held = false;
      clearTimeout(hold);
      hold = setTimeout(() => {
        held = true;
        navigator.vibrate && navigator.vibrate(12);
        menu();
      }, 450);
    });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(ev, () => clearTimeout(hold));
    btn.addEventListener('click', (e) => {
      if (held) {
        held = false;
        e.preventDefault();
        return;
      }
      toggle();
    });
    btn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      clearTimeout(hold);
      menu();
    });
    document.addEventListener('pointerdown', (e) => {
      if (box && !box.contains(e.target) && !btn.contains(e.target) && !e.target.closest('.help-menu')) close();
      document.querySelectorAll('.help-menu').forEach((m) => {
        if (!m.contains(e.target) && !btn.contains(e.target)) m.remove();
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && box) {
        close();
        btn.focus();
      }
    });
    setInterval(sync, 800);
    sync();
  }
  function sync() {
    if (!btn) return;
    const show = !!S.uid && (!$('#app').hidden || !$('#host').hidden) && !hidden();
    btn.hidden = !show;
    if (!show && box) close();
    document.body.classList.toggle('help-on', show);
  }
  function menu() {
    document.querySelectorAll('.help-menu').forEach((m) => m.remove());
    const m = document.createElement('div');
    m.className = 'help-menu';
    m.setAttribute('role', 'menu');
    m.innerHTML = oldEnough()
      ? '<button type="button" role="menuitem" data-h="hide">Hide the help button</button><p>Bring it back in Settings → Appearance.</p>'
      : `<p>You can hide the help button once your account is a week old (${Math.max(1, 7 - Math.floor((Date.now() - new Date(S.session?.user?.created_at || Date.now())) / 864e5))} more day${'s'}).</p>`;
    document.body.append(m);
    m.querySelector('[data-h=hide]')?.addEventListener('click', () => {
      setPref(prefKey, true);
      m.remove();
      sync();
      toast('Help button hidden. Turn it back on in Settings → Appearance.', false, {
        title: 'Help',
        scrawl: 'got it.',
      });
    });
  }
  function toggle() {
    box ? close() : open();
  }
  function close() {
    box?.remove();
    box = null;
    btn?.setAttribute('aria-expanded', 'false');
  }
  function open(t) {
    if (t) tab = t;
    close();
    box = document.createElement('div');
    box.className = 'help-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Help');
    document.body.append(box);
    btn.setAttribute('aria-expanded', 'true');
    render();
  }
  const TABS = [
    ['ask', 'Ask'],
    ['bug', 'Report a bug'],
    ['review', 'Review'],
    ['feature', 'Suggest a feature'],
  ];
  function render() {
    if (!box) return;
    const tabs = [...TABS, ...(S.isAdmin ? [['inbox', 'Inbox']] : [])];
    box.innerHTML = `<div class="help-hd"><b>Help</b><button type="button" class="help-x" aria-label="Close help">✕</button></div>
      <div class="help-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" data-t="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</div>
      <div class="help-body">${tab === 'ask' ? askHTML() : tab === 'inbox' ? '<p class="hint">Loading…</p>' : formHTML(tab)}</div>`;
    box.querySelector('.help-x').onclick = close;
    for (const b of box.querySelectorAll('[data-t]'))
      b.onclick = () => {
        tab = b.dataset.t;
        render();
      };
    if (tab === 'ask') bindAsk();
    else if (tab === 'inbox') inbox();
    else bindForm(tab);
  }
  const SUGG = [
    'How do I buy shares?',
    'Where do I sell?',
    'How do I file a grade?',
    'Where are settings?',
    'How do I join a league?',
    'How do prices work?',
  ];
  function askHTML() {
    return `<div class="help-chat" id="helpChat">${chat.length ? chat.map((m) => (m.me ? `<div class="hm me">${esc(m.text)}</div>` : `<div class="hm">${m.html}</div>`)).join('') : `<div class="hm">Hi! Ask me where anything is, like "how do I sell?" or "where's my school?"</div>`}</div>
      <div class="help-sugg">${SUGG.map((q) => `<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
      <form class="help-in" id="helpAsk"><input type="text" id="helpQ" maxlength="200" placeholder="Ask about finding your way around…" autocomplete="off"><button class="btn small primary">Ask</button></form>
      <p class="hint help-note">Answers come from PeerShares' own help. Something wrong? Use Report a bug.</p>`;
  }
  function ask(q) {
    q = q.trim();
    if (!q) return;
    chat.push({ me: true, text: q });
    const h = helpAnswer(q);
    if (h) {
      const i = ++chatSeq;
      chat.push({
        id: i,
        html: `<b>${esc(h.t)}</b><br>${esc(h.a)}<div class="help-acts">${h.go || h.act ? `<button type="button" class="btn small" data-go="${i}">Take me there</button>` : ''}${h.step && S.me && tour.has(h.step) ? `<button type="button" class="btn small ghost" data-show="${i}">Show me</button>` : ''}</div>`,
        h,
      });
    } else
      chat.push({
        html: `I'm not sure about that one. Try words like buy, sell, file, study, league, school or settings. If something's broken, <button type="button" class="linkbtn" data-t2="bug">report a bug</button>; if it's an idea, <button type="button" class="linkbtn" data-t2="feature">suggest it</button>.`,
      });
    chat = chat.slice(-20);
    render();
  }
  function bindAsk() {
    const c = $('#helpChat');
    c.scrollTop = c.scrollHeight;
    $('#helpAsk').onsubmit = (e) => {
      e.preventDefault();
      ask($('#helpQ').value);
      setTimeout(() => $('#helpQ')?.focus(), 20);
    };
    for (const b of box.querySelectorAll('[data-q]')) b.onclick = () => ask(b.dataset.q);
    for (const b of box.querySelectorAll('[data-t2]'))
      b.onclick = () => {
        tab = b.dataset.t2;
        render();
      };
    for (const b of box.querySelectorAll('[data-go]'))
      b.onclick = () => {
        const h = chat.find((m) => m.id === Number(b.dataset.go))?.h;
        if (!h) return;
        close();
        if (h.act) return h.act();
        location.hash = typeof h.go === 'function' ? h.go() : h.go;
      };
    for (const b of box.querySelectorAll('[data-show]'))
      b.onclick = () => {
        const h = chat.find((m) => m.id === Number(b.dataset.show))?.h;
        if (!h) return;
        close();
        tour.one(h.step);
      };
    setTimeout(() => $('#helpQ')?.focus(), 30);
  }
  const FORM = {
    bug: [
      'What went wrong?',
      "What did you do, what did you expect, and what happened instead? The page you're on is attached automatically.",
    ],
    review: ["How's PeerShares?", 'What do you like, and what would make it better?'],
    feature: ['What should we add?', 'Describe the feature and why it would help.'],
  };
  function formHTML(k) {
    const [title, ph] = FORM[k];
    return `<form id="helpForm" novalidate><h3 class="help-h">${title}</h3>${k === 'review' ? `<div class="help-stars" role="radiogroup" aria-label="Rating">${[1, 2, 3, 4, 5].map((n) => `<label><input type="radio" name="hstar" value="${n}"><span aria-label="${n} star${n > 1 ? 's' : ''}">★</span></label>`).join('')}</div>` : ''}
      <textarea id="helpMsg" maxlength="2000" rows="5" placeholder="${esc(ph)}"></textarea>
      <p class="err" id="helpErr" role="alert"></p><button class="btn primary" style="width:100%">Send</button>
      <p class="hint">Sent to the PeerShares team with your username${k === 'bug' ? " and the page you're on" : ''}.</p></form>`;
  }
  function bindForm(k) {
    const f = $('#helpForm');
    setTimeout(() => $('#helpMsg')?.focus(), 30);
    f.onsubmit = async (e) => {
      e.preventDefault();
      const msg = $('#helpMsg').value.trim(),
        star = Number(box.querySelector('input[name=hstar]:checked')?.value) || null;
      if (k === 'review' && !star) return ($('#helpErr').textContent = 'Pick 1 to 5 stars.');
      if (msg.length < 3) return ($('#helpErr').textContent = 'Write a little more first.');
      const { error } = await busy(f.querySelector('button.primary'), 'Sending…', () =>
        sb.rpc('submit_feedback', {
          p_kind: k,
          p_rating: star,
          p_message: msg,
          p_page: location.hash || '#market',
          p_ua: navigator.userAgent,
          p_league: S.active || null,
        }),
      );
      if (error) return ($('#helpErr').textContent = msgOf(error));
      toast(
        k === 'bug'
          ? 'Bug report sent. Thanks for helping fix it.'
          : k === 'review'
            ? 'Review sent. Thank you!'
            : 'Idea sent. Thanks!',
        false,
        { title: 'Help', scrawl: 'noted.' },
      );
      close();
    };
  }
  async function inbox() {
    const { data, error } = await sb.rpc('admin_feedback');
    const b = box?.querySelector('.help-body');
    if (!b || tab !== 'inbox') return; // the admin switched tabs while this loaded
    if (error) return (b.innerHTML = `<p class="err">${esc(msgOf(error))}</p>`);
    const L = { bug: 'Bug', review: 'Review', feature: 'Idea' };
    b.innerHTML = (data || []).length
      ? `<ul class="help-inbox">${data
          .map(
            (
              f,
            ) => `<li class="${f.status === 'new' ? 'new' : ''}"><div><span class="tag">${L[f.kind]}</span>${f.rating ? ` <span class="help-st">${'★'.repeat(f.rating)}</span>` : ''} <b>${esc(f.username || 'deleted account')}</b> <span class="muted">· ${ago(f.created_at)}${f.page ? ` · ${esc(f.page)}` : ''}</span></div><p>${esc(f.message)}</p>
        <div class="help-acts">${f.status !== 'done' ? `<button type="button" class="btn small ghost" data-fs="${f.id}" data-v="done">Mark done</button>` : '<span class="tag ok">Done</span>'}${f.status === 'new' ? `<button type="button" class="btn small ghost" data-fs="${f.id}" data-v="read">Mark read</button>` : ''}</div></li>`,
          )
          .join('')}</ul>`
      : '<p class="hint">No feedback yet.</p>';
    for (const x of b.querySelectorAll('[data-fs]'))
      x.onclick = async () => {
        const { error } = await sb.rpc('admin_feedback_status', { p_id: Number(x.dataset.fs), p_status: x.dataset.v });
        if (error) return toast(msgOf(error), true);
        inbox();
      };
  }
  // Settings → Appearance switch (only accounts older than 7 days can turn it off)
  function settingsRow() {
    const ap = document.getElementById('stAppear');
    if (!ap || document.getElementById('stHelp')) return;
    const can = oldEnough(),
      row = document.createElement('div');
    row.innerHTML = `<label class="sw" for="stHelp"><span class="t">Help button<small>${can ? 'The ? in the bottom-right corner: ask where things are, report bugs, review or suggest features.' : 'The ? in the bottom-right corner. You can hide it once your account is a week old.'}</small></span><input type="checkbox" id="stHelp" ${hidden() ? '' : 'checked'} ${can ? '' : 'disabled'}></label>`;
    const reset = ap.querySelector('#stReset')?.closest('.set-row');
    reset ? ap.insertBefore(row.firstChild, reset) : ap.append(row.firstChild);
    $('#stHelp').onchange = (e) => {
      setPref(prefKey, e.target.checked ? null : true);
      sync();
    };
  }
  new MutationObserver(() => {
    if (document.getElementById('stAppear') && !document.getElementById('stHelp')) settingsRow();
  }).observe(document.body, { childList: true, subtree: true });
  // after the tutorial (finished or skipped): a small note pointing at the ?
  function nudge() {
    if (!btn || btn.hidden || document.querySelector('.help-nudge')) return;
    const n = document.createElement('div');
    n.className = 'help-nudge';
    n.setAttribute('role', 'status');
    n.innerHTML =
      '<button type="button" class="help-nudge-go">Any questions? Just click me.<small>Ask where things are, report a bug or suggest an idea.</small></button><button type="button" class="help-nudge-x" aria-label="Dismiss">✕</button>';
    document.body.append(n);
    const done = () => n.remove();
    n.querySelector('.help-nudge-go').onclick = () => {
      done();
      open('ask');
    };
    n.querySelector('.help-nudge-x').onclick = done;
    btn.addEventListener('click', done, { once: true });
    setTimeout(done, 12000);
  }
  setTimeout(mount, 0);
  return { open, close, nudge };
})();
