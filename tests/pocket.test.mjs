// Found in play (builder, v1.112): an advancing kid can be pinned in a pocket. Night Prowl's Seth stood 8.8 s between
// a parked sedan and a post (CI failed on it at 4117ad3). With a wall ahead and both sides blocked, the committed
// sidestep turned round at each side wall, or slid along it and back, and he shuttled for good. v1.121: no 0.5 m of
// progress in 2.5 s while wall-following (or two blocked turn-rounds) backs him out until a sidestep clears the pocket.
// A U of 6 m walls (3 m wide, 2.7 m deep, open at the back) round an advancing kid, the target 15 m ahead past its
// closed end; head-on and flanking either side. Then a control in the open: no back-off when nothing is in the way.
import { boot, check } from './lib/game.mjs';
const g = await boot(process.env.SRC ? { src: process.env.SRC } : {}); const { page } = g;
await g.bedroom();
await g.scenario('winnmark_seth_house');
// v1.123: the player can't be tagged for the whole suite. The stub used to come off after each run, and the page's own
// tick() keeps stepping between evaluate calls, so a BB in flight could end the round there and leave the next runs
// with nothing to step (seen 3 runs in 8: escapedAt null, 0 frames).
await page.evaluate(() => { const orig = applyBBHit; applyBBHit = (bb, who) => { if (who === Game.player) return; return orig(bb, who); }; });
const run = (flank, pocket) => page.evaluate(([flank, pocket]) => {
  const P = Game.player.pos, k = Game.scenario.enemies[0], cx = 125, cz = 8;   // v1.341: on the east lot's front in Seth's area (the match's bounds)
  const box = (minX, maxX, minZ, maxZ) => ({ minX, maxX, minZ, maxZ, h: 6, baseY: scenarioGroundY(minX, minZ) - 1 });
  Game.player.obstacles = pocket ? [box(cx - 1.5, cx + 1.5, cz - 1.2, cz - 1.0), box(cx - 1.5, cx - 1.3, cz - 1.2, cz + 1.5), box(cx + 1.3, cx + 1.5, cz - 1.2, cz + 1.5)] : [];
  if (Game.scenario.cover) Game.scenario.cover = [];
  k.pos.x = cx; k.pos.z = cz; k.state = 'advancing'; k.flankSide = flank;
  for (const key of Object.keys(k)) if (/^_adv/.test(key)) delete k[key];
  let escapedAt = null, backFrames = 0, advFrames = 0;
  for (let f = 1; f <= 20 * 60 && Game.mode === 'scenario'; f++) {
    P.x = cx; P.z = cz - 15; Game.player.health = 99;
    stepGame(1 / 60);
    if (k.state === 'advancing') advFrames++;
    if (k._advBackT > 0) backFrames++;
    if (escapedAt == null && k.pos.z < cz - 1.6) escapedAt = +(f / 60).toFixed(2);
  }
  if (Game.mode !== 'scenario') return { flank, mode: Game.mode };
  return { flank, escapedAt, backFrames, advFrames, end: [+k.pos.x.toFixed(2), +k.pos.z.toFixed(2)], state: k.state };
}, [flank, pocket]);
for (const flank of [0, 1, -1]) {
  const r = await run(flank, true);
  console.log('  pocket, flank', flank, JSON.stringify(r));
  check(`flank ${flank}: the kid gets out of the pocket and past its wall within 12 s`, r.escapedAt != null && r.escapedAt < 12, r);
}
const c = await run(0, false);
console.log('  open ground', JSON.stringify(c));
check('open ground: he walks straight in, no back-off', c.escapedAt != null && c.escapedAt < 1 && c.backFrames === 0, c);
// v1.493 (critic, 24 Nov): the route field is filled nearest-first off a heap, each cell settled once. On Hollins Ridge's
// field the old first-in-first-out fill pushed each free cell about 104 times, 108-147 ms a call, and the night match
// hitched. The field must come out exactly as the old fill's (copied here as the reference), and in a few milliseconds.
await g.scenario('school_night_4v4');
const hs = await page.evaluate(() => {
  function refFill(gx, gz) {
    const { b, nx, nz, free } = kidFreeCells(), c = LADDER_CELL;
    const dist = new Float32Array(nx * nz).fill(Infinity);
    const fi = Math.max(0, Math.min(nx - 1, Math.round((gx - b.minX) / c))), fk = Math.max(0, Math.min(nz - 1, Math.round((gz - b.minZ) / c)));
    const q = [fi * nz + fk]; dist[q[0]] = 0;
    for (let h = 0; h < q.length; h++) {
      const cur = q[h], i = (cur / nz) | 0, k = cur % nz;
      for (let di = -1; di <= 1; di++) for (let dk = -1; dk <= 1; dk++) {
        if (!di && !dk) continue;
        const ii = i + di, kk = k + dk;
        if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue;
        const n = ii * nz + kk;
        if (!free[n] || (di && dk && (!free[ii * nz + k] || !free[i * nz + kk]))) continue;
        const nd = dist[cur] + (di && dk ? 1.414 : 1);
        if (nd < dist[n]) { dist[n] = nd; q.push(n); }
      }
    }
    return dist;
  }
  const goals = [Game.player.pos, ...(Game.scenario.enemies || []).slice(0, 4).map(e => e.pos)];
  let diff = 0, reached = 0, ms = 0;
  for (const p of goals) {
    const R = refFill(p.x, p.z), t = performance.now(), F = kidFieldTo(p.x, p.z); ms += performance.now() - t;
    for (let j = 0; j < R.length; j++) {
      if (R[j] === Infinity || F.dist[j] === Infinity) { if (R[j] !== F.dist[j]) diff = Infinity; continue; }
      reached++; diff = Math.max(diff, Math.abs(R[j] - F.dist[j]));
    }
  }
  return { goals: goals.length, reached, diff, perCallMs: +(ms / goals.length).toFixed(1) };
});
console.log('  Hollins Ridge field', JSON.stringify(hs));
check('the route field on Hollins Ridge equals the old fill, cell for cell', hs.reached > 50000 && hs.diff === 0, hs);
check('a route field on Hollins Ridge takes under 40 ms (the old fill took 108-147)', hs.perCallMs < 40, hs);
// v1.501 (backlog D.100): kids keep a body's width apart. First by hand, no step of the game: two kids on one spot in
// the open, then one with a wall at his back, given 40 calls of the push. Then Friday Night Lights for 40 s, where Eric
// and Joe stood inside each other (centres under 0.35 m) for 1.3-4.1 s at a time before.
await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('lose'); });
await g.spin(60);
await g.scenario('school_night_4v4');
const apart = await page.evaluate(() => {
  const ks = Game.scenario.enemies.filter(k => k && k.health > 0 && !k.remote), a = ks[0], b = ks[1], keep = Game.player.obstacles;
  const others = ks.slice(2).map(k => [k, k.health]); for (const [k] of others) k.health = 0;   // only the two
  const out = {};
  for (const wall of [false, true]) {
    const x = a.pos.x, z = a.pos.z, y = a.pos.y;
    Game.player.obstacles = wall ? [{ minX: x - 3, maxX: x + 3, minZ: z - 0.45, maxZ: z - 0.37, h: 2, baseY: y - 1 }] : [];
    b.pos.x = x + (wall ? 0 : 0.02); b.pos.z = z - 0.01; b.pos.y = y;   // b behind a, his back to the wall
    for (let i = 0; i < 40; i++) kidSeparate(1 / 60);
    out[wall ? 'wall' : 'open'] = { d: +Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z).toFixed(3),
      aMoved: +Math.hypot(a.pos.x - x, a.pos.z - z).toFixed(3), bInWall: collidesObstacles(b.pos.x, b.pos.z, 0.35),
      meshAt: +Math.hypot(b.mesh.group.position.x - b.pos.x, b.mesh.group.position.z - b.pos.z).toFixed(3) };
    a.pos.x = x; a.pos.z = z;
  }
  Game.player.obstacles = keep; for (const [k, h] of others) k.health = h;
  return out;
});
console.log('  by hand', JSON.stringify(apart));
// v1.504 (backlog D.101): two kids walking straight at each other, 2 m/s each, step round each other: each to his right
// when dead on, to the side he was already passing on when 0.2 m off; the push alone let them through each other.
const headOn = await page.evaluate(() => {
  const ks = Game.scenario.enemies.filter(k => k && k.health > 0 && !k.remote), a = ks[0], b = ks[1], keep = Game.player.obstacles;
  const others = ks.slice(2).map(k => [k, k.health]); for (const [k] of others) k.health = 0;
  Game.player.obstacles = [];
  const out = {};
  for (const off of [0, 0.2]) {
    const x = a.pos.x, z = a.pos.z; a._sepPX = b._sepPX = null;
    b.pos.x = x + off; b.pos.z = z - 4; b.pos.y = a.pos.y;
    let minD = 9, aSide = null;
    for (let f = 0; f < 150; f++) {
      a.pos.z -= 2 / 60; b.pos.z += 2 / 60;
      kidSeparate(1 / 60);
      minD = Math.min(minD, Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z));
      if (aSide == null && Math.abs(a.pos.z - b.pos.z) < 0.05) aSide = +(a.pos.x - x).toFixed(2);
    }
    out['off' + off] = { minD: +minD.toFixed(3), aSide, bSide: +(b.pos.x - x).toFixed(2) };
    a.pos.x = x; a.pos.z = z;
  }
  Game.player.obstacles = keep; for (const [k, h] of others) k.health = h;
  return out;
});
console.log('  head-on', JSON.stringify(headOn));
// v1.505 (the critic, 2 Dec): a kid running at 6 m/s into one at 2.2 closed faster than the push eased them (5 m/s), so
// where walls kept them from stepping aside they met (Ryan and Joe, 0.11 m). In a lane too narrow to step round, the push
// now takes back the closing: they stop a body's width apart.
const fast = await page.evaluate(() => {
  const ks = Game.scenario.enemies.filter(k => k && k.health > 0 && !k.remote), a = ks[0], b = ks[1], keep = Game.player.obstacles;
  const others = ks.slice(2).map(k => [k, k.health]); for (const [k] of others) k.health = 0;
  const x = a.pos.x, z = a.pos.z, y = a.pos.y; a._sepPX = b._sepPX = null;
  const wall = (x0, x1) => ({ minX: x0, maxX: x1, minZ: z - 9, maxZ: z + 1, h: 2, baseY: y - 1 });
  Game.player.obstacles = [wall(x + 0.36, x + 0.5), wall(x - 0.5, x - 0.36)];
  b.pos.x = x; b.pos.z = z - 7; b.pos.y = y;
  let minD = 9, under = 0;
  for (let f = 0; f < 90; f++) {
    a.pos.z -= 6 / 60; b.pos.z += 2.2 / 60;
    kidSeparate(1 / 60);
    const d = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z); minD = Math.min(minD, d); if (d < 0.35) under++;
  }
  a.pos.x = x; a.pos.z = z;
  Game.player.obstacles = keep; for (const [k, h] of others) k.health = h;
  return { minD: +minD.toFixed(3), under };
});
console.log('  fast lane', JSON.stringify(fast));
check('a kid running at 6 m/s into one at 2.2 in a lane too narrow to step round stops a body\'s width off (0.55 m or more)', fast.minD > 0.55 && fast.under === 0, fast);
check('two kids walking head-on pass shoulder to shoulder, never under 0.5 m, each to his right (a walks -z, so +x)', headOn.off0.minD > 0.5 && headOn.off0.aSide > 0.2 && headOn.off0.bSide < -0.05, headOn.off0);
check('two kids 0.2 m off a head-on line pass on the side they were already on', headOn['off0.2'].minD > 0.5 && headOn['off0.2'].aSide < -0.1, headOn['off0.2']);
check('two kids on one spot are pushed to a body\'s width apart, half each (0.6 m; a moves 0.3)', apart.open.d > 0.58 && Math.abs(apart.open.aMoved - 0.3) < 0.03 && apart.open.meshAt < 1e-6, apart.open);
check('a kid with a wall at his back is not pushed into it, and the other takes the whole gap', !apart.wall.bInWall && apart.wall.d > 0.58 && apart.wall.aMoved > 0.5, apart.wall);
await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('lose'); });
await g.spin(60);
await g.scenario('school_night_4v4');
const fnl = await page.evaluate(() => {
  const run = {}; let worst = 0, pair = '', f = 0;
  for (; f < 40 * 60 && Game.mode === 'scenario'; f++) {
    Game.player.health = 99; stepGame(1 / 60);
    const ks = Game.scenario.enemies.filter(k => k && k.health > 0 && !k.remote);
    for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
      const a = ks[i], b = ks[j], key = a.name + '/' + b.name;
      if (Math.abs((a.pos.y || 0) - (b.pos.y || 0)) > 1) continue;
      if (Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) < 0.35) { run[key] = (run[key] || 0) + 1 / 60; if (run[key] > worst) { worst = run[key]; pair = key; } }
      else run[key] = 0;
    }
  }
  return { secs: +(f / 60).toFixed(1), worst: +worst.toFixed(2), pair };
});
console.log('  Friday Night Lights', JSON.stringify(fnl));
check('Friday Night Lights: no two kids stand inside each other (under 0.35 m) for 1 s or more', fnl.secs > 20 && fnl.worst < 1, fnl);
check('no page errors', g.errs.length === 0, g.errs);
await g.close();
