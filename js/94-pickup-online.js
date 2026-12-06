
// =====================================================================
// v1.201 (D.22 step 1, Michael: A on "A better game" 3, "a Pickup Game board in the bedroom: any opened zone, the mode,
// day or night, team sizes and which kids, lives, a clock; pays a little"). The corkboard on the bedroom's north wall
// sets up a team match on any map whose zone is open: how many a side (1v1 up to the map's 4v4, or 3v3 on Winnmark),
// day or night, and lives (1, 3 or 5, for every kid and for you as hits). Each map's match is its biggest team
// battle with the sides cut to size: your side's kids and theirs are the first ones it lists, at their own spots, with
// their own guns. PLAY writes it as SCENARIOS.pickup_game and goes through the usual briefing. It pays $3 for a win
// and $1 for a loss, and never counts as a ladder win. The mode (free-for-all), which kids, and a clock come next.
const PICKUP_MAPS = [
  { key: 'winnmark',     zone: 'winnmark_court', name: 'Winnmark Court',          template: 'winnmark_team_3v3', ffa: 'winnmark_ffa' },
  { key: 'bunratty',     zone: 'bunratty_court', name: 'Bunratty Court',          template: 'bunratty_team_4v4', ffa: 'bunratty_ffa' },
  { key: 'hollow',       zone: 'hollow',         name: 'The Hollow',              template: 'hollow_big_battle', ffa: 'hollow_ffa',
    // v1.202: the Ten-Way's first three share the south fort; take them spread out, one from each fort first
    ffaOrder: ['seth', 'sean', 'devon', 'joe', 'mason', 'ryan', 'brooke', 'eric', 'rebecca'] },
  { key: 'market_lot',   zone: 'market_lot',     name: 'Riverside Market lot',    template: 'lot_night_4v4', ffa: 'lot_ffa',
    // v1.265 (Michael: A on the free-for-all starts): Marcus and Jamie, its first two, both had your start nearer than
    // each other's, so a 3- or 4-way was them coming for you; in this order every size keeps the rule
    ffaOrder: ['tyler', 'chris', 'brooke', 'owen', 'marcus', 'jamie'] },
  { key: 'northcliff',   zone: 'northcliff',     name: 'Northcliff Trace',        template: 'northcliff_night_4v4' },
  { key: 'bellfield',    zone: 'northcliff',     name: 'Bellfield Court',         template: 'bellfield_night_4v4' },
  { key: 'high_school',  zone: 'high_school',    name: 'Hollins Ridge High',      template: 'school_night_4v4' },
  { key: 'country_club', zone: 'country_club',   name: 'Willow Bend',             template: 'club_night_4v4' },
  { key: 'store',        zone: 'grocery_store',  name: 'Inside Riverside Market', template: 'store_night_4v4' },
];
const PICKUP_LIVES = [1, 3, 5];
const PICKUP_REWARDS = { win: 30, lose: 10 };   // scaledReward: $3 and $1
// v1.204 (D.22 step 4, a clock): Off, or 3, 5 or 10 minutes. Time up, the side with more lives left wins (in a
// free-for-all, you need more than any one kid); level is a draw, paid as a loss, as the flags' clock (v1.191).
const PICKUP_CLOCKS = [0, 180, 300, 600];
// v1.352 (D.70 step 3, Michael: B, "shown around the real dates or switched on from the Pickup Game board"): the board's
// Holiday row. By the date (the default) is Halloween from 17 Oct to 1 Nov and nothing the rest of the year; Halloween
// puts the houses' lanterns and webs and the kids' costumes on whatever the date; Off takes them off in the season.
// It holds for the pickup match only; the ladder's matches always go by the date.
const PICKUP_HOLIDAYS = ['date', 'halloween', 'none'];
const PICKUP_HOLIDAY_LABELS = { date: 'By the date', halloween: 'Halloween', none: 'Off' };
const pickupState = { map: 'winnmark', mode: 'teams', size: 2, ways: 4, tod: 'day', lives: 3, clock: 0, holiday: 'date', ours: null, theirs: null, ffaKids: null, weapons: 'own' };   // v1.545: weapons, the online room's rule
function pickupMapsOpen() { return PICKUP_MAPS.filter(m => isZoneUnlocked(m.zone)); }
// The most a side can be on a map: its template's allies plus you, against its enemies, at most four
function pickupMaxSize(m) {
  const es = SCENARIOS[m.template].enemySetup;
  return Math.min(4, es.filter(e => e.team === 'player').length + 1, es.filter(e => !e.team).length);
}
// v1.202 (D.22 step 2, the mode): the four maps with a free-for-all of their own (Winnmark, Bunratty, the Hollow, the
// lot) can be played as one, 3-way up to that free-for-all's size with you in it, at most 8-way (a 4v4's headcount):
// the kids are its first ones (the Hollow's taken one from each fort first), at their own spread-out starts, with
// their own guns; lives and day or night as for teams; last kid standing. The team maps are unchanged.
function pickupMaxWays(m) { return m.ffa ? Math.min(8, SCENARIOS[m.ffa].enemySetup.length + 1) : 0; }
function pickupFfaKids(m, ways) {
  const es = SCENARIOS[m.ffa].enemySetup;
  const order = m.ffaOrder ? m.ffaOrder.map(id => es.find(e => e.charId === id)).filter(Boolean) : es;
  return order.slice(0, ways - 1);
}
// v1.203 (D.22 step 3, which kids): the board lists every kid who plays on that street (any match of its own, the
// tutorial and taggers aside) and you pick who is with you and who is against you, or who is in the free-for-all.
// The spots stay the map's: each side's first spots, in its biggest team battle (or its free-for-all); a kid you pick
// takes his own spot, with his gun there, when it is one of them; otherwise the next free one, with the gun he carries in
// that map's team battle or free-for-all, or failing those in his first match on the street. A kid keeps a
// spot's role (Fernando's nest) only on his own spot. With no picks it is v1.201-v1.202's game.
function pickupPool(m) {
  const t = SCENARIOS[m.template], seen = new Map();
  const take = es => { if (es.charId && es.weapon && !es.behavior && !seen.has(es.charId) && CHARACTERS[es.charId]) seen.set(es.charId, es.weapon); };
  for (const id of [m.template, m.ffa].filter(Boolean)) SCENARIOS[id].enemySetup.forEach(take);
  for (const [id, sc] of Object.entries(SCENARIOS)) {
    if (id === 'pickup_game' || sc.tutorial || sc.street !== t.street || sc.builderFn !== t.builderFn) continue;
    (sc.enemySetup || []).forEach(take);
  }
  return [...seen].map(([charId, weapon]) => ({ charId, weapon }));
}
function pickupDefaults(m, side, n) {   // the kids v1.201-v1.202 put there
  if (side === 'ffaKids') return m.ffa ? pickupFfaKids(m, n + 1).map(e => e.charId) : [];
  return SCENARIOS[m.template].enemySetup.filter(e => side === 'ours' ? e.team === 'player' : !e.team).slice(0, n).map(e => e.charId);
}
// Fill a side's spots with the picked kids: his own spot first, then the next free one
function pickupFill(spots, ids, pool, team) {
  const left = spots.slice(), out = [];
  const gun = id => (pool.find(k => k.charId === id) || {}).weapon || 'pistol';
  const own = ids.filter(id => left.some(s => s.charId === id));
  for (const id of own) { const i = left.findIndex(s => s.charId === id); out.push(Object.assign({}, left[i])); left.splice(i, 1); }
  for (const id of ids.filter(id => !own.includes(id))) {
    const s = left.shift(); const e = { charId: id, weapon: gun(id), anchor: s.anchor };
    if (team) e.team = team;
    out.push(e);
  }
  return out;
}
function pickupNeeds(m, side) { return side === 'ours' ? pickupState.size - 1 : side === 'theirs' ? pickupState.size : pickupState.ways - 1; }
// Keep the picks to kids of this map, off the other side, and to the count; pad from the defaults
function pickupNormalize(m, pad) {
  const pool = pickupPool(m).map(k => k.charId);
  for (const side of ['ours', 'theirs', 'ffaKids']) {
    const n = pickupNeeds(m, side);
    let ids = (pickupState[side] || pickupDefaults(m, side, n)).filter(id => pool.includes(id));
    if (side === 'theirs') ids = ids.filter(id => !pickupState.ours.includes(id));
    ids = ids.slice(0, n);
    if (pad) for (const id of pickupDefaults(m, side, n).concat(pool)) {
      if (ids.length >= n) break;
      if (!ids.includes(id) && !(side === 'theirs' && pickupState.ours.includes(id)) && !(side === 'ours' && (pickupState.theirs || []).includes(id))) ids.push(id);
    }
    pickupState[side] = ids;
  }
}
// v1.207 (Found in play, critic 13 Oct; Michael: A on "Fernando's rifle in a Northcliff pickup game by day"): by day
// Fernando carries the AK he uses in Bellfield's matches, wherever he stands; on his own spot (the high yard's nest)
// he keeps its defender role. By night he keeps the rifle the night match gave him.
const PICKUP_DAY_GUNS = { fernando: 'ak47' };
function pickupDayGun(e, tod) {
  return tod === 'day' && PICKUP_DAY_GUNS[e.charId] ? Object.assign({}, e, { weapon: PICKUP_DAY_GUNS[e.charId] }) : Object.assign({}, e);
}
// v1.429 (card fable/d51-northcliff; Michael: C, 3 Nov, "Fernando's nest in a daytime Northcliff pickup game"): by day
// on the real-size Northcliff their side's three kids go to the bend's cars, down the west leg, not up it by their
// base, so you meet them at the corner while Fernando covers it from the nest. By night the night match's spots stand.
const PICKUP_DAY_ANCHORS = { northcliff: { bulb_car_n: 'bend_n', bulb_car_s: 'bend_s', bulb_fort: 'bend_w' } };
function pickupDayAnchor(e, m, tod) {
  const to = tod === 'day' && !e.team && PICKUP_DAY_ANCHORS[m.key] && PICKUP_DAY_ANCHORS[m.key][e.anchor];
  return to ? Object.assign({}, e, { anchor: to }) : e;
}
function buildPickupScenario(opts) {
  const m = PICKUP_MAPS.find(k => k.key === opts.map);
  if (!m) return null;
  const t = SCENARIOS[m.template];
  const size = Math.max(1, Math.min(pickupMaxSize(m), opts.size | 0));
  const lives = PICKUP_LIVES.includes(opts.lives) ? opts.lives : 3;
  const tod = opts.tod === 'night' ? 'night' : 'day';
  const clock = PICKUP_CLOCKS.includes(opts.clock) ? opts.clock : 0;   // v1.204
  const holiday = PICKUP_HOLIDAYS.includes(opts.holiday) ? opts.holiday : 'date';   // v1.352
  if (opts.mode === 'ffa' && m.ffa) return buildPickupFfa(m, opts, lives, tod, clock, holiday);
  let ours = t.enemySetup.filter(e => e.team === 'player').slice(0, size - 1);
  let theirs = t.enemySetup.filter(e => !e.team).slice(0, size);
  // v1.203: the kids you picked, each side at its own first spots
  if (opts.ours && opts.theirs && opts.ours.length === size - 1 && opts.theirs.length === size
      && !opts.ours.some(id => opts.theirs.includes(id))) {
    const pool = pickupPool(m);
    ours = pickupFill(ours, opts.ours, pool, 'player');
    theirs = pickupFill(theirs, opts.theirs, pool);
  }
  const names = es => es.map(e => (CHARACTERS[e.charId] || { name: e.charId }).name);
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const sc = {
    region: t.region, street: t.street, name: t.name, scenarioName: `Pickup Game: ${size}v${size}`,
    desc: `A pickup game ${tod === 'night' ? 'after dark' : 'in the afternoon'} on ${m.name}, nothing on the line. ` +
      (ours.length ? `You've got ${list(names(ours))}` : `It's just you`) + ` against ${list(names(theirs))}. ` +
      `${lives === 1 ? 'One life' : lives + ' lives'} for everyone, you included; last side standing` +
      (clock ? `, or the side with more lives left at ${pickupClockText(clock)}.` : '.'),
    builderFn: t.builderFn, builderArg: t.builderArg, timeOfDay: tod, scenarioType: 'skirmish',
    playerSpawn: t.playerSpawn, enemySetup: ours.concat(theirs).map(e => pickupDayAnchor(pickupDayGun(e, tod), m, tod)),   // v1.207, v1.429
    winCondition: 'last_team_standing', npcLives: lives, playerLives: lives, armorMult: 1,
    rewards: Object.assign({}, PICKUP_REWARDS), pickup: { map: m.key, size, tod, lives, clock, holiday },
  };
  if (t.enemySpawnCluster) sc.enemySpawnCluster = t.enemySpawnCluster;
  SCENARIOS.pickup_game = sc;
  return sc;
}
function buildPickupFfa(m, opts, lives, tod, clock, holiday = 'date') {   // v1.202
  const t = SCENARIOS[m.ffa];
  const ways = Math.max(3, Math.min(pickupMaxWays(m), opts.ways | 0));
  const kids = opts.ffaKids && opts.ffaKids.length === ways - 1   // v1.203: the kids you picked, at the first spots
    ? pickupFill(pickupFfaKids(m, ways), opts.ffaKids, pickupPool(m)) : pickupFfaKids(m, ways);
  const names = kids.map(e => (CHARACTERS[e.charId] || { name: e.charId }).name);
  const sc = {
    region: t.region, street: t.street, name: t.name, scenarioName: `Pickup Game: ${ways}-way free-for-all`,
    desc: `A pickup free-for-all ${tod === 'night' ? 'after dark' : 'in the afternoon'} on ${m.name}, nothing on the line: ` +
      `you, ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}, everyone for themselves. ` +
      `${lives === 1 ? 'One life' : lives + ' lives'} for everyone, you included; last kid standing` +
      (clock ? `, or the most lives left at ${pickupClockText(clock)}.` : '.'),
    builderFn: t.builderFn, builderArg: t.builderArg, timeOfDay: tod, scenarioType: 'skirmish',
    playerSpawn: t.playerSpawn, ffa: true, enemySetup: kids.map(e => Object.assign({}, e)), seedFrom: m.ffa,   // v1.267
    winCondition: 'last_team_standing', npcLives: lives, playerLives: lives, armorMult: 1,
    rewards: Object.assign({}, PICKUP_REWARDS), pickup: { map: m.key, mode: 'ffa', ways, tod, lives, clock: clock || 0, holiday },
  };
  SCENARIOS.pickup_game = sc;
  return sc;
}
function pickupBoardHTML() {
  const open = pickupMapsOpen();
  if (!open.some(m => m.key === pickupState.map)) pickupState.map = open[0].key;
  const m = PICKUP_MAPS.find(k => k.key === pickupState.map), max = pickupMaxSize(m);
  pickupState.size = Math.max(1, Math.min(max, pickupState.size));
  const maxWays = pickupMaxWays(m);   // v1.202: the mode
  if (!maxWays) pickupState.mode = 'teams';
  pickupState.ways = Math.max(3, Math.min(maxWays || 3, pickupState.ways));
  const ffa = pickupState.mode === 'ffa';
  if (pickupState.poolMap !== m.key) { pickupState.ours = pickupState.theirs = pickupState.ffaKids = null; pickupState.poolMap = m.key; }
  pickupNormalize(m, pickupState.pad !== false);
  pickupState.pad = true;
  const pool = pickupPool(m);
  const kidBtn = (grp, k, other) => {
    const on = pickupState[grp].includes(k.charId), off = !on && other.includes(k.charId);
    return `<button class="pk-opt pk-kid${on ? ' on' : ''}${off ? ' off' : ''}" data-grp="${grp}" data-val="${k.charId}"${off ? ' disabled' : ''}>${CHARACTERS[k.charId].name}</button>`;
  };
  const kidRow = (label, grp, other) => {
    const n = pickupNeeds(m, grp), have = pickupState[grp].length;
    return row(`${label} <span class="pk-count">${have}/${n}</span>`, pool.map(k => kidBtn(grp, k, other)).join(''));
  };
  const short = ffa ? pickupState.ffaKids.length < pickupState.ways - 1
    : (pickupState.ours.length < pickupState.size - 1 || pickupState.theirs.length < pickupState.size);
  const btn = (grp, val, label, on) => `<button class="pk-opt${on ? ' on' : ''}" data-grp="${grp}" data-val="${val}">${label}</button>`;
  const row = (label, inner) => `<div class="pk-row"><div class="pk-label">${label}</div><div class="pk-btns">${inner}</div></div>`;
  return `<div class="pk-board">
    <div class="pk-note">Pick it, play it. $3 a win, $1 if you lose; it doesn't count for the ladder.</div>
    ${row('Where', open.map(k => btn('map', k.key, k.name, k.key === pickupState.map)).join(''))}
    ${row('Mode', btn('mode', 'teams', 'Teams', !ffa) + (maxWays ? btn('mode', 'ffa', 'Free-for-all', ffa) : ''))}
    ${ffa ? row('How many', [3, 4, 5, 6, 7, 8].filter(n => n <= maxWays).map(n => btn('ways', n, `${n}-way`, n === pickupState.ways)).join(''))
      : row('How many', [1, 2, 3, 4].filter(n => n <= max).map(n => btn('size', n, `${n}v${n}`, n === pickupState.size)).join(''))}
    ${ffa ? kidRow('Who', 'ffaKids', []) : (pickupState.size > 1 ? kidRow('With you', 'ours', pickupState.theirs) : '') + kidRow('Against you', 'theirs', pickupState.ours)}
    ${row('When', btn('tod', 'day', 'Day', pickupState.tod === 'day') + btn('tod', 'night', 'Night', pickupState.tod === 'night'))}
    ${row('Lives', PICKUP_LIVES.map(n => btn('lives', n, String(n), n === pickupState.lives)).join(''))}
    ${row('Clock', PICKUP_CLOCKS.map(n => btn('clock', n, n ? pickupClockText(n) : 'Off', n === pickupState.clock)).join(''))}
    ${Holiday.parked ? '' : row('Holiday', PICKUP_HOLIDAYS.map(k => btn('holiday', k, PICKUP_HOLIDAY_LABELS[k] + (k === 'date' ? ` <span class="pk-count">${holidayByDate() ? 'Halloween' : 'none'}</span>` : ''), k === pickupState.holiday)).join('')) /* v1.361: hidden while the holidays are parked (B.18) */}
    <div class="pk-row"><button class="pk-play nb-btn" id="pickupPlayBtn"${short ? ' disabled' : ''}>${short ? 'PICK THE KIDS' : 'PLAY'}</button>
      <button class="pk-opt pk-online" id="pickupOnlineBtn">PLAY ONLINE</button></div>
  </div>`;
}
function renderPickupBoard() {
  const body = document.getElementById('modalBody');
  body.innerHTML = pickupBoardHTML();
  body.querySelectorAll('.pk-opt').forEach(b => b.addEventListener('click', () => {
    const v = b.dataset.val, grp = b.dataset.grp;
    if (grp === 'ours' || grp === 'theirs' || grp === 'ffaKids') {   // v1.203: a picked kid comes off; another goes on, in place of the last when full
      const ids = pickupState[grp], m = PICKUP_MAPS.find(k => k.key === pickupState.map);
      if (ids.includes(v)) ids.splice(ids.indexOf(v), 1);
      else { if (ids.length >= pickupNeeds(m, grp)) ids.pop(); ids.push(v); }
      pickupState.pad = false;   // leave a side short until you pick its last kid
    } else pickupState[grp] = (grp === 'size' || grp === 'ways' || grp === 'lives' || grp === 'clock') ? +v : v;
    renderPickupBoard();
  }));
  body.querySelector('#pickupPlayBtn').addEventListener('click', playPickupGame);
  body.querySelector('#pickupOnlineBtn').addEventListener('click', openNetPanel);   // v1.230 (D.2)
}
function openPickupBoard() {
  Game.prevMode = Game.mode;
  Game.mode = 'modal';
  exitPointerLock();
  document.getElementById('modalTitle').textContent = 'Pickup Game';
  document.getElementById('modalCloseBtn').textContent = 'CLOSE';   // closeModal puts OK back
  document.getElementById('modalBody').style.whiteSpace = 'normal';
  document.querySelector('#modalScreen .modal-card').classList.add('wide');
  renderPickupBoard();
  document.getElementById('modalScreen').classList.add('active');
}
function pickupClockText(sec) { return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; }
// v1.204: lives left now: yours (hits you can still take) and your allies', against the best other side's (in a
// free-for-all, the best single kid's)
function pickupLivesLeft() {
  const by = new Map(), add = (team, n) => by.set(team, (by.get(team) || 0) + Math.max(0, n));
  const mine = combatantTeam(Game.player);
  add(mine, Game.player.maxHits - Game.player.hitsTaken);
  for (const e of Game.scenario.enemies || []) add(combatantTeam(e), typeof e.lives === 'number' ? e.lives : (e.health > 0 ? 1 : 0));
  const ours = by.get(mine) || 0;
  by.delete(mine);
  return { ours, theirs: Math.max(0, ...by.values()) };
}
// v1.204: the pickup clock, once a step from stepGame: at time, more lives left wins; level is a loss
function updatePickupClock() {
  const S = Game.scenario;
  if (Game.mode !== 'scenario' || !S.pickupClock || S.pickupTimeUp) return;
  if (Net.active && Net.role === 'guest') return;   // v1.230: online, the host's game keeps the clock
  if ((S.roundTime || 0) < S.pickupClock) return;
  const L = pickupLivesLeft();
  S.pickupTimeUp = L;
  S.winCondition = '__finished__';   // no last-standing end inside the 800 ms
  Game.player._graceT = 1;   // and no late tag on you: the count above is the result
  endScenarioLater(L.ours > L.theirs ? 'win' : 'lose', 800);
}
function playPickupGame() {
  if (document.getElementById('pickupPlayBtn').disabled) return;
  if (!buildPickupScenario(pickupState)) return;
  closeModal();
  enterScenario('pickup_game');
}
// =====================================================================
// v1.230 (backlog D.2 step 1, Michael: A on "Online play: how do two friends find each other", 14 Oct): ONLINE PLAY.
// PLAY ONLINE on the Pickup Game board: one friend hosts a room and gets a four-letter code, the other types it in,
// and the two play a 1v1 on Winnmark Court with the host's board settings for day or night, lives and the clock.
// The browsers talk directly (WebRTC); PeerJS's free public matchmaker only carries the first hello. Its code (about
// 90 KB) loads when someone presses HOST or JOIN, never at startup.
// The host's game is the referee: it runs the BBs, the tags, the lives and the clock. Each player moves his own kid and
// sends where he is ~30 times a second; each shot is sent once (where from, which way, its curve) and flies in both
// games, but only the host's copy can tag. On each screen the other player is a kid in his own look with his own gun.
// Nothing is on the line: no pay, no ladder, and the BBs in your bag are put back as they were.
// v1.366 (backlog D.2 step 2, card fable/d2-online-teams; Michael: A on "Online play: go on to teams", 21 Oct, with
// D.67 "the host should be able to pick the zone/map and time of day ... and rematches" and D.68 "an NPC Draft to fill
// empty slots"): TEAMS ONLINE. The room takes up to eight people. The host's board sets the match as the Pickup Game
// board does (any opened map, 1v1 up to its biggest team size, day or night, lives, the clock); everyone in the room is
// on Blue (the host's side, the map's own start) or Red, and each side's slots nobody takes are kids, picked by the
// people on that side from the kids who play on that street. The host's game is still the referee, and now runs every
// kid too: it sends where everyone is ~20 times a second (`w`), and each other game moves its kids and people from that.
// Every shot is sent once and flies in every game; only the host's copy tags. A tagged player walks home as before;
// one with no lives left is out and watches with his gun up while his side plays on, and the match ends when a side has
// nobody left (or on the clock). A friend who drops out of a match leaves his kid behind: the host's game plays him as
// one of its own for the rest of the match. After it, REMATCH on the host's card takes everyone back to the room.
// The link is a star: each guest talks only to the host, who passes on what the others need.
// `Net.makeTransport` is the one function that knows about PeerJS; the tests swap it for a stub (no network in CI).
const NET_PEERJS_URL = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
const NET_PEER_PREFIX = 'nbhd-airsoft-';
const NET_CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';   // no I or O: they read as 1 and 0
const NET_SEND_SEC = { host: 1 / 20, guest: 1 / 30 };
const NET_HOST_ID = 'net_p0';   // each person's CHARACTERS entry while a match is up: net_p0 the host, net_p1... the guests
const NET_MAX_PEOPLE = 8;
const NET_SIDES = ['A', 'B'];
const NET_SIDE_NAMES = { A: 'Blue', B: 'Red' };
// v1.460 (D.2 step 3, card fable/d2-room-list; Michael: B, 28 Oct): THE ROOM LIST'S ADDRESS, the one setting. The game's own
// matchmaker (server/matchmaker/, a free Cloudflare Worker Michael deploys; its README says how) lists the rooms whose
// hosts chose Listed. Empty, there is no list and the online screen joins by code only; nothing is fetched until
// someone opens the online screen. Paste the Worker's address here, e.g. 'https://nbhd-airsoft-matchmaker.NAME.workers.dev'.
const NET_MATCHMAKER_URL = '';
const NET_MM_BEAT_SEC = 15, NET_MM_LIST_SEC = 10;   // a listed host's word, and the open list's refresh
const Net = {
  active: false, role: null, phase: 'idle', tx: null, code: null, name: 'Friend', error: null,
  me: null, people: [], kids: { A: [], B: [] }, opts: null, lobby: null, roster: null, ents: new Map(), nextSlot: 1,
  ready: new Set(), localReady: false, begin: null, built: null, starts: null, sendT: 0, bagSaved: null, hudT: 0,
  makeTransport: null,   // set below to netPeerTransport
  coop: false, panel: null,   // v1.380 (D.73): a co-op link (95-coop), and which screen shows the link's state, the board's or the phone's
  mm: { url: NET_MATCHMAKER_URL, listed: false, key: null, rooms: null, down: false, fetches: 0, timer: null, beatAt: 0, listAt: 0, listedCode: null },   // v1.460
  fromTitle: null,   // v1.459 (D.2 step 3): the online screen came from the title's ONLINE: 'save' (your summer loaded) or 'new'
};
function netVersion() { const v = document.querySelector('#titleScreen .version, .version'); return v ? v.textContent.trim() : '?'; }
function netNewCode() { let s = ''; for (let i = 0; i < 4; i++) s += NET_CODE_LETTERS[Math.floor(gameRandom() * NET_CODE_LETTERS.length)]; return s; }
function netCleanCode(s) { return String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); }
function netCleanName(s) { return String(s || '').replace(/[^A-Za-z0-9 _.-]/g, '').trim().slice(0, 14) || 'Friend'; }
// What the other game sends is checked before it is used: a look of plain values, a gun the game has, numbers that are numbers
function netCleanLook(look) {
  const out = {};
  if (look && typeof look === 'object') for (const [k, v] of Object.entries(look)) {
    if (!/^[A-Za-z]{1,24}$/.test(k)) continue;
    if (typeof v === 'number' && isFinite(v)) out[k] = v;
    else if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string' && /^[A-Za-z0-9_-]{0,24}$/.test(v)) out[k] = v;
  }
  return out;
}
function netCleanGun(g) { return ALL_GUN_TYPES.includes(g) ? g : 'pistol'; }
function netCleanId(id) { return typeof id === 'string' && /^[a-z0-9_]{1,24}$/.test(id) ? id : null; }
function netVec(a) {
  return Array.isArray(a) && a.length === 3 && a.every(n => typeof n === 'number' && isFinite(n) && Math.abs(n) < 1e4) ? a : null;
}
const netR = n => Math.round(n * 1000) / 1000;
// To one guest (`to`, his link id), or with no `to` to every guest; a guest's only link is the host
function netSend(m, to) { if (Net.tx) { try { Net.tx.send(m, to); } catch (e) {} } }
function netSendOthers(m, notPid) { for (const p of Net.people) if (p.pid && p.pid !== notPid && !p.gone) netSend(m, p.pid); }

