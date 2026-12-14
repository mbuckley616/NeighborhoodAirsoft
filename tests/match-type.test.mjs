// v1.393 (D.57 step 1, Michael: all of docs/crew_ladder.md, 22 Oct): your crew plays every match unless the match says
// why not. Every ladder match but the two tutorials has one of the types (CREW, 1V1 CALLOUT, FREE-FOR-ALL, CLUTCH, NO
// CREW YET, and SNUCK OUT for Bunratty's night lane), shown as a chip on its map card and a line on its briefing. The
// solo matches with no reason take the crew from their `crewPosts`, with the street making their side at least as many
// as yours; in a CLUTCH match your crew stands out on the sideline from the first frame and you hold alone.
// v1.524 (D.106, audit 2 of 7, Michael: A, 4 Dec): three kinds only. CREW (with NO CREW YET, Winnmark before Eric joins),
// CALLOUT and EVERYBODY FOR THEMSELVES; CLUTCH's two defends are crew matches, SNUCK OUT a callout, and Winnmark's solo
// matches are callouts once you have a crew. Each card shows the faces of who is coming, or your crew greyed on the curb.
import { boot, check } from './lib/game.mjs';
const g = await boot(); const { page } = g;
await g.bedroom();
await g.spin(3);

const all = await page.evaluate(() => {
  const ids = ZONE_LADDER.flatMap(z => PIN_SCENARIO_GROUPS[z.key]);
  Game.persist.crew = ['eric', 'sean', 'nick'];
  const rows = ids.map(id => { const b = getScenarioBriefing(id); return { id, type: b.matchType, line: b.matchTypeLine, tut: !!SCENARIOS[id].tutorial }; });
  Game.persist.crew = [];
  return rows;
});
const untyped = all.filter(r => !r.tut && (!r.type || !r.line));
check(`every one of the ${all.length} ladder matches but the tutorials has a type and a line`, untyped.length === 0 && all.filter(r => r.tut).every(r => !r.type), untyped);
const n = t => all.filter(r => r.type === t).length;
const counts = { crew: n('crew'), callout: n('callout'), ffa: n('ffa'), nocrew: n('nocrew'), other: all.filter(r => r.type && !['crew', 'callout', 'ffa', 'nocrew'].includes(r.type)).length };
// (Winnmark's four team matches with Seth are CREW on a replay with your crew in, NO CREW YET before)
check('three kinds, with Eric, Sean and Nick in: 50 crew (the two old CLUTCH defends and, v1.526, Winnmark\'s three holds among them), 19 callouts (Winnmark\'s 7 solos and the night lane among them), 7 everybody for themselves, no other kind',
  counts.crew === 50 && counts.callout === 19 && counts.ffa === 7 && counts.nocrew === 0 && counts.other === 0, counts);
const fresh = await page.evaluate(() => { Game.persist.crew = []; return ZONE_LADDER.flatMap(z => PIN_SCENARIO_GROUPS[z.key]).filter(id => matchType(id) === 'nocrew').map(id => [id, matchTypeLine(id), findScenarioListContext(id).group]); });
check('before Eric joins, Winnmark\'s matches (and only Winnmark\'s) say NO CREW YET, "the new kid"', fresh.length >= 10 &&
  fresh.every(r => r[2] === 'winnmark_court') && fresh.find(([id]) => id === 'winnmark_cul_de_sac')[1] === "You're the new kid on Seth's street.", fresh);
const chips = await page.evaluate(() => MATCH_TYPE_CHIPS);
check('the chips: CREW, NO CREW YET, CALLOUT, EVERYBODY FOR THEMSELVES', JSON.stringify(chips) === JSON.stringify({ crew: 'CREW', callout: 'CALLOUT', ffa: 'EVERYBODY FOR THEMSELVES', nocrew: 'NO CREW YET' }), chips);
const line = id => all.find(r => r.id === id).line;
check('the lines: crew names who is in; a callout, a free-for-all, a clutch, Winnmark',
  line('hollow_attack_north_fort') === "Your crew's in: Eric, Sean and Nick." && line('bunratty_sean') === 'A callout. Your crew watches from the curb.' &&
  line('hollow_ffa') === "Everybody for themselves. Crews don't count today." && line('store_defend_desk') === "Your crew's in: Eric, Sean and Nick." &&
  line('winnmark_cul_de_sac') === 'A callout. Your crew watches from the curb.' && line('bunratty_night_lane') === "You snuck out alone. Your crew's asleep.",
  all.filter(r => /attack_north_fort$|bunratty_sean|hollow_ffa|defend_desk|cul_de_sac|night_lane/.test(r.id)));

