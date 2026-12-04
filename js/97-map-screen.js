
// Human-readable reason a scenario is locked (for greyed rows / pickers).
function scenarioLockReason(scenarioId) {
  const ctx = findScenarioListContext(scenarioId);
  if (!ctx) return '';
  if (!isZoneUnlocked(ctx.group)) {
    const i = zoneLadderIndex(ctx.group);
    const prevZone = ladderZones()[i - 1];   // v1.486: a season's first place follows the summer's last
    const prevCap  = zoneCapstoneId(prevZone.key);
    const capName  = (prevCap && SCENARIOS[prevCap]?.scenarioName) || (prevZone.name + ' finale');
    return `Clear ${prevZone.name} (beat “${capName}”) to unlock this area.`;
  }
  const prevId = prevMainMatchId(ctx.ids, ctx.idx);   // v1.402: the main match that opens it
  const prevName = SCENARIOS[prevId]?.scenarioName || 'the previous scenario';
  const there = prevId && scenarioPin(prevId) !== scenarioPin(scenarioId) ? ' at ' + mapPinName(scenarioPin(prevId)).split(' · ')[0] : '';   // v1.508: on another pin
  return `Beat “${prevName}”${there} to unlock.`;
}

// v1.147 (D.8 step 2, Michael: A): each scenario is a card in the map's right column, two or three across: its place
// in the zone, the matchup, the badges (attack, defend, night, timer), the name, where it is, your lives, the pay, and
// whether it is done, next or locked (a locked card says which card opens it, "Win #3 to unlock", and has no button). The whole card opens the
// briefing; START is kept for the eye and the keyboard.
function scenarioMatchup(sc) {
  // Legacy scenarios use `enemies`; new ones use `enemySetup` with team tags (allies / teams / FFA).
  if (sc.tutorial) return 'TUTORIAL';                                  // v1.57: not a real matchup
  if (sc.ffa && sc.enemySetup) return (sc.enemySetup.length + 1) + '-WAY FFA';   // +1 for the player
  if (sc.enemySetup) {
    const allies = sc.enemySetup.filter(es => es.team === 'player' && !es.clutchOut).length;   // v1.393: a CLUTCH crew is out
    const foes   = sc.enemySetup.filter(es => (es.team || 'enemy') !== 'player').length;
    return (allies + 1) + 'V' + foes;                                  // +1 for the player
  }
  return ((sc.enemies && sc.enemies.length) || 1) + 'V1';
}
// v1.402: the number of the card that opens this one (the main match before it; side matches open nothing).
// v1.508 (D.109): numbered among the cards shown (`shown`, a pin's matches), or null when it is on another pin
function scenarioOpenerNum(scenarioId, num, shown) {
  const ctx = findScenarioListContext(scenarioId), prev = ctx && prevMainMatchId(ctx.ids, ctx.idx);
  if (!prev) return null;
  const ids = shown || ctx.ids, i = ids.indexOf(prev);
  return i >= 0 ? i + 1 : null;
}
function renderScenarioCard(scenarioId, num, isNext, shown) {
  const sc = SCENARIOS[scenarioId];
  if (!sc) return '';
  const completed = !!Game.persist.completed[scenarioId];
  const locked = !isScenarioUnlocked(scenarioId);               // v1.48: progression gating
  const badges = [];
  if (sc.scenarioType === 'attack') badges.push('⚔ ATTACK');
  if (sc.scenarioType === 'defend') badges.push('🛡 DEFEND');
  if (sc.timeOfDay === 'night') badges.push('🌙 NIGHT');          // v1.35
  if (sc.season === 'fall' && sc.timeOfDay !== 'night') badges.push('🍂 WINDY');   // v1.487 (D.96): long shots drift
  if (sc.season === 'winter') badges.push('❄ DEEP SNOW');           // v1.487: slower, and you leave tracks
  if (sc.season && sc.holiday === 'halloween') badges.push('🎃 HALLOWEEN');   // v1.487
  if (sc.season && sc.holiday === 'christmas') badges.push('🎄 CHRISTMAS');   // v1.489: the lights are up
  if (sc.vip) badges.push('★ VIP');                               // v1.170
  if (sc.ctf) badges.push('⚑ FLAGS');                             // v1.189
  if (sc.timerSec && /survive/.test(sc.winCondition || '')) badges.push('⏱ ' + sc.timerSec + 's');
  const brief = getScenarioBriefing(scenarioId);
  const lives = brief ? brief.player.lives : 1;
  const stamp = locked ? '' : completed ? '<span class="sc-card-stamp done">✓ DONE</span>'
              : isNext ? '<span class="sc-card-stamp next">NEXT</span>' : '';
  const cls = 'sc-card' + (locked ? ' locked' : '') + (completed ? ' done' : '') + (isNext && !locked ? ' next' : '');
  const foot = locked
    ? `<div class="sc-card-lock">${(n => n ? 'Win #' + n + ' to unlock' : scenarioLockReason(scenarioId))(isZoneUnlocked((findScenarioListContext(scenarioId) || {}).group) && scenarioOpenerNum(scenarioId, num, shown))}</div>`
    : `<div class="sc-card-foot">
        <span class="sc-card-pay">WIN +$${scaledReward(sc.rewards.win)} · LOSE +$${scaledReward(sc.rewards.lose)}${sc.tutorial || sc.pickup ? '' : ' · +50¢ A HIT'}</span>
        <button class="sc-go" data-launch="${scenarioId}">START</button>
      </div>`;
  return `
    <div class="${cls}" data-id="${scenarioId}">
      <div class="sc-card-top">
        <span class="sc-card-num">${num}</span>
        <span class="sc-card-match">${scenarioMatchup(crewScenario(scenarioId))}</span>
        ${brief && brief.matchType ? `<span class="sc-card-type sc-type-${brief.matchType}">${MATCH_TYPE_CHIPS[brief.matchType]}</span>` : ''}
        ${badges.map(t => `<span class="sc-card-badge">${t}</span>`).join('')}
        ${stamp}
      </div>
      <div class="sc-card-title">${locked ? '🔒 ' : ''}${sc.scenarioName}</div>
      <div class="sc-card-meta">${isSideMatch(scenarioId) ? '<span class="sc-card-side">SIDE</span> · ' : ''}${sc.name} · ♥ ${(sc.vip || sc.ctf) ? '∞' : lives + ' ' + (lives === 1 ? 'life' : 'lives')}</div>
      ${foot}
    </div>
  `;
}

