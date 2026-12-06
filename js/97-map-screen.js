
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
  // v1.525 (D.104): the lives line is `cardLivesText` (76-bbs): "♥ 3, back to base" in a Lives match
  const stamp = locked ? '' : completed ? '<span class="sc-card-stamp done">✓ DONE</span>'
              : isNext ? '<span class="sc-card-stamp next">NEXT</span>' : '';
  const cls = 'sc-card polaroid' + (locked ? ' locked' : '') + (completed ? ' done' : '') + (isNext && !locked ? ' next' : '');   // v1.513: a Polaroid
  const foot = locked
    ? `<div class="sc-card-lock">${(n => n ? 'Win #' + n + ' to unlock' : scenarioLockReason(scenarioId))(isZoneUnlocked((findScenarioListContext(scenarioId) || {}).group) && scenarioOpenerNum(scenarioId, num, shown))}</div>`
    : `<div class="sc-card-foot">
        <span class="sc-card-pay">WIN +$${scaledReward(sc.rewards.win)} · LOSE +$${scaledReward(sc.rewards.lose)}${sc.tutorial || sc.pickup ? '' : ' · +50¢ A HIT'}</span>
        <button class="sc-go" data-launch="${scenarioId}">START</button>
      </div>`;
  return `
    <div class="${cls}" data-id="${scenarioId}" style="--tilt:${corkTilt(scenarioId)}deg">
      ${isNext && !locked ? '<span class="pol-tack" title="Your next match"></span>' : '<span class="pol-tape"></span>'}
      ${corkPictureHTML(scenarioId, locked)}
      ${locked ? '' : crewCardFacesHTML(scenarioId)}
      <div class="sc-card-top">
        <span class="sc-card-num">${num}</span>
        <span class="sc-card-match">${scenarioMatchup(crewScenario(scenarioId))}</span>
        ${brief && brief.matchType ? `<span class="sc-card-type sc-type-${brief.matchType}">${MATCH_TYPE_CHIPS[brief.matchType]}</span>` : ''}
        ${badges.map(t => `<span class="sc-card-badge">${t}</span>`).join('')}
        ${stamp}
      </div>
      <div class="sc-card-title">${locked ? '🔒 ' : ''}${locked ? '???' : sc.scenarioName}</div>
      <div class="sc-card-meta">${isSideMatch(scenarioId) ? '<span class="sc-card-side">SIDE</span> · ' : ''}${sc.name} · ${cardLivesNoBreak(cardLivesText(scenarioId))}</div>
      ${foot}
    </div>
  `;
}