// The solo matches your crew now plays: the crew on your side, at the match's posts; their side at least yours
const turned = await page.evaluate(() => {
  const out = [];
  for (const id of Object.keys(SCENARIOS).filter(id => SCENARIOS[id].crewPosts)) {
    // the crew you'd have the first time through (the match is tuned for it, v1.275), then all five (a replay, easier)
    for (const crew of [crewFirstTime(id), CREW_ROSTER.slice()]) {
      Game.persist.crew = crew;
      const s = crewSetup(id), ours = s.filter(e => e.team === 'player'), theirs = s.filter(e => e.team !== 'player');
      out.push({ id, season: !!SCENARIOS[id].season, crew: crew.length, first: crew.length < 5 || crewFirstTime(id).length === 5, ours: ours.map(e => e.charId).join(), theirs: theirs.length,
        own: SCENARIOS[id].enemySetup.length, posts: ours.every(e => SCENARIOS[id].crewPosts.includes(e.anchor)),
        noCrewThere: !theirs.some(e => crew.includes(e.charId)) });
    }
  }
  Game.persist.crew = [];
  return out;
});
const badTurned = turned.filter(t => !t.posts || !t.noCrewThere || t.ours.split(',').length < t.crew || t.theirs < t.own || (t.first && t.theirs < t.ours.split(',').length + 1));
// v1.490 (D.96): the fall's and winter's copies of these (SEASON_CHAPTERS) are held to the same rule; the summer's were 12
// (v1.524: 14, with the two old CLUTCH defends; v1.526: 17, with Winnmark's three holds)
const summerTurned = turned.filter(t => !t.season).length / 2, seasonTurned = turned.filter(t => t.season).length / 2;
check(`the ${summerTurned} solo matches turned crew (+ ${seasonTurned} in the fall and winter): your crew at the match's posts, none of them on the other side, their side at least yours the first time through`,
  summerTurned === 17 && seasonTurned >= 1 && badTurned.length === 0, badTurned.length ? badTurned : turned.filter(t => t.crew === 5).map(t => `${t.id} ${t.ours.split(',').length + 1}v${t.theirs}`));