// ---------------------------------------------------------------------
// v1.39: Scenario list lookup — which ordered group does a scenario belong
// to, and at what index? Used for the result-screen Previous / Next buttons.
// ---------------------------------------------------------------------
function findScenarioListContext(scenarioId) {
  for (const key in PIN_SCENARIO_GROUPS) {
    const ids = PIN_SCENARIO_GROUPS[key];
    const idx = ids.indexOf(scenarioId);
    if (idx !== -1) return { group: key, ids, idx };
  }
  return null;
}

// ---------------------------------------------------------------------
// v1.39: Pre-start scenario briefing popup. Shows allies/enemies, their
// gear, and life counts before committing to the match. Confirm → enter.
// ---------------------------------------------------------------------
function openScenarioBrief(scenarioId) {
  const brief = getScenarioBriefing(scenarioId);
  if (!brief) { enterScenario(scenarioId); return; }
  const locParts = [];
  if (brief.name) locParts.push(brief.name.toUpperCase());
  if (brief.timeOfDay === 'night') locParts.push('🌙 NIGHT');
  if (SCENARIOS[scenarioId] && SCENARIOS[scenarioId].season) locParts.push(seasonBriefTag(SCENARIOS[scenarioId]));   // v1.487 (D.96)
  document.getElementById('briefLoc').textContent = locParts.join(' · ');
  document.getElementById('briefTitle').textContent = brief.scenarioName || brief.name;
  document.getElementById('briefDesc').textContent = brief.desc || '';
  renderBriefRoster(scenarioId);   // v1.274: with Bench and Bring for your crew
  const modal = document.getElementById('scenarioBriefModal');
  modal.classList.add('active');
  Game.mode = 'modal';
  const startBtn = document.getElementById('briefStartBtn');
  // Replace listeners cleanly by cloning (avoids stacking on repeat opens).
  const freshStart = startBtn.cloneNode(true);
  startBtn.parentNode.replaceChild(freshStart, startBtn);
  freshStart.addEventListener('click', () => {
    modal.classList.remove('active');
    document.getElementById('worldMap').classList.remove('active');
    enterScenario(scenarioId);
  });
}

// v1.274 (D.28 step 2): the briefing's roster, where a crew kid can be benched or brought back
function renderBriefRoster(scenarioId) {
  const el = document.getElementById('briefRoster');
  el.innerHTML = renderBriefingRosterHTML(getScenarioBriefing(scenarioId), { bench: true, lineup: true });   // v1.298 (D.54): as a lineup
  el.closest('.brief-card').classList.add('lineup');
  drawBriefingLineup(el);
  el.querySelectorAll('[data-bench],[data-unbench]').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation();
    if (b.dataset.bench) crewBench.add(b.dataset.bench); else crewBench.delete(b.dataset.unbench);
    renderBriefRoster(scenarioId);
  }));
}

