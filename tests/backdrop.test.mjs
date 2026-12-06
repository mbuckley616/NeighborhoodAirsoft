// v1.252 (backlog D.24, Michael: B): every map has scenery past its edge (a ground skirt out past the fog, houses,
// trees, shops, lots, fields, the street running on), and none of it is solid or reachable: nothing goes into the
// obstacles, nothing stands within 6 m of the bounds (BBs are dropped at bounds + 2 m in x, + 5 m in z), and the
// player still stops at the bounds. It costs one draw call by day, two at night (lit windows), three in the store
// (its sky card); the budget checked here is 4. It draws its own seeded numbers after the map is built, so the cover
// layouts are untouched and a map's scenery is the same every round.
import { boot, check } from './lib/game.mjs';
const g = await boot(); const { page } = g;
await g.bedroom();

// v1.338 (D.51 step 1): Winnmark builds its own surroundings on every side (tests/winnmark-real.test.mjs), so it has none;
// v1.445 (D.51, Willow Bend at real scale): nor has the country club (tests/country-club.test.mjs)
// v1.453 (D.51, Hollins Ridge at real scale): nor has the high school (tests/high-school.test.mjs)
const FNS = ['buildBunrattyCourtScene', 'buildHollowScene', 'buildMarketLotScene', 'buildNorthcliffScene',
  'buildTreehouseYardScene', 'buildBellfieldCourtScene', 'buildGroceryStoreScene'];
const res = await page.evaluate((FNS) => {
  const out = {};
  for (const fn of FNS) for (const tod of ['day', 'night']) {
    const built = withSeededRandom(fn, () => window[fn](undefined, tod));
    const obsBefore = built.obstacles.length, B = built.bounds;
    const coverKey = () => JSON.stringify(built.obstacles.map(o => [o.minX, o.maxX, o.minZ, o.maxZ, o.x, o.z, o.baseY]));
    const covers = coverKey();
    const sum = g => { let s = 0; g.traverse(m => { if (m.isMesh) { const a = m.geometry.attributes.position.array; for (let i = 0; i < a.length; i += 7) s += a[i]; } }); return Math.round(s); };
    const first = addEdgeBackdrop(built, fn, tod);
    built.scene.remove(first);
    const grp = addEdgeBackdrop(built, fn, tod);
    const r = { ok: !!grp, same: !!first && sum(first) === sum(grp) && coverKey() === covers, obsSame: built.obstacles.length === obsBefore, meshes: 0, tris: 0, near: Infinity, skirtInside: 0, solid: 0 };
    if (grp) {
      grp.traverse(m => {
        if (!m.isMesh) return;
        r.meshes++;
        if (built.obstacles.some(o => o.mesh === m || o.mesh === grp)) r.solid++;
        if (!m.geometry.attributes.color) return;   // the sky card
        const p = m.geometry.attributes.position.array, sk = m.userData.skirtVerts || 0;
        r.tris += p.length / 9;
        for (let i = 0; i < p.length / 3; i++) {
          const x = p[i * 3], z = p[i * 3 + 2];
          const out = Math.max(B.minX - x, x - B.maxX, B.minZ - z, z - B.maxZ);   // how far outside the bounds (< 0 inside)
          if (i < sk) { if (out < -0.01) r.skirtInside++; }
          else r.near = Math.min(r.near, out);
        }
      });
      r.stats = grp.userData.stats;
      r.inScene = grp.parent === built.scene;
    }
    r.near = +r.near.toFixed(2);
    out[fn.replace(/^build|Scene$/g, '') + ' ' + tod] = r;
    built.scene.traverse(m => { m.geometry && m.geometry.dispose && m.geometry.dispose(); });
  }
  return out;
}, FNS);
for (const [k, r] of Object.entries(res)) {
  console.log('  ', k, JSON.stringify({ meshes: r.meshes, tris: r.tris, near: r.near, ...(r.stats || {}) }));
  // v1.307 (D.51 step 3): the Hollow's woods, river and far bank are its own; the backdrop keeps only the Bunratty
  // houses along the bluff's top, 66 m out, which the night's fog (58 m) hides, so at night none is built
  if (k === 'Hollow night') { check(`${k}: none is built past the night's fog, and no obstacle was added`, !r.ok && r.obsSame, r); continue; }
  check(`${k}: a backdrop is built into the map's own scene`, r.ok && r.inScene, r);
  // v1.392 (D.51, docs/refs/kroger.md item 7: the real centre has no houses near): the lot and the store get the real
  // bands, shops, lots, roads and woods. The store at night: its fog closes at 52 m and the outparcels start at 69 m
  // past the glass, so its own lot's cars are all that show
  if (k === 'GroceryStore night') check(`${k}: the lot's cars in it`, r.stats && r.stats.cars >= 10, r.stats);
  else if (k.startsWith('MarketLot') || k.startsWith('GroceryStore')) check(`${k}: shops and trees in it, no houses near`, r.stats && r.stats.shops >= 4 && r.stats.trees >= 40, r.stats);
  else check(`${k}: houses and trees in it`, r.stats && r.stats.houses >= 8 && r.stats.trees >= 40, r.stats);
  check(`${k}: nothing in it is an obstacle, and no obstacle was added`, r.obsSame && r.solid === 0, r);
  check(`${k}: nothing stands within 6 m of the bounds (BBs drop at 5)`, r.near >= 6, r.near);
  check(`${k}: the ground skirt stays outside the bounds`, r.skirtInside === 0, r.skirtInside);
  check(`${k}: at most 3 meshes, under 60k triangles`, r.meshes <= 3 && r.tris < 60000, { meshes: r.meshes, tris: r.tris });
  check(`${k}: the same scenery every time, the cover untouched`, r.same, r.same);
}