// --- the PeerJS transport: start(role, code, handlers) -> { send(m, to), close() } ---
// handlers: ready(code) (host: the room is open; guest: joined), connected(pid) (host: a friend is in), data(m, pid),
// closed(pid) (host: that friend's link; guest: the host's), error(kind)
// v1.370 (D.10): and the walkie. voice(stream, pids) calls each of those links (a guest's 'host', or a friend's
// PeerJS id, which the host passes on to his side) with your mic, and hangs up the others, or all with no stream;
// voiceOk(pid) says whether a call from that link is taken, and voiceIn(pid, stream) hands on its sound (null: gone).
// The calls go one way, each friend calling each of his side with his own mic, so nobody is sent a side's voice twice.
function netLoadPeerJs() {
  return new Promise((res, rej) => {
    if (window.Peer) return res();
    const s = document.createElement('script');
    s.src = NET_PEERJS_URL;
    s.onload = () => window.Peer ? res() : rej(new Error('no Peer'));
    s.onerror = () => rej(new Error('load'));
    document.head.appendChild(s);
  });
}
function netPeerTransport(role, code, h) {
  let peer = null, closed = false;
  const conns = new Map();   // the host's: one a friend, by his peer id; the guest's: the host's, as 'host'
  const calls = new Map();   // v1.370: the walkie's calls out, by link id
  const hostId = NET_PEER_PREFIX + code;
  const anyOpen = () => [...conns.values()].some(c => c.open);
  const wire = (c, pid) => {
    conns.set(pid, c);
    let gone = false;
    const lost = () => {
      if (gone || closed) return;
      gone = true; conns.delete(pid);
      if (role === 'guest') closed = true;
      h.closed(pid);
    };
    c.on('open', () => {
      if (closed) return;
      if (role === 'host') h.connected(pid);
      else h.ready(code);
    });
    c.on('data', d => { if (closed) return; try { h.data(typeof d === 'string' ? JSON.parse(d) : d, pid); } catch (e) {} });
    c.on('close', lost);
    c.on('error', lost);
  };
  netLoadPeerJs().then(() => {
    if (closed) return;
    peer = role === 'host' ? new window.Peer(NET_PEER_PREFIX + code) : new window.Peer();
    peer.on('open', () => {
      if (closed) return;
      if (role === 'host') h.ready(code);
      else wire(peer.connect(NET_PEER_PREFIX + code, { reliable: true, serialization: 'json' }), 'host');
    });
    peer.on('call', call => {   // v1.370: a friend on your side keys his walkie for the first time
      const pid = role === 'guest' && call.peer === hostId ? 'host' : call.peer;
      if (closed || !h.voiceOk || !h.voiceOk(pid)) { try { call.close(); } catch (e) {} return; }
      try { call.answer(); } catch (e) { return; }
      call.on('stream', st => { if (!closed) h.voiceIn(pid, st); });
      call.on('close', () => { if (!closed) h.voiceIn(pid, null); });
    });
    peer.on('connection', c => {
      if (role !== 'host' || conns.size >= NET_MAX_PEOPLE - 1) { c.on('open', () => { try { c.close(); } catch (e) {} }); return; }
      wire(c, c.peer || ('p' + conns.size));
    });
    peer.on('error', err => {
      if (closed) return;
      const t = err && err.type;
      if (anyOpen()) return;   // the matchmaker going away mid-match is not the match's business
      if (role === 'host' && t !== 'unavailable-id' && t !== 'browser-incompatible' && peer.open === false && conns.size) return;
      closed = true;
      h.error(t === 'unavailable-id' ? 'taken' : t === 'peer-unavailable' ? 'noroom' : t === 'browser-incompatible' ? 'browser' : 'net');
    });
  }).catch(() => { if (!closed) { closed = true; h.error('load'); } });
  return {
    send(m, to) {
      if (to) { const c = conns.get(to); if (c && c.open) c.send(m); }
      else for (const c of conns.values()) if (c.open) c.send(m);
    },
    drop(pid) { const c = conns.get(pid); conns.delete(pid); try { if (c) c.close(); } catch (e) {} },
    voice(stream, pids) {   // v1.370
      for (const [pid, c] of calls) if (!stream || !pids.includes(pid)) { calls.delete(pid); try { c.close(); } catch (e) {} }
      if (!stream || !peer || closed) return;
      for (const pid of pids) {
        if (calls.has(pid)) continue;
        let c = null;
        try { c = peer.call(pid === 'host' ? hostId : pid, stream); } catch (e) {}
        if (!c) continue;
        calls.set(pid, c);
        const off = () => { if (calls.get(pid) === c) calls.delete(pid); };
        c.on('close', off); c.on('error', off);
      }
    },
    close() {
      closed = true;
      for (const c of [...conns.values(), ...calls.values()]) { try { c.close(); } catch (e) {} }
      conns.clear(); calls.clear();
      try { if (peer) peer.destroy(); } catch (e) {}
    },
  };
}
Net.makeTransport = netPeerTransport;

