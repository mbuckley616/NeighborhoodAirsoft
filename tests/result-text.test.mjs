// v1.96 (Found in play, v1.86): the result screen's flavor line. Flavor quotes were doubled (""Ow!""), and the
// multi-kid lines had a stray comma, named the player's own allies, and used a plural verb for one name. Ends
// several scenarios every way and checks the sentence. v1.117: and the place words fit the map. v1.246: and a
// free-for-all loss has nobody regrouping.
import { boot, check } from './lib/game.mjs';
const g = await boot(); const { page } = g;
await g.bedroom();
const IDS = ['bunratty_sean', 'winnmark_seth_house', 'bunratty_night_lane', 'bunratty_brothers', 'hollow_skirmish_3v3',
             'hollow_defend_south_fort', 'winnmark_defend_culdesac', 'bunratty_infection',
             // v1.117: the place words fit the map (Found in play, v1.101)
             'bunratty_pincer', 'lot_defend_store', 'hollow_juggernaut', 'hollow_big_battle',
             // v1.162: the store is indoors (Found in play, critic v1.160)
             'store_price_check_3v3', 'store_defend_desk', 'store_night_4v4',
             // v1.246: nobody regroups in a free-for-all (Found in play, critic 15 Oct)
             'winnmark_ffa', 'lot_ffa',
             // v1.566: the school, the club, the twins' course and the pool (Found in play, critic v1.565)
             'school_portables_3v3', 'fall_hs_portables', 'school_defend_portables', 'school_night_4v4',
             'club_eighteenth_3v3', 'club_defend_gazebo', 'stoneglen_hold_treehouse', 'pool_night_3v3'];
