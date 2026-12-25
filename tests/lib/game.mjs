// Shared harness for Neighborhood Airsoft. Boots the game (index.html and its js/ files) in headless Chromium with
// three.js served locally (the CDN can be unreachable in CI and cloud sessions), and gets into the
// bedroom or a scenario. Every test and every playtest script imports this.
//
//   const g = await boot();                  // { page, browser, errs, close }
//   await g.bedroom();                       // title -> NEW GAME -> Mike's room
//   await g.scenario('winnmark_seth_house'); // straight into a match (locks bypassed), past BEGIN
//   await g.spin(600);                       // 600 fixed 1/60 steps of stepGame()
//   await g.shot('seth-house');              // tests/out/seth-house.png
//   boot({ scale: 1.5 })                     // a 1280x720 page drawn at 1920x1080 (scripts/shots, the store screenshots)
//   boot({ draw: true })                     // the game's own loop draws every frame, as it does for a player
//
// 25 Dec 2026: the game's loop steps slowly between a suite's calls and draws nothing (NO_DRAW below). Software GL took
// most of a core to draw a few frames a second nobody looked at. g.shot() and page.screenshot() draw the frame they take,
// and a suite that counts draw calls draws its own (Game.renderer.render(Game.scene, Game.camera)), which still works.
// Anything timing-sensitive is driven with spin(), never waitForTimeout.
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..', '..');
const TMP = path.join(here, '..', 'tmp');
const OUT = path.join(here, '..', 'out');

// Runs in the test's copy of the page, after the game's own files. Only the main loop's draw of the live scene is skipped: a
// draw a suite asks for, a picture of another scene (the map cards) and the small renderers (mirror, workbench, damage
// report) are untouched. The world matrices are still brought up to date, as a draw does, since checks and the game read them.
// Its frames come about eighteen a second, each a 1/60 s step, so between a suite's calls a match moves on about as fast as
// it did when every frame was drawn. All of that matters: at sixty a second what a suite had just set up was over before it
// looked (online's 4 s message, coop's sighting); a loop that skipped steps let a wait end between a frame and its step
// (jump-spots); and steps of a few milliseconds leave kids stuck on walls (taggers). The page's requestAnimationFrame is the
// one paced, so the loop, the game's other frame callbacks and Playwright's waits share a frame, as they do in a real page.
const NO_DRAW = `<script>
(() => {
  const real = tick, r = Game.renderer, draw = r.render;
  THREE.Clock.prototype.getDelta = () => 1 / 60;
  const raf = window.requestAnimationFrame.bind(window), waiting = new Map();
  let ids = 0, last = 0, due = false;
  const frame = now => {
    if (now - last < 50) { raf(frame); return; }
    last = now; due = false;
    for (const [id, cb] of [...waiting]) if (waiting.delete(id)) try { cb(now); } catch (e) { setTimeout(() => { throw e; }); }
  };
  window.requestAnimationFrame = cb => { waiting.set(++ids, cb); if (!due) { due = true; raf(frame); } return ids; };
  window.cancelAnimationFrame = id => { waiting.delete(id); };
  let ticking = false;
  tick = function () { ticking = true; try { real(); } finally { ticking = false; } };
  r.render = function (scene, camera) {
    if (!ticking || scene !== Game.scene) return draw.apply(this, arguments);
    if (scene.autoUpdate) scene.updateMatrixWorld();
    if (!camera.parent) camera.updateMatrixWorld();
  };
})();
</script>
`;