const NET_ERRORS = {
  taken: 'That room code was taken. Press HOST again for another.',
  noroom: 'No room with that code. Check the letters with your friend; the host has to be waiting on the board.',
  browser: 'This browser can’t do online play.',
  load: 'Couldn’t reach the matchmaker. Check your internet and try again.',
  net: 'Couldn’t reach your friend. Some school and office Wi-Fi blocks this; try another network.',
  ver: 'You and your friend have different versions of the game. Both of you reload the page and try again.',
  full: 'That room is full.',
  started: 'That room’s match has started. Join when it is back in the room.',
  kind: 'That code is for something else: a Pickup Game room joins from the board, co-op from the phone.',   // v1.380 (D.73)
  busy: 'Your friend is out playing a match. Try again when they’re home.',
};

// --- the room: who is on which side, and the kids who fill the rest ---
function netMap() { return PICKUP_MAPS.find(k => k.key === (Net.opts || pickupState).map) || PICKUP_MAPS[0]; }
function netOnSide(side) { return Net.people.filter(p => p.side === side && !p.gone); }
function netKidsNeeded(side) { return Math.max(0, Net.opts.size - netOnSide(side).length); }
function netMostOnASide() { return Math.max(...NET_SIDES.map(s => netOnSide(s).length)); }
// The host's board settings as the room's: teams only, at least as big as the most people on a side
function netHostOpts() {
  const open = pickupMapsOpen(), most = netMostOnASide();
  let m = open.find(k => k.key === pickupState.map && pickupMaxSize(k) >= most) || open.find(k => pickupMaxSize(k) >= most) || open[0];
  pickupState.map = m.key;
  pickupState.size = Math.max(most, 1, Math.min(pickupMaxSize(m), pickupState.size));
  Net.opts = { map: m.key, mode: 'teams', size: pickupState.size, tod: pickupState.tod === 'night' ? 'night' : 'day',
    lives: PICKUP_LIVES.includes(pickupState.lives) ? pickupState.lives : 3, clock: PICKUP_CLOCKS.includes(pickupState.clock) ? pickupState.clock : 0,
    weapons: netWeaponRule(pickupState.weapons).key };   // v1.545 (D.121)
  return Net.opts;
}
// Each side's kids: kids of this street, none on both sides, as many as the side has empty slots; a side short of
// picks is filled from the board's defaults (Blue from the map's allies, Red from its other side) unless `keepShort`
function netNormalizeKids(keepShort) {
  const m = netMap(), pool = pickupPool(m).map(k => k.charId), t = SCENARIOS[m.template];
  const defs = { A: t.enemySetup.filter(e => e.team === 'player').map(e => e.charId), B: t.enemySetup.filter(e => !e.team).map(e => e.charId) };
  for (const side of NET_SIDES) {
    const other = Net.kids[side === 'A' ? 'B' : 'A'] || [], n = netKidsNeeded(side);
    let ids = (Net.kids[side] || []).filter(id => pool.includes(id) && !other.includes(id)).slice(0, n);
    if (!keepShort) for (const id of defs[side].concat(defs[side === 'A' ? 'B' : 'A'], pool)) {
      if (ids.length >= n) break;
      if (pool.includes(id) && !ids.includes(id) && !other.includes(id)) ids.push(id);
    }
    Net.kids[side] = ids;
  }
}
function netRoomReady() {
  return Net.people.some(p => p.id !== NET_HOST_ID && !p.gone) && NET_SIDES.every(s => Net.kids[s].length === netKidsNeeded(s));
}
// The host tells each guest what the room is now
function netSendLobby() {
  if (Net.role !== 'host') return;
  const people = Net.people.filter(p => !p.gone).map(p => ({ id: p.id, name: p.name, side: p.side, look: p.look, gun: p.gun }));   // v1.519 (D.110): faces in the lobby
  for (const p of Net.people) if (p.pid && !p.gone) netSend({ t: 'lobby', opts: Net.opts, people, kids: Net.kids, you: p.id }, p.pid);
}
function netRoomChanged(keepShort) { netHostOpts(); netNormalizeKids(keepShort); netSendLobby(); renderNetPanel(); }
// A pick on a side's kids (the host's own click, or a guest's 'kid' for his side): off if on, else on, in place of the last when full
function netToggleKid(side, id) {
  const ids = Net.kids[side], other = Net.kids[side === 'A' ? 'B' : 'A'];
  if (!pickupPool(netMap()).some(k => k.charId === id) || other.includes(id)) return;
  if (ids.includes(id)) ids.splice(ids.indexOf(id), 1);
  else { if (ids.length >= netKidsNeeded(side)) ids.pop(); if (netKidsNeeded(side) > 0) ids.push(id); }
  netRoomChanged(true);
}
function netMoveSide(p, side) {
  if (!NET_SIDES.includes(side) || p.side === side || p.id === NET_HOST_ID) return;
  if (netOnSide(side).length >= pickupMaxSize(netMap())) return;
  p.side = side;
  netRoomChanged(false);
}

