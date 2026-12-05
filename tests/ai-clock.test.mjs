// v1.176 (Found in play, v1.175): Lights Out's Devon, the sniper in the stockroom's centre doorway, fired 0 shots in a
// loaded full run while an opponent came within 16.9 m. The kids' spotted memory (keep firing at the last-seen spot for
// 3.2 s), their near-miss stamps and their reaction cooldown read performance.now(), the wall clock, so in a test that
// steps faster or slower than real time they lasted more or fewer game seconds than in play. They now run on simulated
// time. Here a kid sees the player for one frame and loses him, and the memory must last 3.2 game seconds whether the
// wall clock stands still, keeps real time or races twenty times ahead; then Devon must fire in Lights Out with the wall
// clock racing five times ahead. (That last check is a guard: the old build passes it too, 3-5 shots a round; the memory
// check is the one it fails, 10 s and more with the clock frozen or real, 0.17 s with it racing.)
import { boot, check } from './lib/game.mjs';
const g = await boot(process.env.SRC ? { src: process.env.SRC } : {}); const { page } = g;
await g.bedroom();

const memory = [];
for (const clock of ['frozen', 'real', 'racing']) {
  await g.scenario('store_1v1_tyler');
  memory.push(await page.evaluate((clock) => {
    const pn = performance.now.bind(performance), t0 = pn(), base = Game.scenario.roundTime || 0;
    if (clock !== 'real') performance.now = () => clock === 'frozen' ? t0 : t0 + ((Game.scenario.roundTime || 0) - base) * 1000 * 20;
    const orig = applyBBHit; applyBBHit = (bb, who) => { if (who === Game.player) return; return orig(bb, who); };
    const los = hasLineOfSight, kid = Game.scenario.enemies[0];
    for (let f = 0; f < 180; f++) stepGame(1 / 60);              // past the opening hold
    hasLineOfSight = () => true; stepGame(1 / 60);              // he sees the player for one frame
    const saw = !!kid._recentlySpotted;
    hasLineOfSight = () => false;                               // and loses him
    let t = 0;
    for (; t < 10 && kid._recentlySpotted; t += 1 / 60) stepGame(1 / 60);
    hasLineOfSight = los; applyBBHit = orig; performance.now = pn;
    return { clock, saw, lasted: +t.toFixed(2), state: kid.state };
  }, clock));
  await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('lose'); });
  await g.spin(60);
}
console.log('  memory:', JSON.stringify(memory));
for (const m of memory)
  check(`with the wall clock ${m.clock}, a kid who saw the player keeps him in mind 3.2 game seconds`, m.saw && Math.abs(m.lasted - 3.2) < 0.1, m);

const rounds = [];
for (let r = 0; r < 3; r++) {
  await g.scenario('store_night_4v4');
  rounds.push(await page.evaluate(() => {
    const pn = performance.now.bind(performance), t0 = pn(), base = Game.scenario.roundTime || 0;
    performance.now = () => t0 + ((Game.scenario.roundTime || 0) - base) * 1000 * 5;
    const orig = applyBBHit; applyBBHit = (bb, who) => { if (who === Game.player) return; return orig(bb, who); };
    const d = Game.scenario.enemies.find(k => k.character?.name === 'Devon');
    let fired = 0; const o = spawnEnemyBB; spawnEnemyBB = (e, t) => { if (e === d) fired++; return o(e, t); };
    // fix-up (PR #75, CI on 2849a66: one round of three with 0 shots): the seconds he was alive with a line to someone,
    // so a round in which nobody came into his doorway's line, or he was tagged out early, is told apart from the fault
    // tests fix-up (weekly CI on ae19274, 1 Nov: fired 0 with 4.8 s of line): a sniper spends most of his line down, about
    // 3 s backing off as the first kid closes and 2-3 s hidden between peeks (18 rounds here: 1-14 shots, 0.4-3.7 s up), so
    // the rule is now on `upSecs`, the seconds he had a line while up (peeking or shooting), where a pull is due
    let losSecs = 0, upSecs = 0;
    for (let f = 0; f < 60 * 60 && Game.mode === 'scenario'; f++) {
      stepGame(1 / 60);
      if (d.health > 0 && d._hasLOSNow) { losSecs += 1 / 60; if (d.state === 'peeking' || d.state === 'shooting') upSecs += 1 / 60; }
    }
    spawnEnemyBB = o; applyBBHit = orig; performance.now = pn;
    // tests fix-up (red on main, 5 Dec, 3 of 3 runs): since v1.514 a tagged Devon walks to his side's base behind the
    // doorway (Michael: A, audit 1), not to his post, and on his way back takes a shot where one presents itself (the
    // deploy's reactive bail), so a round can end with him 3-7 m behind the doorway. "Holds the doorway" is now: within
    // 4 m of the line from his post to his base, the stockroom corridor he plays along, not out in the aisles
    const a = d._deployAnchor || d.anchorPos, b = d._respawnPos || a;
    const abx = b.x - a.x, abz = b.z - a.z, L2 = abx * abx + abz * abz || 1;
    const u = Math.max(0, Math.min(1, ((d.pos.x - a.x) * abx + (d.pos.z - a.z) * abz) / L2));
    const offPath = Math.hypot(d.pos.x - (a.x + abx * u), d.pos.z - (a.z + abz * u));
    return { fired, losSecs: +losSecs.toFixed(1), upSecs: +upSecs.toFixed(1), at: [+d.pos.x.toFixed(1), +d.pos.z.toFixed(1)],
      post: [+a.x.toFixed(1), +a.z.toFixed(1)], base: [+b.x.toFixed(1), +b.z.toFixed(1)], offPath: +offPath.toFixed(1) };
  }));
  await page.evaluate(() => { if (Game.mode === 'scenario') endScenario('lose'); });
  await g.spin(60);
}
console.log('  Devon, wall clock 5x:', JSON.stringify(rounds));
check('Lights Out: with the wall clock racing, Devon holds the doorway and fires in every round he is up with a line for 1 s or more, and in at least one',
  rounds.every(r => (r.upSecs < 1 || r.fired > 0) && r.offPath < 4 && Math.hypot(r.post[0] + 1, r.post[1] + 20) < 0.5) && rounds.some(r => r.fired > 0), rounds);
await g.close();
