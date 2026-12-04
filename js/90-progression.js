
// Map pin selection
//
// Two pin-click modes supported:
//   1) A single scenario id (legacy)            → big launch button
//   2) A "region key" that maps to multiple     → list of scenario rows
//      scenarios via PIN_SCENARIO_GROUPS below.
//
// To add a new region pin, add an entry here and a `data-scenario="<key>"`
// on the pin div. To add an additional scenario to an existing pin, just
// add its id to the array.
const PIN_SCENARIO_GROUPS = {
  // Winnmark Court — the original slate plus teams/FFA modes (v1.32).
  winnmark_court: [
    'winnmark_tutorial',
    'winnmark_seth_house',
    'winnmark_squad_basics',   // v1.324 (D.61)
    'winnmark_seth_shotgun_duel',
    'winnmark_ffa',              // v1.402: a side match
    'winnmark_sniper_overwatch', // v1.402 (D.57 step 4): the 1 v 2 with the sniper before the 1 v 3
    'winnmark_cul_de_sac',
    'winnmark_team_2v2',
    'winnmark_defend_treehouse',
    'winnmark_defend_culdesac',
    'winnmark_two_in_the_yards', // v1.402: a side match
    'winnmark_team_2v3',
    'winnmark_whole_block',      // v1.402: a side match
    'winnmark_team_3v3',
    'winnmark_last_stand',       // v1.402: a side match
    'winnmark_night_prowl',
    'winnmark_night_team_2v2',
  ],
  // Bunratty Court (Sentinel on the River) — slate plus teams/FFA modes (v1.32).
  bunratty_court: [
    'bunratty_sean',
    'bunratty_nick',
    'bunratty_team_2v1',
    'bunratty_brothers',
    'bunratty_storm_the_court',
    'bunratty_team_2v2',
    'bunratty_hold_the_fort',
    'bunratty_pincer',
    'bunratty_ffa',
    'bunratty_infection',
    'bunratty_team_2v4',
    'bunratty_team_4v4',
    'bunratty_go_cart',          // v1.354: Downhill Derby, the go-cart race (D.71)
    'bunratty_night_lane',       // v1.402: a side match
    'bunratty_vip',              // v1.170: VIP (D.15), before the capstone
    'bunratty_night_team_2v2',
  ],
  // The Hollow (East Roswell) — woods battleground, big team battles (v1.36).
  hollow: [
    'hollow_skirmish_3v3',
    'hollow_attack_north_fort',
    'hollow_defend_south_fort',
    'hollow_attack_north_fort_night',   // v1.402: a side match
    'hollow_defend_south_fort_night',
    'hollow_juggernaut',                // v1.402 (D.57 step 4): a breather after the forts
    'hollow_2v4_night',
    'hollow_ffa',
    'hollow_infection_night',
    'hollow_full_auto_mayhem',          // v1.402: a side match
    'hollow_night_battle',              // v1.402: a side match, the Big Game at night
    'hollow_big_battle',                // v1.402: the Hollow's finale
  ],
  // v1.102: Riverside Market lot (East Roswell) — the parking-lot zone (D.1).
  market_lot: [
    'lot_1v1_marcus',    // v1.103
    'lot_team_3v3',
    'lot_defend_store',  // v1.103
    'lot_ffa',           // v1.103
    'lot_vip_night',     // v1.170: VIP (D.15), before the capstone
    'lot_night_4v4',
  ],
  // v1.130: Northcliff Trace (Northcliff / Martin's Landing) — the fifth zone (D.1, Michael: A).
  northcliff: [
    'northcliff_1v1_evan',
    'northcliff_twins_3v3',
    'stoneglen_treehouse',       // v1.138: the twins' backyard treehouse (D.7)
    'stoneglen_hold_treehouse',  // v1.144: hold it while they climb (D.7)
    'bellfield_1v1_mason',       // v1.186: Bellfield Court, the Bellfield kids' own street (Michael: C)
    'bellfield_3v3',             // v1.186
    'bellfield_defend_fort',     // v1.187: hold the bulb fort (Michael: C, more Bellfield Court)
    'bellfield_night_4v4',       // v1.188: Lamplight on Bellfield, the street at night; v1.402: a side match
    'bellfield_ctf',             // v1.189: Flags on Bellfield, capture the flag (D.15, Michael: A)
    'pool_1v1_christian',        // v1.317: the Northcliff pool, a 1v1 round the courts (D.55 step 7, Michael: A)
    'pool_night_3v3',            // v1.318: the night game at the pool (After Hours at the Pool since v1.409)
    'northcliff_defend_creek',   // v1.131
    'northcliff_night_4v4',      // v1.131: the zone capstone
  ],
  // v1.155: Hollins Ridge High (East Roswell) — the sixth zone (D.1, Michael: A).
  high_school: [
    'school_1v1_tyler',
    'school_portables_3v3',
    'school_defend_portables',   // v1.156
    'school_night_4v4',          // v1.156: the zone capstone
  ],
  // v1.157: Willow Bend Country Club (Horseshoe Bend) — the seventh zone (D.1, Michael: A).
  country_club: [
    'club_1v1_brooke',
    'club_eighteenth_3v3',
    'club_cart_ride',        // v1.364: Cart Path Only, the golf-cart ride-along (D.72)
    'club_defend_gazebo',    // v1.158
    'club_night_4v4',        // v1.158: the zone capstone
  ],
  // v1.159: Inside Riverside Market (East Roswell) — the eighth zone (D.1, Michael: A).
  grocery_store: [
    'store_1v1_tyler',
    'store_price_check_3v3',
    'store_defend_desk',     // v1.160
    'store_night_4v4',       // v1.160: the store's capstone
    'last_saturday',         // v1.205: the last Saturday on your street, Bunratty Court (D.20 step 4); ends the ladder
  ],
};

