-- Allows the 12 profile icons added to ICONS in js/core/config.js (heart ... cup).
-- Applied live as migration more_icons on 2026-12-10.
-- Without this, saving a profile with one of them fails with
-- 'new row for relation "players" violates check constraint "players_icon_check"'.
-- Keep this list in step with the keys of ICONS.
alter table public.players drop constraint if exists players_icon_check;
alter table public.players add constraint players_icon_check check (icon = any (array[
  'star', 'bolt', 'leaf', 'rocket', 'book', 'atom', 'note', 'crown', 'flame', 'paw', 'planet', 'pencil',
  'heart', 'moon', 'sun', 'flask', 'dna', 'gem', 'snowflake', 'mountain', 'compass', 'gamepad', 'anchor', 'cup'
]));
