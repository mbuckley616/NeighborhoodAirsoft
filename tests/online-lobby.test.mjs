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
  bigs: [...document.querySelectorAll('#netLobby .lb-big')].map(b => b.querySelector('.lb-big-label').textContent + '=' + b.querySelector('.lb-big-value').textContent),
  bigOff: [...document.querySelectorAll('#netLobby .lb-big')].map(b => b.disabled),
  pickers: [...document.querySelectorAll('#netLobby .lb-picker')].map(p => p.id),
  a: [...document.querySelectorAll('#netSideA .lb-player:not(.lb-empty) .lb-pname')].map(x => x.textContent),
  b: [...document.querySelectorAll('#netSideB .lb-player:not(.lb-empty) .lb-pname')].map(x => x.textContent),
  faces: document.querySelectorAll('#netLobby canvas.lb-face').length,
  colours: [...document.querySelectorAll('#netLobby .lb-team')].map(t => getComputedStyle(t).borderLeftColor),
  start: (document.getElementById('netStartBtn') || {}).textContent, opts: JSON.stringify(Net.opts),
}));
const r1 = await room(), ink1 = await faceInk();
console.log('   room', JSON.stringify(r1), JSON.stringify(ink1));
check('three big rows, GAME, MAP and OPTIONS, showing what is set; no picker open yet',
  r1.bigs.length === 3 && /^GAME=Team Battle$/.test(r1.bigs[0]) && /^MAP=Winnmark Court$/.test(r1.bigs[1]) && /^OPTIONS=3v3 · Day · 3 lives · no clock$/.test(r1.bigs[2])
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
  c('[data-grp="size"][data-val="2"]'); c('[data-grp="tod"][data-val="night"]'); c('[data-grp="lives"][data-val="5"]'); c('[data-grp="clock"][data-val="300"]'); });
const o1 = await room();
check('OPTIONS holds team size, day or night, lives and the clock; the row reads them back and the room has them',
  o1.pickers.join() === 'netPickOptions' && o1.bigs[2] === 'OPTIONS=2v2 · Night · 5 lives · 5:00 clock'
  && /"size":2/.test(o1.opts) && /"tod":"night"/.test(o1.opts) && /"lives":5/.test(o1.opts) && /"clock":300/.test(o1.opts) && o1.a.length === 2 && o1.b.length === 2, o1);
await page.evaluate(() => document.getElementById('netLb_game').click());
const gm = await page.evaluate(() => ({ pickers: [...document.querySelectorAll('#netLobby .lb-picker')].map(p => p.id), types: [...document.querySelectorAll('.lb-game')].map(b => b.textContent) }));
check('GAME shows the game types online today: Team Battle', gm.pickers.join() === 'netPickGame' && gm.types.length === 1 && /Team Battle/.test(gm.types[0]), gm);
await page.evaluate(() => document.getElementById('netLb_map').click());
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
check('no page errors', g.errs.length === 0, g.errs);
await g.close();
