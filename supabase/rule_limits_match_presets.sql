-- Let the house rules the site offers actually save: Chaos, and even the Fair play preset, were being rejected.
--
-- What was wrong: public.set_league_rules accepts the ranges the site shows (filings 1 to 1,000,000 a day, biggest rise
-- per filing 15% to 1,000,000%, per day 100% to 1,000,000%, position cap 50 to 1,000,000,000, grade scaling 0.5x to 10x),
-- but older check constraints on public.leagues still allowed far less (30 filings, 400%, 900%, 5,000 shares, 2x).
-- So the UPDATE inside set_league_rules failed with 'violates check constraint "leagues_rule_..._check"':
--   * Chaos (no limits) could never be saved, so a new Chaos league stayed Fair play;
--   * the Fair play preset itself (+1000% a day) broke the 900% daily limit;
--   * grade scaling above 2x failed.
-- After this, the table allows exactly what set_league_rules (and RULE_INFO in js/core/config.js) allows.
-- Every existing league is already inside the new, wider ranges, so nothing needs updating.
-- The price maths already handles the extremes: prices stay between P$5 and P$1,000,000 (private.apply_grade).

alter table public.leagues drop constraint if exists leagues_rule_filings_day_check;
alter table public.leagues add constraint leagues_rule_filings_day_check
  check (rule_filings_day >= 1 and rule_filings_day <= 1000000);

alter table public.leagues drop constraint if exists leagues_rule_move_cap_check;
alter table public.leagues add constraint leagues_rule_move_cap_check
  check (rule_move_cap >= 15 and rule_move_cap <= 1000000);

alter table public.leagues drop constraint if exists leagues_rule_daily_cap_check;
alter table public.leagues add constraint leagues_rule_daily_cap_check
  check (rule_daily_cap >= 100 and rule_daily_cap <= 1000000);

alter table public.leagues drop constraint if exists leagues_rule_position_cap_check;
alter table public.leagues add constraint leagues_rule_position_cap_check
  check (rule_position_cap >= 50 and rule_position_cap <= 1000000000);

alter table public.leagues drop constraint if exists leagues_rule_grade_scale_check;
alter table public.leagues add constraint leagues_rule_grade_scale_check
  check (rule_grade_scale >= 0.5 and rule_grade_scale <= 10);
