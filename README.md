# PeerShares

A stock market where the stocks are your grades. Each player is a stock; filing a mark moves
their price based on how it compares to their own usual score, friends invest pretend money
(P$) in each other, and leagues compete on net worth. See [PRODUCT.md](PRODUCT.md) for the
product and [DESIGN.md](DESIGN.md) for the visual design.

The site is plain static files with **no build step**: GitHub Pages serves this folder as-is.
The backend is a Supabase project (Postgres, auth, realtime, one sign-up edge function).

## Run it locally

```sh
npm run serve        # or: python3 -m http.server 8000
```

Then open <http://localhost:8000>. Any static server works. Prefer a server over opening
`index.html` from disk: Google sign-in has to redirect back to an `http(s)` address.

The local copy talks to the **real** Supabase project, with real players. Use your own
account, and don't test sign-ups, trades or filings against other people's leagues.

### Smoke test (no login, no database)

```sh
npm run smoke        # then open http://localhost:8000/dev/smoke.html
```

`dev/smoke.html` loads the real `index.html` with every `css/` and `js/` file, but swaps supabase-js for
`dev/fake-supabase.js`: you're signed in to a made-up league of six players, and nothing reaches the live project.
Use it to check the shell (tape, bubble, glass lens), the views and new features quickly. Trades, limit orders and
the earnings calendar work in memory (gone on reload). `?nofeatures` pretends the database doesn't have the
calendar and limit-order functions yet (the site must hide them); `?move=JUNE:-8` moves JUNE's price two seconds
after start, to watch a limit order fill; `?push` fakes the browser's notification service, so the switch in Settings
works; add `#stock-JUNE` etc. to open a page. It only runs on localhost.

## Layout

```
index.html            markup only, plus a tiny inline script that applies the saved theme (and Liquid Glass) before first paint
PeerShares.jpg        logo / favicon
manifest.webmanifest  makes the site installable as an app (name, icons, opens without the browser bars)
icons/                app icons made from the logo (192 and 512 px, a padded "maskable" one for Android, iPhone)
sw.js                 service worker: opens the site from a saved set of its own files, shows notifications (see below)
css/                  one stylesheet per area, linked from <head> in cascade order
js/
  core/               load timing (psTiming), config + constants, formatting helpers, Supabase client + app
                      state (S), instant start (saved copy of the last load), small UI helpers
  auth.js             log in / sign up
  data.js             loading league + personal data from Supabase
  app.js              boot, header/nav, live price bubble, routing (location.hash -> view)
  charts.js           price charts (candles, line, area, bars)
  views/              one file per page: market, stock, portfolio, file (a grade), study, league,
                      rules, admin, settings, host (read-only admin market view), schools (onboarding)
  features/           things used across pages: key statistics, sortable tables, tutorial, help
                      button, admin player inspector, dashboard widgets, floating price bubble,
                      what's-new card, earnings calendar, limit orders, push notifications
  main.js             start-up: decides between the admin view and normal sign-in, then boots
supabase/             SQL migrations, run by hand in the Supabase SQL editor (a file that says NOT APPLIED YET at
                      the top is waiting for that)
  functions/push/     the edge function that sends push notifications (see below)
dev/                  smoke test: the real site on fake data (see above); not part of the app
scripts/              dev tools run by npm (check-classes.mjs: CSS class collisions)
```

### How the scripts fit together

The files in `js/` are **classic scripts that share one global scope** (no modules, no
bundler). A `const` or `function` declared at the top level of one file can be used from any
other file. Two rules follow from that:

1. **Order matters.** `index.html` loads them in a fixed order and `main.js` loads last, so
   by the time the app boots every function exists. Code that runs immediately when a file
   loads may only use things declared in that file or an earlier one.
2. **Top-level names must be unique across all files** (and can't reuse browser globals such as
   `top` or `location`): a clash is a syntax error that stops the second file from loading.
   `npm run lint` fails on clashes and on undefined names.

