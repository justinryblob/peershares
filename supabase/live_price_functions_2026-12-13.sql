-- REFERENCE ONLY: don't run. A copy of the price functions as they were live on 2026-12-13, read with
-- pg_get_functiondef, before supabase/price_discovery.sql. Some of these were changed live without a .sql file
-- in this repo (pending_moves, fees, cooldown, quiet periods), so the copies in market_v3.sql are out of date.
-- Patch the live text (pg_get_functiondef + replace, as baseline_guard.sql does) rather than pasting these back.
--
-- Cron jobs then:
--   peershares-market-tick    */30 * * * *  select private.market_tick()
--   peershares-dividends      0 23 * * 5    select private.pay_dividends()
--   peershares-market-noise   5 * * * *     select private.market_noise()
--   peershares-shot-cleanup   17 9 * * *    delete from public.grade_shots where used_at is null and created_at < now() - interval '1 day'
--   peershares-pending-moves  * * * * *     select private.apply_pending_moves()
--   peershares-cheat-scan     40 */2 * * *  select private.scan_cheats()
--   peershares-bear-settle    */10 * * * *  select private.settle_bears()
--
-- public.pending_moves: id bigint, player_id uuid, league_id uuid, grade_entry_id bigint, event text, subject text,
--   kind text, assignment text, r double precision default 0, counted boolean default true,
--   created_at timestamptz default now(), apply_at timestamptz
-- public.players: id, display_name, ticker, league_id, hue, cash, price, created_at, user_id, icon, motto, hidden,
--   fair numeric default 100, dev float8 default 0, dev_prev float8 default 0, active_until timestamptz,
--   dps numeric default 0, mkt float8 default 0