export function localBuild(src = path.join(ROOT, 'index.html'), { draw = true } = {}) {
  fs.mkdirSync(TMP, { recursive: true });
  // v1.126: one file per process, so two suites booting different builds at once can't overwrite each other's copy
  const out = path.join(TMP, `index.local.${process.pid}.html`);
  // v1.355 (D.75): the copy sits in tests/tmp/, so a split build's <script src="js/…"> tags point back at the js/ beside src
  const jsUrl = pathToFileURL(path.join(path.dirname(path.resolve(src)), 'js')).href + '/';
  let html = fs.readFileSync(src, 'utf8').replace(
    /https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/three\.js\/r128\/three\.min\.js/,
    '../vendor/three.min.js').replace(/<script src="js\//g, () => `<script src="${jsUrl}`);
  if (!draw) {
    const end = html.lastIndexOf('</body>');
    if (end < 0) throw new Error('no </body> to put the test copy\'s no-draw script before');
    html = html.slice(0, end) + NO_DRAW + html.slice(end);
  }
  fs.writeFileSync(out, html);
  return out;
}

const PREINSTALLED = '/opt/pw-browsers/chromium';

export async function boot(opts = {}) {
  const file = localBuild(opts.src, { draw: !!opts.draw });
  const launch = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] };
  if (process.env.CHROME) launch.executablePath = process.env.CHROME;
  else if (!fs.existsSync(chromium.executablePath()) && fs.existsSync(PREINSTALLED)) launch.executablePath = PREINSTALLED;
  // v1.129: g.page is a stand-in that forwards to the live page, so a suite that took `const { page } = g` before
  // g.bedroom() follows it if bedroom() has to start a fresh browser (below).
  let browser, cur;
  const errs = [];
  const open = async () => {
    browser = await chromium.launch(launch);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: opts.scale || 1 });
    cur = await ctx.newPage();
    cur.on('pageerror', e => errs.push(e.message.slice(0, 200)));
    await cur.goto('file://' + file);
    await cur.waitForFunction(() => typeof Game !== 'undefined' && typeof stepGame === 'function', null, { timeout: 60000 });
  };
  await open();
  // With the loop drawing nothing, a picture has one frame drawn for it first, inside an animation frame so it is on the
  // page when the shutter goes. (Before a match or the bedroom there is no scene, and the title is the page's own HTML.)
  const shoot = async (...a) => {
    if (!opts.draw) await cur.evaluate(() => new Promise(done => requestAnimationFrame(() => {
      if (Game.scene) Game.renderer.render(Game.scene, Game.camera);
      requestAnimationFrame(() => done());
    })));
    return cur.screenshot(...a);
  };
  const page = new Proxy({}, { get: (_, k) => { if (k === 'screenshot') return shoot; const v = cur[k]; return typeof v === 'function' ? v.bind(cur) : v; } });

  const g = { page, errs };
  Object.defineProperty(g, 'browser', { get: () => browser });
  g.mode = () => page.evaluate(() => Game.mode);
  const toBedroom = async (attempt) => {
    // opts.stallOnce (tests/harness.test.mjs): the first NEW GAME hangs the page's main thread, as the real stall does
    if (opts.stallOnce && attempt === 0) { page.evaluate(() => { for (;;) {} }).catch(() => {}); await new Promise(() => {}); }
    // v1.93: click from inside the page. page.click() sometimes sat in "performing click action" for its
    // full 30 s here (about 1 boot in 8), which crashed the suite before it ran; the mode wait below is the real gate.
    await page.evaluate(() => document.getElementById('startBtn').click());
    // v1.108: NEW GAME opens the bathroom mirror first (D.6); DONE there goes on to the bedroom
    await page.waitForFunction(() => Game.mode === 'bedroom' || Game.mode === 'mirror', null, { timeout: 60000 });
    await page.evaluate(() => { if (Game.mode === 'mirror') document.getElementById('mirrorDoneBtn').click(); });
    await page.waitForFunction(() => Game.mode === 'bedroom', null, { timeout: 60000 });
  };
  // v1.129 (Found in play, the harness stall since v1.110): about 2–4% of boots under load hang in enterBedroom()
  // with the renderer's main thread blocked in native code (v1.123), and Playwright's own timeouts never fire, so
  // the suite sat until run.mjs's 10 minutes; sometimes the browser dies there instead. A Node-side watchdog gives
  // NEW GAME 75 s (a healthy one takes 2–20 s); on a stall or a dead browser it closes it, boots a fresh one and goes
  // again, once. g.bedroom.retries counts the restarts.
  g.bedroom = async () => {
    for (let attempt = 0; ; attempt++) {
      let timer;
      try {
        const ms = opts.bedroomTimeout || 75000;
        await Promise.race([toBedroom(attempt), new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(`NEW GAME stalled for ${ms / 1000} s`)), ms); })]);
        return;
      } catch (e) {
        if (attempt >= 1) throw e;
        console.log(`  (harness: ${e.message.split('\n')[0].slice(0, 120)}; starting a fresh browser)`);
        g.bedroom.retries++;
        await Promise.race([browser.close().catch(() => {}), new Promise(r => setTimeout(r, 15000))]);
        errs.length = 0;
        await open();
      } finally { clearTimeout(timer); }
    }
  };
  g.bedroom.retries = 0;
  g.scenario = async (id) => {
    await page.evaluate(() => { isScenarioUnlocked = () => true; });
    await page.evaluate(id => enterScenario(id), id);
    await page.waitForFunction(() => { const b = document.getElementById('introBeginBtn'); return b && b.offsetParent !== null; }, null, { timeout: 90000 });
    // 29 Oct (builder, issue #199): the page no longer asks headless Chromium for the lock at all (BEGIN, a click in a
    // match, RESUME): a grant can come seconds late and be let go as late, and its events then read as Escape. The
    // canvas's own requestPointerLock is a no-op from the first match on; a test that wants the real one deletes it.
    // From BEGIN until the let-go below has settled, pointerlockchange events (a lock taken before, in the bedroom)
    // are counted and kept from the game (a capture listener on window runs before the game's on document).
    await page.evaluate(() => {
      const c = Game.renderer.domElement;
      if (!Object.prototype.hasOwnProperty.call(c, 'requestPointerLock')) c.requestPointerLock = function () {};
      if (!window.__lockHold) {
        window.__lockHold = { n: 0, hold: false };
        window.addEventListener('pointerlockchange', e => { __lockHold.n++; if (__lockHold.hold) e.stopImmediatePropagation(); }, true);
      }
      __lockHold.n = 0; __lockHold.hold = true;
      document.getElementById('introBeginBtn').click();
    });
    // 18 Oct fix-up: 90 s, as the intro's wait above. BEGIN builds the match (and since v1.269 the kids' route grid):
    // 1-5 s locally for the night Hollow, and CI 86d93e2 timed out at 30 s on idle-ally's fourth match in one page.
    await page.waitForFunction(() => Game.mode === 'scenario', null, { timeout: 90000 });
    // v1.174: updatePlayer moves no one while the mouse is unlocked, and CI's headless Chromium sometimes refuses the
    // pointer lock BEGIN asks for, so a test holding W would stand still (country-club's pool walk, 6 Oct). Tests drive
    // the keys themselves: mark the lock taken. A real pointerlockchange still overwrites it.
    // 28 Oct (builder): headless Chromium does grant the lock at times, and while it is held a long stepGame loop in one
    // evaluate grows the browser by about 70 MB a second (1.4 GB in a 20 s busy loop with the lock, 0 without), so
    // three suites at once ran out of memory ("Target crashed"). Let go of a granted lock quietly (not a pause: the
    // game only pauses when it thought it held the lock), then mark it taken as above.
    // 29 Oct (builder, issue #199): the let-go raced. Under load the grant's and the release's pointerlockchange could
    // both land seconds late (6 s seen), after the 1 s wait had run out and the lock had been marked taken, and the game
    // read the first as Escape: the match sat paused from its start, kids standing (4 of 12 matches in one page here;
    // bellfield, ai-clock, pad-hints and about 26 suites red on main). Besides the no-op above, any lock still held is let
    // go and its events held back until each grant has had its release (10 s at most); then the lock is marked taken
    // and any pause shut.
    await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      for (let i = 0; i < 20 && !document.pointerLockElement && __lockHold.n === 0; i++) await wait(25);
      if (document.pointerLockElement) document.exitPointerLock();
      for (let i = 0; i < 400 && (document.pointerLockElement || __lockHold.n % 2); i++) await wait(25);
      __lockHold.hold = false;
      Game.mouse.locked = true;
      if (Game.paused) closePauseMenu();
    });
  };
  g.spin = (frames, dt = 1 / 60) => page.evaluate(([n, dt]) => { for (let i = 0; i < n && Game.mode !== 'title'; i++) stepGame(dt); return Game.mode; }, [frames, dt]);
  // Screenshots are for looking at, not assertions. Software GL on a slow CI runner can take longer than
  // Playwright's 30 s to capture a heavy scene (smoke, v1.109): wait up to 60 s, then log and carry on.
  g.shot = async (name) => {
    fs.mkdirSync(OUT, { recursive: true }); const f = path.join(OUT, name + '.png');
    try { await page.screenshot({ path: f, timeout: 60000 }); return f; }
    catch (e) { if (e.name !== 'TimeoutError') throw e; console.log(`  (screenshot ${name} timed out; skipped)`); return null; }
  };
  g.close = async () => { await browser.close(); try { fs.unlinkSync(file); } catch {} };
  return g;
}

// tiny assertion helpers so tests read as sentences
export function check(name, cond, detail) {
  const ok = !!cond;
  console.log(`${ok ? '  ok ' : ' FAIL'} ${name}${detail !== undefined ? '  ' + JSON.stringify(detail) : ''}`);
  if (!ok) process.exitCode = 1;
  return ok;
}
