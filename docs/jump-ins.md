# Jump-ins and clips

Drafted by Claude (chat) on 5 Dec 2026 from Michael's words the same day. His approval of the pull request that adds this file is his word on it; until then it is a proposal.

## Why

Michael works full time and tests in what is left. Asked what stops him playtesting (chat, 5 Dec 2026):

> "Honestly if we can add 'jump-in' links that would be HUGE. That is my biggest pain point by far. And recordings to react to would be incredible as well. […] It's just the tedium of grinding to get to certain areas in each game to even begin testing them. If I can immediately test them, this pain point vanishes."

itch.io plays the game inside a frame that does not pass the address's query along, so jump links use the copy GitHub Pages serves from `main` (the same files). So: nobody asks Michael to play through the game to judge one thing. Every request for his eyes carries a link that puts him in that moment, and where it helps, a short clip he can watch on his phone.

## A jump point

A jump point is a named, saved setup that puts a player in one moment of the game within a few seconds of opening a link on the GitHub Pages build:

`https://mbuckley616.github.io/NeighborhoodAirsoft/?jump=<id>`

`?jump` with no id shows the list, one line each, as buttons.

Every id in `SCENARIOS` is a jump id: `?jump=<scenario id>` starts that match past its lock and its intro. Options ride on the address: `&gun=<id>`, `&crew=all|none|<names>`, `&time=day|night`, `&lives=<n>`, and `&at=<spot>` for a named spot on that map (the maps lane names them: `edge-road`, `treehouse`). Named extras live in `JUMPS`: `first-night` (a new game's opening card and the bedroom), `shop`, `workbench`, `mirror`, `map`, `map-summer` (the summer one match short, the season tabs locked; v1.542), `phone`, `lobby` (the friends' room). A jump may carry a `demo`: a few seconds of scripted input for the clip.

Rules:
1. **It is the tests' own door, in the game.** `jumpTo(id, opts)` is lifted from the harness's `g.scenario(id)`; the boot calls it when the address carries `?jump=`. It changes only core files (`98-boot`, `64-scenario-flow`, `60-scene-entry`), so it is the play lane's; the named spots are the maps lane's.
2. **It never touches the real save.** A jump runs on `DEFAULT_PERSIST` with everything unlocked, kept in memory and never written to `SAVE_KEY`. The player's save reads the same before and after.
3. **It opens ready to play.** No title, no opening cards, no scenario intro. A small banner at the top for about six seconds: the jump's name, the version, and the question being asked. One key restarts the jump.
4. **It starts the same way every time.** A fixed seed for `gameRandom`, so two looks see the same match and a clip matches its link.
5. **It works on the build GitHub Pages serves.** The link is what Michael taps.
6. **One suite boots them all.** `jumps` opens every scenario id and every named extra and checks each reaches play with no page error. Basic, not bulletproof.

## The first jump points

Every scenario by its id, the seven named extras above, and two or three named spots a map (each map's base, its busiest lane and the edge the critic last flagged). Then one for whatever each new version builds (below).

The spots (v1.535, D.113): every match has `base` (your base, or your start), `their-base` (3 m short of theirs, or of their huddle) and `lane` (halfway between the sides, facing them), worked out from the match; the maps' own are in `JUMP_SPOTS` (`24-scenarios`), by scene builder: `edge-road` (Bunratty, Northcliff, the pool), `edge-meadow` (the Hollow), `edge-lawn` (Winnmark's bulb, the lot, Stoneglen) and `umbrella` (Bunratty). `&at` with a spot the match has not got leaves you at your start, and the banner lists the ones it has.

## The standing rule for every session

A version whose devlog file has anything under **Still open** that only a person can judge names the jump for it, adding a spot when none fits: `jump: <scenario id>&at=edge-road`. A request for Michael's eyes without a jump id is not finished, unless the thing cannot be jumped to, and then the entry says why. This starts once the mechanism is on main.

A jump link shows `main`, which a merged PR reaches within minutes.

## The playtest list (the producer)

Playtests are their own list, apart from decisions (Michael, chat, 5 Dec: "Could we also have a tab logging needed playtests in the control rooms … I want to differentiate it from the 'decisions' lists a bit."). The control room's **Playtests** tab shows the collection `jumpins`, one document a playtest, never a `decisions` card:

