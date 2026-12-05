// v1.528 (backlog D.112, docs/jump-ins.md): jump-in links. `?jump=<id>` on the address stands you in that match (or on that
// screen) within seconds, on a profile kept in memory: the real save reads the same before and after. This suite opens
// the named extras, a match with every option, the list, and the first half of the scenario ids by their links;
// jumps-2 opens the second half. Each match is stepped 2 s with g.spin and must stay in play with no page error.
import { boot, check } from './lib/game.mjs';
// The spec's ten seconds is on a player's machine; CI's runners build a map two or three times slower (11-20 s seen on
// the first run, 5 Dec), so there the limit is 30 s: it still catches a jump that never arrives or stalls.
const LIMIT = process.env.CI ? 30 : 10;
export async function jumpSuite(half) {
  const g = await boot(); const { page } = g;
  const base = page.url().split('?')[0];
  const SAVE = JSON.stringify({ version: 1, savedAt: 1, accSeq: 1, persist: { cash: 77, completed: { winnmark_tutorial: true } } });
  await page.evaluate(s => localStorage.setItem('neighborhood_airsoft_save_v1', s), SAVE);
  const go = async (q) => {
    const t0 = Date.now();
    await page.goto(base + q);
    await page.waitForFunction(() => typeof Game !== 'undefined' && (Game.mode === 'scenario' || document.getElementById('jumpList').classList.contains('active')
      || (Game.jump && !['title', 'scenario_intro', 'bedroom'].includes(Game.mode))), null, { timeout: 60000 }).catch(() => {});
    return Object.assign(await page.evaluate(() => ({ mode: Game.mode, jump: Game.jump && Game.jump.id, gun: Game.persist.equipped.gun, crew: Game.persist.crew,
      tod: Game.scenario.timeOfDay, banner: document.getElementById('jumpBanner').textContent, list: document.querySelectorAll('#jumpList.active .jl-row').length,
      save: localStorage.getItem('neighborhood_airsoft_save_v1') })), { s: +((Date.now() - t0) / 1000).toFixed(1) });
  };
  const ids = await page.evaluate(() => Object.keys(SCENARIOS));
  const mine = ids.filter((_, i) => (i % 2) === (half - 1));
  if (half === 1) {
    const extras = await page.evaluate(() => Object.keys(JUMPS));
    // the lobby hosts a room: a stub link, as tests/online-lobby does, so no network is asked for
    const want = { 'first-night': 'mirror', shop: 'shop', workbench: 'workbench', mirror: 'mirror', map: 'map', phone: 'modal', lobby: 'modal', 'ctf-hold': 'scenario' };   // v1.531: ctf-hold
    const got = {};
    await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
      Net.makeTransport = (role, code, h) => { Promise.resolve().then(() => h.ready(code)); return { send: () => {}, drop: () => {}, voice: () => {}, close: () => {} }; };
    }));
    for (const x of extras) {
      got[x] = await go('?jump=' + x);
      if (x === 'lobby') got.lobby.room = await page.evaluate(() => !!document.getElementById('netLobby') && Net.active && Net.role === 'host');
    }
    console.log('   extras', JSON.stringify(Object.fromEntries(Object.entries(got).map(([k, v]) => [k, [v.mode, v.jump, v.s, v.banner.slice(0, 12)]]))));
    check(`every named extra opens its screen, with the banner, in under ${LIMIT} s`,
      extras.length === 8 && extras.every(x => got[x].mode === want[x] && got[x].jump === x && /^JUMP · /.test(got[x].banner) && got[x].s < LIMIT) && got.lobby.room, got);
    // v1.531 (D.114): ctf-hold is Flags on Bellfield, you tagged short of your flag: you walk in and are held there
    await go('?jump=ctf-hold');
    const h0 = await page.evaluate(() => ({ home: !!Game.player._goingHome, id: Game.scenario.active }));
    await page.evaluate(() => { Game.mouse.locked = true; Game.keys.KeyW = true; });   // facing the flag: walk in
    await g.spin(240);
    await page.evaluate(() => { Game.keys.KeyW = false; });
    const h1 = await page.evaluate(() => ({ home: !!Game.player._goingHome, hold: +(Game.player._holdT || 0).toFixed(1) }));
    check('ctf-hold: Flags on Bellfield, you tagged and walking to your flag, then held there', h0.home && h0.id === 'bellfield_ctf' && !h1.home && h1.hold > 4 && h1.hold <= 10, { h0, h1 });
    // &demo: a few seconds of input once the match is up (forward, then stop)
    await go('?jump=winnmark_seth_house&demo');
    await page.waitForFunction(() => Game.keys.KeyW === true, null, { timeout: 5000 }).catch(() => {});
    const d = await page.evaluate(() => ({ w: Game.keys.KeyW, locked: Game.mouse.locked }));
    check('&demo holds forward once the match is up', d.w === true && d.locked, d);
    // v1.535 (D.113): `&at=<spot>`. Every map spot in JUMP_SPOTS stands you there, in the first match on its builder,
    // facing where it looks (W walks you that way); every match has base, their-base and lane on clear ground; an
    // unknown spot leaves you at your start and the banner names the spots there are
    const spotCases = await page.evaluate(() => Object.entries(JUMP_SPOTS).flatMap(([fn, spots]) => Object.keys(spots).map(k => {
      const ids = Object.keys(SCENARIOS).filter(id => SCENARIOS[id].builderFn === fn);
      return { fn, k, ids, s: spots[k] };
    })));
    const spotBad = [];
    for (const c of spotCases) {
      let hit = null;
      for (const id of c.ids) {   // the first of the builder's matches whose play box holds the spot
        await go(`?jump=${id}&at=${c.k}`);
        const r = await page.evaluate(([x, z]) => ({ d: Math.hypot(Game.player.pos.x - x, Game.player.pos.z - z), yaw: Game.player.yaw,
          banner: document.getElementById('jumpBanner').textContent }), [c.s.x, c.s.z]);
        if (r.d < 1) { hit = Object.assign(r, { id }); break; }
      }
      if (!hit) { spotBad.push([c.fn, c.k, 'no match holds it']); continue; }
      const want = Math.atan2(-(c.s.look[0] - c.s.x), -(c.s.look[1] - c.s.z));
      const dy = Math.abs(Math.atan2(Math.sin(hit.yaw - want), Math.cos(hit.yaw - want)));
      if (dy > 0.05 || !hit.banner.includes(c.s.name)) spotBad.push([c.fn, c.k, hit]);
    }
    console.log(`   ${spotCases.length} map spots; bad: ${JSON.stringify(spotBad)}`);
    check('each map spot in JUMP_SPOTS stands you on it, facing where it looks, with its name in the banner', spotCases.length >= 8 && spotBad.length === 0, spotBad);
    const gen = [];
    for (const at of ['base', 'their-base', 'lane']) {
      await go(`?jump=lot_team_3v3&at=${at}`);
      gen.push(await page.evaluate(() => ({ x: Game.player.pos.x, z: Game.player.pos.z, clear: !collidesObstacles(Game.player.pos.x, Game.player.pos.z, Game.player.radius, Game.player.pos.y),
        banner: document.getElementById('jumpBanner').textContent })));
    }
    await page.evaluate(() => { Game.mouse.locked = true; Game.keys.KeyW = true; });   // the lane faces them: W closes in
    const lane0 = await page.evaluate(() => { const t = Game.scenario.enemies.filter(e => e.team !== 'player');
      return Math.min(...t.map(e => Math.hypot(e.pos.x - Game.player.pos.x, e.pos.z - Game.player.pos.z))); });
    await g.spin(60);
    await page.evaluate(() => { Game.keys.KeyW = false; });
    const toThem = await page.evaluate(() => { const S = Game.scenario.playerStart.pos; return Math.hypot(Game.player.pos.x - S.x, Game.player.pos.z - S.z); });
    const none = await go('?jump=lot_team_3v3&at=no_such_spot');
    const start = await page.evaluate(() => { const S = Game.scenario.playerStart.pos; return Math.hypot(Game.player.pos.x - S.x, Game.player.pos.z - S.z); });
    console.log('   generic spots', JSON.stringify(gen.map(r => [+r.x.toFixed(1), +r.z.toFixed(1), r.clear])), 'lane walked', toThem.toFixed(1), 'unknown', start.toFixed(2));
    check('base, their-base and lane: three different spots on clear ground, each named in the banner; unknown spots stay at the start and list the rest',
      gen.every(r => r.clear) && /your base/.test(gen[0].banner) && /their base/.test(gen[1].banner) && /the lane/.test(gen[2].banner)
      && Math.hypot(gen[0].x - gen[2].x, gen[0].z - gen[2].z) > 10 && Math.hypot(gen[1].x - gen[2].x, gen[1].z - gen[2].z) > 10
      && start < 0.5 && /no spot “no_such_spot” here \(base, their-base, lane, edge-lawn\)/.test(none.banner) && lane0 > 0, { gen, start, banner: none.banner });
    const o = await go('?jump=hollow_big_battle&gun=ak47&crew=eric,sean&time=night&lives=4&q=Is%20it%20fair%3F');
    const lives = await page.evaluate(() => (Game.scenario.enemies || []).filter(e => e.team !== 'player').map(e => e.lives));
    console.log('   options', JSON.stringify(o), JSON.stringify(lives));
    check('a match link with options: in play, the AK in hand, Eric and Sean in, at night, 4 lives each, the question in the banner',
      o.mode === 'scenario' && o.jump === 'hollow_big_battle' && o.gun === 'ak47' && o.crew.join() === 'eric,sean' && o.tod === 'night'
      && lives.length > 0 && lives.every(n => n === 4) && /Is it fair\?/.test(o.banner), { o, lives });
    const l = await go('?jump'), bad = await go('?jump=no_such_thing');
    check('?jump alone lists every extra and every match; an unknown id lists them too', l.list === 8 + ids.length && bad.list === l.list, { l: l.list, bad: bad.list });
    // a jump's match won: the result shows, nothing is saved
    await go('?jump=winnmark_seth_house');
    const w = await page.evaluate(() => { endScenario('win');   // the result's autosave runs here
      const r = saveGame(); return { mode: Game.mode, r, save: localStorage.getItem('neighborhood_airsoft_save_v1') }; });
    check('a jumped match won: its result shows, and the autosave and saveGame both leave the real save byte for byte what it was',
      w.mode === 'result' && w.save === SAVE && w.r.ok === false, w);
  }
  const bad = [], slow = [];
  for (const id of mine) {
    const r = await go('?jump=' + id);
    const m = r.mode === 'scenario' ? await g.spin(120) : r.mode;
    if (r.mode !== 'scenario' || r.jump !== id || !['scenario', 'result'].includes(m) || r.save !== SAVE) bad.push({ id, r, m });
    if (r.s > LIMIT) slow.push([id, r.s]);
  }
  console.log(`   ${mine.length} matches by link; slow: ${JSON.stringify(slow)}`);
  check(`each of ${mine.length} scenario ids by its link is in play and runs 2 s, the save untouched`, mine.length > 40 && bad.length === 0, bad.slice(0, 5));
  check(`each stands the player in its match within ${LIMIT} s`, slow.length === 0, slow);
  check('no page errors', g.errs.length === 0, g.errs.slice(0, 5));
  await g.close();
}
if (/jumps\.test\.mjs$/.test(process.argv[1] || '')) await jumpSuite(1);
