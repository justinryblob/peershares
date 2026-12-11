-- Net worth history for the admin market view (#host): everything that ever changed one player's net worth, so
-- the admin can see their net worth over time with a marker on each rise and fall naming the exact event.
-- NOT APPLIED YET. Run once in the Supabase SQL editor (or as a migration). Safe to run again.
-- The site hides the chart until this function exists (js/features/nwhist.js).
--
-- Site admins only (am_i_admin), the same check as host_snapshot. It is STABLE and read only: it changes nothing.
-- Players never see it: the page that calls it is the admin market view, and the function refuses everyone else.
--
-- What it returns for one player (the browser replays it in order):
--   start_cash, start_shares   what add_profile gives a new player (league start cash, 20 shares of their own stock)
--   trades, index_trades, lev_trades, bears   every order they placed and every bear position they opened
--   payouts                    cash they were paid: dividends, honesty bonuses, study rewards, buyouts
--   comps                      cash top-ups after a cheat correction (flag_ledger kind 'comp')
--   price_sets                 prices reset by a cheat correction (flag_ledger kind 'price') on stocks they touched
--   events                     every price move (filings, ticks, dividends...) of every stock they ever held or bet
--                              against, with the move only: raw grades are never in price_events
--   index_base, index_events   the league index level before their first index trade, and every move after it
--   lev_funds, lev_events      the leveraged funds they traded, and every price move of those funds
--   stocks                     ticker, name and colour of every stock named above (removed stocks are missing)
--   now                        their net worth right now (league_standings), to check the replay against

create or replace function public.host_nw_history(p_player uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $function$
declare
  v_p public.players%rowtype;
  v_start numeric;
  v_stocks uuid[];
  v_funds bigint[];
  v_idx0 timestamptz;
begin
  if not coalesce(public.am_i_admin(), false) then
    raise exception 'Admins only';
  end if;
  select * into v_p from public.players where id = p_player;
  if not found then raise exception 'That player is gone.'; end if;
  select l.start_cash into v_start from public.leagues l where l.id = v_p.league_id;

  select array_agg(distinct s) into v_stocks from (
    select v_p.id as s
    union select t.stock_id from public.trades t where t.player_id = v_p.id
    union select h.stock_id from public.holdings h where h.owner_id = v_p.id
    union select b.stock_id from public.bear_positions b where b.owner_id = v_p.id and b.stock_id is not null
    union select y.stock_id from public.payouts y where y.player_id = v_p.id and y.stock_id is not null
  ) x;
  select array_agg(distinct t.fund_id) into v_funds from public.lev_trades t
    where t.player_id = v_p.id and t.fund_id is not null;
  select min(t.created_at) into v_idx0 from public.index_trades t where t.player_id = v_p.id;

  return jsonb_build_object(
    'player', v_p.id,
    'created_at', v_p.created_at,
    'start_cash', coalesce(v_start, 10000),
    'start_shares', 20,
    'trades', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'stock_id', t.stock_id, 'side', t.side,
        'shares', t.shares, 'price', t.price, 'total', t.total, 'fee', t.fee, 'created_at', t.created_at)
        order by t.created_at, t.id) from public.trades t where t.player_id = v_p.id), '[]'::jsonb),
    'index_trades', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'side', t.side, 'shares', t.shares,
        'price', t.price, 'total', t.total, 'fee', t.fee, 'created_at', t.created_at) order by t.created_at, t.id)
        from public.index_trades t where t.player_id = v_p.id), '[]'::jsonb),
    'lev_trades', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'fund_id', t.fund_id, 'side', t.side,
        'shares', t.shares, 'price', t.price, 'total', t.total, 'fee', t.fee, 'created_at', t.created_at)
        order by t.created_at, t.id) from public.lev_trades t where t.player_id = v_p.id and t.fund_id is not null),
        '[]'::jsonb),
    'bears', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'stock_id', b.stock_id, 'stake', b.stake,
        'open_price', b.open_price, 'fee_per_day', b.fee_per_day, 'open_fee', b.open_fee, 'opened_at', b.opened_at,
        'status', b.status, 'closed_at', b.closed_at, 'close_price', b.close_price, 'close_fee', b.close_fee,
        'payout', b.payout) order by b.opened_at) from public.bear_positions b where b.owner_id = v_p.id), '[]'::jsonb),
    'payouts', coalesce((select jsonb_agg(jsonb_build_object('id', y.id, 'stock_id', y.stock_id, 'reason', y.reason,
        'amount', y.amount, 'created_at', y.created_at) order by y.created_at, y.id)
        from public.payouts y where y.player_id = v_p.id), '[]'::jsonb),
    'comps', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'cash', f.cash, 'created_at', f.created_at)
        order by f.created_at, f.id) from public.flag_ledger f where f.kind = 'comp' and f.player_id = v_p.id
        and coalesce(f.cash, 0) <> 0), '[]'::jsonb),
    'price_sets', coalesce((select jsonb_agg(jsonb_build_object('id', f.id,
        'stock_id', coalesce(f.stock_id, f.player_id), 'price_before', f.price_before, 'price_after', f.price_after,
        'created_at', f.created_at) order by f.created_at, f.id) from public.flag_ledger f
        where f.kind = 'price' and coalesce(f.stock_id, f.player_id) = any(v_stocks)), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'player_id', e.player_id, 'event', e.event,
        'subject', e.subject, 'kind', e.kind, 'assignment', e.assignment, 'minutes', e.minutes,
        'old_price', e.old_price, 'new_price', e.new_price, 'move_pct', e.move_pct, 'created_at', e.created_at)
        order by e.created_at, e.id) from public.price_events e where e.player_id = any(v_stocks)), '[]'::jsonb),
    'index_base', case when v_idx0 is null then null else (
        select round(100 * exp(coalesce(sum(ln(e.factor)), 0)), 6) from public.index_events e
        where e.league_id = v_p.league_id and e.created_at < v_idx0 and e.factor > 0) end,
    'index_events', case when v_idx0 is null then '[]'::jsonb else coalesce((
        select jsonb_agg(jsonb_build_object('factor', e.factor, 'player_id', e.player_id, 'created_at', e.created_at)
        order by e.created_at, e.id) from public.index_events e
        where e.league_id = v_p.league_id and e.created_at >= v_idx0), '[]'::jsonb) end,
    'lev_funds', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'mult', f.mult,
        'stock_id', f.stock_id, 'kind', f.kind)) from public.lev_funds f where f.id = any(v_funds)), '[]'::jsonb),
    'lev_events', coalesce((select jsonb_agg(jsonb_build_object('fund_id', e.fund_id, 'old_price', e.old_price,
        'new_price', e.new_price, 'cause', e.cause, 'created_at', e.created_at) order by e.created_at, e.id)
        from public.lev_events e where e.fund_id = any(v_funds)), '[]'::jsonb),
    'stocks', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'ticker', s.ticker,
        'display_name', s.display_name, 'hue', s.hue, 'icon', s.icon, 'price', s.price))
        from public.players s where s.id = any(v_stocks)
          or s.id in (select e.player_id from public.index_events e where e.league_id = v_p.league_id)
          or s.id in (select e.cause from public.lev_events e where e.fund_id = any(v_funds))), '[]'::jsonb),
    'now', (select jsonb_build_object('cash', s.cash, 'net_worth', s.net_worth) from public.league_standings s
        where s.id = v_p.id)
  );
end $function$;

revoke all on function public.host_nw_history(uuid) from public, anon;
grant execute on function public.host_nw_history(uuid) to authenticated;