// v1.286 (D.46): on the paper map every card in a zone is the same whole number of rules tall: three, or four when
// one card's words need it (a long name or a wrapped row of badges), so the cards and the lines round them stay on the rules.
function fitScenarioCards(info) {
  const list = info.querySelector('.sc-list');
  if (!list || !list.closest('.nb-paper')) return;
  list.style.removeProperty('--sc-rows');
  const rule = parseFloat(getComputedStyle(list).getPropertyValue('--nb-rule')) || 26;
  let h = 0;
  list.querySelectorAll('.sc-card').forEach(c => { h = Math.max(h, c.scrollHeight); });
  if (h) list.style.setProperty('--sc-rows', Math.max(3, Math.ceil((h + 4) / rule)));
}
// v1.146 (D.8 step 1): a pin click and openMap both show a place through here; the chosen pin is marked
// `.selected` and the right column scrolls back to its top.
// v1.508 (D.109, audit 6): a pin is a place, and what it shows is that place's matches in the season of the tab
// (`pinMatchIds`), whichever ladder zone they belong to. `selectMapZone` still takes a zone or pin key (a summer zone's
// key is its home pin's, a season zone's key opens its place in that season); `Game._mapZone` keeps what to reopen.
function mapViewOf(key) {
  key = String(key == null ? '' : key);
  const off = /^offseason:(.*)$/.exec(key);
  if (off) return { season: Game._mapSeason || 'summer', pin: off[1] };
  const sz = seasonZone(key);
  if (sz) return { season: sz.season, pin: seasonZonePin(sz) };
  if (isMapPin(key)) return { season: 'summer', pin: key };
  if (PIN_SCENARIO_GROUPS[key]) return { season: 'summer', pin: scenarioPin(PIN_SCENARIO_GROUPS[key][0]) };
  return null;
}
// The pin of a season's place (each season zone is played on one map)
function seasonZonePin(sz) { const ids = PIN_SCENARIO_GROUPS[sz.key] || []; return scenarioPin(ids[0]) || sz.pin; }
function selectMapZone(sc) {
  const v = mapViewOf(sc);
  if (v) return selectMapPin(v.pin, v.season);
  if (sc === 'locked') {
    // v1.48: the locked pin is Northcliff — show its teaser blurb.
    const nc = ZONE_LADDER.find(z => z.pin === 'locked');
    const info = document.getElementById('scenarioInfo');
    info.className = 'scenario-info';
    info.innerHTML = `
      <div class="sc-name">🔒 ${nc ? nc.name : 'Locked'}</div>
      ${nc ? nc.teaser : 'This area is coming in a future version.'}
      <div class="sc-row-lock" style="margin-top:8px;">Coming soon — not yet playable.</div>
    `;
    return;
  }
  // Single-scenario pin (legacy path — kept for forward compatibility).
  if (SCENARIOS[sc]) {
    const def = SCENARIOS[sc], info = document.getElementById('scenarioInfo');
    info.className = 'scenario-info';
    info.innerHTML = `
      <div class="sc-name">${def.name} · ${def.scenarioName}</div>
      ${def.desc}
      <br><button class="sc-launch" id="launchScenarioBtn">▶ START</button>
    `;
    document.getElementById('launchScenarioBtn').addEventListener('click', () => {
      openScenarioBrief(sc);
    });
  }
}
// The pin's matches this season, and whether they are open: the right column
function selectMapPin(pinKey, season) {
  season = season || 'summer';
  if (!mapSeasonsOpen().includes(season)) season = 'summer';
  const ids = pinMatchIds(pinKey, season);
  const sz = season === 'summer' ? null : SEASON_ZONES.find(z => z.season === season && seasonZonePin(z) === pinKey);
  Game._mapSeason = season;
  Game._mapZone = season === 'summer' ? pinKey : (sz ? sz.key : 'offseason:' + pinKey);
  mapSeasonSync();   // v1.486 (D.96): the tabs, and the pins' states for that season
  document.querySelectorAll('#worldMap .pin').forEach(p => p.classList.toggle('selected', p.dataset.scenario === pinKey));
  const info = document.getElementById('scenarioInfo');
  info.scrollTop = 0;
  info.className = 'scenario-info';
  const headerName = mapPinName(pinKey);
  if (!ids.length) {   // v1.486: a place with nothing on in this season
    const ch = seasonChapter(season);
    info.innerHTML = `<div class="sc-name">${headerName}</div>
      <div class="sc-row-lock" style="margin-top:6px;">Nothing on here in ${ch ? ch.name : 'this season'}. The pins in colour are where the games are.</div>`;
    return;
  }
  // v1.48: a locked place shows a greyed header + what opens it, instead of its matches (which would all be locked)
  if (!isMapPinOpen(pinKey, season)) {
    info.innerHTML = `
      <div class="sc-name">🔒 ${headerName}</div>
      <div class="sc-row-lock" style="margin-top:6px;">${scenarioLockReason(ids[0])}</div>
    `;
    return;
  }
  // v1.147 (D.8 step 2): cards, with a count of the place's done matches; the first one not yet won is NEXT
  const open = id => isScenarioUnlocked(id) && !Game.persist.completed[id];
  const nextId = ids.find(id => open(id) && !isSideMatch(id)) || ids.find(open);   // v1.402: the main line first
  const doneN = ids.filter(id => Game.persist.completed[id]).length;
  const ch = sz && seasonChapter(sz.season);   // v1.486: a season's place says when it is
  info.innerHTML = `
    <div class="sc-name">${headerName}</div>
    ${sz ? `<div class="sc-season-when">${ch.name} · ${sz.when}</div>` : ''}
    <div class="sc-zone-count">${doneN} of ${ids.length} won</div>
    <div class="sc-list">${ids.map((id, i) => renderScenarioCard(id, i + 1, id === nextId, ids)).join('')}</div>
  `;
  info.querySelectorAll('.sc-card:not(.locked)').forEach(card => {
    card.addEventListener('click', () => openScenarioBrief(card.dataset.id));
  });
  fitScenarioCards(info);   // v1.286
}
document.querySelectorAll('#worldMap .pin').forEach(pin => {
  pin.addEventListener('click', () => {   // v1.508: this season's matches at that place
    if (pin.dataset.scenario === 'locked') selectMapZone('locked'); else selectMapPin(pin.dataset.scenario, Game._mapSeason);
  });
});

