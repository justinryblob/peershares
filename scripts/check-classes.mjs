// Class-name collision check (part of `npm run lint`).
//
// Why: the ticker tape's "On the tape" items use the class .news (styled as .tape .news in css/shell.css). The
// What's new card then defined its own .news in css/news.css, a fixed-position card, and every tape headline turned
// into one: the tape could no longer measure itself, ran blank and stopped responding to swipes and the wheel.
//
// The rule: a class that one stylesheet styles on its own (a selector that is just `.name`, maybe with :hover,
// [attr] or a second class) belongs to that stylesheet. It's a collision when another stylesheet also styles that
// class (on its own or inside another selector). Liquid Glass and other setting overrides (selectors starting with
// :root[...] or html[...]) restyle classes on purpose and don't count.
//
// Some classes are shared components on purpose (buttons, ticker chips, lists...). They're listed in SHARED below.
// When this check fails:
//   - a new feature: give its classes a prefix of their own, like news-*, cal-*, lim-* (preferred);
//   - a class really meant to be shared between stylesheets: add it to SHARED with the reason.
import { readFileSync, readdirSync } from 'node:fs';

// prettier-ignore
const SHARED = new Set([
  // shared components and helpers, styled in more than one sheet on purpose
  'bar', 'big', 'btn', 'down', 'empty', 'fig', 'flat', 'hbadge', 'help-tabs', 'ic', 'icons', 'kinds', 'lg', 'list',
  'lv', 'muted', 'nav', 'note', 'num', 'panel', 'pc-iv', 'pc-leg', 'pill', 'scroll', 'seg', 'sr', 'sw', 'tag', 'tk',
  'toast', 'toggle', 'up', 'w', 'widgets',
]);

const dir = new URL('../css/', import.meta.url);
const owner = new Map(); // class -> stylesheets that style it on its own
const styled = new Map(); // class -> stylesheets that style it anywhere
const add = (m, k, f) => (m.get(k) || m.set(k, new Set()).get(k)).add(f);

for (const f of readdirSync(dir)
  .filter((n) => n.endsWith('.css'))
  .sort()) {
  const css = readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, group] of css.matchAll(/([^{}]+)\{/g))
    for (let sel of group.split(',')) {
      sel = sel.trim();
      if (!sel || sel.startsWith('@') || /^(from|to|[\d.]+%)$/.test(sel)) continue;
      if (/^(:root|html)\[/.test(sel)) continue; // theme and setting overrides
      for (const [, c] of sel.matchAll(/\.([a-zA-Z_][\w-]*)/g)) add(styled, c, f);
      const own = sel.match(/^\.([\w-]+)(?:[.:[][^\s>~+]*)?$/);
      if (own) add(owner, own[1], f);
    }
}

const problems = [];
for (const [c, mine] of owner) {
  if (SHARED.has(c)) continue;
  const others = [...styled.get(c)].filter((f) => !mine.has(f));
  if (mine.size > 1 || others.length)
    problems.push(
      `  .${c}: styled on its own in ${[...mine].join(', ')}${others.length ? `, and also used in ${others.join(', ')}` : ''}`,
    );
}
const stale = [...SHARED].filter((c) => !owner.has(c));
if (stale.length) console.warn(`check-classes: SHARED lists classes no stylesheet owns any more: ${stale.join(', ')}`);
if (problems.length) {
  console.error(
    `Class-name collisions between stylesheets (see scripts/check-classes.mjs):\n${problems.join('\n')}\n` +
      'Give the new feature its own class prefix (like news-*), or add the class to SHARED if it is meant to be shared.',
  );
  process.exit(1);
}
console.log(`check-classes: ${owner.size} classes, no collisions.`);
