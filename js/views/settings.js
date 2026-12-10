/* ---------- SETTINGS ---------- */
const PREF_KEY = 'ps_prefs';
const prefs = () => store.get(PREF_KEY) || {};
function applyPrefs(P = prefs()) {
  const d = document.documentElement;
  const th = P.theme || 'dark';
  if (th === 'light' || th === 'dark') d.dataset.theme = th;
  else delete d.dataset.theme;
  if (P.text && P.text !== 'normal') d.dataset.text = P.text;
  else delete d.dataset.text;
  if (P.motion === 'reduce') d.dataset.motion = 'reduce';
  else delete d.dataset.motion;
  if (P.tape === false) d.dataset.tape = 'off';
  else delete d.dataset.tape;
  if (P.compact) d.dataset.density = 'compact';
  else delete d.dataset.density;
  const dark = th === 'dark' || (th !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  // index.html has two theme-color tags: light first, then dark
  document.querySelectorAll('meta[name=theme-color]').forEach((m, i) => {
    if (th === 'light' || th === 'dark') {
      m.removeAttribute('media');
      m.content = dark ? '#000000' : '#F3F4F5';
    } else {
      // back to System: follow the device again (before, the last forced colour stuck until a reload)
      m.media = i ? '(prefers-color-scheme: dark)' : '(prefers-color-scheme: light)';
      m.content = i ? '#000000' : '#F3F4F5';
    }
  });
}
function setPref(k, v) {
  const P = prefs();
  P[k] = v;
  store.set(PREF_KEY, P);
  applyPrefs(P);
}
const segHTML = (name, cur, opts) =>
  `<div class="seg" role="radiogroup">${opts.map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" ${v === cur ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
const swHTML = (id, on, title, sub) =>
  `<label class="sw" for="${id}"><span class="t">${title}${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" role="switch" id="${id}" ${on ? 'checked' : ''}></label>`;
function viewSettings() {
  const P = prefs(),
    u = S.session?.user,
    uname = S.account?.username || u?.user_metadata?.username || (u?.email || '').split('@')[0],
    viaGoogle = S.account?.provider === 'google';
  return `<div class="head"><h1>Settings</h1><p>Appearance settings are saved on this device. Account changes apply everywhere you log in.</p></div>
  <div class="set-grid">
   <section class="panel"><h2>Account</h2>
    <p class="hint" style="margin-top:0">Logged in as <b style="color:var(--ink)">${esc(uname)}</b>${u?.created_at ? ` · joined ${esc(dstr(u.created_at))}` : ''}</p>
    <h3 style="margin:20px 0 0">Sign-in methods</h3><div id="stLinks"><p class="hint">Checking…</p></div>
    ${S.me ? `<div class="set-row"><button type="button" class="btn small" id="stProfile">Edit league profile</button><button type="button" class="btn small" data-subjects>My subjects</button></div>` : ''}
    ${
      viaGoogle
        ? '<p class="hint" style="margin-top:18px">You sign in with Google, so there\'s no PeerShares password to change. Manage your password in your Google account.</p>'
        : `<form id="stPw" autocomplete="on" novalidate>
     <input type="text" name="username" autocomplete="username" value="${esc(uname)}" hidden readonly>
     <h3 style="margin:22px 0 0">Change password</h3>
     <label for="stCur">Current password</label><input type="password" id="stCur" autocomplete="current-password" required>
     <label for="stNew">New password</label><input type="password" id="stNew" autocomplete="new-password" minlength="8" required>
     <label for="stNew2">Confirm new password</label><input type="password" id="stNew2" autocomplete="new-password" minlength="8" required>
     <p class="hint">At least 8 characters. There's no email reset, so pick one you'll remember.</p>
     <p class="set-err" id="stPwErr" role="alert"></p>
     <button type="submit" class="btn primary" id="stPwBtn">Update password</button>
    </form>`
    }
   </section>
   <section class="panel" id="stAppear"><h2>Appearance</h2>
    <label>Theme</label>${segHTML('stTheme', P.theme || 'dark', [
      ['dark', 'Dark'],
      ['light', 'Light'],
      ['system', 'System'],
    ])}
    <label>Text size</label>${segHTML('stText', P.text || 'normal', [
      ['normal', 'Normal'],
      ['large', 'Large'],
      ['larger', 'Larger'],
    ])}
    ${swHTML('stCompact', !!P.compact, 'Compact layout', 'Less space between sections.')}
    ${swHTML('stTape', P.tape !== false, 'Ticker tape', 'The scrolling prices under the menu.')}
    ${swHTML('stMotion', P.motion === 'reduce', 'Reduce motion', 'Turns off animations. Your device setting is always respected too.')}
    <div id="fbSet" class="fb-set"></div>
    <div class="set-row"><button type="button" class="btn small ghost" id="stReset">Reset appearance</button></div>
   </section>
   <section class="panel"><h2>Privacy</h2>
    <p class="hint" style="margin-top:0">Choose what other players can see, in every league you're in. Your price, net worth and rank always stay public. The site admin can still see everything, and other players see a note saying which of these you've hidden.</p>
    ${swHTML('pvTrades', !!S.account?.privacy?.trades, 'Hide my trades', 'Your buys and sells stay off the trading floor and your stock page.')}
    ${swHTML('pvHoldings', !!S.account?.privacy?.holdings, 'Hide my holdings', 'Nobody sees which stocks you own or how many shares.')}
    ${swHTML('pvSubjects', !!S.account?.privacy?.subjects, 'Hide my classes', 'Your subjects are not shown on your stock page.')}
    ${swHTML('pvStudy', !!S.account?.privacy?.study, 'Hide my study sessions', 'Finished sessions are not posted to the league.')}
   </section>
   ${appInstall.panel()}
   <section class="panel"><h2>Notifications</h2>
    ${swHTML('stQuiet', !!P.quiet, 'Quiet league pop-ups', 'Hide pop-ups when other players file grades, study or list. Votes, rule changes and your own confirmations still show.')}
   </section>
   <section class="panel"><h2>Help and school</h2>
    <p class="hint" style="margin-top:0">${S.account?.school ? `Your school: <b style="color:var(--ink)">${esc(S.account.school.name)}</b>.` : "You haven't picked a school."} The tutorial shows where to buy, sell, file grades and find these settings.</p>
    <div class="set-row"><button type="button" class="btn small" id="stTour" ${S.me ? '' : 'disabled'}>Replay tutorial</button><a class="btn small ghost" href="#school">${S.account?.school ? 'Change school' : 'Find my school'}</a></div>${S.me ? '' : '<p class="hint">Join a league first to take the tutorial.</p>'}
   </section>
   <section class="panel"><h2>Sessions</h2>
    <p class="hint" style="margin-top:0">Logged in on a shared or school computer? Log out everywhere to end every session, including this one.</p>
    <div class="set-row"><button type="button" class="btn small" data-logout>Log out</button><button type="button" class="btn small sell" id="stAll">Log out everywhere</button></div>
   </section>
   <section class="panel"><h2>Delete account</h2>
    <p class="hint" style="margin-top:0">Permanently deletes your account. You leave every league: your stocks are delisted and everyone holding them is paid the current price. Leagues you run pass to their longest-standing member; empty ones are deleted. This can't be undone.</p>
    <div class="set-row"><button type="button" class="btn small sell" id="stDelete">Delete my account</button></div>
   </section>
  </div>`;
}
function bindSettings() {
  const on = (n, f) => {
    for (const i of document.querySelectorAll(`input[name=${n}]`)) i.onchange = () => f(i.value);
  };
  on('stTheme', (v) => setPref('theme', v === 'dark' ? null : v));
  on('stText', (v) => setPref('text', v === 'normal' ? null : v));
  $('#stCompact').onchange = (e) => setPref('compact', e.target.checked || null);
  $('#stTape').onchange = (e) => setPref('tape', e.target.checked ? null : false);
  $('#stMotion').onchange = (e) => setPref('motion', e.target.checked ? 'reduce' : null);
  $('#stQuiet').onchange = (e) => setPref('quiet', e.target.checked || null);
  $('#stDelete')?.addEventListener('click', () => {
    const uname = S.account?.username || '';
    dialog({
      title: 'Delete your account?',
      ok: 'Delete forever',
      okClass: 'sell',
      body: `<p>This permanently deletes <b>${esc(uname)}</b>. You leave all ${S.mine.length} of your leagues, your stocks are delisted, and your grades, subjects and study history are erased. There's no way to get it back.</p>
        <label for="delConf">Type your username to confirm</label><input type="text" id="delConf" autocapitalize="none" spellcheck="false" autocomplete="off" placeholder="${esc(uname)}">`,
      onOk: async () => {
        if ($('#delConf').value.trim().toLowerCase() !== uname.toLowerCase())
          throw new Error('Type your username exactly to confirm.');
        const { error } = await sb.rpc('delete_my_account', { p_confirm: $('#delConf').value.trim() });
        if (error) throw error;
        study.halt();
        try {
          for (const k of Object.keys(localStorage)) if (k.includes(S.uid)) localStorage.removeItem(k);
        } catch (e) {}
        await sb.auth.signOut();
        toast('Your account has been deleted.', false, { title: 'Account deleted', scrawl: 'farewell.' });
      },
    });
  });
  $('#stTour')?.addEventListener('click', () => {
    location.hash = '#market';
    setTimeout(() => tour.replay(), 350);
  });
  renderLinks();
  appInstall.bind();
  window.psBubbleSettings?.();
  for (const id of ['pvTrades', 'pvHoldings', 'pvSubjects', 'pvStudy'])
    $('#' + id).onchange = async (e) => {
      const box = e.target;
      const { data, error } = await sb.rpc('set_privacy', {
        p_trades: $('#pvTrades').checked,
        p_holdings: $('#pvHoldings').checked,
        p_subjects: $('#pvSubjects').checked,
        p_study: $('#pvStudy').checked,
      });
      if (error) {
        box.checked = !box.checked;
        return toast(msgOf(error), true);
      }
      S.account = { ...(S.account || {}), privacy: data };
      toast(box.checked ? 'Hidden from other players' : 'Visible to other players again', false, {
        title: 'Privacy',
        scrawl: box.checked ? 'hush.' : 'out in the open.',
      });
    };
  $('#stReset').onclick = () => {
    const q = prefs().quiet;
    store.set(PREF_KEY, q ? { quiet: true } : {});
    applyPrefs();
    renderView();
    toast('Appearance reset');
  };
  if ($('#stProfile')) $('#stProfile').onclick = () => $('#hProfile').click();
  $('#stAll').onclick = () =>
    dialog({
      title: 'Log out everywhere?',
      ok: 'Log out everywhere',
      okClass: 'sell',
      body: '<p>Every device logged in to this account, including this one, will be signed out.</p>',
      onOk: async () => {
        study.halt();
        const { error } = await sb.auth.signOut({ scope: 'global' });
        if (error) throw error;
      },
    });
  if ($('#stPw'))
    $('#stPw').onsubmit = async (e) => {
      e.preventDefault();
      const err = $('#stPwErr');
      err.textContent = '';
      const cur = $('#stCur').value,
        n1 = $('#stNew').value,
        n2 = $('#stNew2').value;
      if (!cur) return (err.textContent = 'Enter your current password.');
      if (n1.length < 8) return (err.textContent = 'New passwords need at least 8 characters.');
      if (n1 !== n2) return (err.textContent = "The new passwords don't match.");
      if (n1 === cur) return (err.textContent = "That's the same as your current password.");
      await busy($('#stPwBtn'), 'Updating…', async () => {
        try {
          const email = S.session.user.email;
          const chk = await sb.auth.signInWithPassword({ email, password: cur });
          if (chk.error)
            throw new Error(/invalid/i.test(chk.error.message) ? 'Your current password is wrong.' : chk.error.message);
          const { error } = await sb.auth.updateUser({ password: n1 });
          if (error) throw error;
          for (const id of ['stCur', 'stNew', 'stNew2']) $('#' + id).value = '';
          toast('Password updated', false, { title: 'Account', scrawl: 'locked in.' });
        } catch (x) {
          err.textContent = msgOf(x);
        }
      });
    };
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => applyPrefs());
applyPrefs();

async function renderLinks() {
  const box = $('#stLinks');
  if (!box) return;
  const { data, error } = await sb.auth.getUserIdentities();
  if (!$('#stLinks')) return;
  if (error) {
    box.innerHTML = `<p class="hint">Couldn't check your sign-in methods. ${esc(msgOf(error))}</p>`;
    return;
  }
  const ids = data?.identities || [],
    g = ids.find((x) => x.provider === 'google'),
    hasPw = ids.some((x) => x.provider === 'email');
  const gmail = g?.identity_data?.email;
  box.innerHTML = `<ul class="list" style="margin-top:6px">
    ${hasPw ? `<li><span class="grow"><b>Username and password</b></span><span class="tag">On</span></li>` : ''}
    <li><span class="grow"><b>Google</b>${g && gmail ? `<br><span class="muted" style="font-size:13px">${esc(gmail)} · only you can see this</span>` : ''}</span>
      ${
        g
          ? hasPw
            ? `<span class="tag">Linked</span><button type="button" class="btn small ghost" id="stUnlink">Unlink</button>`
            : '<span class="tag">On</span>'
          : `<button type="button" class="btn small" id="stLink">Link Google account</button>`
      }</li></ul>
    <p class="hint">${g ? (hasPw ? 'You can log in with either one. Both open the same account, with the same leagues and money.' : 'You sign in with Google.') : 'Link Google to log in with one tap. Your username, leagues and money stay the same, and your password keeps working. Linking also lets you join Google-only leagues.'}</p>`;
  const lk = $('#stLink');
  if (lk)
    lk.onclick = async () => {
      const { error } = await busy(lk, 'Opening Google…', () =>
        sb.auth.linkIdentity({
          provider: 'google',
          options: { redirectTo: location.origin + location.pathname + '#settings' },
        }),
      );
      if (error)
        toast(
          /manual linking/i.test(error.message) ? "Linking Google isn't switched on for PeerShares yet." : msgOf(error),
          true,
          { title: 'Google' },
        );
    };
  const ul = $('#stUnlink');
  if (ul)
    ul.onclick = () =>
      dialog({
        title: 'Unlink Google?',
        ok: 'Unlink',
        okClass: 'sell',
        body: `<p>You won't be able to log in with Google anymore. Your username and password keep working, and nothing in your leagues changes. If you're in a Google-only league you stay in it, but you couldn't join a new one.</p>`,
        onOk: async () => {
          const { error } = await sb.auth.unlinkIdentity(g);
          if (error) throw error;
          toast('Google unlinked');
          renderLinks();
        },
      });
}
