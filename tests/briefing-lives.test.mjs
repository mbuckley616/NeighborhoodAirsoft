// v1.182 (critic, 9 Oct): four team briefings promised everyone lives or respawns ("everyone's got five lives",
// "both teams respawning") while the player has one life in each (`playerLives: 1`). Checked over every scenario:
// a one-life briefing never says everyone gets lives or respawns, and any "N lives for every kid but you" names the
// lives the kids really get (`setupEntryLives`). The four fixed matches are opened to read their intro cards.
import { boot, check } from './lib/game.mjs';
const g = await boot(); const { page } = g;
await g.bedroom();

const scan = await page.evaluate(() => {
  const words = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
  const promises = [], wrongCount = [];
  let read = 0;
  for (const [id, sc] of Object.entries(SCENARIOS)) {
    if (!sc.desc) continue;
    read++;
    const one = (sc.playerLives ?? 1) === 1;
    if (one && /everyone(?:'s| has)? got \w+ lives|everyone respawn|both teams respawn|everyone(?:'s| is)? respawning/i.test(sc.desc)) promises.push(id);
    // v1.509 (D.104): "N lives for every kid, you too": the kids' lives, and yours (livesTeamBattleLives)
    const m = sc.desc.match(/\b(\w+) lives for every kid, you too/i);
    if (m) {
      const n = words[m[1].toLowerCase()] ?? Number(m[1]);
      const kids = (sc.enemySetup || []).filter(e => typeof e.lives !== 'number').map(e => setupEntryLives(sc, e));
      const you = livesTeamBattle(id) ? livesTeamBattleLives(id) : 0;
      if (!kids.length || kids.some(k => k !== n) || you !== n) wrongCount.push({ id, said: n, kids, you });
    }
    if (/every kid but you/i.test(sc.desc)) wrongCount.push({ id, said: 'every kid but you' });
  }
  return { read, promises, wrongCount };
});
console.log('   briefings read:', scan.read, 'promising lives to everyone:', JSON.stringify(scan.promises),
  'wrong count:', JSON.stringify(scan.wrongCount));
check('no one-life briefing promises everyone lives or respawns', scan.promises.length === 0, scan.promises);
check('every "N lives for every kid, you too" names the kids\' real lives and yours, and none says "but you" (v1.509)', scan.wrongCount.length === 0, scan.wrongCount);