// --- the panel on the Pickup Game board ---
function netPanelHTML() {
  if (Net.active && Net.coop) return `<div class="pk-board"><div class="pk-note">A friend is over (co-op). Send them home from your phone to play online.</div><div class="pk-row"><button class="pk-opt" id="netBackBtn">◀ BACK TO THE BOARD</button></div></div>`;   // v1.380
  const busy = Net.phase === 'lobby', inRoom = busy && (Net.role === 'host' ? !!Net.code : !!Net.lobby);
  const status = Net.error ? `<div class="pk-net-err" id="netStatus">${NET_ERRORS[Net.error] || NET_ERRORS.net}</div>`
    : busy && !inRoom ? `<div class="pk-note" id="netStatus">${Net.role === 'host' ? 'Opening a room…' : 'Looking for the room…'}</div>` : '<div class="pk-note" id="netStatus"></div>';
  const back = `<div class="pk-row"><button class="pk-opt" id="netBackBtn">${busy ? 'LEAVE THE ROOM' : Net.fromTitle === 'new' ? '◀ BACK TO THE TITLE' : Net.fromTitle ? '◀ TO YOUR ROOM' : '◀ BACK TO THE BOARD'}</button></div>`;
  const privacy = `<div class="pk-note pk-net-privacy">Online play connects your computer straight to your friends’, so each of you can see the others’ internet address, as in any voice chat. A free public service (PeerJS) passes on the room code to start it.${Net.mm.url ? ' A Listed room’s name and match show on the room list to anyone who opens it, and anyone can join it from there.' : ''} Play with friends you know.</div>`;   // v1.460
  if (inRoom) return `<div class="pk-board">${netRoomHTML()}${status}${privacy}${back}</div>`;
  return `<div class="pk-board">
    <div class="pk-note">Play friends over the internet, up to eight of you: teams on any map the host has opened, and kids from the street in every slot nobody takes. The host’s board sets the match. Nothing on the line: no pay, and your save is untouched.</div>
    <div class="pk-row"><div class="pk-label">Your name</div><div class="pk-btns"><input class="pk-input" id="netName" maxlength="14" value="${netCleanName(Net.name)}"${busy ? ' disabled' : ''}></div></div>
    <div class="pk-row"><div class="pk-label">Host</div><div class="pk-btns"><button class="pk-opt" id="netHostBtn"${busy ? ' disabled' : ''}>HOST A ROOM</button></div></div>
    <div class="pk-row"><div class="pk-label">Join</div><div class="pk-btns"><input class="pk-input" id="netJoinCode" maxlength="4" placeholder="CODE" autocomplete="off"${busy ? ' disabled' : ''}><button class="pk-opt" id="netJoinBtn"${busy ? ' disabled' : ''}>JOIN</button></div></div>
    ${netRoomsRowHTML(busy)}
    ${netCoopRowHTML(busy)}
    ${status}${privacy}${back}
  </div>`;
}
// v1.459 (D.2 step 3): co-op on the online screen: a friend over in your summer (95-coop's screen, as from the phone).
// It needs a summer that saves, so a new kid from the title is told to start one from CAMPAIGN.
function netCoopRowHTML(busy) {
  const label = '<div class="pk-label">Co-op</div>';
  if (Net.fromTitle === 'new') return `<div class="pk-row" id="netCoopRow">${label}<div class="pk-btns"><span class="pk-note" id="netCoopNote">Having a friend over needs a summer of your own: start one from CAMPAIGN on the title.</span></div></div>`;
  return `<div class="pk-row" id="netCoopRow">${label}<div class="pk-btns"><button class="pk-opt" id="netCoopBtn"${busy ? ' disabled' : ''}>HAVE A FRIEND OVER ▶</button></div></div>`;
}
// v1.460 (D.2 step 3, card fable/d2-room-list): THE ROOM LIST. With no matchmaker address the screen says rooms are
// joined by code; with one, the open rooms of hosts who chose Listed, newest first, each with a JOIN that does what JOIN
// by code does. If the matchmaker can't be reached the screen says so and the codes work as ever.
function netRoomsRowHTML(busy) {
  const label = '<div class="pk-label">Open rooms</div>';
  if (!Net.mm.url) return `<div class="pk-row" id="netRoomsRow">${label}<div class="pk-btns"><span class="pk-note" id="netRoomList">Rooms are joined by their code: the host reads it out to you.</span></div></div>`;
  return `<div class="pk-row" id="netRoomsRow">${label}<div class="pk-btns"><div id="netRoomList" class="pk-room-list">${netRoomListHTML(busy)}</div></div></div>`;
}
function netRoomListHTML(busy) {
  const mm = Net.mm, ver = netVersion();
  if (mm.down) return '<span class="pk-note">Couldn’t reach the room list. Join by the code instead.</span>';
  if (!mm.rooms) return '<span class="pk-note">Looking for rooms…</span>';
  const rooms = mm.rooms.filter(r => r.code !== mm.listedCode);
  if (!rooms.length) return '<span class="pk-note">No open rooms right now. Host one, or join by a code.</span>';
  const esc = t => String(t || '').replace(/[^A-Za-z0-9 '’.&-]/g, '').slice(0, 32);   // the list is someone else's word: letters only on the page
  const mapName = r => (PICKUP_MAPS.find(k => k.key === r.map) || { name: esc(r.mapName) || 'somewhere' }).name;
  return rooms.map(r => {
    const same = r.ver === ver, full = +r.people >= +r.max, size = Math.max(1, Math.min(4, Math.floor(+r.size) || 1));
    return `<div class="pk-room" data-code="${r.code}"><span class="pk-room-what"><b>${netCleanName(r.host)}</b>’s room · ${size}v${size} on ${mapName(r)}${r.tod === 'night' ? ', after dark' : ''} · <span class="pk-count">${Math.floor(+r.people) || 0}/${Math.floor(+r.max) || 0}</span>${same ? '' : ' · another version'}</span>`
      + ` <button class="pk-opt pk-room-join" data-code="${r.code}"${busy || !same || full ? ' disabled' : ''}>${full ? 'FULL' : 'JOIN'}</button></div>`;
  }).join('');
}
function netBindRoomList(body) {
  body.querySelectorAll('.pk-room-join').forEach(b => b.addEventListener('click', () => { if (!b.disabled) netJoin(b.dataset.code); }));
}
// Redraws only the list, so a code half typed in JOIN's box is left alone
function netRenderRoomList() {
  const el = document.getElementById('netRoomList');
  if (!el || !Net.mm.url || Net.panel !== 'pickup' || !document.getElementById('modalScreen').classList.contains('active')) return;
  el.innerHTML = netRoomListHTML(Net.phase === 'lobby');
  netBindRoomList(el);
}
function netMmFetch(method, path, body, key) {
  const url = Net.mm.url;
  if (!url || typeof fetch !== 'function') return Promise.resolve(null);
  Net.mm.fetches++;
  const o = { method, headers: {}, cache: 'no-store', keepalive: method === 'DELETE' };
  if (body) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
  if (key) o.headers['X-Room-Key'] = key;
  return fetch(url.replace(/\/+$/, '') + path, o).then(r => r.ok ? r.json() : null).catch(() => null);
}
function netMmRefresh() {
  Net.mm.listAt = Date.now();
  return netMmFetch('GET', '/rooms').then(j => {
    const ok = j && Array.isArray(j.rooms);
    Net.mm.down = !ok;
    Net.mm.rooms = ok ? j.rooms.filter(r => r && /^[A-Z]{4}$/.test(r.code)).slice(0, 50) : null;
    netRenderRoomList();
    return ok;
  });
}
// A listed host's word: his room as it is now (who is in, the match he has set)
function netMmBeat() {
  const mm = Net.mm;
  if (!mm.listed || Net.role !== 'host' || Net.coop || Net.phase !== 'lobby' || !Net.code) return Promise.resolve(false);
  if (!mm.key) { const a = new Uint8Array(12); (window.crypto || { getRandomValues: x => x.map(() => Math.random() * 256) }).getRandomValues(a); mm.key = [...a].map(b => b.toString(36).padStart(2, '0')).join('').slice(0, 24); }
  const o = Net.opts || netHostOpts(), m = netMap(), host = Net.people.find(p => p.id === NET_HOST_ID);
  const code = Net.code;
  mm.beatAt = Date.now();
  return netMmFetch('POST', '/rooms', { code, key: mm.key, host: host ? host.name : netCleanName(Net.name), map: m.key, mapName: m.name,
    mode: 'teams', size: o.size, people: Net.people.filter(p => !p.gone).length, max: Math.min(NET_MAX_PEOPLE, pickupMaxSize(m) * 2), tod: o.tod, ver: netVersion() })
    .then(j => {
      const ok = !!(j && j.ok);
      if (ok && mm.listed && Net.code === code && Net.phase === 'lobby') mm.listedCode = code;
      if (mm.down !== !ok) { mm.down = !ok; const n = document.getElementById('netListedNote'); if (n) renderNetPanel(); }
      return ok;
    });
}
function netMmUnlist() {
  const mm = Net.mm, code = mm.listedCode;
  if (!code) return;
  mm.listedCode = null;
  netMmFetch('DELETE', '/rooms/' + code, null, mm.key);
}
function netMmSetListed(on) {
  Net.mm.listed = !!on;
  if (on) { netMmStart(); netMmBeat(); } else netMmUnlist();
  renderNetPanel();
}
// One timer while it has work (the online screen up, or a listed room open), started by those and gone without them
function netMmStart() {
  const mm = Net.mm;
  if (!mm.url) return;
  if (!mm.timer) mm.timer = setInterval(netMmTick, 1000);
  if (Net.panel === 'pickup' && !Net.active) netMmRefresh();
}
function netMmTick() {
  const mm = Net.mm, now = Date.now();
  const showing = Net.panel === 'pickup' && Game.mode === 'modal' && !Net.active && document.getElementById('modalScreen').classList.contains('active');
  const hosting = mm.listed && Net.role === 'host' && !Net.coop;
  if (hosting && Net.phase === 'lobby') { if (now - mm.beatAt >= NET_MM_BEAT_SEC * 1000) netMmBeat(); }
  else if (mm.listedCode) netMmUnlist();   // a match started, or the room closed: off the list until it is back in the room
  if (showing && now - mm.listAt >= NET_MM_LIST_SEC * 1000) netMmRefresh();
  if (!showing && !hosting) { clearInterval(mm.timer); mm.timer = null; }
}
window.addEventListener('pagehide', () => netMmUnlist());   // the tab closed: the room comes off the list now, not in 45 s
// The room: the code, the host's settings (buttons for him, words for a guest), the two sides and their kids
// v1.519 (D.110, audit 7 of 7, Michael: A): the room is a lobby, as a console's is. On the left three big rows, GAME, MAP
// and OPTIONS, each showing what is set and (for the host) opening its picker under it: the game types online today
// (Teams), a grid of the maps the host has opened with a big preview and a line about the place, and lives, clock, day or
// night and team size. On the right the players column, each side in its colour, every person and kid with his face, and
// START. A guest sees the same rows, read only. A map's picture is the map screen's shot of its template match
// (`mapShot`, D.109's corkboard) once that is in the game; until then a drawn card with the map's name.
const NET_MAP_LINES = {
  winnmark: 'Where it started: the bulb, the front lawns and the woods down to the creek.',
  bunratty: 'Your street: the fork, the bulb and the big yards falling away to the river.',
  hollow: 'The field below Bunratty: two forts, deadfall and the murky river.',
  market_lot: 'Riverside Market’s lot after close: rows of cars, cart corrals and the box truck.',
  northcliff: 'The long south leg, the bend and the hill up the west leg, after dark.',
  bellfield: 'A tight bulb of houses and parked cars, and a little pallet fort.',
  high_school: 'Friday night in the stadium: the home stands, the press box and the lights.',
  country_club: 'The pool after dark: the clubhouse, the decks and the fence round it all.',
  store: 'Inside the store after close: the aisles, the checkouts and the stockroom.',
};
const NET_GAME_TYPES = [{ key: 'teams', name: 'Team Battle', line: 'Two sides, lives each, back to your base when you’re tagged.' }];
// v1.545 (backlog D.121, Michael, playtest "The online lobby", 5 Dec: "options for weapon restrictions - can you bring your
// own, or does everyone get pistols, or does everyone get automatics, or does only one player per team get a 'power
// weapon'"): the room's weapons rule, set under OPTIONS. Bring your own is the room as it was. Otherwise every person and
// kid in the match carries the rule's gun, the same for all so it is even: the Electric Pistol (no rack between shots),
// the MP5, or with a power weapon one player a side, drawn at START among that side's people (a kid when it has none),
// carries the M60 and everyone else the Electric Pistol. Your own gun is lent back to you after the match: the rule's gun
// is in your hand for the match only and never bought or saved.
const NET_WEAPON_RULES = [
  { key: 'own',     name: 'Bring your own', short: 'Own guns',   line: 'Everyone brings the gun they carry; the kids carry theirs.' },
  { key: 'pistols', name: 'Pistols',        short: 'Pistols',    line: 'Everyone gets the Electric Pistol, kids too.', gun: 'epistol' },
  { key: 'autos',   name: 'Automatics',     short: 'Automatics', line: 'Everyone gets an MP5, kids too.', gun: 'mp5' },
  { key: 'power',   name: 'Power weapon',   short: 'Power weapon', line: 'One player a side, drawn at START, gets the M60; the rest the Electric Pistol.', gun: 'epistol', power: 'm60' },
];
function netWeaponRule(key) { return NET_WEAPON_RULES.find(r => r.key === key) || NET_WEAPON_RULES[0]; }
// The map's card colour while it has no picture: a hue from its key, so each place keeps its own
function netMapHue(key) { let h = 0; for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; }
function netMapThumbHTML(m, big) {   // v1.545 (D.121): the picture is taken at the room's time of day
  return `<div class="lb-thumb${big ? ' big' : ''}" data-shot="${m.template}" data-tod="${Net.opts && Net.opts.tod === 'night' ? 'night' : 'day'}" style="--lb-hue:${netMapHue(m.key)}"><span class="lb-thumb-name">${m.name}</span></div>`;
}
function netOptionsText(o) {   // v1.545 (D.121): day or night has its own row now, before the map; the weapons rule here
  return `${o.size}v${o.size} · ${o.lives === 1 ? '1 life' : o.lives + ' lives'} · ${o.clock ? pickupClockText(o.clock) + ' clock' : 'no clock'} · ${netWeaponRule(o.weapons).short}`;
}
// One person or kid in the players column: his face, his name, what he is
function netPlayerRowHTML(side, face, name, tag, me) {
  return `<div class="lb-player lb-side-${side}${me ? ' me' : ''}"><canvas class="lb-face" width="72" height="180" data-face="${face}"></canvas>`
    + `<span class="lb-pname">${name}</span><span class="lb-ptag">${tag}</span></div>`;
}
function netRoomHTML() {
  const host = Net.role === 'host', o = Net.opts, m = netMap(), most = netMostOnASide();
  const meP = Net.people.find(p => p.id === Net.me) || { side: 'A' };
  const row = (label, inner, id) => `<div class="pk-row"${id ? ` id="${id}"` : ''}><div class="pk-label">${label}</div><div class="pk-btns">${inner}</div></div>`;
  const btn = (grp, val, label, on, off) => `<button class="pk-opt${on ? ' on' : ''}" data-grp="${grp}" data-val="${val}"${off ? ' disabled' : ''}>${label}</button>`;
  const name = id => (CHARACTERS[id] || { name: id }).name;
  const pick = host ? Net.lbPick : null, game = NET_GAME_TYPES.find(g => g.key === o.mode) || NET_GAME_TYPES[0];
  let html = `<div class="pk-net-code" id="netCode">${Net.code || ''}</div>`;
  html += `<div class="pk-note" id="netRoomNote">${host ? 'Your room. Friends press PLAY ONLINE on their board, type the code and press JOIN. Set the match, then START.'
    : `${(Net.people.find(p => p.id === NET_HOST_ID) || { name: 'The host' }).name}’s room. The host sets the match and starts it.`}</div>`;
  // v1.460 (D.2 step 3): on the room list or not; Private (only friends with the code) unless the host says otherwise
  if (host && Net.mm.url) html += row('Who sees it', btn('listed', 0, 'Private', !Net.mm.listed) + btn('listed', 1, 'Listed', Net.mm.listed)
    + ` <span class="pk-count" id="netListedNote">${Net.mm.listed ? (Net.mm.down ? 'the room list is down: friends join by the code' : 'on the room list') : 'friends join by the code'}</span>`, 'netListedRow');
  // the left column: GAME, MAP, OPTIONS
  const big = (key, label, value, extra = '') => `<button class="lb-big${pick === key ? ' open' : ''}" data-lb="${key}" id="netLb_${key}"${host ? '' : ' disabled'}>`
    + `${extra}<span class="lb-big-label">${label}</span><span class="lb-big-value">${value}</span>${host ? '<span class="lb-big-arrow">' + (pick === key ? '▾' : '▸') + '</span>' : ''}</button>`;
  let left = big('game', 'GAME', game.name);
  if (pick === 'game') left += `<div class="lb-picker" id="netPickGame">${NET_GAME_TYPES.map(g => `<button class="lb-game${g.key === o.mode ? ' on' : ''}" data-lbgame="${g.key}"><b>${g.name}</b><span>${g.line}</span></button>`).join('')}`
    + `<div class="lb-soon">More game types come online one at a time.</div></div>`;
  // v1.545 (D.121, Michael: "the map list has day and night maps all intermixed before you even choose time of day"):
  // day or night is chosen before the map, as its own row of two, and the map grid's pictures are taken at that time
  left += `<div class="lb-big lb-time" id="netLb_time"><span class="lb-big-label">TIME</span><span class="lb-time-btns">`
    + ['day', 'night'].map(t => `<button class="pk-opt lb-time-btn${o.tod === t ? ' on' : ''}" data-grp="tod" data-val="${t}"${host ? '' : ' disabled'}>${t === 'day' ? '☀ Day' : '☾ Night'}</button>`).join('')
    + `</span></div>`;
  left += big('map', 'MAP', m.name, netMapThumbHTML(m, false));
  if (pick === 'map') {
    const shown = PICKUP_MAPS.find(k => k.key === Net.lbHover) || m;
    left += `<div class="lb-picker" id="netPickMap"><div class="lb-preview">${netMapThumbHTML(shown, true)}<div class="lb-preview-name">${shown.name}</div>`
      + `<div class="lb-preview-line" id="netMapLine">${NET_MAP_LINES[shown.key] || ''}</div></div><div class="lb-maps">`
      + pickupMapsOpen().map(k => { const off = pickupMaxSize(k) < most;
        return `<button class="lb-map${k.key === o.map ? ' on' : ''}" data-grp="map" data-val="${k.key}"${off ? ' disabled' : ''}>${netMapThumbHTML(k, false)}<span>${k.name}</span></button>`; }).join('')
      + '</div></div>';
  }
  left += big('options', 'OPTIONS', netOptionsText(o));
  if (pick === 'options') left += `<div class="lb-picker" id="netPickOptions">`
    + row('Team size', [1, 2, 3, 4].filter(n => n <= pickupMaxSize(m)).map(n => btn('size', n, `${n}v${n}`, n === o.size, n < most)).join(''))
    + row('Lives', PICKUP_LIVES.map(n => btn('lives', n, String(n), n === o.lives)).join(''))
    + row('Clock', PICKUP_CLOCKS.map(n => btn('clock', n, n ? pickupClockText(n) : 'Off', n === o.clock)).join(''))
    + row('Weapons', NET_WEAPON_RULES.map(r => btn('weapons', r.key, r.name, r.key === netWeaponRule(o.weapons).key)).join(''))   // v1.545 (D.121)
    + `<div class="pk-note" id="netWeaponsLine">${netWeaponRule(o.weapons).line}</div></div>`;
  if (!host) left += `<div class="pk-note" id="netMatchNote">${o.size}v${o.size} on ${m.name}, ${o.tod === 'night' ? 'after dark' : 'in the afternoon'}, ${o.lives === 1 ? 'one life' : o.lives + ' lives'} each, ${o.clock ? pickupClockText(o.clock) + ' on the clock' : 'no clock'}. Weapons: ${netWeaponRule(o.weapons).line}</div>`;
  // the right column: the players, side by side in their colours, then START
  const pool = pickupPool(m);
  Net.lbFaces = [];
  const face = f => { Net.lbFaces.push(f); return Net.lbFaces.length - 1; };
  let right = '';
  for (const side of NET_SIDES) {
    const ppl = netOnSide(side), mine = meP.side === side, need = netKidsNeeded(side), kids = Net.kids[side] || [];
    const move = !mine && meP.id !== NET_HOST_ID && ppl.length < pickupMaxSize(m) ? `<button class="pk-opt lb-move" data-grp="side" data-val="${side}">MOVE HERE</button>` : '';
    right += `<div class="lb-team lb-side-${side}"><div class="lb-team-head"><span class="lb-team-name">${NET_SIDE_NAMES[side]}${mine ? ' (you)' : ''}</span>`
      + `<span class="pk-count">${ppl.length + kids.length}/${o.size}</span>${move}</div><div class="lb-players" id="netSide${side}">`;
    right += ppl.map(p => netPlayerRowHTML(side, face({ look: p.look, gun: p.gun }), p.name, p.id === NET_HOST_ID ? 'HOST' : p.id === Net.me ? 'YOU' : 'FRIEND', p.id === Net.me)).join('');
    right += kids.map(id => netPlayerRowHTML(side, face({ kid: id, gun: (pool.find(k => k.charId === id) || {}).weapon }), name(id), 'KID')).join('');
    for (let i = ppl.length + kids.length; i < o.size; i++) right += `<div class="lb-player lb-empty"><span class="lb-face-empty"></span><span class="lb-pname">open</span></div>`;
    right += '</div></div>';
    if (mine && need > 0) {
      const other = Net.kids[side === 'A' ? 'B' : 'A'];
      right += row(`Your side’s kids <span class="pk-count">${kids.length}/${need}</span>`, pool.map(k => {
        const on = kids.includes(k.charId), off = !on && other.includes(k.charId);
        return `<button class="pk-opt pk-kid${on ? ' on' : ''}${off ? ' off' : ''}" data-grp="kid" data-val="${k.charId}"${off ? ' disabled' : ''}>${CHARACTERS[k.charId].name}</button>`;
      }).join(''), 'netKids');
    }
  }
  if (host) {
    const ok = netRoomReady(), alone = !Net.people.some(p => p.id !== NET_HOST_ID && !p.gone);
    right += `<div class="pk-row lb-start"><button class="pk-play nb-btn" id="netStartBtn"${ok ? '' : ' disabled'}>${ok ? 'START' : alone ? 'WAITING FOR FRIENDS' : 'PICK THE KIDS'}</button></div>`;
  } else right += `<div class="lb-wait">Waiting for the host to start</div>`;
  return html + `<div class="lb-lobby" id="netLobby"><div class="lb-left">${left}</div><div class="lb-right">${right}</div></div>`;
}
// v1.519 (D.110): after the lobby is drawn, the faces in the players column and the maps' pictures
function netLobbyDraw(body) {
  const lobby = body.querySelector('#netLobby');
  if (!lobby) return;
  for (const cv of lobby.querySelectorAll('canvas.lb-face')) {
    const f = (Net.lbFaces || [])[+cv.dataset.face];
    if (!f) continue;
    try {
      const look = f.kid ? CHARACTERS[f.kid] : f.look;
      if (look) drawKidPortrait(cv, look, f.gun || 'pistol', cv.closest('.lb-side-B') ? 0.45 : -0.45);
    } catch (e) { console.warn('lobby face', e); }
  }
  if (typeof mapShot !== 'function') return;   // D.109's shots; until then the drawn cards stay
  for (const el of lobby.querySelectorAll('.lb-thumb[data-shot]')) {
    const big = el.classList.contains('big');
    mapShot(el.dataset.shot, { w: big ? 320 : 160, h: big ? 180 : 90, tod: el.dataset.tod, still: () => el.isConnected }).then(url => {
      if (url && el.isConnected) { el.style.backgroundImage = `url(${url})`; el.classList.add('shot'); }
    }).catch(() => {});
  }
}
// v1.519 (D.110): the big preview follows the tile under the mouse, without drawing the whole lobby again
function netLobbyPreview(key) {
  const k = PICKUP_MAPS.find(x => x.key === key), pv = document.querySelector('#netPickMap .lb-preview');
  if (!k || !pv || Net.lbHover === key) return;
  Net.lbHover = key;
  pv.innerHTML = `${netMapThumbHTML(k, true)}<div class="lb-preview-name">${k.name}</div><div class="lb-preview-line" id="netMapLine">${NET_MAP_LINES[k.key] || ''}</div>`;
  netLobbyDraw(document.getElementById('modalBody'));
}
function renderNetPanel() {
  if (Net.panel === 'coop' || Net.coop) { renderCoopPanel(); return; }   // v1.380 (D.73): a co-op link's state shows on the phone
  const body = document.getElementById('modalBody');
  if (!body || !document.getElementById('modalScreen').classList.contains('active')) return;
  if (Game.mode !== 'modal') return;
  body.innerHTML = netPanelHTML();
  const name = body.querySelector('#netName');
  if (name) {
    name.addEventListener('input', () => { Net.name = netCleanName(name.value); try { localStorage.setItem('na_online_name', Net.name); } catch (e) {} });
    name.addEventListener('keydown', ev => ev.stopPropagation());   // typing a name is not walking
    body.querySelector('#netHostBtn').addEventListener('click', () => netHost());
    body.querySelector('#netJoinBtn').addEventListener('click', () => netJoin(body.querySelector('#netJoinCode').value));
    body.querySelector('#netJoinCode').addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Enter') netJoin(ev.target.value); });
  }
  body.querySelectorAll('.pk-opt[data-grp], .lb-map[data-grp]').forEach(b => b.addEventListener('click', () => netPanelClick(b.dataset.grp, b.dataset.val)));
  // v1.519 (D.110): the lobby's big rows open and close their pickers (the host's); a map tile shows its preview on hover
  body.querySelectorAll('.lb-big[data-lb]').forEach(b => b.addEventListener('click', () => { Net.lbPick = Net.lbPick === b.dataset.lb ? null : b.dataset.lb; Net.lbHover = null; renderNetPanel(); }));
  body.querySelectorAll('.lb-game[data-lbgame]').forEach(b => b.addEventListener('click', () => { Net.lbPick = null; renderNetPanel(); }));   // Teams is the one type online today
  body.querySelectorAll('.lb-map[data-val]').forEach(b => b.addEventListener('mouseenter', () => netLobbyPreview(b.dataset.val)));
  netLobbyDraw(body);
  const start = body.querySelector('#netStartBtn');
  if (start) start.addEventListener('click', () => netStartRoom());
  netBindRoomList(body);   // v1.460
  const coopBtn = body.querySelector('#netCoopBtn');   // v1.459: co-op from the online screen, the phone's own screen
  if (coopBtn) coopBtn.addEventListener('click', () => { Net.fromTitle = null; openCoopPanel(); });
  body.querySelector('#netBackBtn').addEventListener('click', () => {
    if (Net.phase === 'lobby') netClose();
    Net.error = null;
    if (Net.fromTitle) { closeModal(); return; }   // v1.459: the title's online screen has no board behind it (closeModal goes on)
    document.getElementById('modalTitle').textContent = 'Pickup Game';
    renderPickupBoard();
  });
}
function netPanelClick(grp, v) {
  const meP = Net.people.find(p => p.id === Net.me);
  if (grp === 'kid') {
    if (!meP) return;
    if (Net.role === 'host') netToggleKid(meP.side, v); else netSend({ t: 'kid', id: v });
  } else if (grp === 'side') {
    if (Net.role === 'guest') netSend({ t: 'side', side: v });
  } else if (grp === 'listed') {   // v1.460
    if (Net.role === 'host') netMmSetListed(v === '1');
  } else if (Net.role === 'host') {
    pickupState[grp] = (grp === 'size' || grp === 'lives' || grp === 'clock') ? +v : v;
    if (grp === 'map') { Net.kids = { A: [], B: [] }; Net.lbHover = null; }   // another street, other kids (v1.519: the preview shows it)
    netRoomChanged(false);
  }
}
// v1.459 (D.2 step 3, card fable/d2-room-list): the title's ONLINE. Your summer loads as CONTINUE loads it (your look,
// your gun, the maps you have opened), and the online screen opens over your room. With no saved summer you go online as
// a new kid and nothing is saved: closing the screen goes back to the title, and co-op waits for a summer of your own.
function openOnlineFromTitle() {
  initAudio();
  let saved = hasSaveGame();
  if (saved && !loadGame().ok) saved = false;   // a save that won't load is left alone, as CONTINUE leaves it
  if (!saved) { Game.persist = JSON.parse(JSON.stringify(DEFAULT_PERSIST)); Game._saveEnabled = false; }
  Net.fromTitle = saved ? 'save' : 'new';
  enterBedroom();
  openPickupBoard();
  openNetPanel();
}
function openNetPanel() {
  try { const n = localStorage.getItem('na_online_name'); if (n) Net.name = netCleanName(n); } catch (e) {}
  Net.error = null;
  Net.panel = 'pickup';   // v1.380
  netMmStart();   // v1.460: the room list, fetched now (never at startup) and while the screen is up
  document.getElementById('modalTitle').textContent = Net.fromTitle ? 'Online' : 'Pickup Game: Online';   // v1.459: from the title it is the game's online screen
  renderNetPanel();
}
function netOpen(role, code, coop = false) {   // v1.380 (D.73): `coop`, a friend coming over (95-coop)
  netClose();
  Object.assign(Net, { active: true, lbPick: null, lbHover: null, role, coop: !!coop, phase: coop ? 'coop' : 'lobby', code, error: null, me: role === 'host' ? NET_HOST_ID : null,
    people: [], kids: { A: [], B: [] }, lobby: null, roster: null, nextSlot: 1 });
  netResetMatch();
  if (role === 'host') {
    Net.people.push({ id: NET_HOST_ID, pid: null, name: netCleanName(Net.name), look: Game.persist.look, gun: Game.persist.equipped.gun, side: 'A' });
    netHostOpts(); netNormalizeKids(false);
  }
  const tx = Net.makeTransport(role, code, {
    ready: c => { if (Net.tx !== tx) return; Net.code = c; if (role === 'guest') netSend({ t: 'hello', ver: netVersion(), name: netCleanName(Net.name), look: Game.persist.look, gun: Game.persist.equipped.gun, coop: coop ? 1 : 0 }); renderNetPanel(); },
    connected: () => {},
    data: (m, pid) => { if (Net.tx === tx) netReceive(m, pid); },
    closed: pid => { if (Net.tx !== tx) return; if (role === 'host') netDropped(pid); else netLost(); },
    voiceOk: pid => Net.tx === tx && netVoiceOk(pid),   // v1.370 (D.10)
    voiceIn: (pid, st) => { if (Net.tx === tx) netVoiceIn(pid, st); },
    error: kind => {
      if (Net.tx !== tx) return;
      if (kind === 'taken' && role === 'host' && (Net._tries = (Net._tries || 0) + 1) < 4) { netOpen('host', netNewCode(), coop); return; }
      netClose(); Net.error = kind; renderNetPanel();
    },
  });
  Net.tx = tx;
  renderNetPanel();
}
function netResetMatch() {
  for (const id of Object.keys(CHARACTERS)) if (/^net_p\d+$/.test(id)) delete CHARACTERS[id];
  if (Game.player) Game.player._netOut = false;
  netVoiceStop(false);   // v1.370: the walkie's calls end with the match (your mic stays yours till you leave the room)
  Object.assign(Net, { roster: null, ents: new Map(), ready: new Set(), localReady: false, begin: null, built: null, starts: null, sendT: 0 });
}
function netHost() { Net._tries = 0; netOpen('host', netNewCode()); }
function netJoin(code) {
  code = netCleanCode(code);
  if (code.length !== 4) { Net.error = 'noroom'; renderNetPanel(); return; }
  netOpen('guest', code);
}
// Closes the link and forgets the room. Safe to call any time.
function netClose() {
  const tx = Net.tx;
  Net.tx = null;
  if (tx) { try { tx.close(); } catch (e) {} }
  netVoiceStop(true);   // v1.370: and the browser's mic is let go
  netMmUnlist(); Net.mm.listed = false;   // v1.460: a closed room comes off the list at once
  if (Net.bagSaved != null) { Game.persist.bag = Net.bagSaved; Net.bagSaved = null; }
  netReturnGun();   // v1.545 (D.121)
  Object.assign(Net, { active: false, role: null, phase: 'idle', people: [], lobby: null, me: null, coop: false });
  coopReset();   // v1.380 (D.73): a friend who was over is gone
  netResetMatch();
  netHud('');
  const again = document.getElementById('navAgainBtn');
  if (again && again.dataset.netLabel != null) { again.textContent = again.dataset.netLabel; delete again.dataset.netLabel; }
}
// The host: a friend's link closed. In the room he is gone from his side; in a match his kid plays on (the host's AI).
function netDropped(pid) {
  const p = Net.people.find(x => x.pid === pid);
  if (!p || p.gone) return;
  p.gone = true;
  if (Net.phase === 'coop') { Net.people.splice(Net.people.indexOf(p), 1); coopGone(p.name); return; }   // v1.380 (D.73): he went home
  if (Net.phase === 'lobby') { Net.people.splice(Net.people.indexOf(p), 1); netRoomChanged(false); return; }
  const e = Net.ents.get(p.id);
  if (e && (Net.phase === 'begin' || Net.phase === 'play')) {
    netBotTakeover(e);
    netVoiceGone(p.id);   // v1.370
    const line = `${p.name.toUpperCase()} LEFT · A KID PLAYS THE SPOT`;
    netHud(line);
    netSendOthers({ t: 'gone', id: p.id, name: p.name });
    if (Net.phase === 'begin' && Net.localReady && netAllReady()) netGo();
  }
  if (Net.coop) { Net.people.splice(Net.people.indexOf(p), 1); coopReset(); }   // v1.381 (D.73): and co-op is over
}
// v1.366 (D.2 step 3): his kid stays where he is, with his look, his gun and his lives left, and the host's game plays him
function netBotTakeover(e) {
  e.remote = false;
  e.netBot = true;
  e._netT = null;
  e._graceT = 0;
  if (e.health > 0) { e.state = 'hiding'; e.stateTime = 0; e.homeCover = null; e.targetPos = null; e.pendingBurst = []; }
  updateRosterHud();
}
// A short line on the screen in a match (who left)
function netHud(line, sec = 4) {
  const hud = document.getElementById('netHud');
  if (!hud) return;
  hud.textContent = line;
  hud.style.display = line ? 'block' : 'none';
  Net.hudT = line ? sec : 0;
}

// --- the messages ---
function netReceive(m, pid) {
  if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
  const host = Net.role === 'host';
  const from = host ? Net.people.find(p => p.pid === pid && !p.gone) : null;
  if (Net.coop && coopReceive(m, pid)) return;   // v1.380 (D.73): co-op's own words
  switch (m.t) {
    case 'hello': {   // a friend is in the room (host)
      if (!host || Net.people.some(p => p.pid === pid)) return;
      if (Net.coop) { coopHello(m, pid); return; }   // v1.380 (D.73): a friend at your door
      const nope = why => { netSend({ t: 'nope', why }, pid); if (Net.tx && Net.tx.drop) Net.tx.drop(pid); };
      if (m.coop) return nope('kind');
      if (m.ver !== netVersion()) return nope('ver');
      if (Net.phase !== 'lobby') return nope('started');
      const max = pickupMaxSize(netMap());
      const side = NET_SIDES.slice().reverse().filter(s => netOnSide(s).length < Math.max(max, 1))
        .sort((a, b) => netOnSide(a).length - netOnSide(b).length)[0];
      if (!side || Net.people.filter(p => !p.gone).length >= NET_MAX_PEOPLE) return nope('full');
      Net.people.push({ id: 'net_p' + (Net.nextSlot++), pid, name: netCleanName(m.name), look: netCleanLook(m.look), gun: netCleanGun(m.gun), side });
      netRoomChanged(false);
      return;
    }
    case 'lobby': {   // the room as the host has it (guest)
      if (host || Net.phase !== 'lobby') return;
      const o = m.opts || {}, map = PICKUP_MAPS.find(k => k.key === o.map);
      if (!map) return;
      Net.phase = 'lobby';
      Net.opts = { map: map.key, mode: 'teams', size: Math.max(1, Math.min(pickupMaxSize(map), o.size | 0)), tod: o.tod === 'night' ? 'night' : 'day',
        lives: PICKUP_LIVES.includes(o.lives) ? o.lives : 3, clock: PICKUP_CLOCKS.includes(o.clock) ? o.clock : 0, weapons: netWeaponRule(o.weapons).key };   // v1.545
      Net.people = (Array.isArray(m.people) ? m.people : []).slice(0, NET_MAX_PEOPLE).filter(p => p && netCleanId(p.id))
        .map(p => ({ id: p.id, name: netCleanName(p.name), side: p.side === 'B' ? 'B' : 'A', look: netCleanLook(p.look), gun: netCleanGun(p.gun) }));
      const kids = m.kids || {}, pool = pickupPool(map).map(k => k.charId);
      Net.kids = { A: (Array.isArray(kids.A) ? kids.A : []).filter(id => pool.includes(id)), B: (Array.isArray(kids.B) ? kids.B : []).filter(id => pool.includes(id)) };
      Net.me = netCleanId(m.you);
      Net.lobby = true;
      renderNetPanel();
      return;
    }
    case 'kid': if (host && from && Net.phase === 'lobby') netToggleKid(from.side, String(m.id)); return;
    case 'side': if (host && from && Net.phase === 'lobby') netMoveSide(from, m.side); return;
    case 'match': {   // the host's match: who is who and where (guest)
      if (host || Net.phase !== 'lobby' || m.ver !== netVersion()) return;
      if (!Array.isArray(m.roster) || !Net.opts) return;
      Net.roster = m.roster.slice(0, 2 * 4 + 1).map(r => r && netCleanId(r.id) && {
        id: r.id, side: r.side === 'B' ? 'B' : 'A', human: !!r.human, name: netCleanName(r.name), look: netCleanLook(r.look),
        gun: netCleanGun(r.gun), anchor: typeof r.anchor === 'string' ? r.anchor : null,
      }).filter(Boolean);
      if (!Net.roster.some(r => r.id === Net.me)) return;
      netStartMatch();
      return;
    }
    case 'nope': if (!host) { netClose(); Net.error = NET_ERRORS[m.why] ? m.why : 'net'; renderNetPanel(); } return;
    case 'ready':
      if (!host || !from) return;
      Net.ready.add(from.id);
      if (Net.coop) Coop.friendArmor = Math.max(0, Math.min(6, m.a | 0));   // v1.381 (D.73, 4A): his eyewear's extra hits
      if (Net.localReady && netAllReady()) netGo();
      return;
    case 'go': {
      if (host || Net.phase !== 'begin') return;
      Net.starts = {};
      for (const [id, v] of Object.entries(m.starts || {})) { const p = netVec(v); if (p && netCleanId(id)) Net.starts[id] = new THREE.Vector3(...p); }
      netLaunch();
      return;
    }
    case 's': {   // where a guest is (host)
      const e = from && Net.ents.get(from.id), p = netVec(m.p);
      if (!host || !e || !e.remote || !p || Net.phase !== 'play') return;
      if ((m.r | 0) < (e._netResp || 0)) return;   // sent before he heard he was tagged: he is walking home
      e._netT = { x: p[0], y: p[1], z: p[2], yaw: +m.y || 0, c: m.c ? 1 : 0, g: (m.g | 0) === 2 ? 2 : (m.g | 0) === 1 ? 1 : 0 };   // v1.332: g, walking home (2) or in his grace (1)
      return;
    }
    case 'w': {   // where everyone is, from the host's game (guest)
      if (host || Net.phase !== 'play' || !Array.isArray(m.e)) return;
      if (typeof m.rt === 'number' && isFinite(m.rt)) Game.scenario.roundTime = m.rt;   // the host's clock
      let roster = false;
      for (const a of m.e) {
        if (!Array.isArray(a) || a[0] === Net.me) continue;
        const e = Net.ents.get(a[0]), p = netVec(a.slice(1, 4));
        if (!e || !p) continue;
        e._netT = { x: p[0], y: p[1], z: p[2], yaw: +a[4] || 0, c: +a[5] || 0, g: (a[6] | 0) === 2 ? 2 : (a[6] | 0) === 1 ? 1 : 0 };
        const lives = Math.max(0, a[7] | 0);
        if (lives !== e.lives) { if (lives < e.lives) e.hitFlash = 0.6; e.lives = lives; roster = true; }
        const hp = lives > 0 ? (e.maxHealth || 1) : 0;
        if ((e.health > 0) !== (hp > 0)) { e.health = hp; roster = true; }
      }
      if (roster) updateRosterHud();
      return;
    }
    case 'f': {   // a shot: a guest's (host: it flies and can tag, and goes on to the others), or anyone's (guest: it flies)
      if (Net.phase !== 'play') return;
      if (host) { const e = from && Net.ents.get(from.id); if (e && e.remote && netSpawnShot(m, e)) netSendOthers(Object.assign({}, m, { id: from.id }), pid); }
      else { const e = Net.ents.get(m.id); if (e) netSpawnShot(m, e); }
      return;
    }
    case 'tag': {   // the host's game tagged you (guest)
      if (host || Net.phase !== 'play') return;
      const P = Game.player, n = Math.max(0, m.n | 0);
      if (n <= P.hitsTaken) return;
      P.hitsTaken = n;
      if (Game.scenario.stats) Game.scenario.stats.hitOnYou++;
      playHitOnPlayer(); flashDamage();
      Game.scenario.playerRespawns = Math.max(0, (m.r | 0) - 1);
      if (P.hitsTaken < P.maxHits) { if (!Net.coop || coopWalksHome()) startPlayerWalkHome(true); }   // v1.332 (B.15): on foot (it counts the respawn back up to m.r) (v1.381: in co-op, where the match sends you home)
      else netPlayerOut();
      updateHealthHud();
      return;
    }
    case 'ht': {   // your shot tagged someone, in the host's game (guest)
      if (host || Net.phase !== 'play') return;
      const k = Net.ents.get(m.id);
      if (!k) return;
      if (typeof m.l === 'number') { k.lives = Math.max(0, m.l | 0); if (!k.lives) k.health = 0; }
      k.hitFlash = 0.6;
      playHitOnEnemy();
      showHitMarker(k);
      if (Game.scenario.stats) Game.scenario.stats.tags.push({ name: k.name, dist: +m.d || 0, t: Game.scenario.roundTime || 0 });
      updateRosterHud();
      return;
    }
    case 'gone': {   // a friend left the match; his kid plays on in the host's game (guest)
      if (host) return;
      const line = `${netCleanName(m.name).toUpperCase()} LEFT · A KID PLAYS THE SPOT`;
      if (Net.phase === 'play' || Net.phase === 'begin') netHud(line);
      if (netCleanId(m.id)) netVoiceGone(m.id);   // v1.370
      return;
    }
    case 'mates': {   // v1.370 (D.10): the walkie links of the people on your side (guest)
      if (host || (Net.phase !== 'begin' && Net.phase !== 'matched') || !m.m || typeof m.m !== 'object') return;
      const mine = Net.roster && Net.roster.find(r => r.id === Net.me);
      NetVoice.mates = {};
      for (const [id, link] of Object.entries(m.m)) {
        const r = Net.roster && Net.roster.find(x => x.id === id);
        if (r && r.human && mine && r.side === mine.side && id !== Net.me && typeof link === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(link)) NetVoice.mates[id] = link;
      }
      netVoiceLink();
      return;
    }
    case 'ptt': {   // v1.370: a friend keyed his walkie, or let go: the host hears his side's, and passes it on to them
      if (Net.phase !== 'play') return;
      const on = !!m.on;
      if (host) {
        if (!from) return;
        if (from.side === 'A') netHeard(from.id, on);
        for (const p of netOnSide(from.side)) if (p.pid && p.id !== from.id) netSend({ t: 'ptt', id: from.id, on: on ? 1 : 0 }, p.pid);
      } else if (netCleanId(m.id) && NetVoice.mates[m.id]) netHeard(m.id, on);
      return;
    }
    case 'end': {
      if (Net.phase !== 'play' && Net.phase !== 'begin') return;
      if (host) {   // a guest gave up the match (F): he is gone, and his kid plays on
        if (from && Net.coop) { coopFriendQuit(from); return; }   // v1.381 (D.73): a friend over only sits this one out
        if (from) { netDropped(pid); if (Net.tx && Net.tx.drop) Net.tx.drop(pid); }
        return;
      }
      // the host's result is Blue's: Red flips it; the host leaving the match is Red's win and Blue's loss
      const blue = (Net.roster.find(r => r.id === Net.me) || {}).side !== 'B';
      const o = m.o === 'win' ? (blue ? 'win' : 'lose') : m.o === 'lose' ? (blue ? 'lose' : 'win') : (blue ? 'lose' : 'win');
      Net.phase = 'over';
      if (Game.mode === 'scenario') endScenario(o);
      return;
    }
    case 'room': if (!host && Net.phase === 'over') netBackToRoom(); return;   // the host pressed REMATCH
    case 'bye': if (!host) netLost(); return;
  }
}
function netAllReady() {
  return Net.roster.every(r => !r.human || r.id === NET_HOST_ID || Net.ready.has(r.id) || (Net.people.find(p => p.id === r.id) || { gone: true }).gone);
}
// START (host): the roster, each person and kid with his side and his spot. Blue's spots are the map's start (the
// host's) and its allies' anchors; Red's are its other side's. On each side the kids take the first spots (a kid on his
// own spot keeps it, as on the board) and the friends the last ones.
function netStartRoom() {
  if (Net.role !== 'host' || Net.phase !== 'lobby' || !netRoomReady()) return;
  const o = netHostOpts(), m = netMap(), t = SCENARIOS[m.template], pool = pickupPool(m);
  const spots = { A: t.enemySetup.filter(e => e.team === 'player').slice(0, o.size - 1), B: t.enemySetup.filter(e => !e.team).slice(0, o.size) };
  const roster = [];
  for (const side of NET_SIDES) {
    const friends = netOnSide(side).filter(p => p.id !== NET_HOST_ID), sp = spots[side];
    const kidSpots = sp.slice(0, sp.length - friends.length);
    pickupFill(kidSpots, Net.kids[side], pool, side === 'A' ? 'player' : undefined).forEach(e => {
      const s = pickupDayGun(e, o.tod);
      roster.push({ id: s.charId, side, gun: s.weapon, anchor: s.anchor, setup: s });
    });
    friends.forEach((p, i) => roster.push({ id: p.id, side, human: true, name: p.name, look: p.look, gun: p.gun, anchor: sp[sp.length - friends.length + i].anchor }));
  }
  const me = Net.people.find(p => p.id === NET_HOST_ID);
  roster.push({ id: NET_HOST_ID, side: 'A', human: true, name: netCleanName(Net.name), look: me.look, gun: me.gun,
    anchor: (spots.A[0] || spots.B[0]).anchor });   // the host stands at the map's start; the anchor only places his kid in the other games
  netApplyWeaponRule(roster, o);   // v1.545 (D.121)
  Net.roster = roster;
  Net.people = Net.people.filter(p => !p.gone);
  const wire = roster.map(r => ({ id: r.id, side: r.side, human: !!r.human, name: r.name, look: r.look, gun: r.gun, anchor: r.anchor }));
  netSendOthers({ t: 'match', ver: netVersion(), roster: wire });
  netStartMatch();
  // v1.370 (D.10): each person is told the walkie links of his own side, and only those ('host' for the host's)
  if (Net.phase !== 'begin') return;
  for (const p of Net.people) {
    const m = {};
    for (const q of netOnSide(p.side)) if (q.id !== p.id) m[q.id] = q.id === NET_HOST_ID ? 'host' : q.pid;
    if (p.id === NET_HOST_ID) { delete m[NET_HOST_ID]; NetVoice.mates = m; }
    else if (p.pid && !p.gone) netSend({ t: 'mates', m }, p.pid);
  }
  netVoiceLink();
}
// Every game builds the same match from the roster, from its own side: its own person is the player, the others
// (people and kids) are kids in the scene, his side's on the player's team. In a guest's game every one of them is
// moved by the host's word; in the host's game the people are, and the kids are its own.
function netBuildMatch() {
  const o = Net.opts;
  const sc = buildPickupScenario({ map: o.map, mode: 'teams', size: o.size, tod: o.tod, lives: o.lives, clock: o.clock, holiday: 'none' });
  const mine = Net.roster.find(r => r.id === Net.me), host = Net.role === 'host';
  const other = Net.roster.filter(r => r.side !== mine.side && r.human).map(r => r.name);
  const mates = Net.roster.filter(r => r.side === mine.side && r.human && r.id !== Net.me).map(r => r.name);
  sc.enemySetup = Net.roster.filter(r => r.id !== Net.me).map(r => {
    if (r.human) CHARACTERS[r.id] = Object.assign({}, CHARACTERS.seth, r.look, { name: r.name, flavor: { hit: '', win: '' } });
    const e = host && r.setup ? Object.assign({}, r.setup) : { charId: r.id, weapon: r.gun, anchor: r.anchor };
    if (r.side === mine.side) e.team = 'player'; else delete e.team;
    return e;
  });
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  sc.scenarioName = `Online: ${o.size}v${o.size}`;
  sc.desc = `${NET_SIDE_NAMES[mine.side]} against ${NET_SIDE_NAMES[mine.side === 'A' ? 'B' : 'A']} on ${netMap().name}, ${o.tod === 'night' ? 'after dark' : 'in the afternoon'}` +
    (mates.length ? `, you with ${list(mates)}` : '') + (other.length ? `, against ${list(other)}` : '') + `; kids from the street fill the other spots. ` +
    `${o.lives === 1 ? 'One life' : o.lives + ' lives'} each; a tag sends you back to your start, and with none left you watch till your side is done` +
    (o.clock ? `; more lives left at ${pickupClockText(o.clock)} wins.` : '.') + (netWeaponRule(o.weapons).gun ? ` Weapons: ${netWeaponRule(o.weapons).line}` : '') + ' Nothing on the line.';
  const rule = netWeaponRule(o.weapons);   // v1.545 (D.121): who drew the power weapon
  if (rule.power) {
    const who = Net.roster.filter(r => r.gun === rule.power).map(r => r.id === Net.me ? 'you' : r.human ? r.name : (CHARACTERS[r.id] || { name: r.id }).name);
    if (who.length) sc.desc = sc.desc.replace(/ Nothing on the line\.$/, ` The M60 went to ${list(who)}. Nothing on the line.`);
  }
  sc.rewards = { win: 0, lose: 0 };
  sc.online = true;
  return sc;
}
function netStartMatch() {
  Net.phase = 'matched';
  netResetMatchKeepRoster();
  netLendGun();   // v1.545 (D.121)
  netBuildMatch();
  if (document.getElementById('modalScreen').classList.contains('active')) closeModal();
  enterScenario('pickup_game');
  if (Game.mode !== 'scenario_intro') { netClose(); return; }
  Net.phase = 'begin';
  const host = Net.role === 'host';
  for (const e of Game.scenario.enemies) {
    const r = Net.roster.find(x => x.id === e.charId);
    if (!r) continue;
    Net.ents.set(r.id, e);
    if (host && !r.human) continue;
    e.remote = true;
    e.mesh.group.visible = false;   // till his game says where he is
    if (r.human) e.lives = Net.opts.lives;
    if (host) e._netPid = (Net.people.find(p => p.id === r.id) || {}).pid;
  }
}
// v1.545 (D.121): the room's weapons rule on the roster at START (host): every gun the rule's, and with a power weapon
// one player a side drawn for the M60, a person when the side has one. The kids' setups carry it too.
function netApplyWeaponRule(roster, o) {
  const rule = netWeaponRule(o.weapons);
  if (!rule.gun) return;
  const give = (r, gun) => { r.gun = gun; if (r.setup) r.setup = Object.assign({}, r.setup, { weapon: gun }); };
  for (const r of roster) give(r, rule.gun);
  if (!rule.power) return;
  for (const side of NET_SIDES) {
    const mine = roster.filter(r => r.side === side), ppl = mine.filter(r => r.human), from = ppl.length ? ppl : mine;
    if (from.length) give(from[Math.floor(Math.random() * from.length)], rule.power);
  }
}
// v1.545 (D.121): in your own game the roster's gun is in your hand for the match (slot 1), and yours comes back after
function netLendGun() {
  const P = Game.persist, mine = Net.roster && Net.roster.find(r => r.id === Net.me);
  if (Net.coop || !mine || !Net.opts || netWeaponRule(Net.opts.weapons).key === 'own' || !GUN_MAGS[mine.gun]) return;
  if (!Net.gunSaved) Net.gunSaved = { gun: P.equipped.gun, slot0: P.loadoutSlots[0] ? Object.assign({}, P.loadoutSlots[0]) : null };
  P.equipped.gun = mine.gun;
  P.loadoutSlots[0] = { kind: 'gun', refId: mine.gun };
}
function netReturnGun() {
  if (!Net.gunSaved) return;
  Game.persist.equipped.gun = Net.gunSaved.gun;
  Game.persist.loadoutSlots[0] = Net.gunSaved.slot0;
  Net.gunSaved = null;
}
function netResetMatchKeepRoster() {
  const roster = Net.roster;
  netResetMatch();
  Net.roster = roster;
}
// BEGIN on the briefing: the match starts when everyone has pressed it (the host says go)
function netBegin(btn, built, begin) {
  if (Net.localReady) return;
  Net.localReady = true; Net.built = built; Net.begin = begin;
  const waitFor = Net.role === 'host' ? 'YOUR FRIENDS' : (Net.roster.find(r => r.id === NET_HOST_ID) || { name: 'the host' }).name.toUpperCase();
  const others = Net.roster.filter(r => r.human && r.id !== Net.me);
  btn.textContent = `WAITING FOR ${others.length === 1 ? others[0].name.toUpperCase() : waitFor}…`;
  btn.disabled = true;
  if (Net.role === 'guest') netSend(Net.coop ? { t: 'ready', a: getArmorBonusHits() } : { t: 'ready' });   // v1.381: co-op, with your eyewear's hits
  else if (netAllReady()) netGo();
}
// Everyone's start: the host's at the map's start, a friend's at his spot (Blue's beside the host, as allies start;
// Red's on his anchor, not in the kids' huddle), each kid where the host's game put him
function netGo() {
  if (Net.phase !== 'begin' || !Net.begin) return;
  const starts = {}, pl = (Net.built && Net.built.placements) || {};
  starts[NET_HOST_ID] = (Net.built && Net.built.spawn) ? Net.built.spawn.clone() : Game.player.pos.clone();
  for (const [id, e] of Net.ents) {
    const r = Net.roster.find(x => x.id === id);
    starts[id] = (r && r.human && e.team !== 'player' && pl[r.anchor]) ? pl[r.anchor].pos.clone() : e.pos.clone();
    if (r && r.human) e._netStartAt = starts[id].clone();
  }
  Net.starts = starts;
  const wire = {};
  for (const [id, v] of Object.entries(starts)) wire[id] = v.toArray().map(netR);
  netSendOthers({ t: 'go', starts: wire });
  netLaunch();
}
function netLaunch() {
  if (!Net.begin) return;
  const go = Net.begin; Net.begin = null;
  // a full bag for the match, and yours back as it was after it (endScenario)
  if (!Net.coop || Net.role === 'guest') {   // v1.381 (D.73): co-op's host plays from his own bag, as in any match of his
    Net.bagSaved = Game.persist.bag;
    Game.persist.bag = Math.max(Game.persist.bag, 2000);
  }
  go();
}
// From startScenario: lives as the board says (no armor bonus online), each at his own start
function netAfterStart() {
  const P = Game.player, S = Net.starts || {}, host = Net.role === 'host';
  if (!Net.coop) P.maxHits = Net.opts.lives;   // v1.381 (D.73): co-op keeps the match's lives and your eyewear's
  P._netOut = false;
  if (!host && S[Net.me]) {
    P.pos.copy(S[Net.me]);
    P.pos.y = scenarioGroundY(P.pos.x, P.pos.z);   // a start comes on the ground plane
    const mySide = Net.roster.find(r => r.id === Net.me).side;
    const foes = Net.roster.filter(r => r.side !== mySide && S[r.id]).map(r => S[r.id]);
    if (foes.length) {
      const fx = foes.reduce((a, v) => a + v.x, 0) / foes.length, fz = foes.reduce((a, v) => a + v.z, 0) / foes.length;
      P.yaw = Math.atan2(-(fx - P.pos.x), -(fz - P.pos.z));   // facing the other side
    }
    Game.scenario.playerStart = { pos: P.pos.clone(), yaw: P.yaw };
  }
  for (const [id, e] of Net.ents) {
    const r = Net.roster.find(x => x.id === id);
    if (!e.remote) continue;
    const at = host ? e._netStartAt : S[id];
    if (at) { e.pos.copy(at); e._netStart = at.clone(); }
    if (r && r.human && !Net.coop) e.lives = Net.opts.lives;
    e.state = 'online';
  }
  if (Net.coop) coopAfterStart();   // v1.381
  Net.phase = 'play';
  Net.sendT = 0;
  updateHealthHud();
  updateRosterHud();
}
// Out of lives online: you stay on the field gun up (nothing tags you, you can't fire) and watch your side play on
function netPlayerOut() {
  const P = Game.player;
  if (P._netOut) return;
  P._netOut = true;
  if (!P._goingHome) startPlayerWalkHome(true);
  if (Net.role === 'host') { if (Net.coop) coopCheckOut(); else checkWinCondition(); }   // v1.381 (D.73): co-op is lost when both of you are out
}
// Once a step in a match: graces run down, and you send where you are (a guest) or where everyone is (the host)
function netStep(dt) {
  if (Net.hudT > 0 && (Net.hudT -= dt) <= 0) netHud('');
  netTalkPoll();   // v1.370 (D.10)
  netTalkHud();
  if (Net.phase !== 'play') return;
  const P = Game.player, host = Net.role === 'host';
  for (const e of Net.ents.values()) if (e.remote && e._graceT > 0) e._graceT = Math.max(0, e._graceT - dt);
  if (P._netOut) {   // out: gun up for good, and the panel says why
    P._goingHome = true; P._graceT = 0;
    const txt = document.getElementById('homeText'), arrow = document.getElementById('homeArrow'), hud = document.getElementById('homeHud');
    if (txt && txt.textContent !== 'YOU’RE OUT · YOUR SIDE PLAYS ON') txt.textContent = 'YOU’RE OUT · YOUR SIDE PLAYS ON';
    if (arrow && arrow.style.display !== 'none') arrow.style.display = 'none';
    if (hud && hud.style.display !== 'block') hud.style.display = 'block';
  }
  Net.sendT -= dt;
  if (Net.sendT > 0) return;
  Net.sendT += NET_SEND_SEC[Net.role] || 0.05;
  if (Net.sendT < 0) Net.sendT = 0;
  const g = P._goingHome ? 2 : P._graceT > 0 ? 1 : 0;   // v1.332 (B.15): walking home, or in the grace
  if (!host) {
    netSend({ t: 's', p: [netR(P.pos.x), netR(P.pos.y), netR(P.pos.z)], y: netR(P.yaw), c: P.crouching ? 1 : 0, r: Game.scenario.playerRespawns || 0, g });
    return;
  }
  // the host: [id, x, y, z, yaw (as a camera's), crouch, g, lives] for himself, his friends and every kid
  const e = [[NET_HOST_ID, netR(P.pos.x), netR(P.pos.y), netR(P.pos.z), netR(P.yaw), P.crouching ? 1 : 0, g, Math.max(0, P.maxHits - P.hitsTaken)]];
  for (const [id, k] of Net.ents) {
    if (k.remote) {
      const T = k._netT || { x: k.pos.x, y: k.pos.y, z: k.pos.z, yaw: 0, c: 0, g: 0 };
      e.push([id, netR(T.x), netR(T.y), netR(T.z), netR(T.yaw), T.c, T.g, Math.max(0, k.lives | 0)]);
    } else {
      const out = k.health <= 0 || k.state === 'retreating';
      e.push([id, netR(k.pos.x), netR(k.pos.y), netR(k.pos.z), netR(k.yaw - Math.PI), netR((k.mesh.pose && k.mesh.pose.crouch) || 0),
        out ? 2 : k._graceT > 0 ? 1 : 0, typeof k.lives === 'number' ? Math.max(0, k.lives) : (k.health > 0 ? 1 : 0)]);
    }
  }
  netSend({ t: 'w', rt: netR(Game.scenario.roundTime || 0), e });
}
// A shot as it leaves the gun, sent once: yours (from fireBB), or on the host a kid's (spawnEnemyBB, `k`)
function netShot(bb, k) {
  if (Net.phase !== 'play') return;
  const m = { t: 'f', o: bb.pos.toArray().map(netR), v: bb.vel.toArray().map(netR), cd: bb.curveDir.toArray().map(netR),
    cs: netR(bb.curveStrength), co: netR(bb.curveOnsetDistance) };
  if (bb._streak) m.tr = 1;   // v1.474: the glow-stick tracer (yours, v1.468, or Mason's, v1.472) streaks in his game too
  if (Net.role === 'host') { m.id = k ? k.charId : NET_HOST_ID; netSend(m); }
  else if (!k) netSend(m);
}
// Someone else's shot, flying the same way here. On the host it can tag; on a guest only the host's copy counts.
function netSpawnShot(m, k) {
  const o = netVec(m.o), v = netVec(m.v), cd = netVec(m.cd);
  if (!o || !v || !cd || Game.mode !== 'scenario') return false;
  if (Math.hypot(o[0] - k.pos.x, o[2] - k.pos.z) > 4) return false;   // a shot from where he isn't
  if (k.remote && k._netT && k._netT.g === 2) return false;   // v1.332: walking home, his gun is up
  const bb = makeBB(new THREE.Vector3(...o), new THREE.Vector3(...v), 'enemy', k,
    { curveOnsetDistance: +m.co || 4, curveStrengthMax: 0 }, combatantTeam(k));
  bb.curveDir.set(...cd);
  bb.curveStrength = Math.max(0, Math.min(60, +m.cs || 0));
  // v1.474 (Michael: A, tracers online, 12 Nov): the streak on his shot, only to see here: no kid takes it as a sighting
  if (m.tr === 1) {
    addTracerStreak(bb, true);
    // v1.475 (Michael: A, kids read a friend's streak, 12 Nov): on the host, where the kids are run, a friend's streak is
    // a sighting as yours is (v1.468): a kid of the other side who sees it go by at night knows where that friend fired from
    if (Net.role === 'host' && k.remote) { bb._tracer = true; bb._tracerFrom = { x: k.pos.x, y: k.pos.y, z: k.pos.z }; bb._tracerBy = k; }
  }
  Game.scenario.bbs.push(bb);
  // v1.332 (backlog B.15, Michael: "I did not hear audio of my brother's shots"): heard from where he is, as a kid's shot
  playShot(o[0], o[2]);
  return true;
}
// The host's game: a BB from a friend's gun tagged `c` (the host, a kid or another friend). His game shows the hit.
function netTaggedBy(bb, c) {
  const shooter = bb.enemyRef, to = shooter && shooter.remote && shooter._netPid;
  if (Net.role !== 'host' || Net.phase !== 'play' || !to) return;
  const from = bb.spawnPos || bb.pos, at = c === Game.player ? Game.player.pos : c.pos;
  const lives = c === Game.player ? Math.max(0, Game.player.maxHits - Game.player.hitsTaken) : (typeof c.lives === 'number' ? Math.max(0, c.lives) : (c.health > 0 ? 1 : 0));
  netSend({ t: 'ht', id: c === Game.player ? NET_HOST_ID : c.charId, d: netR(Math.hypot(at.x - from.x, at.z - from.z)), l: lives }, to);
}
// The host's game tagged a friend's kid: a life gone and he walks back to his start, as you do (v1.221, v1.332)
function netTagRemote(bb, c) {
  if (c._graceT > 0 || (c._netT && c._netT.g > 0) || c.lives <= 0) return true;
  c.lives = Math.max(0, (c.lives | 0) - 1);
  if (bb.owner === 'player' && Game.scenario.stats) noteMatchTag(bb, c);
  if (bb.owner === 'player') showHitMarker(c);   // v1.321 (D.60)
  playHitOnEnemy();
  c.hitFlash = 0.6;
  const walks = !Net.coop || coopWalksHome();   // v1.381 (D.73): in co-op a tag sends him home only where the match says so
  if (walks) c._netResp = (c._netResp || 0) + 1;
  if (c.lives > 0) c._graceT = walks ? VIP_GRACE : 0;   // till his word that he is walking home comes back
  else c.health = 0;
  if (c._netT && walks) c._netT.g = 2;   // v1.332: no jump to his start; he walks there, gun up
  netSend({ t: 'tag', n: (c._netMax || Net.opts.lives) - c.lives, r: c._netResp || 0 }, c._netPid);
  netTaggedBy(bb, c);
  updateRosterHud();
  if (c.lives <= 0) { if (Net.coop) coopCheckOut(); else checkWinCondition(); }
  return true;
}
// Another player's kid (or, in a guest's game, any kid), moved to where his game says he is, posed as a kid who walks,
// crouches and holds his gun up, or gun up in the air when he is tagged or out
function netDriveRemote(e, dt) {
  const T = e._netT;
  if (!T) { e.mesh.group.visible = false; return; }
  e.mesh.group.visible = true;
  if (e.hitFlash > 0) e.hitFlash -= dt;
  const px = e.pos.x, pz = e.pos.z;
  const far = Math.hypot(T.x - e.pos.x, T.z - e.pos.z) > 2.5;   // a respawn: jump there
  if (far || !e._netSeen) e.pos.set(T.x, T.y, T.z);
  else { const a = Math.min(1, dt * 15); e.pos.x += (T.x - e.pos.x) * a; e.pos.y += (T.y - e.pos.y) * a; e.pos.z += (T.z - e.pos.z) * a; }
  e._netSeen = true;
  const want = T.yaw + Math.PI;   // the camera looks down -z, a kid's face is +z
  const d = Math.atan2(Math.sin(want - e.yaw), Math.cos(want - e.yaw));
  e.yaw = Math.atan2(Math.sin(e.yaw + d * Math.min(1, dt * 15)), Math.cos(e.yaw + d * Math.min(1, dt * 15)));
  e.mesh.group.position.set(e.pos.x, e.pos.y, e.pos.z);
  e.mesh.group.rotation.set(0, e.yaw, 0);
  e._netCrouch = (e._netCrouch || 0) + ((T.c || 0) - (e._netCrouch || 0)) * Math.min(1, dt * 10);
  if (e.mesh.pose) setKidCrouch(e.mesh, e._netCrouch);
  const fdx = far ? 0 : e.pos.x - px, fdz = far ? 0 : e.pos.z - pz, moved = Math.hypot(fdx, fdz);
  e._animSpeed = moved / Math.max(dt, 1e-3);
  e._footstepDist = (e._footstepDist || 0) + moved;
  if (e._footstepDist >= 0.6) { e._footstepDist = 0; playFootstep(e.pos.x, e.pos.z); }
  const cy = Math.cos(e.yaw), sy = Math.sin(e.yaw), vx = fdx / Math.max(dt, 1e-3), vz = fdz / Math.max(dt, 1e-3);
  const ease = Math.min(1, dt * 8);
  e._gaitVF = (e._gaitVF || 0) + ((vx * sy + vz * cy) - (e._gaitVF || 0)) * ease;
  e._gaitVS = (e._gaitVS || 0) + ((vx * cy - vz * sy) - (e._gaitVS || 0)) * ease;
  e._walkInt = (e._walkInt || 0) + (Math.min(1, e._animSpeed / 3) - (e._walkInt || 0)) * Math.min(1, dt * 6);
  const gaitV = Math.hypot(e._gaitVF, e._gaitVS);
  if (gaitV > 0.05) e._walkPhase = (e._walkPhase || 0) + 2 * Math.PI * kidGaitCadence(gaitV, e.mesh.scaleXZ || 1) * dt;
  // v1.332 (B.15): walking home after a tag, his gun is up in the air, as a tagged kid's
  e._hitRaise = T.g === 2 ? Math.min(1, (e._hitRaise || 0) + dt * 4) : 0;
  if (e._hitRaise > 0) setKidHitPose(e.mesh, e._hitRaise);
  else setKidGunHold(e.mesh, e.weapon, 1, 0);
  setKidWalk(e.mesh, e._walkPhase || 0, e._walkInt, e._gaitVF, e._gaitVS);
  const torso = e.mesh.parts && e.mesh.parts.torso;
  if (torso) {
    if (e.hitFlash > 0) { torso.material.emissive = new THREE.Color(1, 0, 0); torso.material.emissiveIntensity = e.hitFlash / 0.6; }
    else torso.material.emissiveIntensity = 0;
  }
}
// From endScenario: the host tells everyone how it ended (Blue's result: each guest's game reads it for his side); a
// guest who leaves (F) tells the host, whose game hands his spot to his kid
function netEnded(outcome) {
  if (Net.coop && Net.phase === 'coop') return;   // v1.380 (D.73): your own match with a friend at home; co-op goes on
  if (Net.phase === 'play' || Net.phase === 'begin') {
    if (Net.role === 'host') netSend({ t: 'end', o: outcome });
    else netSend({ t: 'end', o: 'forfeit' });
  }
  if (Net.coop) { coopMatchOver(); return; }   // v1.381 (D.73): back to hanging out
  Net.phase = 'over';
  netHud('');
}
function netRestoreBag() { if (Net.bagSaved != null) { Game.persist.bag = Net.bagSaved; Net.bagSaved = null; } netReturnGun(); }   // v1.545: and your own gun
function netResultCard(outcome) {
  const mySide = (Net.roster && Net.roster.find(r => r.id === Net.me) || { side: 'A' }).side;
  const others = (Net.roster || []).filter(r => r.human && r.side !== mySide).map(r => r.name);
  const who = others.length === 1 ? others[0] : NET_SIDE_NAMES[mySide === 'A' ? 'B' : 'A'];
  document.getElementById('flavorText').textContent = outcome === 'win' ? `You beat ${who}.`
    : outcome === 'forfeit' ? `You left the match.` : `${who} got you this time.`;
  document.getElementById('rewardText').textContent = 'Online match: nothing on the line.';
  document.getElementById('reloadNote').textContent = '';
  for (const id of ['navPrevBtn', 'navNextBtn']) document.getElementById(id).disabled = true;
  // v1.366 (D.67): REMATCH takes the room back to the board, everyone still in it, for the host to start again
  const again = document.getElementById('navAgainBtn');
  if (again.dataset.netLabel == null) again.dataset.netLabel = again.textContent;
  const stays = outcome !== 'forfeit' && Net.active;
  again.textContent = !stays ? 'REMATCH' : Net.role === 'host' ? 'REMATCH' : 'REMATCH: THE HOST’S CALL';
  again.disabled = !(stays && Net.role === 'host');
}
// The result card's REMATCH (98-boot): the host takes everyone back to the room
function netRematch() {
  if (Net.role !== 'host' || Net.phase !== 'over') return;
  netSendOthers({ t: 'room' });
  netBackToRoom();
}
function netBackToRoom() {
  document.getElementById('resultScreen').classList.remove('active');
  cleanupScenarioScene();
  enterBedroom();
  Net.phase = 'lobby';
  netResetMatch();
  netHud('');
  openPickupBoard();
  openNetPanel();
  if (Net.role === 'host') { Net.people = Net.people.filter(p => !p.gone); netRoomChanged(false); }
}
// The link to the host closed (a guest), or the room is given up. In the room the board says so; in a match it ends
// (nothing paid, your bag put back) and you go home.
function netLost() {
  const phase = Net.phase, mode = Game.mode;
  if (phase === 'coop') { const had = Coop.other && Coop.other.name; netClose(); if (had) coopHostLeft(had); else { Net.error = 'net'; renderCoopPanel(); } return; }   // v1.380 (D.73)
  if (phase === 'lobby') { netClose(); Net.error = 'net'; renderNetPanel(); return; }
  if (phase === 'over' || phase === 'idle') {
    netClose();
    const again = document.getElementById('navAgainBtn');
    if (mode === 'result' && again) again.disabled = true;
    return;
  }
  Net.phase = 'over';
  if (mode === 'scenario') {
    endScenario('forfeit');
    document.getElementById('resultScreen').classList.remove('active');
  } else if (mode === 'scenario_intro') {
    document.getElementById('scenarioIntro').style.display = 'none';
  }
  netClose();
  if (mode === 'scenario' || mode === 'scenario_intro') {
    cleanupScenarioScene();
    enterBedroom();
  }
  showModal('The host left', 'The connection to the host closed, so the match is over. Nothing was lost.');
}
// =====================================================================
// v1.370 (backlog D.10's push-to-talk, card fable/d2-online-teams step 2; Michael, D.10 A on 3 Oct: "a push to talk
// mechanism to compliment" the walkie, for online play, and A on 21 Oct: "push-to-talk on the walkie for the people
// playing"): THE WALKIE ONLINE. Hold T (R3 on a pad, a click of the right stick held) and your voice goes to the people
// on your side, and only them, through the walkie's sound: the talk button's click, then the voice thin and crackly.
// The browser asks for the microphone the first time you hold it in a match, never before; once it says yes the mic
// stays open, silent, till you leave the room, and is live only while the key is held. Each person's game calls each
// of his side's people straight (WebRTC audio over PeerJS, as the match's own link); the host tells each of them who
// those are, so nobody on the other side is ever called or heard. "Walkie online" in the settings mutes them
// and keeps yours shut. The kids' callouts stay as they were.
const NET_TALK_KEY = 'KeyT';
const NetVoice = {
  mic: null, asking: false, denied: false, held: false, talking: false,
  mates: {},            // the people on your side: { charId: walkie link }, from the host
  heard: new Map(),     // the calls coming in, by link: { stream, el, src, gain }
  speaking: new Set(),  // who on your side is talking now, by charId
  getMic: () => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }),   // the tests swap it
};
function netVoiceLinks() { return Object.values(NetVoice.mates); }
function netVoiceOk(pid) { return Net.active && (Net.phase === 'begin' || Net.phase === 'play') && netVoiceLinks().includes(pid); }
// Your calls out: one to each of your side's people while the mic is open and the walkie not muted
function netVoiceLink() {
  if (!Net.tx || !Net.tx.voice) return;
  const on = NetVoice.mic && Settings.voiceChat && (Net.phase === 'begin' || Net.phase === 'play');
  try { Net.tx.voice(on ? NetVoice.mic : null, on ? netVoiceLinks() : []); } catch (e) {}
}
function netMicTracks() { return (NetVoice.mic && NetVoice.mic.getAudioTracks) ? NetVoice.mic.getAudioTracks() : []; }
// A teammate's voice: the walkie's band (thin, no boom, no hiss up top), a little grit, and as loud as a voice in the ear
function netVoiceIn(pid, stream) {
  const old = NetVoice.heard.get(pid);
  if (old) { NetVoice.heard.delete(pid); try { old.src && old.src.disconnect(); } catch (e) {} if (old.el) { old.el.srcObject = null; } }
  if (!stream || !netVoiceOk(pid)) return;
  const v = { stream, el: null, src: null, gain: null };
  try { const el = new Audio(); el.muted = true; el.srcObject = stream; const pr = el.play(); if (pr && pr.catch) pr.catch(() => {}); v.el = el; } catch (e) {}   // Chrome only feeds a call's sound to Web Audio while an element plays it
  try {
    initAudio();
    const ctx = Game.audio && Game.audio.ctx;
    if (ctx) {
      const src = ctx.createMediaStreamSource(stream), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), sh = ctx.createWaveShaper(), g = ctx.createGain();
      hp.type = 'highpass'; hp.frequency.value = 450; hp.Q.value = 0.7;
      lp.type = 'lowpass'; lp.frequency.value = 2600; lp.Q.value = 0.9;
      const curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) { const x = i / 127.5 - 1; curve[i] = Math.tanh(2.2 * x) / Math.tanh(2.2); }
      sh.curve = curve;
      g.gain.value = Settings.voiceChat ? 1.4 : 0;
      src.connect(hp).connect(lp).connect(sh).connect(g).connect(ctx.destination);
      v.src = src; v.gain = g;
    }
  } catch (e) {}
  NetVoice.heard.set(pid, v);
}
// The mute in the settings, as it changes
function netVoiceApply() {
  for (const v of NetVoice.heard.values()) if (v.gain) v.gain.gain.value = Settings.voiceChat ? 1.4 : 0;
  if (!Settings.voiceChat && NetVoice.talking) netTalkStop();
  if (Net.active) netVoiceLink();
}
// A friend on your side left the match: his calls end
function netVoiceGone(id) {
  const link = NetVoice.mates[id];
  if (!link) return;
  delete NetVoice.mates[id];
  NetVoice.speaking.delete(id);
  netVoiceIn(link, null);
  netVoiceLink();
}
// The end of a match (the calls) or of the room (and the mic)
function netVoiceStop(all) {
  if (NetVoice.talking) { NetVoice.talking = false; for (const t of netMicTracks()) t.enabled = false; }
  NetVoice.held = false;
  for (const pid of [...NetVoice.heard.keys()]) netVoiceIn(pid, null);
  NetVoice.mates = {};
  NetVoice.speaking.clear();
  if (Net.tx && Net.tx.voice) { try { Net.tx.voice(null, []); } catch (e) {} }
  if (all && NetVoice.mic) { for (const t of netMicTracks()) { try { t.stop(); } catch (e) {} } NetVoice.mic = null; }
  if (all) NetVoice.denied = false;
  netTalkHud();
}
// The walkie's talk button: a click going down, a lower one letting go
function netWalkieClick(down) {
  try {
    const ctx = Game.audio && Game.audio.ctx;
    if (!ctx) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(down ? 1400 : 900, t);
    g.gain.setValueAtTime(0.05 * Settings.effects, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    o.connect(g).connect(sfxOut()); o.start(t); o.stop(t + 0.07);
  } catch (e) {}
}
// Once a step: the key (or R3) held or let go
function netTalkPoll() {
  const held = !!(Game.keys[NET_TALK_KEY] || Pad.talk) && Game.mode === 'scenario' && !Game.paused && Net.phase === 'play';
  if (held === NetVoice.held) return;
  NetVoice.held = held;
  if (held) netTalkStart(); else netTalkStop();
}
function netTalkStart() {
  if (!Settings.voiceChat || !netVoiceLinks().length || NetVoice.talking) return;
  if (!NetVoice.mic) { netMicAsk(); return; }
  NetVoice.talking = true;
  for (const t of netMicTracks()) t.enabled = true;
  netWalkieClick(true);
  netPttSend(true);
  netTalkHud();
}
function netTalkStop() {
  if (!NetVoice.talking) return;
  NetVoice.talking = false;
  for (const t of netMicTracks()) t.enabled = false;
  netWalkieClick(false);
  netPttSend(false);
  netTalkHud();
}
// The first hold: the browser asks; a yes opens the mic shut, and talks at once if the key is still held
function netMicAsk() {
  if (NetVoice.asking || NetVoice.denied) return;
  NetVoice.asking = true;
  let p;
  try { p = NetVoice.getMic(); } catch (e) { p = Promise.reject(e); }
  Promise.resolve(p).then(stream => {
    NetVoice.asking = false;
    if (!Net.active || !stream) { if (stream && stream.getTracks) stream.getTracks().forEach(t => t.stop()); return; }
    NetVoice.mic = stream;
    for (const t of netMicTracks()) t.enabled = false;
    netVoiceLink();
    if (NetVoice.held) netTalkStart();
  }, () => { NetVoice.asking = false; NetVoice.denied = true; netTalkHud(); });
}
// Your side hears that you keyed the walkie (the host passes a guest's on to the rest of his side)
function netPttSend(on) {
  const v = on ? 1 : 0;
  if (Net.role === 'guest') { netSend({ t: 'ptt', on: v }); return; }
  for (const p of netOnSide('A')) if (p.pid) netSend({ t: 'ptt', id: NET_HOST_ID, on: v }, p.pid);
}
function netHeard(id, on) {
  if (on === NetVoice.speaking.has(id)) return;
  if (on) NetVoice.speaking.add(id); else NetVoice.speaking.delete(id);
  if (Settings.voiceChat) netWalkieClick(on);
  netTalkHud();
}
// Bottom left in a match with people on your side: the key to hold, you talking, or who is
function netTalkHud() {
  const el = document.getElementById('netTalkHud');
  if (!el) return;
  const show = Net.active && Net.phase === 'play' && Game.mode === 'scenario' && netVoiceLinks().length > 0;
  let html = '', on = false;
  if (show) {
    const key = Pad.active ? '<kbd>R3</kbd>' : '<kbd>T</kbd>';
    const names = [...NetVoice.speaking].map(id => (Net.roster.find(r => r.id === id) || { name: 'Friend' }).name);
    if (!Settings.voiceChat) html = '📻 Walkie muted · settings';
    else if (NetVoice.talking) { html = '📻 TALKING TO YOUR SIDE'; on = true; }
    else if (names.length) { html = `📻 ${names.join(', ')}`; on = true; }
    else if (NetVoice.denied) html = '📻 No mic: the browser said no';
    else if (NetVoice.asking) html = '📻 Allow the mic to talk…';
    else html = `📻 hold ${key} to talk to your side`;
  }
  if (el.innerHTML !== html) el.innerHTML = html;
  el.classList.toggle('on', on);
  const disp = html ? 'block' : 'none';
  if (el.style.display !== disp) el.style.display = disp;
}