// v1.533 (C.12): on a phone's Polaroid the lives line wraps, so "♥ 3," and "back to base" each keep together and the
// line breaks only between them (it broke "♥ 3, back to" / "base")
function cardLivesNoBreak(t) {
  return t.replace(/♥ [^,(]+,?/, m => `<span class="sc-nw">${m}</span>`).replace('back to base', '<span class="sc-nw">back to base</span>');
}

// ---------------------------------------------------------------------
// v1.513 (D.109, audit 5 of 7, Michael: A, 4 Dec: "A kid's corkboard of Polaroids"): a pin's matches are Polaroids
// pinned to a corkboard under doodled headings. Each picture is the kid you're up against (a callout) or a shot of the
// spot (`mapShot`, below); a locked one is a blank Polaroid marked "???"; your next match has a thumbtack, the rest
// are taped. The pay and START stay on each one. Which heading a match goes under:
//   The Showdown: a zone's last main match (its capstone), and the Last Saturday;
//   After Dark: any other night match;  Hold the Fort: a day defend;
//   Callouts: a day callout, or a day match you play alone (NO CREW YET with nobody on your side);
//   Crew Fights: the rest (your crew or a friend with you, and the free-for-alls, where the whole street fights).
// ---------------------------------------------------------------------
const CORK_HEADINGS = [['callout', 'Callouts'], ['crew', 'Crew Fights'], ['fort', 'Hold the Fort'], ['dark', 'After Dark'], ['showdown', 'The Showdown']];
function corkHeadingOf(id) {
  const sc = SCENARIOS[id], ctx = findScenarioListContext(id);
  if (!sc) return 'crew';
  if (id === SUMMER_FINALE || (ctx && zoneCapstoneId(ctx.group) === id)) return 'showdown';
  if (sc.timeOfDay === 'night') return 'dark';
  if (sc.scenarioType === 'defend') return 'fort';
  const t = matchType(id), b = getScenarioBriefing(id);
  const alone = !b || !b.allies || b.allies.length === 0;   // Seth on your side makes it a fight, not a callout
  return (t === 'callout' || sc.tutorial || (t === 'nocrew' && alone)) ? 'callout' : 'crew';   // Seth's lessons too
}
// A Polaroid's slant, the same every time it is drawn: -2.5 to 2.5 degrees
function corkTilt(id) {
  let h = 7;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return ((h % 11) - 5) / 2;
}
// The kid a callout's picture shows: the first one against you
function corkKidOf(id) {
  if (corkHeadingOf(id) !== 'callout') return null;
  const b = getScenarioBriefing(id), e = b && b.enemies && b.enemies[0];
  return e && CHARACTERS[e.charId] ? e : null;
}
function corkPictureHTML(id, locked) {
  if (locked) return '<div class="pol-pic blank"><span class="pol-q">???</span></div>';
  const kid = corkKidOf(id);
  if (kid) return `<div class="pol-pic"><canvas class="pol-kid" width="${DAMAGE_W}" height="132" data-kid="${kid.charId}" data-gun="${kid.gunType}"></canvas></div>`;
  const night = SCENARIOS[id] && SCENARIOS[id].timeOfDay === 'night';
  return `<div class="pol-pic${night ? ' night' : ''}"><img class="pol-shot" alt="" data-shot="${id}"><span class="pol-place">${mapPinName(scenarioPin(id)).split(' · ')[0]}</span></div>`;
}
// The board: a section for each heading that has a match, in the pin's ladder order within it
function corkBoardHTML(ids, nextId) {
  const num = new Map(ids.map((id, i) => [id, i + 1]));
  return CORK_HEADINGS.map(([key, title]) => {
    const mine = ids.filter(id => corkHeadingOf(id) === key);
    if (!mine.length) return '';
    return `<div class="cork-sec cork-${key}"><div class="cork-head">${title}</div>
      <div class="cork-row">${mine.map(id => renderScenarioCard(id, num.get(id), id === nextId, ids)).join('')}</div></div>`;
  }).join('');
}
// Draw the pictures once the board is on the page: the kids now, each shot of the spot as it is ready
function corkDrawPictures(root) {
  drawCrewCardFaces(root);   // v1.524 (D.106): who is coming, on each card
  for (const cv of root.querySelectorAll('canvas.pol-kid')) {
    try { drawKidPortrait(cv, CHARACTERS[cv.dataset.kid], cv.dataset.gun, 0.45); } catch (e) { console.warn('polaroid', e); }
  }
  const byMap = id => { const sc = SCENARIOS[id] || {}; return [sc.builderFn, sc.builderArg || '', sc.timeOfDay === 'night' ? 1 : 0].join('|'); };
  const imgs = [...root.querySelectorAll('img.pol-shot')].sort((a, b) => byMap(a.dataset.shot) < byMap(b.dataset.shot) ? -1 : byMap(a.dataset.shot) > byMap(b.dataset.shot) ? 1 : 0);   // one build for each map and light
  for (const img of imgs) {
    if (typeof mapShot !== 'function') break;
    mapShot(img.dataset.shot, { still: () => img.isConnected }).then(url => { if (url) { img.src = url; img.parentElement.classList.add('shot'); } }).catch(e => console.warn('map shot', e));
  }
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
    <div class="sc-list sc-cork nb-box">${corkBoardHTML(ids, nextId)}</div>
  `;   // v1.513 (D.109): the corkboard (was a grid of cards in ladder order)
  info.querySelectorAll('.sc-card:not(.locked)').forEach(card => {
    card.addEventListener('click', () => openScenarioBrief(card.dataset.id));
  });
  corkDrawPictures(info);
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
    // v1.544 (D.120, Michael, 5 Dec: "the Fall tab should be locked until you beat Summer. And Winter unlocks when you
    // beat fall"): every season's tab is on the map from a new game, and one not yet reached is greyed with a lock; a
    // click on it says what opens it. Which season opens when is the ladder's, as before (v1.486).
    bar.hidden = false;
    const all = ['summer'].concat(SEASON_CHAPTERS.map(ch => ch.season));
    const label = s => s === 'summer' ? 'Summer' : seasonChapter(s).name.split(' ')[0];
    bar.innerHTML = all.map(s => open.includes(s)
      ? `<button class="nb-btn${s === Game._mapSeason ? ' on' : ''}" data-season="${s}">${label(s)}</button>`
      : `<button class="nb-btn locked" data-season="${s}" title="${mapSeasonLockLine(s)}">🔒 ${label(s)}</button>`).join('');
    bar.querySelectorAll('button').forEach(b => b.addEventListener('click', () => b.classList.contains('locked')
      ? mapSeasonLockShow(b.dataset.season) : selectMapPin(mapSeasonDefaultPin(b.dataset.season), b.dataset.season)));
  }
  mapSeasonPinStates();
}
// v1.544 (D.120): what opens a season's tab: the season before it, won to its last match
function mapSeasonLockLine(season) {
  const ch = seasonChapter(season);
  const i = SEASON_CHAPTERS.indexOf(ch);
  const prev = i <= 0 ? 'the summer' : 'the ' + seasonChapter(SEASON_CHAPTERS[i - 1].season).name.split(' ')[0].toLowerCase();
  const cap = ch && zoneCapstoneId(ladderZones()[zoneLadderIndex(ch.zones[0].key) - 1].key);
  const name = cap && SCENARIOS[cap] ? (SCENARIOS[cap].scenarioName || SCENARIOS[cap].name) : '';
  return `${ch ? ch.name : 'This season'} opens when you've beaten ${prev}${name ? ': win “' + name + '”' : ''}.`;
}
function mapSeasonLockShow(season) {
  const info = document.getElementById('scenarioInfo');
  if (!info) return;
  const ch = seasonChapter(season);
  info.scrollTop = 0;
  info.className = 'scenario-info';
  info.innerHTML = `<div class="sc-name">🔒 ${ch ? ch.name : ''}</div>
    <div class="sc-row-lock" style="margin-top:6px;">${mapSeasonLockLine(season)}</div>`;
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
    mapPinCount(pin, any ? pinMatchIds(key, season) : []);
  });
}
// v1.541 (D.119, Michael, 5 Dec: "the pins on the map probably need to have a count of how many maps remain / whether
// or not a zone has been completed entirely"): a badge on each pin's marker, the matches there this season not yet won
// (locked ones too), or a tick once every one is won. A faded pin (none there this season) has none.
function mapPinCountOf(ids) {
  const left = ids.filter(id => !Game.persist.completed[id]).length;
  return { left, done: ids.length > 0 && left === 0 };
}
function mapPinCount(pin, ids) {
  let b = pin.querySelector('.pin-count');
  if (!ids.length) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('span'); b.className = 'pin-count'; pin.insertBefore(b, pin.firstChild); }
  const c = mapPinCountOf(ids);
  b.classList.toggle('done', c.done);
  b.textContent = c.done ? '✓' : String(c.left);
  b.title = c.done ? 'All ' + ids.length + ' won' : c.left + ' of ' + ids.length + ' left';
}