`{title, question, jump, jump_url, clip_url, refs, status: needed|played|dropped, asked, batch, answer: {key: good|off|broken, note, at}, frames: {median, worst}, rank, filed_at, filed_to, slack_ts}`

- `title`: what to look at, in a few plain words. `question`: one sentence a player can answer after two minutes ("Do the kids at the treehouse feel like they are hunting you, or waiting for you?").
- `jump` and `jump_url`: the jump id and its hosted link. `clip_url`: the clip, when one exists. `refs`: the sessions it covers.
- The tab lists what is `needed` first, each with **Jump in** and **Clip** buttons, three answers (good, off, broken) and a note box; under it, the log of what was `played`, newest first, with his answer.

Once a week, for the first run after 08:00 Central on Saturday, the producer adds a batch of at most five: the changes since the last batch that most alter how the game plays or looks, not the newest. The batch is one Slack message listing them with their links, not one message each; he may answer there or on the tab. An answer of off or broken is filed as his note in the backlog in his words; good closes the item's wait for eyes. Playtests are not decisions and not stalls: they are not counted among the decisions waiting on him, never nudged and never raised as blockers, and one still `needed` when the next batch goes out is set `dropped` (its item still waits for eyes). A merge card that waits for his look carries a jump link the same way. When the producer has filed an answer it sets `filed_at` and `filed_to` (where it went), which ends the page's Undo. The tab has been on the control room's page since 5 Dec 2026; it shows whatever is in `jumpins`.

## The one-time backfill (Michael, 5 Dec 2026)

Michael (chat, 5 Dec 2026), asked whether what was already waiting would reach the list: "Do a one time backfill, all at once please." The weekly batch only looks forward, so the producer sweeps once what is already waiting for his eyes and puts all of it on the Playtests tab at once, in the tab's **Backlog** section, apart from the week's five.

- **What is swept:** the lines of backlog section C (*Check in play*) that are not struck through; the *Still open* entries only a person can judge in the devlog files of the last thirty versions; and the consistency audit's open looks.
- **One playtest a thing, not a session.** Fold every entry about the same place, fight, screen or creature into one playtest; leave out anything since replaced, removed or already answered by him; leave out what a person cannot judge in a few minutes from a link.
- **Each is a `jumpins` document** like any other, with `batch: "backfill"`, `status: "needed"`, and `rank` (1 first): the order he should take them in, what most changes how the game plays or looks first. `refs` names the sessions and backlog lines it covers. `jump` is the id it needs; `jump_url` stays empty until that jump point is on main, and the tab says so.
- **It never crowds the week.** Backfill playtests are not part of the Saturday five, are never nudged and are never dropped when a new batch goes out. They leave the Backlog only when he answers them or the thing they ask about is gone (then `dropped`).
- **Clips:** the desktop runner records them in rank order as it has time, the first ten before the rest.
- **Done once.** When the sweep is written, the producer adds a line under this section, `Done: <date>, <N> playtests`, and never sweeps again; after that, new work reaches the list only through the weekly batch.

Done: 5 Dec 2026, 13 playtests (the producer; jumpins `bf-01` to `bf-13`, ranked). Swept: backlog C.9–C.14 and the *Still open* of v1.497–v1.526; the consistency audit had no open looks. Left out as not judgeable in a few minutes from a link: the season fields (v1.497, v1.499) and the ice on the winter driveways (v1.498, waits on his feel for the snow). Every `jump_url` is empty until D.112 lands; `pickup-ctf` (the Pickup Game's flag hold) needs a named extra (D.114). The first weekly batch waits for D.112 too, since a request for his eyes carries a link.

## Clips (the desktop runner)

With each batch the producer queues one desktop-runner to-do, "Record this week's clips", listing the jump ids. On Michael's PC, with its real GPU, the runner opens each link in a headed browser, plays the jump's `demo` (or stands and fights with the test bot when it has none), and records 45 to 60 seconds at 1280 x 720 as an mp4. It notes the median frame rate and the worst frame of the recording on the card, uploads the clip to the batch's Slack thread, and sets the card's `Clip` link. Clips never go in the repository. A clip it cannot record comes back on the to-do with the reason, and the batch goes out with links alone.
