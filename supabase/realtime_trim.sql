-- Live updates: stop publishing two tables the site never listens to.
--
-- Supabase Realtime reads every change to the tables in the supabase_realtime publication and checks it against the
-- open subscriptions. index_events (one row per index move, written about as often as price_events) and
-- petition_votes were published, but no page subscribes to either (js/app.js subscribe(): price_events, trades,
-- index_trades, lev_trades, lev_funds, league_log, join_requests, assignments, assignment_petitions). The site reads
-- both with normal queries, which this doesn't touch. Undo: alter publication supabase_realtime add table ...;
alter publication supabase_realtime drop table public.index_events;
alter publication supabase_realtime drop table public.petition_votes;
