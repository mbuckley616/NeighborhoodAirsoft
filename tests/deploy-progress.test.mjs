// v1.265 fix-up (CI on PR #87: stuck-sweep 5, 15 and 16 on three Hollow matches): ally Sean held 'deploying' within 1 m
// of (4.9, 33.6) for 26-71 s. Deploying south to his anchor through the back wall of the Hollow's south fort (v1.259),
// he crept ~1 cm/s along it and was nudged back 8 cm every few seconds, and each nudge reset the deploying watchdog's
// "moved over 2 cm" test. Now the watchdog also counts ground gained toward the anchor, as retreating does (v1.164).
// Checked by putting Sean on that spot, deploying, in the three Hollow battles, for 20 s.
import { boot, check } from './lib/game.mjs';
const g = await boot(); const { page } = g;
await g.bedroom();
for (const id of ['hollow_big_battle', 'hollow_full_auto_mayhem', 'hollow_night_battle']) {
  await g.scenario(id);
  const r = await page.evaluate(() => {
    Game.player.maxHits = 999;
    const s = Game.scenario.enemies.find(e => e.charId === 'sean');
    s.pos.x = 4.9; s.pos.z = 33.6; s.state = 'deploying'; s.stateTime = 0; s.deployDelay = 0;
    // as the stuck-kid sweep counts it: a moving state within 1 m of the spot, away from the player
    const MOVING = ['advancing', 'repositioning', 'chasing', 'deploying', 'retreating'];   // tests/lib/stuck-sweep.mjs's list
    let left = null, held = 0;
    for (let i = 0; i < 1200; i++) {
      stepGame(1 / 60);
      const near = Math.hypot(s.pos.x - 4.9, s.pos.z - 33.6) < 1;
      const byYou = Math.hypot(s.pos.x - Game.player.pos.x, s.pos.z - Game.player.pos.z) < 2.5;
      if (MOVING.includes(s.state) && near && !byYou) held += 1 / 60;
      if (left === null && s.state !== 'deploying') left = +(i / 60).toFixed(2);
    }
    return { left, held: +held.toFixed(2), end: [s.pos.x, s.pos.z].map(v => +v.toFixed(1)), state: s.state,
      walked: +Math.hypot(s.pos.x - 4.9, s.pos.z - 33.6).toFixed(1) };
  });
  console.log('  ', id, JSON.stringify(r));
  check(`${id}: Sean, deploying behind the south fort, gives up the wall within 3 s, and in 20 s is held moving by it (away from you) 6 s at most (was the whole 20 s; the sweep allows 15)`,
    r.left !== null && r.left <= 3 && r.held <= 6, r);
}
// v1.568 (CI red on main's weekly run, 20 Dec: stuck-sweep-5, Bunratty 2v4): ally Sean held 'repositioning' 20-24 s
// 0.26 m short of his spot, because Christian was hiding 0.25 m from it and the keep-apart push (v1.501) took back each
// 4 cm step, which reset the repositioning watchdog's "moved over 2 cm" test. Now it counts ground gained toward the
// spot. Checked by putting the two there, another kid held on Christian's spot, for 5 s.
{
  await g.scenario('bunratty_team_2v4');
  const r = await page.evaluate(() => {
    Game.player.maxHits = 999;
    const ks = Game.scenario.enemies.filter(e => e.health > 0);
    const s = ks.find(e => e.charId === 'sean') || ks[0];
    const o = ks.find(e => e !== s && e.team === s.team) || ks.find(e => e !== s);
    s.pos.x = -18.25; s.pos.z = 0.2; s.state = 'repositioning'; s.stateTime = 0;
    s.targetPos = new THREE.Vector3(-18.1, 0, -0.01);
    let left = null;
    for (let i = 0; i < 300 && left === null; i++) {
      o.pos.x = -17.9; o.pos.z = -0.28; o.state = 'hiding'; o.stateTime = 0;
      stepGame(1 / 60);
      if (s.state !== 'repositioning') left = +(i / 60).toFixed(2);
    }
    return { kid: s.charId, other: o.charId, left, state: s.state, at: [s.pos.x, s.pos.z].map(v => +v.toFixed(2)) };
  });
  console.log('  ', JSON.stringify(r));
  check(`bunratty_team_2v4: ${r.kid}, repositioning to a spot ${r.other} stands 0.25 m from, settles within 1.5 s (was never, while he stood there)`,
    r.left !== null && r.left <= 1.5, r);
}
// v1.569 (Found in play, critic 24 Dec): After Close's kid on the dumpster anchor (Jamie, aggression 0.4) saw your crew's
// Eric 24 m off at 1.3 s, stopped his walk out by the truck, 43 m short, and hid and peeked there for 80-147 s, since a
// cautious skirmisher never marches. Now a deploy cut short is picked up again once he has had nobody in sight for 4 s.
// Checked over three rounds of 90 s, the player untaggable at his start: each round he either gets within 8 m of the
// dumpster (holding his spot there is his card) or, stopped by a fight, never holds one spot alive without a shot for
// 20 s, as the critic counted it. The old code: 39-86 s idle 44 m from it, 3 rounds of 3.
{
  const rounds = [];
  for (let n = 0; n < 3; n++) {
    await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('lose'); });
    await g.scenario('lot_night_4v4');
    rounds.push(await page.evaluate(() => {
      const P = Game.player; P.maxHits = 999; P._infected = true;
      const k = Game.scenario.enemies.find(e => e.team !== 'player' && e.anchorPos && Math.hypot(e.anchorPos.x + 8.5, e.anchorPos.z + 40.5) < 2);
      const a = k.anchorPos;
      let shots = 0; const sp = spawnEnemyBB; window.spawnEnemyBB = (e, t) => { if (e === k) shots++; return sp(e, t); };
      let best = Infinity, idle = 0, worst = 0, mark = [k.pos.x, k.pos.z], seen = 0;
      try {
        for (let i = 1; i <= 90 * 60 && Game.mode === 'scenario'; i++) {
          stepGame(1 / 60);
          if (k.health > 0) best = Math.min(best, Math.hypot(k.pos.x - a.x, k.pos.z - a.z));
          if (i % 30) continue;
          if (k.health > 0 && shots === seen && Math.hypot(k.pos.x - mark[0], k.pos.z - mark[1]) < 1) worst = Math.max(worst, idle += 0.5);
          else { idle = 0; mark = [k.pos.x, k.pos.z]; seen = shots; }
        }
      } finally { window.spawnEnemyBB = sp; }
      return { kid: k.charId, idle: worst, shots, nearest: +best.toFixed(1) };
    }));
  }
  console.log('  ', JSON.stringify(rounds));
  check(`lot_night_4v4: the dumpster's kid, his walk out cut short, reaches it (8 m) or fights where he stopped (no 20 s idle), 3 rounds of 3 (was stuck by the truck)`,
    rounds.every(r => r.nearest <= 8 || r.idle < 20), rounds);
}
check('no page errors', g.errs.length === 0, g.errs);
await g.close();
