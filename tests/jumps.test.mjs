// v1.528 (backlog D.112, docs/jump-ins.md): jump-in links. `?jump=<id>` on the address stands you in that match (or on that
// screen) within seconds, on a profile kept in memory: the real save reads the same before and after. This suite opens
// the named extras, a match with every option, the list, and the first third of the scenario ids by their links;
// jumps-2 and jumps-3 open the other two thirds. (Tests only, 13 Dec: the weekly run of 13 Dec killed this suite at
// run.mjs's 10 minutes, 7 min into its half of 102 ids at 8-9 s each on CI; thirds keep each suite near 5 min.) Each match is stepped 2 s with g.spin and must stay in play with no page error.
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
    // v1.548: CI saw one goto in ~50 aborted (net::ERR_ABORTED, the page still tearing down the last match's frame);
    // an aborted navigation is tried once more, a second abort still throws.
    await page.goto(base + q).catch(async (e) => { if (!/ERR_ABORTED|detached/.test(String(e))) throw e; await page.waitForTimeout(500); await page.goto(base + q); });
    await page.waitForFunction(() => typeof Game !== 'undefined' && (Game.mode === 'scenario' || document.getElementById('jumpList').classList.contains('active')
      || (Game.jump && !['title', 'scenario_intro', 'bedroom'].includes(Game.mode))), null, { timeout: 60000 }).catch(() => {});
    return Object.assign(await page.evaluate(() => ({ mode: Game.mode, jump: Game.jump && Game.jump.id, gun: Game.persist.equipped.gun, crew: Game.persist.crew,
      tod: Game.scenario.timeOfDay, banner: document.getElementById('jumpBanner').textContent, list: document.querySelectorAll('#jumpList.active .jl-row').length,
      save: localStorage.getItem('neighborhood_airsoft_save_v1') })), { s: +((Date.now() - t0) / 1000).toFixed(1) });
  };
  const ids = await page.evaluate(() => Object.keys(SCENARIOS));
  const mine = ids.filter((_, i) => (i % 3) === (half - 1));   // half is the third, 1-3
  if (half === 1) {
    const extras = await page.evaluate(() => Object.keys(JUMPS));
    // the lobby hosts a room: a stub link, as tests/online-lobby does, so no network is asked for
    const want = { 'first-night': 'mirror', shop: 'shop', workbench: 'workbench', mirror: 'mirror', map: 'map', 'map-summer': 'map', phone: 'modal', lobby: 'modal', 'ctf-hold': 'scenario', reload: 'scenario' };   // v1.531: ctf-hold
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
      extras.length === 10 && extras.every(x => got[x].mode === want[x] && got[x].jump === x && /^JUMP · /.test(got[x].banner) && got[x].s < LIMIT) && got.lobby.room, got);
    // v1.544 (D.120): map-summer shows the Fall and Winter tabs locked
    await go('?jump=map-summer');
    const ms = await page.evaluate(() => [...document.querySelectorAll('#mapSeasons button')].map(b => b.dataset.season + (b.classList.contains('locked') ? '-' : '')).join());
    check('map-summer: the summer open, Fall and Winter locked', ms === 'summer,fall-,winter-', ms);
    // v1.531 (D.114): ctf-hold is Flags on Bellfield, you tagged short of your flag: you walk in and are held there
    await go('?jump=ctf-hold');
    const h0 = await page.evaluate(() => ({ home: !!Game.player._goingHome, id: Game.scenario.active }));
    await page.evaluate(() => { Game.mouse.locked = true; Game.keys.KeyW = true; });   // facing the flag: walk in
    await g.spin(240);
    await page.evaluate(() => { Game.keys.KeyW = false; });
    const h1 = await page.evaluate(() => ({ home: !!Game.player._goingHome, hold: +(Game.player._holdT || 0).toFixed(1) }));
    check('ctf-hold: Flags on Bellfield, you tagged and walking to your flag, then held there', h0.home && h0.id === 'bellfield_ctf' && !h1.home && h1.hold > 0 && h1.hold <= 5, { h0, h1 });   // v1.548: the hold is 5 s (backlog 125)
    // v1.571: a jump onto a hill stands you on the ground before the first click (it opened 3.7 m under the street)
    await go('?jump=winnmark_seth_house');
    await page.evaluate(() => { Game.mouse.locked = false; });
    await g.spin(30);
    const st = await page.evaluate(() => { const p = Game.player.pos; const gy = scenarioGroundY(p.x, p.z);
      return { y: +p.y.toFixed(2), ground: +gy.toFixed(2), eye: +(Game.camera.position.y - gy).toFixed(2), locked: Game.mouse.locked }; });
    check('a jump onto a hill stands you on the ground with the mouse still free', !st.locked && st.ground > 1 && Math.abs(st.y - st.ground) < 0.05 && st.eye > 1, st);
    // &demo: a few seconds of input once the match is up (forward, then stop)
    await go('?jump=winnmark_seth_house&demo');
    await page.waitForFunction(() => Game.keys.KeyW === true, null, { timeout: 5000 }).catch(() => {});
    const d = await page.evaluate(() => ({ w: Game.keys.KeyW, locked: Game.mouse.locked }));
    check('&demo holds forward once the match is up', d.w === true && d.locked, d);
    const o = await go('?jump=hollow_big_battle&gun=ak47&crew=eric,sean&time=night&lives=4&q=Is%20it%20fair%3F');
    const lives = await page.evaluate(() => (Game.scenario.enemies || []).filter(e => e.team !== 'player').map(e => e.lives));
    console.log('   options', JSON.stringify(o), JSON.stringify(lives));
    check('a match link with options: in play, the AK in hand, Eric and Sean in, at night, 4 lives each, the question in the banner',
      o.mode === 'scenario' && o.jump === 'hollow_big_battle' && o.gun === 'ak47' && o.crew.join() === 'eric,sean' && o.tod === 'night'
      && lives.length > 0 && lives.every(n => n === 4) && /Is it fair\?/.test(o.banner), { o, lives });
    // v1.542 (D.115): a match's jump comes with the gear its point of the ladder paid for: the first match little, the
    // last an automatic and nearly all the armor, worn; more never less further up
    const order = await page.evaluate(() => { const o = []; for (const z of ladderZones()) for (const m of (PIN_SCENARIO_GROUPS[z.key] || [])) if (SCENARIOS[m] && !o.includes(m)) o.push(m); return o; });
    const kits = [];
    for (const id of [order[0], order[Math.floor(order.length / 3)], order[Math.floor(order.length * 2 / 3)], order[order.length - 1]]) {
      await go('?jump=' + id);
      kits.push(await page.evaluate(id => ({ id, kit: Game.jump.kit, inHand: Game.gun.type, auto: GUN_SPECS[Game.gun.type].fireMode === 'auto',
        armor: Object.values(Game.persist.equipped.armor), hits: Game.player.maxHits, mode: Game.mode }), id));
    }
    console.log('   kits', JSON.stringify(kits.map(k => [k.id, k.kit && k.kit.budget, k.inHand, k.armor.join('+'), k.hits])));
    const last = kits[kits.length - 1];
    check('the last match\'s jump: an automatic in hand and at least three armor pieces worn (more hits)',
      last.mode === 'scenario' && last.auto && last.inHand === last.kit.gun && last.armor.length >= 3 && last.hits > 2, last);
    check('the first match\'s jump: a new game\'s kit, the Spring Pistol and no armor', kits[0].armor.length === 0 && kits[0].inHand === 'pistol', kits[0]);
    check('further up the ladder, never less: the budget, the gun\'s price and the armor grow or hold',
      kits.every((k, i) => !i || (k.kit.budget >= kits[i - 1].kit.budget && k.armor.length >= kits[i - 1].armor.length)), kits.map(k => k.kit));
    const l = await go('?jump'), bad = await go('?jump=no_such_thing');
    check('?jump alone lists every extra and every match; an unknown id lists them too', l.list === 10 + ids.length && bad.list === l.list, { l: l.list, bad: bad.list });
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
  check(`each of ${mine.length} scenario ids by its link is in play and runs 2 s, the save untouched`, mine.length > 25 && bad.length === 0, bad.slice(0, 5));
  check(`each stands the player in its match within ${LIMIT} s`, slow.length === 0, slow);
  check('no page errors', g.errs.length === 0, g.errs.slice(0, 5));
  await g.close();
}
if (/jumps\.test\.mjs$/.test(process.argv[1] || '')) await jumpSuite(1);