// v1.507 (Found in play, the consistency audit §3): the Leaf-Pile Fort and the Treehouse in the Snow are holds your crew
// plays (they wore 1V1 CALLOUT, from summer matches with no allies): CREW on the card, your crew at the season's posts
const seasonHolds = await page.evaluate(() => ['fall_wk_leaf_fort', 'winter_wk_treehouse'].map(id => {
  Game.persist.crew = CREW_ROSTER.slice();
  const s = crewSetup(id), ours = s.filter(e => e.team === 'player'), d = document.createElement('div');
  d.innerHTML = renderScenarioCard(id, 1, false);
  const chip = d.querySelector('.sc-card-type'), r = { id, type: matchType(id), chip: chip && chip.textContent, line: matchTypeLine(id),
    ours: ours.length, posts: ours.every(e => SCENARIOS[id].crewPosts.includes(e.anchor)), theirs: s.length - ours.length };
  Game.persist.crew = [];
  return r;
}));
check('the two season holds: CREW, "Your crew\'s in", all five at the posts, 6 v 6', seasonHolds.every(r => r.type === 'crew' && r.chip === 'CREW' &&
  /^Your crew's in/.test(r.line) && r.ours === 5 && r.posts && r.theirs === 6), seasonHolds);

// v1.526 (D.111, Michael: A on "Winnmark's three solo defends", 4 Dec): The Treehouse, the Cul-de-Sac and Last Stand are
// solo holds (NO CREW YET) until Eric joins; after, your crew holds each fort with you from its posts, and the street's side
// grows to at least yours as it takes the field (Eric joins after them, so they have no first-time crew to size it)
const wkHolds = await page.evaluate(() => ['winnmark_defend_treehouse', 'winnmark_defend_culdesac', 'winnmark_last_stand'].map(id => {
  const side = () => { const s = crewSetup(id), ours = s.filter(e => e.team === 'player');
    return { type: matchType(id), ours: ours.length, posts: ours.every(e => SCENARIOS[id].crewPosts.includes(e.anchor)), theirs: s.length - ours.length }; };
  Game.persist.crew = []; const solo = side();
  Game.persist.crew = ['eric']; const one = side();
  Game.persist.crew = CREW_ROSTER.slice(); const all = side();
  Game.persist.crew = [];
  return { id, own: SCENARIOS[id].enemySetup.length, solo, one, all };
}));
check("Winnmark's three holds: NO CREW YET and alone before Eric; CREW with him, your crew at the posts, their side at least yours (6 v 6 with all five)",
  wkHolds.every(r => r.solo.type === 'nocrew' && r.solo.ours === 0 && r.solo.theirs === r.own &&
    r.one.type === 'crew' && r.one.ours === 1 && r.one.posts && r.one.theirs === Math.max(r.own, 2) &&
    r.all.type === 'crew' && r.all.ours === 5 && r.all.posts && r.all.theirs === 6), wkHolds);

// v1.532 (C.10): their briefings fit who holds: the solo words before Eric, "You and your crew" once your crew holds with you
const wkBriefs = await page.evaluate(() => ['winnmark_defend_treehouse', 'winnmark_defend_culdesac', 'winnmark_last_stand', 'store_defend_desk'].map(id => {
  Game.persist.crew = []; const solo = getScenarioBriefing(id).desc;
  Game.persist.crew = CREW_ROSTER.slice(); const all = getScenarioBriefing(id).desc;
  Game.persist.crew = [];
  return { id, solo: solo.slice(0, 40), all: all.slice(0, 40), store: !SCENARIOS[id].crewDesc };
}));
check('the holds\' briefings: Winnmark\'s three alone before Eric and "You and your crew" with him; Customer Service always with your crew',
  wkBriefs.every(r => /^You and your crew/.test(r.all) && (r.store ? /^You and your crew/.test(r.solo) : !/crew/.test(r.solo))), wkBriefs);

// Each map card shows its chip; the briefing shows its line
const cards = await page.evaluate(() => {
  const res = [];
  Game.persist.crew = ['eric', 'sean', 'nick'];
  const done0 = Game.persist.completed; Game.persist.completed = Object.fromEntries(Object.keys(SCENARIOS).map(id => [id, 1]));   // v1.524: open cards, so they show faces
  for (const z of ZONE_LADDER) {
    const html = PIN_SCENARIO_GROUPS[z.key].map((id, i) => renderScenarioCard(id, i + 1, false)).join('');
    const d = document.createElement('div'); d.innerHTML = html;
    for (const c of d.querySelectorAll('.sc-card')) {
      const chip = c.querySelector('.sc-card-type'), fx = c.querySelector('.sc-card-faces');
      res.push({ id: c.dataset.id, chip: chip ? chip.textContent : null, match: c.querySelector('.sc-card-match').textContent,
        faces: [...c.querySelectorAll('canvas.sc-face')].map(f => f.dataset.face), curb: !!(fx && fx.classList.contains('curb')) });
    }
  }
  openScenarioBrief('store_defend_desk');
  const el = document.querySelector('#briefRoster .brief-type');
  const benches = document.querySelectorAll('#briefRoster [data-bench]').length;
  const outs = [...document.querySelectorAll('#briefRoster .brief-combatant.ally .brief-lives')].map(e => e.textContent);
  const ours = id => (crewSetup(id) || []).filter(es => es.team === 'player').map(es => es.charId);
  const fx = { storm: ours('hollow_attack_north_fort'), nick: ours('winnmark_team_2v2'), desk: `${ours('store_defend_desk').length + 1}V${(crewSetup('store_defend_desk') || []).filter(es => es.team !== 'player').length}` };
  Game.persist.completed = done0;
  document.getElementById('scenarioBriefModal').classList.remove('active'); Game.mode = 'bedroom';
  Game.persist.crew = [];
  return { res, brief: el ? el.textContent.trim() : null, benches, outs, fx };
});
const tuts = all.filter(r => r.tut).map(r => r.id);
const noChip = cards.res.filter(c => !tuts.includes(c.id) && !c.chip);
check('every map card but the tutorials shows its chip', noChip.length === 0 && cards.res.find(c => c.id === 'store_defend_desk').chip === 'CREW' &&
  cards.res.find(c => c.id === 'hollow_attack_north_fort').chip === 'CREW' && cards.res.find(c => c.id === 'hollow_ffa').chip === 'EVERYBODY FOR THEMSELVES', noChip);
check("Customer Service (was CLUTCH): its card counts your side as built (your crew, the street making up the first-time six), its briefing says who's in, and you can bench them",
  cards.res.find(c => c.id === 'store_defend_desk').match === cards.fx.desk && cards.fx.desk === '6V6' && cards.brief === "CREW Your crew's in: Eric, Sean and Nick." &&
  cards.benches === 3 && cards.outs.length === 5 && cards.outs.every(t => t !== 'already out'), [cards.res.find(c => c.id === 'store_defend_desk'), cards.brief, cards.benches, cards.outs, cards.fx.desk]);
// v1.524 (D.106): faces on each card. A crew match: your side as built; a callout: your crew greyed on the curb, less a crew
// kid you're up against (Sean in his own callout); everybody for themselves, the night lane (asleep) and a locked card: none
const card = id => cards.res.find(c => c.id === id);
const same = (a, b) => a.length === b.length && a.every((k, i) => k === b[i]);
check('faces: a crew match shows your side as built, a callout your crew on the curb (not the kid you face), none for everybody for themselves or the night lane',
  same(card('hollow_attack_north_fort').faces, cards.fx.storm) && !card('hollow_attack_north_fort').curb && same(card('winnmark_team_2v2').faces, cards.fx.nick) &&
  card('bunratty_sean').curb && same(card('bunratty_sean').faces, ['eric', 'nick']) && card('winnmark_cul_de_sac').curb && same(card('winnmark_cul_de_sac').faces, ['eric', 'sean', 'nick']) &&
  card('hollow_ffa').faces.length === 0 && card('bunratty_night_lane').faces.length === 0, ['hollow_attack_north_fort', 'winnmark_team_2v2', 'bunratty_sean', 'winnmark_cul_de_sac', 'hollow_ffa', 'bunratty_night_lane'].map(card).concat([cards.fx]));
const pinFaces = await page.evaluate(() => {
  Game.persist.crew = ['eric', 'sean', 'nick'];
  const done = Object.assign({}, Game.persist.completed);
  for (const id of PIN_SCENARIO_GROUPS.bunratty_court) Game.persist.completed[id] = 1;
  openMap(); selectMapPin('bunratty_court', 'summer');
  const cv = [...document.querySelectorAll('#worldMap canvas.sc-face')];
  const inked = cv.filter(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 243) + Math.abs(d[i + 1] - 238) + Math.abs(d[i + 2] - 221) > 60) n++; return n > 40; }).length;
  Game.persist.completed = done; Game.persist.crew = [];
  const lockedFaces = (() => { const d = document.createElement('div'); d.innerHTML = renderScenarioCard('last_saturday', 1, false); return isScenarioUnlocked('last_saturday') ? -1 : d.querySelectorAll('.sc-face').length; })();
  return { n: cv.length, inked, lockedFaces };
});
check("on Bunratty's corkboard every face is drawn (a kid on it, not the bare paper), and a locked card shows none", pinFaces.n >= 30 && pinFaces.inked === pinFaces.n && pinFaces.lockedFaces <= 0, pinFaces);

