-- Limit orders: "Buy ABC if it drops to P$X" and "Sell ABC if it rises to P$Y".
-- NOT APPLIED YET. Run once in the Supabase SQL editor (or as a migration). Safe to run again.
-- The site hides limit orders until these functions exist (js/features/limits.js).
--
-- How an order fills: a trigger watches every stock's price. When a price change reaches an open order's limit
-- (a buy at or below it, a sell at or above it), the order is placed through public.trade itself, as the order's
-- owner, so every league rule (cash, fees, position cap, hold hours, cooldown) applies exactly as for a normal
-- trade, and the trade shows in the feed like any other. It fills only if the fill price (trading pressure
-- included) is still within the limit. That works even if nobody is online: a filing, the hourly market noise or
-- someone else's trade can fill it.
--
-- Nothing is set aside while an order waits: if the trade can't go through when the price gets there (not enough
-- cash, a rule), the order stays open with the reason (last_error) and tries again at the next price change, until
-- it expires. Orders last 1 to 14 days; a player has at most 10 open orders per league.
--
-- Running public.trade as the owner: trade() reads the player from auth.uid(), which reads the request's JWT claims.
-- The trigger sets those claims to the owner's id for the length of the fill and puts the caller's back afterwards
-- (set_config(..., true) is transaction-local, and a failed fill rolls its own change back). A flag stops the
-- trade's own price change from starting a second round of fills inside the first. Any error in here is caught:
-- a limit order can never stop the price change (a filing, a trade, the noise job) that set it off.