const lines = [];
for (const id of IDS) {
  await g.scenario(id);
  const r = await page.evaluate(() => {
    const pTeam = combatantTeam(Game.player);
    const allies = Game.scenario.enemies.filter(e => e.team === 'player' || (e.team || 'enemy') === pTeam).map(e => e.name);
    const out = [];
    for (const [o, timer] of [['win', false], ['win', true], ['lose', false], ['forfeit', false]]) {
      Game.mode = 'scenario'; Game.scenario.winByTimer = timer;
      endScenario(o);
      out.push({ o: o + (timer ? '/timer' : ''), text: document.getElementById('flavorText').textContent });
    }
    return { allies, out };
  });
  for (const x of r.out) lines.push({ id, ...x, allies: r.allies });
  await page.evaluate(() => enterBedroom()); await g.spin(5);
}
for (const l of lines) console.log(`  ${l.id} ${l.o}: ${l.text}`);
const bad = (re) => lines.filter(l => re.test(l.text)).map(l => `${l.id} ${l.o}: ${l.text}`);
check('no doubled quotes', bad(/""|“"|"”/).length === 0, bad(/""|“"|"”/));
check('no comma right before the verb (", regroup", "Ryan, Mitchell, regroup")', bad(/,\s+(regroup|take|come|start|starts|drop|sit)\b/).length === 0 && bad(/\b\w+, \w+, (regroup|take)/).length === 0, bad(/,\s+(regroup|take|come|start|starts|drop|sit)\b/));
check('no "X and Y, Z" list (a name list joined twice)', bad(/\b[A-Z]\w+ and [A-Z]\w+, [A-Z]/).length === 0, bad(/\b[A-Z]\w+ and [A-Z]\w+, [A-Z]/));
const allyNamed = lines.filter(l => l.allies.some(a => new RegExp('\\b' + a + '\\b').test(l.text)));
check("the player's allies aren't named as the other side", allyNamed.length === 0, allyNamed.map(l => `${l.id} ${l.o}: ${l.text} [allies ${l.allies}]`));
check('one name never takes "come walking out"', bad(/^The last one's out\. [A-Z]\w+ come\b/).length === 0, bad(/^The last one's out\. [A-Z]\w+ come\b/));
// v1.117: no fort where there isn't one, no road or curb in the woods; and the forts still say fort
const of = (id, o) => lines.filter(l => l.id === id && (!o || l.o === o)).map(l => l.text);
check('Pincer loses the cul-de-sac, not a fort', of('bunratty_pincer', 'lose').every(t => /take the cul-de-sac/.test(t)), of('bunratty_pincer', 'lose'));
check('Hold the Doors loses the doors', of('lot_defend_store', 'lose').every(t => /take the doors/.test(t)), of('lot_defend_store', 'lose'));
const woods = lines.filter(l => /^hollow_/.test(l.id) && /\b(road|curb)\b/.test(l.text)).map(l => `${l.id} ${l.o}: ${l.text}`);
check('no road or curb in the Hollow (Juggernauts, The Big Game, 3v3, the south fort)', woods.length === 0, woods);
check('the forts still lose the fort', ['hollow_defend_south_fort', 'winnmark_defend_culdesac'].every(id => of(id, 'lose').every(t => /take the fort/.test(t))), ['hollow_defend_south_fort', 'winnmark_defend_culdesac'].map(id => of(id, 'lose')));
// v1.162: inside the store there is no road, curb or screen door: the kids regroup in the stockroom and their phones call them home
const store = lines.filter(l => /^store_/.test(l.id) && /\b(road|curb|screen doors?)\b/.test(l.text)).map(l => `${l.id} ${l.o}: ${l.text}`);
check('no road, curb or screen door inside the store', store.length === 0, store);
check('the store\'s team losses regroup in the stockroom', ['store_price_check_3v3', 'store_night_4v4'].every(id => of(id, 'lose').every(t => /regroup back in the stockroom/.test(t))), ['store_price_check_3v3', 'store_night_4v4'].map(id => of(id, 'lose')));
check('the desk defend\'s timer win: their phones buzz', of('store_defend_desk', 'win/timer').every(t => /phones buzz/.test(t)), of('store_defend_desk', 'win/timer'));
check('the desk defend loses the service desk', of('store_defend_desk', 'lose').every(t => /take the service desk/.test(t)), of('store_defend_desk', 'lose'));
// v1.566 (Found in play, critic v1.565): away from the street, no "near the road" and no curb; the school, the club and
// the pool's kids are called home by their phones, the twins' back yard keeps its screen doors
const awayIds = ['school_portables_3v3', 'fall_hs_portables', 'school_defend_portables', 'school_night_4v4',
                 'club_eighteenth_3v3', 'club_defend_gazebo', 'stoneglen_hold_treehouse', 'pool_night_3v3'];
const away = lines.filter(l => awayIds.includes(l.id) && /near the road|\bcurb\b/.test(l.text)).map(l => `${l.id} ${l.o}: ${l.text}`);
check('no "near the road" or curb at the school, the club, the twins\' course or the pool', away.length === 0, away);
const wants = { school_portables_3v3: 'at the bottom of the lot', fall_hs_portables: 'at the bottom of the lot',
  school_night_4v4: 'under the home stands', club_eighteenth_3v3: 'up by the clubhouse', pool_night_3v3: 'out by the parking lot' };