// In play: a turned match fields the crew; a CLUTCH match has them out from the first frame, BBs passing them
await page.evaluate(() => { Game.persist.crew = CREW_ROSTER.slice(); });
await g.scenario('hollow_attack_north_fort');
// 8 Nov (builder, the weekly run red at 8.16 m): measured from where each kid started (`startAt`), not where he stands
// now: the page's own frames run between BEGIN and this read, and under CI's load the one who sets off advancing had
// walked 2-3 m from his start by then.
const att = await page.evaluate(() => {
  const p = Game.player.pos, ours = Game.scenario.enemies.filter(e => e.team === 'player');
  return { n: ours.length, live: ours.filter(e => e.health > 0).length, near: Math.max(...ours.map(e => { const s = e.startAt || e.pos; return Math.hypot(s.x - p.x, s.z - p.z); })),
    theirs: Game.scenario.enemies.filter(e => e.team !== 'player').length };
});
await g.spin(600);
const att2 = await page.evaluate(() => ({ mode: Game.mode, moved: Game.scenario.enemies.filter(e => e.team === 'player' && e.health > 0 && e.state !== 'idle').length }));
check('Storm the North Fort with all five: your five start round you and fight (5 v 5 their side)', att.n === 5 && att.live === 5 && att.near < 8 && att.theirs === 5, { att, att2 });
await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('lose'); });
await g.spin(3);
await g.scenario('store_defend_desk');
// v1.524 (D.106): Customer Service is a crew match now: your five take the field round the desk, alive, and fight
const cl = await page.evaluate(() => {
  const p = Game.player.pos, ours = Game.scenario.enemies.filter(e => e.team === 'player');
  return { n: ours.length, live: ours.filter(e => e.health > 0 && !e.clutchOut).length, near: Math.max(...ours.map(e => { const s = e.startAt || e.pos; return Math.hypot(s.x - p.x, s.z - p.z); })),   // 9 Dec (play builder): where each started, as the North Fort's; the page's own frames run ~2 s past BEGIN and Diego had run from 5.2 m to 12.5 m by the read
    theirs: Game.scenario.enemies.filter(e => e.team !== 'player').length, hasAlly: hasLivingAlly('player') };
});
await page.evaluate(() => {   // you untaggable (as bellfield's), so the round runs; count your side's shots
  window._mtShots = 0; const o = spawnEnemyBB, h = applyBBHit; window._mtOrig = [o, h];
  applyBBHit = (bb, who) => who === Game.player ? undefined : h(bb, who);
  spawnEnemyBB = (e, t) => { if (e && e.team === 'player') window._mtShots++; return o(e, t); };
});
await g.spin(1800);
const fought = await page.evaluate(() => { [spawnEnemyBB, applyBBHit] = window._mtOrig; return { shots: window._mtShots, mode: Game.mode, t: +Game.scenario.roundTime.toFixed(1) }; });
check('Customer Service with all five: they start round the desk, in the fight (not out on a sideline), and fire on the push',
  cl.n === 5 && cl.live === 5 && cl.near < 12 && cl.theirs >= 5 && cl.hasAlly && fought.shots > 0, { cl, fought });
