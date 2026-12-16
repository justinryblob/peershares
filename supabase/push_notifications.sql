-- Push notifications: PeerShares can notify a player's phone or computer while the site is closed.
-- NOT APPLIED YET. Two steps, both needed (README, "Push notifications"):
--   1. Run this file once in the Supabase SQL editor. It's one transaction, and safe to run again.
--   2. Deploy the sender, supabase/functions/push, with "Verify JWT" switched off.
-- Within about a minute of step 2 the sender makes its own key pair and saves it here. Until then push_key() returns
-- nothing and the site hides the switch (js/features/push.js). There are no keys or secrets to copy.
--
-- What is sent, only to devices where the player switched it on (Settings -> Notifications):
--   limit     your limit order filled
--   soon      at 5 PM, if you have something on your earnings calendar tomorrow
--   join      someone asked to join a league you run
--   approved  your own request to join a league was accepted
-- Notifications show on lock screens, so they never contain a mark or the name of a class.
--
-- How it works: triggers add rows to private.push_queue. A job runs every minute and, when something is due, calls the
-- sender, which collects it with push_claim, sends it, and reports back with push_done. Nothing is sent from 10 PM to
-- 7 AM or, on weekdays outside July and August, from 8:30 AM to 3:30 PM (Edmonton time): it waits until after.
-- Every trigger here swallows its own errors: a notification can never stop a trade or a join request.
--
-- To test it on yourself, switch notifications on, then run this with your username (it obeys the quiet hours too):
--   select private.push_add(user_id, 'join', 'Test', 'It works.', null, '#market', 'test') from public.accounts
--    where username = 'your_username';
-- To stop all sending: select cron.unschedule('peershares-push');

begin;

create extension if not exists pg_net with schema extensions;

-- ---------- tables (in private: the site can't reach them, only the functions below can) ----------
create table if not exists private.push_config (
  one boolean primary key default true check (one), -- a single row
  -- the job passes this to the sender and the sender passes it back, so nobody else can make the sender do anything
  secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  public_key text,
  private_key text,
  reminded_on date -- the last day the "tomorrow" reminders went out
);
insert into private.push_config default values on conflict do nothing;

create table if not exists private.push_subs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique, -- one browser on one device
  p256dh text not null,
  auth text not null,
  seen_at timestamptz not null default now()
);
create index if not exists push_subs_user on private.push_subs (user_id);

create table if not exists private.push_queue (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('limit', 'soon', 'join', 'approved')),
  title text not null,
  body text not null,
  league_id uuid, -- the league to open when it's tapped (null: whichever was open)
  hash text not null, -- the page to open
  dedupe text not null unique,
  send_after timestamptz not null,
  expires_at timestamptz not null,
  claimed_at timestamptz,
  tries integer not null default 0
);
create index if not exists push_queue_due on private.push_queue (send_after);
alter table private.push_config enable row level security;
alter table private.push_subs enable row level security;
alter table private.push_queue enable row level security;
revoke all on private.push_config, private.push_subs, private.push_queue from public, anon, authenticated;

-- ---------- what the site calls ----------
-- the key a browser needs to subscribe; null until the sender has run once
create or replace function public.push_key()
returns text language sql stable security definer set search_path = '' as
$function$ select public_key from private.push_config $function$;

-- switch notifications on for this device, or refresh it. A device belongs to whoever is logged in on it now.
create or replace function public.save_push_sub(p_endpoint text, p_p256dh text, p_auth text)
returns boolean language plpgsql security definer set search_path = '' as $function$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Please log in first.'; end if;
  -- the sender calls this address, so only the browsers' own push services are allowed
  if p_endpoint is null or char_length(p_endpoint) > 1000 or p_endpoint !~
    '^https://([a-z0-9-]+\.)*(googleapis\.com|google\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)/' then
    raise exception 'Notifications don''t work in this browser.'; end if;
  if coalesce(p_p256dh, '') !~ '^[A-Za-z0-9_-]{87}$' or coalesce(p_auth, '') !~ '^[A-Za-z0-9_-]{22}$' then
    raise exception 'Couldn''t switch notifications on. Try again.'; end if;
  insert into private.push_subs (user_id, endpoint, p256dh, auth) values (v_uid, p_endpoint, p_p256dh, p_auth)
    on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
      seen_at = now();
  -- at most 10 devices each: the ones not seen for longest go first
  delete from private.push_subs where user_id = v_uid and id not in
    (select id from private.push_subs where user_id = v_uid order by seen_at desc, id desc limit 10);
  return true;
end $function$;

-- switch it off for one of your devices, or for all of them (no endpoint: "Log out everywhere")
create or replace function public.remove_push_sub(p_endpoint text default null)
returns boolean language plpgsql security definer set search_path = '' as $function$
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  delete from private.push_subs where user_id = auth.uid() and (p_endpoint is null or endpoint = p_endpoint);
  return true;
end $function$;