To add a file, create it under `js/` and add a `<script src="...">` line in `index.html`
before `js/main.js`. To add a stylesheet, add a `<link>` in `<head>`; later files win ties in
the cascade.

## How start-up stays fast

- **One round of requests.** `loadAll()` (js/data.js) starts the player's leagues, their personal data and the
  league they had open last time all at once, and fetches long histories' pages in parallel.
- **Instant start.** The last successful load is saved on the device (IndexedDB, `js/core/cache.js`). The next visit
  draws it straight away, before sign-in is even confirmed, with a thin moving bar at the top, then swaps in live
  data. Until then, anything that changes the game (every `sb.rpc` call except the loader's own) waits for the live
  data. The saved copy is deleted on log out.
- **Service worker (`sw.js`).** GitHub Pages lets browsers reuse files for only 10 minutes; after that each visit
  re-checks ~50 files before anything runs. `sw.js` opens the site from a saved, complete set of its own files
  (index.html and everything it links), re-downloads the set in the background after each visit and swaps it in
  whole. Old and new files are never mixed, and **a deploy reaches each player on their next visit**. It only
  touches the site's own files and is off on `localhost` (set `localStorage['ps-sw'] = '1'` to try it there).
  A hard reload (Shift+Reload) always bypasses it. To switch it off for everyone, replace `sw.js` with:
  ```js
  self.addEventListener('install', () => self.skipWaiting());
  self.addEventListener('activate', (e) => e.waitUntil((async () => {
    for (const k of await caches.keys()) await caches.delete(k);
    await self.registration.unregister();
  })()));
  ```
  and remove the `navigator.serviceWorker.register(...)` block at the end of `js/main.js`. (This also switches off
  everyone's push notifications. Deleting `sw.js` is not
  enough: browsers keep running the one they have.)
- **Measuring it.** On the real site, open the browser console and run `psTiming()`. It prints when the page files
  loaded, when the saved copy and the live data were on screen, and how many database requests were made.

## Push notifications

Players can switch on notifications per device (Settings → Notifications): a limit order filled, a new assignment on
the board in a class they take, a big rise or drop in a stock they own (8% or more once market noise and dividends are
taken out; checked every 10 minutes), something on their earnings calendar tomorrow (sent at 5 PM), someone asking to
join a league they run, and being let into a league. They never contain a mark or a class name, and wait until after
school and after the night.

The pieces: triggers and an every-minute job in `supabase/push_notifications.sql` decide what to send and when;
`supabase/functions/push/index.ts` sends it; `sw.js` shows it; `js/features/push.js` is the switch. To set it up:

1. Run `supabase/push_notifications.sql` in the Supabase SQL editor, then `supabase/push_more.sql` (assignments and
   price moves).
2. In the Supabase dashboard, Edge Functions → Deploy a new function → Via Editor: name it `push`, paste
   `supabase/functions/push/index.ts`, deploy, then switch off "Verify JWT" in its settings. (The job proves itself
   with a secret of its own that the database checks.)
   The function's URL must end in `/functions/v1/push`. Supabase suggests a random name, and renaming the function after
   deploying changes only its label, not its URL: if the URL is wrong, delete it and deploy a new one named `push`.

About a minute later the sender has made its keys and the switch appears in Settings. The top of the SQL file has a line
to send yourself a test, and one to stop all sending. If nothing arrives, look at the function's logs.

On iPhone and iPad this needs iOS 16.4 or later and PeerShares added to the home screen. Schools can block notifications
on managed Chromebooks.

## Tooling (optional)

Only needed for editing; the site itself never uses it.

```sh
npm install
npm run lint           # ESLint (catches undefined names, typos, dead code) + CSS class collision check
npm run format         # Prettier for js/, css/, dev/ and scripts/
npm run format:check
```

## Deploying

Push to `main`; GitHub Pages publishes the folder. Pages caches files for about ten minutes,
so right after a deploy a visitor's browser may briefly mix old and new files; a refresh fixes it.

Database changes are not deployed from here. Write them as a file in `supabase/` and run
them in the Supabase SQL editor.