// in play: the scenario carries it, it costs at most 4 draw calls in any view, and the player still stops at the edge
for (const [id, fn] of [['bunratty_sean', 'Bunratty'], ['lot_1v1_marcus', 'Market lot'], ['store_1v1_tyler', 'Store'], ['bellfield_1v1_mason', 'Bellfield']]) {
  await g.scenario(id);
  const r = await page.evaluate(() => {
    applyBBHit = () => true;
    for (const e of Game.scenario.enemies || []) e.update = () => {};
    const grp = Game.scene.getObjectByName('edgeBackdrop');
    const B = Game.scenario.bounds, cx = (B.minX + B.maxX) / 2, cz = (B.minZ + B.maxZ) / 2;
    const out = { has: !!grp, views: {}, walk: {} };
    for (const [side, yaw, px, pz] of [['N', 0, cx, B.minZ + 3], ['S', Math.PI, cx, B.maxZ - 3], ['W', Math.PI / 2, B.minX + 3, cz], ['E', -Math.PI / 2, B.maxX - 3, cz]]) {
      Game.player.pos.x = px; Game.player.pos.z = pz; Game.player.yaw = yaw; Game.player.pitch = 0.03; stepGame(1 / 60);
      Game.player.yaw = yaw; Game.player.pitch = 0.03; Game.camera.updateMatrixWorld(true);
      Game.renderer.render(Game.scene, Game.camera); const withIt = Game.renderer.info.render.calls;
      grp.visible = false; Game.renderer.render(Game.scene, Game.camera); const without = Game.renderer.info.render.calls; grp.visible = true;
      out.views[side] = [without, withIt];
      for (let f = 0; f < 240; f++) { Game.keys.KeyW = true; Game.player.yaw = yaw; stepGame(1 / 60); }
      Game.keys.KeyW = false;
      const p = Game.player.pos;
      out.walk[side] = [+p.x.toFixed(2), +p.z.toFixed(2), p.x >= B.minX - 0.01 && p.x <= B.maxX + 0.01 && p.z >= B.minZ - 0.01 && p.z <= B.maxZ + 0.01];
    }
    return out;
  });
  console.log('  ', fn, JSON.stringify(r));
  check(`${fn}: the scenario's scene has the backdrop`, r.has);
  check(`${fn}: it costs at most 4 draw calls looking out each way`, Object.values(r.views).every(([a, b]) => b - a <= 4), r.views);
  check(`${fn}: walking out each way stops inside the bounds`, Object.values(r.walk).every(w => w[2]), r.walk);
  await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('lose'); enterBedroom(); });
}
// v1.502 (the critic's maps pass, 30 Nov): the five rebuilt maps whose box ended in the open mark it with a low post
// every 3 m, 0.35 m past the edge, wherever nothing solid stands there (Hollins Ridge's look); one draw call, none solid.
// The critic's spots: each had nothing visible at the edge, so each gets a post within 3 m of where you stop.
const EDGE = [['buildBunrattyCourtScene', -1, 1], ['buildNorthcliffScene', 1, -3.5], ['buildHollowScene', -1, -30],
  ['buildMarketLotScene', -1, 0], ['buildWinnmarkCourtScene', 0, 0],   // Winnmark's west stop is at its hedge: no spot
  // v1.520 (the critic's maps pass, 4 Dec): the pool and Stoneglen Close; each stop [x, z] gets a post within 3 m
  ['buildNorthcliffPoolScene', 1, 0, [[3.5, -21], [-33, -17], [-33, 5]]],
  ['buildTwinsCourseScene', 1, 0, [[-8.8, 16.4], [17.5, 0], [-17.5, 0]]]];