-- ---------- queueing ----------
-- when something that happens at p_at may be sent: after the night, and after school
create or replace function private.push_when(p_at timestamptz)
returns timestamptz language plpgsql stable set search_path = '' as $function$
declare v timestamp := p_at at time zone 'America/Edmonton';
begin
  if v::time >= '22:00' then v := v::date + 1 + time '07:00';
  elsif v::time < '07:00' then v := v::date + time '07:00'; end if;
  if extract(isodow from v) < 6 and extract(month from v) not in (7, 8) and v::time >= '08:30' and v::time < '15:30' then
    v := v::date + time '15:30'; end if;
  return v at time zone 'America/Edmonton';
end $function$;

-- does nothing for a player with no devices switched on, or if the same thing (p_dedupe) is already waiting
create or replace function private.push_add(p_uid uuid, p_kind text, p_title text, p_body text, p_league uuid, p_hash text,
  p_dedupe text, p_expires timestamptz default null)
returns void language plpgsql security definer set search_path = '' as $function$
declare v_at timestamptz := private.push_when(now());
begin
  if p_uid is null or not exists (select 1 from private.push_subs where user_id = p_uid) then return; end if;
  insert into private.push_queue (user_id, kind, title, body, league_id, hash, dedupe, send_after, expires_at)
    values (p_uid, p_kind, p_title, p_body, p_league, p_hash, p_dedupe, v_at,
      coalesce(p_expires, v_at + interval '12 hours'))
    on conflict (dedupe) do nothing;
end $function$;

create or replace function private.push_on_limit()
returns trigger language plpgsql security definer set search_path = '' as $function$
begin
  perform private.push_add(new.user_id, 'limit', 'Limit order filled',
    format('%s %s %s at P$%s', case new.side when 'buy' then 'Bought' else 'Sold' end, new.shares,
      (select ticker from public.players where id = new.stock_id), to_char(new.fill_price, 'FM999,999,999,990.00')),
    new.league_id, '#portfolio', 'limit:' || new.id);
  return null;
exception when others then return null;
end $function$;
drop trigger if exists limit_orders_push on public.limit_orders;
create trigger limit_orders_push after update of status on public.limit_orders
  for each row when (new.status = 'filled' and old.status is distinct from 'filled')
  execute function private.push_on_limit();

create or replace function private.push_on_request()
returns trigger language plpgsql security definer set search_path = '' as $function$
begin
  perform private.push_add(l.created_by, 'join', 'Someone wants to join',
    format('%s (%s) asked to join %s.', new.display_name, new.ticker, l.name),
    l.id, '#league', 'join:' || l.id || ':' || new.user_id)
    from public.leagues l where l.id = new.league_id;
  return null;
exception when others then return null;
end $function$;
drop trigger if exists join_requests_push on public.join_requests;
create trigger join_requests_push after insert on public.join_requests
  for each row execute function private.push_on_request();

-- A request is removed when it's accepted, turned down or cancelled. This runs at the end of the transaction, when the
-- player exists only if they were let in. Being turned down sends nothing; the league just isn't in their list.
create or replace function private.push_on_answer()
returns trigger language plpgsql security definer set search_path = '' as $function$
begin
  -- the commissioner no longer needs a notice that was still waiting
  delete from private.push_queue where dedupe = 'join:' || old.league_id || ':' || old.user_id;
  perform private.push_add(old.user_id, 'approved', 'You''re in!',
    format('You can trade in %s now.', l.name), l.id, '#market', 'approved:' || l.id || ':' || old.user_id)
    from public.leagues l where l.id = old.league_id
     and exists (select 1 from public.players p where p.league_id = old.league_id and p.user_id = old.user_id);
  return null;
exception when others then return null;
end $function$;
drop trigger if exists join_requests_push_answer on public.join_requests;
create constraint trigger join_requests_push_answer after delete on public.join_requests
  deferrable initially deferred for each row execute function private.push_on_answer();

-- ---------- what the sender calls ----------
-- Both check the secret, and only the service role may run them.
-- Takes what is due. Something taken but never reported done (the sender crashed) is offered again after 5 minutes,
-- three times at most.
create or replace function public.push_claim(p_secret text)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare c private.push_config%rowtype; v_items jsonb;
begin
  select * into c from private.push_config;
  if p_secret is distinct from c.secret then raise exception 'Wrong secret.'; end if;
  if c.public_key is null then return jsonb_build_object('public_key', null, 'items', '[]'::jsonb); end if;
  with due as (
    select id from private.push_queue
     where send_after <= now() and expires_at > now() and tries < 3
       and (claimed_at is null or claimed_at < now() - interval '5 minutes')
     order by id limit 200 for update skip locked
  ), got as (
    update private.push_queue q set claimed_at = now(), tries = q.tries + 1 from due where q.id = due.id returning q.*
  )
  select jsonb_agg(jsonb_build_object('id', g.id, 'user', g.user_id, 'kind', g.kind, 'title', g.title, 'body', g.body,
      'league', g.league_id, 'hash', g.hash, 'ttl', ceil(extract(epoch from g.expires_at - now())),
      'subs', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh,
        'auth', s.auth)) from private.push_subs s where s.user_id = g.user_id), '[]'::jsonb)) order by g.id)
    into v_items from got g;
  return jsonb_build_object('public_key', c.public_key, 'private_key', c.private_key, 'items', coalesce(v_items, '[]'::jsonb));
