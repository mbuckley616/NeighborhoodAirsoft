// Run every *.test.mjs in this folder, one browser each, and report. `node tests/run.mjs saves` runs one.
// v1.145: `node tests/run.mjs --shard 2/4` runs the second quarter (CI runs six in parallel jobs since v1.160, backlog B.4);
// `--list` prints the files it would run and stops; `--changed BASE` runs only the suites a change since BASE can reach.
import fs from 'fs'; import path from 'path'; import { spawnSync } from 'child_process'; import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = name => { const i = args.indexOf(name); return i < 0 ? null : (args.splice(i, 2)[1] ?? ''); };
const shardArg = flag('--shard'), changedArg = flag('--changed');
const listOnly = args.includes('--list'); if (listOnly) args.splice(args.indexOf('--list'), 1);
const only = args[0];

// Each suite's run time in seconds, so the shards come out even. v1.160 fix-up: re-measured on CI (the shard jobs of
// 875210d, 5 Oct), where the stuck sweeps take 250-455 s and not the 165 s guessed for them.
// v1.174 fix-up: re-measured again from the eight shard jobs of 389b051 (6 Oct). Shard 1/8 hit the 30-min limit while
// the rest took 13-22 min: under-parts (191 s, weighted 65), backyard-guns (174, weighted 80) and stuck-sweep-2 (478,
// weighted 203) had grown, and several sweeps had shrunk.
// v1.235 fix-up: re-measured from the eight shard jobs of af0af1b (15 Oct). Shard 8/8 was cancelled at the 40-min
// limit with all 20 of its suites passing: stuck-sweep-1 (428 s, weighted 243), stuck-sweep-3 (375, weighted 209),
// bellfield (233, weighted 100) and the unlisted fp-hands (361) had landed on it together.
// 20 Oct fix-up: re-measured from the ten shard jobs of d9fcd3f. Shard 6/10 passed all 17 suites but was cancelled
// at 40:01: crew-spawn-bounds (608 s, unlisted so counted as 60) and spawn-facing (428, weighted 252) had landed on it
// with stuck-sweep-3; the other nine took 24-32 min. Every suite is listed again.
// 7 Dec 2026 (backlog Found in play, the 6 Dec weekly run 47665153414): re-measured from its twelve shard jobs. Five were
// cancelled at 40:00 (shards 4, 5, 7, 8, 9, inside voices, treehouse-evan, stuck-sweep-9, vip-cover and jumps): the suites
// had grown to about 434 minutes, 36 a shard, and 67 were unlisted (gun-electric 576 s, jumps-2 515 and jumps over 401,
// counted as 60). Every suite is listed again; the five cut short count a quarter over their time when cut, and the 15
// that never started keep their old number. Eighteen full shards now (tests/lib/select.mjs), about 24 minutes each.
// A new suite counts as 60 s until it is listed; a stale number only makes the split a little uneven.
const WEIGHTS = {
  'ai-clock.test.mjs': 74, 'autosave.test.mjs': 44, 'backdrop.test.mjs': 73, 'backyard-guns.test.mjs': 181,
  'backyard-range.test.mjs': 37, 'bases-1.test.mjs': 172, 'bases-2.test.mjs': 177, 'bases-3.test.mjs': 131,
  'bases-4.test.mjs': 128, 'bases-5.test.mjs': 105, 'bb-sweep.test.mjs': 28, 'bed-summer.test.mjs': 20,
  'bedroom-bed.test.mjs': 20, 'bedroom-desk.test.mjs': 23, 'bedroom-settings.test.mjs': 33,
  'bedroom-shelves.test.mjs': 26, 'bellfield.test.mjs': 139, 'bound-forward.test.mjs': 99,
  'briefing-lives.test.mjs': 215, 'bulb-sight.test.mjs': 81, 'bunratty-polish.test.mjs': 47,
  'bunratty-road.test.mjs': 73, 'burst-pose.test.mjs': 45, 'calendar.test.mjs': 25, 'captains.test.mjs': 35,
  'car-side-fire.test.mjs': 35, 'cars.test.mjs': 19, 'clear-guns.test.mjs': 191, 'coop.test.mjs': 149,
  'country-club.test.mjs': 199, 'cover-fire.test.mjs': 137, 'crew-balance.test.mjs': 112, 'crew-field.test.mjs': 114,
  'crew-gear.test.mjs': 70, 'crew-roster.test.mjs': 108, 'crew-spawn-bounds-posts-2.test.mjs': 93,
  'crew-spawn-bounds-posts-3.test.mjs': 80, 'crew-spawn-bounds-posts.test.mjs': 72,
  'crew-spawn-bounds-seasons.test.mjs': 231, 'crew-spawn-bounds-winter.test.mjs': 208,
  'crew-spawn-bounds.test.mjs': 354, 'crew.test.mjs': 51, 'ctf-clock.test.mjs': 122, 'ctf-hold.test.mjs': 70,
  'ctf.test.mjs': 64, 'damage-report-first.test.mjs': 41, 'damage-report.test.mjs': 70, 'deploy-progress.test.mjs': 60,
  'desk-start.test.mjs': 82, 'fence-bound.test.mjs': 54, 'ffa-starts.test.mjs': 374, 'forfeit-ask.test.mjs': 62,
  'fort-spawn.test.mjs': 107, 'fp-hands-late.test.mjs': 115, 'fp-hands.test.mjs': 571, 'front-door.test.mjs': 18,
  'gait.test.mjs': 60, 'gamepad-screens.test.mjs': 45, 'gamepad.test.mjs': 39, 'go-cart.test.mjs': 81,
  'golf-cart.test.mjs': 35, 'grip.test.mjs': 19, 'grocery-store.test.mjs': 182, 'gun-ak.test.mjs': 34,
  'gun-ar.test.mjs': 8, 'gun-autopistol.test.mjs': 29, 'gun-boltpistol.test.mjs': 10, 'gun-breakbarrel.test.mjs': 53,
  'gun-bucket.test.mjs': 8, 'gun-clearpup.test.mjs': 66, 'gun-climb.test.mjs': 40, 'gun-derringer.test.mjs': 43,
  'gun-dmr.test.mjs': 56, 'gun-double.test.mjs': 31, 'gun-drumshotgun.test.mjs': 60, 'gun-electric.test.mjs': 576,
  'gun-famas.test.mjs': 44, 'gun-gas.test.mjs': 43, 'gun-gascarbine.test.mjs': 43, 'gun-ksg.test.mjs': 29,
  'gun-lever.test.mjs': 50, 'gun-longrev.test.mjs': 54, 'gun-m14.test.mjs': 30, 'gun-m60.test.mjs': 42,
  'gun-mac10.test.mjs': 21, 'gun-magnum.test.mjs': 50, 'gun-mp5.test.mjs': 16, 'gun-parts.test.mjs': 17,
  'gun-pistol.test.mjs': 9, 'gun-pumpsniper.test.mjs': 29, 'gun-shotgun.test.mjs': 15, 'gun-sixshooter.test.mjs': 6,
  'gun-sniper.test.mjs': 21, 'gun-snubnose.test.mjs': 56, 'gun-spas.test.mjs': 55, 'gun-thompson.test.mjs': 39,
  'gun-thunder.test.mjs': 9, 'gun-ump.test.mjs': 9, 'gun-uzi.test.mjs': 45, 'harness.test.mjs': 41, 'hats.test.mjs': 30,
  'high-school.test.mjs': 218, 'holiday.test.mjs': 186, 'hollow-fort.test.mjs': 123, 'hollow-held.test.mjs': 114,
  'homemade-bipod.test.mjs': 34, 'homemade-cheek.test.mjs': 59, 'homemade-light.test.mjs': 59,
  'homemade-parts.test.mjs': 97, 'homemade-tennis.test.mjs': 40, 'homemade-tracer.test.mjs': 62,
  'house-backs.test.mjs': 46, 'houses.test.mjs': 46, 'idle-ally.test.mjs': 179, 'jump-spots.test.mjs': 82,
  'jump.test.mjs': 36, 'jumps-2.test.mjs': 515, 'jumps.test.mjs': 501, 'kid-cells.test.mjs': 64,
  'kid-climb.test.mjs': 40, 'kid-clothes.test.mjs': 27, 'kid-face.test.mjs': 18, 'kid-hands.test.mjs': 19,
  'kid-hold.test.mjs': 79, 'kid-parts.test.mjs': 122, 'ladder-prompt.test.mjs': 11, 'ladder.test.mjs': 8,
  'lamplight-starts.test.mjs': 89, 'laser.test.mjs': 53, 'last-kid.test.mjs': 163, 'last-saturday-lives.test.mjs': 110,
  'last-saturday.test.mjs': 40, 'last-tag-trade.test.mjs': 38, 'layout-same.test.mjs': 170, 'loadout-gear.test.mjs': 63,
  'loadout-kid.test.mjs': 25, 'lot-ffa-opening.test.mjs': 71, 'lot-hollow-polish.test.mjs': 51,
  'map-screen.test.mjs': 61, 'map-table.test.mjs': 17, 'market-lot.test.mjs': 105, 'market-real.test.mjs': 59,
  'match-type.test.mjs': 45, 'mirror.test.mjs': 37, 'music.test.mjs': 35, 'night-lights-allies.test.mjs': 161,
  'night-lights-spawn.test.mjs': 76, 'night-prowl.test.mjs': 35, 'northcliff-real.test.mjs': 122,
  'northcliff.test.mjs': 110, 'notebook.test.mjs': 412, 'one-ending.test.mjs': 73, 'online-lobby.test.mjs': 116,
  'online-teams.test.mjs': 162, 'online.test.mjs': 239, 'opening-hold.test.mjs': 64, 'out-shot.test.mjs': 48,
  'out-walk-off.test.mjs': 18, 'pad-hints.test.mjs': 30, 'pad-orders.test.mjs': 33, 'pause-menu.test.mjs': 48,
  'pickup-clock.test.mjs': 78, 'pickup-fernando.test.mjs': 135, 'pickup-ffa.test.mjs': 89, 'pickup-kids.test.mjs': 70,
  'pickup-lives.test.mjs': 77, 'pickup.test.mjs': 128, 'pincer.test.mjs': 132, 'pocket.test.mjs': 70,
  'pointer-lock.test.mjs': 17, 'pool-noodle.test.mjs': 76, 'real-scale.test.mjs': 359, 'result-stats.test.mjs': 49,
  'result-text.test.mjs': 158, 'retreat-progress.test.mjs': 180, 'rival.test.mjs': 87, 'road-slide.test.mjs': 164,
  'room-list.test.mjs': 66, 'school-kids.test.mjs': 86, 'seasons-dress.test.mjs': 70, 'seasons-weather.test.mjs': 60,
  'seasons.test.mjs': 97, 'select.test.mjs': 2, 'sell-back.test.mjs': 47, 'seth-shotgun.test.mjs': 89,
  'seth-zones.test.mjs': 51, 'settings.test.mjs': 20, 'shard.test.mjs': 2, 'shop-gun-kinds.test.mjs': 157,
  'shop-pics.test.mjs': 146, 'shop-tabs.test.mjs': 114, 'shorts.test.mjs': 61, 'side-rule.test.mjs': 51,
  'smoke.test.mjs': 48, 'sneakers.test.mjs': 35, 'spawn-facing.test.mjs': 428, 'squad-basics.test.mjs': 47,
  'squad-hud.test.mjs': 137, 'squad-orders.test.mjs': 80, 'stuck-sweep-1.test.mjs': 407, 'stuck-sweep-10.test.mjs': 180,
  'stuck-sweep-11.test.mjs': 382, 'stuck-sweep-12.test.mjs': 372, 'stuck-sweep-13.test.mjs': 359,
  'stuck-sweep-14.test.mjs': 404, 'stuck-sweep-15.test.mjs': 351, 'stuck-sweep-16.test.mjs': 178,
  'stuck-sweep-17.test.mjs': 301, 'stuck-sweep-18.test.mjs': 284, 'stuck-sweep-19.test.mjs': 369,
  'stuck-sweep-2.test.mjs': 391, 'stuck-sweep-20.test.mjs': 308, 'stuck-sweep-3.test.mjs': 395,
  'stuck-sweep-4.test.mjs': 167, 'stuck-sweep-5.test.mjs': 219, 'stuck-sweep-6.test.mjs': 317,
  'stuck-sweep-7.test.mjs': 313, 'stuck-sweep-8.test.mjs': 290, 'stuck-sweep-9.test.mjs': 433, 'taggers.test.mjs': 40,
  'texts.test.mjs': 15, 'tops.test.mjs': 35, 'treehouse-evan.test.mjs': 39, 'treehouse-hold.test.mjs': 34,
  'treehouse-start.test.mjs': 27, 'treehouse.test.mjs': 38, 'under-fire.test.mjs': 98, 'under-parts.test.mjs': 156,
  'utility-belt.test.mjs': 18, 'vip-cover.test.mjs': 96, 'vip-spawn.test.mjs': 145, 'vip.test.mjs': 179,
  'voice-clips.test.mjs': 43, 'voice-situations.test.mjs': 18, 'voices.test.mjs': 159, 'walk-anim.test.mjs': 18,
  'walkie-callouts.test.mjs': 42, 'walkie.test.mjs': 45, 'wallet.test.mjs': 25, 'weight.test.mjs': 42,
  'whole-block.test.mjs': 28, 'wince.test.mjs': 25, 'winnmark-cars.test.mjs': 49, 'winnmark-fort.test.mjs': 39,
  'winnmark-props.test.mjs': 55, 'winnmark-real.test.mjs': 90, 'winnmark-road.test.mjs': 55,
  'winnmark-trees.test.mjs': 48, 'workbench-labels.test.mjs': 20, 'yard-props.test.mjs': 37
};