// ---------------------------------------------------------------------
// v1.486 (D.96 step 2, Michael: B): the map's seasons. Once the Last Saturday is won, tabs over the map read Summer, Fall
// and Winter (Winter once the fall's last match is won). A tab shows that season's places: the pins that have one are
// in colour (grey while locked), the others fade, and a pin opens that season's matches there.
// ---------------------------------------------------------------------
function mapSeasonsOpen() {
  return ['summer'].concat(SEASON_CHAPTERS.filter(ch => isZoneUnlocked(ch.zones[0].key)).map(ch => ch.season));
}
// v1.508: what the map opens on: the place you last looked at, else where your next match is
function mapDefaultView() {
  const v = Game._mapZone && mapViewOf(Game._mapZone);
  if (v && mapSeasonsOpen().includes(v.season)) return v;
  const seasons = mapSeasonsOpen(), season = seasons[seasons.length - 1];
  return { season, pin: mapSeasonDefaultPin(season) };
}
// Set the tab from the season shown, draw the tabs, and the pins' states for that season
function mapSeasonSync() {
  const open = mapSeasonsOpen();
  if (!open.includes(Game._mapSeason)) Game._mapSeason = 'summer';
  const bar = document.getElementById('mapSeasons');
  if (bar) {
    bar.hidden = open.length < 2;
    const label = s => s === 'summer' ? 'Summer' : seasonChapter(s).name.split(' ')[0];
    bar.innerHTML = open.map(s => `<button class="nb-btn${s === Game._mapSeason ? ' on' : ''}" data-season="${s}">${label(s)}</button>`).join('');
    bar.querySelectorAll('button').forEach(b => b.addEventListener('click', () => selectMapPin(mapSeasonDefaultPin(b.dataset.season), b.dataset.season)));
  }
  mapSeasonPinStates();
}
// The place a tab opens on: where that season's next match is, else its furthest open place, else its first
function mapSeasonDefaultPin(season) {
  const ids = [].concat(...seasonLadderZones(season).map(z => PIN_SCENARIO_GROUPS[z.key] || []));
  const open = id => isScenarioUnlocked(id) && !Game.persist.completed[id];
  const next = ids.find(id => open(id) && !isSideMatch(id)) || ids.find(open);
  if (next && scenarioPin(next)) return scenarioPin(next);
  let pin = scenarioPin(ids[0]);
  for (const id of ids) if (isScenarioUnlocked(id) && scenarioPin(id)) pin = scenarioPin(id);
  return pin;
}
// v1.486: kept for callers that ask by zone: a season's tab opens on this key
function mapSeasonDefaultZone(season) {
  const pin = mapSeasonDefaultPin(season);
  if (season === 'summer') return pin;
  const sz = SEASON_ZONES.find(z => z.season === season && seasonZonePin(z) === pin);
  return sz ? sz.key : 'offseason:' + pin;
}
// The pins in a tab: a pin with matches that season is locked or open as they are; the rest fade
function mapSeasonPinStates() {
  const season = Game._mapSeason || 'summer';
  document.querySelectorAll('#worldMap .pin').forEach(pin => {
    const key = pin.dataset.scenario;
    if (!isMapPin(key)) return;
    const any = pinMatchIds(key, season).length > 0;
    pin.classList.toggle('offseason', !any);
    if (any) pin.classList.toggle('locked', !isMapPinOpen(key, season));
  });
}
