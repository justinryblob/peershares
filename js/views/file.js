/* ---------- FILE A GRADE (assignments) ---------- */
const normName = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
// "Math: WW1 Unit Test"; a name that already starts with its subject ("Math HL Polynomials") isn't doubled
const asgTitle = (name, subject) => {
  if (!name) return name;
  const sj = String(subject || '').trim();
  return !sj || normName(name).startsWith(normName(sj)) ? name : `${sj}: ${name}`;
};
const isOpen = (a) => new Date(a.closes_at).getTime() > Date.now();
const here = (a) => a.league_id === S.active;
const filedEntry = (a) => S.grades.find((g) => g.assignment_id === a.id);
function closesText(a) {
  const ms = new Date(a.closes_at) - Date.now();
  if (ms <= 0) return `closed ${dstr(a.closes_at)}`;
  const h = ms / 3600e3;
  return h < 1
    ? 'closes within the hour'
    : h < 24
      ? `closes in ${Math.floor(h)} hour${Math.floor(h) === 1 ? '' : 's'}`
      : `closes in ${Math.ceil(h / 24)} days`;
}
function similar(name) {
  const q = normName(name);
  if (q.length < 3) return [];
  const qw = new Set(q.split(' ').filter((w) => w.length > 1));
  return S.assignments
    .filter((a) => here(a) && isOpen(a))
    .map((a) => {
      const n = normName(a.name);
      const aw = n.split(' ').filter((w) => w.length > 1);
      const shared = aw.filter((w) => qw.has(w)).length;
      const score = n.includes(q) || q.includes(n) ? 1 : shared / Math.max(qw.size, aw.length, 1);
      return { a, score };
    })
    .filter((x) => x.score >= 0.5)
    .sort((x, y) => y.score - x.score)
    .slice(0, 4)
    .map((x) => x.a);
}
// My filings in this league that moved (or will move) my price in the last 24 hours.
const countedToday = () =>
  S.events.filter(
    (e) =>
      e.player_id === S.me.id && /^(filing|baseline)$/.test(e.event) && e.counted !== false && Date.now() - e.t < 864e5,
  );
