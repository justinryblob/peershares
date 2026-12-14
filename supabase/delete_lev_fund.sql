-- Delete a leveraged fund or ETF (League settings → Leveraged funds → Delete).
-- NOT APPLIED YET. Run once in the Supabase SQL editor. Safe to run again.
-- The site shows the Delete button only once this has run (it looks for lev_funds.deleted_at).
--
-- Until now a fund could only be closed to new buys, so it stayed listed for good. Deleting one:
--   * pays everyone who still holds it in cash, at the fund's current price, with no fee (the same as removing a
--     player pays out their shareholders), and records each payout as a sale in lev_trades, so the player's trade
--     list and net-worth history show where the cash came from;
--   * closes the fund and marks it deleted (lev_funds.deleted_at). The row itself stays, so past trades and
--     net-worth history still have a name to show. The site hides deleted funds everywhere, and a trigger keeps a
--     deleted fund closed even if someone tries to reopen it;
--   * posts a line to the league's rule-change log, so every player sees it happened.
-- Only the league's owner (or a site admin) can delete a fund.
--
-- The first block checks the tables look the way this file expects, and stops with a message before changing
-- anything if they don't.

do $check$
declare v_missing text; v_required text; v_trig text;
begin
  select string_agg(x.t || '.' || x.c, ', ') into v_missing
  from (values ('lev_funds', 'id'), ('lev_funds', 'league_id'), ('lev_funds', 'name'), ('lev_funds', 'price'),
               ('lev_funds', 'open'), ('lev_positions', 'owner_id'), ('lev_positions', 'fund_id'),
               ('lev_positions', 'shares'), ('lev_trades', 'league_id'), ('lev_trades', 'player_id'),
               ('lev_trades', 'fund_id'), ('lev_trades', 'side'), ('lev_trades', 'shares'), ('lev_trades', 'price'),
               ('lev_trades', 'total'), ('leagues', 'created_by'), ('players', 'cash'), ('league_log', 'league_id'),
               ('league_log', 'user_id'), ('league_log', 'summary')) x(t, c)
  where not exists (select 1 from information_schema.columns ic
                     where ic.table_schema = 'public' and ic.table_name = x.t and ic.column_name = x.c);
  if v_missing is not null then
    raise exception 'delete_lev_fund.sql stopped, nothing was changed: these columns were not found: %', v_missing;
  end if;

  -- the payout rows written below fill in only the columns above; any other required column would make them fail
  select string_agg(ic.table_name || '.' || ic.column_name, ', ') into v_required
  from information_schema.columns ic
  where ic.table_schema = 'public' and ic.table_name in ('lev_trades', 'league_log')
    and ic.is_nullable = 'NO' and ic.column_default is null and ic.is_identity = 'NO' and ic.is_generated = 'NEVER'
    and ic.column_name not in ('league_id', 'player_id', 'fund_id', 'side', 'shares', 'price', 'total', 'user_id', 'summary');
  if v_required is not null then
    raise exception 'delete_lev_fund.sql stopped, nothing was changed: these required columns would be left empty: %', v_required;
  end if;

  -- payouts move the cash and shares here and only record the sale in lev_trades; a trigger on lev_trades that
  -- moved them too would pay twice
  select string_agg(tg.tgname, ', ') into v_trig
  from pg_trigger tg where tg.tgrelid = 'public.lev_trades'::regclass and not tg.tgisinternal;
  if v_trig is not null then
    raise exception 'delete_lev_fund.sql stopped, nothing was changed: public.lev_trades has triggers (%) this file did not expect', v_trig;
  end if;
end $check$;

alter table public.lev_funds add column if not exists deleted_at timestamptz;

-- a deleted fund stays deleted and closed, whatever later updates it (set_lev_open included)
create or replace function private.lev_fund_stay_deleted()
returns trigger language plpgsql set search_path = '' as $function$
begin
  if old.deleted_at is not null then
    new.deleted_at := old.deleted_at;
    new.open := false;
  end if;
  return new;
end $function$;
revoke all on function private.lev_fund_stay_deleted() from public, anon, authenticated;
drop trigger if exists lev_fund_stay_deleted on public.lev_funds;
create trigger lev_fund_stay_deleted before update on public.lev_funds
  for each row execute function private.lev_fund_stay_deleted();

create or replace function public.delete_lev_fund(p_fund bigint)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare v_uid uuid := auth.uid(); f public.lev_funds%rowtype; v_owner uuid; r record;
  v_total numeric; v_n integer := 0; v_paid numeric := 0;
begin
  if v_uid is null then raise exception 'Please log in first.'; end if;
  select * into f from public.lev_funds where id = p_fund for update;
  if not found or f.deleted_at is not null then raise exception 'That fund has already been deleted.'; end if;
  select l.created_by into v_owner from public.leagues l where l.id = f.league_id;
  if v_owner is distinct from v_uid and not coalesce(public.am_i_admin(), false) then
    raise exception 'Only the league''s owner can delete a leveraged fund.';
  end if;

  -- pay every holder in cash at the current price, no fee, and record it as a sale
  for r in select lp.owner_id, lp.shares from public.lev_positions lp
            where lp.fund_id = f.id and lp.shares > 0 for update loop
    v_total := round(r.shares::numeric * f.price, 2);
    update public.players set cash = cash + v_total where id = r.owner_id;
    insert into public.lev_trades(league_id, player_id, fund_id, side, shares, price, total)
      values (f.league_id, r.owner_id, f.id, 'sell', r.shares, f.price, v_total);
    v_n := v_n + 1;
    v_paid := v_paid + v_total;
  end loop;
  delete from public.lev_positions where fund_id = f.id;

  update public.lev_funds set open = false, deleted_at = now() where id = f.id;
  insert into public.league_log(league_id, user_id, summary)
    values (f.league_id, v_uid, format('%s was deleted%s', f.name,
      case when v_n = 0 then ''
           else format('; %s holder%s paid in cash at its last price', v_n, case when v_n = 1 then ' was' else 's were' end)
      end));
  return jsonb_build_object('name', f.name, 'holders', v_n, 'paid', v_paid);
end $function$;
revoke all on function public.delete_lev_fund(bigint) from public, anon;
grant execute on function public.delete_lev_fund(bigint) to authenticated;