// ---------------------------------------------------------------------
// v1.513 (D.109, audit 5): a shot of the spot, for a Polaroid (and D.110's map picker after it). The match's map is
// built as a match builds it (its builder, under its base match's seed, the edge's scenery and the season's look), with
// no kids in it, and photographed from behind your start, a little above head height, toward where the other side
// starts. It is drawn by the game's own renderer into a small target (no new WebGL context), read back as a JPEG and
// kept by match and size; the build is then let go, and whatever the room's scene doesn't hold is freed (retireScene).
// One shot at a time, a frame apart, so opening a pin never stalls: each Polaroid gets its picture as it comes.
// `mapShot(id, { w, h })` → a promise of a data URL, or null for a match with no map.
// ---------------------------------------------------------------------
// A pin's Polaroids come one after another, and most share a map, a time of day and a season: the last build is kept
// for the next shot and let go when one needs another map, or once the queue has been idle a moment.
// `opts.always` takes the shot even with the map screen shut (D.110's picker); else a shot asked for while the map is
// open is skipped if it has been shut by then, or if `opts.still()` says its picture has left the page (another pin
// was opened), and it is asked again next time.
const MAP_SHOT = { cache: new Map(), chain: Promise.resolve(), target: null, made: 0, builds: 0, built: null, buildKey: '', idle: 0 };
function mapShot(id, opts = {}) {
  const w = opts.w || 240, h = opts.h || 180, tod = opts.tod === 'night' || opts.tod === 'day' ? opts.tod : null;   // v1.545 (D.121, play): `tod`, the online room's time of day
  const key = id + '|' + w + 'x' + h + (tod ? '|' + tod : '');
  if (MAP_SHOT.cache.has(key)) return MAP_SHOT.cache.get(key);
  const p = MAP_SHOT.chain.then(() => new Promise(res => setTimeout(res, 0)))
    .then(() => (opts.always || ((Game.mode === 'map' || Game.mode === 'modal') && (!opts.still || opts.still()))) ? mapShotNow(id, w, h, tod) : null);
  MAP_SHOT.chain = p.catch(() => null);
  MAP_SHOT.cache.set(key, p);
  p.then(url => { if (!url) MAP_SHOT.cache.delete(key); }, () => MAP_SHOT.cache.delete(key));
  return p;
}
function mapShotRelease() {
  if (MAP_SHOT.built && MAP_SHOT.built.scene && MAP_SHOT.built.scene !== Game.scene) retireScene(MAP_SHOT.built.scene, Game.scene);
  MAP_SHOT.built = null; MAP_SHOT.buildKey = '';
}
function mapShotNow(id, w, h, todIn) {
  const sc = SCENARIOS[id], builder = sc && typeof window[sc.builderFn] === 'function' ? window[sc.builderFn] : null;
  if (!builder) return null;
  const tod = todIn || (sc.timeOfDay === 'night' ? 'night' : 'day'), season = seasonOf(sc);
  const keepSeason = Object.assign({}, Season), keepHoliday = Object.assign({}, Holiday);
  const r = Game.renderer, cam = new THREE.PerspectiveCamera(55, w / h, 0.1, 400);
  clearTimeout(MAP_SHOT.idle);
  try {
    Season.now = season;
    const buildKey = [sc.builderFn, sc.builderArg || '', tod, season || 'summer'].join('|');
    if (MAP_SHOT.buildKey !== buildKey) {
      mapShotRelease();
      const seedKey = (sc.seedFrom || id) + '|' + (sc.seedArg || sc.builderArg || 'default');
      const b = withSeededRandom(seedKey, () => builder(sc.builderArg || undefined, tod));
      for (const e of (b.enemies || [])) if (e.mesh && e.mesh.group) b.scene.remove(e.mesh.group);
      addEdgeBackdrop(b, sc.builderFn, tod);
      applySeasonLook(b, season, tod, id);
      MAP_SHOT.built = b; MAP_SHOT.buildKey = buildKey; MAP_SHOT.builds++;
    }
    const built = MAP_SHOT.built;
    cam.far = built.viewFar || 200; cam.updateProjectionMatrix();
    // from behind your start toward theirs
    const ps = sc.playerSpawn && built.playerSpawns && built.playerSpawns[sc.playerSpawn];
    const from = ps ? ps.pos.clone() : (built.spawn ? built.spawn.clone() : new THREE.Vector3(0, 0, 8));
    const theirs = (sc.enemySetup || []).filter(e => e.team !== 'player').map(e => built.placements && built.placements[e.anchor])
      .filter(Boolean).map(p => p.pos);
    const to = theirs.length ? theirs.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / theirs.length) : new THREE.Vector3(0, from.y, 0);
    const dir = new THREE.Vector3(to.x - from.x, 0, to.z - from.z);
    if (dir.lengthSq() < 1) dir.set(0, 0, -1);
    dir.normalize();
    const ground = (x, z) => (built.groundY ? built.groundY(x, z) : 0) || 0;
    cam.position.set(from.x - dir.x * 3, Math.max(from.y, ground(from.x, from.z)) + 3.2, from.z - dir.z * 3);
    cam.lookAt(to.x, ground(to.x, to.z) + 1, to.z);
    cam.updateMatrixWorld(true);
    if (!MAP_SHOT.target || MAP_SHOT.target.width !== w || MAP_SHOT.target.height !== h) {
      if (MAP_SHOT.target) MAP_SHOT.target.dispose();
      MAP_SHOT.target = new THREE.WebGLRenderTarget(w, h);
      MAP_SHOT.target.texture.encoding = r.outputEncoding;
    }
    const before = r.getRenderTarget();
    r.setRenderTarget(MAP_SHOT.target);
    r.clear();
    r.render(built.scene, cam);
    const px = new Uint8Array(w * h * 4);
    r.readRenderTargetPixels(MAP_SHOT.target, 0, 0, w, h, px);
    r.setRenderTarget(before);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const c = cv.getContext('2d'), img = c.createImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);   // the target is bottom-up
    c.putImageData(img, 0, 0);
    MAP_SHOT.made++;
    return cv.toDataURL('image/jpeg', 0.82);
  } finally {
    Object.assign(Season, keepSeason); Object.assign(Holiday, keepHoliday);
    MAP_SHOT.idle = setTimeout(mapShotRelease, 1500);
  }
}
