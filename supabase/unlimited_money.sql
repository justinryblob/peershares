-- (Almost) no ceiling on money: cash, prices, totals and net worth can grow to about 10^298.
-- Applied live as migration unlimited_money on 2026-12-10.
--
-- What limited it: money columns were numeric(14,2), which tops out just under P$1 trillion. In a Chaos league
-- that is easy to pass (a 999,999x fund on a player stock), and then any write of a bigger number fails with
-- "numeric field overflow": a sale that would leave cash above P$1 trillion, a trade total, a price event.
-- standings_no_overflow.sql kept the league_standings view from breaking by capping each total at about
-- +/- P$1 trillion, so the leaderboard showed every big fortune as P$1T.
--
-- What this does, all in one transaction (if any step fails, nothing changes):
-- 1. Every numeric column with a digit limit in the public and private schemas becomes numeric(300, s),
--    keeping its number of decimal places s. Up to 298 digits before the point is unlimited in practice,
--    and since the decimals stay the same, money still rounds to the cent exactly as before.
--    Why 300 and not more: browsers read numbers past about 10^308 as Infinity, so a bigger limit would let a
--    balance be stored that the site can't show or do maths with.
--    Raising the precision of a numeric column doesn't rewrite the table or its indexes, so this is quick.
-- 2. Postgres won't change a column type while a view reads that column, so those views (and any views built on
--    them) are saved, dropped and recreated with exactly the same definition, options (security_invoker),
--    owner, grants and comments. Digit-limited casts inside them, like ::numeric(14,2), are widened too.
-- 3. league_standings is recreated with its +/- P$1 trillion cap (standings_no_overflow.sql) raised to just
--    under the new limit, so a sum of several huge holdings can still never break the view (and the site).
-- 3b. Triggers that read a widened column (index_follow_price and lev_follow_price, on players.price) would
--    make Postgres refuse to change the column ("cannot alter type of a column used in a trigger definition"),
--    so they are saved, dropped and recreated with exactly the same definition around the change.
-- 4. Digit-limited casts and variables inside functions in public and private, like ::numeric(14,2) or
--    "v numeric(14,2)", are widened the same way. Nothing else in those functions changes.
--
-- What it leaves alone: the price limits in the game rules (a player stock between P$5 and P$1,000,000, and any
-- cap on a leveraged fund's price). Those limit one share's price, not how much anyone can own. The NOTICE lines
-- at the end list functions and constraints that still contain a number of 10+ digits, so any such cap is easy to find.
--
-- Run once in the Supabase SQL editor. Safe to run again: a second run finds nothing left to widen.

do $mig$
declare
  r record;
  g record;
  v_sql text;
  v_def text;
  v_new text;
  v_progress boolean;
  v_round int := 0;
  v_cols text;
  v_owner text;
  v_n int;
  -- numeric(p) or numeric(p, s) -> numeric(300) or numeric(300, s)
  c_re constant text := '\mnumeric\s*\(\s*\d+\s*(,\s*-?\d+\s*)?\)';
  c_to constant text := 'numeric(300\1)';
begin
  -- 1. digit-limited numeric columns in ordinary tables (not ones that belong to an extension)
  create temp table _mig_cols on commit drop as
  select c.oid as relid, n.nspname, c.relname, a.attnum, a.attname,
         regexp_replace(format_type(a.atttypid, a.atttypmod), c_re, c_to) as new_type
  from pg_attribute a
  join pg_class c on c.oid = a.attrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public', 'private') and c.relkind in ('r', 'p')
    and a.attnum > 0 and not a.attisdropped
    and a.atttypid = 'numeric'::regtype and a.atttypmod <> -1
    and ((a.atttypmod - 4) >> 16) & 65535 < 300
    and not exists (select 1 from pg_depend e where e.classid = 'pg_class'::regclass and e.objid = c.oid and e.deptype = 'e');

  -- 2. views that read those columns, plus league_standings, plus every view built on any of them
  create temp table _mig_views on commit drop as
  with recursive dep(oid) as (
    select distinct rw.ev_class
    from pg_depend d join pg_rewrite rw on rw.oid = d.objid
    join _mig_cols t on t.relid = d.refobjid and t.attnum = d.refobjsubid
    where d.classid = 'pg_rewrite'::regclass and d.refclassid = 'pg_class'::regclass and rw.ev_class <> d.refobjid
    union
    select c.oid from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'league_standings' and c.relkind = 'v'
    union
    select rw.ev_class
    from dep join pg_depend d on d.refobjid = dep.oid and d.refclassid = 'pg_class'::regclass and d.classid = 'pg_rewrite'::regclass
    join pg_rewrite rw on rw.oid = d.objid
    where rw.ev_class <> dep.oid
  )
  select c.oid, n.nspname, c.relname, c.relkind, c.reltype,
         pg_get_viewdef(c.oid) as def,
         array_to_string(c.reloptions, ', ') as opts,
         pg_get_userbyid(c.relowner) as owner,
         c.relacl as acl,
         obj_description(c.oid, 'pg_class') as cmt,
         (select coalesce(jsonb_object_agg(a.attname, d.description), '{}') from pg_description d
            join pg_attribute a on a.attrelid = d.objoid and a.attnum = d.objsubid
           where d.classoid = 'pg_class'::regclass and d.objoid = c.oid and d.objsubid > 0) as col_cmts,
         null::int as drop_order
  from (select distinct oid from dep) x join pg_class c on c.oid = x.oid join pg_namespace n on n.oid = c.relnamespace;

  for r in select * from _mig_views where relkind <> 'v' loop
    raise exception 'Materialized view %.% reads a money column; this migration only knows how to rebuild plain views.', r.nspname, r.relname;
  end loop;

  -- drop them, most dependent first: keep dropping whatever nothing else still needs
  loop
    exit when not exists (select 1 from _mig_views where drop_order is null);
    v_progress := false;
    for r in select * from _mig_views where drop_order is null order by oid loop
      begin
        execute format('drop view %I.%I', r.nspname, r.relname);
        v_round := v_round + 1;
        update _mig_views set drop_order = v_round where oid = r.oid;
        v_progress := true;
      exception when dependent_objects_still_exist then
        null; -- another view in the set still needs it; try again next pass
      end;
    end loop;
    if not v_progress then
      select string_agg(distinct pg_describe_object(d.classid, d.objid, d.objsubid), '; ') into v_def
      from pg_depend d join _mig_views w on d.refobjid in (w.oid, w.reltype)
      where d.deptype = 'n'
        and not (d.classid = 'pg_rewrite'::regclass
                 and exists (select 1 from pg_rewrite rr join _mig_views w2 on w2.oid = rr.ev_class where rr.oid = d.objid))
        and not (d.classid = 'pg_type'::regclass);
      raise exception 'Can''t rebuild view(s) % because something else depends on them: %. Nothing was changed.',
        (select string_agg(format('%I.%I', nspname, relname), ', ') from _mig_views where drop_order is null), v_def;
    end if;
  end loop;

  -- 3b. set aside triggers that read a column being widened (Postgres won't change the type under them)
  create temp table _mig_trigs on commit drop as
  select distinct t.oid, format('%I on %s', t.tgname, t.tgrelid::regclass) as name, pg_get_triggerdef(t.oid) as def,
         t.tgenabled
  from pg_trigger t join pg_depend d on d.classid = 'pg_trigger'::regclass and d.objid = t.oid
  join _mig_cols c on c.relid = d.refobjid and c.attnum = d.refobjsubid
  where not t.tgisinternal;
  for r in select * from _mig_trigs loop
    execute format('drop trigger %s', r.name);
  end loop;

  -- widen the columns, one ALTER per table
  for r in select nspname, relname,
                  string_agg(format('alter column %I type %s', attname, new_type), ', ' order by attnum) as cols
           from _mig_cols group by nspname, relname loop
    execute format('alter table %I.%I %s', r.nspname, r.relname, r.cols);
  end loop;

  -- 3b. put the triggers back exactly as they were (and disabled again if they were)
  for r in select * from _mig_trigs loop
    execute r.def;
    if r.tgenabled = 'D' then
      execute format('alter table %s disable trigger %I', split_part(r.name, ' on ', 2), split_part(r.name, ' on ', 1));
    end if;
  end loop;

  -- 3./2. recreate the views in reverse drop order (the ones others are built on come first)
  for r in select * from _mig_views order by drop_order desc loop
    if r.nspname = 'public' and r.relname = 'league_standings' then
      v_def := $v$
select p.id,
  p.league_id,
  p.cash,
  least(9.99e297, greatest(-9.99e297, coalesce(sv.v, 0) + coalesce(iv.v, 0) + coalesce(lv.v, 0)))::numeric(300,2) as stock_value,
  least(9.99e297, greatest(-9.99e297, p.cash + coalesce(sv.v, 0) + coalesce(iv.v, 0) + coalesce(lv.v, 0) + coalesce(bv.v, 0)))::numeric(300,2) as net_worth,
  least(9.99e297, greatest(-9.99e297, coalesce(iv.v, 0)))::numeric(300,2) as index_value,
  least(9.99e297, greatest(-9.99e297, coalesce(lv.v, 0)))::numeric(300,2) as lev_value,
  least(9.99e297, greatest(-9.99e297, coalesce(bv.v, 0)))::numeric(300,2) as bear_value
from public.players p
left join lateral (
  select sum(h.shares::numeric * s.price) as v
  from public.holdings h join public.players s on s.id = h.stock_id
  where h.owner_id = p.id) sv on true
left join lateral (
  select ih.shares::numeric * private.index_level(p.league_id) as v
  from public.index_holdings ih
  where ih.owner_id = p.id and ih.shares > 0) iv on true
left join lateral (
  select sum(lp.shares::numeric * f.price) as v
  from public.lev_positions lp join public.lev_funds f on f.id = lp.fund_id
  where lp.owner_id = p.id and lp.shares > 0) lv on true
left join lateral (
  select sum(private.bear_value(b.stake, b.open_price, s.price, b.fee_per_day, b.opened_at)) as v
  from public.bear_positions b join public.players s on s.id = b.stock_id
  where b.owner_id = p.id and b.status = 'open') bv on true
where p.league_id in (select private.my_leagues()) or public.am_i_admin()$v$;
    else
      v_def := regexp_replace(r.def, c_re, c_to, 'g');
    end if;
    execute format('create view %I.%I %s as %s', r.nspname, r.relname,
      case when coalesce(r.opts, '') <> '' then format('with (%s)', r.opts) else '' end, v_def);

    if r.owner <> current_user then
      execute format('alter view %I.%I owner to %I', r.nspname, r.relname, r.owner);
    end if;
    select pg_get_userbyid(relowner) into v_owner from pg_class where oid = format('%I.%I', r.nspname, r.relname)::regclass;

    -- grants: take away whatever default privileges just handed out, then put back exactly what was there
    for g in select distinct x.grantee
             from pg_class c, aclexplode(c.relacl) x
             where c.oid = format('%I.%I', r.nspname, r.relname)::regclass and x.grantee <> c.relowner loop
      execute format('revoke all on %I.%I from %s', r.nspname, r.relname,
        case when g.grantee = 0 then 'public' else quote_ident(pg_get_userbyid(g.grantee)) end);
    end loop;
    for g in select x.grantee, x.privilege_type, x.is_grantable
             from aclexplode(r.acl) x where pg_get_userbyid(x.grantee) <> v_owner loop
      execute format('grant %s on %I.%I to %s%s', g.privilege_type, r.nspname, r.relname,
        case when g.grantee = 0 then 'public' else quote_ident(pg_get_userbyid(g.grantee)) end,
        case when g.is_grantable then ' with grant option' else '' end);
    end loop;

    if r.cmt is not null then
      execute format('comment on view %I.%I is %L', r.nspname, r.relname, r.cmt);
    end if;
    for g in select key, value from jsonb_each_text(r.col_cmts) loop
      execute format('comment on column %I.%I.%I is %L', r.nspname, r.relname, g.key, g.value);
    end loop;
  end loop;

  -- 4. digit-limited casts and variables inside functions (CREATE OR REPLACE keeps grants and owner)
  v_n := 0;
  for r in select p.oid
           from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           join pg_language l on l.oid = p.prolang
           where n.nspname in ('public', 'private') and p.prokind in ('f', 'p') and l.lanname in ('plpgsql', 'sql')
             and p.prosrc ~* c_re
             and not exists (select 1 from pg_depend e where e.classid = 'pg_proc'::regclass and e.objid = p.oid and e.deptype = 'e') loop
    v_def := pg_get_functiondef(r.oid);
    v_new := regexp_replace(v_def, c_re, c_to, 'gi');
    if v_new <> v_def then
      execute v_new;
      v_n := v_n + 1;
    end if;
  end loop;

  raise notice 'Widened % column(s) in % table(s), rebuilt % view(s), recreated % trigger(s), widened casts in % function(s).',
    (select count(*) from _mig_cols), (select count(distinct relid) from _mig_cols), (select count(*) from _mig_views), (select count(*) from _mig_trigs), v_n;

  -- for review: game-rule caps written as big numbers (these are price limits and are left as they are)
  for r in select format('%s.%s', n.nspname, p.proname) as name
           from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'private') and p.prosrc ~ '\m\d{10,}' order by 1 loop
    raise notice 'Function % contains a 10+ digit number (a price cap?)', r.name;
  end loop;
  for r in select format('%s on %s', c.conname, c.conrelid::regclass) as name
           from pg_constraint c join pg_namespace n on n.oid = c.connamespace
           where n.nspname in ('public', 'private') and c.contype = 'c' and pg_get_constraintdef(c.oid) ~ '\m\d{10,}' order by 1 loop
    raise notice 'Check constraint % contains a 10+ digit number', r.name;
  end loop;
end $mig$;
