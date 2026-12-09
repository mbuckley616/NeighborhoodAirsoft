// v1.511 (backlog D.105, the maps half of D.104; audit 1 of 7, Michael: A, 4 Dec): every Lives match placed so far
// (v1.511 Winnmark and Bunratty; v1.512 the Hollow, the market lot and the store; v1.516 Northcliff, the twins' course,
// Bellfield and the pool, capture the flag's bases being its flag stands; v1.517 Hollins Ridge and Willow Bend; v1.518
// the Pickup Game's team match on every map, day and night, on its template's bases) has its bases in `SCENARIO_BASES`,
// one a side (a defend's attackers only). For each: the base is inside the play box with room for its 4.2 m disc,
// nothing a kid bumps into stands within 3 m of its centre (a fort's floor: its `clear`), a kid can walk to it from
// every start of its side (a 0.5 m grid of the ground a kid's 0.4 m body fits, flooded from the base), and the markers
// stand there: blue on yours, red on theirs, and no blue in a defend. A one-life match draws no markers.
// Loading a match takes about 12 s here, so the suite is five parts, bases-1 to bases-5 (every fifth match each; three until v1.518), to
// stay well inside run.mjs's 10 minutes. `ONLY=<id>[,<id>]` checks just those.
import { boot, check } from './lib/game.mjs';
export const PARTS = 5;   // v1.518: five, with the Pickup Game's 18 (three ran past the 10 minutes under load)
export async function checkBases(part) {
const g = await boot(); const { page } = g;
await g.bedroom();
await page.evaluate(() => { Game.persist.crew = CREW_ROSTER.slice(); });   // the most starts each side can have
let ids = await page.evaluate(() => Object.keys(SCENARIO_BASES));
// v1.518: the Pickup Game's team match on each map, by day and by night, takes its template's bases
const pickups = (await page.evaluate(() => PICKUP_MAPS.map(m => m.key))).flatMap(k => ['day', 'night'].map(tod => `pickup:${k}:${tod}`));
ids = ids.concat(pickups);
if (process.env.ONLY) ids = process.env.ONLY.split(',');
else ids = ids.filter((_, i) => i % PARTS === part - 1);
const bad = [];
for (const label of ids) {
  let id = label;
  if (label.startsWith('pickup:')) {
    const [, map, tod] = label.split(':'); id = 'pickup_game';
    await page.evaluate(([map, tod]) => buildPickupScenario({ map, mode: 'teams', size: pickupMaxSize(PICKUP_MAPS.find(m => m.key === map)), tod, lives: 3, clock: 0 }), [map, tod]);
  }
  await g.scenario(id);
  const r = await page.evaluate((id) => {
    const bases = scenarioBases(id) || {}, B = Game.scenario.bounds, S = 0.5, out = [];
    const nx = Math.ceil((B.maxX - B.minX) / S), nz = Math.ceil((B.maxZ - B.minZ) / S);
    // each cell is tested when the flood first reaches it (2 = not yet), so a base near its starts costs a few hundred
    const fc = new Uint8Array(nx * nz).fill(2);
    const isFree = k => { if (fc[k] === 2) fc[k] = collidesObstacles(B.minX + (((k / nz) | 0) + .5) * S, B.minZ + ((k % nz) + .5) * S, 0.4) ? 0 : 1; return fc[k]; };
    const cell = (x, z) => [Math.floor((x - B.minX) / S), Math.floor((z - B.minZ) / S)];
    // the free cell nearest (x, z): a start a kid stands on can sit a hair inside a cell the 0.4 m disc grazes
    const near = (x, z) => { const [i, j] = cell(x, z);
      for (let d = 0; d < 4; d++) for (let a = -d; a <= d; a++) for (let b = -d; b <= d; b++) {
        const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < nx && jj < nz && isFree(ii * nz + jj)) return ii * nz + jj; }
      return -1; };
    const P = Game.player, kids = Game.scenario.enemies, at = e => e._spawnPos || e.pos;
    const starts = { player: [P.pos, ...kids.filter(e => e.team === 'player').map(at)], enemy: kids.filter(e => e.team !== 'player').map(at) };
    const marks = [];
    Game.scene.traverse(o => { if (o.userData && o.userData.baseMarker) marks.push({ c: o.userData.baseMarker.color, x: o.position.x, z: o.position.z }); });
    // v1.540 (D.116): a marker is its border and a hip-high see-through wall, no filled disc, and both follow the ground
    const gY = Game.scenario.groundY || (() => 0);
    Game.scene.traverse(o => { if (!(o.userData && o.userData.baseMarker)) return;
      if (o.children.some(c => c.geometry && c.geometry.type === 'CircleGeometry')) out.push('a filled disc under a marker');
      const wall = o.children.find(c => c.userData.baseWall), border = o.children.find(c => c.userData.baseBorder);
      if (!wall || !border) { out.push('a marker with no wall or border'); return; }
      // v1.556 (C.17): by night the wall takes the light, with only a faint glow of its own; by day it is unlit as v1.540 made it
      const nt = !!Game.scene.userData.night, wm = wall.material;
      if (nt && !(wm.type === 'MeshLambertMaterial' && wm.emissiveIntensity <= 0.3)) out.push(`a night marker's wall glows as a light (${wm.type}, ${wm.emissiveIntensity})`);
      if (!nt && wm.type !== 'MeshBasicMaterial') out.push(`a day marker's wall is ${wm.type}`);
      const p = wall.geometry.attributes.position; let worst = 0;
      for (let i = 0; i < p.count; i += 2) {
        const wx = o.position.x + p.getX(i), wz = o.position.z + p.getZ(i), g = gY(wx, wz);
        worst = Math.max(worst, Math.abs(o.position.y + p.getY(i) - 0.04 - g), Math.abs(p.getY(i + 1) - p.getY(i) - 0.81));
      }
      if (worst > 0.02) out.push(`a marker's wall leaves the ground or its 0.85 m by ${worst.toFixed(2)} m`); });
    const COL = { player: 0x3d7bd6, enemy: 0xd6453d };
    for (const side of ['player', 'enemy']) {
      const b = bases[side], m = marks.filter(k => k.c === COL[side]);
      if (!b) { if (m.length) out.push(`${side}: a marker with no base`); continue; }
      if (bases.stands) {   // v1.516: capture the flag's bases are its flag stands, with no disc over them
        const f = Game.scenario.ctf && Game.scenario.ctf.flags[side === 'player' ? 'ours' : 'theirs'];
        if (m.length) out.push(`${side}: a disc over the flag stand`);
        if (!f || Math.hypot(f.base.x - b.x, f.base.z - b.z) > 0.01) out.push(`${side}: stand ${f && [f.base.x, f.base.z]}, base ${b.x},${b.z}`);
      } else if (m.length !== 1 || Math.hypot(m[0].x - b.x, m[0].z - b.z) > 0.01) out.push(`${side}: marker ${JSON.stringify(m.map(k => [k.x, k.z]))}, base ${b.x},${b.z}`);
      if (b.x < B.minX + 4.2 || b.x > B.maxX - 4.2 || b.z < B.minZ + 4.2 || b.z > B.maxZ - 4.2) out.push(`${side}: base ${b.x},${b.z} too near the box's edge`);
      if (collidesObstacles(b.x, b.z, b.clear || 3)) out.push(`${side}: cover within ${b.clear || 3} m of base ${b.x},${b.z}`);   // v1.512: a fort floor's own room
      // v1.553 (critic, 7 Dec): the 4.2 m ring runs into no building (an obstacle 4 m tall or more over 20 m² of ground):
      // Flags on Bellfield's red wall stood 2.7 m into a house's front wall. A fort's walls, a car or a tree may meet it
      if (!bases.stands) {
        const bldg = (Game.player.obstacles || []).filter(o => (o.h ?? 5) >= 4 && o.maxX != null && (o.maxX - o.minX) * (o.maxZ - o.minZ) > 20);
        let inB = 0;
        for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, wx = b.x + Math.cos(a) * 4.2, wz = b.z + Math.sin(a) * 4.2;
          if (bldg.some(o => obsOverlapsXZ(o, wx, wz, 0.05))) inB++; }
        if (inB) out.push(`${side}: ${inB} of the ring's 48 steps inside a building, base ${b.x},${b.z}`);
      }
      const k0 = near(b.x, b.z);
      if (k0 < 0) { out.push(`${side}: base on no free ground`); continue; }
      // breadth first from the base, until every start's cell is reached or the ground runs out
      const want = new Map(starts[side].map(s => [near(s.x, s.z), s]));
      const seen = new Uint8Array(nx * nz), q = [k0]; seen[k0] = 1; want.delete(k0);
      for (let h = 0; h < q.length && want.size; h++) { const c = q[h], ci = (c / nz) | 0, cj = c % nz;
        for (const [a, d] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = ci + a, jj = cj + d;
          if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue; const k = ii * nz + jj;
          if (!seen[k] && isFree(k)) { seen[k] = 1; q.push(k); want.delete(k); } } }
      for (const s of want.values()) out.push(`${side}: start ${s.x.toFixed(1)},${s.z.toFixed(1)} can't walk to the base`);
    }
    if (!scenarioBases(id)) out.push('no bases');
    return { out, n: starts.player.length + starts.enemy.length };
  }, id);
  if (r.out.length) bad.push(`${label}: ${r.out.join('; ')}`);
  console.log(`  ${label}: ${r.n} starts${r.out.length ? ' — ' + r.out.join('; ') : ', ok'}`);
  await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('forfeit'); enterBedroom(); }); await g.spin(2);
}
check(`part ${part}: every base of ${ids.length} matches is clear, in the box, walkable from its side's starts, and marked (v1.540: a border and a hip-high wall on the ground, no disc)`, bad.length === 0, bad);
// a one-life match (Seth's shotgun duel, a callout) draws no base markers
if (!process.env.ONLY && part === 1) {
  await g.scenario('winnmark_seth_shotgun_duel');
  const n = await page.evaluate(() => { let n = 0; Game.scene.traverse(o => { if (o.userData && o.userData.baseMarker) n++; }); return n; });
  check('a one-life callout draws no base markers', n === 0, n);
}
// v1.518: a pickup free-for-all has no sides, and no bases or markers
if (!process.env.ONLY && part === 2) {
  await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('forfeit'); enterBedroom(); }); await g.spin(2);
  await page.evaluate(() => buildPickupScenario({ map: 'bunratty', mode: 'ffa', ways: 4, tod: 'day', lives: 3, clock: 0 }));
  await g.scenario('pickup_game');
  const r = await page.evaluate(() => { let n = 0; Game.scene.traverse(o => { if (o.userData && o.userData.baseMarker) n++; }); return { n, b: scenarioBases('pickup_game') }; });
  check('a pickup free-for-all has no bases and draws no markers', r.n === 0 && r.b === null, r);
}
check('no page errors', g.errs.length === 0, g.errs.slice(0, 3));
await g.close();
}
