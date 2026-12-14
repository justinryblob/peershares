-- PeerShares: price discovery. How a stock reacts to a filing.
-- NOT APPLIED YET. Run once in the Supabase SQL editor. It all runs in one transaction: if any step fails
-- (a patch that no longer matches the live function), nothing changes.
--
-- Before: every filing put the price 25% past the new fair value (dev += 0.25 * r), and private.market_tick
-- bounced it back with the same damped swing every time. A good mark always rose, then gave back part of the
-- rise, and everyone knew to sell the spike.
--
-- After:
-- 1. A beat (r > 0) moves the price 70-100% of the way to the new fair value at once (random, averaging 85%).
--    The rest arrives over the next hours along a noisy path, with a half-life drawn at random from 3 to 10
--    hours (counting only market hours, 7 AM to 10 PM). The player's price only climbs toward what they earned.
-- 2. A miss (r < 0) lands 95-100% at once and the rest follows within 1 to 3 hours: no long slide, and no
--    overshoot below fair value for anyone to buy.
-- 3. Trading closes the gap. A buy while the price is below fair value (or a sell while it's above) uses up
--    the gap first; only the rest becomes trading pressure (players.mkt), which fades as before. The price
--    moves exactly as much per share as before; the difference is that the part spent on the gap stays.
-- 4. Market noise runs at a random 5-minute slot in each hour, different for each league and hour, not at :05.
-- Where prices settle (fair value) is unchanged: private.grade_move / capped_move and the caps are untouched,
-- and so are gradeMove / cappedMove in js/core/config.js.
--
-- The live functions changed since the copies in market_v3.sql (pending_moves, fees, quiet periods), so
-- apply_grade, apply_pending_moves and trade are patched in place, not replaced. The site switches its
-- rules text when players.dev_rate exists (js/core/config.js, pdLive).

-- ---------- columns ----------
-- dev: log gap between the grade-driven price and fair value (already there). dev_rate: the share of that gap
-- that closes each half-hour tick, drawn at the last filing. dev_prev was the old bounce's memory: no longer used.
alter table public.players add column if not exists dev_rate double precision;

-- ---------- the reaction to a filing ----------
-- new gap after a move of r (log) from a gap of p_dev: the price takes a share f of the move now
create or replace function private.grade_dev(p_dev float8, p_r float8)
returns float8 language sql volatile set search_path = '' as $f$
  select greatest(-0.4, least(0.4, coalesce(p_dev, 0) - (1 - case
    when p_r > 0 then 0.70 + 0.30 * (random() + random()) / 2   -- 70-100% now, 85% on average
    else 0.95 + 0.05 * random() end) * p_r))                    -- 95-100% now
$f$;
-- share of the gap that closes each half-hour: half-life 3-10 hours after a beat, 1-3 hours after a miss
create or replace function private.settle_rate(p_r float8)
returns float8 language sql volatile set search_path = '' as $f$
  select 1 - power(0.5, 0.5 / case when p_r > 0 then 3 + 7 * random() else 1 + 2 * random() end)
$f$;
revoke all on function private.grade_dev(float8, float8), private.settle_rate(float8) from public, anon, authenticated;

-- ---------- patch the live functions ----------
do $mig$
declare d text; o text;
begin
  -- filings applied at once (leagues without fair-play rules)
  d := pg_get_functiondef('private.apply_grade(uuid,text,text,numeric,text,bigint)'::regprocedure); o := d;
  d := replace(d, 'v_dev := greatest(-0.4, least(0.4, p.dev + 0.25 * v_r));', 'v_dev := private.grade_dev(p.dev, v_r);');
  d := replace(d, 'dev = v_dev, dev_prev = p.dev,', 'dev = v_dev, dev_prev = 0, dev_rate = private.settle_rate(v_r),');
  if d = o or d like '%0.25 * v_r%' or d not like '%dev_rate = private.settle_rate(v_r)%' then
    raise exception 'apply_grade patch failed'; end if;
  execute d;

  -- filings applied an hour later (fair-play and strict leagues)
  d := pg_get_functiondef('private.apply_pending_moves()'::regprocedure); o := d;
  d := replace(d, 'v_dev := greatest(-0.4, least(0.4, p.dev + 0.25 * m.r));', 'v_dev := private.grade_dev(p.dev, m.r);');
  d := replace(d, 'dev = v_dev, dev_prev = p.dev,', 'dev = v_dev, dev_prev = 0, dev_rate = private.settle_rate(m.r),');
  if d = o or d like '%0.25 * m.r%' or d not like '%dev_rate = private.settle_rate(m.r)%' then
    raise exception 'apply_pending_moves patch failed'; end if;
  execute d;

  -- trading uses up the gap before it becomes trading pressure
  d := pg_get_functiondef('public.trade(uuid,text,integer)'::regprocedure); o := d;
  d := replace(d, E'v_nw numeric; v_max int;\nbegin', E'v_nw numeric; v_max int;\n        v_push float8; v_dev0 float8; v_dev float8;\nbegin');
  d := replace(d,
    E'  v_mkt := greatest(-0.25, least(0.25, v_mkt0 + least(0.05, 0.0005 * p_shares) * case when p_side = \'buy\' then 1 else -1 end));\n'
    || E'  v_after := least(1000000, greatest(5, round(v_stock.price * exp(v_mkt - v_mkt0)::numeric, 2)));',
    E'  -- each share pushes the price 0.05% (max 5% a trade). A push toward fair value closes the gap left by a filing\n'
    || E'  -- (it stays); the rest is trading pressure, which fades.\n'
    || E'  v_push := least(0.05, 0.0005 * p_shares) * case when p_side = \'buy\' then 1 else -1 end;\n'
    || E'  v_dev0 := coalesce(v_stock.dev, 0);\n'
    || E'  v_dev := case when v_push > 0 and v_dev0 < 0 then least(0, v_dev0 + v_push)\n'
    || E'                when v_push < 0 and v_dev0 > 0 then greatest(0, v_dev0 + v_push) else v_dev0 end;\n'
    || E'  v_mkt := greatest(-0.25, least(0.25, v_mkt0 + v_push - (v_dev - v_dev0)));\n'
    || E'  v_after := least(1000000, greatest(5, round(v_stock.price * exp((v_dev - v_dev0) + (v_mkt - v_mkt0))::numeric, 2)));');
  d := replace(d, 'update public.players set mkt = v_mkt, price = v_after where id = p_stock;',
                  'update public.players set mkt = v_mkt, dev = v_dev, price = v_after where id = p_stock;');
  if d = o or d not like '%v_dev0 := coalesce(v_stock.dev, 0);%' or d not like '%mkt = v_mkt, dev = v_dev, price = v_after%' then
    raise exception 'trade patch failed'; end if;
  execute d;
end $mig$;

-- ---------- the half-hourly settle (replaces the fixed bounce) ----------
-- The gap shrinks by the stock's dev_rate each tick, with a little noise (more while the gap is big, and a
-- small wiggle for 48 hours after a filing), 7 AM to 10 PM Edmonton time.
create or replace function private.market_tick()
returns integer language plpgsql security definer set search_path = '' as $function$
declare p record; v_x float8; v_sd float8; v_eps float8; v_new numeric; v_n int := 0; v_h int; v_on boolean;
begin
  v_h := extract(hour from now() at time zone 'America/Edmonton');
  if v_h < 7 or v_h >= 22 then return 0; end if;
  for p in select * from public.players where active_until > now() or abs(dev) > 0.0005 or abs(dev_prev) > 0.0005
           order by id for update skip locked loop
    v_on := p.active_until > now();
    v_sd := (case when v_on then 0.002 else 0 end) + 0.03 * abs(p.dev);
    v_eps := v_sd * sqrt(-2 * ln(1 - random())) * cos(2 * pi() * random());
    -- stocks still mid-bounce from before this change settle with a 4-hour half-life
    v_x := greatest(-0.4, least(0.4, p.dev * (1 - coalesce(p.dev_rate, 0.083)) + v_eps));
    if not coalesce(v_on, false) and abs(v_x) < 0.0005 then v_x := 0; end if;
    v_new := least(1000000, greatest(5, round(coalesce(p.fair, p.price) * exp(v_x + coalesce(p.mkt, 0))::numeric, 2)));
    update public.players set dev = v_x, dev_prev = 0, price = v_new where id = p.id;
    if v_new <> p.price then
      insert into public.price_events(player_id, league_id, event, old_price, new_price, move_pct, counted)
        values (p.id, p.league_id, 'tick', p.price, v_new, round((v_new - p.price) / p.price * 100, 2), false);
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end $function$;

