# CLAUDE.md

Guidance for Claude (and any other AI assistant) working in this repo. Read [README.md](README.md)
for the layout, [PRODUCT.md](PRODUCT.md) for what the game is and must stay, and
[DESIGN.md](DESIGN.md) before changing how anything looks.

## How changes get made

- **Edit the files in the repo and commit + push them with git yourself.** Don't hand the person a
  file to upload through the GitHub website, and don't ask them to copy-paste code into files. After
  each finished, checked change: `git add`, `git commit` with a clear message, `git push`. Don't wait
  to be asked.
- **Never produce a single combined `index.html`** (no "monofile"), and never paste CSS or JS back
  into `index.html`. New code goes in the right file under `js/` or `css/`.
- One logical change per commit. Say in the message what was wrong and what changed, in plain words.
- Push to the branch you're on. Don't force-push `main` or rewrite history that's already pushed.
  If the person wants a pull request, open one with `gh pr create`.
- Before committing, run `npm run lint` and `npm run format` (run `npm install` once first).
  Don't commit with lint errors.

## Structure rules (the site has no build step)

- `index.html` is markup only, plus the tiny inline theme script in `<head>`, which must stay inline so
  the saved theme applies before first paint.
- `js/` holds **classic scripts that share one global scope**, loaded in the order listed in
  `index.html`. `js/main.js` loads last and starts the app.
  - A top-level `const`/`let`/`function` in one file is visible in every other file.
  - Top-level names must be unique across all files, and can't reuse browser globals (`top`,
    `location`, ...). A clash is a syntax error that stops the second file from loading.
    `npm run lint` fails on clashes.
  - Code that runs immediately when a file loads may only use things declared in that file or an
    earlier one. Code inside functions can use anything.
  - New file: create it under `js/core`, `js/views` or `js/features`, then add a
    `<script src="...">` line to `index.html` **before** `js/main.js`.
- `sw.js` (service worker) saves index.html plus every file it links (`src=`/`href=` relative paths) as one set.
  A file the page loads some other way (built in JS) is not in the set; link new files from `index.html`. Keep
  `sw.js` at the site root, and never delete it to turn it off (see README).
- `css/`: one stylesheet per area, linked in `<head>`. Order is cascade order: later files win ties.
  New stylesheet: add a `<link>` in `<head>`.
- No frameworks, bundlers, ES modules or new CDN libraries unless the person asks for them.
  Asset URLs stay relative (`css/...`, `js/...`) because GitHub Pages serves from a subpath.

## Conventions in the code

- State lives in `S` (`js/core/client.js`). The admin read-only view uses `H` (`js/views/host.js`).
  The Supabase client is `sb`.
- Views are HTML template strings set with `innerHTML`. **Every piece of text from the database, the
  URL or the user goes through `esc()`**, attributes included. `toast()` and dialog titles use
  `textContent`, so pass them plain text, never `esc()`'d text.
- Use the shared helpers: `money`, `num`, `pct`, `pctT`, `tk`, `dialog`, `toast`, `busy`, `store`,
  `rulesOf`, `presetOf`.
- Numbers shown to players (presets, rule limits) come from `PRESETS` / `RULE_INFO` in
  `js/core/config.js`. Don't hard-code them in text.
- Start-up data: each load in `js/data.js` is split into `...Queries` (the requests) and `apply...` (turning results
  into `S`). A copy of the last load is saved on the device and replayed on the next visit (`js/core/cache.js`).
  **If you add, remove or reorder a query in `mineQueries`, `personalQueries` or `leagueQueries`, bump `SNAP_V`**
  so old saved copies are ignored. Game-changing actions must go through `sb.rpc` (it holds them until live data
  is in); don't write to tables with `.insert`/`.update` directly. RPCs that are part of the start-up load itself
  (`...Queries`, `leagueExtras`) use `rpcNow` instead: with `sb.rpc` they'd wait for the load they belong to, forever.
- The price maths in `gradeMove` / `cappedMove` mirrors functions in the database. Don't change one
  side without the other.
- CSS classes of a new feature get a prefix of their own (`news-*`, `cal-*`, `lim-*`), never a bare common word:
  two stylesheets styling the same class broke the ticker tape once. `npm run lint` runs
  `scripts/check-classes.mjs`, which fails on a class owned by one stylesheet and styled by another.
- A feature that needs a new database function stays hidden until the function exists (see `leagueExtras` /
  `fnMissing` in `js/data.js`), because the owner applies the `.sql` file later.
- Admin view (`#host`): writes are blocked by the wrapper in `js/core/client.js` (`ADMIN_READS` /
  `ADMIN_WRITES`). Anything that calls the backend another way (`fetch`) must check `H.on` itself.

## Backend and data

- The site talks to the **live** Supabase project with real students. Never sign up, trade, file
  grades or change settings in someone else's league to test something, and never run scripts
  against it.
- Database changes aren't deployed from this repo. Write them as a new `.sql` file in `supabase/`
  that the owner runs in the Supabase SQL editor, and say so in the commit message.
- `SB_KEY` is the publishable key and is meant to be public. Never add a service-role key or any
  other secret to the repo.
- The supabase-js `<script>` tag has an `integrity` hash. When changing its version, recompute it:
  `curl -sL <url> | openssl dgst -sha384 -binary | openssl base64 -A`.

## Checking your work

- `npm run smoke`, then open http://localhost:8000/dev/smoke.html: the real site on a made-up league with no
  login and no database (`dev/fake-supabase.js`). Check new screens and interactions there first. A feature
  backed by a new database function needs a fake of that function in `dev/fake-supabase.js`.
- `npm run serve`, then open http://localhost:8000. Use your own account only.
- Test on a phone-sized window and a desktop one, in light and dark theme. Use is split evenly
  between phones and school Chromebooks.
- Keep PRODUCT.md's principles: improvement over ranking, never show another player's raw score,
  no profiting from a friend's bad mark, colour never the only up/down signal, respect reduced motion.