check('each team loss regroups somewhere on its own map', Object.entries(wants).every(([id, w]) => of(id, 'lose').every(t => t.includes('regroup ' + w))), Object.keys(wants).map(id => of(id, 'lose')));
check('the defends sit down on their own ground', of('school_defend_portables', 'win').every(t => /sit down on the portables’ steps|sit down on the portables' steps/.test(t)) && of('club_defend_gazebo', 'win').every(t => /sit down on the cart path/.test(t)) && of('stoneglen_hold_treehouse', 'win').every(t => /sit down on the tyre stacks/.test(t)), [of('club_defend_gazebo', 'win'), of('stoneglen_hold_treehouse', 'win')]);
check('the club\'s and the school\'s timer wins: their phones buzz', ['club_defend_gazebo', 'school_defend_portables'].every(id => of(id, 'win/timer').every(t => /phones? buzz/.test(t))), ['club_defend_gazebo', 'school_defend_portables'].map(id => of(id, 'win/timer')));
// v1.572 (Found in play, critic v1.566): the club has no doors; the school and the store keep theirs
check('the club\'s timer win heads up to the clubhouse, not for the doors', of('club_defend_gazebo', 'win/timer').every(t => /head up to the clubhouse\. You held the line\./.test(t) && !/doors/.test(t)), of('club_defend_gazebo', 'win/timer'));
check('the school\'s and the store\'s timer wins still head for the doors', ['school_defend_portables', 'store_defend_desk'].every(id => of(id, 'win/timer').every(t => /heads? for the doors/.test(t))), ['school_defend_portables', 'store_defend_desk'].map(id => of(id, 'win/timer')));
// v1.246 (Found in play, critic 15 Oct): a free-for-all loss said all four "regroup near the road" together
check('a free-for-all loss: nobody regroups, the rest keep going', ['winnmark_ffa', 'lot_ffa'].every(id => of(id, 'lose').every(t => !/regroup/.test(t) && /the rest keep going at each other/.test(t))), ['winnmark_ffa', 'lot_ffa'].map(id => of(id, 'lose')));
await g.scenario('winnmark_ffa');
const ffaBy = await page.evaluate(() => {
  Game.scenario.stats.damage = [{ part: 'chest', front: true, h: 0.6, lat: 0, by: 'Trey', gun: 'MP5', dist: 9, t: 3, life: 1 },
    { part: 'head', front: true, h: 0.9, lat: 0, by: 'Seth', gun: 'Spring Shotgun', dist: 12, t: 5, life: 1 }];
  endScenario('lose');
  return document.getElementById('flavorText').textContent;
});
console.log('  winnmark_ffa lose, tagged by Seth: ' + ffaBy);
check('it names who got the last one on you', /^Too many angles, not enough cover\. Seth gets the last one on you/.test(ffaBy), ffaBy);
// v1.394 (Found in play, critic 30 Oct): second-last out, the kid left has won; the card crowns him, not "the rest"
const lastOne = await page.evaluate(() => {
  const res = [];
  for (const byWinner of [true, false]) {
    Game.mode = 'scenario';
    const foes = Game.scenario.enemies.filter(e => e.team !== 'player');
    for (const e of foes) { e.health = 1; if (typeof e.lives === 'number') e.lives = 1; }
    const win = foes[0];
    for (const e of foes.slice(1)) { e.health = 0; if (typeof e.lives === 'number') e.lives = 0; }
    Game.scenario.stats.damage = [{ part: 'chest', front: true, h: 0.6, lat: 0, by: byWinner ? win.name : foes[1].name, gun: 'MP5', dist: 9, t: 3, life: 1 }];
    endScenario('lose');
    res.push({ win: win.name, by: byWinner ? win.name : foes[1].name, text: document.getElementById('flavorText').textContent });
  }
  return res;
});
for (const l of lastOne) console.log(`  winnmark_ffa lose, one left (${l.win}), tagged by ${l.by}: ${l.text}`);
check('one kid left: the card crowns him and drops "the rest keep going"',
  lastOne.every(l => !/the rest keep going/.test(l.text) && new RegExp(`\\b${l.win} is the last kid standing`).test(l.text)
    && new RegExp(`^Too many angles, not enough cover\\. ${l.by} gets the last one on you`).test(l.text)), lastOne.map(l => l.text));
await page.evaluate(() => enterBedroom()); await g.spin(5);
// An intermittent "Failed to execute 'connect' on 'AudioNode'" showed up once in three runs of this suite
// (12 at once, never in the other suites). It's filed in the backlog (Found in play, v1.96) and reported
// here, not failed on, until it's run down; any other page error fails.
const audio = g.errs.filter(e => /connect' on 'AudioNode'/.test(e));
if (audio.length) console.log(`  note: ${audio.length} AudioNode connect errors (backlog, Found in play v1.96)`);
check('no other page errors', g.errs.length === audio.length, g.errs.filter(e => !audio.includes(e)));
await g.close();
