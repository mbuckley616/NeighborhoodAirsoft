// v1.527 (backlog C.9): every team battle played headless by a bot, standing or pushing, under today's Lives rule
// (the kids' 3-5 lives for you, the walk to base) and under the old rule (livesTeamBattle off: one tag and you're out).
//   --npclives N sets every match's lives (yours and the kids') to N, to try a re-tune before making it. Not a suite: a
//   measure for before and after; tests/tmp/ is a good place for --out. Each round is about 9 s on one browser.
//   node scripts/lives-measure.mjs --rounds 2 --workers 4 --out tests/tmp/lives.json [--ids a,b] [--styles stand,push] [--rules lives,old]
import { boot } from '../tests/lib/game.mjs';
import { spawn } from 'child_process';
import fs from 'fs';
import { fileURLToPath } from 'url';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const ROUNDS = +arg('rounds', 2), CAP = +arg('cap', 180);
const NPCL = arg('npclives', '');
const STYLES = arg('styles', 'stand,push').split(','), RULES = arg('rules', 'lives,old').split(',');

async function worker(ids) {
  const g = await boot(); const { page } = g;
  await g.bedroom();
  await page.evaluate(() => { Game.renderer.render = () => {}; window.__ltb = livesTeamBattle; });
  for (const id of ids) for (const rule of RULES) for (const style of STYLES) for (let r = 0; r < ROUNDS; r++) {
    if (NPCL) await page.evaluate(([id, n]) => { SCENARIOS[id].npcLives = n; }, [id, +NPCL]);
    await page.evaluate(rule => { livesTeamBattle = rule === 'old' ? () => false : __ltb; Game.persist.bag = 9999; }, rule);
    try { await g.scenario(id); } catch (e) { console.log(JSON.stringify({ id, rule, style, err: String(e).slice(0, 120) })); continue; }
    await page.evaluate(style => {
      const P = Game.player, PUSH = style === 'push';
      const REACT = 0.4 + Math.random() * 0.2;
      const B = window.__bot = { t: 0, outcome: null, lost: [], lastLives: P.livesLeft, see: null, acq: 0, lastSeen: -9, ex: 0, ey: 0,
        reloadT: 0, lastPress: -9, yaw: P.yaw, pitch: 0, stuckP: { x: P.pos.x, z: P.pos.z }, stuckT: 0, sideT: 0, sideKey: 'KeyA', tags: 0, sides: null };
      if (!window.__origEnd) { window.__origEnd = endScenario; endScenario = function (o) { if (window.__bot && __bot.outcome == null) __bot.outcome = o; return __origEnd.apply(this, arguments); }; }
      B.drop = (T) => { let y = 0, vy = 0; const h = 1 / 200; for (let t = 0; t < T; t += h) { vy += (8.5 * Math.max(0, 1 - t * 1.5) - 9.8) * h; y += vy * h; } return y; };
      B.hold = (D, dy) => { const v = Game.gun.muzzleVelocity || 30; let p = Math.atan2(dy, D); for (let k = 0; k < 4; k++) p = Math.atan2(dy - B.drop(D / (v * Math.cos(p))), D); return p; };
      B.press = () => { if (!Game.mouseLMB) { Game.mouseLMB = true; onLmbDown(); } };
      B.release = () => { if (Game.mouseLMB) { Game.mouseLMB = false; Game.lmbConsumed = false; onLmbUp(); } };
      const foes = () => Game.scenario.enemies.filter(e => e.team !== 'player' && e.health > 0 && e.state !== 'retreating' && !e._goingHome);
      B.sides = { you: Game.scenario.enemies.filter(e => e.team === 'player').length + 1, them: Game.scenario.enemies.filter(e => e.team !== 'player').length };
      const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
      B.step = () => {
        const dt = 1 / 60; B.t += dt;
        for (const k of ['KeyW', 'KeyA', 'KeyD', 'ShiftLeft']) Game.keys[k] = false;
        const cam = { x: P.pos.x, y: P.pos.y + P.eyeOffset, z: P.pos.z };
        let tgt = null, best = 1e9, near = null, nd = 1e9;
        if (!P._goingHome) for (const e of foes()) {
          const v = combatantView(e), d = Math.hypot(e.pos.x - cam.x, e.pos.z - cam.z);
          if (d < nd) { nd = d; near = e; }
          if (d < best && d < 70 && hasLineOfSight(cam.x, cam.y, cam.z, e.pos.x, v.chestY, e.pos.z, P.obstacles)) { best = d; tgt = { e, y: v.chestY }; }
        }
        let moveYaw = null;
        if (P._goingHome) { const h = Game.scenario.playerHome || Game.scenario.playerStart.pos; moveYaw = Math.atan2(-(h.x - P.pos.x), -(h.z - P.pos.z)); P.yaw = moveYaw; }
        else if (tgt) {
          const dx = tgt.e.pos.x - cam.x, dz = tgt.e.pos.z - cam.z, dy = tgt.y - cam.y;
          const yaw = Math.atan2(-dx, -dz), pitch = B.hold(Math.hypot(dx, dz), dy);
          if (B.t - B.lastSeen > 0.5) { B.acq = B.t; B.ex = (Math.random() - 0.5) * 0.06; B.ey = (Math.random() - 0.5) * 0.04; B.yaw = yaw; B.pitch = pitch; }
          B.lastSeen = B.t;
          const settle = B.t - B.acq, amp = 0.005 + 0.025 * Math.exp(-settle / 0.5), th = 0.3;
          const n = () => { let u = 0; for (let i = 0; i < 6; i++) u += Math.random(); return (u - 3) / Math.sqrt(0.5); };
          B.ex += -B.ex * dt / th + amp * Math.sqrt(2 * dt / th) * n(); B.ey += -B.ey * dt / th + amp * 0.7 * Math.sqrt(2 * dt / th) * n();
          B.yaw += wrap(yaw - B.yaw) * Math.min(1, dt / 0.1); B.pitch += (pitch - B.pitch) * Math.min(1, dt / 0.1);
          P.yaw = B.yaw + B.ex; P.pitch = B.pitch + B.ey;
          if (B.t - B.acq < REACT) tgt = null;
        } else if (PUSH && near && B.t > 2.5) { moveYaw = Math.atan2(-(near.pos.x - P.pos.x), -(near.pos.z - P.pos.z)); P.yaw = moveYaw; P.pitch = 0; }
        if (moveYaw !== null) {
          Game.keys.KeyW = true;
          if (B.sideT > 0) { Game.keys[B.sideKey] = true; B.sideT -= dt; }
          B.stuckT += dt;
          if (B.stuckT > 1.5) {
            if (Math.hypot(P.pos.x - B.stuckP.x, P.pos.z - B.stuckP.z) < 1) { B.sideT = 1.2; B.sideKey = Math.random() < 0.5 ? 'KeyA' : 'KeyD'; B.unstick = (B.unstick || 0) + 1; }
            B.stuckT = 0; B.stuckP = { x: P.pos.x, z: P.pos.z };
          }
        }
        P.adsTarget = tgt || (B.t - B.lastSeen < 1) ? 1 : 0;
        const gun = Game.gun;
        if (P._goingHome) B.release();
        else if (gun.ammo <= 0 && !gun.jammed) {
          B.release(); if (B.reloadT <= 0) B.reloadT = 0.6 + 0.4 * getReloadMult(gun.type);
          B.reloadT -= dt; if (B.reloadT <= 0) { gun.ammo = gun.maxAmmo; gun.cocked = false; gun.cockProgress = 0; B.reloadT = 0; }
        } else if (gun.jammed) { B.release(); Game.keys.KeyR = true; }
        else {
          Game.keys.KeyR = false;
          if (!gun.cocked) { if (!gun.cockReleasing && gun.fireCooldown <= 0) { if (gun.cockProgress >= 0.97) B.release(); else if (Game.mouseLMB && Game.lmbConsumed) B.release(); else if (!Game.mouseLMB) { Game.lmbConsumed = false; B.press(); } } }
          else if (tgt) { if (gun.fireMode === 'auto') B.press(); else if (Game.mouseLMB) B.release(); else if (B.t - B.lastPress >= 0.16) { B.press(); B.lastPress = B.t; } }
          else B.release();
        }
        stepGame(dt);
        if (Game.mode === 'scenario' && P.livesLeft !== B.lastLives) { if (P.livesLeft < B.lastLives) B.lost.push(+B.t.toFixed(1)); B.lastLives = P.livesLeft; }
      };
    }, style);
    let mode = 'scenario';
    for (let T = 0; mode === 'scenario' && T < CAP; T++) mode = await page.evaluate(() => { for (let i = 0; i < 60 && Game.mode === 'scenario'; i++) __bot.step(); return Game.mode; });
    const out = await page.evaluate(() => {
      Game.mouseLMB = false; for (const k of ['KeyW', 'KeyA', 'KeyD', 'KeyR']) Game.keys[k] = false;
      const B = __bot, alive = (Game.scenario.enemies || []).filter(e => e.health > 0);
      return { t: +B.t.toFixed(1), outcome: B.outcome, lost: B.lost, lives: Game.player.livesLeft, sides: B.sides, unstick: B.unstick || 0,
        left: Game.mode === 'scenario' ? { you: alive.filter(e => e.team === 'player').length, them: alive.filter(e => e.team !== 'player').length } : null };
    });
    console.log(JSON.stringify({ id, rule, style, ...out }));
    if (mode === 'scenario') await page.evaluate(() => endScenario('lose'));
    await page.evaluate(() => { if (Game.mode !== 'bedroom' && typeof enterBedroom === 'function') try { enterBedroom(); } catch (e) {} });
  }
  await g.close();
}

const w = process.argv.indexOf('--worker');
if (w > 0) { await worker(process.argv[w + 1].split(',')); process.exit(0); }

let ids = arg('ids') ? arg('ids').split(',') : null;
if (!ids) {
  const g = await boot(); await g.bedroom();
  ids = await g.page.evaluate(() => Object.keys(SCENARIOS).filter(id => livesTeamBattle(id)));
  await g.close();
}
console.error(ids.length, 'matches');
const rows = [], self = fileURLToPath(import.meta.url), queue = ids.slice();
const pass = ['--rounds', String(ROUNDS), '--cap', String(CAP), '--styles', STYLES.join(','), '--rules', RULES.join(','), ...(NPCL ? ['--npclives', NPCL] : [])];
const run = id => new Promise(res => {
  const p = spawn(process.execPath, [self, '--worker', id, ...pass]);
  let buf = '';
  p.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.startsWith('{')) { rows.push(JSON.parse(l)); console.error(l); } } });
  p.stderr.on('data', d => process.stderr.write(d));
  p.on('close', res);
});
await Promise.all(Array.from({ length: +arg('workers', 4) }, async () => { while (queue.length) await run(queue.shift()); }));
if (arg('out')) fs.writeFileSync(arg('out'), JSON.stringify(rows));