-- ---------- market noise at a random time each hour ----------
-- Runs every 5 minutes; each league acts once an hour, in a 5-minute slot drawn from its id and the hour.
create or replace function private.market_noise()
returns integer language plpgsql security definer set search_path = '' as $function$
declare p record; v_h int; v_slot int; v_on boolean; v_eps float8; v_mkt float8; v_new numeric; v_n int := 0;
begin
  v_h := extract(hour from now() at time zone 'America/Edmonton');
  v_slot := floor(extract(minute from now()) / 5);
  for p in select pl.id, pl.league_id, pl.price, pl.fair, pl.dev, pl.mkt, lg.rule_noise_pct, lg.rule_noise_hours
             from public.players pl join public.leagues lg on lg.id = pl.league_id
            where mod(abs(hashtext(lg.id::text || to_char(now() at time zone 'America/Edmonton', 'YYYYMMDDHH24'))), 12) = v_slot
            order by pl.id for update of pl skip locked loop
    v_on := p.rule_noise_hours > 0 and p.rule_noise_pct > 0 and v_h >= 7 and v_h < 22 and v_h % p.rule_noise_hours = 0;
    v_eps := case when v_on then (random() * 2 - 1) * p.rule_noise_pct::float8 / 100 else 0 end;
    v_mkt := greatest(-0.25, least(0.25, coalesce(p.mkt, 0) * 0.9 + v_eps));
    if not v_on and abs(v_mkt) < 0.0005 then v_mkt := 0; end if;
    continue when v_mkt = coalesce(p.mkt, 0);
    v_new := least(1000000, greatest(5, round(coalesce(p.fair, p.price) * exp(coalesce(p.dev, 0) + v_mkt)::numeric, 2)));
    update public.players set mkt = v_mkt, price = v_new where id = p.id;
    if v_on and v_new <> p.price then
      insert into public.price_events(player_id, league_id, event, old_price, new_price, move_pct, counted)
        values (p.id, p.league_id, 'noise', p.price, v_new, round((v_new - p.price) / p.price * 100, 2), false);
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end $function$;

do $cron$ begin
  if exists (select 1 from cron.job where jobname = 'peershares-market-noise') then perform cron.unschedule('peershares-market-noise'); end if;
  perform cron.schedule('peershares-market-noise', '*/5 * * * *', 'select private.market_noise()');
end $cron$;
