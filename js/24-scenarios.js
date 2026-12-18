
// ---------------------------------------------------------------------
// REGIONS — neighborhoods, each containing one or more streets/maps
// ---------------------------------------------------------------------
const REGIONS = {
  horseshoe_bend: {
    name: 'Horseshoe Bend',
    streets: { winnmark_ct: "Winnmark Court", wayt_rd: "Wayt Road", willow_bend_cc: 'Willow Bend Country Club' },   // v1.157: + the country club
    // Approximate compass position relative to Mike's house (Sentinel) — used later for the world map
    direction: 'south',
  },
  sentinel: {
    name: 'Sentinel on the River',
    streets: { bunratty_ct: 'Bunratty Court' },
    direction: 'home',
  },
  east_roswell: {
    name: 'East Roswell',
    streets: { ridgestone_ct: 'Ridgestone Court', the_hollow: 'Battleground - Chattahoochee River', riverside_market: 'Riverside Market', hollins_ridge_high: 'Hollins Ridge High', riverside_market_inside: 'Inside Riverside Market' },   // v1.102: + the market lot; v1.155: + the high school; v1.159: + inside the store
    direction: 'east',
  },
  northcliff: {
    name: "Northcliff / Martin's Landing",
    streets: { northcliff_trace: 'Northcliff Trace', stoneglen_close: 'Stoneglen Close', bellfield_ct: 'Bellfield Court', northcliff_pool: 'Northcliff Pool' },   // v1.317: the pool
    direction: 'north',
  },
};

// ---------------------------------------------------------------------
// SCENARIOS — combat encounters. Builder fn refs are resolved at call time
// (so the build functions can be defined later in the file without hoisting headaches).
// ---------------------------------------------------------------------
// Fields:
//   region/street: where on the world map
//   name:          short location label ("Seth's Backyard")
//   scenarioName:  the matchup name ("Just You and Seth")
//   desc:          intro card description
//   enemies:       array of character IDs (resolved against CHARACTERS at build time)
//   builderFn:     function name (looked up via window[name] when scenario starts)
//   rewards:       { win, lose } in dollars (RAW; payouts are scaled by
//                  scaledReward() — see below — so these stay human-readable)
//   playerLives:   how many hits the player can take (default 1 — one hit and
//                  you're out; armor/head protection add bonus hits on top)
//   armorMult:     hit count multiplier for ALL enemies in this scenario (default 1; e.g. 2 = jackets)
// ---------------------------------------------------------------------
// v1.28g: scenario rewards are dialed down 10x and rounded UP to the next whole
// dollar (the raw `rewards` values above were too generous). One helper, used by
// BOTH the payout in endScenario AND the world-map preview, so what the map
// promises is exactly what you get.
function scaledReward(v) { return Math.ceil((v || 0) / 10); }

// ---------------------------------------------------------------------
// v1.39: SCENARIO BRIEFING — a single source of truth for "who's in this
// scenario, what are they carrying, how many lives does everyone have."
// Derived purely from the SCENARIOS data table (NOT the live spawned
// enemies), so it's available BEFORE the scene is built — used by the
// pre-start details popup, the loading screen, and the result modal.
//
// Returns:
//   { player: {lives}, allies: [...combatant], enemies: [...combatant],
//     winCondition, timerSec, scenarioType, ffa, name, scenarioName, desc,
//     timeOfDay }
// where each combatant is { name, charId, gun, lives }.
// ---------------------------------------------------------------------
function describeWinCondition(sc) {
  if (sc.tutorial === 'squad') return 'Run your squad — give an order, use the speed loader, tag all three';   // v1.324 (D.61)
  if (sc.tutorial) return 'Learn the ropes — tag the practice targets';   // v1.57
  if (sc.vip) return 'Tag their VIP, keep yours safe — everyone else comes back';   // v1.170
  if (sc.ctf) return `Carry their flag home to yours — first to ${sc.ctf.toWin || 2}${sc.ctf.clock ? `, or most flags in ${Math.floor(sc.ctf.clock / 60)}:${String(sc.ctf.clock % 60).padStart(2, '0')}` : ''}; everyone comes back`;   // v1.189; v1.191: the clock
  switch (sc.winCondition) {
    case 'survive_timer':    return `Hold out for ${sc.timerSec || 90}s — they respawn, so just survive`;
    case 'survive_untagged': return `Stay untagged for ${sc.timerSec || 90}s`;
    case 'last_team_standing': return (sc.ffa ? 'Last kid standing' : 'Last team standing') +
      (sc.pickup && sc.pickup.clock ? `, or most lives left at ${pickupClockText(sc.pickup.clock)}` : '');   // v1.204
    case 'kill_all':
    default:                 return 'Tag everyone out';
  }
}

// How many lives a given enemySetup entry has, mirroring the spawn-loop logic
// in enterScenario (per-kid `lives` → team-battle/FFA `npcLives` (default 3 for
// team battles) → otherwise a single hit).
function setupEntryLives(sc, es) {
  if (typeof es.lives === 'number') return es.lives;
  const isTeamBattle = (sc.winCondition === 'last_team_standing') && !sc.ffa;
  const ffaWithLives = sc.ffa && (typeof sc.npcLives === 'number');
  if (isTeamBattle || ffaWithLives) {
    return (typeof sc.npcLives === 'number') ? sc.npcLives : 3;
  }
  return 1;
}

// v1.349 (Found in play, critic v1.337): a briefing's "Four a side" is the match as first written; your crew (v1.274-
// v1.275) changes the sides, so the count is read from the sides as built: "Six a side", or "Six of you against seven"
const SIDE_WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
function sideCountDesc(scenarioId, desc) {
  if (!desc) return desc;
  // v1.532 (C.10): a hold your crew plays once you have one carries a `crewDesc`, written for you all holding together;
  // before Eric joins (NO CREW YET) the solo briefing stands
  const scD = SCENARIOS[scenarioId];
  if (scD && scD.crewDesc && desc === scD.desc && matchType(scenarioId) === 'crew') desc = scD.crewDesc;
  const all = crewSetup(scenarioId) || [], setup = all.filter(es => !es.clutchOut);   // v1.393: a CLUTCH crew is out, and its line says so
  const ours = setup.filter(es => es.team === 'player').length + 1, theirs = setup.length - ours + 1;
  const word = n => SIDE_WORDS[n] || String(n);
  const cap = w => w.charAt(0).toUpperCase() + w.slice(1);
  const says = ours === theirs ? `${word(ours)} a side` : `${word(ours)} of you against ${word(theirs)}`;
  const counted = /\b(One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Eleven|Twelve) a side\b/;
  if (counted.test(desc)) return desc.replace(counted, cap(says));
  if (/\b(One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Eleven|Twelve) of you against\b/.test(desc)) return desc;   // written as built already
  return desc + crewChangeLine(scenarioId, all, says);   // v1.360
}
// v1.360 (Found in play, critic v1.353): a briefing with no count in it still names the sides as first written ("You
// and Sean against the brothers, Ryan and Mitchell") while your crew changes them (3 v 3 with Owen and Priya). When the
// sides as built differ from the written ones, one line after it says who is in and how many: "Today it's three a
// side: Owen is with you, and Priya is with them."
function crewChangeLine(scenarioId, setup, says) {
  const sc = SCENARIOS[scenarioId];
  const written = new Map((sc.enemySetup || []).map(es => [es.charId, es.team === 'player' ? 'ours' : 'theirs']));
  const built = new Map(setup.map(es => [es.charId, es.clutchOut ? 'out' : es.team === 'player' ? 'ours' : 'theirs']));   // v1.393: CLUTCH's out kids
  const groups = { withYou: [], withThem: [], toYou: [], toThem: [], out: [] };
  const name = id => (CHARACTERS[id] && CHARACTERS[id].name) || id;
  for (const [id, side] of built) {
    if (side === 'out') continue;   // v1.393: the type's line says they're out
    const was = written.get(id);
    if (!was) groups[side === 'ours' ? 'withYou' : 'withThem'].push(name(id));
    else if (was !== side) groups[side === 'ours' ? 'toYou' : 'toThem'].push(name(id));
  }
  for (const id of written.keys()) if (!built.has(id)) groups.out.push(name(id));
  const list = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0];
  const is = a => a.length > 1 ? 'are' : 'is';
  const parts = [];
  if (groups.withYou.length) parts.push(`${list(groups.withYou)} ${is(groups.withYou)} with you`);
  if (groups.toYou.length) parts.push(`${list(groups.toYou)} ${is(groups.toYou)} on your side today`);
  if (groups.withThem.length) parts.push(`${list(groups.withThem)} ${is(groups.withThem)} with them`);
  if (groups.toThem.length) parts.push(`${list(groups.toThem)} ${is(groups.toThem)} on their side today`);
  if (groups.out.length) parts.push(`${list(groups.out)} ${groups.out.length > 1 ? 'aren’t' : 'isn’t'} playing`);
  if (!parts.length) return '';
  return ` Today it’s ${says}: ${list(parts)}.`;
}

function getScenarioBriefing(scenarioId) {
  const sc = SCENARIOS[scenarioId];
  if (!sc) return null;
  const allies = [];
  const enemies = [];
  const setup = crewSetup(scenarioId) || [];   // v1.274 (D.28 step 2): your crew's sides
  for (const es of setup) {
    const ch = CHARACTERS[es.charId];
    const combatant = {
      name: ch ? ch.name : es.charId,
      charId: es.charId,
      gun: getGunDisplayName(es.weapon || 'pistol'),
      gunType: es.weapon || 'pistol',
      lives: setupEntryLives(sc, es),
      vip: !!es.vip,   // v1.170
      crew: es.team === 'player' && crewMembers().includes(es.charId),   // v1.274
      out: !!es.clutchOut,   // v1.393 (D.57 step 1): CLUTCH, out on the sideline from the start
    };
    if (es.team === 'player') allies.push(combatant);
    else enemies.push(combatant);
  }
  // Legacy scenarios with no enemySetup default to a single pistol enemy.
  if (setup.length === 0) {
    enemies.push({ name: 'Opponent', charId: null, gun: getGunDisplayName('pistol'), gunType: 'pistol', lives: 1 });
  }
  // Player lives: scenario base + worn armor bonus (matches startScenario).
  const baseLives = (typeof sc.playerLives === 'number') ? sc.playerLives : 1;
  let armorBonus = 0;
  try { armorBonus = getArmorBonusHits(); } catch (e) { armorBonus = 0; }
  return {
    player: { lives: baseLives + armorBonus, baseLives, armorBonus, respawns: !!(sc.vip || sc.ctf) },   // v1.170: you come back in VIP; v1.189: and in capture the flag
    // v1.509 (D.104): a team battle's lives for you, each one your whole hit pool, and a tag walks you back
    teamLives: livesTeamBattle(scenarioId) ? livesTeamBattleLives(scenarioId) : 0,
    allies, enemies,
    winCondition: sc.winCondition || 'kill_all',
    winConditionText: describeWinCondition(sc),
    timerSec: sc.timerSec || null,
    scenarioType: sc.scenarioType || 'skirmish',
    ffa: !!sc.ffa,
    name: sc.name || '',
    scenarioName: sc.scenarioName || '',
    desc: sideCountDesc(scenarioId, sc.desc || ''),   // v1.349: the count a side as built
    timeOfDay: sc.timeOfDay === 'night' ? 'night' : 'day',
    rival: isRivalMatch(scenarioId) ? rivalScore() : null,   // v1.196: Seth's crew, and the summer's score against them
    captain: captainOfMatch(scenarioId),                      // v1.401 (D.57 step 3): the zone's captain's crew, and its score
    captainScore: captainOfMatch(scenarioId) ? captainScore(captainOfMatch(scenarioId)) : null,
    tutorial: !!sc.tutorial,                                  // v1.200: no crew name over Seth in the tutorial
    // v1.274 (D.28 step 2): a team match takes your crew; who you left out
    crewMatch: crewTeamMatch(scenarioId) && crewMembers().length > 0,   // v1.524 (D.106): no CLUTCH any more, so nobody is out to bench
    benched: crewTeamMatch(scenarioId) ? crewMembers().filter(id => crewBench.has(id)).map(id => CHARACTERS[id].name) : [],
    // v1.393 (D.57 step 1): the match's type, its chip and its one line (why your crew plays, or why not)
    matchType: matchType(scenarioId),
    matchTypeLine: matchTypeLine(scenarioId, setup),
  };
}

// Build the inner HTML for a briefing roster (allies + enemies + lives + the
// player's own life count). Shared by the pre-start popup and loading screen.
function renderBriefingRosterHTML(brief, opts) {
  if (!brief) return '';
  const bench = !!(opts && opts.bench && brief.crewMatch);   // v1.274: the pre-match briefing can bench a crew kid
  const youGun = getGunDisplayName(Game.persist.equipped.gun);
  const lifeStr = n => n >= 99 ? 'comes back' : `${n} ${n === 1 ? 'life' : 'lives'}`;   // v1.170: VIP's ∞
  if (opts && opts.lineup) return renderBriefingLineupHTML(brief, bench, lifeStr, youGun);   // v1.298 (D.54)
  const livesOf = c => c.out ? 'already out' : lifeStr(c.lives);   // v1.393: CLUTCH
  const row = (c, side) =>
    `<div class="brief-combatant ${side}">
       <span class="brief-name">${c.name}${c.vip ? ' ★ VIP' : ''}</span>
       <span class="brief-gun">${c.gun}</span>
       <span class="brief-lives">${livesOf(c)}</span>
       ${bench && c.crew ? `<button class="brief-bench" data-bench="${c.charId}">Bench</button>` : ''}
     </div>`;
  let html = briefTypeHTML(brief);   // v1.393 (D.57 step 1)
  // YOUR side (you + any allies)
  html += `<div class="brief-section">
    <div class="brief-heading brief-heading-you">${brief.allies.length && !brief.ffa && !brief.tutorial && crewName() ? crewName().toUpperCase() : 'YOUR SIDE'}</div>
    <div class="brief-combatant you">
      <span class="brief-name">You</span>
      <span class="brief-gun">${youGun}</span>
      <span class="brief-lives">${brief.teamLives ? `♥ ${brief.teamLives}, back to base${brief.player.armorBonus ? ` <em>(each life ${1 + brief.player.armorBonus} hits with armor)</em>` : ''}` : `${brief.player.respawns ? 'comes back' : lifeStr(brief.player.lives)}${brief.player.armorBonus ? ` <em>(${brief.player.baseLives}+${brief.player.armorBonus} armor)</em>` : ''}`}</span>
    </div>
    ${brief.allies.map(c => row(c, 'ally')).join('')}
    ${bench ? crewMembers().filter(id => crewBench.has(id)).map(id =>
      `<div class="brief-combatant ally benched"><span class="brief-name">${CHARACTERS[id].name}</span><span class="brief-gun">on the bench</span><span class="brief-lives"></span><button class="brief-bench" data-unbench="${id}">Bring</button></div>`).join('') : ''}
  </div>`;
  // OPPONENTS
  const enemyHeading = brief.ffa ? 'EVERYONE ELSE (FREE-FOR-ALL)'
    : brief.captain && brief.enemies.length > 1 ? captainCrewName(brief.captain).toUpperCase()   // v1.401
    : (brief.rival && brief.enemies.length > 1 ? RIVAL_CREW.toUpperCase() : 'OPPONENTS');   // v1.196
  html += `<div class="brief-section">
    <div class="brief-heading brief-heading-enemy">${enemyHeading}</div>
    ${brief.enemies.map(c => row(c, 'enemy')).join('')}
  </div>`;
  // Objective
  html += `<div class="brief-objective"><span class="brief-obj-label">OBJECTIVE</span> ${brief.winConditionText}</div>`;
  if (brief.rival) html += `<div class="brief-objective brief-rival"><span class="brief-obj-label">RIVALS</span> ${RIVAL_CREW}: ${rivalScoreText(brief.rival)}</div>`;   // v1.196
  html += captainLineHTML(brief);   // v1.401
  return html;
}

// v1.298 (backlog D.54, Michael: A, 21 Oct): the map's briefing shows both sides lined up as 3D kids, each in his
// clothes with the gun he will carry (drawn after the HTML is in, by drawBriefingLineup), his name, gun and lives
// under him, and Bench / Bring under your crew kids. Five across a side at most; a bigger side stands in two rows.
function renderBriefingLineupHTML(brief, bench, lifeStr, youGun) {
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const wearsCrew = (c, side) => side === 'ally' && !c.vip && c.charId !== 'seth' && !brief.tutorial;
  const cell = (c, side, extra) => {
    const lives = extra && extra.benched ? 'on the bench' : c.lives === 'you' ? (brief.teamLives ? `♥ ${brief.teamLives}, back to base` : brief.player.respawns ? 'comes back' : lifeStr(brief.player.lives)) : c.out ? 'already out' : lifeStr(c.lives);   // v1.393: CLUTCH
    return `<div class="brief-combatant ${side} lu-kid${extra && extra.benched ? ' benched' : ''}" title="${esc(c.name + ' · ' + c.gun + ' · ' + lives)}">
      <canvas class="lu-fig" width="102" height="117" data-kid="${c.charId || ''}" data-gun="${c.gunType || 'pistol'}" data-crew="${wearsCrew(c, side) ? 1 : 0}"${side === 'enemy' && !brief.tutorial && captainColorOf(c.charId) != null ? ` data-band="${captainColorOf(c.charId)}"` : ''}${c.lives === 'you' ? ' data-you="1"' : ''}></canvas>
      <span class="brief-name">${c.name}${c.vip ? ' ★ VIP' : ''}</span><span class="brief-gun">${c.gun}</span><span class="brief-lives">${lives}</span>
      ${bench && c.crew ? `<button class="brief-bench" data-bench="${c.charId}">Bench</button>` : ''}${extra && extra.benched ? `<button class="brief-bench" data-unbench="${c.charId}">Bring</button>` : ''}
    </div>`;
  };
  const cols = n => n <= 5 ? n : Math.ceil(n / 2);
  const benched = bench ? crewMembers().filter(id => crewBench.has(id)) : [];
  const yours = [cell({ name: 'You', charId: 'you', gun: youGun, gunType: Game.persist.equipped.gun, lives: 'you' }, 'you')]
    .concat(brief.allies.map(c => cell(c, 'ally')))
    .concat(benched.map(id => cell({ name: CHARACTERS[id].name, charId: id, gun: getGunDisplayName(crewGun(id)), gunType: crewGun(id), lives: 0 }, 'ally', { benched: true })));
  const theirs = brief.enemies.map(c => cell(c, 'enemy'));
  const enemyHeading = brief.ffa ? 'EVERYONE ELSE (FREE-FOR-ALL)'
    : brief.captain && brief.enemies.length > 1 ? captainCrewName(brief.captain).toUpperCase()   // v1.401
    : (brief.rival && brief.enemies.length > 1 ? RIVAL_CREW.toUpperCase() : 'OPPONENTS');
  let html = briefTypeHTML(brief) + `<div class="brief-lineup">
    <div class="brief-section"><div class="brief-heading brief-heading-you">${brief.allies.length && !brief.ffa && !brief.tutorial && crewName() ? crewName().toUpperCase() : 'YOUR SIDE'}</div>
      <div class="lu-kids" style="--lu-cols:${cols(yours.length)}">${yours.join('')}</div></div>
    <div class="brief-section"><div class="brief-heading brief-heading-enemy">${enemyHeading}</div>
      <div class="lu-kids" style="--lu-cols:${cols(theirs.length)}">${theirs.join('')}</div></div>
  </div>`;
  html += `<div class="brief-objective"><span class="brief-obj-label">OBJECTIVE</span> ${brief.winConditionText}</div>`;
  if (brief.rival) html += `<div class="brief-objective brief-rival"><span class="brief-obj-label">RIVALS</span> ${RIVAL_CREW}: ${rivalScoreText(brief.rival)}</div>`;
  html += captainLineHTML(brief);   // v1.401
  return html;
}
// v1.401 (D.57 step 3): the captain's crew's score line, in its colour, under RIVALS
function captainLineHTML(brief) {
  if (!brief || !brief.captain) return '';
  const hex = '#' + CAPTAIN_COLORS[captainCrewOf(brief.captain)].toString(16).padStart(6, '0');
  return `<div class="brief-objective brief-captain" style="border-left-color:${hex}"><span class="brief-obj-label">CAPTAIN</span> ${captainCrewName(brief.captain)}: ${rivalScoreText(brief.captainScore)}</div>`;
}
// v1.393 (D.57 step 1): the match type's chip and line at the top of the briefing
function briefTypeHTML(brief) {
  if (!brief || !brief.matchType) return '';
  return `<div class="brief-type brief-type-${brief.matchType}"><span class="brief-type-chip">${MATCH_TYPE_CHIPS[brief.matchType]}</span> <span class="brief-type-line">${brief.matchTypeLine}</span></div>`;
}
function drawBriefingLineup(root) {
  const cc = crewColor();
  for (const cv of root.querySelectorAll('canvas.lu-fig')) {
    try {
      if (cv.dataset.you) { drawKidPortrait(cv, Game.persist.look, Game.persist.equipped.gun, -0.45, loadoutKidGearKeys()); continue; }
      const ch = CHARACTERS[cv.dataset.kid];
      if (!ch) continue;
      const look = cc != null && cv.dataset.crew === '1' ? withKidJersey(ch, cv.dataset.kid, cc)   // v1.430 (D.84): in the jersey
        : cv.dataset.band ? withKidJersey(ch, cv.dataset.kid, +cv.dataset.band) : ch;   // v1.401: their crew's colour
      drawKidPortrait(cv, look, cv.dataset.gun, cv.closest('.enemy') ? 0.45 : -0.45);
    } catch (e) { console.warn('lineup', e); }
  }
}

