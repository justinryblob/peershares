-- More detailed push notifications: new assignments in your classes, and big moves in stocks you own.
-- NOT APPLIED YET. Needs supabase/push_notifications.sql first. Run once in the Supabase SQL editor. It's one
-- transaction, and safe to run again. To bundle several of these into one notification, also redeploy
-- supabase/functions/push (without that they still arrive, one each).
--
-- Two new kinds, only to devices where the player switched notifications on, with the same quiet hours as the rest:
--   asg   someone in your league put a new assignment on the board in a class you take (not one you made yourself)
--   move  a stock you own rose or fell a lot (see below)
-- Like the others, these never contain a mark or the name of a class: the assignment's class and name stay off the lock
-- screen, and a move never says why the price moved.
--
-- What counts as a big move, and what is noise:
--   * Every 10 minutes each holding is compared with a reference price (when you first held it, or the last time you
--     were told about it). The reference rolls forward after 24 hours without a big move, so slow drift never counts.
--   * Big means at least 8%, or twice the league's market-noise setting if that's larger, up or down.
--   * The price has to have actually moved that far, AND that far once market noise (event 'noise') and dividends
--     are taken out. Noise alone, a dividend going ex, or trading pressure that has already faded never qualifies.
--   * A notice still waiting to go out (during school, or at night) is kept up to date: if the price comes back before
--     it's sent, it's dropped, so a spike that reversed is never reported.

begin;

do $chk$ begin
  if to_regclass('private.push_queue') is null then
    raise exception 'Run supabase/push_notifications.sql first.'; end if;
end $chk$;

-- ---------- the two new kinds ----------
alter table private.push_queue drop constraint if exists push_queue_kind_check;
alter table private.push_queue add constraint push_queue_kind_check
  check (kind in ('limit', 'soon', 'join', 'approved', 'asg', 'move'));

-- ---------- new assignment in one of your classes ----------
-- The person who made it is the one logged in (auth.uid()) and isn't told about their own.
create or replace function private.push_on_assignment()
returns trigger language plpgsql security definer set search_path = '' as $function$
declare v_days integer := ceil(extract(epoch from (new.closes_at - now())) / 86400);
  v_what text := case new.kind when 'quiz' then 'a quiz' when 'test' then 'a test' when 'exam' then 'an exam'
                   else 'an assignment' end;
begin
  perform private.push_add(pl.user_id, 'asg', 'New assignment on the board',
      format('Someone in %s posted %s in one of your classes.%s', lg.name, v_what,
        case when v_days >= 1 then format(' You have %s day%s to file your mark.', v_days,
          case when v_days = 1 then '' else 's' end) else '' end),
      new.league_id, '#file', 'asg:' || new.id || ':' || pl.user_id,
      greatest(now() + interval '1 hour', coalesce(new.closes_at, now() + interval '5 days')))
    from public.players pl join public.leagues lg on lg.id = pl.league_id
   where pl.league_id = new.league_id and pl.user_id is distinct from auth.uid()
     and exists (select 1 from public.account_subjects s
                  where s.user_id = pl.user_id and lower(trim(s.subject)) = lower(trim(new.subject)));
  return null;
exception when others then return null;
end $function$;
drop trigger if exists assignments_push on public.assignments;
create trigger assignments_push after insert on public.assignments
  for each row execute function private.push_on_assignment();

-- an assignment deleted before the notice went out: don't send it
create or replace function private.push_on_assignment_gone()
returns trigger language plpgsql security definer set search_path = '' as $function$
begin
  delete from private.push_queue where kind = 'asg' and claimed_at is null and dedupe like 'asg:' || old.id || ':%';
  return null;
exception when others then return null;
end $function$;
drop trigger if exists assignments_push_gone on public.assignments;
create trigger assignments_push_gone after delete on public.assignments
  for each row execute function private.push_on_assignment_gone();

-- ---------- big moves in stocks you own ----------
-- one row per player with notifications on and a stock they hold
create table if not exists private.push_px (
  user_id uuid not null references auth.users (id) on delete cascade,
  stock_id uuid not null,
  ref_price numeric not null, -- big moves are measured from here
  ref_at timestamptz not null,
  from_price numeric, -- while a notice is waiting to go out: where its move started
  from_at timestamptz,
  dedupe text, -- that notice
  primary key (user_id, stock_id)
);
alter table private.push_px enable row level security;
revoke all on private.push_px from public, anon, authenticated;

-- the title and body of a move notice
create or replace function private.push_move_text(p_ticker text, p_name text, p_league text, p_shares numeric,
  p_from numeric, p_from_at timestamptz, p_now numeric)
returns text[] language sql stable set search_path = '' as $function$
  select array[
    format('%s %s %s%%', p_ticker, case when p_now >= p_from then '▲ up' else '▼ down' end,
      to_char(abs(p_now / p_from - 1) * 100, 'FM999,990.0')),
    format('%s''s stock is P$%s, from P$%s %s. You own %s share%s in %s.', p_name,
      to_char(p_now, 'FM999,999,990.00'), to_char(p_from, 'FM999,999,990.00'),
      case when (p_from_at at time zone 'America/Edmonton')::date = (now() at time zone 'America/Edmonton')::date
           then 'at ' else 'yesterday at ' end || to_char(p_from_at at time zone 'America/Edmonton', 'FMHH12:MI AM'),
      p_shares, case when p_shares = 1 then '' else 's' end, p_league)]