// =====================================================================
// v1.48 — ZONE / SCENARIO PROGRESSION
//
// Single source of truth for the campaign ladder. Each zone maps to its
// PIN_SCENARIO_GROUPS key (the ordered scenario list). Progression rules:
//   - Within a zone: strict chain. The Nth scenario unlocks only when the
//     (N-1)th is in Game.persist.completed. The first scenario of zone 1 is
//     always open.
//   - Between zones: a zone unlocks when the PRIOR zone's CAPSTONE (its last
//     listed scenario) is completed. Zone 1 is always unlocked.
//   - The first scenario of zones 2+ additionally requires the prior zone's
//     capstone (it can't be open before its own zone is).
// Northcliff was a ladder node with no scenarios (comingSoon), shown as a locked
// teaser pin; since v1.130 it is a playable zone (Northcliff Trace).
// Everything downstream (pin state, row render, result nav, launch guard)
// reads from these functions — no gating logic is duplicated.
// =====================================================================
const ZONE_LADDER = [
  { key: 'winnmark_court', pin: 'winnmark_court', name: 'Winnmark Court',                 region: 'horseshoe_bend' },
  { key: 'bunratty_court', pin: 'bunratty_court', name: 'Bunratty Court',                 region: 'sentinel' },
  { key: 'hollow',         pin: 'hollow',         name: 'The Hollow · Chattahoochee',     region: 'east_roswell' },
  { key: 'market_lot',     pin: 'market_lot',     name: 'Riverside Market',               region: 'east_roswell' },   // v1.102
  { key: 'northcliff',     pin: 'northcliff',     name: "Northcliff / Martin's Landing",  region: 'northcliff',   // v1.130: playable (Northcliff Trace)
    teaser: "A new neighborhood is opening up north — Northcliff Trace, Stoneglen Close, and Bellfield Court. Bigger yards, longer sightlines, and the toughest kids on the river. Clear the Riverside Market lot to prove you're ready." },
  { key: 'high_school',    pin: 'high_school',    name: 'Hollins Ridge High',             region: 'east_roswell' },   // v1.155
  { key: 'country_club',   pin: 'country_club',   name: 'Willow Bend Country Club',       region: 'horseshoe_bend' },   // v1.157
  { key: 'grocery_store',  pin: 'grocery_store',  name: 'Inside Riverside Market',        region: 'east_roswell' },   // v1.159
];

// v1.486 (D.96 step 2, Michael: B): the fall and winter chapters come on the ladder after the summer. ZONE_LADDER stays
// the summer's alone (the calendar, the crew's story and the summer's tests read it); the whole ladder is
// ZONE_LADDER and then SEASON_LADDER, so the fall's first place opens when the Last Saturday is won.
const SEASON_LADDER = SEASON_ZONES;
for (const ch of SEASON_CHAPTERS) for (const z of ch.zones) PIN_SCENARIO_GROUPS[z.key] = z.matches.map(m => m.id);
function ladderZones() { return ZONE_LADDER.concat(SEASON_LADDER); }

