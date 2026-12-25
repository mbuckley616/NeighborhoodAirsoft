// v1.570 (itch.io, splooby: "HOW ... DO I RELOAD, I HAVE SPARE MAGS IN MY INVENTORY"; Michael, 23 Dec): reloading by hand.
// One match in the AR with two spare mags and a speed loader. Checked: out of BBs, the prompt names both ways and their
// slots; nothing reloads from the gun itself, by the trigger or by R; the other mag takes a 2 s hold, and letting go part
// way swaps nothing; the loader takes the mag out, pushes five BBs at a time, and the gun does nothing until the mag is
// back in; either way you rack it yourself; nothing to load, no prompt. Then the picture: every gun a spare can be bought
// for has its swap, and every gun its mag in one hand and the loader in the other; at rest all of it is where it was.
import { boot, check } from './lib/game.mjs';
const g = await boot(); const { page } = g;
await g.bedroom();
await page.evaluate(() => {
  const P = Game.persist;
  P.owned.ar = true; P.equipped.gun = 'ar'; P.bag = 2000; P.slotsUnlocked = 4; getUnlockedSlotCount = () => 4;
  P.speedLoaders = []; buySpeedLoader('sl_50');
  P.loadoutSlots = [{ kind: 'gun', refId: 'ar' }, { kind: 'spare_mag', refId: 'spare_mag_ar' }, { kind: 'spare_mag', refId: 'spare_mag_ar' }, { kind: 'speed_loader', refId: P.speedLoaders[P.speedLoaders.length - 1].id }];
});
await g.scenario('winnmark_seth_house');
const r = await page.evaluate(() => {
  Game.player.maxHits = 999; for (const e of Game.scenario.enemies) e.noFire = true;
  const G = Game.gun, H = Game.held, out = {};
  const spin = (n) => { for (let i = 0; i < n; i++) stepGame(1 / 60); };
  const down = () => { Game.mouseLMB = true; onLmbDown(); }, up = () => { Game.mouseLMB = false; Game.lmbConsumed = false; onLmbUp(); };
  const key = (code) => { document.dispatchEvent(new KeyboardEvent('keydown', { code })); document.dispatchEvent(new KeyboardEvent('keyup', { code })); };
  const el = document.getElementById('reloadPrompt');
  const prompt = () => el.style.display === 'none' ? '' : el.querySelector('.rp-line').textContent;
  const at = () => ({ ammo: G.ammo, slot: H.slotIdx, using: H.using, cocked: G.cocked, prompt: prompt(), spare: { ...G.spareAmmo } });
  const set = (ammo, a, b, cocked) => { up(); spin(40); H.slotIdx = 0; G.ammo = ammo; G.cocked = cocked; G.jammed = false; G.fireCooldown = 0; G.spareAmmo[1] = a; G.spareAmmo[2] = b; updateAmmoHud(); spin(1); };
  const loader = Game.persist.speedLoaders[0];
  const until = (f, max = 900) => { let n = 0; while (!f() && n < max) { spin(1); n++; } return n / 60; };
  const all = () => el.style.display === 'none' ? '' : el.textContent.replace(/\s+/g, ' ').trim();
  spin(5);
  out.ready = all();
  // the last BB fired: the prompt. Holding LMB on the gun, and R, load nothing
  set(1, 10, 25, true); down(); up(); spin(1);
  out.dry = all(); out.status = document.getElementById('ammoStatus').textContent; out.hint = document.getElementById('loadoutHint').textContent;
  down(); spin(180); up(); spin(30); key('KeyR'); spin(60); out.gunOnly = at();
  set(1, 25, 0, true); down(); spin(180); out.heldOn = at(); up();
  // the other mag
  set(0, 10, 25, false); key('Digit3'); spin(30); out.inHand = at(); out.inHandAll = all(); out.gunUp = fpGun.visible && !fpMag.visible && fpGun.userData.magRig.handNode.visible;
  down(); out.secs = until(() => !H.using); out.full = at(); spin(90); out.heldOver = at(); up(); spin(20);
  out.rackPrompt = prompt(); down(); spin(90); up(); spin(30); out.racked = at();
  // let go part way
  set(0, 25, 0, false); key('Digit2'); spin(30); down(); spin(60); up(); spin(5); out.letGo = at();
  // the loader
  set(0, 0, 0, false); loader.currentBBs = 50; updateAmmoHud(); spin(20); out.onlyLoader = all();
  key('Digit4'); down(); spin(20); up(); out.early = at(); out.outSecs = 20 / 60 + until(() => G._loadK >= 1); spin(1); out.loaderPrompt = prompt(); out.hands = fpLoader.visible && !fpGun.visible && fpLoader.userData.fpHands.l.length === 3 && fpLoader.userData.fpHands.l[0].parent.name === 'loadMag';
  down(); up(); spin(40); out.onePush = G.ammo;
  down(); out.pushSecs = until(() => !H.using); up(); spin(2); out.fed = at(); out.left = loader.currentBBs;
  key('Digit1'); spin(5); { const s = Game.scenario.stats.shots; down(); spin(5); up(); out.stillOut = { cocked: G.cocked, prog: G.cockProgress, shots: Game.scenario.stats.shots - s, prompt: prompt() }; }
  out.backSecs = 10 / 60 + until(() => !(G._loadK > 0)); spin(20); out.back = at(); down(); spin(90); up(); spin(30); out.back.ready = G.cocked;
  // a cocked gun with its mag out does not fire
  set(9, 0, 0, true); key('Digit4'); spin(60); key('Digit1'); spin(12); { const s = Game.scenario.stats.shots; down(); up(); spin(2); out.dryFire = Game.scenario.stats.shots - s; } spin(60);
  // nothing left
  set(0, 0, 0, false); loader.currentBBs = 0; updateAmmoHud(); spin(1); out.none = all(); out.noneStatus = document.getElementById('ammoStatus').textContent;
  return out;
});
console.log('   seconds:', JSON.stringify({ swap: r.secs, out: r.outSecs, push: r.pushSecs, back: r.backSecs }));
check('a ready gun has no prompt', r.ready === '', r.ready);
check('out of BBs: the prompt offers the fullest other mag OR the speed loader, by slot', r.dry === 'Out of BBs3 Switch to your other mag 25 BBsor4 Load this mag with the speed loader 50 BBs'
  && r.status === 'MAG EMPTY · SWITCH MAGS OR LOAD IT' && /other mag, or load/.test(r.hint), r);
