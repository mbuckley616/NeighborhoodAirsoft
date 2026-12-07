// v1.282 (critic, 20 Oct, Found in play): in Protect Ryan (`bunratty_vip`) Mitchell (anchor bulb_car1) took Priya's
// plank, their VIP's own cover, as his and stood inside her: centres 0.17 m apart, within 0.5 m for 10-36 s of a 60 s
// round in about half the rounds. Now no kid takes cover a living VIP holds. Played with you untouchable, 60 s a round
// through stepGame, six rounds: no kid of either side within 0.5 m of Priya for over 1 s, and none has her cover.
// v1.368 (D.58): Priya is retired; Mitchell is their VIP on her plank. Joe takes the fourth house's backyard (from
// Mitchell's old bulb_car1, or bulb_car2, Joe walked his advance through the VIP's fort, inside 0.5 m of him for 1-3 s).
import { boot, check } from './lib/game.mjs';
const g = await boot(); const { page } = g;
await g.bedroom();
const rounds = [];
for (let r = 0; r < 6; r++) {
  await g.scenario('bunratty_vip');
  rounds.push(await page.evaluate(() => {
    const P = Game.player; P.invuln = true;
    const real = applyBBHit; applyBBHit = (bb, c) => c === Game.player ? true : real(bb, c);
    const pr = Game.scenario.enemies.find(e => e.name === 'Mitchell');
    const close = {}, took = {};
    let minD = 99, t = 0;
    for (let i = 0; i < 60 * 60 && Game.mode === 'scenario'; i++) {
      stepGame(1 / 60); t += 1 / 60;
      if (pr.health <= 0) break;
      for (const k of Game.scenario.enemies) {
        if (k === pr || k.health <= 0 || k.state === 'retreating') continue;
        const d = Math.hypot(k.pos.x - pr.pos.x, k.pos.z - pr.pos.z);
        if (d < 0.5) close[k.name] = (close[k.name] || 0) + 1 / 60;
        if (k.homeCover && k.homeCover === pr.homeCover) took[k.name] = (took[k.name] || 0) + 1 / 60;
        minD = Math.min(minD, d);
      }
    }
    applyBBHit = real;
    const r = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +v.toFixed(1)]));
    return { t: +t.toFixed(0), close: r(close), took: r(took), minD: +minD.toFixed(2), prCover: !!pr.homeCover };
  }));
  await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('lose'); });
}
for (const [i, x] of rounds.entries()) console.log(`   round ${i + 1}: ${JSON.stringify(x)}`);
check('Mitchell (their VIP) holds his plank as his cover', rounds.every(x => x.prCover), rounds.map(x => x.prCover));
check('no kid takes the VIP\'s cover in six rounds', rounds.every(x => Object.keys(x.took).length === 0), rounds.map(x => x.took));
check('no kid stands within 0.5 m of the VIP for over 1 s', rounds.every(x => Object.values(x.close).every(v => v <= 1)), rounds.map(x => x.close));

// v1.551 (play builder, 6 Dec, Found in play): the rare red above, Owen 1.5 s "on the VIP's cover" in 1 round of 6 under
// load, was Mitchell moving onto Owen's: the VIP's own under-fire pick (nearestShieldingCover) skipped only another VIP's
// cover, so from (30.8, 2) he took the east car Owen holds, from six covers in reach. Put Owen on each cover within 14 m of
// Mitchell and ask Mitchell's pick from eight directions: he never takes Owen's.
await g.scenario('bunratty_vip');
const vipPick = await page.evaluate(() => {
  const ks = Game.scenario.enemies, m = ks.find(e => e.name === 'Mitchell'), o = ks.find(e => e.name === 'Owen');
  const keep = o.homeCover, took = []; let tried = 0;
  for (const c of Game.scenario.cover) {
    if ((c.h || 0) < 0.5 || c === m.homeCover) continue;
    const cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2;
    if (Math.hypot(cx - m.pos.x, cz - m.pos.z) > 14) continue;
    o.homeCover = c; tried++;
    for (let a = 0; a < 8; a++) {
      if (nearestShieldingCover(m, { x: Math.cos(a * Math.PI / 4), z: Math.sin(a * Math.PI / 4) }, 14) === c) { took.push([+cx.toFixed(1), +cz.toFixed(1)]); break; }
    }
  }
  o.homeCover = keep;
  return { tried, took };
});
await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('lose'); });
console.log('   Mitchell\'s pick with Owen on each cover in reach:', JSON.stringify(vipPick));
check('the VIP\'s under-fire pick never takes a cover another kid holds', vipPick.tried > 3 && vipPick.took.length === 0, vipPick);

// v1.293 (critic, 21 Oct): one kid over, Owen repositioned to the cover Mitchell held and stood inside him (centres
// 0.01-0.17 m apart for 27-56 s of 90 s, 4 of 8 rounds). Four rounds of 90 s: Owen and Mitchell are within 0.35 m for
// 6 s at most. (They can still hold one long cover by another pick, a dash or a bound, standing apart: logged.)
const pairs = [];
for (let r = 0; r < 4; r++) {
  await g.scenario('bunratty_vip');
  pairs.push(await page.evaluate(() => {
    const real = applyBBHit; applyBBHit = (bb, c) => c === Game.player ? true : real(bb, c);
    const o = Game.scenario.enemies.find(e => e.name === 'Owen'), m = Game.scenario.enemies.find(e => e.name === 'Joe');   // v1.368: Mitchell's old spot is gone; the pair is Owen and the kid who took Mitchell's place
    const up = k => k.health > 0 && k.state !== 'retreating';
    let close = 0, shared = 0;
    for (let i = 0; i < 60 * 90 && Game.mode === 'scenario'; i++) {
      stepGame(1 / 60);
      if (up(o) && up(m) && Math.hypot(o.pos.x - m.pos.x, o.pos.z - m.pos.z) < 0.35) close += 1 / 60;
      if (up(o) && up(m) && o.homeCover && o.homeCover === m.homeCover) shared += 1 / 60;
    }
    applyBBHit = real;
    return { close: +close.toFixed(1), shared: +shared.toFixed(1) };
  }));
  await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('lose'); });
}
console.log('   Owen and Joe:', JSON.stringify(pairs));
check('Owen and Joe stand inside 0.35 m of each other for 6 s at most a round (27-56 s before v1.293)', pairs.every(x => x.close <= 6), pairs);
check('no page errors', g.errs.length === 0, g.errs);
await g.close();