// v1.407 (D.57 step 4): Winnmark's finale, Seth Picks Teams, gives you three lives too, and its card says so
await g.scenario('winnmark_night_team_2v2');
const spt = await page.evaluate(() => ({ desc: document.getElementById('introDesc').textContent, playerLives: SCENARIOS.winnmark_night_team_2v2.playerLives }));
check('Seth Picks Teams: three lives for you, and the card says three lives for every kid, you too', spt.playerLives === 3 && /three lives for every kid, you too/i.test(spt.desc), spt);
// v1.509 (D.104, audit 1, Michael: A): in these team battles you now have the kids' lives, and the card says so
for (const [id, lives] of [['hollow_2v4_night', 5], ['hollow_skirmish_3v3', 5], ['bunratty_night_team_2v2', 3]]) {
  await g.scenario(id);
  const card = await page.evaluate(id => ({ desc: document.getElementById('introDesc').textContent, you: livesTeamBattleLives(id), lives: livesTeamBattle(id) }), id);
  check(`${id} gives you the kids' ${lives} lives`, card.lives && card.you === lives, card);
  const word = ['', 'one', 'two', 'three', 'four', 'five'][lives];
  console.log(`   ${id}: ${card.desc.slice(0, 140)}…`);
  check(`${id}'s card says ${word} lives for every kid, you too`, new RegExp(`${word} lives for every kid, you too`, 'i').test(card.desc), card.desc);
  check(`${id}'s card no longer promises everyone respawns`, !/everyone(?:'s got| respawn)|both teams respawn/i.test(card.desc), card.desc);
}

// v1.509 (D.104): the rule, scripted, in a team battle with 3 lives. A life is your whole hit pool: one hit bare, and
// armor's bonus hits on top; the hit that empties it walks you home with the pool full; the last life's loses the round.
const ID = 'winnmark_team_3v3';
const hit = (n = 1) => page.evaluate(n => {
  for (let i = 0; i < n; i++) applyBBHit({ canDamage: true, team: 'enemy', owner: 'enemy' }, Game.player);
  const P = Game.player, st = Game.scenario.playerStart, home = !!P._goingHome;
  if (home) { P.pos.copy(Game.scenario.playerHome || st.pos); playerWalkHomeStep(0); }   // v1.514: your base where there is one
  return { mode: Game.mode, home, lives: P.livesLeft, hits: P.hitsTaken, max: P.maxHits, grace: +P._graceT.toFixed(2),
    label: document.getElementById('healthLabel').textContent, respawns: Game.scenario.playerRespawns || 0, ...livesShown() };
}, n);
// v1.539 (D.118): your lives show once, as the pips on your card in the party panel; the hits panel no longer counts them
await page.evaluate(() => { window.livesShown = () => { updatePartyHud(); const h = document.getElementById('healthHud'), you = document.querySelector('#partyHud .pt-kid');
  return { pips: you ? you.querySelectorAll('.r-pip:not(.empty)').length : -1, hitsPanel: getComputedStyle(h).display !== 'none' }; }; });
const away = () => page.evaluate(() => { Game.player.pos.x += 6; Game.player.pos.z += 2; });
const brief = await page.evaluate(ID => { const b = getScenarioBriefing(ID); return { teamLives: b.teamLives, html: renderBriefingRosterHTML(b, {}) }; }, ID);
check('the briefing gives you ♥ 3, back to base', brief.teamLives === 3 && /♥ 3, back to base/.test(brief.html), brief.teamLives);
await g.scenario(ID);
await g.spin(10);
const h0 = await page.evaluate(() => ({ lives: Game.player.livesLeft, max: Game.player.maxHits, label: document.getElementById('healthLabel').textContent, ...livesShown() }));
check('bare, you start with 3 lives of one hit each, shown once: 3 pips on your party card, no hits panel, no "♥ 3 lives" (v1.539)', h0.lives === 3 && h0.max === 1 && h0.pips === 3 && !h0.hitsPanel && !/♥/.test(h0.label), h0);
await away();
const h1 = await hit();
check('a tag costs a life and walks you home with the pool full, 3 s of cover once there', h1.mode === 'scenario' && h1.home && h1.lives === 2 && h1.hits === 0 && h1.grace === 3 && h1.respawns === 1 && h1.pips === 2 && !h1.hitsPanel, h1);
const h2 = await hit(4);
check('the rest of a burst lands in the cover', h2.lives === 2 && h2.hits === 0 && h2.mode === 'scenario', h2);
await g.spin(185); await away();
const h3 = await hit();
check('a second tag, a second life', h3.lives === 1 && h3.mode === 'scenario' && h3.pips === 1, h3);
await g.spin(185);
await hit();
await g.spin(60);
check('the third tag is your last: the round is lost', (await page.evaluate(() => Game.mode)) === 'result');
// in armor (a plate carrier's bonus hits), a life takes 1 + bonus hits before you walk home
await page.evaluate(() => { window.__realArmor = getArmorBonusHits; getArmorBonusHits = () => 2; });
await g.scenario(ID);
await g.spin(10);
await away();
const a1 = await hit(2);
check('in armor (+2), two hits leave you standing on the same life', a1.max === 3 && a1.hits === 2 && a1.lives === 3 && !a1.home && a1.pips === 3 && a1.hitsPanel && a1.label === 'Hits this life', a1);
const a2 = await hit();
check('the third empties the pool: a life gone, home with all three hits back', a2.home && a2.lives === 2 && a2.hits === 0 && a2.max === 3 && a2.pips === 2, a2);
await page.evaluate(() => { getArmorBonusHits = window.__realArmor || getArmorBonusHits; });
// a one-life match keeps one tag, you're out (a 1v1 callout)
await g.scenario('lot_1v1_marcus');
await g.spin(10);
const o = await page.evaluate(() => ({ lives: Game.player.livesLeft, team: livesTeamBattle('lot_1v1_marcus') }));
check('out is out: a 1v1 has no lives for you', !o.team && !o.lives, o);

// v1.510 (D.107, audit 3, Michael: B): the party panel. Your side's faces along the bottom-right corner with pips, the
// other side a strip ("Seth's crew: 3 left") over each of their kids and his distance; nothing of yours in the strip.
const party = async () => page.evaluate(() => {
  stepGame(1 / 60);
  const box = document.getElementById('partyHud'), strip = document.getElementById('rosterList');
  const cards = [...box.querySelectorAll('.pt-kid')].map(c => {
    const cv = c.querySelector('canvas'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let ink = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 0xf3) + Math.abs(d[i + 1] - 0xee) + Math.abs(d[i + 2] - 0xdd) > 60) ink++;
    return { name: c.querySelector('.pt-name').textContent, pips: c.querySelectorAll('.r-pip:not(.empty)').length, state: c.querySelector('.pt-state').textContent,
      down: c.classList.contains('down'), ink: +(ink / (cv.width * cv.height)).toFixed(2) };
  });
  const S = Game.scenario, mates = S.enemies.filter(e => e.team === 'player'), foes = S.enemies.filter(e => e.team !== 'player');
  const r = id => { const b = document.getElementById(id).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
  const over = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const pb = r('partyHud');
  return { shown: getComputedStyle(box).display, cards, mates: mates.map(e => e.name), head: strip.querySelector('.r-side-name')?.textContent,
    rows: [...strip.querySelectorAll('.roster-row')].map(x => x.querySelector('.r-name').textContent + ' ' + x.querySelector('.r-dist').textContent),
    foes: foes.map(e => e.name), overlaps: ['ammoHud', 'healthHud', 'rosterHud', 'loadoutHud', 'stanceHud'].filter(id => { const el = document.getElementById(id); return getComputedStyle(el).display !== 'none' && over(pb, r(id)); }) };
});
await g.scenario('winnmark_team_3v3');
await g.spin(10);
const p0 = await party();
console.log('   party', JSON.stringify(p0));
check('the party panel shows you and each kid on your side, each with a face drawn', p0.shown === 'flex' && p0.cards.length === p0.mates.length + 1 && p0.cards[0].name === 'You' && p0.cards.every(c => c.ink > 0.15), p0.cards);
check('you and your crew carry your lives as pips (3 each)', p0.cards.every(c => c.pips === 3), p0.cards.map(c => c.pips));
check('the strip is their side ("Their side: 3 left": Seth is with you here), their kids with distances, none of yours', /^Their side: 3 left$/.test(p0.head) && p0.rows.length === p0.foes.length && p0.rows.every(t => /\d(\.\d)?m$/.test(t)) && !p0.mates.some(n => p0.rows.some(t => t.startsWith(n + ' '))), { head: p0.head, rows: p0.rows });
check('the party panel overlaps no other panel', p0.overlaps.length === 0, p0.overlaps);
await page.evaluate(() => { Game.player.pos.x += 6; applyBBHit({ canDamage: true, team: 'enemy', owner: 'enemy' }, Game.player);
  const m = Game.scenario.enemies.find(e => e.team === 'player'); m._graceT = 0; eliminateEnemy(m); });
const p1 = await party();
check('tagged, your card and the tagged kid\'s say "walking back", greyed, a pip gone', p1.cards[0].state === 'walking back' && p1.cards[0].down && p1.cards[0].pips === 2 && p1.cards[1].state === 'walking back' && p1.cards[1].pips === 2, p1.cards.slice(0, 2));
for (const [w, h] of [[1024, 576], [1280, 720]]) {
  await page.setViewportSize({ width: w, height: h });
  await g.scenario('hollow_big_battle');
  await g.spin(10);
  const big = await party();
  check(`the biggest battle at ${w}×${h}: ${big.cards.length} cards, overlapping no other panel`, big.cards.length === big.mates.length + 1 && big.overlaps.length === 0, big.overlaps);
}
await page.evaluate(() => { Game.mode = 'result'; enterBedroom(); });
await g.spin(5);
check('back in the bedroom the party panel is gone', await page.evaluate(() => getComputedStyle(document.getElementById('partyHud')).display === 'none'));

// v1.514 (D.104, the walk to real bases): where the match has its bases (D.105), a tagged kid walks back to his side's
// base, where its marker stands, and you to yours; a match whose attackers go elsewhere (the Hollow's south fort, B.13)
// keeps that, and a match with no bases placed keeps the walk to the start.
const walkBack = (id, team) => page.evaluate(([id, team]) => {
  const base = baseOfSide(id, team), P = Game.player;
  P._graceT = 1e9;   // nothing tags you while the kid walks
  const kid = Game.scenario.enemies.find(e => (e.team || 'enemy') === team && e.health > 0 && !e.vip);
  const from = { x: kid.pos.x, z: kid.pos.z };
  kid._graceT = 0; eliminateEnemy(kid);
  const going = kid.state === 'retreating';
  let f = 0;
  for (; f < 60 * 90 && kid.state === 'retreating' && Game.mode === 'scenario'; f++) stepGame(1 / 60);
  return { kid: kid.name, going, back: kid.state !== 'retreating', s: +(f / 60).toFixed(1),
    fromBase: +Math.hypot(from.x - base.x, from.z - base.z).toFixed(1),
    atBase: +Math.hypot(kid.pos.x - base.x, kid.pos.z - base.z).toFixed(2),
    atStart: +Math.hypot(kid.pos.x - kid._spawnPos.x, kid.pos.z - kid._spawnPos.z).toFixed(2) };
}, [id, team]);
for (const [id, team] of [['bunratty_team_2v1', 'enemy'], ['lot_team_3v3', 'enemy'], ['hollow_skirmish_3v3', 'player']]) {
  await g.scenario(id);
  await g.spin(30);
  const w = await walkBack(id, team);
  console.log(`   ${id} (${team}):`, JSON.stringify(w));
  check(`${id}: a tagged kid of the ${team === 'player' ? 'your' : 'other'} side walks back to his side's base (within 3 m of its centre)`, w.going && w.back && w.atBase <= 3, w);
}
await g.scenario('bunratty_team_2v1');
const you = await page.evaluate(() => {
  const P = Game.player, base = baseOfSide('bunratty_team_2v1', 'player'), st = Game.scenario.playerStart;
  P.pos.x = base.x + 12; P.pos.z = base.z + 1;
  applyBBHit({ canDamage: true, team: 'enemy', owner: 'enemy' }, P);
  playerWalkHomeStep(0);
  const text = document.getElementById('homeText').textContent;
  P.pos.set(st.pos.x, P.pos.y, st.pos.z);   // at your start, short of the base unless it is within reach
  stepGame(1 / 60);
  const atStart = { going: !!P._goingHome, d: +Math.hypot(st.pos.x - base.x, st.pos.z - base.z).toFixed(2) };
  P.pos.set(base.x, P.pos.y, base.z); stepGame(1 / 60);
  return { home: [Game.scenario.playerHome.x, Game.scenario.playerHome.z], base, text, atStart, backAtBase: !P._goingHome && P._graceT > 2.9 };
});
console.log('   you, Bunratty 2v1:', JSON.stringify(you));
check('tagged, you walk to your side\'s base ("BACK TO YOUR BASE · N m") and are back once there',
  you.home[0] === you.base.x && you.home[1] === you.base.z && /^BACK TO YOUR BASE · \d+ m$/.test(you.text) && you.backAtBase && (you.atStart.d > 2 ? you.atStart.going : true), you);
await g.scenario('hollow_defend_south_fort');
const hdf = await page.evaluate(() => {
  const a = Game.scenario.enemies.filter(e => (e.team || 'enemy') === 'enemy'), c = Scenes.scenarios.hollow_defend_south_fort.placements.cluster_north.pos;
  const b = scenarioBases('hollow_defend_south_fort').enemy;
  return { far: Math.max(...a.map(e => Math.hypot(e._respawnPos.x - c.x, e._respawnPos.z - c.z))).toFixed(1), base: +Math.hypot(b.x - c.x, b.z - c.z).toFixed(1) };
});
// v1.523: their marker moved from the bank to the north fort, where they come back (it had stood where they open)
check('the Hollow\'s south fort: tagged attackers still run to the north fort (B.13), where their marker now stands', +hdf.far < 4 && hdf.base < 4, hdf);
// v1.518: every Lives match has its bases now (D.105); a pickup free-for-all, with lives and no sides, has none
await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('forfeit'); enterBedroom(); }); await g.spin(2);
await page.evaluate(() => buildPickupScenario({ map: 'bunratty', mode: 'ffa', ways: 4, tod: 'day', lives: 3, clock: 0 }));
await g.scenario('pickup_game');
const nc = await page.evaluate(() => ({ home: Game.scenario.playerHome, bases: scenarioBases('pickup_game'),
  kids: Game.scenario.enemies.filter(e => e._respawnPos).length }));
