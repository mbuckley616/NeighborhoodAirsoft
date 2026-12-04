// v1.511 (backlog D.105, the maps half of D.104; audit 1 of 7, Michael: A, 4 Dec): every Lives match on Winnmark and
// Bunratty has its bases in `SCENARIO_BASES`, one a side (a defend's attackers only). For each: the base is inside the
// play box with room for its 4.2 m disc, nothing a kid bumps into stands within 3 m of its centre, a kid can walk to it
// from every start of its side (a 0.5 m grid of the ground a kid's 0.4 m body fits, flooded from the base), and the
// markers stand there: blue on yours, red on theirs, and no blue in a defend. A one-life match draws no markers.
// `ONLY=<id>[,<id>]` checks just those.
import { boot, check } from './lib/game.mjs';
const g = await boot(); const { page } = g;
await g.bedroom();
await page.evaluate(() => { Game.persist.crew = CREW_ROSTER.slice(); });   // the most starts each side can have
let ids = await page.evaluate(() => Object.keys(SCENARIO_BASES));
if (process.env.ONLY) ids = process.env.ONLY.split(',');
const bad = [];
for (const id of ids) {
  await g.scenario(id);
  const r = await page.evaluate((id) => {
    const bases = scenarioBases(id), B = Game.scenario.bounds, S = 0.5, out = [];
    const nx = Math.ceil((B.maxX - B.minX) / S), nz = Math.ceil((B.maxZ - B.minZ) / S);
    const free = new Uint8Array(nx * nz);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) free[i * nz + j] = collidesObstacles(B.minX + (i + .5) * S, B.minZ + (j + .5) * S, 0.4) ? 0 : 1;
    const cell = (x, z) => [Math.floor((x - B.minX) / S), Math.floor((z - B.minZ) / S)];
    // the free cell nearest (x, z): a start a kid stands on can sit a hair inside a cell the 0.4 m disc grazes
    const near = (x, z) => { const [i, j] = cell(x, z);
      for (let d = 0; d < 4; d++) for (let a = -d; a <= d; a++) for (let b = -d; b <= d; b++) {
        const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < nx && jj < nz && free[ii * nz + jj]) return ii * nz + jj; }
      return -1; };
    const P = Game.player, kids = Game.scenario.enemies, at = e => e._spawnPos || e.pos;
    const starts = { player: [P.pos, ...kids.filter(e => e.team === 'player').map(at)], enemy: kids.filter(e => e.team !== 'player').map(at) };
    const marks = [];
    Game.scene.traverse(o => { if (o.userData && o.userData.baseMarker) marks.push({ c: o.userData.baseMarker.color, x: o.position.x, z: o.position.z }); });
    const COL = { player: 0x3d7bd6, enemy: 0xd6453d };
    for (const side of ['player', 'enemy']) {
      const b = bases[side], m = marks.filter(k => k.c === COL[side]);
      if (!b) { if (m.length) out.push(`${side}: a marker with no base`); continue; }
      if (m.length !== 1 || Math.hypot(m[0].x - b.x, m[0].z - b.z) > 0.01) out.push(`${side}: marker ${JSON.stringify(m.map(k => [k.x, k.z]))}, base ${b.x},${b.z}`);
      if (b.x < B.minX + 4.2 || b.x > B.maxX - 4.2 || b.z < B.minZ + 4.2 || b.z > B.maxZ - 4.2) out.push(`${side}: base ${b.x},${b.z} too near the box's edge`);
      if (collidesObstacles(b.x, b.z, 3)) out.push(`${side}: cover within 3 m of base ${b.x},${b.z}`);
      const k0 = near(b.x, b.z);
      if (k0 < 0) { out.push(`${side}: base on no free ground`); continue; }
      const seen = new Uint8Array(nx * nz), q = [k0]; seen[k0] = 1;
      while (q.length) { const c = q.pop(), ci = (c / nz) | 0, cj = c % nz;
        for (const [a, d] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = ci + a, jj = cj + d;
          if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue; const k = ii * nz + jj; if (!seen[k] && free[k]) { seen[k] = 1; q.push(k); } } }
      for (const s of starts[side]) { const k = near(s.x, s.z); if (k < 0 || !seen[k]) out.push(`${side}: start ${s.x.toFixed(1)},${s.z.toFixed(1)} can't walk to the base`); }
    }
    return { out, n: starts.player.length + starts.enemy.length };
  }, id);
  if (r.out.length) bad.push(`${id}: ${r.out.join('; ')}`);
  console.log(`  ${id}: ${r.n} starts${r.out.length ? ' — ' + r.out.join('; ') : ', ok'}`);
  await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('forfeit'); enterBedroom(); }); await g.spin(2);
}
check(`every base of ${ids.length} matches is clear, in the box, walkable from its side's starts, and marked`, bad.length === 0, bad);
// a one-life match (Seth's shotgun duel, a callout) draws no base markers
if (!process.env.ONLY) {
  await g.scenario('winnmark_seth_shotgun_duel');
  const n = await page.evaluate(() => { let n = 0; Game.scene.traverse(o => { if (o.userData && o.userData.baseMarker) n++; }); return n; });
  check('a one-life callout draws no base markers', n === 0, n);
}
check('no page errors', g.errs.length === 0, g.errs.slice(0, 3));
await g.close();