// Price-moving filings left today in each of my leagues (leagues.rule_filings_day). The server counts
// every league the same way apply_grade does; if it can't be reached, use this league's local count.
async function filingRoom() {
  try {
    const { data, error } = await sb.rpc('filing_allowance');
    if (!error && data) return data.leagues || [];
  } catch {
    /* fall through to the local count */
  }
  const lim = rulesOf(S.league).filings_day,
    used = countedToday().length;
  return [{ league_id: S.active, limit: lim, used, remaining: Math.max(0, lim - used), next_slot_at: null }];
}
const slotTime = (t) => {
  const d = new Date(t),
    hm = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? hm : `tomorrow at ${hm}`;
};
// Warning shown in the confirm popup before a filing that won't move (or is the last to move) a price.
function limitWarn(room) {
  const nm = (l) => esc(S.leagues[l.league_id]?.name || l.league_name || 'a league'),
    out = room.filter((l) => Number(l.remaining) <= 0),
    last = room.filter((l) => Number(l.remaining) === 1);
  let html = '';
  if (out.length) {
    const all = out.length === room.length;
    html += `<div class="fwarn" role="alert"><p class="fwarn-h"><span aria-hidden="true">⚠</span> ${all ? "This mark won't move your price today" : `This mark won't move your price in ${out.length === 1 ? nm(out[0]) : `${out.length} of your leagues`}`}</p>
      <p>You've used every price-moving filing allowed in the last 24 hours:</p>
      <ul>${out.map((l) => `<li><b>${nm(l)}</b>: ${Number(l.used)}/${Number(l.limit)} used${l.next_slot_at ? ` · next one counts from ${esc(slotTime(l.next_slot_at))}` : ''}</li>`).join('')}</ul>
      <p>It will still be filed${all ? '' : ', and it still counts in your other leagues'}. To have it move your price, file it once a slot frees up.</p></div>`;
  }
  if (last.length)
    html += `<p class="hint fwarn-last">This is your last price-moving filing for today in ${last.map(nm).join(', ')}.</p>`;
  return { html, out: out.length > 0 };
}
function previewFiling(subject, kind, got, out) {
  const subj = initcap(subject),
    w = WEIGHTS[kind];
  out = Number(out) || 0;
  if (got === '' || got == null || !(out > 0)) return null;
  const score = r2((Number(got) / out) * 100);
  if (isNaN(score) || score < 0 || score > 110) return { bad: 'Scores must work out to between 0% and 110%.' };
  const b = S.baselines.find((x) => x.subject === subj),
    me = S.me,
    fair = Number(me.fair ?? me.price);
  const R = rulesOf(S.league),
    sc = R.grade_scale;
  let sigma = null,
    momf = 1,
    streak = 0;
  if (b) {
    sigma = Math.max(Math.sqrt(Math.max(Number(b.var ?? 36), 0)), GM.SFLOOR);
    const z = (score - b.ema) / sigma;
    let mom = Number(b.mom) || 0;
    if (z > 0.5) mom++;
    else if (z < 0) mom = 0;
    if (z > 0) momf = 1 + GM.MOM * Math.min(Math.max(mom - 1, 0), 4);
    if (score >= 95 && b.ema >= 90) streak = (Number(S.grades[0]?.hi_streak) || 0) + 1;
  }
  const m = gradeMove(score, b ? b.ema : null, sigma, momf, w, streak);
  const mine = countedToday();
  const overCount = mine.length >= R.filings_day;
  let r = 0,
    capped = false,
    softCapped = false;
  if (!overCount) {
    r = cappedMove(m.raw, sc, R.move_cap);
    softCapped = Math.abs(m.raw * sc) > Math.log(1 + R.move_cap / 100);
    const up = mine.reduce((a, e) => a + Math.log(1 + Math.max(0, Number(e.move_pct)) / 100), 0),
      room = Math.max(0, Math.log(1 + R.daily_cap / 100) - up);
    if (r > 0 && r > room) {
      r = room;
      capped = true;
    }
  }
  const newFair = Math.max(5, r2(fair * Math.exp(r)));
  return {
    subj,
    score,
    first: !b,
    base: b?.ema,
    sigma,
    z: m.z,
    move: (newFair / fair - 1) * 100,
    r,
    newFair,
    capped,
    softCapped,
    overCount,
    R,
    sc,
    parts: m,
    streak,
    momf,
  };
}
const openPet = (a) =>
  S.petitions.find((v) => v.assignment_id === a.id && v.status === 'open' && new Date(v.closes_at) > Date.now());
const waitingVotes = () =>
  S.petitions.filter(
    (v) =>
      v.league_id === S.active && v.status === 'open' && new Date(v.closes_at) > Date.now() && !(v.id in S.myVotes),
  );
const nameOf = (uid) =>
  uid === S.uid ? 'you' : S.players.find((p) => p.user_id === uid)?.display_name || 'a league-mate';
const PSTATUS = {
  passed: 'passed',
  rejected: 'voted down',
  expired: 'ran out of time',
  withdrawn: 'withdrawn',
  open: 'open',
};
function neededText(leagueId) {
  if (leagueId !== S.active) return 'a majority of the league (never more than 3 yes votes)';
  const n = S.players.length,
    k = n <= 1 ? 1 : Math.max(2, Math.min(3, Math.ceil(n / 2)));
  return `${k} yes vote${k === 1 ? '' : 's'}`;
}
function petChanges(v, a) {
  const r = [];
  if (v.new_name) r.push(['Name', a?.name, v.new_name]);
  if (v.new_subject) r.push(['Subject', a?.subject, v.new_subject]);
  if (v.new_kind) r.push(['Type', a && KIND[a.kind], KIND[v.new_kind]]);
  if (v.new_out_of != null) r.push(['Out of', a && Number(a.out_of), v.new_out_of]);
  return r;
}
function petSummary(v) {
  return v.action === 'delete'
    ? 'Delete it'
    : 'Change ' +
        petChanges(v, null)
          .map(([k, , n]) => `${k.toLowerCase()} to ${n}`)
          .join(', ');
}
function canFix(g) {
  return g && g.assignment_id != null && !g.fixed_at && Date.now() - new Date(g.created_at) < 3600e3;
}
function petSection(a) {
  const v = openPet(a),
    past = S.petitions.filter((x) => x.assignment_id === a.id && x !== v).slice(0, 3);
  let h = '<div class="motion">';
  if (v) {
    const my = S.myVotes[v.id],
      left = Math.max(0, new Date(v.closes_at) - Date.now()) / 3600e3;
    h += `<h3>Motion on the floor</h3>
      <p style="margin:0"><b>${v.action === 'delete' ? 'Delete this assignment' : 'Change this assignment'}</b>${v.reason ? ` <span class="muted">“${esc(v.reason)}”</span>` : ''}</p>
      ${
        v.action === 'edit'
          ? `<ul class="chg">${petChanges(v, a)
              .map(([k, o, n]) => `<li>${k}: <s>${esc(o)}</s> → <b>${esc(n)}</b></li>`)
              .join('')}</ul>`
          : `<p class="hint">Everyone's filing on it is removed and the price moves those filings caused are reversed.</p>`
      }
      <p class="muted" style="margin:0">Proposed by ${esc(nameOf(v.proposed_by))}. ${left < 1 ? 'Closes within the hour' : `Closes in ${Math.ceil(left)} hours`}.</p>
      <div class="tally"><span><b class="up">${v.yes_count}</b>yes</span><span><b class="down">${v.no_count}</b>no</span><span class="muted">passes at ${v.needed} yes, if yes beats no</span></div>
      <div class="vote"><button type="button" class="btn ${my === true ? 'buy' : 'ghost'} small" data-vote="1" aria-pressed="${my === true}">Yes, ${v.action === 'delete' ? 'delete it' : 'change it'}</button><button type="button" class="btn ${my === false ? 'sell' : 'ghost'} small" data-vote="0" aria-pressed="${my === false}">No, keep it</button>${v.proposed_by === S.uid ? `<button type="button" class="btn ghost small" id="pWithdraw">Withdraw</button>` : ''}</div>
      ${my === undefined ? '' : `<p class="hint">You voted ${my ? 'yes' : 'no'}. You can change your vote while it's open.</p>`}`;
  } else
    h += `<h3>Something wrong with it?</h3><p class="hint" style="margin-top:0">Wrong “out of”, a typo in the name, or a joke assignment? Start a vote. If enough of the league agrees, it's fixed and everyone's filings are re-scored.</p><button type="button" class="btn ghost small" id="pNew">Propose a fix</button>`;
  if (past.length)
    h += `<ul class="past">${past.map((x) => `<li>${esc(petSummary(x))} <span class="muted">· ${PSTATUS[x.status] || x.status}</span></li>`).join('')}</ul>`;
  return h + '</div>';
}
function proposeDialog(a) {
  dialog({
    title: `Propose a fix to “${a.title}”`,
    ok: 'Start the vote',
    body: `<div class="tabs" role="tablist"><button type="button" role="tab" data-pact="edit" aria-selected="true">Edit it</button><button type="button" role="tab" data-pact="delete" aria-selected="false">Delete it</button></div>
     <div id="pEdit">
      <label for="pName">Name</label><input type="text" id="pName" maxlength="60" value="${esc(a.name)}">
      <label for="pSubj">Subject</label><input type="text" id="pSubj" maxlength="30" value="${esc(a.subject)}">
      <label for="pKind">Type</label><select id="pKind">${Object.keys(KIND)
        .map((k) => `<option value="${k}" ${k === a.kind ? 'selected' : ''}>${KIND[k]}</option>`)
        .join('')}</select>
      <label for="pOut">Marked out of</label><input type="number" id="pOut" min="1" max="1000" step="0.5" inputmode="decimal" value="${Number(a.out_of)}">
      <p class="hint">Change only what's wrong. If “out of” changes, everyone's mark is re-scored and their stock is corrected.</p>
     </div>
     <p class="hint" id="pDelNote" hidden>Deleting removes everyone's filing on it and reverses the price moves they caused. Honesty bonuses stay.</p>
     <label for="pWhy">Why? (optional)</label><input type="text" id="pWhy" maxlength="140" placeholder="Teacher said it was out of 75">
     <p class="hint">The vote stays open for 48 hours and passes with ${neededText(a.league_id)}, as long as yes beats no. Your own yes counts.</p>`,
    onOpen: () => {
      for (const b of document.querySelectorAll('[data-pact]'))
        b.onclick = () => {
          for (const x of document.querySelectorAll('[data-pact]')) x.setAttribute('aria-selected', x === b);
          const del = b.dataset.pact === 'delete';
          $('#pEdit').hidden = del;
          $('#pDelNote').hidden = !del;
        };
    },
    onOk: async () => {
      const act = document.querySelector('[data-pact][aria-selected=true]').dataset.pact;
      const args = { p_assignment: a.id, p_action: act, p_reason: $('#pWhy').value };
      if (act === 'edit')
        Object.assign(args, {
          p_name: $('#pName').value,
          p_subject: $('#pSubj').value,
          p_kind: $('#pKind').value,
          p_out_of: Number($('#pOut').value) || null,
        });
      const { data, error } = await sb.rpc('propose_change', args);
      if (error) throw error;
      toast(
        data.status === 'passed'
          ? 'Passed on the spot. The change is in.'
          : `Vote started. ${data.needed - data.yes} more yes vote${data.needed - data.yes === 1 ? '' : 's'} to pass.`,
        false,
        { title: 'Motion filed', scrawl: 'all in favour?' },
      );
      await loadAll();
      render();
    },
  });
}
/* ---------- SCREENSHOTS (beta) ----------
   PowerSchool screenshots are read on the player's own device with Tesseract.js (free; nothing is sent anywhere to be read).
   The database only accepts a grade from someone in a screenshot league if a screenshot was uploaded with it,
   and the league's commissioner can look at that screenshot for 7 days. */
const shotsOn = () =>
  !!(S.subj?.shots_required || (S.mine || []).some((p) => S.leagues[p.league_id]?.require_screenshot));
let TESS = null;
function loadTesseract() {
  if (!TESS)
    TESS = new Promise((ok, no) => {
      if (window.Tesseract) return ok(window.Tesseract);
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
      s.onload = () => ok(window.Tesseract);
      s.onerror = () => {
        TESS = null;
        no(new Error("Couldn't load the screenshot reader. Check your connection and try again."));
      };
      document.head.append(s);
    });
  return TESS;
}
function shotCanvas(bmp, maxSide) {
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height)),
    c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}
// Shrinks the screenshot to a JPEG small enough to store, then reads its text.
async function readShot(file, status) {
  if (!file || !/^image\//.test(file.type)) throw new Error('Pick a screenshot image.');
  const bytes = await file.arrayBuffer();
  // only this fingerprint is sent: it proves a screenshot was used and stops the same one being reused
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const bmp = await createImageBitmap(file);
  status('Loading the screenshot reader (first time takes a few seconds)…');
  const T = await loadTesseract();
  status('Reading your screenshot on this device…');
  const { data } = await T.recognize(shotCanvas(bmp, 2200), 'eng', {
    logger: (m) => {
      if (m.status === 'recognizing text')
        status(`Reading your screenshot on this device… ${Math.round(m.progress * 100)}%`);
    },
  });
  const lines = String(data?.text || '')
    .split('\n')
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  status(
    lines.length ? 'Read. Check the details below.' : "Couldn't find any text. Try a sharper, uncropped screenshot.",
  );
  return { hash, lines, thumb: URL.createObjectURL(file) };
}
// Course names → this app's subjects. Order matters: more specific first.
const SUBJ_WORDS = [
  ['English', /\b(english|ela|lang(uage)? arts|literature)\b/i],
  ['Math', /\b(math|maths|mathematics|calculus|calc|algebra|geometry|pre-?calc(ulus)?|statistics)\b/i],
  ['Physics', /\bphysics\b/i],
  ['Chemistry', /\bchem(istry)?\b/i],
  ['Biology', /\bbio(logy)?\b/i],
  ['Science', /\b(science|sci)\b/i],
  ['Social Studies', /\b(social|soc\.? ?st(udies)?|history|geography|civics)\b/i],
  ['French', /\b(french|fran[cç]ais)\b/i],
  ['Spanish', /\b(spanish|espa[nñ]ol)\b/i],
  ['Phys Ed', /\b(phys\.? ?ed|physical education|p\.e\.)\b/i],
  ['Health', /\bhealth\b/i],
  ['Computer Science', /\b(computer|comp\.? ?sci|coding|programming|cse)\b/i],
  ['Drama', /\b(drama|theatre|theater)\b/i],
  ['Music', /\b(music|band|choir|orchestra)\b/i],
  ['Art', /\b(art|visual arts?)\b/i],
  ['CTS', /\bcts\b/i],
];
// PowerSchool categories → quiz / assignment / test / exam (the weights the game uses).
const KIND_WORDS = [
  ['exam', /\b(exam|final|diploma|midterm)\b/i],
  ['test', /\b(test|tests|unit test|summative)\b/i],
  ['quiz', /\b(quiz|quizzes)\b/i],
  ['assignment', /\b(assignments?|homework|hw|lab|labs|project|classwork|practice|formative|essay)\b/i],
];
function subjectFor(text, mine) {
  const own = [...(mine || [])]
    .sort((a, b) => b.length - a.length)
    .find((s) => new RegExp('\\b' + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(text));
  if (own) return own;
  const hit = SUBJ_WORDS.find(([, re]) => re.test(text))?.[0] || '';
  return hit;
}
function parseAssignment(lines, mine) {
  const text = lines.join('\n');
  let got = null,
    out = null;
  let rowName = '';
  for (const raw of lines) {
    const l = raw.replace(/\d{1,2}\/\d{1,2}\/\d{2,4}/g, ' '),
      m = l.match(/(\d{1,4}(?:[.,]\d+)?)\s*\/\s*(\d{1,4}(?:[.,]\d+)?)/);
    if (m) {
      const g = parseFloat(m[1].replace(',', '.')),
        o = parseFloat(m[2].replace(',', '.'));
      if (o > 0 && o <= 1000 && g <= o * 1.1) {
        got = g;
        out = o;
        // web "Class Score Detail" rows: date, category, NAME, score, %, grade on one line
        let r = l.slice(0, m.index).replace(/[|•·<>»«]/g, ' ');
        for (const [, re] of KIND_WORDS) r = r.replace(new RegExp('^\\s*' + re.source, 'i'), ' ');
        r = r.replace(/\s+/g, ' ').trim();
        if (/[a-z]{3}/i.test(r) && r.length >= 3) rowName = r.slice(0, 60);
        break;
      }
    }
  }
  if (got == null) {
    const m = text.match(/(\d{1,3}(?:\.\d+)?)\s*%/);
    if (m && +m[1] <= 110) {
      got = +m[1];
      out = 100;
    }
  }
  const kind = (KIND_WORDS.find(([, re]) => re.test(text)) || ['assignment'])[0];
  const junk =
    /^(powerschool|grades?|grades and attendance|class score detail|assignments?|scores?|due( date)?|category|flags?|teacher comments?|description|course|term|back|home|score|grade|standards?|final grade|attendance|log ?out|sign ?out|q[1-4]|s[12]|t[1-3])\b/i;
  const clean = (s) =>
    s
      .replace(/[|•·<>»«]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const name = clean(
    lines.find((l) => {
      const s = clean(l);
      return (
        s.length >= 3 &&
        s.length <= 60 &&
        /[a-z]{3}/i.test(s) &&
        !junk.test(s) &&
        !/\d+\s*\/\s*\d+/.test(s) &&
        !/%/.test(s) &&
        !(SUBJ_WORDS.some(([, re]) => re.test(s)) && s.split(' ').length <= 4) &&
        !KIND_WORDS.some(([, re]) => new RegExp('^' + re.source + '$', 'i').test(s))
      );
    }) || '',
  ).slice(0, 60);
  return { got, out, kind, subject: subjectFor(text, mine), name: rowName && !junk.test(rowName) ? rowName : name };
}
// Homepage: each class line, then the first percentage after it (e.g. "Physics 20 ... B+ 87" or "87%").
function parseHome(lines) {
  const rows = [],
    seen = new Set();
  let cur = null,
    ttl = 0;
  for (const l of lines) {
    const subj = SUBJ_WORDS.find(([, re]) => re.test(l))?.[0];
    if (subj) {
      cur = { subject: subj, course: l.slice(0, 60) };
      ttl = 3;
    }
    // the last grade on a row is the most recent term (rows read "Q1 ... Q2 ...")
    const all = [
        ...l.matchAll(/(\d{1,3}(?:\.\d+)?)\s*%/g),
        ...l.matchAll(/\b[A-F][+-]?\s+(\d{2,3}(?:\.\d+)?)\b/g),
      ].sort((x, y) => x.index - y.index),
      m = all[all.length - 1];
    if (cur && ttl > 0 && m && +m[1] > 0 && +m[1] <= 100) {
      if (!seen.has(cur.subject)) {
        rows.push({ subject: cur.subject, course: cur.course, avg: +m[1], on: true });
        seen.add(cur.subject);
      }
      cur = null;
      ttl = 0;
    } else if (ttl > 0) ttl--;
  }
  return rows.slice(0, 10);
}
const shotBox = `<label for="shFile">PowerSchool screenshot</label><input type="file" id="shFile" accept="image/*">
  <p class="hint" id="shStatus">Take the screenshot in the PowerSchool app or website, then pick it here.</p><div id="shThumb"></div>
  <p class="hint" style="border-left:3px solid var(--good,#2e7d32);padding-left:8px"><b>🔒 Only you will ever see this screenshot.</b> It's read right here on your device and never uploaded or saved. Not your commissioner, other players, or the site admins can see it. Only the marks you choose to file are saved.</p>`;
function bindShotBox(onRead) {
  let busyRead = false;
  $('#shFile').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f || busyRead) return;
    busyRead = true;
    $('#dlgErr').textContent = '';
    try {
      const r = await readShot(f, (t) => {
        const s = $('#shStatus');
        if (s) s.textContent = t;
      });
      $('#shThumb').innerHTML =
        `<img src="${r.thumb}" alt="Your screenshot" style="max-width:100%;max-height:220px;border-radius:8px;border:1px solid var(--line,#ccc);margin-top:6px">`;
      onRead(r);
    } catch (err) {
      $('#dlgErr').textContent = msgOf(err);
    } finally {
      busyRead = false;
    }
  };
}
// when a filing's move shows up: fair-play leagues hold it an hour, and a rise arrives partly at once, partly over hours
const landNote = (here, mvp) =>
  (here.pending ? ', landing in about an hour' : '') +
  (pdLive() && mvp > 0 ? `${here.pending ? ', then' : ','} most of it at once and the rest over a few hours` : '');
