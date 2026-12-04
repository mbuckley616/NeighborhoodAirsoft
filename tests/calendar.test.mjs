// v1.194 (D.20 step 1, Michael: A on "A better game" 1 — a light summer story told in the bedroom): a wall calendar
// in the bedroom shows the summer of 2003. Each zone is a few weeks of it; the date moves with the matches you win;
// the days gone are crossed off, today is ringed, and the last Saturday (30 August) is ringed twice.
import { boot, check } from './lib/game.mjs';
const g = await boot(); const { page } = g;
await g.bedroom();
await g.spin(5);

// A new game: Sunday 1 June, in Winnmark
const d0 = await page.evaluate(() => ({ day: summerDayIndex(), label: summerDate(summerDayIndex()).label, zone: summerZoneKey(),
  cal: Game.interactables.find(it => it.type === 'calendar') ? true : false }));
check('a new game starts on Sunday 1 June, in Winnmark', d0.day === 0 && d0.label === 'Sunday 1 June' && d0.zone === 'winnmark_court', d0);
check('the bedroom has a calendar to look at', d0.cal);

// The spans: every zone has days, in ladder order, back to back, from 1 June to Friday 29 August
const spans = await page.evaluate(() => {
  const out = ZONE_LADDER.map(z => ({ key: z.key, span: SUMMER_SPANS[z.key] }));
  return { out, last: summerDate(89).label, big: summerDate(SUMMER_BIG_DAY).label };
});
let joined = spans.out[0].span[0] === 0;
for (let i = 1; i < spans.out.length; i++) joined = joined && spans.out[i].span && spans.out[i].span[0] === spans.out[i - 1].span[1] + 1;
check('each zone on the ladder has a span, back to back from 1 June', joined, spans.out.map(o => o.key + ' ' + o.span));
check('the last zone ends Friday 29 August; the big day is Saturday 30 August', spans.last === 'Friday 29 August' && spans.big === 'Saturday 30 August', spans);
check('the dates fall on the right weekdays (4 July 2003 was a Friday, 1 August a Friday)', await page.evaluate(() =>
  summerDate(33).label === 'Friday 4 July' && summerDate(61).label === 'Friday 1 August'));

// The date moves with the matches won: 8 of Winnmark's 17 (v1.324: Squad Basics made it 17) → day 9; all of Winnmark (Bunratty opens) → 22 June
const prog = await page.evaluate(() => {
  const ids = PIN_SCENARIO_GROUPS.winnmark_court, out = {};
  ids.slice(0, 8).forEach(id => Game.persist.completed[id] = true);
  out.half = summerDate(summerDayIndex()).label;
  ids.forEach(id => Game.persist.completed[id] = true);
  out.zoneDone = { label: summerDate(summerDayIndex()).label, zone: summerZoneKey() };
  // the whole ladder but the last Saturday (v1.205), then that too
  for (const z of ZONE_LADDER) for (const id of PIN_SCENARIO_GROUPS[z.key]) if (id !== SUMMER_FINALE) Game.persist.completed[id] = true;
  out.all = { label: summerDate(summerDayIndex()).label, zone: summerZoneKey() };
  Game.persist.completed[SUMMER_FINALE] = true;
  out.big = { label: summerDate(summerDayIndex()).label, zone: summerZoneKey() };
  // back to the middle of the Hollow: Winnmark and Bunratty done, 6 of the Hollow's 12
  Game.persist.completed = {};
  for (const k of ['winnmark_court', 'bunratty_court']) for (const id of PIN_SCENARIO_GROUPS[k]) Game.persist.completed[id] = true;
  PIN_SCENARIO_GROUPS.hollow.slice(0, 6).forEach(id => Game.persist.completed[id] = true);
  out.hollow = { day: summerDayIndex(), label: summerDate(summerDayIndex()).label, zone: summerZoneKey() };
  return out;
});
check('8 of Winnmark\'s 17 won: Tuesday 10 June', prog.half === 'Tuesday 10 June', prog.half);
check('all of Winnmark won: Sunday 22 June, in Bunratty', prog.zoneDone.label === 'Sunday 22 June' && prog.zoneDone.zone === 'bunratty_court', prog.zoneDone);
check('the whole ladder won but the last Saturday: the last day of the store, Friday 29 August', prog.all.label === 'Friday 29 August' && prog.all.zone === 'grocery_store', prog.all);
check('the last Saturday won too: Saturday 30 August (v1.205)', prog.big.label === 'Saturday 30 August', prog.big);
check('half of the Hollow won: Sunday 20 July', prog.hollow.label === 'Sunday 20 July' && prog.hollow.zone === 'hollow', prog.hollow);

