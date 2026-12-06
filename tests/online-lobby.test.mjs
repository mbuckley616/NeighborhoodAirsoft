// v1.519 (D.110, audit 7 of 7, Michael: A): the online room is a lobby. One game through a stub transport, a friend played
// from here as messages. The host's room: GAME, MAP and OPTIONS as three big rows; MAP opens a grid of the opened maps
// with a big preview and a line about the place, and a pick there is the room's map; OPTIONS holds team size, day or
// night, lives and clock; the players column has each side in its colour, a face for every person and kid, and START.
// Then the same game joins a room as a guest: the rows are read only, the host's face and his look came with the room.
import { boot, check } from './lib/game.mjs';
const g = await boot(); const { page } = g;
await g.bedroom();
await page.evaluate(() => {
  Net.makeTransport = (role, code, h) => {
    window.__h = h; window.__out = [];
    Promise.resolve().then(() => h.ready(code));
    return { send: (m, to) => window.__out.push({ m, to: to || null }), drop: () => {}, voice: () => {}, close: () => {} };
  };
});
// every map open, so the picker's grid is full
await page.evaluate(() => { for (const m of PICKUP_MAPS) if (!isZoneUnlocked(m.zone)) { Game.persist.completed = Game.persist.completed || {};
  for (const [id, sc] of Object.entries(SCENARIOS)) if (!sc.tutorial) Game.persist.completed[id] = true; } });
await page.evaluate(() => { openPickupBoard(); Object.assign(pickupState, { map: 'winnmark', size: 3, lives: 3, clock: 0, tod: 'day' });
  document.getElementById('pickupOnlineBtn').click(); Net.name = 'Hosty'; netHost(); });
await page.waitForFunction(() => document.getElementById('netLobby'));
await page.evaluate(() => window.__h.data({ t: 'hello', ver: netVersion(), name: 'Reddy', look: { skin: 2, hair: 'buzz', shirtColor: 0xcc3333 }, gun: 'pistol' }, 'g1'));
const faceInk = () => page.evaluate(() => [...document.querySelectorAll('#netLobby canvas.lb-face')].map(cv => {
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; }));
const room = () => page.evaluate(() => ({
  bigs: [...document.querySelectorAll('#netLobby .lb-big:not(.lb-time)')].map(b => b.querySelector('.lb-big-label').textContent + '=' + b.querySelector('.lb-big-value').textContent),
  time: [...document.querySelectorAll('#netLobby .lb-left > *')].map(x => x.id).filter(Boolean).slice(0, 3).join(),
  tod: [...document.querySelectorAll('#netLb_time .lb-time-btn')].map(b => (b.classList.contains('on') ? '*' : '') + b.dataset.val + (b.disabled ? '-' : '')).join(),
  bigOff: [...document.querySelectorAll('#netLobby .lb-big:not(.lb-time)')].map(b => b.disabled),
  pickers: [...document.querySelectorAll('#netLobby .lb-picker')].map(p => p.id),
  a: [...document.querySelectorAll('#netSideA .lb-player:not(.lb-empty) .lb-pname')].map(x => x.textContent),
  b: [...document.querySelectorAll('#netSideB .lb-player:not(.lb-empty) .lb-pname')].map(x => x.textContent),
  faces: document.querySelectorAll('#netLobby canvas.lb-face').length,
  colours: [...document.querySelectorAll('#netLobby .lb-team')].map(t => getComputedStyle(t).borderLeftColor),
  start: (document.getElementById('netStartBtn') || {}).textContent, opts: JSON.stringify(Net.opts),
}));
const r1 = await room(), ink1 = await faceInk();
console.log('   room', JSON.stringify(r1), JSON.stringify(ink1));
check('the big rows, GAME, TIME (day or night, before the map), MAP and OPTIONS, showing what is set; no picker open yet',
  r1.bigs.length === 3 && /^GAME=Team Battle$/.test(r1.bigs[0]) && /^MAP=Winnmark Court$/.test(r1.bigs[1]) && /^OPTIONS=3v3 · 3 lives · no clock · Own guns$/.test(r1.bigs[2])
  && r1.time === 'netLb_game,netLb_time,netLb_map' && r1.tod === '*day,night'
  && r1.bigOff.every(x => !x) && r1.pickers.length === 0, r1);
check('the players column: Hosty and two kids on Blue, Reddy and two kids on Red, each with a face drawn, the sides in two colours; START',
  r1.a[0] === 'Hosty' && r1.a.length === 3 && r1.b[0] === 'Reddy' && r1.b.length === 3 && r1.faces === 6 && ink1.length === 6 && ink1.every(n => n > 50)
  && r1.colours[0] !== r1.colours[1] && /START/.test(r1.start), { r1, ink1 });

