---
name: PeerShares
description: A grade-driven stock market for friends, played as a 1987 open-outcry trading floor run by high schoolers.
colors:
  ground: "#f3f4f5"
  ground-dark: "#000000"
  pinstripe: "#14161b0b"
  pinstripe-dark: "#ffffff0e"
  widget: "#ffffff"
  widget-dark: "#1c1c1f"
  well: "#eceef2"
  well-dark: "#2a2a2e"
  ink: "#14161b"
  ink-dark: "#f5f5f7"
  mute: "#61656f"
  mute-dark: "#9c9ea6"
  hairline: "#e3e5ea"
  hairline-dark: "#2e2e33"
  up: "#08844a"
  up-dark: "#34d17f"
  down: "#c4352d"
  down-dark: "#ff6b61"
  up-fill: "#00bf63"
  down-fill: "#e0524a"
  league-accent: "hsl(222 74% 33%)"
  league-accent-dark: "hsl(222 85% 74%)"
  league-band: "hsl(222 74% 41%)"
  league-band-dark: "hsl(222 68% 36.08%)"
  you-tint: "hsl(222 80% 95%)"
  you-tint-dark: "hsl(222 30% 17%)"
  tape: "#0b0b0c"
  tape-ink: "#e9ece4"
  tape-up: "#45e08f"
  tape-down: "#ff7d70"
  tape-flat: "#9aa0a6"
  slip: "#f7da45"
  slip-ink: "#1d1a0c"
  slip-rejected: "#fbe1de"
  stamp-red: "#b3241b"
  stamp-red-rejected: "#8f1d16"
  pen: "#c8281e"
  pen-dark: "#ff7a6b"
typography:
  display:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "clamp(48px, 7vw, 76px)"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "0em"
  headline:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "clamp(34px, 5vw, 52px)"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "0em"
  title:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "26px"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "0em"
  subtitle:
    fontFamily: "Figtree, system-ui, -apple-system, sans-serif"
    fontSize: "17px"
    fontWeight: 800
    lineHeight: 1.08
    letterSpacing: "-0.01em"
  numeral-timer:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "clamp(76px, 15vw, 150px)"
    fontWeight: 800
    lineHeight: 0.9
    letterSpacing: "-0.05em"
    fontFeature: "tnum"
  numeral-big:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "clamp(40px, 6.5vw, 64px)"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.035em"
    fontFeature: "tnum"
  numeral-widget:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "clamp(28px, 3.4vw, 38px)"
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: "-0.02em"
    fontFeature: "tnum"
  tape:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "17px"
    fontWeight: 700
    letterSpacing: "0.02em"
  slip-title:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "19px"
    fontWeight: 800
    letterSpacing: "0.02em"
  body:
    fontFamily: "Figtree, system-ui, -apple-system, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Figtree, system-ui, -apple-system, sans-serif"
    fontSize: "13px"
    fontWeight: 700
    letterSpacing: "0em"
  scrawl:
    fontFamily: "Permanent Marker, Comic Sans MS, cursive"
    fontSize: "19px"
    fontWeight: 400
    lineHeight: 1.1
rounded:
  stamp: "4px"
  slip: "6px"
  chip: "8px"
  segment: "10px"
  field: "14px"
  widget: "22px"
  sheet: "28px"
  pill: "999px"