end $function$;

-- finished notifications, and devices whose push service says they're gone
create or replace function public.push_done(p_secret text, p_ids bigint[], p_gone bigint[])
returns boolean language plpgsql security definer set search_path = '' as $function$
begin
  if p_secret is distinct from (select secret from private.push_config) then raise exception 'Wrong secret.'; end if;
  delete from private.push_queue where id = any (p_ids);
  delete from private.push_subs where id = any (p_gone);
  return true;
end $function$;

-- saves the sender's key pair the first time only: replacing it would break every device already switched on
create or replace function public.push_set_keys(p_secret text, p_public text, p_private text)
returns boolean language plpgsql security definer set search_path = '' as $function$
begin
  if p_secret is distinct from (select secret from private.push_config) then raise exception 'Wrong secret.'; end if;
  update private.push_config set public_key = p_public, private_key = p_private where public_key is null;
  return found;
end $function$;

-- ---------- the job, every minute ----------
create or replace function private.push_kick()
returns void language plpgsql security definer set search_path = '' as $function$
declare c private.push_config%rowtype; v_local timestamp := now() at time zone 'America/Edmonton';
begin
  select * into c from private.push_config;
  -- once a day from 5 PM: what's on your calendar tomorrow. Not sent any more after midnight, when it would be wrong.
  if v_local::time >= '17:00' and v_local::time < '22:00' and c.reminded_on is distinct from v_local::date then
    update private.push_config set reminded_on = v_local::date;
    perform private.push_add(e.user_id, 'soon',
        case when e.n > 1 then format('You have %s things on your calendar tomorrow', e.n)
             when e.kind = 'assignment' then 'You have an assignment due tomorrow'
             else format('You have %s %s tomorrow', case e.kind when 'exam' then 'an' else 'a' end, e.kind) end,
        'A good night for a study session.', null, '#study', 'soon:' || e.user_id || ':' || v_local::date,
        (v_local::date + 1)::timestamp at time zone 'America/Edmonton')
      from (select user_id, count(*) as n, min(kind) as kind from public.earnings_dates
             where due_on = v_local::date + 1 group by user_id) e;
  end if;
  delete from private.push_queue where expires_at <= now();
  if c.public_key is null or exists (select 1 from private.push_queue where send_after <= now() and tries < 3
       and (claimed_at is null or claimed_at < now() - interval '5 minutes')) then
    perform net.http_post(url := 'https://wyvzumzirhbltwpaelcm.supabase.co/functions/v1/push', body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', c.secret),
      timeout_milliseconds := 30000);
  end if;
  -- the scheduler logs every run and never clears the log: keep one day of this job's
  if extract(hour from v_local) = 4 and extract(minute from v_local) = 0 then
    begin
      delete from cron.job_run_details where end_time < now() - interval '1 day'
        and jobid in (select jobid from cron.job where jobname = 'peershares-push');
    exception when others then null;
    end;
  end if;
end $function$;

-- ---------- who may call what ----------
revoke all on function public.push_key() from public, anon;
revoke all on function public.save_push_sub(text, text, text) from public, anon;
revoke all on function public.remove_push_sub(text) from public, anon;
grant execute on function public.push_key() to authenticated;
grant execute on function public.save_push_sub(text, text, text) to authenticated;
grant execute on function public.remove_push_sub(text) to authenticated;
revoke all on function public.push_claim(text) from public, anon, authenticated;
revoke all on function public.push_done(text, bigint[], bigint[]) from public, anon, authenticated;
revoke all on function public.push_set_keys(text, text, text) from public, anon, authenticated;
grant execute on function public.push_claim(text) to service_role;
grant execute on function public.push_done(text, bigint[], bigint[]) to service_role;
grant execute on function public.push_set_keys(text, text, text) to service_role;
revoke all on function private.push_when(timestamptz) from public, anon, authenticated;
revoke all on function private.push_add(uuid, text, text, text, uuid, text, text, timestamptz) from public, anon, authenticated;
revoke all on function private.push_on_limit() from public, anon, authenticated;
revoke all on function private.push_on_request() from public, anon, authenticated;
revoke all on function private.push_on_answer() from public, anon, authenticated;
revoke all on function private.push_kick() from public, anon, authenticated;

do $cron$ begin
  if exists (select 1 from cron.job where jobname = 'peershares-push') then perform cron.unschedule('peershares-push'); end if;
  perform cron.schedule('peershares-push', '* * * * *', 'select private.push_kick()');
end $cron$;

commit;