function shardOf(files, k, n) {
  // Longest first, each onto the lightest shard so far; ties keep alphabetical order, so every job splits alike.
  const load = Array(n).fill(0), out = Array.from({ length: n }, () => []);
  const sorted = [...files].sort((a, b) => (WEIGHTS[b] ?? 60) - (WEIGHTS[a] ?? 60) || a.localeCompare(b));
  for (const f of sorted) { const i = load.indexOf(Math.min(...load)); out[i].push(f); load[i] += WEIGHTS[f] ?? 60; }
  return out[k - 1].sort();
}

let files = fs.readdirSync(here).filter(f => f.endsWith('.test.mjs') && (!only || f.startsWith(only))).sort();
// 19 Oct 2026 (Michael in chat, the Old Gates' pipeline ported): `--changed BASE` (CI on a pull request) keeps only the suites
// the change since BASE can reach, by tests/lib/select.mjs, before the shard split; main and a plain run take every suite.
if (changedArg && !only) {
  const { selectSuites } = await import('./lib/select.mjs'); const sel = selectSuites({ base: changedArg });
  console.log(`selection: ${sel.mode}, ${sel.reason}`);
  if (sel.mode !== 'full') { const keep = new Set(sel.suites.map(s => s + '.test.mjs')); files = files.filter(f => keep.has(f)); }
}
if (shardArg !== null) {
  const m = /^(\d+)\/(\d+)$/.exec(shardArg);
  if (!m || +m[1] < 1 || +m[1] > +m[2]) { console.error('usage: run.mjs [prefix] [--shard k/n] [--list]'); process.exit(2); }
  files = shardOf(files, +m[1], +m[2]);
}
if (listOnly) { console.log(files.join('\n')); process.exit(0); }
let failed = 0;
for (const f of files) {
  console.log(`\n== ${f} ==`);
  const r = spawnSync('node', [path.join(here, f)], { stdio: 'inherit', timeout: 600000 });
  if (r.status !== 0) failed++;
}
console.log(`\n${files.length - failed}/${files.length} suites passed`);
process.exit(failed ? 1 : 0);