// Home again. v1.515 (D.108, Michael: A, "the summer's scrapbook"): the wall page (drawn here at June, where Sean's yes is) has nothing crossed off and no
// day ringed for today; a red dot on each day you won, a sticker on each day something happened, 30 August ringed twice
await page.evaluate(() => { const c = Game.persist.completed; c.bunratty_team_2v1 = true; Game.persist.crew = ['eric', 'sean']; enterBedroom(); });
await g.spin(3);
const wall = await page.evaluate(() => {
  const it = Game.interactables.find(i => i.type === 'calendar');
  const cv = document.createElement('canvas'); cv.width = 384; cv.height = 576;
  drawSummerCalendar(cv, 24);   // a June day: the page is that month's
  const c = cv.getContext('2d');
  const ph = 576 * 0.38, gy = ph + 72, cw = (384 - 32) / 7, ch = (576 - gy - 12) / 6;
  const cell = (d) => { const slot = (0 % 7) + d - 1; return { x: 16 + cw * (slot % 7), y: gy + ch * Math.floor(slot / 7) }; };
  const count = (d, test) => { const { x, y } = cell(d); const px = c.getImageData(x, y, cw, ch).data; let n = 0;
    for (let i = 0; i < px.length; i += 4) if (test(px[i], px[i + 1], px[i + 2])) n++; return n; };
  const red = (r, g, b) => r > 170 && g < 80 && b < 80, blue = (r, g, b) => b > 150 && r < 80;
  const wins = summerWinDays(), julyWin = [...wins.keys()].filter(d => d < 30).map(d => d + 1);
  const stk = summerStickers(), julyStk = stk.filter(s => s.kind === 'crew' && s.day < 30).map(s => s.day + 1);
  const quiet = [...Array(30).keys()].map(i => i + 1).filter(d => !julyWin.includes(d) && !julyStk.includes(d));
  return { has: !!it, julyWin, julyStk, winRed: julyWin.map(d => count(d, red)), stkBlue: julyStk.map(d => count(d, blue)),
    quietMarks: quiet.map(d => count(d, red) + count(d, blue)).reduce((a, b) => a + b, 0), stk };
});
console.log('   wall:', JSON.stringify({ ...wall, stk: wall.stk.map(s => s.day + ' ' + s.text) }));
check('the wall page puts a red dot on each June day you won', wall.julyWin.length >= 3 && wall.winRed.every(n => n > 30), wall);
check('a sticker on the day Sean joined your crew (his text after You and Nick)', wall.julyStk.length >= 1 && wall.stkBlue.some(n => n > 30) && wall.stk.some(s => s.text === 'Sean joined your crew'), wall.stk);
check('no other June day is marked: nothing crossed off, no "today" ring', wall.quietMarks === 0, wall.quietMarks);

// Walk up to it: the prompt, then E opens the three months
await page.evaluate(() => { Game.player.pos.set(-2.3, 0, -1.4); Game.player.yaw = 0; Game.player.pitch = 0; });
await g.spin(3);
const near = await page.evaluate(() => ({ focus: Game.focusedInteractable && Game.focusedInteractable.type,
  prompt: document.getElementById('interactPrompt').textContent }));