await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('lose'); });
await g.spin(3);
// v1.526 (D.111): Defend the Treehouse with all five: they take the field round the fort, alive, against six
await g.scenario('winnmark_defend_treehouse');
const th = await page.evaluate(() => {
  const p = Game.player.pos, ours = Game.scenario.enemies.filter(e => e.team === 'player');
  return { n: ours.length, near: +Math.max(...ours.map(e => { const s = e.startAt || e.pos; return Math.hypot(s.x - p.x, s.z - p.z); })).toFixed(1),
    theirs: Game.scenario.enemies.filter(e => e.team !== 'player').length };
});
await g.spin(600);
const th2 = await page.evaluate(() => ({ mode: Game.mode, live: Game.scenario.enemies.filter(e => e.team === 'player' && e.health > 0).length }));
check('Defend the Treehouse with all five: your five start round the fort, 6 v 6, and the hold runs', th.n === 5 && th.near < 15 && th.theirs === 6 && th2.live >= 1, { th, th2 });
await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('lose'); Game.persist.crew = []; });
// v1.554 (backlog C.18): in the Treehouse in the Snow your crew holds within 8 m of its posts (`crewHold`); before, Alex
// and Diego followed the attackers' prints 20-30 m west and tagged them as they came back out of their base. 45 s with
// you untaggable: no crew kid in the fight (not walking home, nor back to his post) is farther from his post than 8 m (or his start beside you), and a cover's far side
await page.evaluate(() => { Game.persist.crew = CREW_ROSTER.slice(); });
await g.scenario('winter_wk_treehouse');
const hold = await page.evaluate(() => {
  const crew = Game.scenario.enemies.filter(e => e.team === 'player'), far = {}, d0 = {};
  for (const e of crew) d0[e.charId] = e._leashAt ? +Math.hypot(e.startAt.x - e._leashAt.x, e.startAt.z - e._leashAt.z).toFixed(1) : null;
  for (let i = 0; i < 45 * 60 && Game.mode === 'scenario'; i++) {
    Game.player._graceT = 99; Game.player.hitsTaken = 0; stepGame(1 / 60);
    for (const e of crew) if (e.health > 0 && e.state !== 'retreating' && !(e.state === 'deploying' && e._toPost) && e._leashAt) far[e.charId] = Math.max(far[e.charId] || 0, +Math.hypot(e.pos.x - e._leashAt.x, e.pos.z - e._leashAt.z).toFixed(1));
  }
  const summer = crewSetup('winnmark_defend_treehouse').filter(e => e.team === 'player').map(e => e.leash || 0);
  return { leash: crew.map(e => e.leash), far, d0, summer, mode: Game.mode };
});
check('the Treehouse in the Snow: your five each hold within 8 m of their posts (or of where they started beside you, if farther; 3 m more for a cover\'s far side), the summer match unleashed',
  hold.leash.length === 5 && hold.leash.every(l => l === 8) && Object.keys(hold.far).length === 5 && Object.entries(hold.far).every(([k, d]) => d < Math.max(8, hold.d0[k]) + 3) && hold.summer.every(l => l === 0), hold);