// MAP: the grid, the preview, a pick
await page.evaluate(() => document.getElementById('netLb_map').click());
const m1 = await page.evaluate(() => ({ pickers: [...document.querySelectorAll('#netLobby .lb-picker')].map(p => p.id),
  tiles: [...document.querySelectorAll('#netPickMap .lb-map')].map(b => b.dataset.val), on: (document.querySelector('#netPickMap .lb-map.on') || {}).dataset?.val,
  thumbs: document.querySelectorAll('#netPickMap .lb-map .lb-thumb').length, preview: document.querySelector('#netPickMap .lb-preview-name').textContent,
  line: document.getElementById('netMapLine').textContent, open: pickupMapsOpen().map(m => m.key) }));
check('MAP opens a grid of every opened map, each a picture, the room’s map marked, its name and a line in the big preview',
  m1.pickers.join() === 'netPickMap' && m1.tiles.join() === m1.open.join() && m1.tiles.length >= 2 && m1.thumbs === m1.tiles.length && m1.on === 'winnmark'
  && m1.preview === 'Winnmark Court' && m1.line.length > 20, m1);
const other = m1.tiles.find(k => k !== 'winnmark');
await page.evaluate(k => document.querySelector(`#netPickMap .lb-map[data-val="${k}"]`).dispatchEvent(new MouseEvent('mouseenter')), other);
const hov = await page.evaluate(() => ({ preview: document.querySelector('#netPickMap .lb-preview-name').textContent, line: document.getElementById('netMapLine').textContent, map: Net.opts.map }));
await page.evaluate(k => document.querySelector(`#netPickMap .lb-map[data-val="${k}"]`).click(), other);
const m2 = await room();
const told = await page.evaluate(() => (window.__out || []).filter(o => o.m.t === 'lobby').pop());
check('a map under the mouse shows in the preview without picking it; clicking it makes it the room’s, the MAP row says so, and the friend is told',
  hov.map === 'winnmark' && hov.preview === PICKUPNAME(other) && JSON.parse(m2.opts).map === other && m2.bigs[1] === 'MAP=' + PICKUPNAME(other)
  && told && told.m.opts.map === other, { hov, m2: m2.bigs, told: told && told.m.opts });
function PICKUPNAME(k) { return { winnmark: 'Winnmark Court', bunratty: 'Bunratty Court', hollow: 'The Hollow', market_lot: 'Riverside Market lot', northcliff: 'Northcliff Trace',
  bellfield: 'Bellfield Court', high_school: 'Hollins Ridge High', country_club: 'Willow Bend', store: 'Inside Riverside Market' }[k]; }

// OPTIONS: size, time of day, lives, clock
await page.evaluate(() => document.getElementById('netLb_options').click());
await page.evaluate(() => { const c = s => document.querySelector(`#netPickOptions ${s}`).click();
  c('[data-grp="size"][data-val="2"]'); c('[data-grp="lives"][data-val="5"]'); c('[data-grp="clock"][data-val="300"]'); c('[data-grp="weapons"][data-val="autos"]'); });
const optTod = await page.evaluate(() => document.querySelectorAll('#netPickOptions [data-grp="tod"]').length);
await page.evaluate(() => document.querySelector('#netLb_time [data-val="night"]').click());
const o1 = await room();
check('OPTIONS holds team size, lives, the clock and the weapons rule (no day or night: the TIME row has it); TIME’s Night is the room’s; the rows read them back',
  optTod === 0 && o1.tod === 'day,*night' && o1.pickers.join() === 'netPickOptions' && o1.bigs[2] === 'OPTIONS=2v2 · 5 lives · 5:00 clock · Automatics' && /"weapons":"autos"/.test(o1.opts)
  && /"size":2/.test(o1.opts) && /"tod":"night"/.test(o1.opts) && /"lives":5/.test(o1.opts) && /"clock":300/.test(o1.opts) && o1.a.length === 2 && o1.b.length === 2, o1);
await page.evaluate(() => document.getElementById('netLb_game').click());
const gm = await page.evaluate(() => ({ pickers: [...document.querySelectorAll('#netLobby .lb-picker')].map(p => p.id), types: [...document.querySelectorAll('.lb-game')].map(b => b.textContent) }));
check('GAME shows the game types online today: Team Battle', gm.pickers.join() === 'netPickGame' && gm.types.length === 1 && /Team Battle/.test(gm.types[0]), gm);
await page.evaluate(() => document.getElementById('netLb_map').click());
// v1.545 (D.121): the map grid's pictures are taken at the room's time of day, by night every one
const thumbsTod = await page.evaluate(() => [...document.querySelectorAll('#netPickMap .lb-thumb')].map(t => t.dataset.tod));
check('by night the map grid’s pictures are all asked for at night', thumbsTod.length >= 3 && thumbsTod.every(t => t === 'night'), thumbsTod);
const shotKeys = await page.evaluate(async () => { const t = Net.opts.template; await new Promise(r => setTimeout(r, 1500));
  return [...MAP_SHOT.cache.keys()].filter(k => /\|night$/.test(k)).length; });
