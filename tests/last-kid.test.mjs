// v1.152 (Michael: A on "what next after the walkie", control room 4 Oct): the critic's "last kid comes looking".
// Found in play (critic, v1.123): in Squad Up, with our allies out, Brooke and Jamie (aggression 0.35 and 0.4, under
// the 0.45 march line) sat 32-50 m off in cover for the rest of the round; Four on Four's Mitchell and Owen the same
// for 150-195 s. Now the last one or two kids of a side who neither move 2 m nor fire with a line for 25-30 s get
// bored and come looking. Here: the player stands untaggable at spawn and never fires; we knock his allies out and
// the enemy's keenest kids, so only the campers are left, and watch who comes within 25 m.
import { boot, check } from './lib/game.mjs';
const g = await boot(process.env.SRC ? { src: process.env.SRC } : {}); const { page } = g;
await g.bedroom();
await page.evaluate(() => { const hit = applyBBHit; window.applyBBHit = (bb, c) => c === Game.player ? undefined : hit(bb, c); });

// keep: the enemy kids left in; secs: how long to watch. Returns per-run timings.
// hideAt: an ally whose anchor (his backyard) the player stands in, out of the street.
const RUN = (keep, secs, hideAt) => page.evaluate(({ keep, secs, hideAt }) => {
  const out = (e) => { e.lives = 1; eliminateEnemy(e); };
  const host = hideAt && Game.scenario.enemies.find(e => e.charId === hideAt);
  if (host) { Game.player.pos.x = host.anchorPos.x; Game.player.pos.z = host.anchorPos.z; }
  for (const e of Game.scenario.enemies) {
    if (e.team === 'player' || !keep.includes(e.charId)) out(e);
  }
  const P = Game.player.pos;
  const r = { kidMin: {}, firstBored: null, firstNear: null, minDist: 1e9, boredCount: 0, losShots: 0, boredKids: [], mode: null, startDist: {} };
  for (const e of Game.scenario.enemies) if (e.health > 0) r.startDist[e.charId] = +Math.hypot(e.pos.x - P.x, e.pos.z - P.z).toFixed(1);
  const sp = spawnEnemyBB;
  r.kidLos = {};
  window.spawnEnemyBB = (e, t) => { if (e._hasLOSNow && !inOpeningHold()) { r.losShots++; r.kidLos[e.charId] = (r.kidLos[e.charId] || 0) + 1; } return sp(e, t); };
  let t = 0;
  for (let f = 0; f < secs * 60 && Game.mode === 'scenario'; f++) {
    stepGame(1 / 60); t += 1 / 60;
    for (const e of Game.scenario.enemies) {
      if (e.health <= 0 || e.team === 'player') continue;
      const d = Math.hypot(e.pos.x - P.x, e.pos.z - P.z);
      r.minDist = Math.min(r.minDist, d);
      r.kidMin[e.charId] = Math.min(r.kidMin[e.charId] ?? 1e9, +d.toFixed(1));
      if (r.firstNear == null && d < 25) r.firstNear = +t.toFixed(1);
      if (e._bored && r.firstBored == null) r.firstBored = +t.toFixed(1);
      if (e._bored && !r.boredKids.includes(e.charId)) r.boredKids.push(e.charId);
    }
  }
  window.spawnEnemyBB = sp;
  r.boredCount = Game.scenario.enemies.reduce((n, e) => n + (e._boredCount || 0), 0);
  r.minDist = +r.minDist.toFixed(1);
  r.mode = Game.mode;
  return r;
}, { keep, secs, hideAt });
const next = async (id) => { await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('lose'); }); await g.scenario(id); };

// The critic's case: the player plays it safe in a backyard. Before v1.152 Jamie stood 45 m off in `advancing` against
// a fence post by a house corner all round, and in Four on Four Owen in the bulb fort (its closed wall faces the
// player) and Mitchell at his car never came nearer than 64 m and 68 m.
const squad = [];
for (let i = 0; i < 2; i++) { await next('winnmark_team_3v3'); squad.push(await RUN(['brooke', 'jamie'], 150, 'trey')); }
console.log('  Squad Up, player in Trey\'s backyard, Brooke and Jamie left, 150 s x2:', JSON.stringify(squad));
check('Squad Up: both last kids come within 25 m in every run', squad.every(r => r.kidMin.brooke < 25 && r.kidMin.jamie < 25), squad.map(r => r.kidMin));
check('Squad Up: they fire on the player with a line', squad.every(r => r.losShots > 0), squad.map(r => r.losShots));

