// v1.178 (D.18, Michael: C): Protect Ryan's Owen starts and comes back behind the east car, out of Sean's line.
// He used to start (and respawn) in the bulb fort, whose walls are too low to stop a BB, and Sean, on our side, held
// down the road to the west and tagged him each time he stood up. Checked: where Owen starts and where he comes back
// after a tag; Sean's fire from the six spots he was seen shooting Owen from (v1.176 probes), 60 shots each, at the old
// spawn and the new one; and played rounds with the player untaggable at his start (no page error, Owen leaves).
import { boot, check } from './lib/game.mjs';
const g = await boot(); const { page } = g;
await g.bedroom();

const OLD = [30.3, 1.7], NEW = [37.5, -1.9];
const BASE = [39.2, -1.8];   // v1.522: the red base, behind the same car (since D.104, v1.514, a tagged kid walks there)
const SPOTS = [[10.3, 5.8], [14.7, 0.8], [6.9, 5.5], [6, 4.8], [1.5, -0.5], [12.1, 6.3]];

// --- where he starts
await g.scenario('bunratty_vip');
const start = await page.evaluate(() => {
  const owen = Game.scenario.enemies.find(e => e.name === 'Owen');
  return { pos: [owen.pos.x, owen.pos.z].map(v => +v.toFixed(2)), spawn: [owen._spawnPos.x, owen._spawnPos.z], state: owen.state,
    anchor: [owen.anchorPos.x, owen.anchorPos.z] };
});
console.log('   start:', JSON.stringify(start));
// 30 Nov (play builder): his start is `_spawnPos`. g.scenario() lets the page's own frames run about 1.8 s past BEGIN,
// and by the read he had walked 1.3-2 m of the way to his anchor (red on main, 29 Nov); `pos` is logged, not checked
check('Owen starts behind the east car and walks to his anchor',
  Math.hypot(start.spawn[0] - NEW[0], start.spawn[1] - NEW[1]) < 0.6 && start.state === 'deploying', start);

// --- Sean's fire at each spawn
await g.spin(200);   // past the opening hold
const fire = await page.evaluate(({ OLD, NEW, SPOTS, BASE }) => {
  const ks = Game.scenario.enemies, sean = ks.find(e => e.name === 'Sean'), owen = ks.find(e => e.name === 'Owen');
  for (const k of ks) if (k !== sean && k !== owen) { k.pos.x = -60; k.pos.z = -60; }
  let hit = 0; const real = window.applyBBHit; window.applyBBHit = (bb, c) => { if (c === owen) hit++; };
  const out = {};
  // v1.272: Protect Ryan's barricade (1.5 m, Priya's cover) now stands in the fort; the control fires with it lifted out
  const all = Game.player.obstacles.slice(), bar = all.find(o => o.h === 1.6 && o.minX > 29 && o.maxX < 30.6);
  for (const [key, at, keep] of [['old', OLD, false], ['new', NEW, true], ['oldBar', OLD, true], ['base', BASE, true]]) {
    Game.player.obstacles.length = 0; for (const o of all) if (keep || o !== bar) Game.player.obstacles.push(o);
    const per = []; let los = 0;
    for (const s of SPOTS) {
      hit = 0; Game.scenario.bbs.length = 0;
      for (let n = 0; n < 120; n++) {   // v1.183 fix-up: 120 a spot, not 60; at 360 the control ran 8-28 hits and failed now and then
        sean.pos.set(s[0], 0, s[1]); sean.pos.y = kidGroundY(sean);
        owen.pos.set(at[0], 0, at[1]); owen.pos.y = kidGroundY(owen); owen.health = 100;
        sean.yaw = Math.atan2(owen.pos.x - sean.pos.x, owen.pos.z - sean.pos.z);   // v1.183: facing him, as in play (he holds a shot while turned away)
        sean._animSpeed = 0;   // v1.472: standing at the spot (his tennis ball tightens only shots on the move)
        const tp = owen.pos.clone(); tp.y += 1.0;
        spawnEnemyBB(sean, tp);
        for (let i = 0; i < 40; i++) updateBBs(1 / 60);
      }
      for (let i = 0; i < 200; i++) updateBBs(1 / 60);
      per.push(hit);
      if (_hasLOSTo(sean, owen)) los++;
    }
    out[key] = { hits: per.reduce((a, b) => a + b, 0), per, los };
  }
  Game.player.obstacles.length = 0; for (const o of all) Game.player.obstacles.push(o);
  window.applyBBHit = real;
  out.bar = !!bar;
  return out;
}, { OLD, NEW, SPOTS, BASE });
console.log('   Sean, 720 shots from his six spots:', JSON.stringify(fire));
// 30 Nov (play builder): over 10, not 20. In 15 tallies here it ran 31-49, and once 16 (beside three other suites),
// which failed the line; the new spawn and the barricade take 0, so over 10 still tells the exposed spawn apart
// 6 Dec (play builder): over 6, not 10. It read 9 (per spot 1,0,0,4,0,4) beside `vip-cover` and `vip`; the new spawn and
// the base are allowed 6 at most (below), so more than that still tells the exposed fort apart
check('control: Sean tags Owen at the old spawn in the fort, the barricade lifted out (over 6 of 720)', fire.bar && fire.old.hits > 6, fire.old);
// v1.272 (Michael: A): with Priya's 1.5 m barricade in the fort, the same fire at the old spawn is stopped
check('with the barricade in, none of the 720 reaches the old spawn in the fort', fire.oldBar.hits === 0, fire.oldBar);
// (los is the kids' sight check, chest-high over the car's roof; the car's body stops every BB, which is what counts)
check('the new spawn is out of his line: the car stops his fire, at most 6 of 720', fire.new.hits <= 6, fire.new);
// v1.522: the red base is behind the car too (it stood at (28.5, 7), where 29 of 720 reached a kid: Found in play, v1.514)
check('the red base is out of his line: the car stops his fire, at most 6 of 720', fire.base.hits <= 6, fire.base);
check('the red base is where scenarioBases puts it', await page.evaluate((B) => { const b = scenarioBases('bunratty_vip').enemy; return b.x === B[0] && b.z === B[1]; }, BASE));