check('a match with no bases (a pickup free-for-all) keeps the walk to your start and the kids\' own starts', nc.home === null && nc.bases === null && nc.kids === 0, nc);

// v1.525 (D.104, its last piece): the map card's lives line. Every Lives match says "back to base", an Out-is-out one its
// lives; in armor the card says how many hits a life is (or the whole pool, out is out)
const cards = await page.evaluate(() => {
  const meta = id => { const m = renderScenarioCard(id, 1, false, []).match(/sc-card-meta">([\s\S]*?)<\/div>/); return m ? m[1].replace(/<[^>]+>/g, '') : ''; };
  const ids = Object.keys(SCENARIOS).filter(id => !SCENARIOS[id].pickup);
  const team = ids.filter(id => livesTeamBattle(id) && livesTeamBattleLives(id) > 1);
  const wrongTeam = team.filter(id => !meta(id).includes('♥ ' + livesTeamBattleLives(id) + ', back to base'));
  const vip = ids.filter(id => SCENARIOS[id].vip || SCENARIOS[id].ctf).filter(id => !/♥ ∞, back to base/.test(meta(id)));
  const out = ['lot_1v1_marcus', 'winnmark_seth_house', 'winnmark_ffa'].map(meta);
  const bare = { team: meta('winnmark_team_3v3'), last: meta('last_saturday') };
  const real = getArmorBonusHits; getArmorBonusHits = () => 2;
  const armor = { team: meta('winnmark_team_3v3'), out: meta('lot_1v1_marcus') };
  getArmorBonusHits = real;
  return { team: team.length, wrongTeam, vip, out, bare, armor };
});
check('every team battle\'s card says its lives, "♥ N, back to base" (was "♥ 1 life" since v1.509)', cards.team >= 40 && cards.wrongTeam.length === 0, cards);
check('VIP and capture the flag say "♥ ∞, back to base"; The Last Saturday "♥ 3, back to base"', cards.vip.length === 0 && /♥ 3, back to base$/.test(cards.bare.last), cards);
check('an Out-is-out card keeps "♥ 1 life"', cards.out.every(t => /♥ 1 life$/.test(t)), cards.out);
check('in armor (+2) the card says each life is 3 hits, and a 1v1\'s life 3 hits in all', /♥ 3, back to base \(3 hits a life with armor\)$/.test(cards.armor.team) && /♥ 1 life \(3 hits with armor\)$/.test(cards.armor.out), cards.armor);

check('no page errors', g.errs.length === 0, g.errs);
await g.close();