// v1.508 (D.109, audit 6, Michael: A, 4 Dec): every map is its own pin. A zone above is a chapter of the ladder (what
// unlocks what, the captains, the crew's story); a pin is a place on the paper map, and it holds every match played
// there, whichever zone it belongs to. So Northcliff's zone is on four pins (Northcliff Trace, Stoneglen Close,
// Bellfield Court, the pool) and the Last Saturday, the store zone's last match, is on Bunratty's pin as its finale.
// The ladder and its locks are untouched: a match opens exactly when it did, and no save changes. A match's place is
// its `street`; in ladder order of each place's first match.
const MAP_PINS = [
  { key: 'winnmark_court', streets: ['winnmark_ct'] },
  { key: 'bunratty_court', streets: ['bunratty_ct'] },
  { key: 'hollow',         streets: ['the_hollow'] },
  { key: 'market_lot',     streets: ['riverside_market'] },
  { key: 'northcliff',     streets: ['northcliff_trace'] },
  { key: 'stoneglen',      streets: ['stoneglen_close'] },
  { key: 'bellfield',      streets: ['bellfield_ct'] },
  { key: 'northcliff_pool', streets: ['northcliff_pool'] },
  { key: 'high_school',    streets: ['hollins_ridge_high'] },
  { key: 'country_club',   streets: ['willow_bend_cc'] },
  { key: 'grocery_store',  streets: ['riverside_market_inside'] },
];
const MAP_PIN_OF_STREET = {};
for (const p of MAP_PINS) for (const s of p.streets) MAP_PIN_OF_STREET[s] = p.key;
function isMapPin(key) { return MAP_PINS.some(p => p.key === key); }
// The pin a match is played at (a season match copies its summer match's street), or null for one off the map
function scenarioPin(id) {
  const sc = SCENARIOS[id];
  return (sc && MAP_PIN_OF_STREET[sc.street]) || null;
}
// The ladder's zones of a season: the summer's eight, or a chapter's places
function seasonLadderZones(season) {
  return (!season || season === 'summer') ? ZONE_LADDER : SEASON_ZONES.filter(z => z.season === season);
}
// The matches at a pin in a season, in ladder order
function pinMatchIds(pinKey, season) {
  const out = [];
  for (const z of seasonLadderZones(season)) for (const id of PIN_SCENARIO_GROUPS[z.key] || []) if (scenarioPin(id) === pinKey) out.push(id);
  return out;
}
// A pin is open in a season when any of its matches there is open (by the ladder's own rule)
function isMapPinOpen(pinKey, season) { return pinMatchIds(pinKey, season).some(id => isScenarioUnlocked(id)); }
// The place's name, from its street and region: "Stoneglen Close · Northcliff"; the river battleground alone
function mapPinName(pinKey) {
  const p = MAP_PINS.find(p => p.key === pinKey);
  if (!p) return '';
  const r = Object.values(REGIONS).find(r => r.streets && r.streets[p.streets[0]]);
  const street = r ? r.streets[p.streets[0]] : '';
  return /^Battleground/.test(street) ? street : `${street} · ${r ? r.name : ''}`;
}
// Index of a zone in the ladder (by its PIN_SCENARIO_GROUPS key).
function zoneLadderIndex(zoneKey) {
  return ladderZones().findIndex(z => z.key === zoneKey);   // v1.486: the seasons after the summer
}
// v1.402 (D.57 step 4, Michael: all of docs/crew_ladder.md, 22 Oct): side matches. A zone's extra matches pay and count
// toward the captains' and the rival's scores, but no longer gate the next match: a side match opens with the main match
// before it, and the main match after it needs only that main match. So the long zones shorten with nothing deleted.
const SIDE_MATCHES = new Set([
  'winnmark_ffa', 'winnmark_two_in_the_yards', 'winnmark_whole_block', 'winnmark_last_stand',
  'bunratty_night_lane',
  'hollow_attack_north_fort_night', 'hollow_full_auto_mayhem', 'hollow_night_battle',
  'bellfield_night_4v4',
]);
function isSideMatch(id) { return SIDE_MATCHES.has(id); }
// The main match before a place in a zone's list (the one that opens it), or null at the zone's start
function prevMainMatchId(ids, idx) {
  for (let i = idx - 1; i >= 0; i--) if (!SIDE_MATCHES.has(ids[i])) return ids[i];
  return null;
}
// The capstone (last main) scenario id of a zone, or null if the zone has none.
function zoneCapstoneId(zoneKey) {
  const ids = PIN_SCENARIO_GROUPS[zoneKey];
  if (!ids || !ids.length) return null;
  for (let i = ids.length - 1; i >= 0; i--) if (!SIDE_MATCHES.has(ids[i])) return ids[i];   // v1.402
  return ids[ids.length - 1];
}
// Is a zone unlocked? Zone 0 always; zones 1+ need the prior zone's capstone done.
function isZoneUnlocked(zoneKey) {
  const i = zoneLadderIndex(zoneKey);
  if (i <= 0) return i === 0;            // zone 0 unlocked; unknown key -> locked
  const prevCap = zoneCapstoneId(ladderZones()[i - 1].key);   // v1.486
  return !!(prevCap && Game.persist.completed[prevCap]);
}
// Is a specific scenario unlocked? Needs its zone unlocked AND the prior
// scenario in its own list completed (strict chain). First scenario of a
// zone needs only the zone unlocked.
function isScenarioUnlocked(scenarioId) {
  const ctx = findScenarioListContext(scenarioId);
  if (!ctx) return true;                 // legacy single-pin scenarios: ungated
  // Already cleared it? Always replayable, regardless of chain state.
  if (Game.persist.completed[scenarioId]) return true;
  if (Game.persist.ladderKept && Game.persist.ladderKept[scenarioId]) return true;   // v1.402: open before the reorder
  if (!isZoneUnlocked(ctx.group)) return false;
  const prevId = prevMainMatchId(ctx.ids, ctx.idx);   // v1.402: side matches don't gate
  return !prevId || !!Game.persist.completed[prevId];
}
// v1.402: a save from before the reorder keeps every match it had open. Run once on load: each match the old order and
// the old strict chain had opened but not yet won is kept open (`ladderKept`); wins stay wins, as `completed` is untouched.
const LADDER_ORDER_BEFORE_V1402 = {
  winnmark_court: ['winnmark_tutorial', 'winnmark_seth_house', 'winnmark_squad_basics', 'winnmark_seth_shotgun_duel', 'winnmark_ffa',
    'winnmark_cul_de_sac', 'winnmark_sniper_overwatch', 'winnmark_team_2v2', 'winnmark_defend_treehouse', 'winnmark_defend_culdesac',
    'winnmark_two_in_the_yards', 'winnmark_team_2v3', 'winnmark_whole_block', 'winnmark_team_3v3', 'winnmark_last_stand',
    'winnmark_night_prowl', 'winnmark_night_team_2v2'],
  hollow: ['hollow_skirmish_3v3', 'hollow_attack_north_fort', 'hollow_defend_south_fort', 'hollow_attack_north_fort_night',
    'hollow_defend_south_fort_night', 'hollow_big_battle', 'hollow_night_battle', 'hollow_2v4_night', 'hollow_juggernaut', 'hollow_ffa',
    'hollow_infection_night', 'hollow_full_auto_mayhem'],
};
const LADDER_VERSION = 1402;
function ladderKeepOpened(persist) {
  if (!persist || persist.ladderV >= LADDER_VERSION) return;
  const done = persist.completed || {}, kept = Object.assign({}, persist.ladderKept || {});
  const order = k => LADDER_ORDER_BEFORE_V1402[k] || PIN_SCENARIO_GROUPS[k] || [];
  ZONE_LADDER.forEach((z, zi) => {
    const prev = zi > 0 ? order(ZONE_LADDER[zi - 1].key) : null;
    if (prev && !done[prev[prev.length - 1]]) return;            // the zone was locked
    order(z.key).forEach((id, i, ids) => { if (!done[id] && (i === 0 || done[ids[i - 1]])) kept[id] = true; });
  });
  persist.ladderKept = kept;
  persist.ladderV = LADDER_VERSION;
}
// v1.355 (D.75, the split): moved here from beside scenariosOpenNow, because a classic script cannot read a function
// declared in a later file while it loads. The real unlock rule, kept apart from the tests' isScenarioUnlocked stand-in so "opened" always means opened
const scenarioUnlockedForResult = isScenarioUnlocked;