check('nothing reloads from the gun itself: not a hold, not R, not the trigger still held', r.gunOnly.ammo === 0 && r.gunOnly.slot === 0 && r.gunOnly.spare[2] === 25 && r.heldOn.ammo === 0 && r.heldOn.spare[1] === 25, { g: r.gunOnly, h: r.heldOn });
check('the other mag\'s slot: the gun up with a hand on its mag, and "Hold LMB to switch mags"', r.gunUp && r.inHand.ammo === 0 && r.inHand.prompt === 'Hold LMB to switch mags', r.inHand);
check('the swap takes 2 s of hold; the old mag goes in the pouch', Math.abs(r.secs - 2) < 0.05 && r.full.ammo === 25 && r.full.spare[2] === 0 && r.full.spare[1] === 10 && r.full.slot === 0, { s: r.secs, f: r.full });
check('the same hold does not go on to rack it; let go, a prompt, then you rack it', !r.heldOver.cocked && /^Hold LMB to pull/.test(r.rackPrompt) && r.racked.cocked && r.racked.prompt === '', r);
check('let go part way: no BBs moved', r.letGo.ammo === 0 && r.letGo.spare[1] === 25 && !r.letGo.using, r.letGo);
check('no other mag: the prompt offers the loader alone', r.onlyLoader === 'Out of BBs4 Load this mag with the speed loader 50 BBs', r.onlyLoader);
check('the loader: about 0.9 s to get the mag out, and nothing goes in before that', Math.abs(r.outSecs - 0.9) < 0.05 && r.early.ammo === 0 && r.loaderPrompt === 'Hold LMB to push BBs in', r);
check('the mag in one hand and the loader in the other, the gun out of view', r.hands);
check('a click is one push, five BBs; the 20 after it take four more', r.onePush === 5 && r.fed.ammo === 25 && r.left === 25 && Math.abs(r.pushSecs - 4 * 0.34) < 0.06, r);
check('full: the prompt sends you back to the gun', r.fed.prompt === 'The mag\'s full. 1 to put it back in', r.fed.prompt);
check('the gun neither racks nor fires until the mag is back in, about 0.7 s', !r.stillOut.cocked && r.stillOut.prog === 0 && r.stillOut.shots === 0 && r.stillOut.prompt === 'Putting the mag back in…' && r.dryFire === 0 && Math.abs(r.backSecs - 0.7) < 0.05, r.stillOut);
check('then you rack it', r.back.ammo === 25 && !r.back.cocked && /^Hold LMB to pull/.test(r.back.prompt) && r.back.ready, r.back);
check('nothing to load: no prompt, and the box says forfeit as before', r.none === '' && r.noneStatus === 'MAG EMPTY · F TO FORFEIT', r.none);