await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('lose'); Game.persist.crew = []; });
// v1.557 (Found in play, critic 9 Dec): the crew defends hold too. Their crew carry the match's hold (8 m, Bunratty's Hold the
// Fort 12 m), the fall's and winter's copies with them, and in Hold the Bulb Fort, 30 s with you untaggable, none in the fight
// is farther from his post than his hold (or his start, if farther) and 3 m
const defs = await page.evaluate(() => {
  const want = { bellfield_defend_fort: 8, northcliff_defend_creek: 8, school_defend_portables: 8, store_defend_desk: 8, lot_defend_store: 8,
    club_defend_gazebo: 8, hollow_defend_south_fort: 8, hollow_defend_south_fort_night: 8, bunratty_hold_the_fort: 12,
    winter_bf_fort: 8, winter_lot_doors: 8, fall_hs_homecoming: 8, fall_bn_hold: 12 };
  Game.persist.crew = CREW_ROSTER.slice();
  const bad = Object.entries(want).filter(([id, m]) => !SCENARIOS[id] || !crewSetup(id).filter(e => e.team === 'player').every(e => e.leash === m));
  return { bad, stoneglen: ['stoneglen_hold_treehouse', 'bunratty_pincer'].flatMap(id => crewSetup(id)).filter(e => e.team === 'player').map(e => e.leash || 0) };
});
check('the crew defends carry their hold (8 m, Bunratty\'s Hold the Fort 12 m, the season copies too); Stoneglen\'s treehouse and the Pincer unleashed', defs.bad.length === 0 && defs.stoneglen.every(l => l === 0), defs);
await g.scenario('bellfield_defend_fort');
const bf = await page.evaluate(() => {
  const crew = Game.scenario.enemies.filter(e => e.team === 'player'), far = {}, d0 = {};
  for (const e of crew) d0[e.charId] = e._leashAt ? +Math.hypot(e.startAt.x - e._leashAt.x, e.startAt.z - e._leashAt.z).toFixed(1) : null;
  for (let i = 0; i < 30 * 60 && Game.mode === 'scenario'; i++) {
    Game.player._graceT = 99; Game.player.hitsTaken = 0; stepGame(1 / 60);
    for (const e of crew) if (e.health > 0 && e.state !== 'retreating' && !(e.state === 'deploying' && e._toPost) && e._leashAt) far[e.charId] = Math.max(far[e.charId] || 0, +Math.hypot(e.pos.x - e._leashAt.x, e.pos.z - e._leashAt.z).toFixed(1));
  }
  return { n: crew.length, far, d0 };
});
check('Hold the Bulb Fort: your crew stay within 8 m of their posts (or their start) and 3 m', bf.n >= 3 && Object.entries(bf.far).every(([k, d]) => d < Math.max(8, bf.d0[k]) + 3), bf);
await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('lose'); });
// v1.558 (Found in play, critic 10 Dec): in Hold the Shelter your crew start on their posts round the shelter
// (`crewStartOnPosts`), not beside you: from there the kids who saw the fairway at once hid where they stood, 10-18 m
// from posts they never walked to (Christian 15.7 m from his, 4 of 4 rounds).
// v1.559 (Found in play, critic 11 Dec): only the north, south and east posts. The two fairway posts stand 12-13 m out in
// the open, and a kid starting there was tagged in the opening volley (by 4.8 s in 12 of 12 rounds); those two start
// beside you and walk out. 3 rounds of 30 s with you untaggable: the three start on their posts, the two within 4 m of
// you; none in the fight is past his 8 m hold and 3 m (or his start, for the two); at most 2 crew out by 7 s in all 3
// rounds (2-5 before)
const shR = [];
for (let r = 0; r < 3; r++) {
  await g.scenario('club_defend_gazebo');
  shR.push(await page.evaluate(() => {
    const crew = Game.scenario.enemies.filter(e => e.team === 'player'), far = {}, d0 = {}, near = [], on = [];
    const ps = Game.player.pos;
    for (const e of crew) {
      d0[e.charId] = e._leashAt ? +Math.hypot(e.startAt.x - e._leashAt.x, e.startAt.z - e._leashAt.z).toFixed(1) : 99;
      if (d0[e.charId] < 2) on.push(d0[e.charId]); else near.push(+Math.hypot(e.startAt.x - ps.x, e.startAt.z - ps.z).toFixed(1));
    }
    let out7 = 0;
    for (let i = 0; i < 30 * 60 && Game.mode === 'scenario'; i++) {
      Game.player._graceT = 99; Game.player.hitsTaken = 0; stepGame(1 / 60);
      if (i === 7 * 60) out7 = crew.filter(e => e.health <= 0 || e.state === 'retreating').length;
      for (const e of crew) if (e.health > 0 && e.state !== 'retreating' && !(e.state === 'deploying' && e._toPost) && e._leashAt) far[e.charId] = Math.max(far[e.charId] || 0, +Math.hypot(e.pos.x - e._leashAt.x, e.pos.z - e._leashAt.z).toFixed(1));
    }
    return { n: crew.length, on, near, d0, far, out7 };
  }));
  await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('lose'); });
  await g.spin(2);
}
const sh = shR[0];
check('Hold the Shelter: three of your five start on the north, south and east posts, the two fairway kids beside you',
  shR.every(x => x.n === 5 && x.on.length === 3 && x.on.every(d => d < 2) && x.near.length === 2 && x.near.every(d => d < 4)), sh);
