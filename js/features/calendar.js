/* ---------- EARNINGS CALENDAR ----------
   Players mark upcoming tests and assignments ahead of time; they show on the market page (next 2 weeks) and on each
   stock's page, like earnings dates, so traders can get in position before a "report".
   Data: S.cal, from the database function league_calendar (supabase/earnings_calendar.sql), loaded with the league
   (leagueExtras in js/data.js). S.calOn is false until that function exists, and then nothing here is drawn.
   Dates are Edmonton calendar days ('YYYY-MM-DD'), the same days the database checks against.
   A player's class and the name of the test show only if they chose to show them; raw marks are never involved. */
const calToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Edmonton' });
const calShift = (d, n) => {
  const t = new Date(d + 'T12:00:00Z');
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
function calDayLabel(d) {
  const t = calToday();
  if (d === t) return 'Today';
  if (d === calShift(t, 1)) return 'Tomorrow';
  if (d === calShift(t, -1)) return 'Yesterday';
  return new Date(d + 'T12:00:00Z').toLocaleDateString('en-CA', { weekday: 'long', timeZone: 'UTC' });
}
const calShort = (d) =>
  new Date(d + 'T12:00:00Z').toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const calOf = (playerId) => (S.cal || []).filter((e) => !playerId || e.player_id === playerId);

// one date: what it is (type, and class + name when shown), and for your own a note on who can see the class
function calWhat(e) {
  const bits = [esc(KIND[e.kind] || e.kind)];
  if (e.subject) bits.push(esc(e.subject));
  if (e.title) bits.push(`<span class="muted">${esc(e.title)}</span>`);
  return bits.join(' · ');
}
function calLi(e, { who = true, del = false } = {}) {
  const p = S.byId[e.player_id];
  return `<li class="cal-item">${who ? (p ? `<a href="#stock-${esc(p.ticker)}" class="cal-tk">${tk(p)}</a>` : '') : `<span class="cal-when">${esc(calDayLabel(e.due_on))}<small>${esc(calShort(e.due_on))}</small></span>`}
    <span class="grow">${calWhat(e)}${e.mine && !e.show_subject ? '<span class="cal-note">Others see only the type and date</span>' : ''}</span>
    ${del && e.mine ? `<button type="button" class="btn small ghost" data-cal-del="${Number(e.id)}" aria-label="Remove ${esc(KIND[e.kind] || e.kind)} on ${esc(calShort(e.due_on))}">Remove</button>` : ''}</li>`;
}

// market page: the next two weeks, day by day
function calendarHTML() {
  if (!S.calOn || !S.me) return '';
  const t = calToday(),
    end = calShift(t, 13),
    soon = calOf().filter((e) => e.due_on >= t && e.due_on <= end),
    days = [...new Set(soon.map((e) => e.due_on))];
  const add = `<a href="#stock-${esc(S.me.ticker)}">Add your own</a> on your stock page.`;
  return `<section class="block cal-block"><h2>Earnings calendar <span class="muted" style="font-weight:500">· next 2 weeks</span></h2>${
    days.length
      ? `<ol class="cal-days">${days
          .map(
            (d) =>
              `<li class="cal-day"><h3 class="cal-date">${esc(calDayLabel(d))}<small>${esc(calShort(d))}</small></h3><ul class="list">${soon
                .filter((e) => e.due_on === d)
                .map((e) => calLi(e))
                .join('')}</ul></li>`,
          )
          .join('')}</ol>
    <p class="hint">Players mark their upcoming tests and assignments. A report can move a price, so traders can get in position early. ${add}</p>`
      : `<p class="muted">Nothing on the calendar yet. When players mark an upcoming test or assignment, it shows here so traders can get ready. ${add}</p>`
  }</section>`;
}

// stock page: this player's upcoming dates; on your own stock, add and remove them
function stockCalendarHTML(p) {
  if (!S.calOn) return '';
  const mine = p.id === S.me?.id,
    t = calToday(),
    list = calOf(p.id).filter((e) => e.due_on >= t);
  return `<section class="block cal-block"><h2>Upcoming reports</h2>${
    list.length
      ? `<ul class="list">${list.map((e) => calLi(e, { who: false, del: mine })).join('')}</ul>`
      : `<p class="muted">${mine ? 'Mark your next test or assignment so your investors know a report is coming.' : `${esc(p.display_name)} hasn't marked any upcoming tests or assignments.`}</p>`
  }${mine && !H.on ? '<button type="button" class="btn small primary" data-cal-add style="margin-top:10px">Add a date</button>' : ''}</section>`;
}

function calAddDialog() {
  const subs = mySubjects();
  if (!subs.length) {
    dialog({
      title: 'Add your classes first',
      body: '<p>Dates go under one of your classes. Tap your ticker at the top, then My subjects.</p>',
      cancel: 'OK',
    });
    return;
  }
  const t = calToday(),
    hides = (S.me?.hidden || []).includes('subjects');
  dialog({
    title: 'Add an upcoming report',
    ok: 'Add to calendar',
    body: `<p class="hint" style="margin-top:0">Everyone in your leagues sees the date and the type. Your mark stays private, as always.</p>
      <label for="calSub">Class</label><select id="calSub">${subs.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('')}</select>
      <label for="calKind">Type</label><select id="calKind">${Object.keys(KIND)
        .map((k) => `<option value="${k}" ${k === 'test' ? 'selected' : ''}>${KIND[k]}</option>`)
        .join('')}</select>
      <label for="calDue">Date</label><input type="date" id="calDue" min="${t}" max="${calShift(t, 120)}" value="${calShift(t, 7)}">
      <label for="calTitle">Name <span class="muted">(optional)</span></label><input type="text" id="calTitle" maxlength="60" placeholder="Unit 3 test">
      <label class="cal-check"><input type="checkbox" id="calShow" ${hides ? '' : 'checked'}> Show the class and name to other players</label>
      ${hides ? '<p class="hint">You hide your classes, so this starts off. Others will see only the type and date.</p>' : ''}`,
    onOk: async () => {
      const due = $('#calDue').value;
      if (!due) throw new Error('Pick a date.');
      const { error } = await sb.rpc('add_earnings_date', {
        p_subject: $('#calSub').value,
        p_kind: $('#calKind').value,
        p_due: due,
        p_title: $('#calTitle').value.trim() || null,
        p_show_subject: $('#calShow').checked,
      });
      if (error) throw error;
      toast(`${KIND[$('#calKind').value]} on ${calShort(due)} is on the calendar`, false, {
        title: 'Calendar',
        scrawl: 'heads up!',
      });
      await loadAll();
      render();
    },
  });
}

document.addEventListener('click', async (e) => {
  const add = e.target.closest?.('[data-cal-add]'),
    del = e.target.closest?.('[data-cal-del]');
  if (add) calAddDialog();
  if (!del) return;
  const { error } = await busy(del, 'Removing…', () =>
    sb.rpc('remove_earnings_date', { p_id: Number(del.dataset.calDel) }),
  );
  if (error) return toast(msgOf(error), true);
  toast('Taken off the calendar', false, { title: 'Calendar' });
  await loadAll();
  render();
});