const posts = await page.evaluate((EDGE) => EDGE.map(([fn, side, z, stops]) => {
  const built = withSeededRandom(fn, () => window[fn](undefined, 'day')), B = built.bounds, m = built.edgePosts;
  if (!m) return { fn, none: true };
  const p = new THREE.Vector3(), M = new THREE.Matrix4(), ex = side < 0 ? B.minX : B.maxX;
  let out = 0, nearest = 1e9, solid = 0, onGround = 0;
  for (let i = 0; i < m.count; i++) {
    m.getMatrixAt(i, M); p.setFromMatrixPosition(M);
    const dx = Math.max(B.minX - p.x, p.x - B.maxX, 0), dz = Math.max(B.minZ - p.z, p.z - B.maxZ, 0);
    if (Math.max(dx, dz) > 0.3 && Math.max(dx, dz) < 0.4) out++;
    if (Math.abs(p.y - 0.225 - (built.groundY ? built.groundY(p.x, p.z) : 0)) < 0.01) onGround++;
    nearest = Math.min(nearest, Math.hypot(p.x - ex, p.z - z));
  }
  if (stops) nearest = Math.max(...stops.map(([sx, sz]) => {   // the farthest of the stops from its nearest post
    let n = 1e9;
    for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); p.setFromMatrixPosition(M); n = Math.min(n, Math.hypot(p.x - sx, p.z - sz)); }
    return n;
  }));
  solid = built.obstacles.filter(o => o.mesh === m).length;
  // v1.503 (C.7): a band near each post's top, a child of the posts (the race's hide takes both), plain by day, glowing
  // faintly by night so the line reads at 12 m where no lamp reaches
  const b = built.edgeBands, night = withSeededRandom(fn, () => window[fn](undefined, 'night')).edgeBands;
  const band = { n: b && b.count, child: !!b && b.parent === m, dayGlow: b && b.material.emissiveIntensity, nightGlow: night && night.material.emissiveIntensity,
    solid: built.obstacles.filter(o => o.mesh === b).length };
  // v1.543 (D.122): each post is an orange training cone 0.45 m tall, its collar the band
  m.geometry.computeBoundingBox(); const gb = m.geometry.boundingBox;
  const cone = { color: m.material.color.getHexString(), h: +(gb.max.y - gb.min.y).toFixed(3), foot: +(gb.max.x - gb.min.x).toFixed(3) };
  return { fn, side, cone, count: m.count, out, onGround, nearest: +nearest.toFixed(2), solid, baked: !!m.userData.noBake && m.parent === built.scene, band };
}), EDGE);
for (const r of posts) {
  check(`${r.fn}: the box's open edge has its posts, each 0.35 m out on the ground, none solid`, !r.none && r.count >= 15 && r.out === r.count && r.onGround === r.count && r.solid === 0 && r.baked, r);
  check(`${r.fn}: the posts are orange training cones, 0.45 m on a 0.26 m foot`, r.cone.color === 'f26a1b' && r.cone.h === 0.45 && r.cone.foot === 0.26, r.cone);
  if (r.side) check(`${r.fn}: a post within 3 m of the critic's stop`, r.nearest < 3, r);
  check(`${r.fn}: every post has its reflective band, glowing by night only, none solid`, r.band.n === r.count && r.band.child && r.band.dayGlow === 0 && r.band.nightGlow > 0 && r.band.solid === 0, r.band);
}
check('no page errors', g.errs.length === 0, g.errs);
await g.close();
