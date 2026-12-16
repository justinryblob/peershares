# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

High school students (ages 15–18) in Alberta: the owner's younger sibling and their friends, plus anyone they invite. They play in small leagues of friends and classmates, checking in when a mark comes back, between classes, or while studying. Use is roughly equal between phones and school Chromebooks/laptops. The site must work on school networks where game sites such as Roblox are blocked.

## Product Purpose

PeerShares turns school grades into a stock market. Each player is a stock; filing a mark moves their price based on how it compares to their own usual score in that subject, so improvement matters more than raw ability. Friends invest in each other with pretend money, earn dividends when friends improve, and compete on net worth. Success means students log marks honestly, cheer each other on, and study more.

## Positioning

The price is driven by self-improvement against your own baseline, not by absolute grades or by trading hype. There is no short selling, so nobody profits from a friend's bad mark. Raw scores stay private; only price moves are public.

## Operating Context

- Hosted as static files (`index.html`, `css/`, `js/`, `PeerShares.jpg` logo; no build step) on a free static host (GitHub Pages), backed by a Supabase project (Postgres, auth, realtime, one edge function for sign-up).
- Accounts are username + password only; no emails or school info are collected.
- Leagues: up to 5 per account, private (invite code) or public; each league is a separate economy. A commissioner (league creator) manages settings and can remove players.
- Grades are filed under shared assignments created by players; assignments close 5 days after creation; one filing per person per assignment; one filing moves the player's stock in every league.
- Study timer (15/25/45 min) that pauses when the tab is hidden; pays a capped bonus.

## Capabilities and Constraints

- Core screens: login/sign-up, leagues hub, market (league index chart, movers, earnings calendar of the next two weeks, all stocks), stock page (price chart, trade panel with limit orders, upcoming and past earnings reports, shareholders), portfolio (holdings, open limit orders), file a grade (assignment board + filing panel), study timer, league (standings, invite code, settings, activity feed), how it works.
- Pretend currency "P$". Prices start at P$100; starting cash P$5,000 / 10,000 / 25,000 per league.
- Must run as plain static files with no build step, loading only CDN libraries (supabase-js) and Google Fonts.
- Optional notifications, off until a player switches them on for a device: limit order filled, a new assignment in one of their classes, a big rise or drop in a stock they own (never market noise), something on their calendar tomorrow, join requests and approvals. Never a mark or a class name (they show on lock screens), never a friend's bad mark, and none at night or during school.
- Light and dark appearance follow the device setting. An optional Liquid Glass look (beta: see-through glass panels over a chosen background) can be switched on per device in Settings. The Floating Bubble and the stock tables have their own glass settings. A one-time, dismissable "what's new" card tells players about updates like this after they log in.

## Brand Commitments

- Name: PeerShares.
- Logo: a bold black "A" with green and red candlestick bars rising into a green plus (an A+ that is also a stock chart). The mark is kept; its colours may adapt to the design.
- Voice: plain, friendly, a little cheeky; never mocking a bad grade.

## Evidence on Hand

- Logo file `PeerShares.jpg` in the GitHub repository (not in this workspace).
- No testimonials, user counts, or press exist; none may be invented.

## Product Principles

1. Improvement over ranking: every screen should make getting better feel like winning.
2. Rooting for each other: social features reward support, never schadenfreude.
3. Private marks, public progress: never expose a raw score.
4. Honest by design: filing should be quick and the system should make lying harder, not easier.
5. Fast between classes: every common task (check prices, file a mark, start a timer) works in seconds on a phone.

## Accessibility & Inclusion

Readable on small phones and low-end Chromebooks; colour is never the only signal for up/down (arrows accompany green/red); respects reduced-motion settings.
