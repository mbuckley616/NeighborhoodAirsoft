# The consistency audit (December 2026)

Michael's ask (local session, 2026-12-03): audit the game for consistency, or queue the audit for the producer. Eight
things he named:
1. bases, used on some maps and not others;
2. why some scenarios send you back to base when you are tagged and others don't;
3. whether the crew system makes sense, since it isn't clear when your crew comes along;
4. whether the "radar" works, and whether a Kingdom Hearts-style panel would be better (teammates' faces next to
   their lives);
5. whether the calendar should stay, since it seems to clash with the map in the room;
6. how scenarios are grouped and listed: one big list that feels corporate, with no whimsy;
7. other maps hidden inside a zone (the twins' backyard in Northcliff), which break "one zone, one map";
8. multiplayer room setup that works like Halo 3's custom games: pick a map from thumbnails, pick a game type, and so on.

This file covers what the game does today (main at v1.505, read from the code) and what is inconsistent. Each topic
becomes one question under `## Pending` in `docs/decisions.md`, headed **Audit N of 7**. The producer carries those to
Michael. Each question's options are there; this file has the evidence behind them. Topics 1 and 2 are one question,
because the answer to "should bases exist" depends on who comes back to them. That makes seven questions: audit 1 is §1–2, audit 2 is §3, and so on to audit 7, which is §8.

## 1–2. Bases and what a tag does

**What a "base" is today.** No scenario has a base field. There are three different things that look like bases:
- **Base markers.** Every team battle draws a blue disc with a ring and pennant, and a red one (`64-scenario-flow.js`,
  v1.34). The code calls them "purely decorative". On Winnmark and Bunratty they sit at your spawn and at the average of
  the enemy kids' anchors. The other maps set `teamBases`. One-life matches, defends, free-for-alls and infections draw none.
- **Where kids actually come back.** A tagged kid walks to his own start (`_spawnPos`) and comes back in from there. That
  is not the marker: Bellfield's blue marker is at (33, 0) while the blue flag stand is at (30.5, 0), and kids who walk
  back aim for neither.
- **Capture the flag's flag stands**, the only base that does something (scoring, returning, the 10 s hold).

**What a tag does: ten rules.**

| Rule | Where it applies |
|---|---|
| A kid is out for good: he walks off with his hand up and BBs pass through him (v1.264, Michael B) | 1v1s, attacks, one-life free-for-alls, a kid's last life |
| A kid has 3-5 lives; a tag costs one and he walks back to his start | every team battle, and `hollow_ffa` |
| Attackers come back without limit | every defend |
| Everyone comes back (99 lives) except the VIP | VIP ×2, capture the flag |
| **Your** lives are hits you soak where you stand; at zero you lose | every match not listed below |
| A tag costs one of your lives and you walk yourself home (D.48 B, v1.290) | Pickup Game, The Last Saturday, VIP, CTF |
| A tagger revives in place after 10 s; one tag on you loses | the 2 infections |
| A tag costs a life and you roll on | the 2 races |
| Your crew starts already tagged out (CLUTCH) | 2 matches |
| 3 s grace after a respawn, ended early by your own shot (D.49 A) | wherever you come back |

**What is inconsistent.**
- **Kids come back and you don't.** In every team battle except The Last Saturday, the other kids have 3-5 lives and walk
  back to their start, while you have one life (or a few hits you soak where you stand). This is the "some scenarios
  return to base and others don't" Michael noticed. In D.48 (20 Oct) he chose B, which steers the walk home only in the
  four kinds where you already come back. Option C, every team match with a spare life, was not picked.
- **Seth Picks Teams says what it doesn't do.** Its card reads "three lives for every kid, you too, respawning at your
  flags". In play, your three lives are three hits in place, with no `tagSendsHome`. The Pickup Game and The Last
  Saturday had this same mismatch, and Michael fixed it there (v1.221, v1.251).
- **Kid lives you can't see.** The ten Winnmark and Bunratty team battles give kids 3 lives by default. The scenario data
  never sets it, and 9 of their 10 descriptions don't mention it.
- **Free-for-alls.** `hollow_ffa` gives kids 5 lives; the other three are one life.
- **Defends.** Only `hollow_defend_south_fort` sends attackers to a separate respawn point; its night twin doesn't. In
  Hold the Bunker, one of the three attackers is out after one tag while the other two keep coming.
- **The briefing's "comes back" line** covers VIP and CTF only. The Last Saturday doesn't get it.
- The rules for kids' lives (v1.34, v1.36) and for defends and infections (v1.23, v1.25) predate `docs/decisions.md`.
  Michael never chose them; they were simply first.

**The tidy version.** Two kinds of match, and the ground tells you which one you're in:
- **Out is out**: 1v1 callouts, attacks, one-life free-for-alls, infections, defends for the defenders. One tag, you
  walk off, and no bases are drawn.
- **Lives**: every team battle, VIP, CTF, The Last Saturday, the Pickup Game, and defends for the attackers. Everyone
  (you too) has the same lives, and a tag sends the tagged kid to **his side's base**, a real one where the marker
  stands. The card and briefing show "♥ 3 lives, back to base" for everyone.

The risk is difficulty: giving you three lives in about 40 team battles makes them easier, so the kids' lives or numbers
would need re-tuning. The critic can measure that headless, as it did for the crew-first ladder.

## 3. The crew

**What exists.** The crew is five fixed kids (Eric, Sean, Nick, Alex, Diego). Each asks to join by text after a set
win. Since the crew-first ladder (D.57, v1.393–v1.415, `docs/crew_ladder.md`, Michael 22 Oct: "I don't feel like it's
clearly communicated WHY you only have them for some matchups"), every match carries a type chip:

| Chip | Line on the briefing | Matches |
|---|---|---|
| CREW | "Your crew's in: Eric, Sean and Nick." | about 45 summer team matches and defends, and 22 of the 24 season copies |
| NO CREW YET | "You're the new kid on Seth's street." | Winnmark's 10 solo matches, **even on a replay with a full crew** |
| 1V1 CALLOUT | "A callout. Your crew watches from the curb." | 11 duels |
| FREE-FOR-ALL | "Everybody for themselves. Crews don't count today." | 7 |
| CLUTCH | "Your crew's already out. It's on you." | 2: the crew stands tagged out on the sideline |
| SNUCK OUT | "You snuck out alone. Your crew's asleep." | 1 |
| (cart) | "Eric's driving. You shoot." | 1 |

The chip appears in three places: the map card, the briefing modal (with Bench and Bring buttons), and the loading
screen.

**Why it still isn't clear.**
- **Seven kinds is a lot to learn.** CLUTCH ("your crew is here but already out") and SNUCK OUT are rules a player has to
  decode. The chip is a small word among up to seven emoji badges (⚔ 🛡 🌙 🍂 ❄ ★ ⚑) on a text card.
- **Nothing shows who.** The card says CREW, but the faces of who is coming appear only once you open the briefing.
- **Once a match starts, your crew disappears into the list.** The in-match panel is one mixed list of every kid, with
  nothing marking your crew against street kids or the other side (see 4).
- **NO CREW YET is a lie on a replay.** Once you have five friends, the Winnmark solo matches still say you're the new kid.
- **Two season matches are mislabelled.** The Leaf-Pile Fort (1 v 3 hold) and The Treehouse in the Snow (1 v 2 hold) show
  1V1 CALLOUT, because their summer matches have no allies. This is a bug, filed under Found in play.

## 4. The "radar" and the teammate panel

**There is no radar or minimap in the game.** No code, decision or backlog item mentions one. Two things come close:
- **"Players on the Field"** (top right, `#rosterHud`, `updateRosterHud` in `74-gun-hud.js`). One list of every other
  kid in the match, with name, life pips (green for your side, red for theirs) and **a live distance in metres to every
  kid, enemies included**, even ones hidden behind a house in the dark. This is almost certainly the "radar".
  It is also a wallhack: it tells you how far each hidden enemy is, and that undercuts the night matches, the hiding
  rules and the hunting. It has no sections, no faces and no crew marking.
- **The loading screen's field map** ("Field Map — Starting Positions"): a top-down sketch of spawn dots, shown before
  BEGIN only.

**What could build the Kingdom Hearts panel.** `drawKidPortrait` (`96-phone.js`) already draws any kid's face, with
jersey colours, onto a small canvas, cached. It is used by the briefing lineup and the NEW TEAMMATE card. A party panel
would be: your side's kids along the bottom corner, each with a face, name and life pips, greying out when tagged and
showing "walking back" in a lives match. The other side would get a compact strip ("Seth's crew: 3 left", pips only, no
distances). This is a play-lane item (`74-gun-hud`, the HUD CSS in `index.html`).

## 5. The calendar

**What it is.** A calendar on the bedroom's north wall that opens a Summer 2003 modal (June–August, past days crossed
out, today ringed, 30 August ringed twice, red dots on the days you beat Seth's crew). After the summer it switches to
Fall 2003 or Winter 2003–04. The bed's "Today" row shows the same date. The choice behind it was "A light summer story
told in the bedroom" (Michael A, 12 Oct).

**What it does: nothing.** The date isn't a clock. `summerDayIndex()` works it out from how far up the zone ladder you
are and what share of that zone you've won. It doesn't advance on its own, gate any match, pick a match or set the
weather. The map table is the only place a match starts (D.74, Michael 28 Oct).

**Why it clashes.** The calendar says "Today is Tuesday 15 July". The map lets you replay a June match, jump between
zones, and open Fall and Winter tabs. So the room tells two stories about progress: *when* (the calendar) and *where* (the
map and its ladder), and only the map is true. The calendar's "today" also moves backwards in feel: replaying early
matches never changes it, and winning out of order can leap it forward.

## 6. How matches are listed

**What you see.** At the map table there is a paper SVG map with 8 pins on the left. Choosing a pin fills the right
column with a grid of 155 px text cards: number, matchup, type chip, emoji badges, a DONE or NEXT stamp, the title, a
meta line, pay and START. Locked cards show 🔒 and "Win #N to unlock". There are no pictures. There are 104 matches in
all: 78 summer (Winnmark 17, Bunratty 16, Northcliff 13, Hollow 12, the lot 6, the high school 4, the club 5, the store
5) and 24 fall and winter copies, behind Summer/Fall/Winter tabs.

**Why it feels corporate.** It is a grid of same-sized tiles, sorted by number, with 17 of them on one pin. Nothing on a
card is a picture of a place or a kid. The grouping within a zone is just ladder order, though the matches already fall
into stories: the captain's callout, the crew fights, holding the fort, night games, the showdown. The pieces to make it
playful already exist: the paper map style, `drawKidPortrait` for faces, and the shop's offscreen renderer (`54-fp-gear.js`),
which turns a 3D scene into a PNG and could make a thumbnail of each map.

## 7. Zones with other maps inside them

| Listed under | Map it plays on | Matches |
|---|---|---|
| Northcliff | Stoneglen Close: the twins' (Haden and Connor's) course | King of the Course, Hold the Bunker |
| Northcliff | Bellfield Court (its own map) | 5 summer and 3 winter |
| Northcliff | Northcliff Pool (its own map) | 2 |
| Inside Riverside Market | **Bunratty Court** | The Last Saturday |

Northcliff's 13 summer matches are on four maps. The zone header reads "Northcliff Trace · Northcliff / Martin's
Landing". Only each card's small meta line names the real place. Each one was Michael's call when it was made:
- the treehouse yard (2 Oct), reworked into the twins' course (16 and 22 Oct);
- "a map of its own for Bellfield Court" (10 Oct);
- "its own small map" for the pool (16 Oct).

Each was placed under Northcliff because that was the zone being built. The Last Saturday sits under the store because
it ends the ladder. Michael's answer (13 Oct) was "Bunratty court should be 'my street'", so it plays on Bunratty while
its card sits under a supermarket.

## 8. Playing with friends

**What exists.**
- **Online room.** Reached from the title's ONLINE button or the corkboard's PLAY ONLINE. HOST A ROOM gives a 4-letter
  code, and friends type it and press JOIN. The host sets a column of text-button rows: Where (open maps only), How many
  (1v1–4v4), When (day or night), Lives (1, 3 or 5), Clock, and Who sees it. Below that are the Blue and Red sides,
  MOVE HERE, a Kids picker for empty slots, and START. Guests see one sentence describing the match. Up to 8 people.
  **Teams only**: no free-for-all, CTF, VIP or infection online.
- **Co-op** ("have a friend over", from the phone). A friend fills one slot on your side of your campaign matches. CTF,
  VIP, free-for-alls, races and infections are excluded.
- **The room list** needs a matchmaker that is built (v1.460) but **not deployed**. It waits on Michael (D.2: deploy the
  Worker, paste its address). Until then, rooms join by code only.

**Against Halo 3's custom games.** Halo's lobby has a players column with emblems, and three big rows on the left (Game
type, Map, Options), each of which opens a picker with a large picture and a description. Ours has the same choices as a
stack of small text toggles. It has no map pictures, no players with faces, and only one game type. The pieces exist:
faces (`drawKidPortrait`), the offscreen renderer for thumbnails, and the Pickup Game board's free-for-all, which is
single-player today. Bringing game types online (free-for-all, CTF, VIP, infection over the network) is the big part and
cross-cutting, so it would be a Fable card. A Halo-style screen for what is online today is a contained play-lane job.

## How the answers fit together
- **§6, §7 and §8 share a thumbnail renderer** (a picture of each map). Whichever is built first should make it for all three.
- **§3 and §4 share the faces.** A party panel in the match and faces on the map cards answer "who's with me" in both places.
- **§1–2 changes difficulty across about 40 matches.** Build it before the critic's next difficulty pass, not after.
- **§6 and §7 are one map-screen pass.** If Bellfield, Stoneglen and the pool become pins of their own, the new listing
  should be designed with them in it. That pass touches the map screen, the pins, `PIN_SCENARIO_GROUPS`, the ladder and
  the season tabs, so it is a Fable card.
- Both builder lanes are dry today (3 Dec), so answers to audits 1–4 give them work at once.