$function$;

create or replace function private.push_moves()
returns integer language plpgsql security definer set search_path = '' as $function$
declare r record; v_lim float8; v_tot float8; v_sig float8; v_txt text[]; v_dd text; v_n integer := 0;
begin
  -- forget holdings that were sold, and players with no devices switched on
  delete from private.push_px x
   where not exists (select 1 from private.push_subs s where s.user_id = x.user_id)
      or not exists (select 1 from public.holdings h join public.players me on me.id = h.owner_id
                      where me.user_id = x.user_id and h.stock_id = x.stock_id and h.shares > 0);
  -- new holdings start from today's price: buying isn't a move
  insert into private.push_px (user_id, stock_id, ref_price, ref_at)
    select distinct me.user_id, h.stock_id, st.price, now()
      from public.holdings h join public.players me on me.id = h.owner_id join public.players st on st.id = h.stock_id
     where h.shares > 0 and st.price > 0 and st.id <> me.id
       and exists (select 1 from private.push_subs s where s.user_id = me.user_id)
    on conflict do nothing;

  for r in
    select x.*, h.shares, st.price, st.ticker, st.league_id, st.display_name, lg.name as league_name,
           ln(1 + greatest(0.08, 2 * coalesce(lg.rule_noise_pct, 0)::float8 / 100)) as lim
      from private.push_px x
      join public.players st on st.id = x.stock_id
      join public.leagues lg on lg.id = st.league_id
      join public.players me on me.user_id = x.user_id and me.league_id = st.league_id
      join public.holdings h on h.owner_id = me.id and h.stock_id = x.stock_id
     where st.price > 0
     for update of x skip locked
  loop
    v_lim := r.lim;
    -- a notice still waiting: keep it true, or drop it if the price came back
    if r.dedupe is not null and exists (select 1 from private.push_queue where dedupe = r.dedupe and claimed_at is null) then
      v_tot := ln(r.price / r.from_price)::float8;
      if abs(v_tot) >= v_lim then
        v_txt := private.push_move_text(r.ticker, r.display_name, r.league_name, r.shares, r.from_price, r.from_at, r.price);
        update private.push_queue set title = v_txt[1], body = v_txt[2] where dedupe = r.dedupe and claimed_at is null;
        update private.push_px set ref_price = r.price, ref_at = now()
         where user_id = r.user_id and stock_id = r.stock_id;
      else
        delete from private.push_queue where dedupe = r.dedupe and claimed_at is null;
        update private.push_px set ref_price = r.from_price, ref_at = r.from_at, from_price = null, from_at = null,
               dedupe = null where user_id = r.user_id and stock_id = r.stock_id;
      end if;
      continue;
    end if;
    if r.dedupe is not null then -- sent (or expired): measure the next move from here
      update private.push_px set from_price = null, from_at = null, dedupe = null
       where user_id = r.user_id and stock_id = r.stock_id;
    end if;

    v_tot := ln(r.price / r.ref_price)::float8;
    -- the same move with market noise and dividends taken out
    select coalesce(sum(ln(pe.new_price / pe.old_price)::float8), 0) into v_sig
      from public.price_events pe
     where pe.player_id = r.stock_id and pe.created_at > r.ref_at and pe.event not in ('noise', 'dividend')
       and pe.old_price > 0 and pe.new_price > 0;

    if abs(v_tot) >= v_lim and abs(v_sig) >= v_lim and sign(v_tot) = sign(v_sig) then
      v_txt := private.push_move_text(r.ticker, r.display_name, r.league_name, r.shares, r.ref_price, r.ref_at, r.price);
      v_dd := 'move:' || r.user_id || ':' || r.stock_id || ':' || floor(extract(epoch from now()));
      perform private.push_add(r.user_id, 'move', v_txt[1], v_txt[2], r.league_id, '#stock-' || r.ticker,
        v_dd, private.push_when(now()) + interval '6 hours');
      update private.push_px set from_price = r.ref_price, from_at = r.ref_at, dedupe = v_dd,
             ref_price = r.price, ref_at = now() where user_id = r.user_id and stock_id = r.stock_id;
      v_n := v_n + 1;
    elsif r.ref_at < now() - interval '24 hours' then
      update private.push_px set ref_price = r.price, ref_at = now() where user_id = r.user_id and stock_id = r.stock_id;
    end if;
  end loop;
  return v_n;
end $function$;

-- ---------- who may call what ----------
revoke all on function private.push_on_assignment() from public, anon, authenticated;
revoke all on function private.push_on_assignment_gone() from public, anon, authenticated;
revoke all on function private.push_move_text(text, text, text, numeric, numeric, timestamptz, numeric)
  from public, anon, authenticated;
revoke all on function private.push_moves() from public, anon, authenticated;

-- ---------- the job, every 10 minutes ----------
do $cron$ begin
  if exists (select 1 from cron.job where jobname = 'peershares-push-moves') then
    perform cron.unschedule('peershares-push-moves'); end if;
  perform cron.schedule('peershares-push-moves', '*/10 * * * *', 'select private.push_moves()');
end $cron$;

commit;