const SCENARIOS = {
  // === TUTORIAL (v1.57) — guided first level. Seth coaches from the shoulder
  // (friendly ally, near-passive), and trey/brooke/jamie volunteer as still
  // practice targets (statsOverride makes them effectively never shoot). The
  // Tutorial module (armed by `tutorial: true`) walks the player through move →
  // aim → cock & fire → tag all three → reload, then the kill_all win resolves. ===
  winnmark_tutorial: {
    region: 'horseshoe_bend', street: 'winnmark_ct',
    name: 'Winnmark Court', scenarioName: 'Backyard Basics',
    desc: "First day out with the new gun. Seth's set up a few of the kids as targets at the end of the street so you can get a feel for it before any real games. Walk up, learn the gun, and tag the targets — nobody's shooting back. (Much.)",
    builderFn: 'buildWinnmarkCourtScene',
    builderArg: 'cul_de_sac',
    scenarioType: 'skirmish',
    playerSpawn: 'road_east',
    tutorial: true,
    // Seth is a friendly coach (ally), the three named kids are still targets.
    // The passive override zeroes aggression/fire so the dummies just stand there.
    enemySetup: [
      { charId: 'seth',   weapon: 'pistol', anchor: 'tut_coach', team: 'player', noFire: true,
        statsOverride: { aggression: 0, fireRate: 0.01, accuracy: 0 } },
      { charId: 'trey',   weapon: 'pistol', anchor: 'tut_dummy_1', role: 'defender', noFire: true,
        statsOverride: { aggression: 0, fireRate: 0.01, accuracy: 0, moveSpeed: 0 } },
      { charId: 'brooke', weapon: 'pistol', anchor: 'tut_dummy_2', role: 'defender', noFire: true,
        statsOverride: { aggression: 0, fireRate: 0.01, accuracy: 0, moveSpeed: 0 } },
      { charId: 'jamie',  weapon: 'pistol', anchor: 'tut_dummy_3', role: 'defender', noFire: true,
        statsOverride: { aggression: 0, fireRate: 0.01, accuracy: 0, moveSpeed: 0 } },
    ],
    winCondition: 'kill_all',
    rewards: { win: 15, lose: 0 },
    playerLives: 5, armorMult: 1,
  },

  // === SKIRMISH — 1v1 Seth on the full Winnmark map ===
  winnmark_seth_house: {
    region: 'horseshoe_bend', street: 'winnmark_ct',
    name: "Seth's House", scenarioName: 'Just You and Seth',
    desc: "Seth's hiding somewhere in his backyard. The trees behind the house go on for a while — be careful, he could circle around.",
    builderFn: 'buildWinnmarkCourtScene',
    builderArg: 'seth_house',
    scenarioType: 'skirmish',
    playerSpawn: 'road_east',
    enemySetup: [
      { charId: 'seth', weapon: 'pistol', anchor: 'seth_backyard', role: 'skirmisher' },
    ],
    winCondition: 'kill_all',
    rewards: { win: 20, lose: 6 },
    playerLives: 1, armorMult: 1,
  },

  // v1.324 (backlog D.61, Michael: C): SQUAD BASICS, the second tutorial, after the first 1v1. Seth and Trey on your
  // side against Brooke, Jamie and Marcus, coached through the squad orders and the speed loader (Tutorial, kind
  // 'squad'); Seth hands you a 25-BB loader the first time. Nobody fires until the third step, and their side goes easy.
  winnmark_squad_basics: {
    region: 'horseshoe_bend', street: 'winnmark_ct',
    name: 'Winnmark Court', scenarioName: 'Squad Basics',
    desc: "Seth and Trey are on your side today, against Brooke, Jamie and Marcus. Seth's going to show you how to run a squad: tell your team where to go, and keep a speed loader on you for when the mag runs low. He's even giving you one. They'll go easy on you. (Mostly.)",
    builderFn: 'buildWinnmarkCourtScene',
    builderArg: 'cul_de_sac',
    scenarioType: 'skirmish',
    playerSpawn: 'road_east',
    tutorial: 'squad',
    enemySetup: [
      { charId: 'seth',   weapon: 'pistol', anchor: 'house2_backyard', team: 'player' },
      { charId: 'trey',   weapon: 'pistol', anchor: 'house1_backyard', team: 'player' },
      { charId: 'brooke', weapon: 'pistol', anchor: 'house7_backyard', statsOverride: { aggression: 0.2, fireRate: 0.5, accuracy: 0.35 } },
      { charId: 'jamie',  weapon: 'pistol', anchor: 'house6_backyard', statsOverride: { aggression: 0.2, fireRate: 0.5, accuracy: 0.35 } },
      { charId: 'marcus', weapon: 'pistol', anchor: 'trey_backyard',   statsOverride: { aggression: 0.2, fireRate: 0.5, accuracy: 0.35 } },
    ],
    winCondition: 'last_team_standing',
    rewards: { win: 15, lose: 5 },
    playerLives: 3, armorMult: 1,
  },

  // === SKIRMISH — 1v1 Seth, shotgun edition (he pushes you) ===
  winnmark_seth_shotgun_duel: {
    region: 'horseshoe_bend', street: 'winnmark_ct',
    name: "Seth's House", scenarioName: 'Seth\'s Got a Shotgun',
    desc: "Seth's been bragging about his new shotgun all week. He's not staying back. Close in fast or keep well back — his pellets spread, and the farther out you are, the fewer of them find you.",   // v1.181: was "past 14m and he can't touch you"; he reaches 20 m and more
    builderFn: 'buildWinnmarkCourtScene',
    builderArg: 'seth_yards',   // v1.341 (D.51 step 4): Seth's area
    scenarioType: 'skirmish',
    playerSpawn: 'road_east',
    enemySetup: [
      { charId: 'seth', weapon: 'shotgun', anchor: 'seth_backyard', role: 'skirmisher' },
    ],
    winCondition: 'kill_all',
    rewards: { win: 22, lose: 7 },
    playerLives: 1, armorMult: 1,
  },

  // === FFA — 5-way free-for-all in the yards (1v1v1v1v1) ===
  winnmark_ffa: {
    region: 'horseshoe_bend', street: 'winnmark_ct',
    name: 'Winnmark Court', scenarioName: 'Every Kid for Themselves',
    desc: "Five-way free-for-all round Seth's place. No teams, no friends — everyone's a target, and everyone's shooting at you the second they see you. Keep moving, watch your back, and be the last one standing.",
    builderFn: 'buildWinnmarkCourtScene',
    builderArg: 'seth_yards',   // v1.341 (D.51 step 4): Seth's area
    scenarioType: 'skirmish',
    playerSpawn: 'road_east',
    ffa: true,
    // v1.57: spread to the FOUR CORNERS. The old anchors (house2/trey/brooke/
    // house6 backyards) clustered all four in the middle two-thirds with clear
    // backyard sightlines across the street — they opened fire on each other the
    // instant the round started. Now each kid starts in a different corner pocket,
    // tucked behind its own house with no initial line of sight to the others, so
    // the FFA actually develops instead of resolving in the first three seconds.
    enemySetup: [
      // v1.265: the hidden starts (ffa_1–4, Michael: A); in this order every Pickup Game subset keeps the rule too
      { charId: 'seth',   weapon: 'pistol',  anchor: 'ffa_1' }, // v1.341: the shared wood behind the east lot
      { charId: 'trey',   weapon: 'pistol',  anchor: 'ffa_2' }, // the west lot's wood
      { charId: 'brooke', weapon: 'shotgun', anchor: 'ffa_3' }, // over the creek, the far corner
      { charId: 'jamie',  weapon: 'pistol',  anchor: 'ffa_4' }, // the north lawn
    ],
    winCondition: 'last_team_standing',
    rewards: { win: 45, lose: 10 },
    playerLives: 1, armorMult: 1,
  },

  // === ATTACK — 3v1 cul-de-sac (player attacks, defenders dug in at bulb) ===
  winnmark_cul_de_sac: {
    region: 'horseshoe_bend', street: 'winnmark_ct',
    name: 'Winnmark Court', scenarioName: 'Storm the Cul-de-Sac',
    desc: "Seth, Trey, and Brooke have fortified the cul-de-sac. Trey's got the sniper from up on the plank fort — he'll see you coming. Brooke's got the shotgun behind the cars and won't stay there long. Push smart.",
    builderFn: 'buildWinnmarkCourtScene',
    builderArg: 'cul_de_sac',
    scenarioType: 'attack',
    playerSpawn: 'road_east',
    enemySpawnCluster: 'cluster_bulb',
    enemySetup: [
      { charId: 'trey',   weapon: 'sniper',  anchor: 'cul_de_sac_plank', role: 'defender' },
      { charId: 'brooke', weapon: 'shotgun', anchor: 'cul_de_sac_car1',  role: 'defender' },
      { charId: 'seth',   weapon: 'pistol',  anchor: 'cul_de_sac_car2',  role: 'defender' },
    ],
    winCondition: 'kill_all',
    rewards: { win: 50, lose: 12 },
    playerLives: 1, armorMult: 1,
  },

  // === ATTACK — Seth's house with sniper overwatch from Trey ===
  winnmark_sniper_overwatch: {
    region: 'horseshoe_bend', street: 'winnmark_ct',
    name: 'Winnmark Court', scenarioName: 'Trey on Overwatch',
    desc: "Seth's set up at his place again, but this time Trey's playing sniper from the front step of the house across the street. You won't get to Seth without crossing Trey's sight line. Use the cars and the trees.",   // v1.341 (D.51, Michael: A): was "from the far end of the street"
    builderFn: 'buildWinnmarkCourtScene',
    builderArg: 'seth_yards',   // v1.341 (D.51 step 4): Seth's area
    scenarioType: 'attack',
    playerSpawn: 'road_east',
    enemySetup: [
      { charId: 'seth', weapon: 'pistol', anchor: 'seth_backyard',    role: 'skirmisher' },
      { charId: 'trey', weapon: 'sniper', anchor: 'trey_overwatch',   role: 'defender' },   // v1.341: across the street from Seth's
    ],
    winCondition: 'kill_all',
    rewards: { win: 35, lose: 10 },
    playerLives: 1, armorMult: 1,
  },

  // === TEAM — 2v2 (You + Seth vs Trey + Brooke) ===
  winnmark_team_2v2: {
    region: 'horseshoe_bend', street: 'winnmark_ct',
    name: 'Winnmark Court', scenarioName: "Seth's Wingman",   // v1.406 (D.57 step 4): was Two on Two
    desc: "Seth needs a second for a two-on-two against Trey and Brooke, and he picked you. Push with him, call your shots, focus one of them down, and don't let them split you up. They fight as a pair too, so expect them to gang up.",   // v1.406 (D.57 step 4): for its new sides
    builderFn: 'buildWinnmarkCourtScene',
    builderArg: 'seth_yards',   // v1.341 (D.51 step 4): Seth's area
    scenarioType: 'skirmish',
    playerSpawn: 'road_east',
    enemySpawnCluster: 'cluster_west',   // v1.341: they gather out of sight (the west lot's wood), not on the open street
    enemySetup: [
      { charId: 'seth',   weapon: 'pistol',  anchor: 'house2_backyard', team: 'player' },
      { charId: 'trey',   weapon: 'pistol',  anchor: 'trey_backyard'   },
      { charId: 'brooke', weapon: 'shotgun', anchor: 'house7_backyard' },
    ],
    winCondition: 'last_team_standing',
    rewards: { win: 40, lose: 10 },
    playerLives: 1, armorMult: 1,
  },

  // === DEFEND (timer) — Hold the treehouse, 2 attackers push up the road ===
  winnmark_defend_treehouse: {
    region: 'horseshoe_bend', street: 'winnmark_ct',
    name: 'Winnmark Court', scenarioName: 'Defend the Treehouse',
    desc: "You grabbed the plank fort in the woods next door to Seth's first — best spot on Winnmark, and you're not giving it up. Marcus is back from his cousin's and brought Jamie, and they're cutting through Seth's backyard to flush you out. Hold the fort for 90 seconds before their moms call them in.",
    crewDesc: "You and your crew grabbed the plank fort in the woods next door to Seth's first — best spot on Winnmark, and nobody's giving it up. Marcus is back from his cousin's with Jamie and whoever else they could round up, and they're cutting through Seth's backyard to flush you out. Spread round the fort, keep an eye on the yards behind it, and hold for 90 seconds before their moms call them in.",   // v1.532 (C.10): the hold with your crew
    builderFn: 'buildWinnmarkCourtScene',
    builderArg: 'treehouse',
    scenarioType: 'defend',
    playerSpawn: 'east_fort',
    enemySpawnCluster: 'cluster_treehouse',
    enemySetup: [
      { charId: 'marcus', weapon: 'shotgun', anchor: 'treehouse_push_e', role: 'attacker' },
      { charId: 'jamie',  weapon: 'pistol',  anchor: 'treehouse_push_w', role: 'attacker' },
    ],
    crewPosts: ['fort_post_n', 'fort_post_s', 'fort_post_tree', 'house4_backyard', 'fort_post_box'],   // v1.526 (D.111, Michael: A, 4 Dec): once Eric has joined, your crew holds the treehouse with you, from the Treehouse in the Snow's posts
    winCondition: 'survive_timer',
    timerSec: 90,
    rewards: { win: 30, lose: 8 },
    playerLives: 1, armorMult: 1,
  },

  // === DEFEND (kill all) — Cul-de-sac fort defense ===
  winnmark_defend_culdesac: {
    region: 'horseshoe_bend', street: 'winnmark_ct',
    name: 'Winnmark Court', scenarioName: 'Keep the Plank Fort',   // v1.406 (D.57 step 4): was Hold the Fort
    desc: "You got to the plank fort first. Seth, Trey, and Devon are coming up the road to push you out — and they don't quit. Tag one and he just runs back and comes again. Hold the bulb for 90 seconds. Use the cars and the fort.",
    crewDesc: "You and your crew got to the plank fort first. Seth, Trey, and Devon are coming up the road with a few more to push you out — and they don't quit. Tag one and he just runs back and comes again. Hold the bulb for 90 seconds: take the cars and the fort, and keep somebody on the side yards so nobody slips round behind.",   // v1.532 (C.10): the hold with your crew
    builderFn: 'buildWinnmarkCourtScene',
    builderArg: 'cul_de_sac',
    scenarioType: 'defend',
    playerSpawn: 'bulb_center',
    enemySpawnCluster: 'cluster_road_east',
    enemySetup: [
      { charId: 'seth',  weapon: 'pistol',  anchor: 'road_mid_north', role: 'attacker' },
      { charId: 'trey',  weapon: 'ar',      anchor: 'road_mid_south', role: 'attacker' },
      { charId: 'devon', weapon: 'sniper',  anchor: 'road_east_north', role: 'attacker' },
    ],
    crewPosts: ['cul_de_sac_car1', 'cul_de_sac_car2', 'house7_backyard', 'trey_backyard', 'cluster_west'],   // v1.526 (D.111, Michael: A, 4 Dec): once Eric has joined, your crew holds the bulb with you, from the Leaf-Pile Fort's posts
    winCondition: 'survive_timer',
    timerSec: 90,
    rewards: { win: 55, lose: 14 },
    playerLives: 1, armorMult: 1,
  },

  // === SKIRMISH — 2v1 in the backyards (the missing mid-difficulty step) ===
  // Jamie + Devon roam the yards. Bridges the gap between the 1v1s and the
  // 3v1 storm. Devon plays a slow, lethal sniper from deeper cover; Jamie is
  // an even-tempered pistol skirmisher who keeps the pressure up close.
  winnmark_two_in_the_yards: {
    region: 'horseshoe_bend', street: 'winnmark_ct',
    name: 'Winnmark Court', scenarioName: 'Two in the Yards',
    desc: "Jamie and Devon are loose somewhere in the backyards. Devon's got the sniper and he's patient — he'll let Jamie flush you out, then take the shot. Don't get caught in the open between houses.",
    builderFn: 'buildWinnmarkCourtScene',
    builderArg: 'seth_yards',   // v1.341 (D.51 step 4): Seth's area
    scenarioType: 'skirmish',
    playerSpawn: 'road_east',
    enemySpawnCluster: 'cluster_treehouse',   // v1.341: they gather out of sight (the foot of Seth's back yard), not on the open street
    enemySetup: [
      { charId: 'jamie', weapon: 'pistol', anchor: 'house2_backyard', role: 'skirmisher' },
      { charId: 'devon', weapon: 'sniper', anchor: 'brooke_backyard', role: 'skirmisher' },
    ],
    winCondition: 'kill_all',
    rewards: { win: 30, lose: 8 },
    playerLives: 1, armorMult: 1,
  },

  // === TEAM — 2v3 (You + Seth vs Trey, Brooke, Jamie) ===
  winnmark_team_2v3: {
    region: 'horseshoe_bend', street: 'winnmark_ct',
    name: 'Winnmark Court', scenarioName: 'Short a Player',   // v1.406 (D.57 step 4): was Outnumbered
    desc: "Seth's side is a player short today: you and Seth against Trey, Brooke and Jamie. They've got the numbers, so they'll try to corner you one at a time. Stick close to Seth, focus-fire whoever's exposed, and even the odds before they collapse on you.",   // v1.406 (D.57 step 4): for its new sides
    builderFn: 'buildWinnmarkCourtScene',
    builderArg: 'cul_de_sac',
    scenarioType: 'skirmish',
    playerSpawn: 'road_east',
    enemySetup: [
      { charId: 'seth',   weapon: 'pistol',  anchor: 'house2_backyard', team: 'player' },
      { charId: 'trey',   weapon: 'pistol',  anchor: 'trey_backyard'   },
      { charId: 'brooke', weapon: 'shotgun', anchor: 'house7_backyard' },
      { charId: 'jamie',  weapon: 'pistol',  anchor: 'house6_backyard' },
    ],
    winCondition: 'last_team_standing',
    rewards: { win: 50, lose: 12 },
    playerLives: 1, armorMult: 1,
  },

  // === ATTACK — 4v1 capstone, the whole block is out ===
  // Hardest fight in the zone. Devon snipes from the bulb fort, Marcus pushes
  // with the shotgun, Seth and Brooke hold the mid yards with pistols. A real
  // gauntlet from the road entry all the way to the cul-de-sac.
  winnmark_whole_block: {
    region: 'horseshoe_bend', street: 'winnmark_ct',
    name: 'Winnmark Court', scenarioName: 'The Whole Block',
    desc: "Word got around. Seth, Brooke, Marcus, and Devon are all out — Devon on the sniper up at the fort, Marcus charging with the shotgun, Seth and Brooke dug into the yards off the bulb. This is the big one. Take your time and pick them apart.",
    builderFn: 'buildWinnmarkCourtScene',
    builderArg: 'cul_de_sac',
    scenarioType: 'attack',
    playerSpawn: 'road_east',
    enemySetup: [
      { charId: 'devon',  weapon: 'sniper',  anchor: 'cul_de_sac_plank', role: 'defender' },
      { charId: 'marcus', weapon: 'shotgun', anchor: 'house4_backyard',   role: 'skirmisher' },
      { charId: 'seth',   weapon: 'pistol',  anchor: 'seth_backyard',     role: 'skirmisher' },
      { charId: 'brooke', weapon: 'pistol',  anchor: 'house7_backyard',   role: 'skirmisher' },   // v1.343: the bulb's south lawn (house2 is your side's spot now)
    ],
    winCondition: 'kill_all',
    rewards: { win: 70, lose: 16 },
    playerLives: 1, armorMult: 1,
  },

  // === TEAM — 3v3 (You + Seth + Trey vs Brooke, Jamie, Marcus) ===
  winnmark_team_3v3: {
    region: 'horseshoe_bend', street: 'winnmark_ct',
    name: 'Winnmark Court', scenarioName: 'Squad Up',
    desc: "Full squads — you, Seth, and Trey against Brooke, Jamie, and Marcus. Your team will collapse on whoever's weakest, so will theirs. This is the big one: spread out enough to cover lanes, but tight enough to focus a target down together.",
    builderFn: 'buildWinnmarkCourtScene',
    builderArg: 'cul_de_sac',
    scenarioType: 'skirmish',
    playerSpawn: 'road_east',
    enemySetup: [
      { charId: 'seth',   weapon: 'pistol',  anchor: 'house2_backyard', team: 'player' },
      { charId: 'trey',   weapon: 'pistol',  anchor: 'house1_backyard', team: 'player' },
      { charId: 'brooke', weapon: 'shotgun', anchor: 'house7_backyard' },
      { charId: 'jamie',  weapon: 'pistol',  anchor: 'house6_backyard' },
      { charId: 'marcus', weapon: 'shotgun', anchor: 'trey_backyard'   },
    ],
    winCondition: 'last_team_standing',
    rewards: { win: 60, lose: 15 },
    playerLives: 1, armorMult: 1,
  },

  // === DEFEND (timer) — Last stand at the fort, 3 attackers, 120s ===
  // The longest, most frantic defend. You hold the bulb while three kids push
  // up the road. Marcus brings the shotgun in close, Trey lays down AR fire
  // from mid-road, Jamie flanks with the pistol. Survive 120s.
  winnmark_last_stand: {
    region: 'horseshoe_bend', street: 'winnmark_ct',
    name: 'Winnmark Court', scenarioName: 'Last Stand at the Fort',
    desc: "You're holding the fort and they want it bad. Marcus is barreling up with the shotgun, Trey's got the AR from mid-road, and Jamie's swinging wide to flank. Two minutes until their moms call them in. Use the cars and don't let them surround you.",
    crewDesc: "You and your crew are holding the fort and they want it bad. Marcus is barreling up with the shotgun, Trey's got the AR from mid-road, Jamie's swinging wide to flank, and they've brought friends. Two minutes until their moms call them in. Hold the cars, watch the lawns on both sides, and don't let them get round behind you.",   // v1.532 (C.10): the hold with your crew
    builderFn: 'buildWinnmarkCourtScene',
    builderArg: 'cul_de_sac',
    scenarioType: 'defend',
    playerSpawn: 'bulb_center',
    enemySpawnCluster: 'cluster_road_east',
    enemySetup: [
      { charId: 'marcus', weapon: 'shotgun', anchor: 'road_east_north', role: 'attacker' },
      { charId: 'trey',   weapon: 'ar',      anchor: 'road_mid_south',  role: 'attacker' },
      { charId: 'jamie',  weapon: 'pistol',  anchor: 'road_east_south', role: 'attacker' },
    ],
    crewPosts: ['cul_de_sac_car1', 'cul_de_sac_car2', 'house7_backyard', 'trey_backyard', 'cluster_west'],   // v1.526 (D.111, Michael: A, 4 Dec): once Eric has joined, your crew holds the bulb with you, from the Leaf-Pile Fort's posts
    winCondition: 'survive_timer',
    timerSec: 120,
    rewards: { win: 45, lose: 12 },
    playerLives: 1, armorMult: 1,
  },

  // =====================================================================
  // BUNRATTY COURT (Sentinel on the River) — v1.18
  // =====================================================================

  // === SKIRMISH — 1v1 Sean, the map intro ===
  // v1.20: Sean always carries his AK-47 in Sentinel scenarios. The auto-rifle
  // changes the encounter character considerably from the original pistol fight —
  // bursts of 5-8 BBs at 600 RPM. Stay in cover during his strings.
  bunratty_sean: {
    region: 'sentinel', street: 'bunratty_ct',
    name: 'Bunratty Court', scenarioName: 'Just You and Sean',
    desc: "First time down Bunratty. Sean's somewhere in the backyards off the lane — the woods are thick down here, so watch the treeline. Heads up: he carries his AK-47 everywhere on this street, so expect bursts. Get in close between his strings; don't try to trade at range.",
    builderFn: 'buildBunrattyCourtScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'lane_west',
    enemySetup: [
      { charId: 'sean', weapon: 'ak47', anchor: 'house1_backyard', role: 'skirmisher' },
    ],
    winCondition: 'kill_all',
    rewards: { win: 24, lose: 7 },
    playerLives: 1, armorMult: 1,
  },

  // === SKIRMISH — 1v1 Nick, the slow tank with an AR ===
  // Plays Nick's identity: low aggression, holds his ground, but the AR gives
  // his patience real reach (18/32m). You can't just wait him out — you have
  // to move and flank, exactly what he taunts you about.
  // v1.480 (critic, 18 Nov): from the lane_west start he has no line and his AR carries ~28 m of the 43 m, so a
  // sitter draws nothing and the match waits; the card no longer says his rifle reaches down the lane.
  // v1.481 (decisions, Michael: B, 19 Nov): after 40 s with no line and no BB near him (`patience`), he walks out to the
  // nearest cover from which his AR sees and reaches you, and holds there; the card says so.
  bunratty_nick: {
    region: 'sentinel', street: 'bunratty_ct',
    name: 'Bunratty Court', scenarioName: "Nick Won't Budge",
    desc: "Nick's posted up in his backyard with the AR and no intention of moving. He won't chase you through the houses, but he won't wait forever either: sit tight and he walks out to where that rifle reaches you, so you can't just sit. Get round the houses and flank him. \"You gotta keep moving, dude.\"",
    builderFn: 'buildBunrattyCourtScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'lane_west',
    enemySetup: [
      { charId: 'nick', weapon: 'ar', anchor: 'house2_backyard', role: 'defender', patience: 40 },   // v1.481: walks out after 40 s quiet
    ],
    winCondition: 'kill_all',
    rewards: { win: 24, lose: 7 },
    playerLives: 1, armorMult: 1,
  },

  // === TEAM — 2v1 (You + Nick vs Sean) ===
  bunratty_team_2v1: {
    region: 'sentinel', street: 'bunratty_ct',
    name: 'Bunratty Court', scenarioName: 'You and Nick',
    desc: "Nick's on your side this time, against Sean and Ryan. Have Nick pressure Sean from one side while you take the other, and don't let them pick you off one at a time. Should be a quick one.",   // v1.408 (D.57 step 4): your crew and the sides as built, not the old allies
    builderFn: 'buildBunrattyCourtScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'lane_west',
    enemySetup: [
      { charId: 'nick', weapon: 'ar',     anchor: 'house1_backyard', team: 'player' },
      { charId: 'sean', weapon: 'ak47', anchor: 'house2_backyard' },
    ],
    winCondition: 'last_team_standing',
    rewards: { win: 28, lose: 8 },
    playerLives: 1, armorMult: 1,
  },

  // === SKIRMISH — 2v1 the brothers, complementary pair ===
  // Ryan (agg 0.75, fast) flushes you out up close; Mitchell (acc 0.72, patient)
  // holds deeper cover and takes the shot once Ryan moves you. The mid step.
  bunratty_brothers: {
    region: 'sentinel', street: 'bunratty_ct',
    name: 'Bunratty Court', scenarioName: 'The Brothers Call You Out',   // v1.406 (D.57 step 4): was The Brothers
    desc: "Mitchell's heard about you. He and his brother Ryan run this street as a team, and they want you on your own, the two of them against you, while your crew watches from the curb. Ryan's the one who'll come at you, fast and loud, right up in the yards. Mitchell sits back and waits for his brother to push you into the open. Break them up; don't let Ryan herd you onto Mitchell's line.",   // v1.406 (D.57 step 4): for its new sides
    builderFn: 'buildBunrattyCourtScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'lane_west',
    enemySetup: [
      { charId: 'ryan',     weapon: 'pistol', anchor: 'house1_backyard', role: 'skirmisher' },
      { charId: 'mitchell', weapon: 'pistol', anchor: 'house2_backyard', role: 'skirmisher' },
    ],
    winCondition: 'kill_all',
    rewards: { win: 34, lose: 9 },
    playerLives: 1, armorMult: 1,
  },

  // === ATTACK — 3v1 storm the bulb ===
  // Push the whole wooded lane into a fortified east bulb. Mitchell snipes from
  // the plank fort, Ryan presses with the shotgun behind a car, Nick anchors
  // the second car with the AR. They stage from cluster_bulb.
  bunratty_storm_the_court: {
    region: 'sentinel', street: 'bunratty_ct',
    name: 'Bunratty Court', scenarioName: 'Storm the Court',
    desc: "The whole far end is dug in at the cul-de-sac. Mitchell's got the sniper up on the plank fort and he does not miss. Ryan's behind the cars with the shotgun, itching to rush you. Joe and Owen hold the middle. Push the lane smart — use the parked cars and don't get caught in the open coming in.",   // v1.408 (D.57 step 4): your crew and the sides as built, not the old allies
    builderFn: 'buildBunrattyCourtScene',
    builderArg: 'default',
    scenarioType: 'attack',
    playerSpawn: 'lane_west',
    enemySpawnCluster: 'cluster_bulb',
    crewPosts: ['lane_west_north', 'lane_west_south', 'lane_mid_north', 'lane_mid_south', 'ffa_2'],   // v1.393 (D.57 step 1): your crew plays it, from these posts
    enemySetup: [
      { charId: 'mitchell', weapon: 'sniper',  anchor: 'bulb_plank', role: 'defender' },
      { charId: 'ryan',     weapon: 'shotgun', anchor: 'bulb_car1',  role: 'defender' },
      { charId: 'nick',     weapon: 'ar',      anchor: 'bulb_car2',  role: 'defender' },
    ],
    winCondition: 'kill_all',
    rewards: { win: 52, lose: 13 },
    playerLives: 1, armorMult: 1,
  },

  // === TEAM — 2v2 (You + Sean vs Ryan + Mitchell) ===
  bunratty_team_2v2: {
    region: 'sentinel', street: 'bunratty_ct',
    name: 'Bunratty Court', scenarioName: 'The Rematch',   // v1.406 (D.57 step 4): was Sean Has Your Back
    desc: "Mitchell wanted a rematch, and he brought Joe. The brothers fight as a pair, Ryan rushes and Mitchell covers, so your crew needs to do the same. Focus one of them down fast before the others can set up, or they'll trade you out of the fight.",   // v1.406 (D.57 step 4): for its new sides
    builderFn: 'buildBunrattyCourtScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'lane_west',
    enemySetup: [
      { charId: 'sean',     weapon: 'ak47',    anchor: 'house1_backyard', team: 'player' },
      { charId: 'ryan',     weapon: 'shotgun', anchor: 'house2_backyard' },
      { charId: 'mitchell', weapon: 'ar',      anchor: 'house5_backyard' },
    ],
    winCondition: 'last_team_standing',
    rewards: { win: 42, lose: 11 },
    playerLives: 1, armorMult: 1,
  },

  // === DEFEND (timer) — Hold the bulb, the brothers + Sean push up the lane ===
  // The Bunratty mirror of Winnmark's treehouse defense. You hold the east
  // bulb; three push from the west entry. Ryan charges shotgun, Mitchell lays
  // down AR from mid-lane, Sean flanks AK-47. Survive 90s.
  bunratty_hold_the_fort: {
    region: 'sentinel', street: 'bunratty_ct',
    name: 'Bunratty Court', scenarioName: 'Hold the Cul-de-Sac',
    desc: "You got to the cul-de-sac fort first and they want it back. Ryan's barreling up the lane with the shotgun, Mitchell's covering him with the AR from the bends, and one of Mitchell's crew is swinging wide through the yards with an AK — keep moving, his bursts will tear you up if you sit still. Ninety seconds until somebody's mom calls it. Use the cars and the fort and don't let them surround you.",   // v1.408 (D.57 step 4): your crew and the sides as built, not the old allies
    builderFn: 'buildBunrattyCourtScene',
    builderArg: 'default',
    scenarioType: 'defend',
    playerSpawn: 'bulb_center',
    enemySpawnCluster: 'cluster_lane_west',
    crewPosts: ['bulb_plank', 'bulb_car1', 'bulb_car2', 'race_n3', 'ffa_5'],   // v1.393 (D.57 step 1): your crew plays it, from these posts
    crewHold: 12,   // v1.557 (Found in play, critic 9 Dec): your crew holds within 12 m of its posts; at 8 m a player standing at the fort lived out the 90 s in 2-3 of 3 (0 of 3 with none, 1 of 4 at 12). The Pincer has none: 3 of 4 even at 12
    enemySetup: [
      { charId: 'ryan',     weapon: 'shotgun', anchor: 'lane_mid_north', role: 'attacker' },
      { charId: 'mitchell', weapon: 'ar',      anchor: 'lane_mid_south', role: 'attacker' },
      { charId: 'sean',     weapon: 'ak47',    anchor: 'lane_west_south', role: 'attacker' },
    ],
    winCondition: 'survive_timer',
    timerSec: 90,
    rewards: { win: 54, lose: 14 },
    playerLives: 1, armorMult: 1,
  },

  // === DEFEND (timer) — the flanker & Owen, the bounding-overwatch pair (v1.25) ===
  // Showcases the new cover-aware flank AI. The flanker (fast, flanker lane) bounds
  // cover-to-cover up one side while Owen (slow, deadly-accurate anchor) holds
  // the lane and lays down fire. A third pusher keeps the center honest. The
  // point: you can't just watch one lane — the flanker WILL come from your flank.
  // v1.368 (D.58, Michael: retire Priya): Joe is the flanker, and the match is The Pincer (docs/crew_ladder.md's name).
  bunratty_pincer: {
    region: 'sentinel', street: 'bunratty_ct',
    name: 'Bunratty Court', scenarioName: 'The Pincer',
    desc: "Joe figured out the yards on this street better than anyone — he'll bound cover-to-cover and come at you from the side while Owen pins you down from the lane with that scary-accurate AR. Mitchell keeps the middle busy. Hold the cul-de-sac for 90 seconds, but DON'T tunnel-vision the road — check your flanks or Joe tags you from the trees.",   // v1.408 (D.57 step 4): your crew and the sides as built, not the old allies
    builderFn: 'buildBunrattyCourtScene',
    builderArg: 'default',
    scenarioType: 'defend',
    resultHold: 'the cul-de-sac',   // v1.117: the lose line names what was held
    playerSpawn: 'bulb_center',
    enemySpawnCluster: 'cluster_lane_west',
    crewPosts: ['bulb_plank', 'bulb_car1', 'bulb_car2', 'race_n3', 'ffa_5'],   // v1.393 (D.57 step 1): your crew plays it, from these posts
    enemySetup: [
      { charId: 'joe',   weapon: 'ump', anchor: 'lane_west_north', role: 'attacker', flank: 'L' },   // v1.368: was Priya
      { charId: 'sean',  weapon: 'ak47', anchor: 'lane_mid_south', role: 'attacker', flank: 'C' },
      { charId: 'owen',  weapon: 'ar',   anchor: 'lane_west_south', role: 'attacker', flank: 'R' },
    ],
    winCondition: 'survive_timer',
    timerSec: 90,
    rewards: { win: 60, lose: 15 },
    playerLives: 1, armorMult: 1,
  },

  // === FFA — 7-way free-for-all (the whole street, no teams) ===
  bunratty_ffa: {
    region: 'sentinel', street: 'bunratty_ct',
    name: 'Bunratty Court', scenarioName: 'Last Kid Standing',
    desc: "The entire Bunratty crew, no teams, everyone against everyone — you plus six others scattered across the street. Seven kids, one winner. Nobody's covering your back and everyone's a threat the instant they spot you. Pick your fights, use the chaos, and outlast all of them.",
    builderFn: 'buildBunrattyCourtScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'ffa_side',   // v1.265: was lane_west
    ffa: true,
    enemySetup: [
      // v1.265: the hidden starts (ffa_1–6, Michael: A); in this order every Pickup Game subset keeps the rule too
      { charId: 'sean',     weapon: 'ak47',    anchor: 'ffa_1' },
      { charId: 'nick',     weapon: 'ar',      anchor: 'ffa_2' },
      { charId: 'ryan',     weapon: 'shotgun', anchor: 'ffa_3' },
      { charId: 'mitchell', weapon: 'pistol',  anchor: 'ffa_4' },
      // v1.389: Owen and Chris swapped starts. Chris (v1.368, Priya's place) is quicker and pushier than she was: from
      // ffa_5 he marched at Mitchell along a line past your start and tagged you standing there at 6-8 s
      { charId: 'owen',     weapon: 'ar',      anchor: 'ffa_5' },
      { charId: 'chris',    weapon: 'mac10',   anchor: 'ffa_6' },   // v1.368: was Priya
    ],
    winCondition: 'last_team_standing',
    rewards: { win: 70, lose: 15 },
    playerLives: 1, armorMult: 1,
  },

  // === ZOMBIE / TAG (timer survival) — "Infection at the Cul-de-Sac" (v1.25) ===
  // Not literal zombies — it's a neighborhood game of infection tag. 6 kids with
  // NO guns try to TAG you. One touch and you're infected → you lose. You DO have
  // your gun: a hit drops a tagger where they stand, but they get back up after
  // 10 seconds and resume the chase, so shooting only buys time. Most are joggers
  // (about your speed); two are sprinters (faster than your sprint) — those are
  // the ones to watch. Survive 90 seconds without getting tagged.
  bunratty_infection: {
    region: 'sentinel', street: 'bunratty_ct',
    name: 'Bunratty Court', scenarioName: 'Infection at the Cul-de-Sac',
    desc: "New game: infection tag. Six kids, no guns — they just want to TAG you, and one touch means you're it (game over). You've still got your blaster: tag one and they hit the dirt, but they're back up in ten seconds. Most run about your speed; two are FAST, faster than your sprint, so don't get cornered. Keep moving, use the houses and cars to break their line, and survive 90 seconds.",
    builderFn: 'buildBunrattyCourtScene',
    builderArg: 'default',
    playerSpawn: 'bulb_center',
    enemySetup: [
      { charId: 'chris',    behavior: 'tagger', anchor: 'lane_west_north', zombieSprinter: true },   // v1.368: was Priya
      { charId: 'ryan',     behavior: 'tagger', anchor: 'house0_backyard', zombieSprinter: true },
      { charId: 'marcus',   behavior: 'tagger', anchor: 'house5_backyard' },
      { charId: 'sean',     behavior: 'tagger', anchor: 'lane_mid_south' },
      { charId: 'nick',     behavior: 'tagger', anchor: 'house2_backyard' },
      { charId: 'mitchell', behavior: 'tagger', anchor: 'house3_backyard' },
    ],
    winCondition: 'survive_untagged',
    timerSec: 90,
    rewards: { win: 75, lose: 18 },
    playerLives: 1, armorMult: 1,
  },

  // === TEAM — 2v4 (You + Sean vs Ryan, Mitchell, Nick, Joe) ===
  bunratty_team_2v4: {
    region: 'sentinel', street: 'bunratty_ct',
    name: 'Bunratty Court', scenarioName: 'Down Two',   // v1.406 (D.57 step 4): was Two Against the World
    desc: "Mitchell's crew plays you two up today, on purpose: however many you bring, they bring two more. They'll try to swarm you, so stay together, never get caught alone, and whittle them down one at a time from cover. Winning this one means something.",   // v1.406 (D.57 step 4): for its new sides
    builderFn: 'buildBunrattyCourtScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'lane_west',
    enemySetup: [
      { charId: 'sean',     weapon: 'ak47',    anchor: 'house1_backyard', team: 'player' },
      { charId: 'ryan',     weapon: 'shotgun', anchor: 'house2_backyard' },
      { charId: 'mitchell', weapon: 'ar',      anchor: 'house5_backyard' },
      { charId: 'nick',     weapon: 'ar',      anchor: 'hero_backyard'   },
      { charId: 'joe',      weapon: 'ump',     anchor: 'bulb_plank'      },   // v1.368: was Priya
    ],
    winCondition: 'last_team_standing',
    rewards: { win: 65, lose: 16 },
    playerLives: 1, armorMult: 1,
  },

  // === TEAM — 4v4 (You + Sean + Nick + Ryan vs Mitchell, Chris, Owen, Tyler) ===
  // Tyler's from Winnmark Court one street over — kids cross streets for the big
  // games. He's the 7th NPC that makes a full 4v4 possible on this six-kid block.
  bunratty_team_4v4: {
    region: 'sentinel', street: 'bunratty_ct',
    name: 'Bunratty Court', scenarioName: "Mitchell's Whole Crew",   // v1.406 (D.57 step 4): was Four on Four
    desc: "The biggest game on the street: Mitchell brought his whole crew, Ryan, Owen, Joe and Chris. They focus-fire and cover lanes, so this is won by coordination: push together, finish targets together, and don't let your crew get picked apart.",   // v1.406 (D.57 step 4): for its new sides
    builderFn: 'buildBunrattyCourtScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'lane_west',
    enemySetup: [
      { charId: 'sean',     weapon: 'ak47',    anchor: 'house0_backyard', team: 'player' },
      { charId: 'nick',     weapon: 'ar',      anchor: 'house1_backyard', team: 'player' },
      { charId: 'eric',     weapon: 'mp5',     anchor: 'house2_backyard', team: 'player' },   // v1.406: Ryan is Mitchell's crew
      { charId: 'mitchell', weapon: 'ar',      anchor: 'bulb_car1'       },
      { charId: 'chris',    weapon: 'mac10',   anchor: 'bulb_car2'       },   // v1.368: was Priya
      { charId: 'owen',     weapon: 'ar',      anchor: 'house5_backyard' },
      { charId: 'ryan',     weapon: 'shotgun', anchor: 'hero_backyard'   },   // v1.406: Mitchell's whole crew (was Tyler)
      { charId: 'joe',      weapon: 'ump',     anchor: 'bulb_plank'      },   // v1.406
    ],
    winCondition: 'last_team_standing',
    rewards: { win: 80, lose: 20 },
    playerLives: 1, armorMult: 1,
  },

  // === RACE — v1.354 (backlog D.71, Michael: A, 23 Oct): the go-cart race down Bunratty's hill ===
  // You coast a homemade cart from up the street past the entry to the bulb, gravity only, while five kids on the front
  // lawns shoot at you. Three lives; a tag costs one and you roll on. Reach the bulb with one left and you win.
  bunratty_go_cart: {
    region: 'sentinel', street: 'bunratty_ct',
    name: 'Bunratty Court', scenarioName: 'Downhill Derby',
    desc: "Ryan built a go-cart out of a plank, a milk crate and four lawnmower wheels, and the whole street wants a shot at you on the way down. No engine: the hill does the work. A and D steer, S drags your feet to brake, W kicks you along when you're crawling. Five kids are posted on the front lawns down the lane. Shoot back if you can, but mostly just keep rolling. Three tags and you're out; make the cul-de-sac with one left.",
    builderFn: 'buildBunrattyCourtScene',
    builderArg: 'default',
    scenarioType: 'race',
    race: true,
    playerSpawn: 'lane_west',
    enemySetup: [
      { charId: 'mitchell', weapon: 'ar',      anchor: 'race_n1', role: 'defender' },
      { charId: 'joe',      weapon: 'ump',     anchor: 'race_s1', role: 'defender' },   // v1.368: was Priya
      { charId: 'owen',     weapon: 'ar',      anchor: 'race_n2', role: 'defender' },
      { charId: 'tyler',    weapon: 'shotgun', anchor: 'race_s2', role: 'defender' },
      { charId: 'sean',     weapon: 'ak47',    anchor: 'race_n3', role: 'defender' },
    ],
    winCondition: 'race_finish',
    rewards: { win: 70, lose: 18 },
    playerLives: 3, armorMult: 1,
  },

  // =====================================================================
  // v1.35 — NIGHT scenarios. Same maps, lit by moon + streetlamps, with at
  // least one enemy carrying a flashlight (handled by the night-flashlight
  // pass in enterScenario). Two per map: a skirmish and a team battle.
  // =====================================================================

  // === Winnmark NIGHT — skirmish, Seth + Devon prowling the dark yards ===
  winnmark_night_prowl: {
    region: 'horseshoe_bend', street: 'winnmark_ct',
    name: 'Winnmark Court', scenarioName: 'After Dark',
    desc: "Nobody called the game on account of dark. Seth and Devon are still out there in the yards — and at least one of them's got a flashlight, so watch for the beam swinging across the grass. The streetlamps give you pools of light to fight around, but the gaps between them are black. Use the dark; don't get caught in a beam.",
    builderFn: 'buildWinnmarkCourtScene',
    builderArg: 'seth_yards',   // v1.341 (D.51 step 4): Seth's area
    timeOfDay: 'night',
    scenarioType: 'skirmish',
    playerSpawn: 'road_east',
    enemySpawnCluster: 'cluster_treehouse',   // v1.341: they gather out of sight (the foot of Seth's back yard), not on the open street
    enemySetup: [
      { charId: 'seth',  weapon: 'pistol', anchor: 'house2_backyard', role: 'skirmisher' },
      { charId: 'devon', weapon: 'sniper', anchor: 'brooke_backyard', role: 'skirmisher' },
    ],
    winCondition: 'kill_all',
    rewards: { win: 40, lose: 11 },
    playerLives: 1, armorMult: 1,
  },

  // === Winnmark NIGHT — the finale. v1.407 (D.57 step 4, the plan's "Seth Picks Teams"): Seth turns here. He picks
  // Trey and Brooke, and Eric, who came over to watch, plays with you: you and Eric v Seth, Trey and Brooke ===
  winnmark_night_team_2v2: {
    region: 'horseshoe_bend', street: 'winnmark_ct',
    name: 'Winnmark Court', scenarioName: 'Seth Picks Teams',   // v1.407: was Night Game: Two on Two
    desc: "Night game on Winnmark, and Seth picks the teams. He picks Trey. He picks Brooke. He doesn't pick you. Eric came over to watch, so it's you and Eric against Seth's crew, three lives for every kid, you too, respawning at your flags until one side's out. One of them's running a flashlight: it gives away their push, and it'll pin you if you're caught in the open. Fight around the lamps and the dark stretches between them.",   // v1.407 (D.57 step 4): Seth Picks Teams
    builderFn: 'buildWinnmarkCourtScene',
    builderArg: 'seth_yards',   // v1.341 (D.51 step 4): Seth's area
    timeOfDay: 'night',
    scenarioType: 'skirmish',
    playerSpawn: 'road_east',
    enemySpawnCluster: 'cluster_west',   // v1.341: they gather out of sight (the west lot's wood), not on the open street
    enemySetup: [
      { charId: 'eric',   weapon: 'pistol',  anchor: 'house2_backyard', team: 'player' },   // v1.407: Eric beside you (was Seth)
      { charId: 'seth',   weapon: 'pistol',  anchor: 'seth_backyard', role: 'skirmisher' },   // v1.407: Seth turns
      { charId: 'trey',   weapon: 'pistol',  anchor: 'trey_backyard'   },
      { charId: 'brooke', weapon: 'shotgun', anchor: 'house7_backyard' },
    ],
    winCondition: 'last_team_standing',
    rewards: { win: 46, lose: 12 },
    playerLives: 3, armorMult: 1,   // v1.407: three lives at 2 v 3 (the plan: lost 4 of 4 at 2 v 2 with the starter pistol)
  },

  // === Bunratty NIGHT — skirmish, the brothers running the dark lane ===
  bunratty_night_lane: {
    region: 'sentinel', street: 'bunratty_ct',
    name: 'Bunratty Court', scenarioName: 'Lights Out on the Lane',
    desc: "The wooded lane is pitch black between the streetlamps, and Ryan and Mitchell know it better than you. One of the brothers has a flashlight and they'll use it to flush you — the other waits in the dark for you to break cover. Stay off the lit road when you can; the woods on the shoulders are your friend tonight.",
    builderFn: 'buildBunrattyCourtScene',
    builderArg: 'default',
    timeOfDay: 'night',
    scenarioType: 'skirmish',
    playerSpawn: 'lane_west',
    enemySpawnCluster: 'cluster_bulb_night',   // v1.309: out of the lane's line (see the placement)
    enemySetup: [
      { charId: 'ryan',     weapon: 'pistol', anchor: 'house2_backyard', role: 'skirmisher' },
      { charId: 'mitchell', weapon: 'pistol', anchor: 'house5_backyard', role: 'skirmisher' },
    ],
    winCondition: 'kill_all',
    rewards: { win: 42, lose: 11 },
    playerLives: 1, armorMult: 1,
  },

  // === Bunratty NIGHT — team battle, You + Sean vs Ryan + Mitchell ===
  bunratty_night_team_2v2: {
    region: 'sentinel', street: 'bunratty_ct',
    name: 'Bunratty Court', scenarioName: 'When the Streetlights Come On',   // v1.406 (D.57 step 4): was Night Game: Sean Has Your Back
    desc: "Mitchell's crew on the dark lane, and Seth came over from Winnmark with a Spring AR to be Mitchell's plus one. Three lives for every kid, you too, respawning at your bases until one side's out. At least one of them has a flashlight; let the beam tell you where they're pushing from. Stick together, use the lamp pools, and finish one before the next can set up.",   // v1.406 (D.57 step 4): for its new sides   // v1.182: promised everyone lives; you have one (playerLives 1). v1.362 (D.28 step 5): Seth in Mitchell's place
    builderFn: 'buildBunrattyCourtScene',
    builderArg: 'default',
    timeOfDay: 'night',
    scenarioType: 'skirmish',
    playerSpawn: 'lane_west',
    enemySpawnCluster: 'cluster_bulb_night',   // v1.309: out of the lane's line (see the placement)
    enemySetup: [
      { charId: 'sean',     weapon: 'ak47',    anchor: 'house1_backyard', team: 'player' },
      { charId: 'ryan',     weapon: 'shotgun', anchor: 'house2_backyard' },
      { charId: 'mitchell', weapon: 'ar',      anchor: 'house5_backyard' },
    ],
    winCondition: 'last_team_standing',
    rewards: { win: 48, lose: 12 },
    playerLives: 1, armorMult: 1,
  },

  // ===================================================================
  // THE HOLLOW (East Roswell) — the woods battleground. Big team battles
  // drawn from the whole neighborhood roster. Player fights for TEAM B
  // (south fort, blue) vs TEAM A (north fort, red). 2–3 auto-gunners/side.
  // ===================================================================

  // --- On-ramp: 3v3 skirmish (You + Eric + Rebecca vs Seth + Sean + Ryan) ---
  hollow_skirmish_3v3: {
    region: 'east_roswell', street: 'the_hollow',
    name: 'Chattahoochee River', scenarioName: 'First Time in the Woods',
    desc: "Everyone hikes out to the spot in the woods east of the river — pallet forts at both ends, a creek down the middle, and barely any sun under the canopy. Your crew's with you against Seth's. Three a side, five lives for every kid, you too, respawning at your forts, so it's a real grind. Work the pallet walls, watch the open lanes, and let one of your crew rush while you hold an angle.",   // v1.182: promised everyone lives; you have one (playerLives 1)
    builderFn: 'buildHollowScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'team_b',
    enemySetup: [
      // Your team (south, spawn near you)
      { charId: 'eric',    weapon: 'mp5',    anchor: 'b_left',   team: 'player' },
      { charId: 'rebecca', weapon: 'pistol', anchor: 'b_right',  team: 'player' },
      // Enemy team (north fort)
      { charId: 'seth',    weapon: 'ump',    anchor: 'a_center' },
      { charId: 'sean',    weapon: 'ak47',   anchor: 'a_left'   },
      { charId: 'ryan',    weapon: 'pistol', anchor: 'a_right'  },
    ],
    enemySpawnCluster: 'cluster_north',
    winCondition: 'last_team_standing',
    npcLives: 5,
    rewards: { win: 55, lose: 14 },
    playerLives: 1, armorMult: 1,
  },

  // --- Flagship: 5v5 last team standing, 5 lives, multiple auto-gunners ---
  hollow_big_battle: {
    region: 'east_roswell', street: 'the_hollow',
    name: 'Chattahoochee River', scenarioName: 'The Big Game',
    desc: "The whole neighborhood showed up for the one everybody talks about. Your crew's on blue; Seth's whole crew is on red, one more than you, dug in at the north fort, and Seth's got a UMP. Five lives for every kid, you too, last team standing. The lanes get hot fast, so use the creek and the pallet clusters, push as a team, and don't try to trade in the open.",   // v1.406 (D.57 step 4): for its new sides
    builderFn: 'buildHollowScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'team_b',
    enemySetup: [
      // Your team — blue, south fort. Two autos (Eric MP5, Sean AK), Brooke sniper, Rebecca pistol.
      { charId: 'eric',     weapon: 'mp5',    anchor: 'b_left',   team: 'player' },
      { charId: 'sean',     weapon: 'ak47',   anchor: 'b_center', team: 'player' },
      { charId: 'brooke',   weapon: 'sniper', anchor: 'b_right',  team: 'player' },
      { charId: 'rebecca',  weapon: 'pistol', anchor: 'b_creek',  team: 'player' },
      // Enemy team — red, north fort. Three autos (Seth UMP, Mitchell AK, Devon MP5).
      { charId: 'seth',     weapon: 'ump',    anchor: 'a_center' },
      { charId: 'mitchell', weapon: 'ak47',   anchor: 'a_left'   },
      { charId: 'devon',    weapon: 'mp5',    anchor: 'a_right'  },
      { charId: 'mason',    weapon: 'sniper', anchor: 'a_fort'   },
      { charId: 'ryan',     weapon: 'shotgun',anchor: 'a_creek'  },
    ],
    enemySpawnCluster: 'cluster_north',
    winCondition: 'last_team_standing',
    npcLives: 5,
    rewards: { win: 95, lose: 22 },
    playerLives: 1, armorMult: 1,
  },

  // --- Night 5v5 — same big battle, after dark under the canopy ---
  hollow_night_battle: {
    region: 'east_roswell', street: 'the_hollow',
    name: 'Chattahoochee River', scenarioName: 'Night Game in the Woods',
    desc: "Same woods, same game, but now it's pitch dark under the canopy and the whole crew came loaded for night. Red's dug into the north fort and most of them are running lights — flashlight beams swinging through the trees and red laser dots crisscrossing the dark. The beams tell you where they're pushing, but they'll see you too. You've got your crew and Rebecca on blue. Five lives for every kid, you too, last fort standing. Move between the pallet walls, use the dark, and don't silhouette yourself crossing the creek.",   // v1.408 (D.57 step 4): your crew and the sides as built, not the old allies
    builderFn: 'buildHollowScene',
    builderArg: 'default',
    timeOfDay: 'night',
    scenarioType: 'skirmish',
    playerSpawn: 'team_b',
    enemySetup: [
      { charId: 'eric',     weapon: 'mp5',    anchor: 'b_left',   team: 'player' },
      { charId: 'sean',     weapon: 'ak47',   anchor: 'b_center', team: 'player' },
      { charId: 'brooke',   weapon: 'sniper', anchor: 'b_right',  team: 'player' },
      { charId: 'rebecca',  weapon: 'pistol', anchor: 'b_creek',  team: 'player' },
      { charId: 'seth',     weapon: 'ump',    anchor: 'a_center' },
      { charId: 'mitchell', weapon: 'ak47',   anchor: 'a_left'   },
      { charId: 'devon',    weapon: 'mp5',    anchor: 'a_right'  },
      { charId: 'mason',    weapon: 'sniper', anchor: 'a_fort'   },
      { charId: 'ryan',     weapon: 'shotgun',anchor: 'a_creek'  },
    ],
    enemySpawnCluster: 'cluster_north_night',   // v1.309: out of your start's line (see the placement)
    winCondition: 'last_team_standing',
    npcLives: 5,
    rewards: { win: 110, lose: 26 },
    playerLives: 1, armorMult: 1,
  },

  // --- 2v4 Night Team Deathmatch: You + Sean vs 4 ---
  hollow_2v4_night: {
    region: 'east_roswell', street: 'the_hollow',
    name: 'Chattahoochee River', scenarioName: 'Down Two in the Dark',   // v1.406 (D.57 step 4): was Two of Us, Four of Them (Night)
    desc: "Seth's crew is dug into the north fort with two more than you, however many you bring. Five lives for every kid, you too, respawning at your forts, so it's a long, ugly grind in the dark. They came loaded for night: flashlight beams and red laser dots sweeping the trees; let the lights tell you where they're pushing. Stick together, trade smart, and don't get caught in the open.",   // v1.406 (D.57 step 4): for its new sides   // v1.182: promised everyone lives; you have one (playerLives 1)
    builderFn: 'buildHollowScene',
    builderArg: 'default',
    timeOfDay: 'night',
    scenarioType: 'skirmish',
    playerSpawn: 'team_b',
    enemySetup: [
      { charId: 'sean',   weapon: 'ak47',    anchor: 'b_center', team: 'player' },
      { charId: 'seth',   weapon: 'ump',     anchor: 'a_center' },
      { charId: 'devon',  weapon: 'mp5',     anchor: 'a_left'   },
      { charId: 'ryan',   weapon: 'pistol',  anchor: 'a_right'  },
      { charId: 'mason',  weapon: 'sniper',  anchor: 'a_fort'   },
    ],
    enemySpawnCluster: 'cluster_north_night',   // v1.309: out of your start's line (see the placement)
    winCondition: 'last_team_standing',
    npcLives: 5,
    rewards: { win: 85, lose: 20 },
    playerLives: 1, armorMult: 1,
  },

  // --- 5v2 Juggernaut: You + 4 (spring guns) vs 2 AK juggernauts (3 lives each) ---
  hollow_juggernaut: {
    region: 'east_roswell', street: 'the_hollow',
    name: 'Chattahoochee River', scenarioName: 'Juggernauts',
    desc: "Trey and Brooke went full juggernaut — each one's carrying a full-auto AK and takes THREE tags to put down for good. It's your whole side against the two of them, but they hit way harder than you do: your whole squad's on spring pistols (grab whatever you like) while they spray. Numbers and angles are your only edge — swarm them from multiple sides, make every shot count, and don't try to trade head-on with an AK. Put three on each and it's over.",   // v1.408 (D.57 step 4): your crew and the sides as built, not the old allies
    builderFn: 'buildHollowScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'team_b',
    enemySetup: [
      // Your squad — spring weapons, default lives.
      { charId: 'eric',     weapon: 'pistol', anchor: 'b_left',   team: 'player' },
      { charId: 'rebecca',  weapon: 'pistol', anchor: 'b_right',  team: 'player' },
      { charId: 'brooke',   weapon: 'pistol', anchor: 'b_center', team: 'player' },
      { charId: 'sean',     weapon: 'pistol', anchor: 'b_creek',  team: 'player' },
      // The two juggernauts — AK + 3 lives each (per-kid override).
      { charId: 'mitchell', weapon: 'ak47',   anchor: 'a_center', lives: 3 },
      { charId: 'ryan',     weapon: 'ak47',   anchor: 'a_fort',   lives: 3 },
    ],
    enemySpawnCluster: 'cluster_north',
    winCondition: 'last_team_standing',
    npcLives: 1,
    rewards: { win: 90, lose: 22 },
    playerLives: 1, armorMult: 1,
  },

  // --- 10-way FFA, 5 lives each ---
  hollow_ffa: {
    region: 'east_roswell', street: 'the_hollow',
    name: 'Chattahoochee River', scenarioName: 'Ten-Way Free-for-All',
    desc: "Ten kids in the woods, no teams, everyone against everyone — and this one runs long: every other kid has FIVE lives, so you'll be putting some of them down again and again. You get your usual one life (plus whatever your gear gives you), so you can't afford to get reckless. Use the trees and the creek to break lines, never stand still, and outlast all nine of them.",
    builderFn: 'buildHollowScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'ffa_west',   // v1.265: was midfield; the kids' hidden starts are ffa_1–9 (Michael: A)
    ffa: true,
    enemySetup: [
      { charId: 'seth',     weapon: 'pistol',  anchor: 'ffa_1' },
      { charId: 'eric',     weapon: 'mp5',     anchor: 'ffa_8' },
      { charId: 'rebecca',  weapon: 'pistol',  anchor: 'ffa_9' },
      { charId: 'devon',    weapon: 'shotgun', anchor: 'ffa_3' },
      { charId: 'mason',    weapon: 'sniper',  anchor: 'ffa_5' },
      { charId: 'sean',     weapon: 'ak47',    anchor: 'ffa_2' },
      { charId: 'ryan',     weapon: 'shotgun', anchor: 'ffa_6' },
      { charId: 'joe',      weapon: 'ump',     anchor: 'ffa_4' },   // v1.368: was Priya
      { charId: 'brooke',   weapon: 'sniper',  anchor: 'ffa_7' },
    ],
    winCondition: 'last_team_standing',
    npcLives: 5,
    rewards: { win: 120, lose: 28 },
    playerLives: 1, armorMult: 1,
  },

  // --- Infection (Night), 9 taggers ---
  hollow_infection_night: {
    region: 'east_roswell', street: 'the_hollow',
    name: 'Chattahoochee River', scenarioName: 'Infection in the Dark',
    desc: "Infection tag, out in the pitch-black woods. Nine kids, no guns — arms stretched out like zombies, hollering 'we're gonna get you!' as they come. One touch and you're it (game over). You've got your blaster: tag one and they drop, but they're back up in ten seconds. Most run about your speed, a couple are FASTER than your sprint, and it's DARK — you'll hear them yelling before you see them. Keep moving, use the trees and the forts to break their line, and survive 90 seconds.",
    builderFn: 'buildHollowScene',
    builderArg: 'default',
    timeOfDay: 'night',
    playerSpawn: 'midfield',
    enemySetup: [
      // v1.567 (Found in play, the critic, 18 Dec): the sprinters start in the far corners, the joggers in the forts and
      // on the wings, nobody nearer your midfield start than 27 m. Chris sprinted 27 m from the south fort, behind you,
      // and Brooke jogged 15 m from b_center: you were tagged standing at 3.8 s (Bunratty Infection: 7.8 s).
      { charId: 'eric',     behavior: 'tagger', anchor: 'scatter_nw', zombieSprinter: true },
      { charId: 'chris',    behavior: 'tagger', anchor: 'scatter_se', zombieSprinter: true },   // v1.368: was Priya
      { charId: 'seth',     behavior: 'tagger', anchor: 'a_left'    },
      { charId: 'rebecca',  behavior: 'tagger', anchor: 'a_right'   },
      { charId: 'sean',     behavior: 'tagger', anchor: 'a_fort'    },
      { charId: 'ryan',     behavior: 'tagger', anchor: 'scatter_ne' },
      { charId: 'mason',    behavior: 'tagger', anchor: 'scatter_sw' },
      { charId: 'devon',    behavior: 'tagger', anchor: 'b_fort'    },
      { charId: 'brooke',   behavior: 'tagger', anchor: 'scatter_w' },
    ],
    winCondition: 'survive_untagged',
    timerSec: 90,
    rewards: { win: 100, lose: 24 },
    playerLives: 1, armorMult: 1,
  },

  // --- 5v5 Full-Auto Mayhem (Night) — EVERY NPC on full auto, 5 lives ---
  hollow_full_auto_mayhem: {
    region: 'east_roswell', street: 'the_hollow',
    name: 'Chattahoochee River', scenarioName: 'Full-Auto Mayhem (Night)',
    desc: "The gloves are off: ten kids in the dark woods and EVERY single one of them is running full-auto — AKs, MP5s, UMPs, MAC-10s, the works. Five lives for every kid, you too, last team standing. The air's going to be solid with BBs, flashlight beams, and red laser dots. You're on blue with your crew and Rebecca; red's got Seth's crew dug into the north fort. There's no trading at range in this one — pick your moments between the strings, use the trees and the creek, and push as a unit or get shredded.",   // v1.408 (D.57 step 4): your crew and the sides as built, not the old allies
    builderFn: 'buildHollowScene',
    builderArg: 'default',
    timeOfDay: 'night',
    scenarioType: 'skirmish',
    playerSpawn: 'team_b',
    enemySetup: [
      // Blue (you) — all auto.
      { charId: 'eric',     weapon: 'mp5',    anchor: 'b_left',   team: 'player' },
      { charId: 'sean',     weapon: 'ak47',   anchor: 'b_center', team: 'player' },
      { charId: 'brooke',   weapon: 'ump',    anchor: 'b_right',  team: 'player' },
      { charId: 'rebecca',  weapon: 'mac10',  anchor: 'b_creek',  team: 'player' },
      // Red — all auto.
      { charId: 'seth',     weapon: 'ump',    anchor: 'a_center' },
      { charId: 'mitchell', weapon: 'ak47',   anchor: 'a_left'   },
      { charId: 'devon',    weapon: 'mp5',    anchor: 'a_right'  },
      { charId: 'mason',    weapon: 'mac10',  anchor: 'a_fort'   },
      { charId: 'ryan',     weapon: 'ak47',   anchor: 'a_creek'  },
    ],
    enemySpawnCluster: 'cluster_north_night',   // v1.309: out of your start's line (see the placement)
    winCondition: 'last_team_standing',
    npcLives: 5,
    rewards: { win: 130, lose: 30 },
    playerLives: 1, armorMult: 1,
  },

  // ===================================================================
  // THE HOLLOW — ATTACK / DEFEND (fort objectives, v1.43)
  // These use the two pallet forts directly: storm one, or hold one. The
  // forts now have firing windows on all four walls (v1.42), so defenders
  // can hold the front line and attackers have to work the angles.
  // ===================================================================

  // --- ATTACK (day) — Storm the north fort, 5 dug-in defenders ---
  hollow_attack_north_fort: {
    region: 'east_roswell', street: 'the_hollow',
    name: 'Chattahoochee River', scenarioName: 'Take the North Fort',   // v1.406 (D.57 step 4): was Storm the North Fort
    desc: "Seth's crew got to the north fort first and dug in, with a sniper up on the lookout covering the whole approach and the rest spread across the front and side windows. You're coming up from the south end with your crew, so you can't trade in the open: use the pallet clusters and the creek line, peel them off one angle at a time, and clear the fort.",   // v1.406 (D.57 step 4): for its new sides
    builderFn: 'buildHollowScene',
    builderArg: 'south_fort_attack',   // v1.477: the pallet stack by your start (fort-spawn)
    seedArg: 'default',                // the woods as before
    scenarioType: 'attack',
    playerSpawn: 'team_b',
    crewPosts: ['b_fort', 'ffa_6', 'ffa_7', 'b_center', 'b_left'],   // v1.393 (D.57 step 1): your crew plays it, from these posts
    enemySetup: [
      { charId: 'mitchell', weapon: 'sniper',  anchor: 'a_fort',   role: 'defender' },
      { charId: 'seth',     weapon: 'ar',       anchor: 'a_center', role: 'defender' },
      { charId: 'ryan',     weapon: 'shotgun',  anchor: 'a_left',   role: 'defender' },
      { charId: 'sean',     weapon: 'ak47',     anchor: 'a_right',  role: 'defender' },
      { charId: 'mason',    weapon: 'mp5',       anchor: 'a_creek',  role: 'defender' },
    ],
    winCondition: 'kill_all',
    rewards: { win: 70, lose: 16 },
    playerLives: 1, armorMult: 1,
  },

  // --- ATTACK (night) — Storm the north fort in the dark, 6 defenders ---
  hollow_attack_north_fort_night: {
    region: 'east_roswell', street: 'the_hollow',
    name: 'Chattahoochee River', scenarioName: 'Night Assault on the Fort',
    desc: "Same north fort, but now it's pitch black under the canopy and the whole crew came loaded for night — six of them dug in. Devon's on the lookout with the sniper running a laser, and five more are spread across the front and side windows with lights sweeping the approach. The beams tell you where they're looking — but they'll see you the second you cross a lane. Work the dark between the clusters, pick them apart, and take the fort.",
    builderFn: 'buildHollowScene',
    builderArg: 'default',
    timeOfDay: 'night',
    scenarioType: 'attack',
    playerSpawn: 'team_b',
    crewPosts: ['b_fort', 'ffa_6', 'ffa_7', 'b_center', 'b_left'],   // v1.393 (D.57 step 1): your crew plays it, from these posts
    enemySetup: [
      { charId: 'devon',    weapon: 'sniper',  anchor: 'a_fort',   role: 'defender' },
      { charId: 'seth',     weapon: 'ump',     anchor: 'a_center', role: 'defender' },
      { charId: 'mason',    weapon: 'mp5',     anchor: 'a_left',   role: 'defender' },
      { charId: 'ryan',     weapon: 'shotgun', anchor: 'a_right',  role: 'defender' },
      { charId: 'mitchell', weapon: 'ak47',    anchor: 'a_creek',  role: 'defender' },
      { charId: 'sean',     weapon: 'ak47',    anchor: 'redoubt_e', role: 'defender' },
    ],
    winCondition: 'kill_all',
    rewards: { win: 100, lose: 24 },
    playerLives: 1, armorMult: 1,
  },

  // --- DEFEND (day) — Hold the south fort 90s against 5 attackers ---
  hollow_defend_south_fort: {
    region: 'east_roswell', street: 'the_hollow',
    name: 'Chattahoochee River', scenarioName: 'Hold the South Fort',
    desc: "You claimed the south fort and now Seth's whole crew wants it — five of them pushing up, and they don't quit. Tag one and he has to run all the way back to the north fort before he comes again, so every tag buys you time. Use the firing windows on all four walls, watch the front port and the creek flank at the same time, and hold for 90 seconds before they call it.",
    builderFn: 'buildHollowScene',
    builderArg: 'south_fort_walls',   // v1.345 (B.17, Michael: A): the south fort's blast wall and taller merlons
    seedArg: 'default',               // the woods as before
    scenarioType: 'defend',
    playerSpawn: 'team_b',
    enemySpawnCluster: 'redoubt_e',
    enemyRespawnCluster: 'cluster_north',   // v1.319 (B.13): tagged, they go back to the north fort, 65 m off
    crewPosts: ['b_fort', 'ffa_6', 'ffa_7', 'cluster_south', 'b_center'],   // v1.393 (D.57 step 1): your crew plays it, from these posts
    crewHold: 8,   // v1.557 (Found in play, critic 9 Dec): your crew holds within 8 m of its posts (crewPostSpot); before, they ran up at the attackers and were tagged 10-50 m out
    enemySetup: [
      { charId: 'seth',     weapon: 'ar',      anchor: 'b_center', role: 'attacker' },
      { charId: 'ryan',     weapon: 'shotgun', anchor: 'b_left',   role: 'attacker' },
      { charId: 'devon',    weapon: 'sniper',  anchor: 'b_creek',  role: 'attacker' },
      { charId: 'sean',     weapon: 'ak47',    anchor: 'b_right',  role: 'attacker' },
      { charId: 'mitchell', weapon: 'mp5',     anchor: 'redoubt_w', role: 'attacker' },
    ],
    winCondition: 'survive_timer',
    timerSec: 90,
    rewards: { win: 70, lose: 16 },
    playerLives: 1, armorMult: 1,
  },

  // --- DEFEND (night) — Hold the south fort against a 6-kid night push ---
  hollow_defend_south_fort_night: {
    region: 'east_roswell', street: 'the_hollow',
    name: 'Chattahoochee River', scenarioName: 'Last One in the Fort',   // v1.406 (D.57 step 4): was Hold the Fort (Night)
    desc: "You and your crew in the south fort, pitch dark, and Seth's crew are coming, most running full-auto with lights and lasers; they stage close, so a tagged kid is back in seconds. They'll rush the front port and flank through the creek at the same time. Pick a wall, use the windows, swing to whichever side lights up, and survive 90 seconds in the dark.",   // v1.406 (D.57 step 4): for its new sides; v1.524 (D.106): your crew holds it with you
    builderFn: 'buildHollowScene',
    builderArg: 'default',
    timeOfDay: 'night',
    scenarioType: 'defend',
    playerSpawn: 'team_b',
    enemySpawnCluster: 'redoubt_e',
    crewPosts: ['b_fort', 'ffa_6', 'ffa_7', 'cluster_south', 'b_center'],   // v1.524 (D.106): no CLUTCH; your crew holds it with you, from the day defend's posts
    crewHold: 8,   // v1.557 (Found in play, critic 9 Dec): your crew holds within 8 m of its posts (crewPostSpot); before, they ran up at the attackers and were tagged 10-50 m out
    enemySetup: [
      { charId: 'seth',     weapon: 'ump',     anchor: 'b_center', role: 'attacker' },
      { charId: 'mitchell', weapon: 'ak47',    anchor: 'b_left',   role: 'attacker' },
      { charId: 'mason',    weapon: 'mp5',     anchor: 'b_right',  role: 'attacker' },
      { charId: 'ryan',     weapon: 'shotgun', anchor: 'b_creek',  role: 'attacker' },
      { charId: 'devon',    weapon: 'sniper',  anchor: 'redoubt_w', role: 'attacker' },
      { charId: 'sean',     weapon: 'ak47',    anchor: 'b_center', role: 'attacker' },
    ],
    winCondition: 'survive_timer',
    timerSec: 90,
    rewards: { win: 110, lose: 26 },
    playerLives: 1, armorMult: 1,
  },

  // ===================================================================
  // v1.102: RIVERSIDE MARKET LOT (East Roswell) — the parking-lot zone (D.1,
  // Michael: B). Car-to-car team fights across three rows of parked cars.
  // v1.390 (D.51, real scale): the rows run north-south at the doors now, and the briefings say so (the rows, the truck
  // the store side gathers behind, Guadalajara's arches and patio, four lot lights).
  // ===================================================================

  // --- v1.103: the zone's opener, 1v1 with Marcus ---
  lot_1v1_marcus: {
    region: 'east_roswell', street: 'riverside_market',
    name: 'Riverside Market', scenarioName: 'Cart Return',
    desc: "Marcus's mom is inside doing the big shop, which gives you two about forty minutes. He's somewhere up on the walk by the store doors with his pistol; you're out by the road. The rows of parked cars run straight up at the doors, so every aisle is a lane he can see down — cross between the cars, crouch behind a bumper, and let him come to you. One hit each.",
    builderFn: 'buildMarketLotScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'team_b',
    enemySetup: [
      { charId: 'marcus', weapon: 'pistol', anchor: 'a_store', role: 'skirmisher' },   // v1.391: on the walk, 48.5 m from you (the arches were 81 m)
    ],
    winCondition: 'kill_all',
    rewards: { win: 40, lose: 10 },
    playerLives: 1, armorMult: 1,
  },

  // --- On-ramp: 3v3 across the rows ---
  lot_team_3v3: {
    region: 'east_roswell', street: 'riverside_market',
    name: 'Riverside Market', scenarioName: 'Cart Corral',   // v1.406 (D.57 step 4): was Aisle Wars
    desc: "Saturday morning, and the lot behind Riverside Market is half full. Marcus's crew sets up by the box truck at the store end; your crew's at the road end. The rows of parked cars run straight up at the doors between you: every car is cover, every aisle is a long open lane. Don't stand in an aisle. Work up a row behind the bumpers, and keep a rifle on the crossings. Three lives for every kid, you too, last team standing.",   // v1.406 (D.57 step 4): for its new sides
    builderFn: 'buildMarketLotScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'team_b',
    enemySetup: [
      { charId: 'eric',   weapon: 'mp5',    anchor: 'b_road_w',  team: 'player' },
      { charId: 'brooke', weapon: 'sniper', anchor: 'b_road_e',  team: 'player' },
      { charId: 'marcus', weapon: 'ak47',   anchor: 'a_store_w' },
      { charId: 'jamie',  weapon: 'ump',    anchor: 'a_store_e' },
      { charId: 'tyler',  weapon: 'shotgun',anchor: 'a_truck'   },
    ],
    enemySpawnCluster: 'cluster_doors',   // v1.391: in front of the west doors (the night matches' huddle hides behind the truck)
    winCondition: 'last_team_standing',
    npcLives: 3,
    rewards: { win: 70, lose: 18 },
    playerLives: 1, armorMult: 1,
  },

  // --- v1.103: hold the store front for 90 s against a push from the road ---
  lot_defend_store: {
    region: 'east_roswell', street: 'riverside_market',
    name: 'Riverside Market', scenarioName: 'Hold the Doors',
    desc: "You called the store front, so now you have to keep it. Marcus, Jamie, Tyler and Devon come up from the road, row by row, and a tagged kid walks back to the road and comes again. The tower, the swings on the walk, the ice cage and the truck are your cover; the ends of the rows are theirs. Watch the aisles that run straight at you, and both ends of the fire lane. Survive 90 seconds.",   // v1.408 (D.57 step 4): your crew and the sides as built, not the old allies
    builderFn: 'buildMarketLotScene',
    builderArg: 'default',
    scenarioType: 'defend',
    resultHold: 'the doors',   // v1.117: the lose line names what was held
    playerSpawn: 'team_a',
    enemySpawnCluster: 'cluster_south',
    crewPosts: ['ffa_6', 'a_dumpster', 'a_store', 'ffa_2', 'a_store_w'],   // v1.393 (D.57 step 1): your crew plays it, from these posts
    crewHold: 8,   // v1.557 (Found in play, critic 9 Dec): your crew holds within 8 m of its posts (crewPostSpot); before, they ran up at the attackers and were tagged 10-50 m out
    enemySetup: [
      { charId: 'jamie', weapon: 'ump',     anchor: 'b_road_w', role: 'attacker', flank: 'L' },
      { charId: 'tyler', weapon: 'shotgun', anchor: 'b_road',   role: 'attacker', flank: 'C' },
      { charId: 'owen',  weapon: 'ar',      anchor: 'b_road_e', role: 'attacker', flank: 'R' },
    ],
    winCondition: 'survive_timer',
    timerSec: 90,
    rewards: { win: 80, lose: 20 },
    playerLives: 1, armorMult: 1,
  },

  // --- v1.103: free-for-all across the whole lot ---
  lot_ffa: {
    region: 'east_roswell', street: 'riverside_market',
    name: 'Riverside Market', scenarioName: 'Lot Free-for-All',   // v1.406 (D.57 step 4): was Everybody for Themselves
    desc: "No teams. Seven kids start hidden over the whole lot, behind a car, on the walk or under Guadalajara's arches, and anyone you see is a target. The aisles are long and open, so whoever crosses one first usually gets tagged. Stay in the rows, let the others find each other, and be the last one standing.",
    builderFn: 'buildMarketLotScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    // v1.134 (Michael: B): seven hidden starts, yours behind a car at the lot's east edge (was mid-lot, with the six
    // kids on the side lines in sight of each other, so 3–4 were out a second after the opening hold)
    playerSpawn: 'ffa_edge',
    ffa: true,
    enemySetup: [
      { charId: 'marcus',  weapon: 'ak47',    anchor: 'ffa_1' },
      { charId: 'jamie',   weapon: 'ump',     anchor: 'ffa_2' },
      { charId: 'tyler',   weapon: 'shotgun', anchor: 'ffa_3' },
      { charId: 'chris',   weapon: 'mac10',   anchor: 'ffa_4' },   // v1.368: was Priya
      { charId: 'owen',    weapon: 'ar',      anchor: 'ffa_5' },
      { charId: 'brooke',  weapon: 'pistol',  anchor: 'ffa_6' },
    ],
    winCondition: 'last_team_standing',
    rewards: { win: 90, lose: 20 },
    playerLives: 1, armorMult: 1,
  },

  // --- Capstone: 4v4 after closing, under the lot lights ---
  lot_night_4v4: {
    region: 'east_roswell', street: 'riverside_market',
    name: 'Riverside Market', scenarioName: 'After Close',
    desc: "The store's dark, the lot's empty but for the night-shift cars, and the tall lot lights make four bright islands down the rows. Marcus's crew and Seth hold the store front, with Devon on the rifle by the truck; your crew's at the road. Four a side, four lives for every kid, you too. Stay out of the lamplight — anyone standing under a lamp is lit up for the whole lot.",   // v1.408 (D.57 step 4): your crew and the sides as built, not the old allies
    builderFn: 'buildMarketLotScene',
    builderArg: 'default',
    timeOfDay: 'night',
    scenarioType: 'skirmish',
    playerSpawn: 'team_b',
    enemySetup: [
      { charId: 'eric',     weapon: 'mp5',    anchor: 'b_road_w',  team: 'player' },
      { charId: 'sean',     weapon: 'ak47',   anchor: 'b_road_e',  team: 'player' },
      { charId: 'rebecca',  weapon: 'pistol', anchor: 'b_aisle_w', team: 'player' },
      { charId: 'seth',     weapon: 'ump',    anchor: 'a_store'   },
      { charId: 'mitchell', weapon: 'ak47',   anchor: 'a_store_w' },
      { charId: 'devon',    weapon: 'sniper', anchor: 'a_truck'   },
      { charId: 'mason',    weapon: 'mp5',    anchor: 'a_dumpster'},
    ],
    enemySpawnCluster: 'cluster_north',
    winCondition: 'last_team_standing',
    npcLives: 4,
    rewards: { win: 120, lose: 28 },
    playerLives: 1, armorMult: 1,
  },

  // ===================================================================
  // v1.130: NORTHCLIFF TRACE (Northcliff / Martin's Landing) — the fifth zone (D.1, Michael: A). Houses on a hill
  // above a creek: uphill yards, downhill yards, a bulb fort at the west end, the twins' fort on the creek bank.
  // ===================================================================

  // --- Opener: 1v1 with Evan down by the creek ---
  northcliff_1v1_evan: {
    region: 'northcliff', street: 'northcliff_trace',
    name: 'Northcliff Trace', scenarioName: 'Down by the Creek',
    desc: "First time up in Northcliff, and Evan says he'll show you how they play it here. The street runs along the side of a hill: the yards on the right climb to the woods, the ones on the left drop away to the creek. He's somewhere in the low yards with a pistol. Bigger yards than you're used to, and longer looks across them — don't cross one standing up. One hit each.",
    builderFn: 'buildNorthcliffScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'road_east',
    enemySetup: [
      { charId: 'evan', weapon: 'pistol', anchor: 'yard_s2', role: 'skirmisher' },
    ],
    winCondition: 'kill_all',
    rewards: { win: 50, lose: 12 },
    playerLives: 1, armorMult: 1,
  },

  // --- Capstone (for now): 3v3 against the Stoneglen twins ---
  northcliff_twins_3v3: {
    region: 'northcliff', street: 'northcliff_trace',
    name: 'Northcliff Trace', scenarioName: 'The Stoneglen Twins',
    // v1.421 (D.51, Northcliff at real scale): their base is the bend at the west corner now, the bulb is gone
    desc: "Haden and Connor came over from Stoneglen Close with Fernando, and they've set up past the corner house, where the street bends north up the hill. Your crew's with you at this end. Fernando has the rifle and the high yard behind the corner house — he can see the bend and the back yards. The twins don't sit still: when one of them goes, the other comes after you. Three lives for every kid, you too, last team standing.",   // v1.408 (D.57 step 4): your crew and the sides as built, not the old allies
    builderFn: 'buildNorthcliffScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'road_east',
    enemySetup: [
      { charId: 'andrew',   weapon: 'mp5',    anchor: 'road_e_n',  team: 'player' },
      { charId: 'alex',     weapon: 'ak47',   anchor: 'road_e_s',  team: 'player' },
      { charId: 'haden',    weapon: 'ump',    anchor: 'bulb_car_n', holdNear: 40 },   // v1.429: up the leg until you're within 40 m
      { charId: 'connor',   weapon: 'ump',    anchor: 'bulb_car_s', holdNear: 40 },
      { charId: 'fernando', weapon: 'sniper', anchor: 'yard_n3', role: 'defender' },   // v1.131: holds the high yard (was: huddled at the bulb and stayed)
    ],
    enemySpawnCluster: 'cluster_bulb',
    winCondition: 'last_team_standing',
    npcLives: 3,
    rewards: { win: 130, lose: 30 },
    playerLives: 1, armorMult: 1,
  },

  // --- v1.131: defend the twins' creek fort, 90 s ---
  northcliff_defend_creek: {
    region: 'northcliff', street: 'northcliff_trace',
    name: 'Northcliff Trace', scenarioName: 'Hold the Creek Fort',
    desc: "The twins built their fort on the creek bank, and now it's yours to hold. Haden and Connor come down the hill from the street with Mason's crew, yard by yard, and a tagged kid walks back up to the road and comes again. They have the high ground and you have the walls. Watch the yards either side of the fort, not just the slope in front of it. Survive 90 seconds.",   // v1.408 (D.57 step 4): your crew and the sides as built, not the old allies
    builderFn: 'buildNorthcliffScene',
    builderArg: 'default',
    scenarioType: 'defend',
    resultHold: 'the creek fort',
    playerSpawn: 'creek_fort',
    enemySpawnCluster: 'cluster_road',
    crewPosts: ['creek_fort', 'yard_s2', 'yard_s3', 'yard_s1', 'creek_w'],   // v1.393 (D.57 step 1): your crew plays it, from these posts (v1.421: creek_w for the bulb, now their base up the hill)
    crewHold: 8,   // v1.557 (Found in play, critic 9 Dec): your crew holds within 8 m of its posts (crewPostSpot); before, they ran up at the attackers and were tagged 10-50 m out
    // v1.564 (Found in play, critic 14 Dec): the four yard posts' kids start on them (64-scenario-flow, v1.558's flag). From
    // beside you, the west two walked 12-27 m along the open bank in the opening volley (Joe out by 4.1 s in 3 of 12 rounds,
    // Caleb by 3.4 s in 2), and the kid for the east yard hid behind the fort and never left (Owen out there 12 of 12).
    // Each yard post has its box between it and the road; the fort's own post stays beside you
    crewStartOnPosts: ['yard_s1', 'yard_s2', 'yard_s3', 'creek_w'],
    enemySetup: [
      { charId: 'haden',  weapon: 'ump',     anchor: 'road_w',     role: 'attacker', flank: 'L' },
      { charId: 'connor', weapon: 'shotgun', anchor: 'road_mid_n', role: 'attacker', flank: 'C' },
      { charId: 'diego',  weapon: 'mp5',     anchor: 'road_mid_s', role: 'attacker', flank: 'R' },
    ],
    winCondition: 'survive_timer',
    timerSec: 90,
    rewards: { win: 90, lose: 22 },
    playerLives: 1, armorMult: 1,
  },

  // --- v1.131: the zone capstone, 4v4 at night against Bellfield Court ---
  northcliff_night_4v4: {
    region: 'northcliff', street: 'northcliff_trace',
    name: 'Northcliff Trace', scenarioName: "Mason's Last Stand",   // v1.406 (D.57 step 4): was Bellfield After Dark
    // v1.362 (D.28 step 5): Seth in Fernando's place (SETH_ZONE_MATCHES)
    // v1.421 (D.51): the bend at the west corner for the bulb
    desc: "Mason brought his whole crew over from Bellfield after dinner, Christian, Fernando, Haden and Connor, and Seth came up with them with a burst rifle. They've taken the bend at the far end, where the street turns up the hill, and the high yard behind the corner house, one more than you; your crew's at this end of the street. Four streetlamps, and everything between them is dark. Four lives for every kid, you too. Keep out of the lamplight, and don't stand on the skyline in the high yards.",   // v1.406 (D.57 step 4): for its new sides
    builderFn: 'buildNorthcliffScene',
    builderArg: 'default',
    timeOfDay: 'night',
    scenarioType: 'skirmish',
    playerSpawn: 'road_east',
    enemySetup: [
      { charId: 'andrew',    weapon: 'mp5',    anchor: 'road_e_n',  team: 'player' },
      { charId: 'alex',      weapon: 'ak47',   anchor: 'road_e_s',  team: 'player' },
      { charId: 'evan',      weapon: 'ump',    anchor: 'yard_n1',   team: 'player' },
      { charId: 'mason',     weapon: 'ak47',   anchor: 'bulb_car_n' },
      { charId: 'christian', weapon: 'shotgun',anchor: 'bulb_car_s' },
      { charId: 'diego',     weapon: 'mp5',    anchor: 'bulb_fort'  },
      { charId: 'fernando',  weapon: 'sniper', anchor: 'yard_n3', role: 'defender' },
    ],
    enemySpawnCluster: 'cluster_bulb',
    enemyHoldNear: 30,   // v1.431: their side holds the bend until a foe is within 30 m of a kid's spot (see startScenario)
    winCondition: 'last_team_standing',
    npcLives: 4,
    rewards: { win: 150, lose: 34 },
    playerLives: 1, armorMult: 1,
  },

  // --- v1.138: the twins' treehouse at Stoneglen Close (D.7, Michael: A) ---
  // v1.316 (D.55 step 6, Michael: A on "The twins' course"): the yard is their course now and the treehouse is gone, so
  // King of the Treehouse is King of the Course: Connor holds the big sandbag bunker where the oak stood. The id stays
  // (saves, the phone's texts and the ladder key off it).
  stoneglen_treehouse: {
    region: 'northcliff', street: 'stoneglen_close',
    name: 'Stoneglen Close', scenarioName: 'King of the Course',
    desc: "The twins built a course in their backyard: plywood walls with firing slots, tyre stacks, a pallet wall, a little plywood tower, and in the middle a big sandbag bunker. Connor has the bunker, and from in there he can see most of the yard. Haden starts at the fort by the west trees and comes looking for you. Work your way up the course from cover to cover and tag them both. One hit each.",
    builderFn: 'buildTwinsCourseScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'behind_shed',   // v1.185: out of Connor's sight (decisions, Michael: A); v1.316: out of the bunker's
    enemySetup: [
      { charId: 'connor', weapon: 'mp5',    anchor: 'bunker', role: 'defender' },
      { charId: 'haden',  weapon: 'pistol', anchor: 'fort', role: 'skirmisher' },
    ],
    winCondition: 'kill_all',
    rewards: { win: 70, lose: 16 },
    playerLives: 1, armorMult: 1,
  },

  // --- v1.144: hold the treehouse while the twins climb up after you (D.7, Michael: A) ---
  // v1.316 (D.55 step 6, Michael: A): Hold the Bunker. 90 s in the big bunker while the twins come from the house end
  // and Evan shoots from the nest under the road bank. The climbing goes; v1.165's rule (Michael: C) stays in its new
  // form: Evan holds fire until the first twin is close (holdUntilNear).
  stoneglen_hold_treehouse: {
    region: 'northcliff', street: 'stoneglen_close',
    name: 'Stoneglen Close', scenarioName: 'Hold the Bunker',
    desc: "This time the big bunker is yours, and the twins want it back. Haden and Connor come out of the house and up the course at you; a tagged twin walks back to the patio and comes again. Evan is in the sandbag nest under the road bank behind you, and once a twin gets close he shoots at anything showing over the bags. Keep low, watch the way in on the west side, and don't let them in. Survive 90 seconds.",
    builderFn: 'buildTwinsCourseScene',
    builderArg: 'default',
    scenarioType: 'defend',
    resultHold: 'the bunker',
    openingHoldSec: 5,   // v1.316: nobody fires for 5 s (2.5 elsewhere): the twins come up the course before they shoot
    playerSpawn: 'bunker',
    enemySpawnCluster: 'cluster_patio',
    crewPosts: ['ply_e', 'shed', 'ply_w', 'fort', 'bunker'],   // v1.393 (D.57 step 1): your crew plays it, from these posts
    enemySetup: [
      { charId: 'haden',  weapon: 'ump',     anchor: 'boxes_w', role: 'attacker', flank: 'L' },
      { charId: 'connor', weapon: 'shotgun', anchor: 'boxes_e', role: 'attacker', flank: 'R' },
      // v1.165 (Michael: C), v1.316: Evan holds fire until a twin is within 7 m of you
      { charId: 'evan',   weapon: 'mp5',     anchor: 'road_bank', role: 'defender', holdUntilNear: 7 },
    ],
    winCondition: 'survive_timer',
    timerSec: 90,
    rewards: { win: 80, lose: 20 },
    playerLives: 1, armorMult: 1,
  },

  // ===================================================================
  // v1.186: BELLFIELD COURT — the Bellfield kids' own cul-de-sac (decisions, Michael: C on the control room, 10 Oct:
  // a small map with a 1v1 and a 3v3). In Northcliff's chain after the treehouse, before the creek-fort defend.
  // ===================================================================

  // --- 1v1 with Mason on his own street ---
  bellfield_1v1_mason: {
    region: 'northcliff', street: 'bellfield_ct',
    name: 'Bellfield Court', scenarioName: "Mason's Court",
    desc: "Bellfield Court is a short dead end: three houses a side, one at the top of the bulb, and a little island with a tree in the middle of it. Mason says it's his street, so you play it his way: one pistol, one hit. He's down by the kid fort at the top of the bulb, and the backyards run behind the houses on both sides, fenced at the back, so he can come round either way. Don't walk down the middle of the road.",
    builderFn: 'buildBellfieldCourtScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'entry',
    enemySetup: [
      { charId: 'mason', weapon: 'pistol', anchor: 'bulb_fort', role: 'skirmisher' },
    ],
    winCondition: 'kill_all',
    rewards: { win: 75, lose: 18 },
    playerLives: 1, armorMult: 1,
  },

  // --- 3v3 against the Bellfield kids at home ---
  bellfield_3v3: {
    region: 'northcliff', street: 'bellfield_ct',
    name: 'Bellfield Court', scenarioName: 'Bellfield Bulb',
    desc: "Your crew came over to Bellfield Court for a rematch on the Bellfield kids' own street. Christian and Diego are behind the cars at the mouth of the bulb, and Fernando has the fort on the lawn at the top of it. You start at the bottom of the street. The backyards behind both rows are the long way round, behind the fence and out of the street's sight. Three lives for every kid, you too, last team standing.",   // v1.408 (D.57 step 4): your crew and the sides as built, not the old allies
    builderFn: 'buildBellfieldCourtScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'entry',
    enemySetup: [
      { charId: 'andrew',    weapon: 'mp5',     anchor: 'entry_n',    team: 'player' },
      { charId: 'evan',      weapon: 'ump',     anchor: 'entry_s',    team: 'player' },
      { charId: 'christian', weapon: 'shotgun', anchor: 'bulb_car_s' },
      { charId: 'diego',     weapon: 'mp5',     anchor: 'bulb_car_n' },
      { charId: 'fernando',  weapon: 'ak47',    anchor: 'bulb_fort'  },
    ],
    enemySpawnCluster: 'cluster_bulb',
    winCondition: 'last_team_standing',
    npcLives: 3,
    rewards: { win: 110, lose: 26 },
    playerLives: 1, armorMult: 1,
  },

  // --- v1.187: defend the kid fort at the top of the bulb, 90 s (decisions, "After Bellfield Court", Michael: C) ---
  bellfield_defend_fort: {
    region: 'northcliff', street: 'bellfield_ct',
    name: 'Bellfield Court', scenarioName: 'Hold the Bulb Fort',
    desc: "You got to the Bellfield kids' fort on the lawn at the top of the bulb before they did, and now they want it back. Mason, Christian and Diego come up the street from the bottom, and a tagged kid walks back down to the entry and comes again. The fort's wall faces the street, but its back is open to the head house's lawn, and they will come round the sides of it to get in. Watch the island and the cars at the mouth of the bulb, and look over your shoulder. Survive 90 seconds.",
    builderFn: 'buildBellfieldCourtScene',
    builderArg: 'default',
    scenarioType: 'defend',
    resultHold: 'the bulb fort',
    playerSpawn: 'fort',
    enemySpawnCluster: 'cluster_east',
    crewPosts: ['bulb_fort', 'bulb_island', 'bulb_car_s', 'yard_s3', 'yard_n3'],   // v1.393 (D.57 step 1): your crew plays it, from these posts
    crewHold: 8,   // v1.557 (Found in play, critic 9 Dec): your crew holds within 8 m of its posts (crewPostSpot); before, they ran up at the attackers and were tagged 10-50 m out
    enemySetup: [
      { charId: 'mason',     weapon: 'mp5',     anchor: 'front_n',    role: 'attacker', flank: 'L' },
      { charId: 'christian', weapon: 'shotgun', anchor: 'front_s',    role: 'attacker', flank: 'C' },
      { charId: 'diego',     weapon: 'ump',     anchor: 'bulb_car_n', role: 'attacker', flank: 'R' },
    ],
    winCondition: 'survive_timer',
    timerSec: 90,
    rewards: { win: 85, lose: 20 },
    playerLives: 1, armorMult: 1,
  },

  // --- v1.188: a night 4v4 on the Bellfield kids' own street (decisions, "After Bellfield Court", Michael: C) ---
  bellfield_night_4v4: {
    region: 'northcliff', street: 'bellfield_ct',
    name: 'Bellfield Court', scenarioName: 'Lamplight on Bellfield',
    desc: "Your crew wanted a rematch on Bellfield's own street, after dark. You're at the bottom of the street. Mason and Christian have the cars at the mouth of the bulb, Diego the island, and Fernando the kid fort at the top of it. No rifle tonight; Fernando says the street's too short for it. Four streetlamps light the street in pools, and everything between them, and the backyards behind both rows, is dark. Four a side, four lives for every kid, you too. Don't stand under a lamp.",   // v1.408 (D.57 step 4): your crew and the sides as built, not the old allies
    builderFn: 'buildBellfieldCourtScene',
    builderArg: 'default',
    timeOfDay: 'night',
    scenarioType: 'skirmish',
    playerSpawn: 'entry',
    enemySetup: [
      { charId: 'haden',     weapon: 'ump',     anchor: 'entry_n',      team: 'player' },
      { charId: 'connor',    weapon: 'mp5',     anchor: 'entry_s',      team: 'player' },
      { charId: 'evan',      weapon: 'ak47',    anchor: 'cluster_east', team: 'player' },
      // v1.266 (decisions, "Lamplight on Bellfield: Fernando's AK can reach your start", Michael: A): the four start in
      // the bulb houses' west yards, where the houses hide them from the entry, and walk out to their spots. From the
      // huddle at the bulb's mouth Fernando and Christian had a line down the street, and an AK tagged a player at the
      // entry at 4.6 s; the kid fort's 1.12 m walls hide no standing kid. They come back there when tagged, too.
      { charId: 'mason',     weapon: 'ak47',    anchor: 'bulb_car_n',  spawnAt: [-21, -17] },
      { charId: 'christian', weapon: 'shotgun', anchor: 'bulb_car_s',  spawnAt: [-21, 17] },
      { charId: 'diego',     weapon: 'mp5',     anchor: 'bulb_island', spawnAt: [-24, -20] },
      // v1.188: no rifle. From the fort it fired 0-3 shots a round at night; from the north car it tagged a player
      // standing at the entry 3.08 s after BEGIN in 6 of 8 rounds (the straight street gives it the entry from anywhere).
      // A UMP, not his 3v3 AK (and Evan the AK): the other way round our side lost 47 lives to their 31 in 4 rounds; this way 38 to 33
      { charId: 'fernando',  weapon: 'ump',     anchor: 'bulb_fort',   spawnAt: [-24, 20] },
    ],
    enemySpawnCluster: 'cluster_bulb',
    winCondition: 'last_team_standing',
    npcLives: 4,
    rewards: { win: 130, lose: 30 },
    playerLives: 1, armorMult: 1,
  },

  // --- v1.189: capture the flag, the second new match type (backlog D.15; decisions "After Bellfield's four", Michael: A).
  // One flag a side at each end of the street: ours by the entry, theirs on the head house's lawn by the fort. Walk onto
  // theirs to pick it up and carry it to ours to score; tagged while carrying, you drop it where you stood, and a kid of
  // its own side who touches it sends it home (so does 20 s on the ground). First to two. Everyone comes back when
  // tagged (99 lives, shown as ∞; you respawn at your start), as in VIP. One kid a side (`ctf: 'run'`) goes for the
  // flag; the rest fight as in a team match, and any kid near a loose flag grabs it or sends it home.
  // v1.191 (decisions "Flags on Bellfield never ends", Michael: C): a 5:00 clock (most flags wins, a tie pays as a loss),
  // and Christian (`ctf: 'push'`) no longer waits by their flag: only Fernando keeps it.
  bellfield_ctf: {
    region: 'northcliff', street: 'bellfield_ct',
    name: 'Bellfield Court', scenarioName: 'Flags on Bellfield',
    desc: "Capture the flag on the Bellfield kids' street. Our blue flag is in the road below the entry; theirs is red, in the bulb short of the island, with the kid fort up behind it. Walk onto theirs to grab it and bring it back to ours to score; get tagged with it and you drop it where you stand. Your crew goes for their flag or holds the street with you; Mason runs for ours. Fernando keeps their flag from the fort; Christian comes down the street at you. Everybody comes back when tagged, so trading tags gets you nowhere. First to two flags, or whoever has more when the five minutes are up; a tie counts for nothing.",   // v1.408 (D.57 step 4): your crew and the sides as built, not the old allies
    builderFn: 'buildBellfieldCourtScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'entry',
    // v1.546 (backlog D.123, Michael, playtest "Waiting at your flag", 5 Dec: "the flag is right on the enemy spawn ...
    // maybe we need to make the spawn points and the flag locations not on top of each other"): each flag stands about
    // 10 m up the street from its side's start and base, ours from (30.5, 0), theirs from (-23, -3.2) on their huddle
    ctf: { ours: [22, 0], theirs: [-14, -3], toWin: 2, lanes: [[2, -22], [2, 22]], clock: 300 },   // lanes: the backyards, the way round; v1.191: a 5:00 clock
    enemySetup: [
      { charId: 'andrew',    weapon: 'mp5',     anchor: 'entry_n',    team: 'player', ctf: 'run' },
      { charId: 'evan',      weapon: 'ump',     anchor: 'entry_s',    team: 'player' },
      { charId: 'mason',     weapon: 'mp5',     anchor: 'bulb_car_n', ctf: 'run' },
      { charId: 'christian', weapon: 'shotgun', anchor: 'bulb_car_s', ctf: 'push' },   // v1.191: pushes; Fernando alone keeps the flag
      { charId: 'fernando',  weapon: 'ak47',    anchor: 'bulb_fort'  },
    ],
    enemySpawnCluster: 'cluster_bulb',
    winCondition: 'last_team_standing',
    npcLives: 99,
    rewards: { win: 120, lose: 28 },
    playerLives: 1, armorMult: 1,
  },

  // --- v1.317: the Northcliff pool, a 1v1 round the tennis courts (D.55 step 7, Michael: A, after Bellfield) ---
  pool_1v1_christian: {
    region: 'northcliff', street: 'northcliff_pool',
    name: 'Northcliff Pool', scenarioName: 'Round the Courts',
    desc: "The pool is where the whole neighborhood ends up, but at this hour it's just you and Christian. He's out on the far tennis court, and the courts are all fence: three metres of dark chain-link with a gate on the west side, one at each end and one more by the parking. BBs go through the fence, you don't, so pick your gate. You start behind the pump house between the pool and the courts. One pistol each, one hit.",
    builderFn: 'buildNorthcliffPoolScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'pump_house_w',
    enemySetup: [
      { charId: 'christian', weapon: 'pistol', anchor: 'court_b_far', role: 'skirmisher' },
    ],
    winCondition: 'kill_all',
    rewards: { win: 80, lose: 18 },
    playerLives: 1, armorMult: 1,
  },

  // --- v1.318: the night game at the pool (D.55 step 7, Michael: A) ---
  pool_night_3v3: {
    region: 'northcliff', street: 'northcliff_pool',
    name: 'Northcliff Pool', scenarioName: 'After Hours at the Pool',   // v1.409 (D.57, Michael: A): the club's finale keeps Night Swim
    desc: "Somebody left the pool lights on, and the whole neighborhood heard about it. Your crew's at the parking lot; Mason, Christian and the twins came in over the fence by the tennis courts, with Evan and Andrew. The pool glows, three lamps light the parking and the courts' far corner, and the rest of the club is dark. The courts' fence stops you but not a BB. Three a side, three lives for every kid, you too, last team standing.",   // v1.408 (D.57 step 4): your crew and the sides as built, not the old allies
    builderFn: 'buildNorthcliffPoolScene',
    builderArg: 'default',
    timeOfDay: 'night',
    scenarioType: 'skirmish',
    playerSpawn: 'parking_west',
    enemySetup: [
      { charId: 'haden',     weapon: 'ump',     anchor: 'snack_bar',    team: 'player' },
      { charId: 'connor',    weapon: 'mp5',     anchor: 'parking_e',    team: 'player' },
      { charId: 'mason',     weapon: 'ak47',    anchor: 'court_a_far' },
      { charId: 'christian', weapon: 'shotgun', anchor: 'pump_house' },
      { charId: 'diego',     weapon: 'mp5',     anchor: 'deck_south' },
    ],
    enemySpawnCluster: 'cluster_courts',
    winCondition: 'last_team_standing',
    npcLives: 3,
    rewards: { win: 110, lose: 26 },
    playerLives: 1, armorMult: 1,
  },

  // ===================================================================
  // v1.155: HOLLINS RIDGE HIGH (East Roswell) — the sixth zone (D.1, Michael: A, control room 4 Oct). A made-up
  // high school: the brick front and the staff row, six portables, the practice field, the home bleachers.
  // v1.453 (D.51, card fable/d51-hollins-ridge): the whole campus at real scale, the matches in three areas (Michael: A,
  // 6 Nov): After the Bell at the front entrance (builderArg 'front'), The Portables and Hold the Portables in the west
  // lot with four portables at its north end ('lot'), Friday Night Lights in the stadium ('stadium'). The ids stay.
  // ===================================================================

  // --- Opener: 1v1 with Jordan after school (v1.190: was Tyler, from Wayt Road; the id stays for saves) ---
  school_1v1_tyler: {
    region: 'east_roswell', street: 'hollins_ridge_high',
    name: 'Hollins Ridge High', scenarioName: 'After the Bell',
    desc: "The last bell's gone and you're out the front doors. Jordan's waiting for you in the east lot, in among the cars with his pistol, and he knows every row. The circle drive and the flagpole's island are in the open between you; the guest parking on your right and the cars along the walk are the way round. One hit each.",   // v1.453: the front entrance
    builderFn: 'buildHighSchoolScene',
    builderArg: 'front',
    scenarioType: 'skirmish',
    playerSpawn: 'team_b',
    enemySetup: [
      { charId: 'jordan', weapon: 'pistol', anchor: 'a_lot', role: 'skirmisher' },   // v1.190: was Tyler; v1.453: the east lot
    ],
    winCondition: 'kill_all',
    rewards: { win: 55, lose: 13 },
    playerLives: 1, armorMult: 1,
  },

  // --- 3v3: the school's kids at the portables (v1.190: were the Bunratty kids) ---
  school_portables_3v3: {
    region: 'east_roswell', street: 'hollins_ridge_high',
    name: 'Hollins Ridge High', scenarioName: 'The Portables',
    desc: "Caleb, Nathan and Sophie go to Hollins Ridge, and they've taken the portables: four trailer classrooms in a row at the top of the west lot, by the blue-roofed building. Your crew's with you at the bottom of the lot. Go up the rows of parked cars, not the open aisles. Nathan will sit back by the building and pick; Sophie will come down the side. Three lives for every kid, you too, last team standing.",   // v1.408 (D.57 step 4); v1.453: the west lot
    builderFn: 'buildHighSchoolScene',
    builderArg: 'lot',
    scenarioType: 'skirmish',
    playerSpawn: 'team_b',
    enemySetup: [
      { charId: 'eric',     weapon: 'mp5',  anchor: 'b_cars_w', team: 'player' },   // v1.453: the west lot's anchors
      { charId: 'rebecca',  weapon: 'ak47', anchor: 'b_cars_e', team: 'player' },
      { charId: 'caleb',    weapon: 'ump',  anchor: 'a_port_e' },     // v1.190: the school's own kids (were Ryan, Mitchell, Priya)
      { charId: 'nathan',   weapon: 'ak47', anchor: 'a_shed' },
      { charId: 'sophie',   weapon: 'mp5',  anchor: 'a_cars_e' },
    ],
    enemySpawnCluster: 'cluster_north',
    winCondition: 'last_team_standing',
    npcLives: 3,
    rewards: { win: 140, lose: 32 },
    playerLives: 1, armorMult: 1,
  },

  // --- v1.156: hold the portables for 90 s against a push from the field ---
  school_defend_portables: {
    region: 'east_roswell', street: 'hollins_ridge_high',
    name: 'Hollins Ridge High', scenarioName: 'Hold the Portables',
    desc: "Caleb, Malik and Sophie want their portables back, and you're in the gap between the middle two. They come up the west lot from the bottom: one round the west end by the blue-roofed building, one straight up the middle aisle at you, one round the east end. A tagged kid walks back down the lot and comes again. Every gap between two portables is a door they can come through, so don't watch just one. Survive 90 seconds.",   // v1.453: the west lot
    builderFn: 'buildHighSchoolScene',
    builderArg: 'lot',
    scenarioType: 'defend',
    resultHold: 'the portables',
    playerSpawn: 'portables',
    enemySpawnCluster: 'cluster_field',
    crewPosts: ['hp_gap_w', 'hp_gap_e', 'hp_end_w', 'hp_end_e', 'hp_back'],   // v1.393 (D.57 step 1): your crew plays it, from these posts; v1.453: round the row
    crewHold: 8,   // v1.557 (Found in play, critic 9 Dec): your crew holds within 8 m of its posts (crewPostSpot); before, they ran up at the attackers and were tagged 10-50 m out
    enemySetup: [
      { charId: 'caleb',  weapon: 'ump',     anchor: 'hp_att_w', role: 'attacker', flank: 'L' },   // v1.190: were Marcus, Jamie, Trey
      { charId: 'malik',  weapon: 'shotgun', anchor: 'hp_att_c', role: 'attacker', flank: 'C' },
      { charId: 'sophie', weapon: 'mp5',     anchor: 'hp_att_e', role: 'attacker', flank: 'R' },
    ],
    winCondition: 'survive_timer',
    timerSec: 90,
    rewards: { win: 100, lose: 24 },
    playerLives: 1, armorMult: 1,
  },

  // --- v1.156: the zone capstone, 4v4 at night ---
  school_night_4v4: {
    region: 'east_roswell', street: 'hollins_ridge_high',
    name: 'Hollins Ridge High', scenarioName: 'Friday Night Lights',
    // v1.362 (D.28 step 5): Seth in Nathan's place (SETH_ZONE_MATCHES)
    desc: "No game tonight, but somebody left the stadium lights on. Caleb and Sophie are on the field with Seth, who's carrying a P90 now, and they've brought Grant, who's set up with the rifle out on the turf where he can see both ends of the home stands. Your crew's with you in the concourse behind the stands. The way onto the track is round either end of the stands, out of the dark and into the floodlights. Four a side, four lives for every kid, you too.",   // v1.408 (D.57 step 4); v1.453: the stadium
    builderFn: 'buildHighSchoolScene',
    resultRegroup: 'under the home stands',   // v1.566: the stadium match's lose line
    builderArg: 'stadium',
    timeOfDay: 'night',
    scenarioType: 'skirmish',
    playerSpawn: 'stand',            // v1.177: out of the rifle's line (Owen's then, Grant's since v1.190); v1.453: the concourse behind the home stands
    allyDeploy: true,                // v1.179: Eric, Rebecca and Brooke walk from the start to their posts
    enemySetup: [
      { charId: 'eric',     weapon: 'mp5',    anchor: 'b_gate_n',  team: 'player' },   // v1.453: the stadium's anchors
      { charId: 'rebecca',  weapon: 'ak47',   anchor: 'b_gate_s',  team: 'player' },
      { charId: 'brooke',   weapon: 'ump',    anchor: 'b_booth',   team: 'player' },
      { charId: 'caleb',    weapon: 'ump',    anchor: 'st_north' },   // v1.190: the school's own kids (were Ryan, Mitchell, Priya, Owen)
      { charId: 'nathan',   weapon: 'ak47',   anchor: 'st_mid' },
      { charId: 'sophie',   weapon: 'mp5',    anchor: 'st_south' },
      { charId: 'grant',    weapon: 'sniper', anchor: 'st_rifle', role: 'defender' },
    ],
    enemySpawnCluster: 'cluster_north',
    winCondition: 'last_team_standing',
    npcLives: 4,
    rewards: { win: 160, lose: 36 },
    playerLives: 1, armorMult: 1,
  },

  // ===================================================================
  // v1.157: WILLOW BEND COUNTRY CLUB (Horseshoe Bend) — the seventh zone (D.1, Michael: A, control room 4 Oct). A
  // made-up club next to Winnmark: the clubhouse and its veranda, the pool, the 18th green, the pond, the cart barn.
  // v1.445 (D.51, card fable/d51-willow-bend): the swim and tennis centre on the river's bend at real scale. Pool's Closed
  // and Night Swim play the pool area (builderArg 'pool'), the other three the course area ('course', 'ride').
  // ===================================================================

  // --- Opener: 1v1 with Brooke at the shut pool ---
  club_1v1_brooke: {
    region: 'horseshoe_bend', street: 'willow_bend_cc',
    name: 'Willow Bend Country Club', scenarioName: "Pool's Closed",
    desc: "The club shut the pools for the season, so Brooke hopped the fence. She's on the deck with her pistol, somewhere among the loungers, the umbrellas and the slide tower, and you're on the lawn below the pickleball courts. The fence is solid and taller than you; there are two gates in it from the courts' side. You can shoot across the water but you can't walk it, so each pool is a wall with a window in it. One hit each.",   // v1.445: the real centre
    builderFn: 'buildCountryClubScene',
    builderArg: 'pool',
    scenarioType: 'skirmish',
    playerSpawn: 'lawn_n',   // v1.445: the lawn's north end, by the courts
    enemySetup: [
      { charId: 'brooke', weapon: 'pistol', anchor: 'a_lounge', role: 'skirmisher' },   // v1.445
    ],
    winCondition: 'kill_all',
    rewards: { win: 60, lose: 14 },
    playerLives: 1, armorMult: 1,
  },

  // --- 3v3: the Winnmark kids on the 18th ---
  club_eighteenth_3v3: {
    region: 'horseshoe_bend', street: 'willow_bend_cc',
    name: 'Willow Bend Country Club', scenarioName: 'The Eighteenth',
    desc: "Seth, Marcus and Jamie came down the course from Winnmark and took the cart yard, among the parked carts and the mowers by the barn. Your crew's with you on the tee at the bottom of the fairway. The fairway's open apart from a few big oaks and the bunkers by the green; the clay courts are fenced in chain-link you can see and shoot through but not walk through, with gates at the corners. Jamie will rush with the shotgun; Marcus likes the carts. Three lives for every kid, you too, last team standing.",   // v1.445 (D.51): the real centre; v1.408 (D.57 step 4): your crew and the sides as built
    builderFn: 'buildCountryClubScene',
    builderArg: 'course',
    scenarioType: 'skirmish',
    playerSpawn: 'team_b',
    enemySetup: [
      { charId: 'sean',   weapon: 'mp5',     anchor: 'b_tee',     team: 'player' },   // v1.445: the course area's anchors
      { charId: 'trey',   weapon: 'ak47',    anchor: 'b_path',    team: 'player' },
      { charId: 'seth',   weapon: 'ak47',    anchor: 'a_yard' },
      { charId: 'marcus', weapon: 'ump',     anchor: 'a_yard_e' },
      { charId: 'jamie',  weapon: 'shotgun', anchor: 'a_yard_w' },
    ],
    enemySpawnCluster: 'cluster_north',
    winCondition: 'last_team_standing',
    npcLives: 3,
    rewards: { win: 150, lose: 34 },
    playerLives: 1, armorMult: 1,
  },

  // --- v1.364 (backlog D.72, Michael: B, 27 Oct): the ride-along, Eric drives a golf cart round the course, you shoot ---
  // Two laps of the loop up the cart path and round the fairway (the scene's rideLoop) on the cart's back seat while
  // five kids in the bunkers and the trees shoot at you. Three lives; a tag costs one and he drives on (the race's rule).
  // v1.445 (D.51; Michael: A, 5 Nov): one lap of the real ~265 m loop round the clay courts and down the fairway.
  club_cart_ride: {
    region: 'horseshoe_bend', street: 'willow_bend_cc',
    name: 'Willow Bend Country Club', scenarioName: 'Cart Path Only',
    desc: "Eric found the key in one of the carts in the yard by the barn, and he's driving. You're on the back seat with your gun, facing wherever you like. He takes it once round the long loop: up the path between the clay courts and the pickleball courts, west through the cart yard, down the whole fairway past the green and the big oaks, and back along the south of the courts, slowing for the corners. Marcus, Jamie, Trey, Brooke and Devon are dug into the bunkers, the trees, the yard and the courts along the way, and you're the only thing on the course that moves. You can't steer and you can't get off: just shoot. Three tags and you're out; make it round with one left.",   // v1.445: the real loop, once
    builderFn: 'buildCountryClubScene',
    builderArg: 'ride',
    scenarioType: 'race',
    ride: true,
    playerSpawn: 'team_b',
    enemySetup: [
      { charId: 'marcus', weapon: 'ump',     anchor: 'ride_yard',  role: 'defender' },   // v1.445: round the real loop
      { charId: 'jamie',  weapon: 'shotgun', anchor: 'ride_court', role: 'defender' },
      { charId: 'trey',   weapon: 'mp5',     anchor: 'ride_oak',   role: 'defender' },
      { charId: 'brooke', weapon: 'ump',     anchor: 'ride_path',  role: 'defender' },
      { charId: 'devon',  weapon: 'ar',      anchor: 'ride_green', role: 'defender' },
    ],
    winCondition: 'race_finish',
    rewards: { win: 120, lose: 28 },
    playerLives: 3, armorMult: 1,
  },

  // --- v1.158: hold the gazebo for 90 s against a push from the clubhouse lawn ---
  // v1.445 (D.51; Michael: C, 5 Nov): the real centre has no gazebo; it is the roofed bench shelter between the west
  // block's two clay courts, and the match is Hold the Shelter (the id stays, for saves)
  club_defend_gazebo: {
    region: 'horseshoe_bend', street: 'willow_bend_cc',
    name: 'Willow Bend Country Club', scenarioName: 'Hold the Shelter',
    desc: "Marcus, Jamie and Trey want the bench shelter between the two clay courts, and you're in it. Its walls come up to your waist on the north, west and south; the east is open, the way in. The courts are fenced in chain-link: it stops a kid but not a BB, so they can shoot at you through it and you at them. They come at you from the fairway: one through the cart yard and in at the north gate, one straight across from the oaks, one round the south. A tagged kid walks back to the fairway and comes again. Crouch and the walls cover you; stand and you can see. Survive 90 seconds.",   // v1.445: the real centre
    builderFn: 'buildCountryClubScene',
    builderArg: 'course',
    scenarioType: 'defend',
    resultHold: 'the shelter',
    playerSpawn: 'gazebo',
    enemySpawnCluster: 'cluster_course',
    crewPosts: ['sh_post_n', 'sh_post_s', 'sh_post_w', 'sh_post_e', 'sh_post_gw'],   // v1.393 (D.57 step 1): your crew plays it, from these posts; v1.445: round the shelter
    crewHold: 8,   // v1.557 (Found in play, critic 9 Dec): your crew holds within 8 m of its posts (crewPostSpot); before, they ran up at the attackers and were tagged 10-50 m out
    // v1.558 (Found in play, critic 10 Dec): your crew start on their posts round the shelter (64-scenario-flow); from beside you, the kids who saw the fairway at once never walked out to theirs
    // v1.559 (Found in play, critic 11 Dec): only on the north, south and east posts. The two fairway posts (west, north-west
    // gate) stand 12-13 m out in the open in front of the shelter, and a kid starting there was tagged in the opening
    // volley (Christian 12 of 12 rounds by 4.8 s, Owen 11 of 12 by 7.1 s); those two start beside you and walk out
    crewStartOnPosts: ['sh_post_n', 'sh_post_s', 'sh_post_e'],
    enemySetup: [
      { charId: 'marcus', weapon: 'ump',     anchor: 'sh_yard',  role: 'attacker', flank: 'L' },
      { charId: 'jamie',  weapon: 'shotgun', anchor: 'sh_fair',  role: 'attacker', flank: 'C' },
      { charId: 'trey',   weapon: 'mp5',     anchor: 'sh_south', role: 'attacker', flank: 'R' },
    ],
    winCondition: 'survive_timer',
    timerSec: 90,
    rewards: { win: 110, lose: 26 },
    playerLives: 1, armorMult: 1,
  },

  // --- v1.158: the zone capstone, 4v4 at night ---
  club_night_4v4: {
    region: 'horseshoe_bend', street: 'willow_bend_cc',
    name: 'Willow Bend Country Club', scenarioName: 'Night Swim',
    desc: "The pool lights are on and nobody's swimming. Seth, Marcus and Jamie are back, and they've brought Devon, who's set up with the rifle behind the loungers on the far side of the deck, looking down it at the gates. Your crew's on the lawn by the pickleball courts, behind the fence. The pools glow, so anyone on the deck is lit up; the courts' lights are on; the lawn is dark. Two gates in the fence. Four a side, four lives for every kid, you too.",   // v1.445 (D.51): the real centre; v1.408 (D.57 step 4): your crew and the sides as built
    builderFn: 'buildCountryClubScene',
    builderArg: 'pool',
    timeOfDay: 'night',
    scenarioType: 'skirmish',
    playerSpawn: 'team_b',
    enemySetup: [
      { charId: 'sean',   weapon: 'mp5',     anchor: 'b_lawn',    team: 'player' },   // v1.445: the pool area's anchors
      { charId: 'trey',   weapon: 'ak47',    anchor: 'b_lawn_e',  team: 'player' },
      { charId: 'brooke', weapon: 'ump',     anchor: 'b_planter', team: 'player' },
      { charId: 'seth',   weapon: 'ak47',    anchor: 'a_porch' },
      { charId: 'marcus', weapon: 'ump',     anchor: 'a_well' },
      { charId: 'jamie',  weapon: 'shotgun', anchor: 'a_cabana' },
      { charId: 'devon',  weapon: 'sniper',  anchor: 'a_deck_e',  role: 'defender' },   // v1.445: behind the loungers, on the west gates
    ],
    enemySpawnCluster: 'cluster_north',
    winCondition: 'last_team_standing',
    npcLives: 4,
    rewards: { win: 170, lose: 38 },
    playerLives: 1, armorMult: 1,
  },
  // ===================================================================
  // v1.159: INSIDE RIVERSIDE MARKET (East Roswell) — the eighth zone (D.1, Michael: A, control room 5 Oct). The grocery
  // store whose lot is the fourth zone, from the inside: checkouts, five aisles, produce, freezers, the deli, the stockroom.
  // ===================================================================

  // --- Opener: 1v1 with Tyler in the aisles ---
  store_1v1_tyler: {
    region: 'east_roswell', street: 'riverside_market_inside',
    name: 'Inside Riverside Market', scenarioName: 'Cleanup on Aisle Five',
    desc: "Tyler's dad is the night manager, so Tyler gets the store before it opens. He's somewhere in the back by the dairy coolers with his pistol; you came in through the front doors. The shelves are taller than you and stop a BB, so every aisle is a corridor and the only way across is the gap halfway down or the open ends. The freezers and the produce tables are waist high: crouch behind them. One hit each.",
    builderFn: 'buildGroceryStoreScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'team_b',
    enemySetup: [
      { charId: 'tyler', weapon: 'pistol', anchor: 'a_dairy', role: 'skirmisher' },
    ],
    winCondition: 'kill_all',
    rewards: { win: 64, lose: 15 },
    playerLives: 1, armorMult: 1,
  },

  // --- 3v3: the lot kids, checkouts against the stockroom ---
  store_price_check_3v3: {
    region: 'east_roswell', street: 'riverside_market_inside',
    name: 'Inside Riverside Market', scenarioName: 'Price Check',
    desc: "Marcus, Jamie and Tyler came in through the loading dock and hold the stockroom. Your crew's with you at the checkouts. There are three doorways through the back wall, and five aisles between you and them. Jamie's shotgun is made for an aisle; don't race him down one. The counters, the freezers and the produce are your cover out front; the pallets and the forklift are theirs. Three lives for every kid, you too, last team standing.",   // v1.408 (D.57 step 4): your crew and the sides as built, not the old allies
    builderFn: 'buildGroceryStoreScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'team_b',
    enemySetup: [
      { charId: 'eric',   weapon: 'mp5',     anchor: 'b_lane_w', team: 'player' },
      { charId: 'brooke', weapon: 'ump',     anchor: 'b_service', team: 'player' },
      { charId: 'marcus', weapon: 'ak47',    anchor: 'a_stock_w' },
      { charId: 'jamie',  weapon: 'shotgun', anchor: 'a_dairy' },
      { charId: 'tyler',  weapon: 'ump',     anchor: 'a_frozen' },
    ],
    enemySpawnCluster: 'cluster_north',
    winCondition: 'last_team_standing',
    npcLives: 3,
    rewards: { win: 155, lose: 35 },
    playerLives: 1, armorMult: 1,
  },

  // --- v1.160: hold the service desk for 90 s against a push out of the stockroom ---
  store_defend_desk: {
    region: 'east_roswell', street: 'riverside_market_inside',
    name: 'Inside Riverside Market', scenarioName: 'Customer Service',
    desc: "You and your crew have the service desk, the corner behind the counter by the front doors. The counter comes up to your chest on two sides; the way in is along the east wall, past the deli. Marcus, Jamie and Tyler come out of the stockroom with their friends: down the deli wall, through the freezers and round by the checkouts. A tagged kid walks back to the stockroom and comes again. Crouch and the counter covers you; stand and you can see over it. Hold it 90 seconds.",   // v1.532 (C.10): written for your crew holding it with you (a crew match since v1.524)
    builderFn: 'buildGroceryStoreScene',
    builderArg: 'default',
    scenarioType: 'defend',
    resultHold: 'the service desk',
    playerSpawn: 'desk',
    enemySpawnCluster: 'cluster_north',
    crewPosts: ['b_endcap', 'cluster_south'],   // v1.524 (D.106): no CLUTCH; your crew holds the desk with you (they spread round it)
    crewHold: 8,   // v1.557 (Found in play, critic 9 Dec): your crew holds within 8 m of its posts (crewPostSpot); before, they ran up at the attackers and were tagged 10-50 m out
    enemySetup: [
      { charId: 'marcus', weapon: 'ump',     anchor: 'b_deli_s',  role: 'attacker', flank: 'L' },
      { charId: 'jamie',  weapon: 'shotgun', anchor: 'b_frozen_s', role: 'attacker', flank: 'C' },
      { charId: 'tyler',  weapon: 'mp5',     anchor: 'b_doors',   role: 'attacker', flank: 'R' },
    ],
    winCondition: 'survive_timer',
    timerSec: 90,
    rewards: { win: 115, lose: 27 },
    playerLives: 1, armorMult: 1,
  },

  // --- v1.160: the zone capstone, 4v4 with the lights off ---
  store_night_4v4: {
    region: 'east_roswell', street: 'riverside_market_inside',
    name: 'Inside Riverside Market', scenarioName: 'Graveyard Shift',   // v1.406 (D.57 step 4): was Lights Out
    desc: "The store's shut and the ceiling's dark. The coolers glow down the back aisle, the exit signs are red, and a few night lights hang over the floor; the aisles between them are black. Tyler's dad is on the night shift, and Tyler's brought everybody, one more than you: Marcus and Jamie, and Devon with the rifle in the stockroom's middle doorway, where he can see straight down aisle 3. Your crew's at the checkouts. Four lives for every kid, you too.",   // v1.406 (D.57 step 4): for its new sides
    builderFn: 'buildGroceryStoreScene',
    builderArg: 'default',
    timeOfDay: 'night',
    scenarioType: 'skirmish',
    playerSpawn: 'team_b',
    enemySetup: [
      { charId: 'eric',    weapon: 'mp5',     anchor: 'b_lane_w',  team: 'player' },
      { charId: 'brooke',  weapon: 'ump',     anchor: 'b_service', team: 'player' },
      { charId: 'rebecca', weapon: 'ak47',    anchor: 'b_produce', team: 'player' },
      { charId: 'marcus',  weapon: 'ak47',    anchor: 'a_stock_w' },
      { charId: 'jamie',   weapon: 'shotgun', anchor: 'a_dairy' },
      { charId: 'tyler',   weapon: 'ump',     anchor: 'a_frozen' },
      { charId: 'devon',   weapon: 'sniper',  anchor: 'a_door_c', role: 'defender' },
    ],
    enemySpawnCluster: 'cluster_north',
    winCondition: 'last_team_standing',
    npcLives: 4,
    rewards: { win: 175, lose: 40 },
    playerLives: 1, armorMult: 1,
  },

  // v1.205 (D.20 step 4, Michael: B on "The last Saturday: where is your street?", his note: "Bunratty Court should be
  // 'my street'"): the summer ends with one big match on your own street, Bunratty Court, on Saturday 30 August. A
  // day 6v6, last team standing, three lives each: your crew from the west entry against Seth's crew in the bulb. It is
  // the fifth card after the store's night match and the last match of the ladder; winning it turns the calendar to
  // the big day and brings a last text.
  last_saturday: {   // v1.275 (D.28 step 3): your crew v Seth and his seven, 6 v 8
    region: 'sentinel', street: 'bunratty_ct',
    name: 'Bunratty Court', scenarioName: 'The Last Saturday',
    desc: "Saturday 30 August, the last Saturday of summer, and it's on your street. Everybody came: your crew is with you at the west end, and Seth's whole crew has the bulb: Seth, Trey, Brooke, Tyler, Evan, Andrew, Garrett and Colin. Six of you against eight, three lives for everybody, last team standing; tagged, you walk back to the west end and go again. School's Tuesday. Make it count.",
    builderFn: 'buildBunrattyCourtScene',
    builderArg: 'default',
    scenarioType: 'skirmish',
    playerSpawn: 'lane_west',
    finale: true,
    // v1.251 (decisions "The Last Saturday: what is a life for you?", Michael: A): your three lives are three tags, each
    // sending you back to the west end with 2 s of cover, as in the Pickup Game; the briefing's promise kept
    tagSendsHome: true,
    enemySetup: [
      { charId: 'eric',     weapon: 'mp5',     anchor: 'lane_west_north', team: 'player' },
      { charId: 'rebecca',  weapon: 'ak47',    anchor: 'lane_west_south', team: 'player' },
      { charId: 'brooke',   weapon: 'shotgun', anchor: 'house0_backyard', team: 'player' },
      { charId: 'sean',     weapon: 'ak47',    anchor: 'house3_backyard', team: 'player' },
      { charId: 'trey',     weapon: 'ar',      anchor: 'house1_backyard', team: 'player' },
      { charId: 'seth',     weapon: 'ump',     anchor: 'bulb_car1'       },
      { charId: 'devon',    weapon: 'mp5',     anchor: 'house2_backyard' },
      { charId: 'mitchell', weapon: 'ak47',    anchor: 'bulb_car2'       },
      { charId: 'mason',    weapon: 'mp5',     anchor: 'bulb_plank'      },
      { charId: 'marcus',   weapon: 'ump',     anchor: 'hero_backyard'   },
      { charId: 'ryan',     weapon: 'shotgun', anchor: 'house5_backyard' },
    ],
    winCondition: 'last_team_standing',
    npcLives: 3,
    rewards: { win: 200, lose: 50 },
    playerLives: 3, armorMult: 1,
  },

  // v1.170 (backlog D.15, Michael: A): VIP. Each side guards one kid in a cap: one life, a pistol, holding his spot.
  // Everyone else, you included, comes back when tagged (99 lives, shown as ∞; you respawn at your start). Tag their
  // VIP and you win; lose yours and you lose.
  bunratty_vip: {
    region: 'sentinel', street: 'bunratty_ct',
    name: 'Bunratty Court', scenarioName: 'Cover Nick',   // v1.406 (D.57 step 4): was Protect Ryan
    desc: "Nick's wearing the blue cap, so Nick's the VIP: one tag on him and your side loses. Mitchell's in the red cap down in the bulb, behind the plank. Everyone else, you, your crew and Mitchell's, runs back and comes again when tagged, as often as it takes. Keep Nick out of the open and go get Mitchell.",   // v1.406 (D.57 step 4): for its new sides
    builderFn: 'buildBunrattyCourtScene',
    builderArg: 'vip',   // v1.272: the default court plus a 1.5 m plank barricade at their VIP's spot
    seedArg: 'default',  // v1.272: laid out under the default seed, so every prop and tree stays where it was
    scenarioType: 'skirmish',
    playerSpawn: 'lane_west',
    vip: true,
    enemySetup: [
      { charId: 'nick',     weapon: 'pistol',  anchor: 'house0_backyard', team: 'player', vip: true, role: 'defender', lives: 1 },   // v1.406: your VIP is Nick (was Ryan, Mitchell's brother)
      { charId: 'sean',     weapon: 'ak47',    anchor: 'house1_backyard', team: 'player' },
      { charId: 'eric',     weapon: 'mp5',     anchor: 'house2_backyard', team: 'player' },
      { charId: 'mitchell', weapon: 'pistol',  anchor: 'bulb_plank', vip: true, role: 'defender', lives: 1 },   // v1.368 (D.58): their VIP, was Priya
      { charId: 'joe',      weapon: 'ar',      anchor: 'house4_backyard' },   // v1.368: not Mitchell's old bulb_car1 (or bulb_car2): from the bulb Joe walked his advance through the fort and through Mitchell
      { charId: 'owen',     weapon: 'ar',      anchor: 'house5_backyard', spawnAt: [37.5, -1.9] },   // v1.178 (D.18, Michael: C): starts and comes back behind the east car, out of Sean's line (the fort's walls are too low to stop it)
      { charId: 'ryan',     weapon: 'shotgun', anchor: 'hero_backyard'   },   // v1.406: Ryan with his brother (was Tyler)
    ],
    winCondition: 'last_team_standing',
    npcLives: 99,
    rewards: { win: 90, lose: 22 },
    playerLives: 1, armorMult: 1,
  },

  // v1.170 (D.15): VIP at night in the lot. Seth guards the dumpsters in the red cap; Rebecca is yours, in blue.
  lot_vip_night: {
    region: 'east_roswell', street: 'riverside_market',
    name: 'Riverside Market', scenarioName: 'Night Shift',
    desc: "Same dark lot, new rules. Eric's in the blue cap: he's your VIP, one tag and it's over. Marcus is in the red cap, back by the dumpsters at the store's west corner, and his cousin Seth came to back him up. Everybody else comes back as many times as it takes, so trading tags gets you nowhere: get a line on Marcus, and keep one on whoever's hunting Eric.",   // v1.406 (D.57 step 4): for its new sides
    builderFn: 'buildMarketLotScene',
    builderArg: 'vip_night',   // v1.175 (D.17): the default lot plus a dumpster at Rebecca's spot
    timeOfDay: 'night',
    scenarioType: 'skirmish',
    playerSpawn: 'team_b',
    vip: true,
    enemySetup: [
      { charId: 'eric',     weapon: 'pistol', anchor: 'b_road_w',  team: 'player', vip: true, role: 'defender', lives: 1 },   // v1.406 (D.57 step 4): yours a crew kid (was Rebecca)
      { charId: 'nick',     weapon: 'ar',     anchor: 'b_road_e',  team: 'player' },
      { charId: 'sean',     weapon: 'ak47',   anchor: 'b_aisle_w', team: 'player' },
      { charId: 'marcus',   weapon: 'pistol', anchor: 'a_dumpster', vip: true, role: 'defender', lives: 1 },   // v1.406: theirs Marcus (was Seth)
      { charId: 'jamie',    weapon: 'ak47',   anchor: 'a_store'   },
      { charId: 'devon',    weapon: 'mp5',    anchor: 'a_store_w' },
      { charId: 'seth',     weapon: 'ump',    anchor: 'a_store_e' },   // v1.406: Seth backs his cousin
    ],
    enemySpawnCluster: 'cluster_north',
    winCondition: 'last_team_standing',
    npcLives: 99,
    rewards: { win: 110, lose: 26 },
    playerLives: 1, armorMult: 1,
  },
};

// v1.511 (backlog D.105, the maps half of D.104; audit 1 of 7, Michael: A, 4 Dec: "Out is out, or Lives with real bases"):
// each Lives match's bases, one a side, where its blue and red markers stand. `player` is your side's, `enemy` the other's;
// a defend has the attackers' only (its defenders are out is out). Each base is on ground clear of walls and cover for
// 3 m round its centre, inside the play box, and a kid can walk to it from every start of its side
// (`tests/bases-check.mjs`). Your side's is your start; the other's is its huddle, nudged to clear ground. Winnmark and
// Bunratty first, with their fall and winter matches; the other maps keep their builders' `teamBases` until theirs land.
// D.104's walk home reads these through `scenarioBases`.
const SCENARIO_BASES = {
  // Winnmark, the bulb (the box's old names at the real lots)
  winnmark_squad_basics:    { player: { x: 32, z: 0 },      enemy: { x: -24.5, z: 1.5 } },
  winnmark_team_2v3:        { player: { x: 32, z: 0 },      enemy: { x: -24, z: 1 } },
  winnmark_team_3v3:        { player: { x: 32, z: 0 },      enemy: { x: -24, z: 1 } },
  winnmark_defend_culdesac: {                               enemy: { x: 32.5, z: 0.5 } },
  winnmark_last_stand:      {                               enemy: { x: 32.5, z: 0.5 } },
  fall_wk_squad:            { player: { x: 32, z: 0 },      enemy: { x: -24.5, z: 1.5 } },
  fall_wk_leaf_fort:        {                               enemy: { x: 31, z: 1.5 } },
  winter_wk_short:          { player: { x: 32, z: 0 },      enemy: { x: -24.5, z: 0 } },
  winter_wk_snow_day:       { player: { x: 32, z: 0 },      enemy: { x: -24.5, z: 1.5 } },
  // Winnmark, round Seth's lot
  winnmark_team_2v2:        { player: { x: 130, z: 0 },     enemy: { x: 70.5, z: 21.5 } },
  winnmark_night_team_2v2:  { player: { x: 130, z: 0 },     enemy: { x: 70.5, z: 21.5 } },
  // v1.536 (backlog D.117, Michael: A, 5 Dec): the attackers' base 22 m west of the foot of Seth's back yard, at the nearest open
  // ground out of every crew post's sight (v1.534: at (101.5, 57) your crew tagged them 0.9 s after each comeback)
  winnmark_defend_treehouse:{                               enemy: { x: 85.5, z: 42 } },
  fall_wk_wingman:          { player: { x: 130, z: 0 },     enemy: { x: 70.5, z: 21.5 } },
  // v1.547 (backlog 124, Michael: A, 6 Dec): the winter copy's attackers' base moved to the summer's spot, as v1.536
  winter_wk_treehouse:      {                               enemy: { x: 85.5, z: 42 } },
  // Bunratty Court
  bunratty_team_2v1:        { player: { x: -22, z: -1.5 },  enemy: { x: 19.5, z: 0.5 } },
  bunratty_team_2v2:        { player: { x: -22, z: -1 },    enemy: { x: 20, z: 1 } },
  bunratty_team_2v4:        { player: { x: -22, z: -1 },    enemy: { x: 25.5, z: 2 } },
  bunratty_team_4v4:        { player: { x: -22, z: -1 },    enemy: { x: 30, z: -3 } },
  bunratty_night_team_2v2:  { player: { x: -20.5, z: -1.5 },enemy: { x: 33, z: -17.5 } },
  // v1.522 (Found in play, from v1.514): the red base behind the east car, 1.7 m east of Owen's start (v1.178, D.18,
  // Michael: C), where the car's body is in every line from Sean's six spots: 0 of 720 of his BBs reach a kid on it, 9-63
  // at the old (28.5, 7). 2 m of room there (the car west, the trunks east), as a fort floor's own room.
  bunratty_vip:             { player: { x: -25, z: -1.5 },  enemy: { x: 39.2, z: -1.8, clear: 2 } },
  last_saturday:            { player: { x: -22, z: -1.5 },  enemy: { x: 31.5, z: -5 } },
  bunratty_hold_the_fort:   {                               enemy: { x: -34.5, z: 0 } },
  bunratty_pincer:          {                               enemy: { x: -34.5, z: 1 } },
  fall_bn_raking:           { player: { x: -22, z: -1 },    enemy: { x: 15.5, z: -2 } },
  fall_bn_halloween:        { player: { x: -20.5, z: -1.5 },enemy: { x: 33, z: -17.5 } },
  fall_bn_hold:             {                               enemy: { x: -35.5, z: 0.5 } },
  winter_bn_first_snow:     { player: { x: -22, z: -1.5 },  enemy: { x: 19, z: 1.5 } },
  winter_bn_crew:           { player: { x: -22, z: -1 },    enemy: { x: 34.5, z: -5.5 } },
  // v1.512 (D.105): the Hollow. The bases are the two pallet forts' floors ("respawning at your forts"): `clear` is the
  // room the fort's walls leave round the centre, 1.5 m, where open ground elsewhere gets 3
  hollow_skirmish_3v3:      { player: { x: 2, z: 30, clear: 1.5 }, enemy: { x: -2, z: -30, clear: 1.5 } },
  hollow_big_battle:        { player: { x: 2, z: 30, clear: 1.5 }, enemy: { x: -2, z: -30, clear: 1.5 } },
  hollow_night_battle:      { player: { x: 2, z: 30, clear: 1.5 }, enemy: { x: -2, z: -30, clear: 1.5 } },
  hollow_2v4_night:         { player: { x: 2, z: 30, clear: 1.5 }, enemy: { x: -2, z: -30, clear: 1.5 } },
  hollow_juggernaut:        { player: { x: 2, z: 30, clear: 1.5 }, enemy: { x: -2, z: -30, clear: 1.5 } },
  hollow_full_auto_mayhem:  { player: { x: 2, z: 30, clear: 1.5 }, enemy: { x: -2, z: -30, clear: 1.5 } },
  fall_hw_leaves:           { player: { x: 2, z: 30, clear: 1.5 }, enemy: { x: -2, z: -30, clear: 1.5 } },
  fall_hw_big:              { player: { x: 2, z: 30, clear: 1.5 }, enemy: { x: -2, z: -30, clear: 1.5 } },
  // v1.523 (Found in play, from v1.514): the day defend's tagged attackers run back to the north fort (B.13,
  // `enemyRespawnCluster`), so their marker stands there, on the fort's floor as in the Hollow's team matches, 3.6 m
  // from cluster_north where their ring is (too near the box's edge for the disc); they still open from the east bank.
  // The night one has no such run: they come back where they huddle, and its base stays there.
  hollow_defend_south_fort: {                               enemy: { x: -2, z: -30, clear: 1.5 } },
  hollow_defend_south_fort_night: {                         enemy: { x: 23.5, z: -3.5 } },
  // v1.512 (D.105): the Riverside Market lot: yours at the road end, theirs at their huddle by the box truck or the store
  lot_team_3v3:             { player: { x: 36.5, z: 14.5 }, enemy: { x: 4, z: -22.5 } },
  winter_lot_corral:        { player: { x: 36.5, z: 14.5 }, enemy: { x: 2.5, z: -22 } },
  lot_night_4v4:            { player: { x: 36.5, z: 14.5 }, enemy: { x: 35, z: -23.5 } },
  winter_lot_close:         { player: { x: 36.5, z: 14.5 }, enemy: { x: 35, z: -23.5 } },
  lot_vip_night:            { player: { x: 36.5, z: 14.5 }, enemy: { x: 35, z: -23.5 } },
  lot_defend_store:         {                               enemy: { x: -13.5, z: 22 } },
  winter_lot_doors:         {                               enemy: { x: -12, z: 22 } },
  // v1.512 (D.105): inside the store
  store_price_check_3v3:    { player: { x: 10, z: 13 },     enemy: { x: 6, z: -25 } },
  store_night_4v4:          { player: { x: 10, z: 13 },     enemy: { x: 6, z: -25 } },
  store_defend_desk:        {                               enemy: { x: 6, z: -25 } },
  // v1.516 (D.105): Northcliff Trace. Yours at your start by the east edge, theirs up the west leg where they gather
  // (2 m off their day huddle, 1.3 m off the night one); the creek defend's attackers where they start
  northcliff_twins_3v3:     { player: { x: 37.5, z: -3 },   enemy: { x: -38, z: -31.5 } },
  northcliff_night_4v4:     { player: { x: 37.5, z: -3 },   enemy: { x: -42.5, z: -35.5 } },
  northcliff_defend_creek:  {                               enemy: { x: 8, z: -0.5 } },
  // v1.516 (D.105): the twins' course: the treehouse's attackers gather north of it, on the lawn by the box's north end
  stoneglen_hold_treehouse: {                               enemy: { x: 0, z: 12 } },
  // v1.516 (D.105): Bellfield Court. Yours at the east entry (the box's edge 4.5 m behind it); theirs in the bulb, 6 m
  // east of their huddle between the end house, the car and the little fort, where no 3 m of clear ground is; the
  // fort defends' attackers at the entry where they start
  bellfield_3v3:            { player: { x: 31.5, z: 1 },    enemy: { x: -18.5, z: -2.5 } },
  bellfield_night_4v4:      { player: { x: 31.5, z: 1 },    enemy: { x: -18.5, z: -2.5 } },
  winter_bf_bulb:           { player: { x: 31.5, z: 1 },    enemy: { x: -18.5, z: -2.5 } },
  winter_bf_lamplight:      { player: { x: 31.5, z: 1 },    enemy: { x: -18.5, z: -2.5 } },
  bellfield_defend_fort:    {                               enemy: { x: 31.5, z: 1 } },
  winter_bf_fort:           {                               enemy: { x: 31.5, z: 1 } },
  // capture the flag's bases are its flag stands, where `ctfSetup` puts them (its `ctf` points cleared of cover), and
  // their rings mark them: no disc is drawn over a stand. `clear` is the room a stand has (theirs is 0.9 m off the car)
  // v1.546 (D.123): no longer: the flags stand 9-11 m up the street, and the bases (where a tagged kid walks back and
  // waits out his hold) are where each side starts, yours the team matches' and theirs on their huddle by the fort,
  // so a kid waiting out his hold is not standing on his flag
  // v1.553 (Found in play, critic 7 Dec): theirs was on the huddle itself, (-24.5, -0.6), and its 4.2 m ring ran 2.7 m
  // into the house behind it (x -34 to -26: 19 of its 48 steps inside the house, the red wall into the front wall). East
  // of the huddle there is no clear ground between the fort, the bin and the car, so it moves round the fort to the lawn
  // on its north side, (-21, 6): 6.7 m from the huddle, 11.4 m from their flag (was 10), no step in the house, one on
  // the fort's side wall
  bellfield_ctf:            { player: { x: 31.5, z: 1 }, enemy: { x: -21, z: 6, clear: 1.5 } },
  // v1.516 (D.105): the Northcliff pool, at night: yours 2.6 m from your start, theirs 4.3 m in from their huddle in the
  // far corner, the nearest ground with 3 m clear inside the box
  pool_night_3v3:           { player: { x: -28.5, z: -12.5 },enemy: { x: 34.5, z: 14.5 } },
  // v1.517 (D.105): Hollins Ridge. The Portables (the west lot): yours at your start at one end, theirs at their huddle
  // at the other; Hold the Portables' attackers where they gather, at The Portables' start. Friday Night Lights (the
  // stadium): yours 1.5 m behind your start, theirs 3 m off their huddle on open ground (one of them starts 20 m south)
  school_portables_3v3:     { player: { x: -11.5, z: -20.5 },enemy: { x: -11.5, z: -70 } },
  fall_hs_portables:        { player: { x: -11.5, z: -20.5 },enemy: { x: -11.5, z: -70 } },
  school_defend_portables:  {                               enemy: { x: -12, z: -20.5 } },
  fall_hs_homecoming:       {                               enemy: { x: -12, z: -20.5 } },
  school_night_4v4:         { player: { x: -54.5, z: 0 },   enemy: { x: -113.5, z: -2 } },
  fall_hs_lights:           { player: { x: -54.5, z: 0 },   enemy: { x: -113.5, z: -2 } },
  // v1.517 (D.105): Willow Bend. The Eighteenth: yours 1 m off your start, theirs at their huddle; Hold the Shelter's
  // attackers where they gather west of the courts' shelter; Night Swim: yours 2.8 m off your start (the box's edge is
  // 4 m behind it), theirs 4.7 m from their huddle, the nearest ground with 3 m clear
  club_eighteenth_3v3:      { player: { x: -80, z: -2.5 },  enemy: { x: -46, z: -73 } },
  club_defend_gazebo:       {                               enemy: { x: -86, z: -29 } },
  club_night_4v4:           { player: { x: -17, z: 5.5 },   enemy: { x: 24, z: 0 } },
};
// v1.511 (D.105): a match's bases, or null where none are placed yet
function scenarioBases(id) {
  // v1.518 (D.105, the last part): the Pickup Game's team match is its map's template match (`PICKUP_MAPS`, its starts
  // and huddle), so it takes that match's bases, day or night; its free-for-all has no sides and no bases
  if (id === 'pickup_game') {
    const sc = SCENARIOS.pickup_game, m = sc && sc.pickup && !sc.ffa && typeof PICKUP_MAPS !== 'undefined' && PICKUP_MAPS.find(k => k.key === sc.pickup.map);
    return (m && SCENARIO_BASES[m.template]) || null;
  }
  return SCENARIO_BASES[id] || null;
}
// v1.514 (D.104): one side's base, by the team a kid plays on ('player' your side, 'enemy' the other), or null
function baseOfSide(id, team) {
  const b = scenarioBases(id);
  return (b && (team === 'player' || team === 'enemy') && b[team]) || null;
}

// v1.535 (backlog D.113, Michael, chat, 5 Dec; docs/jump-ins.md): NAMED SPOTS for jump-in links. `&at=<spot>` on a match's
// link stands you at a spot on its map once the match is up (`jumpTo`, 64-scenario-flow), facing the way the spot looks,
// and `&demo` plays the spot's own few seconds of input. Every match has three spots worked out from its own data:
//   base        your side's base (`SCENARIO_BASES`), or your start where it has none, facing the other side
//   their-base  3 m short of their base, or of their huddle (the middle of their kids at BEGIN), facing it
//   lane        halfway from your start to their huddle, on clear ground, facing them: where the two sides meet
// and each map names the places worth a look on its own ground in `JUMP_SPOTS`, by its scene builder (so a season copy
// has its base match's spots): to begin, the edges the critic last flagged (C.6 and C.8, the posts of v1.502 and v1.520)
// and the pool umbrella (v1.521). A map spot counts only where the match's play box holds it (Winnmark's bulb spots are
// not in Seth's matches). Each is { x, z, look: [x, z] (the point it faces), name, demo? ([seconds, key code, down]) }.
const JUMP_SPOT_DEMO_EDGE = [[0.5, 'KeyW', true], [4, 'KeyW', false], [4.5, 'KeyA', true], [6, 'KeyA', false]];   // walk into the edge, then along it
const JUMP_SPOTS = {
  buildBunrattyCourtScene: {
    'edge-road': { x: -36, z: 1, look: [-50, 1], name: "the road's west edge", demo: JUMP_SPOT_DEMO_EDGE },
    umbrella: { x: 25.6, z: 34.4, look: [40, 34.4], name: "the pool deck's umbrella", demo: [[0.5, 'KeyW', true], [3, 'KeyW', false]] },
  },
  buildHollowScene: {
    'edge-meadow': { x: -35, z: -30, look: [-50, -30], name: "the meadow's west edge", demo: JUMP_SPOT_DEMO_EDGE },
  },
  buildWinnmarkCourtScene: {
    'edge-lawn': { x: -41, z: 5, look: [-55, 5], name: "the bulb's west lawn by the course", demo: JUMP_SPOT_DEMO_EDGE },
  },
  buildMarketLotScene: {
    'edge-lawn': { x: -40, z: 0, look: [-55, 0], name: "the lot's west lawn strip", demo: JUMP_SPOT_DEMO_EDGE },
  },
  buildNorthcliffScene: {
    'edge-road': { x: 39, z: -3.5, look: [55, -3.5], name: "the road's east edge", demo: JUMP_SPOT_DEMO_EDGE },
  },
  buildNorthcliffPoolScene: {
    'edge-road': { x: 3.5, z: -17, look: [3.5, -35], name: "the road past the pool's north edge", demo: JUMP_SPOT_DEMO_EDGE },
  },
  buildTwinsCourseScene: {
    'edge-lawn': { x: -8.8, z: 13, look: [-8.8, 30], name: "the lawn's south edge", demo: JUMP_SPOT_DEMO_EDGE },
  },
};
// The spots this match has, now that it is built and in play: { id: { x, z, yaw, name, demo } }. Reads the live match
// (your start, their kids, the play box), so call it once `Game.mode` is 'scenario'.
function jumpSpots(id) {
  const sc = SCENARIOS[id], S = Game.scenario, out = {};
  if (!sc || !S || !S.playerStart) return out;
  const yawTo = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z));   // yaw 0 faces −z (72-player)
  const start = S.playerStart.pos;
  const them = (S.enemies || []).filter(e => e.team !== 'player' && e.pos);
  const hud = them.length ? { x: them.reduce((s, e) => s + e.pos.x, 0) / them.length, z: them.reduce((s, e) => s + e.pos.z, 0) / them.length }
    : { x: start.x, z: start.z - 20 };
  const b = scenarioBases(id) || {};
  const box = Game.player.bounds;
  const inBox = (x, z) => !box || (x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ);
  // the nearest clear ground to (x, z), searched outward in rings (a lane's midpoint can fall on a car)
  const clear = (x, z) => {
    const r = (Game.player.radius || 0.35) + 0.15;
    for (let ring = 0; ring <= 12; ring++) {
      const n = ring ? ring * 8 : 1;
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2, px = x + Math.cos(a) * ring * 0.5, pz = z + Math.sin(a) * ring * 0.5;
        if (inBox(px, pz) && !collidesObstacles(px, pz, r, scenarioGroundY(px, pz))) return { x: px, z: pz };
      }
    }
    return { x, z };
  };
  const mine = b.player || { x: start.x, z: start.z };
  const p0 = clear(mine.x, mine.z);
  out.base = { x: p0.x, z: p0.z, yaw: yawTo(p0.x, p0.z, hud.x, hud.z), name: b.player ? 'your base' : 'your start' };
  const tb = b.enemy || hud, dx = start.x - tb.x, dz = start.z - tb.z, dl = Math.hypot(dx, dz) || 1;
  const p1 = clear(tb.x + dx / dl * 3, tb.z + dz / dl * 3);
  out['their-base'] = { x: p1.x, z: p1.z, yaw: yawTo(p1.x, p1.z, tb.x, tb.z), name: b.enemy ? 'their base' : 'their huddle' };
  const p2 = clear((start.x + hud.x) / 2, (start.z + hud.z) / 2);
  out.lane = { x: p2.x, z: p2.z, yaw: yawTo(p2.x, p2.z, hud.x, hud.z), name: 'the lane between the sides' };
  for (const [k, s] of Object.entries(JUMP_SPOTS[sc.builderFn] || {})) {
    if (!inBox(s.x, s.z)) continue;
    out[k] = { x: s.x, z: s.z, yaw: yawTo(s.x, s.z, s.look[0], s.look[1]), name: s.name, demo: s.demo };
  }
  return out;
}
// Stand the player at a spot of the match in play. Returns the spot, or null (and he stays at his start) where the
// match has no spot of that name.
function jumpToSpot(id, at) {
  const s = jumpSpots(id)[at];
  if (!s) return null;
  const P = Game.player;
  P.pos.x = s.x; P.pos.z = s.z;
  P.pos.y = scenarioGroundY(s.x, s.z); P._lastGroundY = P.pos.y; P.velY = 0; P.onGround = true;
  P.yaw = s.yaw; P.pitch = 0;
  return s;
}