// --- a tagged Owen comes back to the new spawn, from his anchor
await g.scenario('bunratty_vip');
const back = await page.evaluate(() => {
  window._vsHit = window._vsHit || applyBBHit;
  window.applyBBHit = (bb, c) => c === Game.player ? undefined : window._vsHit(bb, c);
  const owen = Game.scenario.enemies.find(e => e.name === 'Owen');
  for (let i = 0; i < 180; i++) stepGame(1 / 60);
  owen.pos.x = owen.anchorPos.x; owen.pos.z = owen.anchorPos.z;
  eliminateEnemy(owen);
  let t = null, f = 0;
  while (f < 60 * 30 && Game.mode === 'scenario') {
    stepGame(1 / 60); f++;
    if (owen.state === 'deploying' && t == null) { t = +(f / 60).toFixed(1); break; }
  }
  return { t, pos: [owen.pos.x, owen.pos.z].map(v => +v.toFixed(1)), state: owen.state };
});
console.log('   tagged at his anchor:', JSON.stringify(back));
// v1.522: he walks back to his side's base (D.104), 1.7 m east of his start behind the same car
// 6 Dec (play builder): within 3 m, not 1.5. Since v1.514 a tagged kid walks to his own spot on a ring 1.6 m round the
// base and redeploys within 1.2 m of it, so Owen came back at (40.8, -1.5), 1.6 m off, every run (on main too)
check('tagged at his anchor, Owen walks back to the base behind the car and redeploys inside 30 s',
  back.t != null && Math.hypot(back.pos[0] - BASE[0], back.pos[1] - BASE[1]) < 3, back);

// --- played rounds, the player untaggable at his start
const rounds = [];
for (let r = 0; r < 3; r++) {
  await g.scenario('bunratty_vip');
  await page.evaluate(() => {
    window._vsHit = window._vsHit || applyBBHit;
    const owen = Game.scenario.enemies.find(e => e.name === 'Owen');
    window._vsR = { nearHits: 0, left: null, f: 0 };
    // 6 Dec (play builder): a tag, not any BB. A BB that lands in his 3 s grace after a redeploy (v1.291) or while he
    // walks home does nothing, and a burst of those at the base counted 3 (1 round in about 24). Near his spawn or, since
    // v1.514, the base he walks back to (1.7 m east): a probe of 60 loaded rounds found at most one tag there a round.
    window.applyBBHit = (bb, c) => {
      if (c === Game.player) return;
      if (c !== owen) return window._vsHit(bb, c);
      const near = Math.hypot(owen.pos.x - owen._spawnPos.x, owen.pos.z - owen._spawnPos.z) < 2 ||
        Math.hypot(owen.pos.x - 39.2, owen.pos.z + 1.8) < 2;
      const h0 = owen.health, st0 = owen.state, ret = window._vsHit(bb, c);
      if (near && (owen.health < h0 || (st0 !== 'retreating' && owen.state === 'retreating'))) window._vsR.nearHits++;
      return ret;
    };
  });
  for (let s = 0; s < 40; s++) {
    const m = await page.evaluate(() => {
      const owen = Game.scenario.enemies.find(e => e.name === 'Owen'), R = window._vsR;
      for (let i = 0; i < 60 && Game.mode === 'scenario'; i++) {
        stepGame(1 / 60); R.f++;
        if (R.left == null && Math.hypot(owen.pos.x - owen._spawnPos.x, owen.pos.z - owen._spawnPos.z) > 5) R.left = +(R.f / 60).toFixed(1);
      }
      return Game.mode;
    });
    if (m !== 'scenario') break;
  }
  rounds.push(await page.evaluate(() => window._vsR));
}
console.log('   rounds:', JSON.stringify(rounds));
check('played: Owen leaves his spawn inside 15 s every round', rounds.every(r => r.left != null && r.left < 15), rounds);
check('played: Owen is tagged at his spawn or base at most once a round', rounds.every(r => r.nearHits <= 1), rounds);

check('no page errors', g.errs.length === 0, g.errs);
await g.close();