create table if not exists public.limit_orders (
  id bigint generated always as identity primary key,
  league_id uuid not null references public.leagues (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade, -- who placed it (their player in the league)
  user_id uuid not null,
  stock_id uuid not null references public.players (id) on delete cascade,
  side text not null check (side in ('buy', 'sell')),
  shares integer not null check (shares between 1 and 1000),
  limit_price numeric not null check (limit_price > 0),
  status text not null default 'open' check (status in ('open', 'filled', 'cancelled', 'expired')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  fill_price numeric,
  fill_total numeric,
  last_error text,
  last_try_at timestamptz
);
create index if not exists limit_orders_open_stock on public.limit_orders (stock_id, created_at) where status = 'open';
create index if not exists limit_orders_player on public.limit_orders (player_id, created_at desc);
alter table public.limit_orders enable row level security;
revoke all on public.limit_orders from anon, authenticated;

-- place an order. The price must not have reached the limit already (then a normal trade is the way).
create or replace function public.place_limit_order(p_stock uuid, p_side text, p_shares integer, p_limit numeric,
  p_days integer default 7)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare v_uid uuid := auth.uid(); v_stock public.players%rowtype; v_me public.players%rowtype; v_own int;
  v_row public.limit_orders%rowtype;
begin
  if v_uid is null then raise exception 'Please log in first.'; end if;
  if p_side is null or p_side not in ('buy', 'sell') then raise exception 'Side must be buy or sell.'; end if;
  if p_shares is null or p_shares < 1 or p_shares > 1000 then raise exception 'Orders are for 1 to 1000 shares.'; end if;
  if p_limit is null or p_limit < 0.01 then raise exception 'Set a limit price of at least P$0.01.'; end if;
  if p_days is null or p_days < 1 or p_days > 14 then raise exception 'Orders last 1 to 14 days.'; end if;
  p_limit := round(p_limit, 2);
  select * into v_stock from public.players where id = p_stock;
  if not found then raise exception 'That stock doesn''t exist.'; end if;
  select * into v_me from public.players where user_id = v_uid and league_id = v_stock.league_id for update;
  if not found then raise exception 'That stock is not in your league.'; end if;
  if p_side = 'buy' and v_stock.price <= p_limit then
    raise exception '% is already at P$%, at or below your limit. Buy it now instead.', v_stock.ticker,
      to_char(v_stock.price, 'FM999,999,999,990.00'); end if;
  if p_side = 'sell' and v_stock.price >= p_limit then
    raise exception '% is already at P$%, at or above your limit. Sell it now instead.', v_stock.ticker,
      to_char(v_stock.price, 'FM999,999,999,990.00'); end if;
  if p_side = 'sell' then
    select coalesce(sum(shares), 0) into v_own from public.holdings where owner_id = v_me.id and stock_id = p_stock;
    if v_own < p_shares then raise exception 'You own % shares of %. PeerShares has no short selling.', v_own, v_stock.ticker; end if;
  end if;
  if (select count(*) from public.limit_orders where player_id = v_me.id and status = 'open' and expires_at > now()) >= 10 then
    raise exception 'You can have 10 open orders in a league. Cancel one first.'; end if;
  insert into public.limit_orders (league_id, player_id, user_id, stock_id, side, shares, limit_price, expires_at)
    values (v_stock.league_id, v_me.id, v_uid, p_stock, p_side, p_shares, p_limit, now() + make_interval(days => p_days))
    returning * into v_row;
  return to_jsonb(v_row);
end $function$;

create or replace function public.cancel_limit_order(p_id bigint)
returns boolean language plpgsql security definer set search_path = '' as $function$
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  update public.limit_orders set status = 'cancelled', closed_at = now()
   where id = p_id and user_id = auth.uid() and status = 'open';
  if not found then raise exception 'That order is no longer open.'; end if;
  return true;
end $function$;

-- your orders in a league: every open one, and those closed in the last 7 days. Marks your expired orders first.
create or replace function public.my_limit_orders(p_league uuid)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Please log in first.'; end if;
  update public.limit_orders set status = 'expired', closed_at = expires_at
   where user_id = v_uid and league_id = p_league and status = 'open' and expires_at <= now();
  return coalesce((
    select jsonb_agg(to_jsonb(o) - 'user_id' order by o.created_at desc)
      from (select * from public.limit_orders
             where user_id = v_uid and league_id = p_league
               and (status = 'open' or closed_at > now() - interval '7 days')
             order by created_at desc limit 60) o), '[]'::jsonb);
end $function$;

revoke all on function public.place_limit_order(uuid, text, integer, numeric, integer) from public, anon;
revoke all on function public.cancel_limit_order(bigint) from public, anon;
revoke all on function public.my_limit_orders(uuid) from public, anon;
grant execute on function public.place_limit_order(uuid, text, integer, numeric, integer) to authenticated;
grant execute on function public.cancel_limit_order(bigint) to authenticated;
grant execute on function public.my_limit_orders(uuid) to authenticated;

-- ---------- filling ----------
create or replace function private.fill_limit_orders()
returns trigger language plpgsql security definer set search_path = '' as $function$
declare o record; v_price numeric; v_res jsonb; v_err text;
  v_claims text := current_setting('request.jwt.claims', true);
  v_sub text := current_setting('request.jwt.claim.sub', true);
begin
  if coalesce(current_setting('peershares.filling_limits', true), '') = 'on' then return null; end if;
  if not exists (select 1 from public.limit_orders where stock_id = new.id and status = 'open') then return null; end if;
  perform set_config('peershares.filling_limits', 'on', true);
  -- oldest first; each fill moves the price, so the price is read again before every order
  for o in select * from public.limit_orders
            where stock_id = new.id and status = 'open' and expires_at > now()
            order by created_at, id
            for update skip locked loop
    select price into v_price from public.players where id = new.id;
    continue when (o.side = 'buy' and v_price > o.limit_price) or (o.side = 'sell' and v_price < o.limit_price);
    begin
      perform set_config('request.jwt.claims', jsonb_build_object('sub', o.user_id, 'role', 'authenticated')::text, true);
      perform set_config('request.jwt.claim.sub', o.user_id::text, true);
      v_res := public.trade(o.stock_id, o.side, o.shares);
      if (o.side = 'buy' and (v_res->>'price')::numeric > o.limit_price)
         or (o.side = 'sell' and (v_res->>'price')::numeric < o.limit_price) then
        raise exception 'This many shares would fill past your limit (trading pressure). It tries again at the next move.';
      end if;
      update public.limit_orders set status = 'filled', closed_at = now(), fill_price = (v_res->>'price')::numeric,
        fill_total = (v_res->>'total')::numeric, last_error = null, last_try_at = now() where id = o.id;
    exception when others then
      get stacked diagnostics v_err = message_text;
      update public.limit_orders set last_error = left(v_err, 300), last_try_at = now() where id = o.id;
    end;
  end loop;
  perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);
  perform set_config('request.jwt.claim.sub', coalesce(v_sub, ''), true);
  perform set_config('peershares.filling_limits', '', true);
  return null;
exception when others then
  -- never let an order break the price change that set it off (this block's own changes, claims included, roll back)
  return null;
end $function$;
revoke all on function private.fill_limit_orders() from public, anon, authenticated;

drop trigger if exists players_fill_limit_orders on public.players;
create trigger players_fill_limit_orders after update of price on public.players
  for each row when (new.price is distinct from old.price) execute function private.fill_limit_orders();