const four = [];
for (let i = 0; i < 2; i++) { await next('bunratty_team_4v4'); four.push(await RUN(['mitchell', 'owen'], 150, 'sean')); }
console.log('  Four on Four, player in Sean\'s backyard, Mitchell and Owen left, 150 s x2:', JSON.stringify(four));
check('Four on Four: a last kid gets bored, 25-40 s in', four.every(r => r.firstBored != null && r.firstBored >= 25 && r.firstBored <= 40), four.map(r => r.firstBored));
// v1.169 fix-up: or, with a rifle's reach, within 50 m and firing on the player with a line. Depending on where the
// round stands when the two are left, Mitchell (AR) gets a line at 40-54 m, fires (which resets his boredom) and holds
// there: 40.2-46.8 m in about one run in six (CI, 6 Oct). Before v1.152 they never came nearer than 64 and 68 m.
const came = (r, k) => r.kidMin[k] < 30 || (r.kidMin[k] < 50 && (r.kidLos[k] || 0) > 0);
check('Four on Four: both last kids come within 30 m, or within 50 m firing with a line, in every run', four.every(r => came(r, 'mitchell') && came(r, 'owen')),
  four.map(r => ({ min: r.kidMin, los: r.kidLos })));
check('Four on Four: they fire on the player with a line', four.every(r => r.losShots > 0), four.map(r => r.losShots));

// Three of a side still in: nobody is a last kid. v1.573 (decisions, "Brooke sits out the Winnmark team matches", Michael:
// A, 25 Dec): such a kid still gets bored, but only after his whole 25-30 s clock with no foe inside his gun's reach; a
// kid with a foe in reach keeps holding. Was "three of a side in: nobody gets bored".
const REACH = (id, secs) => page.evaluate(({ secs }) => {
  const r = { bored: [], inReachBored: [] };
  const lastReach = {};
  for (let f = 0; f < secs * 60 && Game.mode === 'scenario'; f++) {
    stepGame(1 / 60);
    const t = Game.scenario.roundTime;
    for (const e of Game.scenario.enemies) {
      if (e.team === 'player' || e.health <= 0) continue;
      if (e._inReachNow || lastReach[e.charId] == null) lastReach[e.charId] = t;
      if (e._bored && !r.bored.some(b => b.k === e.charId)) {
        const quiet = +(t - lastReach[e.charId]).toFixed(1);
        r.bored.push({ k: e.charId, at: +t.toFixed(1), quiet });
        if (quiet < 24.5) r.inReachBored.push(e.charId);
      }
    }
  }
  return r;
}, { secs });
await next('winnmark_team_3v3');
const three = await REACH('winnmark_team_3v3', 60);
console.log('  Squad Up, all three enemies in, 60 s:', JSON.stringify(three));
check('three of a side in: nobody with a foe in reach in the last 25 s gets bored', three.inReachBored.length === 0, three);
// The critic's case (25 Dec): Short a Player, all three in. Brooke at her north-west corner, out of everyone's reach, comes
// looking and fires; before, she hid and peeked there 115-145 s with 0 BBs.
const shortP = [];
for (let i = 0; i < 2; i++) {
  await next('winnmark_team_2v3');
  shortP.push(await page.evaluate(() => {
    const b = Game.scenario.enemies.find(e => e.charId === 'brooke');
    let shots = 0, still = 0, worst = 0, at = { x: b.pos.x, z: b.pos.z };
    const sp = spawnEnemyBB; window.spawnEnemyBB = (e, t) => { if (e === b) { shots++; still = 0; } return sp(e, t); };
    for (let f = 0; f < 90 * 60 && Game.mode === 'scenario'; f++) {
      const P = Game.player.pos, foes = Game.scenario.enemies.filter(e => e.team !== 'player' && e.health > 0);
      const n = foes.sort((a, c) => Math.hypot(a.pos.x - P.x, a.pos.z - P.z) - Math.hypot(c.pos.x - P.x, c.pos.z - P.z))[0];
      if (n) { const d = Math.hypot(n.pos.x - P.x, n.pos.z - P.z); if (d > 10) { P.x += (n.pos.x - P.x) / d * 0.06; P.z += (n.pos.z - P.z) / d * 0.06; } }
      stepGame(1 / 60);
      if (b.health > 0) { if (Math.hypot(b.pos.x - at.x, b.pos.z - at.z) > 2) { at = { x: b.pos.x, z: b.pos.z }; still = 0; } else still += 1 / 60; worst = Math.max(worst, still); }
    }
    window.spawnEnemyBB = sp;
    return { shots, worst: +worst.toFixed(1) };
  }));
}
console.log('  Short a Player, pushing the nearest red kid, Brooke, 90 s x2:', JSON.stringify(shortP));
check('Short a Player: Brooke never stands 45 s without a step or a shot, and fires', shortP.every(r => r.worst < 45 && r.shots > 0), shortP);

