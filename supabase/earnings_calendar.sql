-- Earnings calendar: players mark upcoming tests and assignments ahead of time, and they show on the market page
-- and on each stock's page like earnings dates, so traders can position before a "report".
-- NOT APPLIED YET. Run once in the Supabase SQL editor (or as a migration). Safe to run again.
-- The site hides the calendar until these functions exist (js/features/calendar.js).
--
-- What players see: who, when, and the type (quiz, assignment, test, exam). The class and the name are shown only if
-- the player ticks "Show the class" when adding it, so someone who hides their classes keeps them hidden. Raw marks
-- are never involved. A date belongs to the account (like filings), so it shows in every league the player is in.
--
-- The table has row level security on and no policies: nobody reads or writes it directly. The functions below
-- (security definer) are the only way in, and each checks who is asking.

create table if not exists public.earnings_dates (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  subject text not null,
  kind text not null check (kind in ('quiz', 'assignment', 'test', 'exam')),
  title text check (title is null or char_length(title) <= 60),
  due_on date not null,
  show_subject boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists earnings_dates_user_due on public.earnings_dates (user_id, due_on);
alter table public.earnings_dates enable row level security;
revoke all on public.earnings_dates from anon, authenticated;

-- add a date to your own calendar: a class you take, from today (Edmonton time) to 120 days ahead
create or replace function public.add_earnings_date(p_subject text, p_kind text, p_due date, p_title text default null,
  p_show_subject boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare v_uid uuid := auth.uid(); v_subject text; v_title text := nullif(trim(p_title), '');
  v_today date := (now() at time zone 'America/Edmonton')::date; v_row public.earnings_dates%rowtype;
begin
  if v_uid is null then raise exception 'Please log in first.'; end if;
  if not exists (select 1 from public.players where user_id = v_uid) then raise exception 'Join a league first.'; end if;
  v_subject := private.norm_subject(p_subject);
  perform private.require_subject(v_uid, v_subject);
  if p_kind is null or p_kind not in ('quiz', 'assignment', 'test', 'exam') then
    raise exception 'Type must be quiz, assignment, test or exam.'; end if;
  if p_due is null or p_due < v_today or p_due > v_today + 120 then
    raise exception 'Pick a date from today to 120 days ahead.'; end if;
  if char_length(v_title) > 60 then raise exception 'Keep the name to 60 characters.'; end if;
  perform 1 from public.accounts where user_id = v_uid for update; -- one add at a time per account, so the cap holds
  if (select count(*) from public.earnings_dates where user_id = v_uid and due_on >= v_today) >= 30 then
    raise exception 'You can have 30 upcoming dates at once. Remove one first.'; end if;
  if exists (select 1 from public.earnings_dates where user_id = v_uid and subject = v_subject and kind = p_kind
               and due_on = p_due and coalesce(title, '') = coalesce(v_title, '')) then
    raise exception 'That one is already on your calendar.'; end if;
  insert into public.earnings_dates (user_id, subject, kind, title, due_on, show_subject)
    values (v_uid, v_subject, p_kind, v_title, p_due, coalesce(p_show_subject, false))
    returning * into v_row;
  return to_jsonb(v_row);
end $function$;

-- take a date off your own calendar
create or replace function public.remove_earnings_date(p_id bigint)
returns boolean language plpgsql security definer set search_path = '' as $function$
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  delete from public.earnings_dates where id = p_id and user_id = auth.uid();
  if not found then raise exception 'That date is not on your calendar.'; end if;
  return true;
end $function$;

-- every upcoming date of the players in a league you are in (from yesterday to 120 days ahead), soonest first.
-- player_id is the player's stock in that league. Class and name are left out unless the owner chose to show them.
create or replace function public.league_calendar(p_league uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $function$
declare v_uid uuid := auth.uid(); v_today date := (now() at time zone 'America/Edmonton')::date;
begin
  if v_uid is null then raise exception 'Please log in first.'; end if;
  if not exists (select 1 from public.players where league_id = p_league and user_id = v_uid) then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
        'id', e.id, 'player_id', pl.id, 'kind', e.kind, 'due_on', e.due_on, 'mine', e.user_id = v_uid,
        'show_subject', e.show_subject,
        'subject', case when e.show_subject or e.user_id = v_uid then e.subject end,
        'title', case when e.show_subject or e.user_id = v_uid then e.title end)
      order by e.due_on, e.id)
      from public.earnings_dates e
      join public.players pl on pl.user_id = e.user_id and pl.league_id = p_league
     where e.due_on between v_today - 1 and v_today + 120), '[]'::jsonb);
end $function$;

revoke all on function public.add_earnings_date(text, text, date, text, boolean) from public, anon;
revoke all on function public.remove_earnings_date(bigint) from public, anon;
revoke all on function public.league_calendar(uuid) from public, anon;
grant execute on function public.add_earnings_date(text, text, date, text, boolean) to authenticated;
grant execute on function public.remove_earnings_date(bigint) to authenticated;
grant execute on function public.league_calendar(uuid) to authenticated;
