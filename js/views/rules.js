/* ---------- RULES ---------- */
function viewRules() {
  return `<div class="head"><h1>The prospectus</h1><p>Your grades are your stock. The game rewards getting better, not being the smartest person in class.</p></div>
  <div class="grid2"><div style="max-width:66ch">
   <h2 style="margin-top:10px">Your price</h2>
   <p>Everyone lists at P$100.00. Like a real stock, your price reacts to <b>surprises</b>, not to how smart you are. Each mark you file moves it in four ways:</p>
   <p><b>Surprise the market.</b> Your mark is compared to your usual in that subject: the plain average of your last 10 marks there (your league's commissioner can set anywhere from 5 to 50), measured in your normal swings. A student who usually bounces around 75% and gets 100% is a huge surprise, and the stock can double. Landing near your usual barely moves it: 90% on an 88% usual is about +5%. Small surprises shrink and big ones explode. Misses hit 15% harder than beats, so a steady 98% student who gets 82% can lose half their value.</p>
   <p><b>Momentum.</b> Beat your usual for real twice or more in a row in a subject and each beat is worth more, up to 60% extra. Comebacks snowball.</p>
   <p><b>Steady-performer drift.</b> Marks above 80% add a small, slow gain, like a blue-chip company growing a little every quarter. Getting 100% on a 99% usual is no surprise, so it's mostly this drift: about +3% on a test.</p>
   <p><b>Streaks that compound.</b> A mark of 95% or better when your usual is already 90%+ starts a streak. The bonus grows 25% with every one in a row: +2.5% on a test for the first, then +3.1%, +3.9%, +4.9%… up to +18.75% a test. Any mark under 95% resets it, and that slip usually costs a lot, because the market expected perfection.</p>
   ${
     pdLive()
       ? `<p><b>The market takes a moment.</b> Every stock has a fair value that only grades move. After a good mark, the price jumps ${PD.NOW_LO * 100}% to ${PD.NOW_HI * 100}% of the way there at once, then climbs the rest over the next several hours. How far it jumps, and how fast and bumpy the climb is, is different every time. Buying while it's still catching up gets it there sooner. A miss lands almost all at once, so there's no long slide.</p>`
       : `<p><b>The market overreacts.</b> Every stock has a fair value that only grades move. Right after a filing, the price overshoots, then bounces around the fair value for a day or so before it settles. Buy the dip, or sell the spike.</p>`
   }
   <p><b>Your subjects.</b> When you start, you pick the 3 to 10 classes you take and your current average in each, which becomes your starting usual, so your very first mark counts. You can only file grades, and create assignments, in those. Change them freely on your first day, then once every 30 days for a new semester.</p>
   <p>Marks are filed under assignments that everyone in the league shares. Find your assignment in the list, or create it if nobody has yet. Each assignment stays open for 5 days, and you can file on it once. League-mates can see how many people filed it, but never anyone's score.</p>
   <p><b>Mistakes happen.</b> Typed your mark wrong? You get one fix within an hour of filing. Wrong “out of”, a typo in the name, or a joke assignment? Anyone in the league can propose a fix. It's open for 48 hours and passes with 3 yes votes (or a majority in leagues under 6 people), as long as yes beats no. When it passes, every filing on that assignment is re-scored and the stocks get a correction on the tape. Deleting an assignment reverses the price moves its filings caused.</p>
   <p>Your first mark in a subject sets your usual for it, and only the drift counts that time. Under the standard “Fair play” rules, one filing can at most triple your price or cut it to a third, grades can lift it at most +${num(PRESETS.fair.daily_cap)}% (×${num(1 + PRESETS.fair.daily_cap / 100)}) in any 24 hours, and no price falls below P$5. Your usual never drops below 50%, so tanking marks on purpose can't set up an easy jump. And only marks that move your price in at least one of your leagues update your usual: filings past a league's daily limit are still recorded, but they don't change it.</p>
   <h2 style="margin-top:26px">Bigger tests move more</h2>
   <div class="scroll" style="max-width:640px"><table class="nosort"><thead><tr><th>Type</th><th class="n">Weight</th><th class="n">100% on a 75% usual</th><th class="n">90% on an 88% usual</th><th class="n">82% on a 98% usual</th><th class="n">5th 100% in a row</th></tr></thead><tbody>
    ${Object.keys(KIND)
      .map((k) => {
        const w = WEIGHTS[k],
          cell = (g) => {
            const r = cappedMove(g.raw, 1, 200);
            return `<td class="n ${cls(r)}">${mult(r)}</td>`;
          };
        return `<tr><td>${KIND[k]}</td><td class="n">×${w}</td>${cell(gradeMove(100, 75, 8, 1, w, 0))}${cell(gradeMove(90, 88, 5, 1, w, 0))}${cell(gradeMove(82, 98, 5, 1, w, 0))}${cell(gradeMove(100, 99.7, 5, 1, w, 5))}</tr>`;
      })
      .join('')}
   </tbody></table></div>
   <p class="hint">Fair-play rules, ${pdLive() ? 'where the price settles' : 'before the bounce'}. “Usual swing” here is 8 points for the 75% student and 5 for the others.</p>
   <h2 style="margin-top:26px">House rules</h2>
   <p>Each league's commissioner sets its house rules: grade scaling (from 0.5×, where every mark is worth half as much and stocks stay steady, up to ${RULE_INFO.grade_scale.max}×, where every mark counts ${RULE_INFO.grade_scale.max} times as much and stocks swing hard), how many filings a day move prices, the biggest rise from one filing (from +${RULE_INFO.move_cap.min}%, and drops are limited the same way: ×3 up means ÷3 down), the biggest rise from grades in a day, how long you hold before selling, the most shares of one player, how much of a student's earnings are paid out as dividends, and how many players the league holds (or no limit). Presets make it quick: <b>Fair play</b> (the standard numbers on this page), <b>Strict</b> for serious study pacts, and <b>Chaos</b> for anything-goes leagues. Every league shows its rules on its League page and in the public list, and every change is posted to its members. One limit is the same everywhere: 30 filings per person per day.</p>
   <h2 style="margin-top:26px">Leagues</h2>
   <p>You can be in up to 5 leagues at once: private ones with an invite code, and public ones anyone can join. Each league is its own economy with its own cash, prices and shareholders, so money never moves between leagues. Your grades belong to you, so one filing moves your stock in every league you're in. You can have a different name, colour, icon and motto in each.</p>
   <p>Whoever starts a league runs it as commissioner. They pick the starting cash (any amount from P$1,000 to P$1,000,000), can rename it, change its colour and description, make it public or private, limit it to players who sign in with Google, and remove players. When a stock leaves a league, every outside shareholder is paid the current price, so nobody loses an investment.</p>
   <h2 style="margin-top:26px">The index fund</h2>
   <p>Don't know who to back? Every league has an index fund that follows the whole league at once. When anyone's stock moves, the fund moves by that move divided by the number of players: in a 10-player league, a +6% filing lifts the fund +0.6%. Players joining or leaving don't move it. It pays no dividends and follows the league's hold time and share limit. The commissioner can close it to new buys; holders can always sell.</p>
   <h2 style="margin-top:26px">Market noise and trading pressure</h2>
   <p>Prices also wiggle a little on their own. Each league runs market noise on the commissioner's schedule (by default, up to ±1% every hour from 7 AM to 10 PM${pdLive() ? ', at a different time each hour' : ''}). Trading moves prices too: every share bought pushes the price up 0.05% and every share sold pushes it down, up to 5% per order. Your order fills at the average of the price before and after it, so buying and instantly selling earns nothing. Both kinds of push fade back toward the grade-based price over about a day, so grades still decide where a stock settles.${pdLive() ? ' The exception: buying a stock that is still climbing to its fair value after a good mark moves it there for good.' : ''}</p>
   <h2 style="margin-top:26px">Investing</h2>
   <p>You start with your league's starting cash and 20 founder shares of yourself. Buy shares of anyone in the league, including yourself, up to 500 shares of any one player under Fair play. You can sell shares 6 hours after you buy them (or whatever your league's house rules say), so the market rewards backing people, not flipping on news.</p>
   <p><b>Bear positions.</b> Some leagues let you bet that a stock will fall. You put up a stake and lock in the current price. When you close it, you get your stake back plus the percentage the stock dropped (a 20% drop pays 1.2×), or minus the percentage it rose. If the stock doubles, the position closes at P$0, so you can never lose more than your stake, and the most you can win is 2×. You can't take one on yourself, and nobody can see who holds bear positions, only each stock's total short interest.</p>
   <p><b>Strict</b> leagues never allow them. In <b>Fair play</b> and custom leagues they're off until the commissioner turns them on, and then: up to 15% of your net worth in bear positions, 10% against any one stock, 3 open at a time, P$1 a day per position, and each one closes itself after 7 days. You also can't open one on a player in the 6 hours after they file a grade. <b>Chaos</b> leagues have them on unless the commissioner turns them off, with no limits, fees or expiry. Opening a bear position and then seeing that player file a much lower grade soon after gets flagged for the league to review; if it's confirmed, the profit is taken back.</p>
   <h2 style="margin-top:26px">Getting paid</h2>
   <p><b>Dividends:</b> every Friday at the closing bell, each stock pays its shareholders out of its earnings. Earnings are hidden, and they grow with how strong the student is across all their classes, so a student on 100s pays far more per share than one on 70s. You only ever see dividends as a <b>yield</b>: the payout as a share of the price. If a stock's price runs far ahead of the student's marks, its yield drops; if a strong student's price crashes, its yield jumps, and that's a bargain. You're paid on shares you've held since Thursday's close, and the price drops by the dividend after it's paid, like a real ex-dividend date. Under Fair play, half of earnings are paid out; your league can set 0% to 100%.</p>
   <p><b>Honesty bonus:</b> every filing earns P$20, even a bad mark. Hiding bad grades doesn't pay.</p>
   <p><b>Study bonus:</b> pick a session from ${STUDY_MIN} to ${STUDY_MAX} minutes. Finish it to earn P$${STUDY_RATE} a minute in each of your leagues, plus a finish bonus that grows with the length (up to +50% for a 2-hour session) and a streak bonus of +5% for each session you finish in a row, up to +25%. Give up early and you get P$${STUDY_RATE / 2} a minute for the time you put in, but your streak resets. Bonuses cover up to ${STUDY_CAP} minutes a day. The timer only runs while the PeerShares tab is open and in front.</p>
   <h2 style="margin-top:26px">Privacy and fair play</h2>
   <p>Your actual scores are visible only to you. In Settings you can also hide your trades, holdings, classes and study sessions from other players; they'll see which of these you've hidden, but never the details. League-mates see the subject, the type and how much your price moved. You can file up to 30 marks in 24 hours; each league decides how many of those move its prices (8 under Fair play). You get one typo fix per filing within the hour, so enter real marks. It's an honour system, and the whole league is trusting your numbers.</p>
   <p>Sign up with a username and password, with no email or school info, or continue with Google. If you use Google, PeerShares keeps your Google email for signing in, but other players only ever see the username you pick. Names, mottos and league names are checked for rude words. PeerShares money is pretend and can't be bought or cashed out.</p>
  </div>
  ${(() => {
    const a = gradeMove(100, 75, 8, 1, 1.25, 0),
      ra = cappedMove(a.raw, 1, 200),
      fa = r2(100 * Math.exp(ra)),
      pk = r2(fa * Math.exp(GM.OVER * ra)),
      lo = r2(100 * Math.exp(PD.NOW_LO * ra)),
      mid = r2(100 * Math.exp(PD.NOW_AVG * ra));
    const s = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => {
        const g = gradeMove(100, 99.7, 5, 1, 1.25, n);
        return cappedMove(g.raw, 1, 200);
      }),
      tot = Math.exp(s.reduce((x, y) => x + y, 0));
    return `<div class="panel"><h2>Example: the comeback</h2><p>Your usual Science mark is <b>75%</b> and you normally swing about 8 points either way. You get <b>100%</b> on a test.</p>
   <p>That's 25 points above your usual, ${(25 / 8).toFixed(1)} of your normal swings: a big surprise.<br>Surprise: <b class="up">${pctT(lpct(a.core))}</b><br>Drift for a mark above 80%: <b class="up">${pctT(lpct(a.drift))}</b><br>Together that's ${pctT(lpct(a.raw))}, which the Fair play ×3 limit smooths to <b class="up">${pctT(lpct(ra))}</b>.</p>
   <p>Your fair value goes from P$100.00 to about <b>${money(fa)}</b>. ${
     pdLive()
       ? `Right away the price jumps to somewhere between ${money(lo)} and ${money(fa)}, usually around ${money(mid)}, then climbs the rest of the way to ${money(fa)} over the next several hours.`
       : `The market overshoots first, to around ${money(pk)} or higher in the next few hours, then bounces back down and settles near ${money(fa)} within a day or so.`
   }</p>
   <h2 style="margin-top:22px">Example: the streak</h2><p>Your usual is <b>99.7%</b> and you get <b>100%</b> on ten tests in a row.</p>
   <p>Each one is barely a surprise, but the streak bonus compounds: the 1st adds ${pctT(lpct(s[0]))}, the 5th ${pctT(lpct(s[4]))}, the 10th ${pctT(lpct(s[9]))}. Together that's <b class="up">×${tot.toFixed(2)}</b>. One 88% in the middle resets the streak and drops the stock by about 40%.</p>
   <h2 style="margin-top:22px">Example: dividends</h2><p>A top student and an average one each pay a dividend on Friday. The top student's earnings are about 5 times bigger. If both stocks cost the same, the top student's yield is 5 times higher. If the top student's price has already run up 5 times, both yields are the same.</p></div></div>`;
  })()}`;
}
