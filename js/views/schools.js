/* ---------- SCHOOLS: boards, schools, school leagues ----------
   Board search: Wikidata + boards already in PeerShares (the `schools` edge function), plus boards found in
   OpenStreetMap from the "operator" tag of schools around the place you typed (searched from your browser).
   School search: schools already in PeerShares for that board, plus OpenStreetMap (Photon) results near the board.
   Every pick is checked by the edge function before it's saved (Wikidata, or the official OpenStreetMap API). */
const UNLIMITED = 1000000;
const noLimit = (n) => Number(n) >= UNLIMITED;
const playersText = (n, max) => (noLimit(max) ? `${n} player${n === 1 ? '' : 's'}` : `${n} / ${max} players`);
const schoolPlace = (s) =>
  [s?.city, s?.region || s?.country]
    .filter(Boolean)
    .filter((x, i, a) => a.indexOf(x) === i)
    .join(', ');
const schoolLine = (s) =>
  s ? `${esc(s.name)}${schoolPlace(s) ? ` <span class="muted">· ${esc(schoolPlace(s))}</span>` : ''}` : '';
async function schoolFn(action, body = {}) {
  // the admin view is a read-only sandbox: searches run, anything that saves doesn't (this bypasses the sb wrapper)
  if (typeof H !== 'undefined' && H.on && action !== 'boards' && action !== 'schools')
    throw new Error(ADMIN_BLOCK.error.message);
  // saved data on screen (instant start): anything that saves waits for the live data
  if (freshGate && action !== 'boards' && action !== 'schools') await freshGate;
  const tok = S.session?.access_token;
  const r = await fetch(SB_URL + '/functions/v1/schools', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SB_KEY, ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
    body: JSON.stringify({ action, ...body }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error || 'School search is down for a moment. Try again.');
  return j;
}
const sNorm = (s) =>
  String(s ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’'`]/g, '')
    .replace(/[^a-z0-9À-￿]+/g, ' ')
    .trim();
const S_ALIAS = {
  st: 'saint',
  ste: 'sainte',
  sec: 'secondary',
  hs: 'high',
  elem: 'elementary',
  jr: 'junior',
  sr: 'senior',
  mt: 'mount',
};
function sMatch(q, ...fields) {
  const qt = sNorm(q).split(' ').filter(Boolean);
  if (!qt.length) return true;
  const nt = fields.flatMap((f) => sNorm(f).split(' ').filter(Boolean)),
    nt2 = nt.map((w) => S_ALIAS[w] || w);
  return qt.every((w) => {
    const w2 = S_ALIAS[w] || w;
    return nt.some((n) => n.startsWith(w)) || nt2.some((n) => n.startsWith(w2));
  });
}
const kmBetween = (a, b, c, d) => {
  const r = Math.PI / 180,
    x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};
const TIMEOUT = (ms) =>
  typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined;

// OpenStreetMap search from the player's browser (Photon). Free, worldwide, no key.
async function photonSchools(q, board) {
  const u = new URL('https://photon.komoot.io/api/');
  u.searchParams.set('q', board && board.lat == null && board.place ? `${q} ${board.place}` : q);
  u.searchParams.set('limit', '40');
  for (const t of ['amenity:school', 'amenity:college', 'amenity:university']) u.searchParams.append('osm_tag', t);
  if (board?.lat != null) {
    u.searchParams.set('lat', board.lat);
    u.searchParams.set('lon', board.lon);
    u.searchParams.set('location_bias_scale', '0.1');
    u.searchParams.set('zoom', '10');
  }
  const d = await (await fetch(u, { signal: TIMEOUT(8000) })).json();
  let rows = (d.features || [])
    .map((f) => {
      const p = f.properties || {},
        [lon, lat] = f.geometry?.coordinates || [];
      return {
        key: `osm:${p.osm_type}${p.osm_id}`,
        source: 'osm',
        source_key: `${p.osm_type}${p.osm_id}`,
        name: p.name,
        kind: p.osm_value,
        city: p.city || p.town || p.village || p.locality || p.county || p.district || null,
        region: p.state || null,
        country: p.country || null,
        country_code: p.countrycode || null,
        lat,
        lon,
      };
    })
    .filter((r) => r.name);
  if (board && !board.biasOnly) {
    if (board.lat != null)
      rows = rows.filter((r) => r.lat != null && kmBetween(board.lat, board.lon, r.lat, r.lon) < 120);
    else if (board.country_code) rows = rows.filter((r) => r.country_code === board.country_code);
  }
  rows = rows.filter((r) => sMatch(q, r.name, r.city));
  // no board picked: schools in the player's own country first (from the browser's language setting, e.g. en-CA)
  if (!board || board.biasOnly) {
    const cc = myCountry();
    if (cc)
      rows = rows
        .map((r, i) => ({ r, i }))
        .sort((a, b) => Number(a.r.country_code !== cc) - Number(b.r.country_code !== cc) || a.i - b.i)
        .map((x) => x.r);
  }
  return rows;
}
function myCountry() {
  try {
    for (const l of [...(navigator.languages || []), navigator.language]) {
      const m = /-([A-Z]{2})\b/i.exec(l || '');
      if (m) return m[1].toUpperCase();
    }
  } catch (e) {}
  return null;
}
// boards from the operator tag of schools around a place (Photon finds the place, Overpass lists who runs its schools)
async function osmBoardsNear(q) {
  const u = new URL('https://photon.komoot.io/api/');
  u.searchParams.set('q', q);
  u.searchParams.set('limit', '1');
  for (const t of ['place:city', 'place:town', 'place:village', 'place:municipality'])
    u.searchParams.append('osm_tag', t);
  const d = await (await fetch(u, { signal: TIMEOUT(6000) })).json();
  const f = d.features?.[0];
  if (!f) return [];
  const p = f.properties,
    [lon, lat] = f.geometry.coordinates,
    ex = p.extent;
  const area = ex
    ? `(${Math.min(ex[1], ex[3])},${Math.min(ex[0], ex[2])},${Math.max(ex[1], ex[3])},${Math.max(ex[0], ex[2])})`
    : `(around:15000,${lat},${lon})`;
  const els = await overpassQ(
    `[out:json][timeout:15];nwr["amenity"~"^(school|college)$"]["operator"]${area};out tags 3000;`,
    15000,
  );
  if (!els) return [];
  const by = {};
  for (const e of els) {
    const op = String(e.tags?.operator || '').trim();
    if (
      op.length < 4 ||
      /^(private|public|independent|church|state|government|municipal|privat|privé|public school)$/i.test(op)
    )
      continue;
    const k = sNorm(op);
    (by[k] ||= { name: op, n: 0 }).n++;
  }
  return Object.values(by)
    .sort((a, b) => b.n - a.n)
    .slice(0, 15)
    .map((b) => ({
      key: 'osmop:' + b.name,
      name: b.name,
      place: [p.name, p.state].filter(Boolean).join(', '),
      country: p.country,
      country_code: p.countrycode,
      source: 'osm',
      schools: b.n,
      lat,
      lon,
    }));
}
async function overpassQ(q, ms) {
  for (const ep of ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']) {
    try {
      const r = await fetch(ep, {
        method: 'POST',
        body: 'data=' + encodeURIComponent(q),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        signal: TIMEOUT(ms),
      });
      const d = await r.json();
      if (Array.isArray(d.elements)) return d.elements;
    } catch (e) {}
  }
  return null;
}
// once per board per device: every school OpenStreetMap says this board operates, confirmed by the server and saved for everyone
async function importBoardSchools(board) {
  if (!board?.id || board.lat == null) return 0;
  const k = 'ps-ovp-' + board.id,
    t = store.get(k);
  if (t && Date.now() - t < 30 * 864e5) return 0;
  store.set(k, Date.now());
  const nm = String(board.name).replace(/[\\"^$.*+?()[\]{}|]/g, '.');
  const wd =
    board.source === 'wikidata' && board.source_key
      ? `nwr["amenity"~"^(school|college|university)$"]["operator:wikidata"="${board.source_key}"](around:150000,${board.lat},${board.lon});`
      : '';
  const els = await overpassQ(
    `[out:json][timeout:25];(nwr["amenity"~"^(school|college|university)$"]["operator"~"^${nm}$",i](around:90000,${board.lat},${board.lon});${wd});out tags center 3000;`,
    25000,
  );
  if (els == null) {
    store.del(k); // the lookup failed (timeout, outage): try again next time instead of in 30 days
    return 0;
  }
  if (!els.length) return 0;
  const items = els
    .filter((e) => e.tags?.name)
    .map((e) => ({
      id: e.type[0].toUpperCase() + e.id,
      city: e.tags['addr:city'] || (board.place || '').split(',')[0] || null,
      region: e.tags['addr:province'] || e.tags['addr:state'] || null,
      country: board.country,
      country_code: board.country_code,
      lat: e.lat ?? e.center?.lat,
      lon: e.lon ?? e.center?.lon,
    }));
  try {
    return (await schoolFn('confirm_osm', { board_id: board.id, items })).saved || 0;
  } catch (e) {
    return 0;
  }
}

/* ---- the two search bars (used by onboarding and League settings) ---- */
const SP = {}; // per-picker state: {board, school, bq, sq, boards, schools, noBoard, busy}
function pickerHTML(id, o = {}) {
  return `<div class="sp" id="sp-${id}">
    <div class="sp-step"><span class="sp-n">1</span><div class="sp-f"><label for="${id}-bq">School board or district <span class="muted" style="font-weight:500">(optional)</span></label>
      <input type="search" id="${id}-bq" autocomplete="off" spellcheck="false" placeholder="Try Los Angeles, New York, London…" aria-describedby="${id}-bh">
      <p class="hint" id="${id}-bh">Search a city, a board, or a private school's name. Every country works. You can also skip this and just type your school's name below.</p>
      <div class="sp-chosen" id="${id}-bc" hidden></div><ul class="sp-list" id="${id}-bl" role="listbox" aria-label="School boards"></ul></div></div>
    <div class="sp-step"><span class="sp-n">2</span><div class="sp-f"><label for="${id}-sq">School name</label>
      <input type="search" id="${id}-sq" autocomplete="off" spellcheck="false" placeholder="Search any school by name">
      <p class="hint" id="${id}-sh">Public, private, independent, college or university. Type part of the name, like "Churchill high" or "Rundle". You don't need a board for this. With one picked, "high school" lists every high school in it.</p>
      <div class="sp-chosen" id="${id}-sc" hidden></div><ul class="sp-list" id="${id}-sl" role="listbox" aria-label="Schools"></ul></div></div>
    ${o.extra || ''}</div>`;
}
function bindPicker(id, onPick) {
  const st = (SP[id] = {
    board: null,
    school: null,
    bq: '',
    sq: '',
    boards: [],
    osmBoards: [],
    schools: [],
    live: [],
    noBoard: false,
    seq: 0,
    sseq: 0,
  });
  const bq = $(`#${id}-bq`),
    sq = $(`#${id}-sq`),
    bl = $(`#${id}-bl`),
    sl = $(`#${id}-sl`);
  if (!bq) return st;
  let bt = null,
    stt = null;
  const boardItem = (b, i) =>
    `<li><button type="button" class="sp-opt" data-b="${i}"><b>${esc(b.name)}</b><span class="muted">${esc([b.place, b.country].filter(Boolean).join(', ') || b.about || '')}</span>${b.schools ? `<span class="tag">${b.schools} schools on the map</span>` : ''}${b.source === 'user' ? '<span class="tag">Added by a player</span>' : ''}</button></li>`;
  const noBoardItem = `<li><button type="button" class="sp-opt sp-alt" data-b="none"><b>My school isn't part of a board</b><span class="muted">Independent, private, charter, college or university</span></button></li>`;
  const renderBoards = () => {
    if (st.board || st.noBoard) return; // a board is chosen: late search results must not reappear under it
    const q = st.bq.trim();
    if (q.length < 2) {
      bl.innerHTML = noBoardItem;
      return;
    }
    const all = [...st.boards, ...st.osmBoards.filter((o) => !st.boards.some((b) => sNorm(b.name) === sNorm(o.name)))];
    st.all = all;
    const sch = st.boardSchools || [];
    bl.innerHTML =
      (st.busyB && !all.length && !sch.length ? '<li class="sp-wait">Searching…</li>' : '') +
      all.map(boardItem).join('') +
      (sch.length
        ? `<li class="sp-sub">Schools named “${esc(q)}”</li>` +
          sch
            .map(
              (x, i) =>
                `<li><button type="button" class="sp-opt" data-bs="${i}"><b>${esc(x.name)}</b><span class="muted">${esc([schoolPlace(x), x.country].filter(Boolean).join(' · '))}</span><span class="tag">${esc(x.kind === 'university' ? 'University' : x.kind === 'college' ? 'College' : 'School')}</span></button></li>`,
            )
            .join('')
        : '') +
      (!st.busyB && !all.length && !sch.length
        ? `<li class="sp-none"><p>Search yielded no results for “${esc(q)}”. Would you like to add it as a new school board?</p><button type="button" class="btn small" data-addb>Add “${esc(q)}” as a board</button></li>`
        : all.length && !st.busyB
          ? `<li class="sp-none"><button type="button" class="linkbtn" data-addb>Not listed? Add a new board</button></li>`
          : '') +
      noBoardItem;
    for (const b of bl.querySelectorAll('[data-b]')) b.onclick = () => chooseBoard(b.dataset.b);
    for (const b of bl.querySelectorAll('[data-bs]'))
      b.onclick = () => {
        const x = (st.boardSchools || [])[Number(b.dataset.bs)];
        if (!x) return;
        st.seq++;
        st.busyB = false;
        st.noBoard = true;
        st.board = null;
        bl.innerHTML = '';
        bq.hidden = true;
        $(`#${id}-bh`).hidden = true;
        chosen(`#${id}-bc`, '<b>No board</b> <span class="muted">· picked the school directly</span>', 'Change');
        chooseSchool(x);
      };
    for (const b of bl.querySelectorAll('[data-addb]')) b.onclick = () => addBoardDialog(q);
  };
  const searchBoards = () => {
    const q = st.bq.trim(),
      me = ++st.seq;
    st.boards = [];
    st.osmBoards = [];
    st.boardSchools = [];
    if (q.length < 2) {
      renderBoards();
      return;
    }
    st.busyB = true;
    renderBoards();
    const c =
      q.length >= 3
        ? photonSchools(q, null)
            .then((r) => {
              if (me === st.seq) {
                st.boardSchools = r.slice(0, 10);
                renderBoards();
              }
            })
            .catch(() => {})
        : null;
    const a = schoolFn('boards', { q })
      .then((r) => {
        if (me === st.seq) {
          st.boards = r.boards || [];
          renderBoards();
        }
      })
      .catch((e) => {
        if (me === st.seq) toast(msgOf(e), true, { title: 'School search' });
      });
    const b = osmBoardsNear(q)
      .then((r) => {
        if (me === st.seq) {
          st.osmBoards = r;
          renderBoards();
        }
      })
      .catch(() => {});
    Promise.allSettled([a, b, c]).then(() => {
      if (me === st.seq) {
        st.busyB = false;
        renderBoards();
      }
    });
  };
  const chosen = (box, html, clear) => {
    const el = $(box);
    el.hidden = !html;
    el.innerHTML = html ? `<span>${html}</span><button type="button" class="linkbtn">${clear}</button>` : '';
    if (html)
      el.querySelector('button').onclick = () => {
        if (box.endsWith('-bc')) resetBoard();
        else resetSchool();
      };
  };
  const resetBoard = () => {
    st.board = null;
    st.noBoard = false;
    st.school = null;
    bq.hidden = false;
    $(`#${id}-bh`).hidden = false;
    chosen(`#${id}-bc`, '');
    sq.value = '';
    st.sq = '';
    sq.placeholder = 'Search any school by name';
    sl.innerHTML = '';
    resetSchool();
    renderBoards();
    bq.focus();
    onPick?.(null);
  };
  const resetSchool = () => {
    st.school = null;
    sq.hidden = false;
    $(`#${id}-sh`).hidden = false;
    chosen(`#${id}-sc`, '');
    searchSchools();
    onPick?.(null);
  };
  const chooseBoard = async (k) => {
    st.seq++; // drop board searches still in flight (they only clear busyB for the latest search, so clear it here)
    st.busyB = false;
    if (k === 'none') {
      st.noBoard = true;
      st.board = null;
    } else {
      const b = st.all[Number(k)];
      if (!b) return;
      if (!b.key) {
        st.board = b; // already saved (just added with 'Add a new board'): nothing to look up
      } else {
        try {
          bl.innerHTML = '<li class="sp-wait">Checking that board…</li>';
          st.board = b.key.startsWith('osmop:')
            ? (await schoolFn('add_board', { name: b.name, place: b.place, country: b.country })).board
            : (await schoolFn('pick_board', { key: b.key })).board;
          if (st.board && st.board.lat == null && b.lat != null) {
            st.board.lat = b.lat;
            st.board.lon = b.lon;
          }
          if (st.board && !st.board.country_code && b.country_code) st.board.country_code = b.country_code;
        } catch (e) {
          toast(msgOf(e), true, { title: 'School board' });
          renderBoards();
          return;
        }
      }
    }
    bl.innerHTML = '';
    bq.hidden = true;
    $(`#${id}-bh`).hidden = true;
    chosen(
      `#${id}-bc`,
      st.noBoard
        ? '<b>No board</b> <span class="muted">· independent, private, college or university</span>'
        : `<b>${esc(st.board.name)}</b>${st.board.place || st.board.country ? ` <span class="muted">· ${esc([st.board.place, st.board.country].filter(Boolean).join(', '))}</span>` : ''}`,
      'Change',
    );
    sq.disabled = false;
    sq.placeholder = st.noBoard ? "Your school's name and city" : 'Type part of the name';
    sq.focus();
    searchSchools();
    if (st.board)
      importBoardSchools(st.board).then((n) => {
        if (n && st.board) searchSchools();
      });
  };
  const schoolItem = (s, i) => {
    const lc = s.leagues || 0;
    return `<li><button type="button" class="sp-opt" data-s="${i}"><b>${esc(s.name)}</b><span class="muted">${esc(schoolPlace(s) || '')}${s.country && !schoolPlace(s).includes(s.country) ? ' · ' + esc(s.country) : ''}</span>
      ${st.board ? (s.confirmed ? `<span class="tag ok">✓ ${esc(st.board.name)}</span>` : `<span class="tag">Not ${esc(st.board.name)}</span>`) : ''}${lc ? `<span class="tag">${lc} league${lc === 1 ? '' : 's'}</span>` : ''}${s.source === 'user' ? '<span class="tag">Added by a player</span>' : ''}</button></li>`;
  };
  const renderSchools = () => {
    if (st.school) return; // same for a chosen school
    const q = st.sq.trim();
    const known = new Set(st.schools.map((s) => s.source + ':' + s.source_key));
    const list = [
      ...st.schools.filter((s) =>
        sMatch(q, s.name, st.board ? '' : s.city, st.board ? '' : s.region, st.board ? '' : s.country),
      ),
      ...st.live.filter((s) => !known.has(s.source + ':' + s.source_key)),
    ];
    list.sort(
      (a, b) =>
        (b.leagues || 0) - (a.leagues || 0) ||
        Number(!!b.confirmed) - Number(!!a.confirmed) ||
        a.name.localeCompare(b.name),
    );
    st.list = list;
    const tooShort = q.length < 3 && !(st.board && !q);
    sl.innerHTML =
      (tooShort && q ? '<li class="sp-wait">Type at least 3 letters of your school\'s name.</li>' : '') +
      (tooShort && !q ? '' : st.busyS && !list.length ? '<li class="sp-wait">Searching…</li>' : '') +
      list.slice(0, 300).map(schoolItem).join('') +
      (list.length > 300
        ? `<li class="sp-wait">${list.length - 300} more. Type more of the name to narrow it down.</li>`
        : '') +
      (!st.busyS && !tooShort && !list.length
        ? `<li class="sp-none"><p>${q ? `Search yielded no results for “${esc(q)}”.` : 'No schools listed for this board yet.'} Would you like to add ${q ? 'it' : 'yours'} as a new school?</p><button type="button" class="btn small" data-adds>Add ${q ? `“${esc(q)}”` : 'my school'}</button></li>`
        : !st.busyS && list.length
          ? '<li class="sp-none"><button type="button" class="linkbtn" data-adds>Not listed? Add your school</button></li>'
          : '');
    for (const b of sl.querySelectorAll('[data-s]')) b.onclick = () => chooseSchool(st.list[Number(b.dataset.s)]);
    for (const b of sl.querySelectorAll('[data-adds]')) b.onclick = () => addSchoolDialog(q);
  };
  const searchSchools = () => {
    const q = st.sq.trim(),
      me = ++st.sseq;
    st.live = [];
    if (!st.board && q.length < 3) {
      st.schools = [];
      st.busyS = false;
      renderSchools();
      return;
    }
    if (st.board && q && q.length < 3) {
      st.busyS = false;
      renderSchools();
      return;
    }
    st.busyS = true;
    renderSchools();
    const tasks = [];
    // schools already in PeerShares (with league counts), and a background sync of the board's Wikidata list
    tasks.push(
      schoolFn('schools', { board_id: st.board?.id || null, q: st.board ? '' : q })
        .then(async (r) => {
          const ids = (r.schools || []).map((s) => s.id).filter(Boolean);
          let keys = {};
          for (let i = 0; i < ids.length; i += 150) {
            const { data } = await sb
              .from('schools')
              .select('id,source,source_key')
              .in('id', ids.slice(i, i + 150));
            for (const x of data || []) keys[x.id] = x;
          }
          if (me !== st.sseq) return;
          st.schools = (r.schools || []).map((s) => ({
            ...s,
            source_key: keys[s.id]?.source_key,
            source: keys[s.id]?.source || s.source,
          }));
          renderSchools();
          if (r.syncing)
            setTimeout(() => {
              if (me === st.sseq && st.board) searchSchools();
            }, 9000);
        })
        .catch((e) => {
          if (me === st.sseq) toast(msgOf(e), true, { title: 'School search' });
        }),
    );
    if (q.length >= 3)
      tasks.push(
        photonSchools(q, st.board ? { ...st.board, biasOnly: true } : null)
          .then((r) => {
            if (me === st.sseq) {
              st.live = r.map((x) => ({ ...x, confirmed: false }));
              renderSchools();
            }
          })
          .catch(() => {}),
      );
    Promise.allSettled(tasks).then(() => {
      if (me === st.sseq) {
        st.busyS = false;
        renderSchools();
      }
    });
  };
  const chooseSchool = async (s) => {
    if (!s) return;
    st.sseq++; // drop school searches still in flight
    st.busyS = false;
    sl.innerHTML = '<li class="sp-wait">Checking that school…</li>';
    try {
      const { school } = await schoolFn('pick_school', {
        key: s.id ? 'db:' + s.id : s.key,
        board_id: st.board && s.confirmed ? st.board.id : null,
        hint: {
          city: s.city,
          region: s.region,
          country: s.country,
          country_code: s.country_code,
          lat: s.lat,
          lon: s.lon,
        },
      });
      st.school = school;
    } catch (e) {
      toast(msgOf(e), true, { title: 'School' });
      renderSchools();
      return;
    }
    sl.innerHTML = '';
    sq.hidden = true;
    $(`#${id}-sh`).hidden = true;
    chosen(
      `#${id}-sc`,
      `<b>${esc(st.school.name)}</b> <span class="muted">· ${esc(schoolPlace(st.school))}</span>`,
      'Change',
    );
    await syncBoardTo(st.school);
    onPick?.(st.school, st.board);
  };
  // the board box always shows the chosen school's own board, or is cleared when the school isn't part of one
  const syncBoardTo = async (school) => {
    if (school.board_id && st.board?.id === school.board_id) return;
    let b = null;
    if (school.board_id) {
      const { data } = await sb.from('school_boards').select('*').eq('id', school.board_id).maybeSingle();
      b = data;
    }
    const had = st.board;
    st.board = b;
    st.noBoard = !b;
    bl.innerHTML = '';
    if (b) {
      bq.hidden = true;
      $(`#${id}-bh`).hidden = true;
      chosen(
        `#${id}-bc`,
        `<b>${esc(b.name)}</b>${b.place || b.country ? ` <span class="muted">· ${esc([b.place, b.country].filter(Boolean).join(', '))}</span>` : ''}`,
        'Change',
      );
    } else {
      bq.hidden = false;
      bq.value = '';
      st.bq = '';
      $(`#${id}-bh`).hidden = false;
      chosen(`#${id}-bc`, '');
      $(`#${id}-bh`).textContent = had
        ? `${school.name} isn't part of ${had.name}, so the board was cleared.`
        : "This school isn't listed under a board.";
    }
  };
  const addBoardDialog = (q) => {
    dialog({
      title: 'Add a school board',
      ok: 'Add board',
      body: `<p>Nothing in Wikidata or OpenStreetMap matched. Add your board so you and your classmates can find it.</p>
      <label for="abN">Board's full name</label><input type="text" id="abN" maxlength="160" value="${esc(q)}" placeholder="Calgary Board of Education">
      <label for="abP">City or region</label><input type="text" id="abP" maxlength="120" placeholder="Calgary, Alberta">
      <label for="abC">Country</label><input type="text" id="abC" maxlength="80" placeholder="Canada">
      <p class="hint">Use the official name. You can add 3 boards a day.</p>`,
      onOk: async () => {
        const { board } = await schoolFn('add_board', {
          name: $('#abN').value,
          place: $('#abP').value,
          country: $('#abC').value,
        });
        st.all = [board];
        setTimeout(() => chooseBoard('0'), 50);
      },
    });
  };
  const addSchoolDialog = (q) => {
    dialog({
      title: 'Add your school',
      ok: 'Add school',
      body: `<p>Add it once and everyone from your school can find it.</p>
      <label for="asN">School's full name</label><input type="text" id="asN" maxlength="160" value="${esc(q)}" placeholder="Sir Winston Churchill High School">
      <label for="asCi">City</label><input type="text" id="asCi" maxlength="80" value="${esc(st.board?.place?.split(',')[0] || '')}">
      <label for="asR">Province or state (optional)</label><input type="text" id="asR" maxlength="80">
      <label for="asCo">Country</label><input type="text" id="asCo" maxlength="80" value="${esc(st.board?.country || '')}">
      <p class="hint">Use the official name, with "School", "High", "Secondary", "College" or similar in it. You can add 3 schools a day.</p>`,
      onOk: async () => {
        const { school } = await schoolFn('add_school', {
          board_id: st.board?.id || null,
          name: $('#asN').value,
          city: $('#asCi').value,
          region: $('#asR').value,
          country: $('#asCo').value,
        });
        st.school = school;
        sl.innerHTML = '';
        sq.hidden = true;
        $(`#${id}-sh`).hidden = true;
        chosen(
          `#${id}-sc`,
          `<b>${esc(school.name)}</b> <span class="muted">· ${esc(schoolPlace(school))}</span>`,
          'Change',
        );
        onPick?.(school, st.board);
      },
    });
  };
  bq.addEventListener('input', () => {
    st.bq = bq.value;
    clearTimeout(bt);
    bt = setTimeout(searchBoards, 380);
  });
  sq.addEventListener('input', () => {
    st.sq = sq.value;
    clearTimeout(stt);
    stt = setTimeout(searchSchools, 320);
  });
  renderBoards();
  return st;
}

/* ---- leagues of one school, biggest first ---- */
const leaguePresetName = (l) => PRESETS[presetOf(rulesOf(l))]?.name || 'Custom rules';
function schoolLeaguesHTML(list, school) {
  return `<ul class="list sl-list">${list
    .map((l) => {
      const full = !noLimit(l.max_players) && l.members >= l.max_players;
      const btn = l.joined
        ? `<button type="button" class="btn small" data-open-l="${esc(l.id)}">Open</button>`
        : l.requested
          ? '<button type="button" class="btn small" disabled>Requested</button>'
          : full
            ? '<button type="button" class="btn small" disabled>Full</button>'
            : `<button type="button" class="btn small primary" data-join-l="${esc(l.id)}">${l.is_public ? 'Join' : 'Join with code'}</button>`;
      return `<li><span class="grow">${lg(l)} <span class="tag">${l.is_public ? 'Public' : 'Private'}</span>${l.needs_password ? '<span class="tag">Password</span>' : ''}${l.require_approval ? '<span class="tag">Approval</span>' : ''}
      <br><span class="muted" style="font-size:0.8125rem">${playersText(l.members, l.max_players)} · ${esc(leaguePresetName(l))}${l.commissioner ? ` · run by ${esc(l.commissioner)}` : ''}</span></span>${btn}</li>`;
    })
    .join('')}</ul>`;
}
async function joinFromList(l, onDone) {
  const pw = !!l.needs_password;
  joinDialog(
    l.is_public ? `Join ${l.name}` : `Join ${l.name} with its invite code`,
    l.is_public
      ? `You'll start with ${money(l.start_cash)} cash and 20 founder shares.`
      : 'This league is private. Ask a member for its 6-character invite code.',
    (a, x) => joinRpc(l.is_public ? null : x.code, l.is_public ? l.id : null, a, x.pw),
    { pw, code: !l.is_public, onDone },
  );
}
const joinRpc = (code, id, a, pw) =>
  pw
    ? sb.rpc('join_league_pw', {
        p_code: code || null,
        p_league_id: id || null,
        p_display_name: a.p_display_name,
        p_ticker: a.p_ticker,
        p_player_hue: a.p_player_hue,
        p_icon: a.p_icon,
        p_motto: a.p_motto,
        p_password: pw,
      })
    : sb.rpc('join_league', {
        p_code: code || null,
        p_league_id: id || null,
        p_display_name: a.p_display_name,
        p_ticker: a.p_ticker,
        p_player_hue: a.p_player_hue,
        p_icon: a.p_icon,
        p_motto: a.p_motto,
      });

/* ---- start a league for a school (never Chaos) ---- */
function createSchoolLeague(school) {
  dialog({
    title: `Start a league for ${school.name}`,
    ok: 'Next: set up your stock',
    body: `<label for="csN">League name</label><input type="text" id="csN" maxlength="40" placeholder="${esc(school.name.split(/\s+/).slice(0, 3).join(' ').slice(0, 30))} League">
      <label for="csD">Description (optional)</label><input type="text" id="csD" maxlength="140" placeholder="Our school's market">
      <label for="csR">House rules</label><select id="csR"><option value="fair">Fair play: ${esc(PRESETS.fair.blurb)}</option><option value="strict">Strict: ${esc(PRESETS.strict.blurb)}</option></select>
      <p class="hint">School leagues can be Fair play or Strict, never Chaos.</p>
      <label for="csC">Starting cash (P$)</label><input type="number" id="csC" min="1000" max="1000000" step="1000" value="10000" inputmode="numeric">
      <label class="toggle"><input type="checkbox" id="csP"> Public: anyone can find and join it under All leagues</label>
      <p class="hint">No player limit, and no join password. You can set either one later in League settings.</p>`,
    onOk: async () => {
      const name = $('#csN').value.trim(),
        cash = Number($('#csC').value),
        pre = $('#csR').value;
      if (name.length < 2) throw new Error('Give your league a name.');
      if (!(cash >= 1000 && cash <= 1000000) || cash !== Math.round(cash))
        throw new Error('Starting cash must be a whole number from P$1,000 to P$1,000,000.');
      if (pre === 'chaos')
        riskGate('newchaos:' + name, [
          'Chaos allows leveraged funds up to 999999× (including ETFs on player stocks), unlimited bear positions, and no caps on filings, price moves or position size.',
        ]);
      const L = {
        p_name: name,
        p_description: $('#csD').value.trim() || null,
        p_hue: Number(HUES[Math.floor(Math.random() * HUES.length)]),
        p_is_public: $('#csP').checked,
        p_start_cash: cash,
        p_require_screenshot: false,
      };
      setTimeout(
        () =>
          joinDialog(
            'Your stock in ' + name,
            `You'll run ${esc(name)} as its commissioner and start with ${money(cash)} cash.`,
            async (a) => {
              const r = await sb.rpc('create_league', {
                ...L,
                p_display_name: a.p_display_name,
                p_ticker: a.p_ticker,
                p_player_hue: a.p_player_hue,
                p_icon: a.p_icon,
                p_motto: a.p_motto,
              });
              if (r.error) return r;
              if (pre !== 'fair') {
                const x = await sb.rpc(
                  'set_league_rules',
                  rulesArgs(r.data.league_id, { ...PRESETS[pre], max_players: UNLIMITED }),
                );
                if (x.error) toast(`League made, but the rules didn't save: ${msgOf(x.error)}`, true);
              }
              const s = await sb.rpc('set_league_school', { p_league: r.data.league_id, p_school: school.id });
              if (s.error) toast(`League made, but it isn't linked to the school yet: ${msgOf(s.error)}`, true);
              return r;
            },
            { onDone: () => tour.queue() },
          ),
        80,
      );
    },
  });
}

/* ---- ONBOARDING (new accounts): find your school ---- */
const onbKey = () => 'ps-onb:' + S.uid;
const needsOnboarding = () =>
  !!S.uid &&
  !S.account?.school &&
  !store.get(onbKey()) &&
  !(S.mine || []).length &&
  !(typeof H !== 'undefined' && H.on);
function viewSchool() {
  const cur = S.account?.school,
    inv = store.get('ps-invite'),
    ui = (S.ui.onb ||= {});
  return `<div class="onb">
   <div class="head">${
     cur && !ui.change
       ? `<h1>Your school</h1><p>Leagues at your school, biggest first. Join one, or start your own.</p>`
       : `<p class="note">step one</p><h1>Find your school</h1><p>PeerShares works best with classmates. Search your school board, or go straight to your school's name. Public, private, independent, college or university all work, and we'll show the leagues already running there.</p>`
   }</div>
   ${inv ? `<div class="panel onb-inv"><b>You have an invite code: ${esc(inv)}</b><p class="hint" style="margin:4px 0 10px">Joining a friend's league? You can do that right away.</p><a class="btn small primary" href="#leagues" data-onb-done>Use invite code ${esc(inv)}</a></div>` : ''}
   ${
     cur && !ui.change
       ? `<div class="panel"><p style="margin:0">${schoolLine(cur)}${cur.board ? `<br><span class="muted" style="font-size:0.875rem">${esc(cur.board.name)}</span>` : ''}</p>
       <div class="set-row"><button type="button" class="btn small" id="onbChange">Change school</button><button type="button" class="btn small ghost" id="onbLeave">I'm not affiliated with any school</button></div></div>
       <section class="block" id="onbLeagues"><p class="muted">Loading leagues…</p></section>`
       : `<div class="panel">${pickerHTML('onb')}</div>
       <div class="onb-alt panel"><h2>Not at a school?</h2><p class="hint" style="margin-top:0">Homeschooled, graduated, or just here to play? Skip this and pick from the public leagues instead.</p>
         <button type="button" class="btn" id="onbUnaff">I'm unaffiliated with any institution</button></div>`
   }
  </div>`;
}
async function bindSchool() {
  const ui = (S.ui.onb ||= {}),
    cur = S.account?.school;
  for (const a of document.querySelectorAll('[data-onb-done]'))
    a.addEventListener('click', () => store.set(onbKey(), 'invite'));
  const unaff = async () => {
    store.set(onbKey(), 'unaffiliated');
    if (S.account?.school) {
      const { error } = await sb.rpc('set_my_school', { p_school: null });
      if (error) return toast(msgOf(error), true);
      S.account = { ...S.account, school: null };
    }
    tour.queue();
    ui.change = false;
    toast('Showing public leagues, biggest first.', false, { title: 'No school', scrawl: 'free agent.' });
    location.hash = '#leagues';
  };
  $('#onbUnaff')?.addEventListener('click', unaff);
  $('#onbLeave')?.addEventListener('click', unaff);
  $('#onbChange')?.addEventListener('click', () => {
    ui.change = true;
    renderView();
  });
  if (!cur || ui.change) {
    bindPicker('onb', async (school) => {
      if (!school) return;
      const { data, error } = await sb.rpc('set_my_school', { p_school: school.id });
      if (error) return toast(msgOf(error), true);
      S.account = { ...S.account, school: data };
      store.set(onbKey(), 'school');
      ui.change = false;
      tour.queue();
      if (location.hash !== '#school') location.hash = '#school';
      else renderView();
      window.scrollTo(0, 0);
    });
    return;
  }
  const box = $('#onbLeagues');
  if (!box) return;
  const { data, error } = await sb.rpc('school_leagues', { p_school: cur.id });
  if (!$('#onbLeagues')) return;
  if (error) {
    box.innerHTML = `<p class="err">${esc(msgOf(error))}</p>`;
    return;
  }
  const list = data || [];
  box.innerHTML = list.length
    ? `<h2>Leagues at ${esc(cur.name)}</h2><p class="hint" style="margin-top:-6px">Biggest first, so you land in the one your classmates are actually in.</p>${schoolLeaguesHTML(list, cur)}
       <div class="panel onb-more"><p style="margin:0"><b>None of these look right?</b> If someone started a fake or unofficial league, start the real one. A school can have as many leagues as it likes.</p>
       <div class="set-row"><button type="button" class="btn" id="onbNew">Start another league for ${esc(cur.name)}</button><span class="hint" style="align-self:center">or press <kbd>N</kbd></span></div></div>`
    : `<div class="panel onb-first"><p class="note lg">you're first!</p><h2>You are the first person from ${esc(cur.name)}. Would you like to create a league?</h2>
       <p class="hint">Your classmates will see it here when they pick your school.</p>
       <div class="set-row"><button type="button" class="btn primary" id="onbNew">Create a league for ${esc(cur.name)}</button><a class="btn ghost" href="#leagues">Browse public leagues instead</a><span class="hint" style="align-self:center">or press <kbd>N</kbd></span></div></div>`;
  box.insertAdjacentHTML(
    'beforeend',
    `<form class="panel onb-code" id="onbCode" novalidate><h2>Have an invite code?</h2><div style="display:flex;gap:8px"><input type="text" id="onbCodeIn" maxlength="6" autocapitalize="characters" spellcheck="false" placeholder="ABC234" value="${esc(store.get('ps-invite') || '')}"><button class="btn primary">Join</button></div><p class="err" id="onbCodeErr" role="alert"></p></form>`,
  );
  $('#onbNew')?.addEventListener('click', () => createSchoolLeague(cur));
  for (const b of box.querySelectorAll('[data-join-l]'))
    b.onclick = () =>
      joinFromList(
        list.find((l) => l.id === b.dataset.joinL),
        () => tour.queue(),
      );
  for (const b of box.querySelectorAll('[data-open-l]'))
    b.onclick = () => {
      location.hash = '#market';
      switchLeague(b.dataset.openL);
    };
  const ci = $('#onbCodeIn');
  ci.addEventListener('input', (e) => {
    e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  });
  $('#onbCode').addEventListener('submit', (e) => {
    e.preventDefault();
    const code = ci.value.trim();
    if (!/^[A-Z0-9]{6}$/.test(code)) return ($('#onbCodeErr').textContent = 'Invite codes are 6 letters and numbers.');
    joinDialog('Join with code ' + code, 'Set up your stock for this league.', (a, x) => joinRpc(code, null, a, x.pw), {
      onDone: () => tour.queue(),
    });
  });
}
document.addEventListener('keydown', (e) => {
  if (e.key !== 'n' && e.key !== 'N') return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (route() !== 'school' || $('#dlg').open || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || ''))
    return;
  const b = $('#onbNew');
  if (b) {
    e.preventDefault();
    b.click();
  }
});

/* ---- League settings: school link, join password, player limit ---- */
S.staffOf = {};
async function checkStaff(lid) {
  if (!lid || lid in S.staffOf) return S.staffOf[lid];
  S.staffOf[lid] = false;
  const { data } = await sb.rpc('league_staff_list', { p_league: lid });
  S.staffOf[lid] = Array.isArray(data) && data.some((x) => x.user_id === S.uid);
  return S.staffOf[lid];
}
S.schoolCache = {};
async function schoolOf(id) {
  if (!id) return null;
  if (S.schoolCache[id]) return S.schoolCache[id];
  const { data } = await sb.from('schools').select('id,name,city,region,country,board_id').eq('id', id).maybeSingle();
  if (data) S.schoolCache[id] = data;
  return data;
}
function playersPanelHTML(L) {
  const max = rulesOf(L).max_players,
    off = noLimit(max);
  return `<section class="panel"><h2>Players</h2><p class="hint" style="margin-top:0">${S.players.length} in the league now. ${off ? 'No limit, the default for every league.' : `Holds up to ${max}.`} The owner and co-owners can change this.</p>
    <label class="toggle"><input type="checkbox" id="lsNoLimit" ${off ? 'checked' : ''}> No player limit</label>
    <div id="lsMaxBox" ${off ? 'hidden' : ''}><label for="lsMax">Max players</label><input type="number" id="lsMax" min="1" max="999999" step="1" value="${off ? Math.max(40, S.players.length) : max}" inputmode="numeric">
    <p class="hint">Set it below the current count and nobody is removed, but nobody new can join until there's room.</p></div>
    <button class="btn primary" id="lsMaxSave" style="margin-top:10px">Save player limit</button></section>`;
}
function schoolPanelsHTML(L) {
  const chaos = regPreset(L) === 'chaos';
  return `<section class="panel" id="lsSchool"><h2>School</h2>
     <p class="hint" style="margin-top:0" id="lsSchoolNow">${L.school_id ? 'Loading…' : 'Not linked to a school. Link one so classmates find this league when they pick their school.'}</p>
     ${
       chaos
         ? `<p class="hint"><b>Chaos leagues can't be linked to a school.</b> Switch the house rules to Fair play or Strict first.</p>${L.school_id ? '<div class="set-row"><button type="button" class="btn sell" id="lsUnlink">Unaffiliate from school</button></div>' : ''}`
         : `<div class="ls-school">${pickerHTML('ls')}<div class="ls-acts"><button type="button" class="btn primary" id="lsLink" disabled>${L.school_id ? 'Switch to this school' : 'Link this school'}</button>${L.school_id ? '<button type="button" class="btn sell" id="lsUnlink">Unaffiliate</button>' : ''}</div></div>
          <p class="hint">School leagues always stay Fair play or Strict, never Chaos.</p>`
     }</section>
   <section class="panel"><h2>Join password</h2>
     <p class="hint" style="margin-top:0">Off by default in every game mode. When it's on, anyone joining (from search, a school list or an invite code) has to type the password.</p>
     <label class="toggle" style="align-items:flex-start"><input type="checkbox" id="lsPw" ${L.password_on ? 'checked' : ''}><span><b>Require a password to join</b></span></label>
     <div id="lsPwBox" ${L.password_on ? '' : 'hidden'}>
       <label for="lsPwNew">${L.password_on ? 'New password' : 'Password'}</label><input type="password" id="lsPwNew" maxlength="64" autocomplete="new-password" placeholder="${L.password_on ? 'Leave blank to keep the current one' : '4 to 64 characters'}">
       <label class="toggle" style="align-items:flex-start"><input type="checkbox" id="lsPwOut" ${L.password_outsiders_only ? 'checked' : ''} ${L.school_id ? '' : 'disabled'}><span><b>Set a password ONLY for users unaffiliated with my institution</b><br><span class="muted" style="font-weight:500">${L.school_id ? "Players whose school is this league's school join without it. Off by default." : 'Link a school first to use this.'}</span></span></label>
     </div>
     <button class="btn primary" id="lsPwSave" style="margin-top:10px">Save join password</button></section>`;
}
function bindSchoolPanels(L) {
  if (L.school_id)
    schoolOf(L.school_id).then((s) => {
      const el = $('#lsSchoolNow');
      if (el)
        el.innerHTML = s
          ? `Linked to <b>${esc(s.name)}</b>${schoolPlace(s) ? ` · ${esc(schoolPlace(s))}` : ''}.`
          : 'Linked to a school.';
    });
  let pick = null;
  if ($('#sp-ls'))
    bindPicker('ls', (s) => {
      pick = s;
      const b = $('#lsLink');
      if (b) b.disabled = !s || s.id === L.school_id;
    });
  const lk = $('#lsLink');
  if (lk)
    lk.onclick = async () => {
      if (!pick) return;
      const { error } = await busy(lk, 'Linking…', () =>
        sb.rpc('set_league_school', { p_league: L.id, p_school: pick.id }),
      );
      if (error) return toast(msgOf(error), true);
      toast(`Linked to ${pick.name}. Classmates will see it when they pick your school.`, false, {
        title: 'School linked',
        scrawl: 'school spirit.',
      });
      await loadAll();
      render();
    };
  const ul = $('#lsUnlink');
  if (ul)
    ul.onclick = () =>
      dialog({
        title: 'Unaffiliate from the school?',
        ok: 'Unaffiliate',
        okClass: 'sell',
        body: `<p>This league stops showing up when people pick the school. Nobody is removed${L.password_outsiders_only ? ', and the "only for other schools" password setting switches to everyone' : ''}.</p>`,
        onOk: async () => {
          const { error } = await sb.rpc('set_league_school', { p_league: L.id, p_school: null });
          if (error) throw error;
          if (L.password_outsiders_only) {
            await sb.rpc('set_league_password', {
              p_league: L.id,
              p_on: L.password_on,
              p_password: null,
              p_outsiders_only: false,
            });
          }
          toast('No longer linked to a school');
          await loadAll();
          render();
        },
      });
  const pw = $('#lsPw');
  if (pw)
    pw.onchange = () => {
      $('#lsPwBox').hidden = !pw.checked;
    };
  const ps = $('#lsPwSave');
  if (ps)
    ps.onclick = async () => {
      const on = pw.checked,
        val = $('#lsPwNew').value,
        out = !!$('#lsPwOut')?.checked && on;
      if (on && !L.password_on && val.length < 4) return toast('Passwords are 4 to 64 characters.', true);
      const { data, error } = await busy(ps, 'Saving…', () =>
        sb.rpc('set_league_password', { p_league: L.id, p_on: on, p_password: val || null, p_outsiders_only: out }),
      );
      if (error) return toast(msgOf(error), true);
      $('#lsPwNew').value = '';
      toast(
        data?.changed
          ? on
            ? out
              ? 'Only players from other schools need the password now.'
              : 'New players need the password to join.'
            : 'No password needed to join.'
          : 'Nothing changed.',
      );
      await loadAll();
      render();
    };
  bindPlayersPanel(L);
}
function bindPlayersPanel(L) {
  const nl = $('#lsNoLimit');
  if (!nl) return;
  nl.onchange = () => {
    $('#lsMaxBox').hidden = nl.checked;
  };
  const b = $('#lsMaxSave');
  b.onclick = async () => {
    const v = nl.checked ? UNLIMITED : Math.floor(Number($('#lsMax').value));
    if (!nl.checked && !(v >= 1 && v < UNLIMITED))
      return toast('Max players must be a whole number of at least 1.', true);
    const { data, error } = await busy(b, 'Saving…', () => sb.rpc('set_max_players', { p_league: L.id, p_max: v }));
    if (error) return toast(msgOf(error), true);
    toast(data?.changed ? (noLimit(v) ? 'No player limit.' : `Up to ${v} players.`) : 'Nothing changed.');
    await loadAll();
    render();
  };
}
