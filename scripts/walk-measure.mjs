// v1.534 (backlog C.14): where kids are tagged and how far they walk back to their side's base, on every match with
// bases (`SCENARIO_BASES`). All five of your crew in, you untouchable and standing, so the kids fight it out; each walk
// is logged from the frame a kid goes 'retreating' to the frame he leaves it: the straight line to his base, the path he
// walked, the seconds, and whether the wedge watchdog teleported him home. A measure, not a suite.
//   node scripts/walk-measure.mjs --cap 60 --workers 4 --out tests/tmp/walk.json [--ids a,b] [--rounds 1]
import { boot } from '../tests/lib/game.mjs';
import { spawn } from 'child_process';
import fs from 'fs';
import { fileURLToPath } from 'url';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const CAP = +arg('cap', 75), ROUNDS = +arg('rounds', 1);
async function worker(ids) {
  const g = await boot(); const { page } = g; await g.bedroom();
  await page.evaluate(() => { Game.renderer.render = () => {}; });
  for (const id of ids) for (let r = 0; r < ROUNDS; r++) {
    await page.evaluate(() => { Game.persist.crew = CREW_ROSTER.slice(); Game.persist.bag = 9999; });
    try { await g.scenario(id); } catch (e) { console.log(JSON.stringify({ id, err: String(e).slice(0, 100) })); continue; }
    await page.evaluate(() => {
      const W = window.__w = { walks: [], open: new Map(), t: 0 };
      W.step = () => {
        Game.player._graceT = 99; Game.player.hitsTaken = 0;
        stepGame(1 / 60); W.t += 1 / 60;
        for (const e of Game.scenario.enemies || []) {
          const o = W.open.get(e);
          if (e.state === 'retreating') {
            const back = e._respawnPos || e._spawnPos || e._deployAnchor || e.pos;
            if (!o) W.open.set(e, { n: e.charId, team: e.team, x: +e.pos.x.toFixed(1), z: +e.pos.z.toFixed(1), d: +Math.hypot(back.x - e.pos.x, back.z - e.pos.z).toFixed(1), t0: W.t, jump: 0, lx: e.pos.x, lz: e.pos.z, path: 0 });
            else { const s = Math.hypot(e.pos.x - o.lx, e.pos.z - o.lz); if (s > 1.5) o.jump++; else o.path += s; o.lx = e.pos.x; o.lz = e.pos.z; }
          } else if (o) { W.walks.push({ n: o.n, team: o.team, at: [o.x, o.z], d: o.d, path: +o.path.toFixed(1), secs: +(W.t - o.t0).toFixed(1), jump: o.jump }); W.open.delete(e); }
        }
      };
    });
    let mode = 'scenario';
    for (let T = 0; mode === 'scenario' && T < CAP; T++) mode = await page.evaluate(() => { for (let i = 0; i < 60 && Game.mode === 'scenario'; i++) __w.step(); return Game.mode; });
    const out = await page.evaluate(() => ({ walks: __w.walks, bases: scenarioBases(Game.scenario.active) }));
    console.log(JSON.stringify({ id, ...out }));
    if (mode === 'scenario') await page.evaluate(() => endScenario('lose'));
    await page.evaluate(() => { try { enterBedroom(); } catch (e) {} });
  }
  await g.close();
}
const w = process.argv.indexOf('--worker');
if (w > 0) { await worker(process.argv[w + 1].split(',')); process.exit(0); }
let ids = arg('ids') ? arg('ids').split(',') : null;
if (!ids) { const g = await boot(); await g.bedroom(); ids = await g.page.evaluate(() => Object.keys(SCENARIOS).filter(id => SCENARIO_BASES[id])); await g.close(); }
console.error(ids.length, 'matches');
const rows = [], self = fileURLToPath(import.meta.url), queue = ids.slice();
const run = id => new Promise(res => { const p = spawn(process.execPath, [self, '--worker', id, '--cap', String(CAP), '--rounds', String(ROUNDS)]); let buf = '';
  p.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.startsWith('{')) rows.push(JSON.parse(l)); } });
  p.stderr.on('data', d => process.stderr.write(d)); p.on('close', res); });
await Promise.all(Array.from({ length: +arg('workers', 4) }, async () => { while (queue.length) { const id = queue.shift(); await run(id); console.error('done', id, queue.length); } }));
fs.writeFileSync(arg('out', 'tests/tmp/walk.json'), JSON.stringify(rows));