CREATE OR REPLACE FUNCTION private.apply_grade(p_uid uuid, p_subject text, p_kind text, p_score numeric, p_title text, p_assignment bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_subject text := private.norm_subject(p_subject);
  v_weight numeric; v_base public.subject_baselines%rowtype; v_found boolean;
  v_event text := 'filing'; u jsonb; ul jsonb; v_ref numeric; v_sigma numeric; v_z float8 := 0; v_mom int := 0; v_momf numeric := 1;
  v_prev int; v_streak int := 0; mv jsonb; v_raw float8; v_rawl float8; v_head float8; v_entry bigint; v_any_capped boolean := false;
  p record; l public.leagues%rowtype; v_n int; v_up float8; v_room float8; v_c float8; v_r float8; v_counted boolean; v_note text;
  v_fair numeric; v_nfair numeric; v_fmove numeric; v_dev float8; v_new numeric;
  v_results jsonb := '[]'::jsonb; v_learn boolean; v_prot boolean; v_last timestamptz; v_apply timestamptz := now() + interval '1 hour';
begin
  if not exists (select 1 from public.players where user_id = p_uid) then raise exception 'Join a league before filing grades.'; end if;
  perform private.ensure_account(p_uid);
  perform 1 from public.accounts where user_id = p_uid for update;
  select max(t.created_at) into v_last from public.trades t join public.players pl on pl.id = t.player_id
    where pl.user_id = p_uid and t.stock_id = pl.id and private.fair_rules(pl.league_id) and t.created_at > now() - interval '6 hours';
  if v_last is not null then
    raise exception 'Quiet period: you traded your own stock at %. Under Fair play and Strict rules you can''t file grades for 6 hours after trading yourself. You can file again after %.',
      to_char(v_last at time zone 'America/Edmonton', 'HH12:MI AM'), to_char((v_last + interval '6 hours') at time zone 'America/Edmonton', 'Mon DD HH12:MI AM'); end if;
  perform private.require_subject(p_uid, v_subject);
  if p_score is null or p_score < 0 or p_score > 110 then raise exception 'Score must work out to between 0%% and 110%%.'; end if;
  v_weight := private.kind_weight(p_kind);
  if v_weight is null then raise exception 'Type must be quiz, assignment, test or exam.'; end if;
  if (select count(*) from public.grade_entries where user_id = p_uid and created_at > now() - interval '24 hours') >= 30 then
    raise exception 'Site-wide limit reached: 30 filings per 24 hours.'; end if;

  select exists (select 1 from public.players pl join public.leagues lg on lg.id = pl.league_id where pl.user_id = p_uid
    and (select count(*) from public.price_events pe where pe.player_id = pl.id and pe.event in ('filing','baseline') and pe.counted
         and pe.created_at > now() - interval '24 hours')
      + (select count(*) from public.pending_moves pm where pm.player_id = pl.id and pm.counted) < lg.rule_filings_day) into v_learn;
  select hi_streak into v_prev from public.grade_entries where user_id = p_uid order by created_at desc, id desc limit 1;
  v_prev := coalesce(v_prev, 0);

  select * into v_base from public.subject_baselines where user_id = p_uid and subject = v_subject for update;
  v_found := found;
  u := private.usual_at(p_uid, v_subject, 10, null);
  v_ref := (u->>'ref')::numeric; v_sigma := (u->>'sigma')::numeric;
  if v_ref is null then
    v_event := 'baseline';
  else
    v_z := (p_score - v_ref)::float8 / v_sigma::float8;
    v_mom := coalesce(v_base.mom, 0);
    if v_z > 0.5 then v_mom := v_mom + 1; elsif v_z < 0 then v_mom := 0; end if;
    if v_z > 0 then v_momf := 1 + 0.15 * least(greatest(v_mom - 1, 0), 4); end if;
    if p_score >= 95 and v_ref >= 90 then v_streak := v_prev + 1; end if;
  end if;
  if not v_found then
    insert into public.subject_baselines(user_id, subject, ema) values (p_uid, v_subject, greatest(p_score, 50));
  end if;

  mv := private.grade_move(p_score, v_ref, v_sigma, v_momf, v_weight, v_streak);
  v_raw := (mv->>'raw')::float8;
  v_head := private.capped_move(v_raw, 1, 200);

  insert into public.grade_entries(user_id, subject, kind, title, score, baseline, move_pct, raw_move, assignment_id, streak_bonus, sigma, mom_factor, hi_streak, learned)
    values (p_uid, v_subject, p_kind, nullif(trim(p_title),''), p_score, v_ref, round(((exp(v_head) - 1) * 100)::numeric, 2),
            round((v_raw * 100)::numeric, 2), p_assignment, round(((mv->>'streak')::float8 * 100)::numeric, 2), v_sigma, v_momf, v_streak, v_learn)
    returning id into v_entry;

  for p in select * from public.players where user_id = p_uid order by id for update loop
    select * into l from public.leagues where id = p.league_id;
    v_prot := private.fair_rules(l.id);
    ul := case when l.rule_baseline_n = 10 then u else private.usual_at(p_uid, v_subject, l.rule_baseline_n, v_entry) end;
    if (ul->>'ref') is null then v_rawl := v_raw;
    else v_rawl := (private.grade_move(p_score, (ul->>'ref')::numeric, (ul->>'sigma')::numeric, v_momf, v_weight, v_streak)->>'raw')::float8; end if;

    select count(*), coalesce(sum(ln(1 + greatest(move_pct, 0)::float8 / 100)), 0) into v_n, v_up from public.price_events
      where player_id = p.id and event in ('filing','baseline') and counted and created_at > now() - interval '24 hours';
    select v_n + count(*), v_up + coalesce(sum(greatest(r, 0)), 0) into v_n, v_up from public.pending_moves where player_id = p.id and counted;
    v_note := null; v_counted := true;
    if v_n >= l.rule_filings_day then
      v_r := 0; v_counted := false; v_note := 'over_daily_filings';
    else
      v_c := ln(1 + l.rule_move_cap::float8 / 100);
      v_r := private.capped_move(v_rawl, l.rule_grade_scale, l.rule_move_cap);
      if abs(v_rawl * l.rule_grade_scale::float8) > v_c then v_note := 'move_cap'; end if;
      v_room := greatest(0, ln(1 + l.rule_daily_cap::float8 / 100) - v_up);
      if v_r > 0 and v_r > v_room then v_r := v_room; v_note := 'daily_cap'; end if;
    end if;
    if v_note is not null then v_any_capped := true; end if;

    v_fair := coalesce(p.fair, p.price);
    v_nfair := least(1000000, greatest(5, round((v_fair * exp(v_r)::numeric), 2)));
    v_fmove := round((v_nfair - v_fair) / v_fair * 100, 2);
    if v_prot then
      insert into public.pending_moves(player_id, league_id, grade_entry_id, event, subject, kind, assignment, r, counted, apply_at)
        values (p.id, p.league_id, v_entry, v_event, v_subject, p_kind, nullif(trim(p_title),''), v_r, v_counted, v_apply);
      update public.players set cash = cash + 20 where id = p.id;
      v_new := p.price;
    else
      if v_r <> 0 then
        v_dev := greatest(-0.4, least(0.4, p.dev + 0.25 * v_r));
        v_new := least(1000000, greatest(5, round((v_nfair * exp(v_dev + coalesce(p.mkt, 0))::numeric), 2)));
        update public.players set fair = v_nfair, price = v_new, dev = v_dev, dev_prev = p.dev,
          active_until = now() + interval '48 hours', cash = cash + 20 where id = p.id;
      else
        v_new := p.price;
        update public.players set cash = cash + 20 where id = p.id;
      end if;
      insert into public.price_events(player_id, league_id, event, subject, kind, old_price, new_price, move_pct, assignment, grade_entry_id, counted)
        values (p.id, p.league_id, v_event, v_subject, p_kind, p.price, v_new, v_fmove, nullif(trim(p_title),''), v_entry, v_counted);
    end if;
    insert into public.payouts(player_id, stock_id, reason, amount) values (p.id, p.id, 'honesty', 20);
    v_results := v_results || jsonb_build_object('league_id', p.league_id, 'old_price', p.price, 'new_price', v_new, 'fair', v_nfair,
      'move_pct', v_fmove, 'dividends_paid', 0, 'limited', v_note, 'usual', ul->'ref', 'usual_marks', l.rule_baseline_n,
      'pending', v_prot, 'applies_at', case when v_prot then v_apply end);
  end loop;

  perform private.refresh_usual(p_uid, v_subject);
  if v_learn and v_ref is not null then update public.subject_baselines set mom = v_mom where user_id = p_uid and subject = v_subject; end if;

  return jsonb_build_object('event', v_event, 'subject', v_subject, 'move_pct', round(((exp(v_head) - 1) * 100)::numeric, 2),
    'raw_move', round((v_raw * 100)::numeric, 2), 'z', mv->'z', 'baseline', v_ref, 'honesty_bonus', 20, 'leagues', v_results,
    'capped', v_any_capped, 'streak', v_streak, 'streak_bonus', round(((mv->>'streak')::float8 * 100)::numeric, 2), 'entry_id', v_entry);
end $function$;

CREATE OR REPLACE FUNCTION private.apply_pending_moves()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare m record; p public.players%rowtype; v_fair numeric; v_nfair numeric; v_dev float8; v_new numeric; v_n int := 0;
begin
  for m in select * from public.pending_moves where apply_at <= now() order by apply_at, id for update skip locked loop
    delete from public.pending_moves where id = m.id;
    if m.grade_entry_id is not null and not exists (select 1 from public.grade_entries where id = m.grade_entry_id) then continue; end if;
    select * into p from public.players where id = m.player_id for update;
    if not found then continue; end if;
    v_fair := coalesce(p.fair, p.price);
    v_nfair := least(1000000, greatest(5, round((v_fair * exp(m.r)::numeric), 2)));
    if m.r <> 0 then
      v_dev := greatest(-0.4, least(0.4, p.dev + 0.25 * m.r));
      v_new := least(1000000, greatest(5, round((v_nfair * exp(v_dev + coalesce(p.mkt, 0))::numeric), 2)));
      update public.players set fair = v_nfair, price = v_new, dev = v_dev, dev_prev = p.dev,
        active_until = now() + interval '48 hours' where id = p.id;
    else
      v_new := p.price;
    end if;
    insert into public.price_events(player_id, league_id, event, subject, kind, old_price, new_price, move_pct, assignment, grade_entry_id, counted)
      values (p.id, p.league_id, m.event, m.subject, m.kind, p.price, v_new, round((v_nfair - v_fair) / v_fair * 100, 2), m.assignment, m.grade_entry_id, m.counted);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $function$;

CREATE OR REPLACE FUNCTION private.market_tick()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; v_x float8; v_sd float8; v_eps float8; v_new numeric; v_n int := 0; v_h int;
  a1 constant float8 := 1.7442453415; a2 constant float8 := -0.8408964153;
begin
  v_h := extract(hour from now() at time zone 'America/Edmonton');
  if v_h < 7 or v_h >= 22 then return 0; end if;
  for p in select * from public.players where active_until > now() or abs(dev) > 0.0005 or abs(dev_prev) > 0.0005
           order by id for update skip locked loop
    v_sd := (case when p.active_until > now() then 0.002 else 0 end) + 0.03 * abs(p.dev);
    v_eps := v_sd * sqrt(-2 * ln(1 - random())) * cos(2 * pi() * random());
    v_x := greatest(-0.4, least(0.4, a1 * p.dev + a2 * p.dev_prev + v_eps));
    if (p.active_until is null or p.active_until <= now()) and abs(v_x) < 0.0005 and abs(p.dev) < 0.0005 then v_x := 0; end if;
    v_new := least(1000000, greatest(5, round(coalesce(p.fair, p.price) * exp(v_x + coalesce(p.mkt, 0))::numeric, 2)));
    update public.players set dev = v_x, dev_prev = case when v_x = 0 then 0 else p.dev end, price = v_new where id = p.id;
    if v_new <> p.price then
      insert into public.price_events(player_id, league_id, event, old_price, new_price, move_pct, counted)
        values (p.id, p.league_id, 'tick', p.price, v_new, round((v_new - p.price) / p.price * 100, 2), false);
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end $function$;

CREATE OR REPLACE FUNCTION public.trade(p_stock uuid, p_side text, p_shares integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := auth.uid(); v_me public.players%rowtype; v_stock public.players%rowtype; l public.leagues%rowtype;
        v_hold public.holdings%rowtype; v_total numeric; v_gross numeric; v_fee numeric; v_league uuid; v_recent int; v_free int;
        v_mkt0 float8; v_mkt float8; v_after numeric; v_fill numeric; v_wait int; v_lastf timestamptz; v_nw numeric; v_max int;
begin
  if v_uid is null then raise exception 'Please log in first.'; end if;
  if p_side not in ('buy','sell') then raise exception 'Side must be buy or sell.'; end if;
  if p_shares is null or p_shares < 1 or p_shares > 1000 then raise exception 'Trade 1 to 1000 shares at a time.'; end if;
  select league_id into v_league from public.players where id = p_stock;
  if v_league is null then raise exception 'That stock doesn''t exist.'; end if;
  select * into l from public.leagues where id = v_league;
  perform 1 from public.players where id = p_stock or (user_id = v_uid and league_id = v_league) order by id for update;
  select * into v_me from public.players where user_id = v_uid and league_id = v_league;
  if not found then raise exception 'That stock is not in your league.'; end if;
  if l.rule_cooldown > 0 then
    v_wait := private.cooldown_left(v_me.id, l.rule_cooldown);
    if v_wait > 0 then raise exception 'Slow down: this league allows one trade every % seconds. You can trade again in % s.', l.rule_cooldown, v_wait; end if;
  end if;
  if p_stock = v_me.id and private.reg_on(v_league, 'quiet_file') then
    select max(created_at) into v_lastf from public.grade_entries where user_id = v_uid and created_at > now() - interval '6 hours';
    if v_lastf is not null then
      raise exception 'Quiet period: you filed a grade at %. You can''t trade your own stock for 6 hours after filing. You can trade it again after %.',
        to_char(v_lastf at time zone 'America/Edmonton', 'HH12:MI AM'), to_char((v_lastf + interval '6 hours') at time zone 'America/Edmonton', 'Mon DD HH12:MI AM'); end if;
  end if;
  select * into v_stock from public.players where id = p_stock;
  v_mkt0 := coalesce(v_stock.mkt, 0);
  v_mkt := greatest(-0.25, least(0.25, v_mkt0 + least(0.05, 0.0005 * p_shares) * case when p_side = 'buy' then 1 else -1 end));
  v_after := least(1000000, greatest(5, round(v_stock.price * exp(v_mkt - v_mkt0)::numeric, 2)));
  v_fill := round((v_stock.price + v_after) / 2, 2);
  v_gross := round(v_fill * p_shares, 2);
  v_fee := round(v_gross * l.rule_fee / 100, 2);
  v_total := case when p_side = 'buy' then v_gross + v_fee else v_gross - v_fee end;
  select * into v_hold from public.holdings where owner_id = v_me.id and stock_id = p_stock;
  if p_side = 'buy' then
    if v_me.cash < v_total then raise exception 'Not enough cash: that costs P$% with the fee.', to_char(v_total,'FM999,999,990.00'); end if;
    if coalesce(v_hold.shares,0) + p_shares > l.rule_position_cap then
      raise exception 'This league''s limit is % shares of any one player.', l.rule_position_cap; end if;
    if p_stock = v_me.id and private.reg_on(v_league, 'own_cap') then
      select v_me.cash + coalesce(sum(h.shares * s.price), 0) into v_nw
        from public.holdings h join public.players s on s.id = h.stock_id where h.owner_id = v_me.id;
      if (coalesce(v_hold.shares,0) + p_shares) * v_after > 0.25 * v_nw then
        v_max := greatest(0, floor(0.25 * v_nw / v_after)::int - coalesce(v_hold.shares,0));
        raise exception 'In this league your own stock can be at most 25%% of your net worth. You can buy % more share(s) of yourself right now.', v_max; end if;
    end if;
    update public.players set cash = cash - v_total where id = v_me.id;
    insert into public.holdings(owner_id, stock_id, shares, cost) values (v_me.id, p_stock, p_shares, v_total)
      on conflict (owner_id, stock_id) do update
      set shares = public.holdings.shares + excluded.shares, cost = public.holdings.cost + excluded.cost;
  else
    if coalesce(v_hold.shares,0) < p_shares then
      raise exception 'You only own % shares. PeerShares has no short selling.', coalesce(v_hold.shares,0); end if;
    if l.rule_hold_hours > 0 then
      select coalesce(sum(shares), 0) into v_recent from public.trades
        where player_id = v_me.id and stock_id = p_stock and side = 'buy' and created_at > now() - make_interval(secs => l.rule_hold_hours * 3600);
      v_free := greatest(0, v_hold.shares - v_recent);
      if p_shares > v_free then
        raise exception 'In this league, shares have to be held for % hours before you can sell them. You can sell % now.', l.rule_hold_hours::float, v_free; end if;
    end if;
    update public.players set cash = cash + v_total where id = v_me.id;
    update public.holdings set cost = round(cost * (shares - p_shares)::numeric / shares, 2), shares = shares - p_shares
     where owner_id = v_me.id and stock_id = p_stock;
    delete from public.holdings where owner_id = v_me.id and stock_id = p_stock and shares = 0;
  end if;
  update public.players set mkt = v_mkt, price = v_after where id = p_stock;
  if v_after <> v_stock.price then
    insert into public.price_events(player_id, league_id, event, old_price, new_price, move_pct, counted)
      values (p_stock, v_league, 'trade', v_stock.price, v_after, round((v_after - v_stock.price) / v_stock.price * 100, 2), false);
  end if;
  insert into public.trades(league_id, player_id, stock_id, side, shares, price, total, fee, created_at)
    values (v_league, v_me.id, p_stock, p_side, p_shares, v_fill, v_total, v_fee, clock_timestamp());
  return jsonb_build_object('side', p_side, 'shares', p_shares, 'price', v_fill, 'total', v_total, 'fee', v_fee,
    'cooldown', l.rule_cooldown, 'old_price', v_stock.price, 'new_price', v_after);
end $function$;