// A defend round has its timer: its kids never get bored.
await next('winnmark_last_stand');
const defend = await page.evaluate(() => {
  let bored = 0;
  for (let f = 0; f < 40 * 60 && Game.mode === 'scenario'; f++) { stepGame(1 / 60); for (const e of Game.scenario.enemies) if (e._bored) bored++; }
  return { bored, mode: Game.mode };
});
console.log('  Last Stand at the Fort, 40 s:', JSON.stringify(defend));
check('a defend round: nobody gets bored', defend.bored === 0, defend);

// The clock itself: still for 25-30 s on a side of one → bored, with an advance; a shot with a line settles him.
await next('winnmark_team_3v3');
const unit = await page.evaluate(() => {
  for (const e of Game.scenario.enemies) if (e.charId !== 'jamie') { e.lives = 1; eliminateEnemy(e); }
  const j = Game.scenario.enemies.find(e => e.charId === 'jamie');
  Game.scenario.roundTime = 10;   // past the opening hold
  j.state = 'hiding'; j._boredAt = null; j._boredAfter = 25;
  const before = j._bored;
  for (let i = 0; i < 24 * 4; i++) { j.pos.x += 0; updateKidBoredom(j, 0.25); }
  const at24 = j._bored;
  for (let i = 0; i < 8; i++) updateKidBoredom(j, 0.25);
  const at26 = j._bored, state = j.state;
  // v1.183: he faces the player first (a kid still turning holds his shot)
  j.yaw = Math.atan2(Game.player.pos.x - j.pos.x, Game.player.pos.z - j.pos.z);
  j._hasLOSNow = true; spawnEnemyBB(j, Game.player.pos.clone());
  return { before, at24, at26, state, afterShot: j._bored, t: j._boredT };
});
console.log('  the clock, Jamie alone:', JSON.stringify(unit));
check('the clock: not bored at 24 s, bored at 26 s and advancing', !unit.at24 && unit.at26 && unit.state === 'advancing', unit);
check('the clock: a shot with a line settles him and restarts it', unit.afterShot === false && unit.t === 0, unit);

