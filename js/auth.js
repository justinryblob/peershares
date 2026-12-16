/* ---------- auth personality ---------- */
const TAGLINES = [
  'Your report card, but make it stonks.',
  "Mom said work on my grades. I'm working on my portfolio.",
  'Buy the dip. Before the midterm.',
  'Diamond hands. B+ brain.',
  'Your teacher marks it. The market decides.',
  'Studying is just insider trading on yourself.',
  'Not a pyramid scheme. A study pact with a ticker.',
];
{
  const t = $('#tagline');
  if (t) {
    let i = Math.floor(Math.random() * TAGLINES.length);
    t.textContent = TAGLINES[i];
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      setInterval(() => {
        if (document.hidden || $('#auth').hidden) return;
        i = (i + 1) % TAGLINES.length;
        t.textContent = TAGLINES[i];
      }, 6000);
  }
}
{
  const b = $('#pump'),
    sub = $('#pumpSub');
  let price = 152.28,
    wk = 14.89;
  const lines = [
    'Stonks.',
    'To the moon.',
    'Diamond hands activated.',
    'Someone filed a good mark.',
    'Comeback season.',
    'This is not financial advice.',
  ];
  if (b)
    b.onclick = () => {
      const m = +(Math.random() * 6 + 1).toFixed(2);
      price = r2(price * (1 + m / 100));
      wk = +(wk + m).toFixed(2);
      b.textContent = money(price);
      b.classList.remove('go');
      void b.offsetWidth;
      b.classList.add('go');
      sub.textContent = `Up ${wk.toFixed(2)}% this week. ${lines[Math.floor(Math.random() * lines.length)]}`;
    };
}

/* ---------- auth ---------- */
let mode = 'login'; // S_oauthErr (a Google sign-in error to show) is set in core/client.js
function setMode(m) {
  mode = m;
  $('#tabLogin').setAttribute('aria-selected', m === 'login');
  $('#tabSignup').setAttribute('aria-selected', m === 'signup');
  $('#aConfirmWrap').hidden = m === 'login';
  $('#aUserHint').hidden = m === 'login';
  $('#aForgot').hidden = m !== 'login';
  $('#aInviteWrap').hidden = m === 'login' || !needInvite;
  $('#aSubmit').textContent = m === 'login' ? 'Log in' : 'Create account';
  $('#aPass').autocomplete = m === 'login' ? 'current-password' : 'new-password';
  $('#aErr').textContent = '';
}
let needInvite = false;
$('#aInvite').addEventListener('input', (e) => {
  e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
});
$('#tabLogin').onclick = () => setMode('login');
$('#tabSignup').onclick = () => setMode('signup');
$('#authForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('#aErr');
  err.textContent = '';
  const u = $('#aUser').value.trim().toLowerCase(),
    p = $('#aPass').value;
  if (!/^[a-z0-9_]{3,20}$/.test(u)) return (err.textContent = 'Usernames are 3 to 20 letters, numbers or underscores.');
  if (p.length < 8) return (err.textContent = 'Passwords need at least 8 characters.');
  const btn = $('#aSubmit');
  btn.disabled = true;
  btn.textContent = mode === 'login' ? 'Logging in…' : 'Creating account…';
  try {
    if (mode === 'signup') {
      if (p !== $('#aPass2').value) throw new Error("The two passwords don't match.");
      const invite = $('#aInvite').value.trim();
      const res = await fetch(SB_URL + '/functions/v1/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: SB_KEY },
        body: JSON.stringify({ username: u, password: p, invite: invite || undefined, website: $('#aSite').value }),
      });
      const j = await res.json().catch(() => ({}));
      if (j.code === 'invite_required') {
        needInvite = true;
        $('#aInviteWrap').hidden = false;
        $('#aInvite').focus();
      }
      if (!res.ok) throw new Error(j.error || 'Could not create the account. Try again.');
      if (invite) store.set('ps-invite', invite);
    }
    const { error } = await sb.auth.signInWithPassword({ email: `${u}@${EMAIL_DOMAIN}`, password: p });
    if (error)
      throw new Error(
        /invalid/i.test(error.message) ? 'Wrong username or password. Happens to the best traders.' : error.message,
      );
  } catch (ex) {
    err.textContent = msgOf(ex);
  } finally {
    btn.disabled = false;
    btn.textContent = mode === 'login' ? 'Log in' : 'Create account';
  }
});
$('#aGoogle').onclick = async () => {
  const b = $('#aGoogle');
  $('#aGErr').textContent = '';
  const { error } = await busy(b, 'Opening Google…', () =>
    sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } }),
  );
  if (error) $('#aGErr').textContent = msgOf(error);
};
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-close]') && $('#dlg').open) $('#dlg').close();
  if (e.target.closest('[data-subjects]')) setTimeout(() => subjectsDialog(), 60);
  if (e.target.closest('[data-home]')) setTimeout(() => homeDialog(), 60);
  if (e.target.closest('[data-logout]')) {
    if ($('#dlg').open) $('#dlg').close();
    study.halt();
    snapClear(); // the saved copy of this player's data (instant start) goes now, not only once sign-out is confirmed
    pushNotif.logout().then(() => sb.auth.signOut()); // this device's notifications go first (at most 2.5 s)
  }
});