check('Hold the Shelter: none in the fight is past his 8 m hold and 3 m (or his start and 3 m)',
  shR.every(x => Object.entries(x.far).every(([k, d]) => d < Math.max(8, x.d0[k]) + 3)), shR.map(x => x.far));
check('Hold the Shelter: at most 2 of your crew out by 7 s in 3 rounds (the fairway posts\' opening volley)',
  shR.reduce((a, x) => a + x.out7, 0) <= 2, shR.map(x => x.out7));
await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('lose'); Game.persist.crew = []; });
// v1.564 (Found in play, critic 14 Dec): in Hold the Creek Fort the four yard posts' kids start on them (a new save's crew);
// from beside you the west two were tagged walking the open bank in the opening volley (Joe by 4.1 s in 3 of 12 rounds,
// Caleb by 3.4 s in 2). 3 rounds of 12 s with you untaggable: four start on their posts, the fort's kid beside you, and
// none of the four is out by 7 s
const ckR = [];
for (let r = 0; r < 3; r++) {
  await g.scenario('northcliff_defend_creek');
  ckR.push(await page.evaluate(() => {
    const crew = Game.scenario.enemies.filter(e => e.team === 'player'), ps = Game.player.pos, on = [], near = [];
    const yard = crew.filter(e => e._leashAt && Math.hypot(e._leashAt.x - ps.x, e._leashAt.z - ps.z) > 4);
    for (const e of crew) {
      const d = e._leashAt ? Math.hypot(e.startAt.x - e._leashAt.x, e.startAt.z - e._leashAt.z) : 99;
      if (yard.includes(e)) on.push(+d.toFixed(1)); else near.push(+Math.hypot(e.startAt.x - ps.x, e.startAt.z - ps.z).toFixed(1));
    }
    const out7 = [];
    for (let i = 0; i < 12 * 60 && Game.mode === 'scenario'; i++) {
      Game.player._graceT = 99; Game.player.hitsTaken = 0; stepGame(1 / 60);
      if (Game.scenario.roundTime <= 7) for (const e of yard) if ((e.health <= 0 || e.state === 'retreating') && !out7.includes(e.charId)) out7.push(e.charId);
    }
    return { n: crew.length, on, near, out7 };
  }));
  await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('lose'); });
  await g.spin(2);
}
check('Hold the Creek Fort: your four yard kids start on their posts, the fort\'s beside you',
  ckR.every(x => x.n === 5 && x.on.length === 4 && x.on.every(d => d < 2) && x.near.length === 1 && x.near.every(d => d < 4)), ckR[0]);
check('Hold the Creek Fort: none of the four yard kids is out by 7 s in 3 rounds (the walk along the bank\'s opening volley)',
  ckR.every(x => x.out7.length === 0), ckR.map(x => x.out7));
check('no page errors', g.errs.length === 0, g.errs);
await g.close();