spacing:
  gap-xs: "4px"
  gap-sm: "8px"
  gap-md: "12px"
  gap-lg: "16px"
  block: "32px"
  gutter: "max(4vw, 16px)"
  container: "1180px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.well}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "44px"
  button-buy:
    backgroundColor: "{colors.up-fill}"
    textColor: "#04140b"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "44px"
  button-sell:
    backgroundColor: "{colors.down-fill}"
    textColor: "#ffffff"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "44px"
  button-small:
    rounded: "{rounded.pill}"
    padding: "0 14px"
    height: "36px"
  input:
    backgroundColor: "{colors.well}"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    padding: "8px 14px"
    height: "46px"
  widget:
    backgroundColor: "{colors.widget}"
    textColor: "{colors.ink}"
    rounded: "{rounded.widget}"
    padding: "16px 18px"
  panel:
    backgroundColor: "{colors.widget}"
    textColor: "{colors.ink}"
    rounded: "{rounded.widget}"
    padding: "20px clamp(16px, 2.4vw, 24px) 22px"
  band:
    backgroundColor: "{colors.league-band}"
    textColor: "#ffffff"
  nav-link-active:
    backgroundColor: "#ffffff"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 14px"
    height: "38px"
  ticker-tape:
    backgroundColor: "{colors.tape}"
    textColor: "{colors.tape-ink}"
    typography: "{typography.tape}"
  order-slip:
    backgroundColor: "{colors.slip}"
    textColor: "{colors.slip-ink}"
    rounded: "{rounded.slip}"
    padding: "14px 16px"
  order-slip-inline:
    backgroundColor: "{colors.slip}"
    textColor: "{colors.slip-ink}"
    rounded: "{rounded.slip}"
    padding: "8px 12px 9px"
  order-slip-rejected:
    backgroundColor: "{colors.slip-rejected}"
    textColor: "{colors.slip-ink}"
    rounded: "{rounded.slip}"
  time-stamp:
    textColor: "{colors.stamp-red}"
    rounded: "{rounded.stamp}"
    padding: "0 6px"
  pen-note:
    textColor: "{colors.pen}"
    typography: "{typography.scrawl}"
  segmented-control:
    backgroundColor: "{colors.well}"
    textColor: "{colors.mute}"
    rounded: "{rounded.field}"
    padding: "4px"
  segmented-control-selected:
    backgroundColor: "{colors.widget}"
    textColor: "{colors.ink}"
    rounded: "{rounded.segment}"
    height: "40px"
  ticker-chip:
    rounded: "{rounded.chip}"
    padding: "1px 9px"
  live-pill:
    backgroundColor: "{colors.widget}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sheet}"
    padding: "10px 14px 10px 10px"
  sheet:
    backgroundColor: "{colors.widget}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sheet}"
    padding: "24px"
  tab-bar:
    backgroundColor: "#ffffffeb"
    textColor: "{colors.mute}"
    height: "52px"
---

# Design System: PeerShares

## Overview

**Creative North Star: "Trading Floor '87"**

PeerShares is a 1987 open-outcry trading floor run by high schoolers, played with a straight face and a wink. The ground is suit fabric: a cool grey (or true black) with a faint vertical pinstripe. Each league is a firm, and its hue is the firm's trading-jacket colour across the header band. Under the band a black ticker tape scrolls green and red moves and yellow "On the tape" headlines. Every confirmation comes back as a carbon-copy yellow order slip with a dashed tear line, a rotated red rubber-stamp time, and a red-pen scrawl in Permanent Marker.

The joke lives in the copy, the tape and the paper slips, never in the layout. Underneath, the app keeps a calm, fast widget/list/tab-bar shell: white (or graphite) rounded widgets, hairline lists, a bottom tab bar on phones. That lets a student check a price or file a mark between classes in seconds. Headlines, prices and tickers speak in Barlow Condensed, the voice of a quote board. Body text stays in friendly Figtree. The world rejects both the sober fintech app and the notebook costume; notebook paper is retired.

Voice is part of the system. Copy talks mock Wall Street: "leads the pit", "Greed is good.", "File an earnings report", "Hit the books", "The prospectus", "On the tape", "Closing bell". It never mocks a bad grade.

