-- filing_allowance(): how many price-moving filings the signed-in player has left today in each league.
-- Applied live as migration filing_allowance_rpc on 2026-12-10. Read-only: it changes no data.
--
-- Why: each league allows rule_filings_day filings in a rolling 24 hours that move your price. Past that,
-- private.apply_grade still records the filing but moves nothing in that league ('over_daily_filings'), and
-- the player only found out afterwards. The filing popups (js/views/file.js) call this first and warn.
--
-- It counts exactly as private.apply_grade does: counted 'filing'/'baseline' price events in the last
-- 24 hours plus counted pending moves (fair-play leagues apply moves an hour later). If one changes, change
-- the other. next_slot_at is when the oldest counted filing ages out, so the next one counts again.
create or replace function public.filing_allowance()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare v_uid uuid := auth.uid(); v_rows jsonb;
begin
  if v_uid is null then raise exception 'Please log in first.'; end if;
  select coalesce(jsonb_agg(x order by x->>'league_name'), '[]'::jsonb) into v_rows from (
    select jsonb_build_object(
      'league_id', lg.id,
      'league_name', lg.name,
      'limit', lg.rule_filings_day,
      'used', c.used,
      'remaining', greatest(lg.rule_filings_day - c.used, 0),
      'next_slot_at', case when c.used >= lg.rule_filings_day then c.next_slot end
    ) x
    from public.players pl
    join public.leagues lg on lg.id = pl.league_id
    cross join lateral (
      select
        (select count(*) from public.price_events pe where pe.player_id = pl.id and pe.event in ('filing','baseline')
           and pe.counted and pe.created_at > now() - interval '24 hours')
        + (select count(*) from public.pending_moves pm where pm.player_id = pl.id and pm.counted) as used,
        least(
          (select min(pe.created_at) + interval '24 hours' from public.price_events pe where pe.player_id = pl.id
             and pe.event in ('filing','baseline') and pe.counted and pe.created_at > now() - interval '24 hours'),
          (select min(pm.apply_at) + interval '24 hours' from public.pending_moves pm where pm.player_id = pl.id and pm.counted)
        ) as next_slot
    ) c
    where pl.user_id = v_uid
  ) s;
  return jsonb_build_object(
    'leagues', v_rows,
    'any_exhausted', exists (select 1 from jsonb_array_elements(v_rows) e where (e->>'remaining')::int = 0),
    'all_exhausted', jsonb_array_length(v_rows) > 0 and not exists (select 1 from jsonb_array_elements(v_rows) e where (e->>'remaining')::int > 0)
  );
end $function$;

revoke all on function public.filing_allowance() from public, anon;
grant execute on function public.filing_allowance() to authenticated;