const pic = await page.evaluate(() => {
  const bad = [], kinds = {};
  Game.persist.look.top = Object.keys(KID_TOPS).find(k => KID_TOPS[k].kind === 'hoodie'); syncFpHandLook();   // in sleeves, before these guns are built
  Game.mouseLMB = false; Game.held.slotIdx = 0; Game.player.ads = 0;
  const V = (o) => o.getWorldPosition(new THREE.Vector3());
  // what the shop calls its spare, and what the hand should have in it
  const sold = (l) => /Shell|Tin|Bottle| BBs/.test(l) ? 'none' : /Cylinder/.test(l) ? 'cylinder' : 'mag';
  for (const gt of new Set(Object.values(MAG_GUN_FIT))) {
    if (fpGun) fpGun.visible = false;
    Game.gun.type = gt; fpGun = getOrBuildFPGun(gt); fpGun.userData.kick = 0;
    const rig = fpGun.userData.magRig, H = fpGun.userData.fpHands;
    if (!rig) { bad.push(gt + ': no swap'); continue; }
    const pose = (v, tail) => { Game.gun._swapV = v; Game.gun._swapTail = tail; updateHeldMesh(0); Game.camera.updateMatrixWorld(true); };
    const mag = rig.stick || rig.node.children[0];
    pose(0, 0); const m0 = mag && V(mag), l0 = V(H.l[0]), g0 = V(fpGun);
    if (rig.handNode.visible) bad.push(gt + ': the swap hand shows at rest');
    if ([H.mag, H.r, H.l].some(h => h[1].material !== FP_HAND_MATS.sleeve)) bad.push(gt + ': a bare arm in a hoodie');
    pose(0.46, 0); const m1 = mag && V(mag);
    if (mag && m1.distanceTo(m0) < 0.3) bad.push(gt + ': the mag stays in');
    pose(0.3, 0); if (!rig.handNode.visible) bad.push(gt + ': no hand on it');
    pose(0, 0.5); pose(0, 0);
    if (mag && V(mag).distanceTo(m0) > 1e-6) bad.push(gt + ': the mag is not back');
    if (V(H.l[0]).distanceTo(l0) > 1e-6) bad.push(gt + ': the off hand is not back');
    if (V(fpGun).distanceTo(g0) > 1e-6) bad.push(gt + ': the gun is not back');
    if (rig.stick && rig.stick.visible) bad.push(gt + ': the grip mag shows at rest');
    if (rig.node.position.length() > 1e-6 || Math.abs(rig.node.rotation.y) > 1e-6) bad.push(gt + ': the cylinder is not shut');
    const label = GUN_MAGS[gt].spares[0].label; if (sold(label) !== rig.kind) bad.push(gt + ': "' + label + '" is drawn as ' + rig.kind);
    kinds[gt] = rig.kind;
  }
  // every gun there is: its mag in one hand under the loader in the other, the gun back at rest after
  Game.held.slotIdx = 3; Game.gun._swapV = Game.gun._swapTail = 0;
  let loads = 0;
  for (const gt of GUN_ORDER) {
    if (fpGun) fpGun.visible = false;
    Game.gun.type = gt; fpGun = getOrBuildFPGun(gt); fpGun.userData.kick = 0;
    const pose = (k) => { Game.gun._loadK = k; Game.held.slotIdx = k > 0 ? 3 : 0; updateHeldMesh(0); Game.camera.updateMatrixWorld(true); };
    pose(0); const g0 = V(fpGun);
    pose(1);
    const G = fpGun.userData.loadMag, tip = fpLoader.localToWorld(new THREE.Vector3(0, 0, -0.125));
    const shown = []; fpLoader.children.forEach(o => { if (o.name === 'loadMag' && o.visible) shown.push(o); });
    if (!fpLoader.visible || fpGun.visible || shown.length !== 1 || shown[0] !== G) bad.push(gt + ': loading does not show its own mag alone');
    let near = 9, n = 0; const p = new THREE.Vector3();
    G.children[0].traverse(o => { const a = o.isMesh && o.geometry.attributes.position; if (!a) return; if (!o.visible) bad.push(gt + ': a piece of the mag is hidden'); for (let i = 0; i < a.count; i++) { n++; near = Math.min(near, p.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).distanceTo(tip)); } });
    if (!n || near > 0.05) bad.push(gt + ': the nozzle is ' + near.toFixed(3) + ' from the mag');
    if (G.userData.hand[1].material !== FP_HAND_MATS.sleeve) bad.push(gt + ': a bare arm on the mag in a hoodie');
    pose(0); if (fpLoader.visible || !fpGun.visible || V(fpGun).distanceTo(g0) > 1e-6) bad.push(gt + ': not back after loading');
    loads++;
  }
  return { bad, loads, n: Object.keys(kinds).length, kinds: Object.entries(kinds).filter(k => k[1] !== 'mag').map(k => k.join(' ')) };
});
check('every gun with a spare to buy shows that spare going in, every gun its mag under the loader, and all come back to rest', pic.bad.length === 0 && pic.loads === 50 && pic.n > 40 && pic.kinds.length === 4, pic);
check('no page errors', g.errs.length === 0, g.errs);
await g.close();