**Key Characteristics:**
- Pinstriped suit-fabric ground: light grey (#f3f4f5) or true black, with a 1px stripe every 16px.
- The league's jacket-colour band carries logo, league switcher, profile and nav in solid white.
- A black ticker tape scrolls continuously under the band, pausing on hover.
- Yellow carbon-copy order slips for every confirmation: toasts, trades, filed results, the trading-floor feed.
- Red-pen marker notes for cheeky asides ("you!", "chase 'em!", "top dog.").
- Barlow Condensed for anything a quote board would show; Figtree for everything you read.
- Up/down always paired with a filled triangle, never colour alone.

## Colors

Neutral suit-fabric grounds and quiet widgets, one league hue that changes per firm, a trading-signal green/red pair, and a tight paper set (slip yellow, stamp red, pen red) that only appears on slips and notes.

### Primary
- **Jacket Band** (league-band / league-band-dark): the league hue (`--lh`) at band lightness. It fills the header band only; text on it is solid white. In dark mode its lightness drops to 88% of the light value.
- **Firm Accent** (league-accent / league-accent-dark): eight lightness points darker than the band in light mode, a pale tint of the same hue in dark mode. Used for links, focus rings, carets, selection, and the active tab-bar item on phones.
- **Your Row Tint** (you-tint / you-tint-dark): a very pale (or very deep) wash of the league hue behind the player's own row, own assignment, and the "that's you" moments.

### Secondary
- **Order-Slip Yellow** (slip): the carbon-copy ticket colour. It stays the same in light and dark because the paper is physical. Slip ink (slip-ink) is a near-black olive.
- **Stamp Red** (stamp-red): the rubber-stamp time and the scrawl on a slip. It is fixed because it always sits on yellow paper. A rejected slip turns pale pink (slip-rejected) and its stamp darkens (stamp-red-rejected).
- **Tape Black** (tape) with **Tape Ink** (tape-ink): the ticker tape and the auth-screen big board. Tape moves use their own brighter pair (tape-up, tape-down, tape-flat) because they sit on black in both modes. "On the tape" headlines on the tape use slip yellow.

### Tertiary
- **Red Pen** (pen / pen-dark): Permanent Marker notes written on widgets and lists. The dark value is lifted so it still reads on graphite.
- **Trading Green / Red** (up, down / up-dark, down-dark): text and line colour for price moves on widgets.
- **Logo Green / Red** (up-fill, down-fill): the logo's candlestick colours, used as fills: Buy and Sell buttons, progress bars.

### Neutral
- **Suit Grey / True Black** (ground / ground-dark): the page ground, always with the pinstripe (pinstripe / pinstripe-dark) laid over it.
- **Widget White / Graphite** (widget / widget-dark): every widget, panel, list, table container, dialog and the live pill.
- **Well** (well / well-dark): inputs, segmented-control troughs, secondary buttons, empty states inside panels, row hover.
- **Ink** (ink / ink-dark): body text and the primary button fill. **Mute** (mute / mute-dark): labels, hints, timestamps. **Hairline** (hairline / hairline-dark): list and table dividers, ghost-button outlines.

### Named Rules
**The Three Jobs Rule.** League hue means "where you are", green/red means "which way it moved", player hue (`--h`) means "who". Never use the league accent for a price move, and never tint a ticker chip green because the stock is up.

**The Band Lightness Rule.** The band's lightness is never hand-picked. It comes from `--bl` (29 for league hues 35 to 195, 41 otherwise), and the light accent sits 8 points darker. Text on the band is solid white at full opacity. A new hue must clear 4.5:1 for white before it ships.

**The Fill-Versus-Line Rule.** Logo green and red (up-fill, down-fill) are fills behind dark or white text. Anything drawn as a line or as text on a widget uses `up` / `down`. On the black tape, use the tape pair.

**The Untinted Black Rule.** Dark mode is true black (#000) with graphite widgets (#1c1c1f). The pinstripe is the only texture; never tint the dark grounds toward the league hue.

**The Paper Is Paper Rule.** Slip yellow and stamp red belong to order slips, the tape's yellow headlines and nothing else. Slips stay yellow in dark mode. Red pen belongs to marker notes. None of these become button, link or chart colours.

## Typography

**Display Font:** Barlow Condensed 600–800 (with Arial Narrow, sans-serif)
**Body Font:** Figtree 400–800 (with system-ui, -apple-system, sans-serif)
**Scrawl Font:** Permanent Marker (with Comic Sans MS, cursive)

All three load from Google Fonts. The user explicitly accepted the CDN ("Google Fonts is fine"); the brief already allows Google Fonts alongside supabase-js. Automated captures could not render the faces, so screenshots show the fallbacks.

**Character:** A tall, tight quote-board condensed for anything that would be chalked or flashed on a floor, a warm round sans for everything you actually read, and a fat marker for the trader's red-pen asides.

### Hierarchy
- **Display** (800, clamp(48px, 7vw, 76px), 1): the wordmark on the auth screen.
- **Headline** (800, clamp(34px, 5vw, 52px), 1): the page h1. On the market it is the pit headline ("JUNE leads the pit this week").
- **Title** (800, 26px, 1.05): section h2s ("Your trades").
- **Subtitle** (Figtree 800, 17px): h3s inside panels.
- **Numerals** (Barlow Condensed 800, tabular): timer (clamp 76–150px), big price (clamp 40–64px), widget value (clamp 28–38px), stat values (clamp 20–26px), live-pill price (24px, 18px on phones).
- **Tape** (700, 17px, 0.02em): ticker tape text. Ticker chips use the same face at 800 and 1.08em.
- **Slip title** (800, 19px toast / 18px inline, 0.02–0.03em): the slip's order line ("BUY 3 JUNE @ 152.28", "Earnings filed").
- **Body** (400, 16px, 1.5): running text; heads cap paragraphs at 62ch, the auth lede at 32ch.
- **Label** (700, 13px, mute, sentence case): widget headings ("Your net worth"), table headers (600), stat captions.
- **Scrawl** (Permanent Marker 400, 19px default, rotated -2deg, pen red): marker notes; 15–17px on slips.

### Named Rules
**The Quote-Board Rule.** If a trading floor would flash it (headline, price, ticker, timer, slip title, tape), it is Barlow Condensed 800. If you read it as a sentence, it is Figtree.

**The Tabular Rule.** Every price, percentage, count and timer uses tabular numerals and does not wrap.

**The Sentence-Case Rule.** Labels are short sentence-case phrases in mute grey. The build has no uppercase, tracked-out labels, and none should be added. The only capitals are tickers and slip order lines, which are data.

**The Scrawl-Is-An-Aside Rule.** Permanent Marker is a short, cheeky aside of a few words ("you!", "top dog.", "ka-ching"). Never a heading, never a label, never something the player has to read to act.

## Layout

A centred column, max 1180px, with side padding of max(4vw, 16px). The band holds a bar row (brand, league switcher pushed left by auto margin, profile, actions) above a pill-nav row. The ticker tape runs full-bleed under it. Pages open with a head (h1 plus an optional 62ch paragraph), then a four-up widget grid (12px gaps) that drops to two up below 860px, with wide widgets spanning the full row. Detail pages use a 1.6:1 two-column grid (16px gap) that stacks below 860px; the filing panel goes sticky at 96px on desktop. Sections are separated by 32px; h2 to content is 12px.

Phones (720px and below): the nav leaves the band and becomes a fixed bottom tab bar (translucent widget colour, 18px blur, 52px targets, safe-area padding), and page padding grows to 110px at the bottom. At 600px and below, dialogs become bottom sheets, tables stack into label/value rows (labels from `data-l`, 8em column), and secondary columns hide. A sticky live pill (max 560px) floats 10px from the top. Toasts drop in top-centre on phones and top-right on desktop.

## Elevation & Depth

Mostly flat with tonal layering: widgets sit on the pinstriped ground with a barely-there two-part lift in light mode and none in dark (graphite on black does the work). Things that float over the page get big, soft shadows. Paper gets a short, dark cast shadow so the slip reads as a physical ticket lying on top.

### Shadow Vocabulary
- **Widget lift** (`0 1px 2px #14161b0d, 0 10px 30px -18px #14161b40`, light only): widgets, panels, lists, tables, auth card.
- **Live pill** (`0 1px 2px #0000000d, 0 12px 30px -14px light-dark(#14161b55, #000)`): the sticky live pill.
- **Selected segment** (`0 1px 3px #0000001f`): the chosen option in a segmented control.
- **Slip, floating** (`0 18px 40px -16px #000a`): toast slips.
- **Slip, inline** (`0 6px 14px -10px #0008`): slips set into lists and panels.
- **Sheet** (`0 30px 80px -20px #0008`, with a #0008 backdrop): dialogs and bottom sheets.
- **Big board** (`0 24px 50px -24px #000a`): the black sample board on the auth screen.

### Named Rules
**The Float-Means-Transient Rule.** Big, soft shadows belong only to things that float over the page (live pill, toasts, sheets). In-flow widgets stay near-flat, and flat in dark mode.

## Shapes

Two shape families side by side. The app shell is soft: widgets and panels at 22px, sheets, the auth card and the live pill at 28px, fields and segment troughs at 14px, segments at 10px, ticker chips at 8px, and every button, nav link and tag a full pill. The paper is crisp: order slips at 6px with a 2px dashed top edge (#1d1a0c40) as the carbon tear line, and a 4px-cornered, 2px-outlined stamp rotated -7deg. Marker notes tilt -2deg, and the second demo slip on the auth screen sits at -1.2deg. Tilt belongs to paper and pen only; widgets never rotate.

## Components

### Buttons
Rounded, tactile pills.
- **Shape:** full pill (999px), 44px tall, 20px side padding, 700 weight; small variant 36px tall, 14px padding, 14px text.
- **Primary:** ink fill, ground-coloured text; on hover it mixes 22% of the firm accent into the ink.
- **Secondary:** well fill, ink text; hover deepens the well by 7% ink.
- **Buy / Sell:** logo green fill with near-black #04140b text, logo red fill with white; hover darkens 10–12% toward black.
- **Ghost:** transparent with a 1.5px inset hairline; on the band, the outline is white at 35% and the hover is white at 12%.
- **Active / Disabled:** press scales to 0.97; disabled drops to 40% opacity.

### Ticker Chips
- **Style:** Barlow Condensed 800 ticker on a pale tint of the player's own hue (`--h`), with dark same-hue text (deep tint and pale text in dark mode), 8px corners, an optional stroke icon before the letters.
- **Use:** every mention of a player in lists, tables, the feed (fixed 86px wide), the live pill (pill-shaped there).

### Cards / Containers
- **Corner Style:** 22px (widgets, panels, lists, tables); 28px for the auth card and sheets.
- **Background:** widget white / graphite.
- **Shadow Strategy:** widget lift, light mode only.
- **Border:** none; lists and tables divide rows with 1px hairlines.
- **Internal Padding:** 16px 18px for widgets; 20px and clamp(16px, 2.4vw, 24px) for panels. Nested lists, charts and empty states drop their own card chrome inside a panel.

### Inputs / Fields
- **Style:** borderless well fill, 14px corners, 46px tall, 16px text, 600-weight 14px labels above.
- **Focus:** a 2.5px firm-accent outline flush to the field; global focus-visible is a 3px accent outline with a 2px offset.
- **Error:** down-red 600-weight message under the form.

### Navigation
- **Band (desktop):** white 700-weight 15px pill links on the jacket band; hover is white at 10%; the current page is a solid white pill with ink text. The league switcher is a transparent pill with a 1.5px white outline at 70%.
- **Tab bar (phones):** fixed bottom bar, translucent widget fill with blur, icon over an 11px label, mute by default, firm accent for the current page.

### Ticker Tape (signature)
A full-bleed black strip under the band: Barlow Condensed 700 17px, bold white tickers, green/red/grey moves, and yellow "On the tape:" headlines for the latest filings. It scrolls left over 45s on a loop, pauses on hover, and stops under reduced motion. It is hidden in the lobby.

### Order Slip (signature)
The carbon-copy confirmation ticket, used for every confirmation: toasts (trades, filings, payouts, study, other players' filings titled "On the tape"), the trade entries in the trading-floor feed, "Your trades" on the stock page, and the filed result on the file page.
- Slip-yellow paper, slip ink, 6px corners, dashed tear line on top.
- Left: a Barlow Condensed order line ("BUY 3 JUNE @ 152.28", "Earnings filed", "Closing bell"), a 600-weight message, and a stamp-red marker scrawl tilted -2deg.
- Right: the time as a rubber stamp, Barlow Condensed 800 in stamp red with a 2px stamp-red border, rotated -7deg at 85% opacity.
- Toasts drop in from above (0.5s, expo-out), stay 4.8s, and stack 8px apart. A rejected order turns pale pink, drops the scrawl, and darkens its stamp.

### Pen Note (signature)
A Permanent Marker aside in pen red, tilted -2deg, set inline after a name or value ("you!", "chase 'em!", "top dog.", "Big improvement!").

### Live Pill
A sticky floating widget (28px corners) showing a ticker chip, condensed price, change and a sparkline. It expands on tap into a 22px-cornered panel with a chart, three stats and actions (0.45s expo-out on rows and radius). During a study session it inverts to ink with a logo-green progress bar.

### Segmented Control
A well-filled 14px trough with 4px padding; options are 10px segments, mute at rest, and widget-white with ink text and a small shadow when selected. Used for log in/sign up, buy/sell, and assessment kinds.

### Liquid Glass (opt-in beta skin)
A second skin a player can switch on per device in Settings → Liquid Glass (off by default; a beta warning comes first). Everything lives in `css/glass.css` and only applies under `html[data-glass="on"]`, so the classic look above is untouched when it's off. While it's on, it deliberately overrides the Untinted Black and pinstripe rules:
- **Look:** Apple's Liquid Glass "clear slab" (macOS Control Center). Panels, the header, tape, live pill, buttons and the phone tab bar are near-transparent, with a bright white rim strong on the top and bottom edges, faint on the sides, and a dark hairline outside. Overlays (dialogs, toasts) use the frosted "regular" glass instead.
- **Glass slider:** Clear to Frosted in five snapping steps (`--g-f`, 0 to 1). More frost adds blur and tints the glass toward the text's opposite colour, so text stays readable.
- **Background:** Violet (default: `images/glass-default.jpg`, a 2560px JPEG loaded only when glass is on), Steel, Silver, Aurora, Ocean, Sunset, Black, White, a picked colour (with soft streaks so the glass has something to bend) or the player's own photo (resized, kept in localStorage `ps_glass_img`, never uploaded). Browsers can't read the device wallpaper.
- **Text:** Auto (black on light backgrounds, white otherwise), White or Black (`data-gink`).
- **Selected states** (current tab, primary buttons, chosen segment) are solid white pills, like a switched-on Control Center control.
- **Unchanged:** green/red for price moves and Buy/Sell (as tinted glass), the triangles, the type, and dark charts (shown as smoked glass).
- Respects the device's Reduce transparency setting (solid panels).
- **Floating Bubble and stock tables** each have their own glass, set apart from the page's (Settings → Liquid Glass, and for the bubble also by holding it): the same slider, backgrounds and text choice, plus See-through, which is the default for both. See-through means no panel at all; the bubble then keeps only a thin white outline (switchable). A picked background is drawn as is and the slider lays a frosted veil over it. On `<html>`: `data-fbbg` / `data-tbbg`, `data-fbink` / `data-tbink`, `data-fbline`, `--fb-f` / `--tb-f`; prefs `fbBg`, `fbOp`, `fbInk`, `fbColor`, `fbLine`, `tbBg`, ... Photos: `ps_glass_img_fb`, `ps_glass_img_tb`. With glass on, the bubble's own Look / opacity / tint options are replaced by these.
- **Toggles** (Buy/Sell and every other tab toggle, the header nav and phone tab bar, chart style and candle size, ranges, the File type picker, help tabs, Settings choices; `js/features/lens.js`): the chosen option's white pill is a glass lens. Tap or drag to another option and it lifts (grows, turns clear, magnifies what's under it), slides with a little spring, then settles back into a white pill. Reduce motion makes it jump.
- **Switches and sliders:** on/off switches (and, with glass on, the plain checkboxes, drawn as switches) lift their thumb into a clear lens while held and as they flip. The glass slider's end turns into a lens while dragged.
- **What's new card** (`js/features/news.js`, `css/news.css`): a dismissable card shown once per device after log-in for an update. Change `NEWS.id` and its text for the next one.

## Do's and Don'ts

### Do:
- **Do** lay the pinstripe (`repeating-linear-gradient(90deg, transparent 0 15px, var(--stripe) 15px 16px)`) over the ground on every screen, light and dark.
- **Do** send every confirmation back as an order slip: order line, message, scrawl, stamped time.
- **Do** set prices, tickers, headlines, timers and slip titles in Barlow Condensed 800 with tabular numerals.
- **Do** pair every green/red move with the filled triangle (rotated 180deg for down) and a screen-reader "up"/"down".
- **Do** derive band and accent from `--lh` and `--bl`; keep band text solid white.
- **Do** write copy in mock-Wall-Street voice ("leads the pit", "File an earnings report", "Hit the books", "The prospectus", "Closing bell") while keeping it kind about bad grades.
- **Do** keep the widget/list/tab-bar shell: 22px widgets, hairline lists, full-pill buttons, a bottom tab bar under 720px.

### Don't:
- **Don't** let the costume reach the layout: no skewed grids, torn-paper page edges, or rotated widgets. Tilt is for slips, stamps and marker notes only.
- **Don't** use slip yellow, stamp red or pen red for buttons, links, chart lines or league identity.
- **Don't** use the league accent for price moves, or green/red for identity.
- **Don't** tint the true-black dark ground toward the league hue.
- **Don't** bring back notebook paper (ruled lines, margins, binder holes); that world is retired.
- **Don't** add uppercase tracked labels or eyebrows above headings; labels stay sentence case and mute.
- **Don't** use Permanent Marker for headings, labels or anything the player needs to read to act.
- **Don't** let the tape run under reduced motion, or without pausing on hover.