function filedToast(data) {
  const here = (data.leagues || []).find((x) => x.league_id === S.active) || {},
    mvp = Number(here.move_pct ?? data.move_pct);
  const elsewhere = (data.leagues || [])
    .filter((x) => x.league_id !== S.active)
    .map(
      (x) =>
        `${pctT(Number(x.move_pct))} in ${S.leagues[x.league_id]?.name || 'another league'}${x.limited ? ' (capped)' : ''}`,
    );
  toast(
    data.event === 'baseline'
      ? `${data.subject} baseline set. +P$20 honesty bonus.`
      : `${S.me.ticker} ${pctT(mvp)} here${here.limited ? ' (capped)' : ''}${landNote(here, mvp)}${elsewhere.length ? `, ${elsewhere.join(', ')}` : ''}. +P$20 honesty bonus.`,
    false,
    {
      title: 'Earnings filed',
      scrawl:
        data.event === 'baseline'
          ? 'on the books.'
          : mvp > 3
            ? 'beat expectations!'
            : mvp > 0
              ? 'solid quarter.'
              : 'shake it off.',
    },
  );
}
// File a grade from a screenshot. With an assignment picked, only the score is read; otherwise the name, class and type are read too.
function scanFilingDialog(a = null) {
  if (!mySubjects().length) return subjectsDialog({ first: true });
  let shot = null,
    read = {};
  const kinds = Object.keys(KIND)
    .map((k) => `<option value="${k}">${KIND[k]}</option>`)
    .join('');
  dialog({
    title: a ? `File “${a.title}” from a screenshot` : 'File a grade from a screenshot',
    ok: 'File report',
    body: `<div id="limWarn"></div>${shotBox}
     <div id="shFields" hidden>
      ${
        a
          ? ''
          : `<label for="shName">Assignment</label><input type="text" id="shName" maxlength="60">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div><label for="shSubj">Class</label><select id="shSubj">${mySubjects()
        .map((x) => `<option>${esc(x)}</option>`)
        .join('')}</select></div>
      <div><label for="shKind">Type</label><select id="shKind">${kinds}</select></div></div>`
      }
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div><label for="shGot">Your score</label><input type="number" id="shGot" min="0" step="0.5" inputmode="decimal"></div>
      <div><label for="shOut">Out of</label><input type="number" id="shOut" min="1" step="0.5" inputmode="decimal"></div></div>
      <p class="hint">Fix anything that was misread before filing.</p>
     </div>`,
    onOpen: () => {
      // warn before they even pick a screenshot; the check is back long before they can press File
      filingRoom().then((room) => {
        const box = $('#limWarn'),
          w = limitWarn(room);
        if (!box) return; // another dialog replaced this one
        box.innerHTML = w.html;
        if (w.out) $('#dlgOk').textContent = 'File anyway';
      });
      bindShotBox((r) => {
        shot = r;
        read = parseAssignment(r.lines, mySubjects());
        if (a) {
          read.out ??= Number(a.out_of);
        }
        $('#shFields').hidden = false;
        if (!a) {
          $('#shName').value = read.name || '';
          if (read.subject && mySubjects().includes(read.subject)) $('#shSubj').value = read.subject;
          $('#shKind').value = read.kind;
        }
        $('#shGot').value = read.got ?? '';
        $('#shOut').value = read.out ?? (a ? Number(a.out_of) : 100);
      });
    },
    onOk: async () => {
      if (!shot) throw new Error('Pick your PowerSchool screenshot first.');
      const got = $('#shGot').value,
        out = Number($('#shOut').value);
      if (got === '' || !(Number(got) >= 0) || !(out > 0)) throw new Error('Enter your score and what it was out of.');
      if (Number(got) / out > 1.1) throw new Error('That works out to over 110%. Check the score.');
      let asg = a,
        edited = Number(got) !== Number(read.got) || out !== Number(read.out);
      if (!asg) {
        const name = $('#shName').value.trim(),
          subject = $('#shSubj').value,
          kind = $('#shKind').value;
        if (name.length < 3) throw new Error('Give the assignment a name (3 or more characters).');
        edited = edited || subject !== read.subject || kind !== read.kind;
        asg = S.assignments.find(
          (x) => here(x) && isOpen(x) && normName(x.name) === normName(name) && x.subject === subject,
        );
        if (asg && filedEntry(asg)) throw new Error(`You've already filed “${asg.title}”.`);
        if (!asg) {
          const c = await sb.rpc('create_assignment', {
            p_league: S.active,
            p_name: name,
            p_subject: subject,
            p_kind: kind,
            p_out_of: out,
          });
          if (c.error) throw c.error;
          asg = c.data;
        }
      }
      const up = await sb.rpc('upload_grade_shot', { p_kind: 'filing', p_hash: shot.hash, p_edited: edited });
      if (up.error) throw up.error;
      const { data, error } = await sb.rpc('file_assignment', {
        p_assignment: asg.id,
        p_got: Number(got),
        p_out_of: out,
        p_shot: up.data,
        p_edited: edited,
      });
      if (error) throw error;
      filedToast(data);
      S.ui.board.got = '';
      S.ui.board.out = null;
      await loadAll();
      render();
    },
  });
}
// Subjects + current averages from the PowerSchool homepage.
function homeDialog() {
  if (S.subj?.next_home_scan)
    return dialog({
      title: 'Homepage already scanned',
      ok: null,
      cancel: 'Close',
      body: `<p>Your classes and averages came from your PowerSchool homepage. You can re-scan it on ${new Date(S.subj.next_home_scan).toLocaleDateString([], { month: 'short', day: 'numeric' })}.</p>`,
    });
  let shot = null,
    read = [],
    rows = [];
  const rowHTML = (
    r,
    i,
  ) => `<div style="display:grid;grid-template-columns:auto 1fr 90px;gap:8px;align-items:center;margin-top:6px">
    <input type="checkbox" data-hon="${i}" ${r.on ? 'checked' : ''} aria-label="Include">
    <input type="text" data-hsub="${i}" value="${esc(r.subject)}" list="hSubjList" maxlength="30" aria-label="Class">
    <input type="number" data-havg="${i}" value="${r.avg ?? ''}" min="0" max="100" step="0.1" inputmode="decimal" aria-label="Average %"></div>`;
  const draw = () => {
    $('#hRows').innerHTML = rows.map(rowHTML).join('') || '<p class="hint">No classes found. Add them below.</p>';
  };
  const pull = () => {
    for (const [i, r] of rows.entries()) {
      r.on = $(`[data-hon="${i}"]`).checked;
      r.subject = $(`[data-hsub="${i}"]`).value.trim();
      r.avg = $(`[data-havg="${i}"]`).value === '' ? null : Number($(`[data-havg="${i}"]`).value);
    }
  };
  dialog({
    title: 'Scan your PowerSchool homepage',
    ok: 'Save my classes',
    body: `<p>Screenshot the PowerSchool page that lists all your classes with their current grades, then pick it here. Your classes and current averages are set from it, and every class's usual restarts from that average.</p>
     ${shotBox}<datalist id="hSubjList">${COMMON_SUBJECTS.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
     <div id="hBox" hidden><h3 style="font-size:15px;margin:14px 0 0">Your classes</h3><div id="hRows"></div>
      <button type="button" class="btn ghost small" id="hAdd" style="margin-top:8px">Add a class</button>
      <p class="hint">Untick anything that isn't a real class. You can re-scan once a week.</p></div>`,
    onOpen: () => {
      bindShotBox((r) => {
        shot = r;
        read = parseHome(r.lines);
        rows = read.map((x) => ({ ...x }));
        $('#hBox').hidden = false;
        draw();
      });
      $('#hAdd').onclick = () => {
        pull();
        if (rows.length >= 10) return;
        rows.push({ subject: '', avg: null, on: true });
        draw();
      };
    },
    onOk: async () => {
      if (!shot) throw new Error('Pick your PowerSchool homepage screenshot first.');
      pull();
      const use = rows.filter((r) => r.on && r.subject);
      if (use.length < 3) throw new Error('Keep at least 3 classes.');
      if (use.length > 10) throw new Error('Keep it to 10 classes or fewer.');
      if (use.some((r) => !(r.avg != null && r.avg >= 0 && r.avg <= 100)))
        throw new Error('Every class needs its current average (0 to 100).');
      const key = (x) =>
        x
          .map((r) => `${initcap(r.subject)}:${Number(r.avg)}`)
          .sort()
          .join('|');
      const edited = key(use) !== key(read);
      const up = await sb.rpc('upload_grade_shot', { p_kind: 'home', p_hash: shot.hash, p_edited: edited });
      if (up.error) throw up.error;
      const { data, error } = await sb.rpc('verify_home', {
        p_shot: up.data,
        p_subjects: use.map((r) => r.subject),
        p_averages: use.map((r) => Number(r.avg)),
        p_edited: edited,
      });
      if (error) throw error;
      S.subj = data;
      toast(`${data.subjects.length} classes set from PowerSchool`, false, {
        title: 'Prospectus verified',
        scrawl: 'straight from the source.',
      });
      await loadAll();
      render();
    },
  });
}
function fixDialog(g) {
  if (shotsOn()) return fixShotDialog(g);
  const a = S.assignments.find((x) => x.id === g.assignment_id);
  dialog({
    title: `Fix your mark on “${a?.title || g.label || g.subject}”`,
    ok: 'Save fix',
    body: `<p>Typed it wrong? You get one fix, within an hour of filing. Your stock is re-priced as if you'd entered it right the first time.</p>
     <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div><label for="xGot">Your score</label><input type="number" id="xGot" min="0" step="0.5" inputmode="decimal" value="${g.got == null ? '' : Number(g.got)}"></div>
     <div><label for="xOut">Out of</label><input type="number" id="xOut" min="1" step="0.5" inputmode="decimal" value="${Number(g.out_of ?? a?.out_of ?? 100)}"></div></div>`,
    onOpen: () => $('#xGot').focus(),
    onOk: async () => {
      const got = $('#xGot').value,
        out = Number($('#xOut').value);
      if (got === '' || !(out > 0)) throw new Error('Enter your score and what it was out of.');
      const { data, error } = await sb.rpc('fix_filing', { p_entry: g.id, p_got: Number(got), p_out_of: out });
      if (error) throw error;
      toast(
        `${Number(data.old_score).toFixed(1)}% → ${Number(data.score).toFixed(1)}%. Your stock is re-priced.`,
        false,
        { title: 'Restated earnings', scrawl: 'clerical error.' },
      );
      await loadAll();
      render();
    },
  });
}
// In screenshot leagues a fix also needs a screenshot showing the corrected mark.
function fixShotDialog(g) {
  const a = S.assignments.find((x) => x.id === g.assignment_id);
  let shot = null,
    read = {};
  dialog({
    title: `Fix your mark on “${a?.title || g.label || g.subject}”`,
    ok: 'Save fix',
    body: `<p>One fix, within an hour of filing. Attach a screenshot that shows the right mark.</p>${shotBox}
     <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div><label for="xGot">Your score</label><input type="number" id="xGot" min="0" step="0.5" inputmode="decimal" value="${g.got == null ? '' : Number(g.got)}"></div>
     <div><label for="xOut">Out of</label><input type="number" id="xOut" min="1" step="0.5" inputmode="decimal" value="${Number(g.out_of ?? a?.out_of ?? 100)}"></div></div>`,
    onOpen: () =>
      bindShotBox((r) => {
        shot = r;
        read = parseAssignment(r.lines, mySubjects());
        if (read.got != null) {
          $('#xGot').value = read.got;
          $('#xOut').value = read.out;
        }
      }),
    onOk: async () => {
      if (!shot) throw new Error('Attach the screenshot that shows the corrected mark.');
      const got = $('#xGot').value,
        out = Number($('#xOut').value);
      if (got === '' || !(out > 0)) throw new Error('Enter your score and what it was out of.');
      const edited = Number(got) !== Number(read.got) || out !== Number(read.out);
      const up = await sb.rpc('upload_grade_shot', { p_kind: 'filing', p_hash: shot.hash, p_edited: edited });
      if (up.error) throw up.error;
      const { data, error } = await sb.rpc('fix_filing', {
        p_entry: g.id,
        p_got: Number(got),
        p_out_of: out,
        p_shot: up.data,
        p_edited: edited,
      });
      if (error) throw error;
      toast(
        `${Number(data.old_score).toFixed(1)}% → ${Number(data.score).toFixed(1)}%. Your stock is re-priced.`,
        false,
        { title: 'Restated earnings', scrawl: 'clerical error.' },
      );
      await loadAll();
      render();
    },
  });
}
function boardRows() {
  const f = S.ui.board,
    q = normName(f.q);
  const limit = f.mineOnly && mySubjects().length;
  let list = S.assignments.filter(
    (a) =>
      here(a) &&
      (f.closed || isOpen(a)) &&
      (!limit || takes(a.subject) || filedEntry(a)) &&
      (!f.subject || a.subject === f.subject) &&
      (!f.kind || a.kind === f.kind) &&
      (!q || normName(a.name + ' ' + a.subject).includes(q)),
  );
  const by = {
    closing: (a, b) => isOpen(b) - isOpen(a) || new Date(a.closes_at) - new Date(b.closes_at),
    newest: (a, b) => new Date(b.created_at) - new Date(a.created_at),
    filed: (a, b) => b.filings - a.filings || new Date(b.created_at) - new Date(a.created_at),
    subject: (a, b) => a.subject.localeCompare(b.subject) || a.name.localeCompare(b.name),
  };
  return list.sort(by[f.sort] || by.closing);
}
function viewFile() {
  const f = S.ui.board,
    today = S.grades.filter((g) => Date.now() - new Date(g.created_at) < 864e5).length,
    n = S.mine.length;
  const subjects = [...new Set(S.assignments.filter(here).map((a) => a.subject))].sort();
  // a subject picked in another league (or one whose assignments are gone) would filter the board to nothing
  if (f.subject && !subjects.includes(f.subject)) f.subject = '';
  return `<div class="head"><h1>File an earnings report</h1><p>Find the assignment your mark is for, or create it if nobody in ${esc(S.league?.name || 'this league')} has yet. Classmates file under the same one, and each assignment stays open for 5 days. Each league has its own list.${n > 1 ? ` Filing once moves your stock in all ${n} of your leagues.` : ''}</p></div>
  <div class="grid2">
   <section>
    ${((w) => (w.length ? `<div class="motions"><p class="note sm">${w.length === 1 ? 'a vote is' : `${w.length} votes are`} waiting on you</p>${w.map((v) => `<button type="button" class="btn small" data-asg="${v.assignment_id}">${v.action === 'delete' ? 'Delete' : 'Change'} “${esc(v.assignment_name)}”?</button>`).join('')}</div>` : ''))(waitingVotes())}
    <div class="board-tools">
     <input type="search" id="bQ" value="${esc(f.q)}" placeholder="Search assignments" aria-label="Search assignments">
     <select id="bSubj" aria-label="Subject"><option value="">All subjects</option>${subjects.map((s) => `<option ${s === f.subject ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
     <select id="bKind" aria-label="Type"><option value="">All types</option>${Object.keys(KIND)
       .map((k) => `<option value="${k}" ${k === f.kind ? 'selected' : ''}>${KIND[k]}</option>`)
       .join('')}</select>
     <select id="bSort" aria-label="Sort"><option value="closing">Closing soonest</option><option value="newest">Newest</option><option value="filed">Most filed</option><option value="subject">Subject A–Z</option></select>
    </div>
    <div style="display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin:12px 0 4px">
     <span style="display:flex;gap:14px;flex-wrap:wrap"><label class="toggle" style="margin:0"><input type="checkbox" id="bMine" ${f.mineOnly ? 'checked' : ''}> My classes only</label><label class="toggle" style="margin:0"><input type="checkbox" id="bClosed" ${f.closed ? 'checked' : ''}> Show closed</label></span>
     <span style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ${shotsOn() ? 'primary' : 'ghost'} small" id="bScan">File from screenshot</button><button class="btn ${shotsOn() ? 'ghost' : 'primary'} small" id="bNew">New assignment</button></span>
    </div>
    <ul class="list board" id="board">${boardList()}</ul>
   </section>
   <div class="panel" id="filePanel"></div>
  </div>
  <section class="block"><h2>Your filings</h2><p class="hint" style="margin-top:-4px">Only you can see your actual scores. League-mates see the assignment, how many people filed it, and your price move. ${(() => {
    const R = rulesOf(S.league),
      here = countedToday().length;
    return `${here}/${R.filings_day} price-moving filings used in ${esc(S.league?.name || 'this league')} today, ${today}/30 site-wide.`;
  })()}</p>
   ${
     S.grades.length
       ? `<ul class="list">${S.grades
           .slice(0, 40)
           .map(
             (
               g,
             ) => `<li class="two"><div class="grow"><b>${esc(g.label || g.subject)}</b><span class="muted">${esc(g.subject)} ${esc(KIND[g.kind].toLowerCase())} · ${dstr(g.created_at)}${g.fixed_at ? ' · fixed' : ''}</span>${canFix(g) ? `<span style="display:block;margin-top:6px"><button type="button" class="btn ghost small" data-fix="${g.id}">Fix a typo</button></span>` : ''}</div>
     <div class="r"><b class="num">${Number(g.score).toFixed(1)}%</b><span class="${g.baseline == null && !Number(g.move_pct) ? 'muted' : cls(g.move_pct)}">${g.baseline == null ? (Number(g.move_pct) ? `${pct(g.move_pct)} <span class="muted">· first mark</span>` : 'first mark') : `${pct(g.move_pct)} <span class="muted">· usual ${Number(g.baseline).toFixed(1)}%</span>`}${Number(g.hi_streak) > 1 ? ` <span class="muted">· ${g.hi_streak} in a row</span>` : Number(g.streak_bonus) > 0 ? ' <span class="muted">· streak</span>' : ''}</span></div></li>`,
           )
           .join('')}</ul>`
       : '<div class="empty">No filings yet. Your first mark in each subject sets your baseline, and later marks move your price.</div>'
   }
  </section>
  <section class="block"><h2>Your subjects</h2>
   ${
     mySubjects().length
       ? `<div class="chips">${mySubjects()
           .map((x) => `<span class="tag">${esc(x)}</span>`)
           .join(' ')}</div>`
       : '<p class="muted">Not picked yet.</p>'
   }
   <p class="hint">${S.subj?.next_change ? `You can change these again on ${new Date(S.subj.next_change).toLocaleDateString([], { month: 'short', day: 'numeric' })}.` : S.subj?.free_until ? 'Free changes for the rest of today, then once every 30 days.' : 'Change these once every 30 days, for a new semester or a timetable switch.'}</p>
   ${shotsOn() ? '' : `<button type="button" class="btn ghost" data-subjects>${mySubjects().length ? 'Change subjects' : 'Pick my subjects'}</button> `}<button type="button" class="btn ${shotsOn() ? 'primary' : 'ghost'}" data-home>Scan PowerSchool homepage</button>
   <p class="hint">${S.subj?.home_verified_at ? `Classes and averages verified from PowerSchool on ${new Date(S.subj.home_verified_at).toLocaleDateString([], { month: 'short', day: 'numeric' })}.` : 'Scanning your PowerSchool homepage sets your classes and current averages for you. Screenshot leagues require it.'}</p>
  </section>
  <section class="block"><h2>Your baselines</h2>
   ${S.baselines.length ? `<ul class="list">${S.baselines.map((b) => `<li><b>${esc(b.subject)}</b><span class="muted">${b.entries} filing${b.entries === 1 ? '' : 's'}</span><span class="num" style="margin-left:auto">${b.ema.toFixed(1)}%</span></li>`).join('')}</ul>` : '<p class="muted">None yet.</p>'}
   <p class="hint">Each usual is the average of your last 10 marks in that subject (never below 50%). Your league may average a different number of marks; check its house rules.</p>
   <p class="hint">Starting a new term or semester? Reset clears every baseline so new courses start fresh. Your prices stay the same. You can do this once every 30 days.</p>
   <button class="btn ghost" id="fReset" ${S.baselines.length ? '' : 'disabled'}>Reset baselines for a new term</button>
  </section>`;
}
function boardList() {
  const rows = boardRows(),
    multi = false,
    sel = S.ui.board.sel;
  if (!rows.length && S.ui.board.mineOnly && mySubjects().length && S.assignments.some((a) => here(a) && isOpen(a)))
    return `<li class="empty" style="display:block">Nothing open in your classes yet. Got a mark back? Create the first one, or untick “My classes only” to see everything.</li>`;
  if (!rows.length)
    return `<li class="empty" style="display:block">${S.assignments.some((a) => here(a) && isOpen(a)) ? 'No assignments match. Try clearing the filters, or create a new one.' : 'No open assignments yet. Got a mark back? Create the first one.'}</li>`;
  return rows
    .map((a) => {
      const mine = filedEntry(a),
        open = isOpen(a);
      const other = mySubjects().length && !takes(a.subject) && !mine;
      return `<li><button type="button" class="asg ${sel === a.id ? 'on' : ''} ${other ? 'notmine' : ''}" data-asg="${a.id}" aria-pressed="${sel === a.id}">
      <b>${esc(a.title)}</b>
      <span class="meta"><span>${esc(a.subject)} ${esc(KIND[a.kind].toLowerCase())}</span><span>out of ${Number(a.out_of)}</span>${multi ? `<span>${lg(S.leagues[a.league_id])}</span>` : ''}<span>${a.filings} filed</span><span class="${open ? '' : 'muted'}">${closesText(a)}</span>${openPet(a) ? '<span class="tag vote">Vote open</span>' : ''}${mine ? '<span class="tag">You filed</span>' : ''}${other ? '<span class="tag off">Not your class</span>' : ''}</span>
    </button></li>`;
    })
    .join('');
}
function renderPanel() {
  const box = $('#filePanel');
  if (!box) return;
  const ui = S.ui.board;
  if (!mySubjects().length) {
    box.innerHTML = `<h2>First, your classes</h2><p>Pick the 3 to 10 subjects you take. You can file grades, and create assignments, only in those.</p><button type="button" class="btn primary" data-subjects style="width:100%">Pick my subjects</button><p class="hint">This keeps the board to real classes and stops anyone inventing a subject to game their price.</p>`;
    return;
  }
  if (ui.mode === 'new') {
    const sims = similar(ui.newName),
      multi = false;
    box.innerHTML = `<h2>New assignment</h2>
     <label for="nA">Assignment name</label><input type="text" id="nA" maxlength="60" value="${esc(ui.newName)}" placeholder="WW1 Unit Test" autocomplete="off">
     <div id="nSims">${simsHTML(sims)}</div>
     ${multi ? `<label for="nL">League</label><select id="nL">${S.mine.map((p) => `<option value="${esc(p.league_id)}" ${p.league_id === (ui.newLeague || S.active) ? 'selected' : ''}>${esc(S.leagues[p.league_id]?.name)}</option>`).join('')}</select><p class="hint">Pick the league where your classmates for this class play.</p>` : ''}
     <label for="nS">Subject</label><select id="nS">${mySubjects()
       .map((x) => `<option ${x === ui.newSubject ? 'selected' : ''}>${esc(x)}</option>`)
       .join(
         '',
       )}</select><p class="hint" style="margin-top:4px">Only your classes. <button type="button" class="linkbtn" data-subjects>Change subjects</button></p>
     <label>Type</label><div class="kinds" role="radiogroup" aria-label="Type">${Object.keys(KIND)
       .map(
         (k) =>
           `<button type="button" role="radio" data-nkind="${k}" aria-checked="${ui.newKind === k}">${KIND[k]}<small>×${WEIGHTS[k]}</small></button>`,
       )
       .join('')}</div>
     <label for="nO">Marked out of</label><input type="number" id="nO" min="1" max="1000" step="0.5" inputmode="decimal" value="${esc(ui.newOut)}">
     <p class="hint">Saved with the assignment so classmates only type their score. It closes 5 days after you create it.</p>
     <p class="err" id="nErr" role="alert"></p>
     <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn primary" id="nGo">Create and file my mark</button><button class="btn ghost" id="nCancel">Cancel</button></div>`;
    return;
  }
  const a = S.assignments.find((x) => x.id === ui.sel);
  if (!a) {
    box.innerHTML = `<h2>File a mark</h2><p class="muted">Pick an assignment from the list, or create a new one if yours isn't there.</p><p class="hint">Search first, so the whole class files under the same assignment.</p>`;
    return;
  }
  const mine = filedEntry(a),
    open = isOpen(a),
    L = S.leagues[a.league_id],
    boss = L?.created_by === S.uid;
  const head = `<h2>${esc(a.title)}</h2><p class="muted" style="margin:6px 0 0">${esc(a.subject)} ${esc(KIND[a.kind].toLowerCase())} · ${lg(L)} · ${a.filings} filed · ${closesText(a)}</p>`;
  const del =
    petSection(a) +
    (boss && a.filings === 0
      ? `<button class="btn ghost small" id="aDel" style="margin-top:14px">Delete assignment</button><p class="hint">You run ${esc(L.name)}, so you can delete assignments nobody has filed on yet.</p>`
      : '');
  if (mine) {
    const mp = Number(mine.move_pct);
    box.innerHTML =
      head +
      `<div class="oslip" style="margin-top:16px"><div><b>Earnings filed</b><span class="msg">You scored ${Number(mine.score).toFixed(1)}%. ${mine.baseline == null && !mp ? 'That set your usual for this subject.' : `Your stock moved ${pctT(mp)}.`}</span><span class="scr">${mine.baseline == null ? 'on the books.' : mp > 3 ? 'beat expectations!' : mp > 0 ? 'solid quarter.' : 'shake it off.'}</span></div><span class="t">${esc(stampTime(mine.created_at))}</span></div>${canFix(mine) ? `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:10px"><button type="button" class="btn ghost small" data-fix="${mine.id}">Fix a typo</button><span class="hint" style="margin:0">One fix, open for ${Math.max(1, Math.ceil(60 - (Date.now() - new Date(mine.created_at)) / 6e4))} more min</span></div>` : ''}<p class="hint">Only you can see your score.</p>` +
      del;
    return;
  }
  if (!takes(a.subject)) {
    box.innerHTML =
      head +
      `<p style="margin-top:16px">${esc(a.subject)} isn't one of your subjects, so you can't file here. You can still vote on fixes to it.</p><button type="button" class="btn ghost small" data-subjects>Change my subjects</button>` +
      del;
    return;
  }
  if (!open) {
    box.innerHTML =
      head +
      `<p style="margin-top:16px">This assignment is closed. If you still need to file this mark, create a new assignment for it.</p>` +
      del;
    return;
  }
  if (shotsOn()) {
    box.innerHTML =
      head +
      `<p style="margin-top:16px">One of your leagues requires screenshots, so this mark is filed from your PowerSchool screenshot of it.</p>
   <button class="btn primary" id="fShot" style="width:100%">Attach screenshot and file</button>
   <p class="hint">🔒 Only you will ever see your screenshot. It's read on your device and never uploaded or saved.</p>
   <p class="hint">Each filing earns a P$20 honesty bonus${S.mine.length > 1 ? ' in every league' : ''}, good grade or not.</p>` +
      del;
    return;
  }
  box.innerHTML =
    head +
    `<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;align-items:end">
     <div><label for="fGot">Your score</label><input type="number" id="fGot" min="0" step="0.5" inputmode="decimal" value="${esc(ui.got)}" placeholder="${Math.round(Number(a.out_of) * 0.8)}"></div>
     <div><label for="fOut">Out of</label><input type="number" id="fOut" min="1" step="0.5" inputmode="decimal" value="${esc(ui.out ?? a.out_of)}"></div></div>
   <div id="fPreview" style="margin-top:14px"></div>
   <p class="err" id="fErr" role="alert"></p>
   <button class="btn primary" id="fGo" style="width:100%">Review and file</button>
   <p class="hint">Each filing earns a P$20 honesty bonus${S.mine.length > 1 ? ' in every league' : ''}, good grade or not.</p>` +
    del;
}
function simsHTML(sims) {
  return sims.length
    ? `<div class="sims"><p class="hint" style="margin:8px 0 6px">Already open. Is it one of these?</p>${sims.map((a) => `<button type="button" class="btn ghost small" data-asg="${a.id}">${esc(a.title)} <span class="muted">${esc(a.subject)} · ${a.filings} filed</span></button>`).join('')}</div>`
    : '';
}
function renderPreview() {
  /* Deliberately no move/price preview: players see the effect only after the mark is filed,
     so nobody can walk away from an honest mark because it would hurt. */
  const box = $('#fPreview');
  if (!box) return;
  const a = S.assignments.find((x) => x.id === S.ui.board.sel);
  if (!a) return;
  const pv = previewFiling(a.subject, a.kind, S.ui.board.got, S.ui.board.out ?? a.out_of);
  if (!pv) {
    box.innerHTML = `<p class="hint">Enter your score. How your stock moves is shown once it's filed.</p>`;
    return;
  }
  if (pv.bad) {
    box.innerHTML = `<p class="err">${esc(pv.bad)}</p>`;
    return;
  }
  box.innerHTML = `<div class="stat" style="margin:0"><div>Score<b>${pv.score.toFixed(1)}%</b></div>${pv.first ? '' : `<div>Your usual<b>${pv.base.toFixed(1)}%</b></div>`}</div>
      <p class="hint" style="margin-top:8px">The move is a surprise: you'll see how your stock reacts after you file. Enter the real mark.</p>
      ${pv.overCount ? `<p class="hint">You've used this league's ${pv.R.filings_day} price-moving filings for today, so this one won't move your price here. It still counts in your other leagues if their limits allow.</p>` : ''}
      ${pv.first ? `<p class="hint">First ${esc(pv.subj)} mark: it sets your usual for this subject.</p>` : ''}`;
}
function selectAsg(id) {
  const ui = S.ui.board;
  ui.sel = id;
  ui.mode = 'view';
  ui.got = '';
  ui.out = null;
  $('#board').innerHTML = boardList();
  bindBoard();
  renderPanel();
  bindPanel();
  if (window.innerWidth < 860) $('#filePanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function bindBoard() {
  for (const b of document.querySelectorAll('#board [data-asg]')) b.onclick = () => selectAsg(Number(b.dataset.asg));
}
function bindPanel() {
  const ui = S.ui.board;
  for (const b of document.querySelectorAll('#filePanel [data-asg]'))
    b.onclick = () => selectAsg(Number(b.dataset.asg));
  // with no subjects yet the panel shows 'First, your classes' instead of the form
  if (ui.mode === 'new' && $('#nA')) {
    $('#nA').addEventListener('input', (e) => {
      ui.newName = e.target.value;
      $('#nSims').innerHTML = simsHTML(similar(ui.newName));
      for (const b of document.querySelectorAll('#nSims [data-asg]'))
        b.onclick = () => selectAsg(Number(b.dataset.asg));
    });
    if (!mySubjects().includes(ui.newSubject)) ui.newSubject = mySubjects()[0] || '';
    $('#nS').addEventListener('change', (e) => (ui.newSubject = e.target.value));
    $('#nO').addEventListener('input', (e) => (ui.newOut = e.target.value));
    $('#nL')?.addEventListener('change', (e) => (ui.newLeague = e.target.value));
    for (const b of document.querySelectorAll('[data-nkind]'))
      b.onclick = () => {
        ui.newKind = b.dataset.nkind;
        for (const x of document.querySelectorAll('[data-nkind]')) x.setAttribute('aria-checked', x === b);
      };
    $('#nCancel').onclick = () => {
      ui.mode = 'view';
      renderPanel();
      bindPanel();
    };
    $('#nGo').onclick = async () => {
      const err = $('#nErr');
      err.textContent = '';
      if (ui.newName.trim().length < 3) return (err.textContent = 'Give the assignment a name (3 or more characters).');
      if (initcap(ui.newSubject).length < 2) return (err.textContent = 'Add a subject.');
      if (!(Number(ui.newOut) > 0)) return (err.textContent = 'Enter what it was marked out of.');
      const { data, error } = await busy($('#nGo'), 'Creating…', () =>
        sb.rpc('create_assignment', {
          p_league: S.active,
          p_name: ui.newName,
          p_subject: ui.newSubject,
          p_kind: ui.newKind,
          p_out_of: Number(ui.newOut),
        }),
      );
      if (error) return (err.textContent = msgOf(error));
      toast(`Created "${asgTitle(data.name, data.subject)}". Now file your mark.`);
      Object.assign(ui, { newName: '', newSubject: '', newOut: '100' });
      await loadPersonal();
      ui.sel = data.id;
      ui.mode = 'view';
      renderView();
    };
    return;
  }
  const a = S.assignments.find((x) => x.id === ui.sel);
  $('#aDel')?.addEventListener('click', () =>
    dialog({
      title: `Delete "${a.title}"?`,
      ok: 'Delete assignment',
      okClass: 'sell',
      body: '<p>Nobody has filed on it yet, so nothing else changes.</p>',
      onOk: async () => {
        const { error } = await sb.rpc('delete_assignment', { p_assignment: a.id });
        if (error) throw error;
        toast('Assignment deleted');
        ui.sel = null;
        await loadPersonal();
        renderView();
      },
    }),
  );
  $('#pNew')?.addEventListener('click', () => proposeDialog(a));
  $('#pWithdraw')?.addEventListener('click', () =>
    dialog({
      title: 'Withdraw your motion?',
      ok: 'Withdraw',
      okClass: 'sell',
      body: '<p>The vote closes and nothing changes. You can start a new one later.</p>',
      onOk: async () => {
        const pet = openPet(a);
        if (!pet) throw new Error('This vote has already closed.');
        const { error } = await sb.rpc('withdraw_petition', { p_petition: pet.id });
        if (error) throw error;
        toast('Motion withdrawn');
        await loadPersonal();
        renderView();
      },
    }),
  );
  for (const b of document.querySelectorAll('#filePanel [data-vote]'))
    b.onclick = async () => {
      const v = openPet(a);
      if (!v) return;
      const { data, error } = await busy(b, 'Voting…', () =>
        sb.rpc('vote_petition', { p_petition: v.id, p_yes: b.dataset.vote === '1' }),
      );
      if (error) {
        toast(msgOf(error), true);
        await loadPersonal();
        return renderView();
      }
      if (data.status === 'passed') {
        toast(
          v.action === 'delete'
            ? `“${v.assignment_name}” is deleted and prices are corrected.`
            : 'The change is in. Filings re-scored and prices corrected.',
          false,
          { title: 'Motion carried', scrawl: 'so ordered.' },
        );
        await loadAll();
        return render();
      }
      if (data.status === 'rejected')
        toast('Voted down. The assignment stays as it is.', false, { title: 'Motion fails', scrawl: 'nay.' });
      else toast(b.dataset.vote === '1' ? 'Yes vote counted.' : 'No vote counted.');
      await loadPersonal();
      renderView();
    };
  for (const b of document.querySelectorAll('#filePanel [data-fix]'))
    b.onclick = () => fixDialog(S.grades.find((g) => g.id === Number(b.dataset.fix)));
  $('#fShot')?.addEventListener('click', () => scanFilingDialog(a));
  if (!$('#fGot')) return;
  const sync = () => {
    ui.got = $('#fGot').value;
    ui.out = $('#fOut').value;
    renderPreview();
  };
  $('#fGot').addEventListener('input', sync);
  $('#fOut').addEventListener('input', sync);
  renderPreview();
  $('#fGo').onclick = async () => {
    sync();
    const pv = previewFiling(a.subject, a.kind, ui.got, ui.out ?? a.out_of),
      err = $('#fErr');
    err.textContent = '';
    if (ui.out === '') return (err.textContent = 'Enter what the assignment is out of.');
    if (!pv) return (err.textContent = 'Enter your score.');
    if (pv.bad) return (err.textContent = pv.bad);
    const n = S.mine.length,
      warn = limitWarn(await busy($('#fGo'), 'Checking…', filingRoom));
    dialog({
      title: `File ${pv.score.toFixed(1)}% on "${a.title}"?`,
      ok: warn.out ? 'File anyway' : 'File report',
      body: `${warn.html}<p>Check it carefully. You won't see how it moves your stock until it's filed. You get one typo fix within the hour, and after that only a league vote can change it.${n > 1 ? ` This mark counts in all ${n} of your leagues.` : ''} Please enter the real mark: your league-mates are trusting these numbers with their money.</p>`,
      onOk: async () => {
        const { data, error } = await sb.rpc('file_assignment', {
          p_assignment: a.id,
          p_got: Number(ui.got),
          p_out_of: Number(ui.out ?? a.out_of),
        });
        if (error) throw error;
        const here = (data.leagues || []).find((x) => x.league_id === S.active) || {};
        const mvp = Number(here.move_pct ?? data.move_pct);
        const elsewhere = (data.leagues || [])
          .filter((x) => x.league_id !== S.active)
          .map(
            (x) =>
              `${pctT(Number(x.move_pct))} in ${S.leagues[x.league_id]?.name || 'another league'}${x.limited ? ' (capped)' : ''}`,
          );
        toast(
          data.event === 'baseline'
            ? `${data.subject} baseline set. +P$20 honesty bonus.`
            : `${S.me.ticker} ${pctT(mvp)} here${here.limited ? ' (capped)' : ''}${landNote(here, mvp)}${elsewhere.length ? `, ${elsewhere.join(', ')}` : ''}. +P$20 honesty bonus${Number(here.dividends_paid) > 0 ? `, ${money(here.dividends_paid)} paid in dividends` : ''}.`,
          false,
          {
            title: 'Earnings filed',
            scrawl:
              data.event === 'baseline'
                ? 'on the books.'
                : mvp > 3
                  ? 'beat expectations!'
                  : mvp > 0
                    ? 'solid quarter.'
                    : 'shake it off.',
          },
        );
        ui.got = '';
        ui.out = null;
        await loadAll();
        render();
      },
    });
  };
}
function bindFile() {
  const ui = S.ui.board;
  $('#bSort').value = ui.sort;
  const re = () => {
    $('#board').innerHTML = boardList();
    bindBoard();
  };
  $('#bQ').addEventListener('input', (e) => {
    ui.q = e.target.value;
    re();
  });
  $('#bSubj').onchange = (e) => {
    ui.subject = e.target.value;
    re();
  };
  $('#bKind').onchange = (e) => {
    ui.kind = e.target.value;
    re();
  };
  $('#bSort').onchange = (e) => {
    ui.sort = e.target.value;
    re();
  };
  $('#bClosed').onchange = (e) => {
    ui.closed = e.target.checked;
    re();
  };
  $('#bMine').onchange = (e) => {
    ui.mineOnly = e.target.checked;
    re();
  };
  $('#bScan').onclick = () => scanFilingDialog(null);
  $('#bNew').onclick = () => {
    ui.mode = 'new';
    if (!ui.newName && ui.q) ui.newName = ui.q;
    renderPanel();
    bindPanel();
    $('#nA')?.focus();
    if (window.innerWidth < 860) $('#filePanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  bindBoard();
  renderPanel();
  bindPanel();
  for (const b of document.querySelectorAll('.motions [data-asg]')) b.onclick = () => selectAsg(Number(b.dataset.asg));
  for (const b of document.querySelectorAll('.block [data-fix]'))
    b.onclick = () => fixDialog(S.grades.find((g) => g.id === Number(b.dataset.fix)));
  $('#fReset').onclick = () =>
    dialog({
      title: 'Reset all baselines?',
      ok: 'Reset baselines',
      okClass: 'sell',
      body: `<p>Your next mark in each subject will set a new baseline instead of moving your price. Your prices and cash stay the same. You can only do this once every 30 days.</p>`,
      onOk: async () => {
        const { error } = await sb.rpc('reset_baselines');
        if (error) throw error;
        toast('Baselines reset. Fresh start.');
        await loadAll();
        render();
      },
    });
}