check('the map screen’s shots were taken for the night', shotKeys >= 1, shotKeys);
await g.shot('online-lobby-host');
// the lobby message carries each person's look and gun, for the guests' faces
const lob = await page.evaluate(() => (window.__out || []).filter(o => o.m.t === 'lobby').pop().m);
check('the room told to the friend carries each person’s look and gun', lob.people.every(p => p.look && typeof p.gun === 'string') && lob.people.find(p => p.name === 'Reddy').look.hair === 'buzz', lob.people);

// The same game as a guest: the room as the host sends it
await page.evaluate(() => { netClose(); Net.name = 'Reddy'; netJoin('ABCD'); });
await page.evaluate(lob => window.__h.data(Object.assign({}, lob, { you: 'net_p1' }), 'host'), lob);
await page.waitForFunction(() => document.getElementById('netLobby'));
const gr = await room(), gink = await faceInk();
console.log('   guest', JSON.stringify(gr), JSON.stringify(gink));
check('a guest sees the same rows, read only, no START; the players with faces, the host’s from the look the room carried',
  gr.bigOff.every(x => x) && gr.pickers.length === 0 && gr.bigs[1] === 'MAP=' + PICKUPNAME(other) && !gr.start && gr.a[0] === 'Hosty' && gr.b[0] === 'Reddy'
  && gink.length === gr.faces && gink.every(n => n > 50), { gr, gink });
await g.shot('online-lobby-guest');

// v1.545 (D.121): the weapons rule at START. Automatics: every person and kid an MP5, yours in your hand for the match only.
async function startWith(rule) {
  await page.evaluate(rule => { netClose(); closeModal(); }, rule);
  await g.bedroom();
  await page.evaluate(rule => { Game.persist.equipped.gun = 'pistol'; Game.persist.loadoutSlots[0] = { kind: 'gun', refId: 'pistol' };
    openPickupBoard(); Object.assign(pickupState, { map: 'winnmark', size: 3, lives: 3, clock: 0, tod: 'day', weapons: rule });
    document.getElementById('pickupOnlineBtn').click(); Net.name = 'Hosty'; netHost(); }, rule);
  await page.waitForFunction(() => document.getElementById('netLobby'));
  await page.evaluate(() => window.__h.data({ t: 'hello', ver: netVersion(), name: 'Reddy', look: { skin: 2, hair: 'buzz', shirtColor: 0xcc3333 }, gun: 'ak47' }, 'g1'));
  await page.evaluate(() => document.getElementById('netStartBtn').click());
  await page.waitForFunction(() => Game.mode === 'scenario_intro', null, { timeout: 60000, polling: 250 });
  return page.evaluate(() => ({ roster: Net.roster.map(r => r.side + ':' + r.id + ':' + r.gun), sent: (window.__out.filter(o => o.m.t === 'match').pop() || { m: {} }).m.roster.map(r => r.gun),
    mine: Game.persist.equipped.gun, slot0: JSON.stringify(Game.persist.loadoutSlots[0]), enemies: SCENARIOS.pickup_game.enemySetup.map(e => e.weapon), desc: SCENARIOS.pickup_game.desc }));
}
const au = await startWith('autos');
console.log('   autos', JSON.stringify(au));
check('Automatics: every person and kid on the roster has the MP5, the friend is told so, your hand holds it and the kids in your game carry it',
  au.roster.length === 6 && au.roster.every(x => x.endsWith(':mp5')) && au.sent.every(x => x === 'mp5') && au.mine === 'mp5' && /mp5/.test(au.slot0)
  && au.enemies.every(w => w === 'mp5') && /MP5/.test(au.desc), au);
const back = await page.evaluate(() => { endScenario('forfeit'); return { gun: Game.persist.equipped.gun, slot0: JSON.stringify(Game.persist.loadoutSlots[0]), owned: !!Game.persist.owned.mp5 }; });
check('after the match your own gun is back in your hand, and the MP5 was never yours', back.gun === 'pistol' && /"pistol"/.test(back.slot0) && !back.owned, back);
const pw = await startWith('power');
console.log('   power', JSON.stringify(pw));
const m60 = pw.roster.filter(x => x.endsWith(':m60'));
check('Power weapon: one M60 a side, each to that side’s person (Hosty on Blue, Reddy on Red), everyone else the Electric Pistol; the briefing names them',
  m60.length === 2 && m60.includes('A:net_p0:m60') && m60.includes('B:net_p1:m60') && pw.roster.filter(x => !x.endsWith(':m60')).every(x => x.endsWith(':epistol'))
  && pw.mine === 'm60' && /M60 went to you and Reddy|M60 went to Reddy and you/.test(pw.desc), pw);
await page.evaluate(() => { endScenario('forfeit'); });
const own = await startWith('own');
check('Bring your own: everyone keeps his gun (Reddy his AK, you your Spring Pistol)', own.roster.includes('B:net_p1:ak47') && own.mine === 'pistol' && !/Weapons:/.test(own.desc), own);
await page.evaluate(() => { endScenario('forfeit'); });
check('no page errors', g.errs.length === 0, g.errs);
await g.close();