// v1.481 (decisions, Michael: B on "Nick Won't Budge: a player who sits"): Nick (a defender, AR) held his yard behind
// house 2, 43 m from the lane start and out of sight, and a player who sat there drew nothing (600 s, the critic). Now
// after 40 s with no line and no BB near him he walks out to the nearest cover from which his AR sees and reaches you,
// and holds there. Here the player sits untaggable at the start and never fires.
await g.scenario('bunratty_nick');
const nick = await page.evaluate(() => {
  const n = Game.scenario.enemies.find(e => e.charId === 'nick'), P = Game.player.pos;
  const r = { patience: n.patience, shotsBefore40: 0, lineShots: 0, walkAt: null, spot: null, arrivedAt: null, firstLineShot: null };
  const sp = spawnEnemyBB;
  window.spawnEnemyBB = (e, t) => {
    if (e === n) {
      if (Game.scenario.roundTime < 40) r.shotsBefore40++;
      if (e._hasLOSNow) { r.lineShots++; if (r.firstLineShot == null) r.firstLineShot = +Game.scenario.roundTime.toFixed(1); }
    }
    return sp(e, t);
  };
  for (let f = 0; f < 75 * 60 && Game.mode === 'scenario'; f++) {
    stepGame(1 / 60);
    if (r.walkAt == null && n._patGoal) { r.walkAt = +Game.scenario.roundTime.toFixed(1); r.spot = { x: n._patGoal.x, z: n._patGoal.z }; }
    if (r.walkAt != null && r.arrivedAt == null && !n._patGoal) r.arrivedAt = +Game.scenario.roundTime.toFixed(1);
  }
  window.spawnEnemyBB = sp;
  r.mode = Game.mode;
  r.reach = +kidGunReach('ar').toFixed(1);
  r.endDist = +Math.hypot(n.pos.x - P.x, n.pos.z - P.z).toFixed(1);
  r.fromSpot = r.spot ? +Math.hypot(n.pos.x - r.spot.x, n.pos.z - r.spot.z).toFixed(1) : null;
  r.anchorAtSpot = r.spot ? Math.hypot(n.anchorPos.x - r.spot.x, n.anchorPos.z - r.spot.z) < 2.5 : false;
  r.state = n.state;
  return r;
});
console.log('   Nick Won\'t Budge, sitting at the start:', JSON.stringify(nick));
check('Nick Won\'t Budge: Nick has 40 s of patience and fires nothing at a sitter before it runs out', nick.patience === 40 && nick.shotsBefore40 === 0, nick);
check('Nick Won\'t Budge: after 40-48 s quiet he walks out, and reaches his cover', nick.walkAt >= 40 && nick.walkAt <= 48 && nick.arrivedAt != null && nick.fromSpot < 4, nick);
check('Nick Won\'t Budge: his cover is his spot now, inside what his AR carries to you', nick.anchorAtSpot && nick.endDist < nick.reach, nick);
check('Nick Won\'t Budge: from there he shoots at you with a line', nick.lineShots >= 5 && nick.firstLineShot > nick.walkAt, nick);
// v1.482 (critic, 19 Nov): seen from the gap mouth (2.7, -4.2) instead of the lane, his walk passed you at 7.8 m with a line
// and he fired nothing until his spot 12 m beyond you (58 s). Now he stops where he has a line and his AR reaches you.
await g.scenario('bunratty_nick');
const gap = await page.evaluate(() => {
  const n = Game.scenario.enemies.find(e => e.charId === 'nick'), P = Game.player.pos;
  const r = { walkAt: null, firstShot: null, minLineD: 1e9 };
  const sp = spawnEnemyBB;
  window.spawnEnemyBB = (e, t) => { if (e === n && r.firstShot == null) r.firstShot = +Game.scenario.roundTime.toFixed(1); return sp(e, t); };
  for (let f = 0; f < 65 * 60 && Game.mode === 'scenario'; f++) {
    P.x = 2.7; P.z = -4.2;
    stepGame(1 / 60);
    if (r.walkAt == null && n._patGoal) r.walkAt = +Game.scenario.roundTime.toFixed(1);
    if (r.walkAt != null && r.firstShot == null && n._hasLOSNow) r.minLineD = Math.min(r.minLineD, +Math.hypot(n.pos.x - P.x, n.pos.z - P.z).toFixed(1));
  }
  window.spawnEnemyBB = sp;
  r.reach = +kidGunReach('ar').toFixed(1);
  return r;
});
console.log('   Nick Won\'t Budge, sitting at the gap mouth:', JSON.stringify(gap));
check('Nick Won\'t Budge, at the gap mouth: he walks out, stops inside his reach with a line and fires by 55 s, not past you', gap.walkAt != null && gap.firstShot != null && gap.firstShot < 55 && gap.minLineD >= 12 && gap.minLineD <= gap.reach, gap);
// v1.484 (decisions, Michael: B on "when he takes cover after his walk", 20 Nov): shot at where he stopped, he runs back
// into his yard; after his first walk-out his clock is 15 s, not 40, so he walks out again soon after the shooting stops.
await g.scenario('bunratty_nick');
const back = await page.evaluate(() => {
  const n = Game.scenario.enemies.find(e => e.charId === 'nick'), P = Game.player.pos;
  const r = { walks: [], firstShot: null, lastMiss: null };
  const sp = spawnEnemyBB;
  window.spawnEnemyBB = (e, t) => { if (e === n && r.firstShot == null) r.firstShot = +Game.scenario.roundTime.toFixed(1); return sp(e, t); };
  let had = false;
  for (let f = 0; f < 80 * 60 && Game.mode === 'scenario'; f++) {
    P.x = 2.7; P.z = -4.2;
    const t = Game.scenario.roundTime;
    if (r.firstShot != null && t > r.firstShot + 2 && t < r.firstShot + 6 && f % 15 === 0) {   // 4 s of near misses from you
      n._lastNearMiss = aiNow(); r.lastMiss = +t.toFixed(1);
      const d = Math.hypot(P.x - n.pos.x, P.z - n.pos.z) || 1;
      n._incomingDir = { x: (P.x - n.pos.x) / d, z: (P.z - n.pos.z) / d };
    }
    stepGame(1 / 60);
    if (n._patGoal && !had) r.walks.push(+Game.scenario.roundTime.toFixed(1));
    had = !!n._patGoal;
  }
  window.spawnEnemyBB = sp;
  r.gap = r.walks.length > 1 && r.lastMiss != null ? +(r.walks[1] - r.lastMiss).toFixed(1) : null;
  return r;
});
console.log('   Nick Won\'t Budge, shot at after his walk:', JSON.stringify(back));
check('Nick Won\'t Budge: shot at after his walk-out, he walks out again 15-20 s after the shooting stops, not 40', back.walks.length >= 2 && back.walks[0] >= 40 && back.gap >= 15 && back.gap <= 20, back);
const nickCard = await page.evaluate(() => SCENARIOS.bunratty_nick.desc);
check('Nick Won\'t Budge: the card says you can\'t just sit', /can't just sit/.test(nickCard), nickCard);

check('no page errors', g.errs.length === 0, g.errs);
await g.close();