check('in front of it, the prompt is "Look at the calendar"', near.focus === 'calendar' && /Look at the calendar/.test(near.prompt), near);
await g.shot('calendar-wall');
await page.keyboard.press('KeyE');
const open = await page.evaluate(() => ({
  mode: Game.mode, title: document.getElementById('modalTitle').textContent,
  head: document.querySelector('#modalBody .sm-today').textContent,
  body: document.getElementById('modalBody').textContent.replace(/\s+/g, ' '),
  months: [...document.querySelectorAll('#modalBody .sm-name')].map(e => e.textContent),
  past: document.querySelectorAll('#modalBody .sm-day.past, #modalBody .sm-day.today, #modalBody .sm-day.here').length,
  big: document.querySelector('#modalBody .sm-day.big')?.dataset.day,
  won: [...document.querySelectorAll('#modalBody .sm-day.won')].map(e => +e.dataset.day),
  stk: [...document.querySelectorAll('#modalBody .sm-day.stk')].map(e => [+e.dataset.day, e.dataset.stk, e.title]),
  lines: [...document.querySelectorAll('#modalBody .sm-stk-line')].map(e => e.textContent.replace(/\s+/g, ' ').trim()),
  want: { wins: [...summerWinDays().keys()].sort((a, b) => a - b), stk: summerStickers().length },
  note: [...document.querySelectorAll('#modalBody .sm-note')].map(e => e.textContent.replace(/\s+/g, ' ').trim()).join(' | '),
  wide: document.querySelector('#modalScreen .modal-card').classList.contains('wide'),
}));
console.log('   open:', JSON.stringify({ ...open, body: undefined }));
check('E opens "Summer 2003" over the bedroom', open.mode === 'modal' && open.title === 'Summer 2003', open);
check('no "Today is", and no day crossed off, ringed for today or shaded', !/Today/.test(open.body) && open.past === 0, { head: open.head, past: open.past });
check('June, July and August, 30 August ringed twice', open.months.join() === 'June,July,August' && open.big === '90', open);
check('a red dot on every day you won', open.won.join() === open.want.wins.join() && open.won.length >= 10, open.won);
check('a sticker on school out, the days Eric and Sean joined, and a day you beat a kid one on one (hover says what)',
  open.stk.some(([d, g, t]) => d === 0 && /School’s out/.test(t)) && open.stk.some(([d, g, t]) => /Eric joined your crew/.test(t))
  && open.stk.some(([d, g, t]) => /Sean joined your crew/.test(t)) && open.stk.some(([d, g, t]) => /You beat \w+/.test(t)), open.stk);
check('the latest four written out under the months, with how many came before', open.lines.length === 4 && /\(and \d+ before\)/.test(open.lines[0])
  && open.want.stk > 4 && /: Sean joined your crew$/.test(open.lines[3]), open.lines);
check('the note counts your wins and keeps the score against Seth\'s crew; the last Saturday is still to come', /A red dot is a day you won: \d+ wins so far; Seth's crew beaten in \d+ of their \d+/.test(open.note) && /still to come/.test(open.note), open.note);
await g.shot('calendar-open');
await page.evaluate(() => document.getElementById('modalCloseBtn').click());
const shut = await page.evaluate(() => ({ mode: Game.mode, wide: document.querySelector('#modalScreen .modal-card').classList.contains('wide') }));
check('OK closes it back to the bedroom, and the modal is narrow again for the bed', shut.mode === 'bedroom' && !shut.wide, shut);

// v1.515 (D.108): past August the fall's page is a scrapbook too: no "Today is", red dots on the days you won there,
// Halloween Night's sticker on 31 October
const fall = await page.evaluate(() => {
  const P = Game.persist.completed;
  for (const z of ZONE_LADDER) for (const id of PIN_SCENARIO_GROUPS[z.key] || []) P[id] = true;
  P[SUMMER_FINALE] = true;
  const fz = SEASON_ZONES.filter(z => z.season === 'fall');
  PIN_SCENARIO_GROUPS[fz[0].key].slice(0, 3).forEach(id => P[id] = true);
  openSummerCalendar();
  const q = sel => [...document.querySelectorAll('#modalBody ' + sel)];
  const r = { title: document.getElementById('modalTitle').textContent, body: document.getElementById('modalBody').textContent.replace(/\s+/g, ' '),
    won: q('.sm-day.won').length, old: q('.sm-day.past, .sm-day.today, .sm-day.here').length,
    hw: q('.sm-day.stk').map(e => [e.textContent, e.dataset.stk, e.title]) };
  document.getElementById('modalCloseBtn').click();
  return r;
});
console.log('   fall:', JSON.stringify({ ...fall, body: fall.body.slice(0, 120) }));
check('the fall\'s page: no "Today is", nothing crossed off, three days you won dotted, Halloween Night stuck on the 31st',
  fall.title === 'Fall 2003' && !/Today/.test(fall.body) && fall.old === 0 && fall.won >= 1 && fall.won <= 3 && /3 so far/.test(fall.body)
  && fall.hw.length === 1 && fall.hw[0][0] === '31' && /Halloween Night/.test(fall.hw[0][2]), fall);

check('no page errors', g.errs.length === 0, g.errs);
await g.close();
