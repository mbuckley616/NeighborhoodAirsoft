// v1.535 (backlog D.113, docs/jump-ins.md): named spots on jump links, `&at=<spot>`. Each map spot in JUMP_SPOTS stands you
// on it in a match of its map, facing where it looks, its name in the banner; every match has base, their-base and lane
// on clear ground; an unknown spot leaves you at your start and the banner lists the ones there are. Its own suite
// because `jumps` already opens half the matches and sits near run.mjs's 10 minutes on CI.
import { boot, check } from './lib/game.mjs';
const g = await boot(); const { page } = g;
const base = page.url().split('?')[0];
const go = async (q) => {
  await page.goto(base + q);
  await page.waitForFunction(() => typeof Game !== 'undefined' && Game.mode === 'scenario' && Game.jump, null, { timeout: 60000 }).catch(() => {});
  await page.waitForFunction(() => / · (at |no spot)/.test(document.getElementById('jumpBanner').textContent), null, { timeout: 10000 }).catch(() => {});
  return page.evaluate(() => ({ mode: Game.mode, banner: document.getElementById('jumpBanner').textContent }));
};
// the match each map's spots are checked in (one whose play box holds them)
const MATCH = { buildBunrattyCourtScene: 'bunratty_team_4v4', buildHollowScene: 'hollow_big_battle', buildWinnmarkCourtScene: 'winnmark_team_3v3',
  buildMarketLotScene: 'lot_team_3v3', buildNorthcliffScene: 'northcliff_twins_3v3', buildNorthcliffPoolScene: 'pool_night_3v3',
  buildTwinsCourseScene: 'stoneglen_hold_treehouse' };
const spotCases = await page.evaluate(() => Object.entries(JUMP_SPOTS).flatMap(([fn, spots]) => Object.entries(spots).map(([k, s]) => ({ fn, k, s }))));
const spotBad = [];
for (const c of spotCases) {
  const id = MATCH[c.fn];
  if (!id) { spotBad.push([c.fn, c.k, 'no match named for its map in this suite']); continue; }
  await go(`?jump=${id}&at=${c.k}`);
  const r = await page.evaluate(([x, z]) => ({ d: Math.hypot(Game.player.pos.x - x, Game.player.pos.z - z), yaw: Game.player.yaw,
    banner: document.getElementById('jumpBanner').textContent }), [c.s.x, c.s.z]);
  const want = Math.atan2(-(c.s.look[0] - c.s.x), -(c.s.look[1] - c.s.z));
  const dy = Math.abs(Math.atan2(Math.sin(r.yaw - want), Math.cos(r.yaw - want)));
  if (r.d > 1 || dy > 0.05 || !r.banner.includes(c.s.name)) spotBad.push([c.fn, c.k, id, r]);
}
console.log(`   ${spotCases.length} map spots; bad: ${JSON.stringify(spotBad)}`);
check('each map spot in JUMP_SPOTS stands you on it, facing where it looks, with its name in the banner', spotCases.length >= 8 && spotBad.length === 0, spotBad);
const gen = [];
for (const at of ['base', 'their-base', 'lane']) {
  await go(`?jump=lot_team_3v3&at=${at}`);
  gen.push(await page.evaluate(() => ({ x: Game.player.pos.x, z: Game.player.pos.z, clear: !collidesObstacles(Game.player.pos.x, Game.player.pos.z, Game.player.radius, Game.player.pos.y),
    banner: document.getElementById('jumpBanner').textContent })));
}
// the lane faces them: a second of W closes the distance to the nearest of their kids
const near = () => page.evaluate(() => Math.min(...Game.scenario.enemies.filter(e => e.team !== 'player').map(e => Math.hypot(e.pos.x - Game.player.pos.x, e.pos.z - Game.player.pos.z))));
const sx = await page.evaluate(() => [Game.player.pos.x, Game.player.pos.z, Game.player.yaw]);
await page.evaluate(() => { Game.mouse.locked = true; Game.keys.KeyW = true; });
await g.spin(60);
await page.evaluate(() => { Game.keys.KeyW = false; });
const walked = await page.evaluate(([x, z, yaw]) => { const dx = Game.player.pos.x - x, dz = Game.player.pos.z - z;
  return (dx * -Math.sin(yaw) + dz * -Math.cos(yaw)); }, sx);   // metres along the way he faced
const none = await go('?jump=lot_team_3v3&at=no_such_spot');
const start = await page.evaluate(() => { const S = Game.scenario.playerStart.pos; return Math.hypot(Game.player.pos.x - S.x, Game.player.pos.z - S.z); });
console.log('   generic spots', JSON.stringify(gen.map(r => [+r.x.toFixed(1), +r.z.toFixed(1), r.clear])), 'W from the lane', walked.toFixed(1), 'm; unknown', start.toFixed(2), 'from the start');
check('base, their-base and lane: three spots on clear ground over 10 m apart, each named in the banner; W walks you the way you face',
  gen.every(r => r.clear) && /your base/.test(gen[0].banner) && /their base/.test(gen[1].banner) && /the lane/.test(gen[2].banner)
  && Math.hypot(gen[0].x - gen[2].x, gen[0].z - gen[2].z) > 10 && Math.hypot(gen[1].x - gen[2].x, gen[1].z - gen[2].z) > 10 && walked > 2, { gen, walked });
check('an unknown spot leaves you at your start and the banner lists the spots there are',
  start < 0.5 && /no spot “no_such_spot” here \(base, their-base, lane, edge-lawn\)/.test(none.banner), { start, banner: none.banner });
// v1.552 (critic, 7 Dec): the banner sits under the round clock and the "Click to capture mouse" hint, not over them
const over = (a, b) => a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const layout = [];
for (const id of ['bellfield_ctf', 'winter_lot_doors']) {
  await page.goto(base + `?jump=${id}`);   // not go(): it waits for a spot's name, and a plain jump's banner would be gone
  await page.waitForFunction(() => typeof Game !== 'undefined' && Game.mode === 'scenario' && Game.jump
    && document.getElementById('jumpBanner').classList.contains('show'), null, { timeout: 60000 }).catch(() => {});
  layout.push(await page.evaluate((id) => {
    const R = (n) => { const e = document.getElementById(n); if (!e || getComputedStyle(e).display === 'none') return null; const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; };
    const shown = document.getElementById('jumpBanner').classList.contains('show');
    const before = { banner: R('jumpBanner'), timer: R('timerHud') };          // as the page's own frames placed it
    document.getElementById('pauseHint').style.display = 'block';             // the mouse let go, the hint up
    jumpBannerPlace();
    return { id, shown, before, after: { banner: R('jumpBanner'), timer: R('timerHud'), hint: R('pauseHint') } };
  }, id));
}
console.log('   banner layout', JSON.stringify(layout.map(l => [l.id, l.shown, l.before.timer && Math.round(l.before.timer.bottom), Math.round(l.before.banner.top), l.after.hint && Math.round(l.after.hint.bottom), Math.round(l.after.banner.top)])));
check('the jump banner covers neither the round clock nor the mouse hint',
  layout.every(l => l.shown && l.before.timer && !over(l.before.banner, l.before.timer) && l.after.hint && !over(l.after.banner, l.after.timer) && !over(l.after.banner, l.after.hint)), layout);
check('no page errors', g.errs.length === 0, g.errs.slice(0, 5));
await g.close();
