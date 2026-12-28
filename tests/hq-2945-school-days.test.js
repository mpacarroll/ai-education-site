/* The counting and the promises on make/school-days/ (hq#2945).
   Run: node --test tests/hq-2945-school-days.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const folder = path.join(__dirname, '..', 'make', 'school-days');
const D = require(path.join(folder, 'core.js'));
const read = (f) => fs.readFileSync(path.join(folder, f), 'utf8');
const plan = (over) => Object.assign(D.blank('2027-01-04'), { done: '0', target: '5' }, over);
const off = (from, to = '', name = '') => ({ name, from, to });
const run = (over) => { const w = D.work(plan(over)); assert.deepEqual(w.problems, []); return w; };
const wrong = (over) => D.work(plan(over)).problems;
const iso = (n) => (n === null ? null : D.iso(n));

/* An independent calendar. It never uses Date: it steps through the days one at a time,
   from a known weekday, with its own month lengths. January 1, 2000 was a Saturday. */
const CALENDAR = [];
for (let y = 2000, w = 6; y < 2110; y++) {
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31].forEach((length, m) => {
    for (let d = 1; d <= length; d++, w = (w + 1) % 7) CALENDAR.push({ text: `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`, w });
  });
}
const AT = new Map(CALENDAR.map((c, i) => [c.text, i]));

/* The answer by crossing off a wall calendar: every day off goes into a set first. */
function walk(s) {
  const away = new Set();
  for (const b of s.breaks) if (b.from) for (let i = AT.get(b.from), end = AT.get(b.to || b.from); i <= end; i++) away.add(CALENDAR[i].text);
  const open = (c) => s.weekdays[c.w] && !away.has(c.text);
  let done = Number(s.done), i = AT.get(s.today);
  if (s.mode === 'start') {
    done = 0 - Number(s.missed || 0);
    for (let k = AT.get(s.start); CALENDAR[k].text < s.today || (s.todayDone && CALENDAR[k].text === s.today); k++) if (open(CALENDAR[k])) done++;
    if (done < 0) return null;
    if (s.start > s.today) i = AT.get(s.start);
  }
  if (s.todayDone && CALENDAR[i].text === s.today) i++;
  const from = i, boxes = [], total = done;
  let slack = 0, late = 0, sick = null, extra = 0;
  const week = s.weekdays.filter(Boolean).length;
  for (; i < from + 3660 && (done < Number(s.target) || extra < week); i++) {
    if (!open(CALENDAR[i])) continue;
    if (done < Number(s.target)) { done++; boxes.push(CALENDAR[i].text); if (s.by && CALENDAR[i].text > s.by) late++; }
    else if (++extra === week) sick = CALENDAR[i].text;
  }
  if (total >= Number(s.target)) return { done: total, boxes: [] };
  if (done < Number(s.target)) return { done: total, boxes, far: true };
  const finish = boxes.at(-1);
  let sickSlack = 0;
  if (s.by) for (let k = AT.get(finish) + 1; k < CALENDAR.length && CALENDAR[k].text <= s.by; k++) if (open(CALENDAR[k])) { slack++; if (sick && CALENDAR[k].text > sick) sickSlack++; }
  const months = {};
  for (const b of boxes) months[b.slice(0, 7)] = b;
  return { done: total, boxes, finish, slack, late, sick, sickSlack, months, away };
}

test('ten thousand random calendars match a day by day walk', () => {
  let seed = 2945;
  const rand = (n) => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return Math.floor(((t ^ (t >>> 14)) >>> 0) / 4294967296 * n); };
  const seen = { finish: 0, met: 0, far: 0, late: 0, slack: 0, start: 0, future: 0, year: 0, leap: 0, tooMany: 0 };
  for (let round = 0; round < 10000; round++) {
    const today = AT.get('2023-06-01') + rand(2200), on = (n) => CALENDAR[n].text;
    const s = D.blank(on(today));
    s.weekdays = s.weekdays.map(() => rand(3) > 0);
    if (!s.weekdays.some(Boolean)) s.weekdays[rand(7)] = true;
    s.todayDone = rand(2) === 0;
    s.mode = rand(2) ? 'start' : 'count';
    s.done = String(rand(rand(2) ? 220 : 20));
    s.start = on(today + rand(330) - 260);
    s.missed = rand(3) ? String(rand(12)) : '';
    s.target = String(1 + rand(rand(4) ? 220 : 999));
    if (!rand(50)) { s.weekdays = s.weekdays.map((_, i) => i === round % 7); s.target = String(700 + rand(300)); }
    s.breaks = Array.from({ length: rand(9) }, () => { const a = today + rand(500) - 200; return off(on(a), rand(3) ? on(a + rand(rand(8) ? 20 : 300)) : ''); });
    if (rand(3)) s.by = on(today + rand(700) - 60);
    const want = walk(s), got = D.work(s), note = JSON.stringify(s);
    if (!want) { assert.equal(got.problems[0].at, 'missed', note); seen.tooMany++; continue; }
    assert.deepEqual(got.problems, [], note);
    assert.equal(got.done, want.done, note);
    assert.deepEqual(got.days.map(iso), want.boxes, note);
    assert.equal(got.left, Math.max(0, Number(s.target) - want.done), note);
    if (want.far) { assert.equal(got.tooFar, true, note); seen.far++; continue; }
    if (!want.boxes.length) { assert.equal(got.met, true, note); assert.equal(got.over, want.done - Number(s.target)); seen.met++; continue; }
    assert.equal(iso(got.finish), want.finish, note);
    assert.equal(iso(got.sick), want.sick, note);
    if (s.by) {
      assert.deepEqual([got.slack, got.late], [want.slack, want.late], note);
      if (want.sick) assert.equal(got.sickSlack, want.sickSlack, note);
      assert.equal(got.sickLate, want.late ? want.late + got.week : Math.max(0, got.week - want.slack), note);
    }
    /* Months, and the printed tally: each day left has one box on its own date. */
    const ends = Object.fromEntries(got.months.filter((m) => m.days.length).map((m) => [iso(m.last).slice(0, 7), iso(m.last)]));
    assert.deepEqual(ends, want.months, note);
    assert.equal(got.months.at(-1).total, Number(s.target), note);
    const cells = got.months.flatMap((m) => D.weeks(got, m)).flat();
    assert.deepEqual(cells.filter((c) => c.kind === 'day').map((c) => iso(c.n)), want.boxes, note);
    assert.deepEqual(cells.filter((c) => c.kind && c.last).map((c) => iso(c.n)), [want.finish], note);
    const month = want.boxes[0].slice(0, 8) + '01', first = iso(got.from) > month ? iso(got.from) : month, marks = cells.filter((c) => c.kind === 'off').map((c) => iso(c.n));
    assert.deepEqual(marks, [...want.away].sort().filter((t) => t >= first && t <= want.finish && s.weekdays[CALENDAR[AT.get(t)].w]), note);
    seen.finish++;
    if (s.mode === 'start') seen.start++;
    if (s.mode === 'start' && s.start > s.today) seen.future++;
    if (s.by) seen[want.late ? 'late' : 'slack']++;
    if (AT.get(want.finish) - today > 366) seen.year++;
    if (want.boxes.some((b) => b.endsWith('-02-29'))) seen.leap++;
  }
  for (const [kind, n] of Object.entries(seen)) assert.ok(n > 20, `only ${n} of ${kind}`);
});

test('a week worked out by hand', () => {
  /* Monday, January 4, 2027. Five days from then is Friday. */
  const w = run({ by: '2027-01-15' });
  assert.deepEqual(w.days.map(iso), ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08']);
  assert.deepEqual([w.slack, w.late, iso(w.sick), w.sickSlack, w.sickLate], [5, 0, '2027-01-15', 0, 0]);
  assert.equal(iso(run({ todayDone: true }).finish), '2027-01-11');
  assert.equal(iso(run({ target: '1' }).finish), '2027-01-04');
  const late = run({ by: '2027-01-06' });
  assert.deepEqual([late.late, late.slack, late.sickLate], [2, 0, 7]);
  assert.equal(run({ by: '2026-06-01' }).late, 5);
});

test('breaks that overlap, miss the school week or are already over', () => {
  const w = run({ target: '10', breaks: [off('2027-01-06', '2027-01-12'), off('2027-01-11', '2027-01-13'), off('2027-01-16', '2027-01-17'), off('2026-12-21', '2027-01-01'), off('2027-06-01'), off('2027-01-12')] });
  assert.equal(iso(w.finish), '2027-01-25');
  assert.deepEqual(w.breaks.map((b) => [b.taught, b.taken, b.shared, b.over, b.after]), [[5, 5, 0, false, false], [3, 3, 2, false, false], [0, 0, 0, false, false], [10, 0, 0, true, false], [1, 1, 0, false, true], [1, 1, 1, false, false]]);
  assert.equal(iso(run({ breaks: [off('2026-12-28', '2027-01-05')] }).finish), '2027-01-12');
  assert.equal(run({ breaks: [off('2026-12-28', '2027-01-05')] }).breaks[0].taken, 2);
});

test('a target already met, a start still ahead and a finish far away', () => {
  const met = run({ done: '7' });
  assert.deepEqual([met.met, met.over, met.left, met.finish], [true, 2, 0, null]);
  assert.equal(run({ done: '5' }).over, 0);
  const ahead = run({ mode: 'start', start: '2027-02-01', target: '3', todayDone: true });
  assert.deepEqual([ahead.done, iso(ahead.from), iso(ahead.finish)], [0, '2027-02-01', '2027-02-03']);
  assert.equal(iso(run({ mode: 'start', start: '2027-01-04', todayDone: true }).finish), '2027-01-08');
  const far = run({ target: '180', weekdays: [false, false, false, true, false, false, false] });
  assert.equal(iso(far.finish), '2030-06-12');
  assert.equal(run({ breaks: [off('2027-01-01', '2099-12-31')] }).tooFar, true);
  assert.equal(run({ target: '999', weekdays: [true, false, false, false, false, false, false] }).tooFar, true);
});

test('leap days are real in the years that have them', () => {
  assert.equal(iso(run({ today: '2028-02-28', target: '2' }).finish), '2028-02-29');
  assert.equal(iso(run({ today: '2027-02-26', target: '2' }).finish), '2027-03-01');
  assert.equal(D.day('2027-02-29'), null);
  assert.equal(iso(D.day('2028-02-29')), '2028-02-29');
  assert.equal(D.long(D.day('2028-02-29')), 'Tuesday, February 29, 2028');
  for (const c of CALENDAR) if (c.text < '2100') assert.equal(D.WEEKDAYS[(D.day(c.text) + 4) % 7], D.WEEKDAYS[c.w], c.text);
});

test('the answer is the same in every time zone, and today is the date on the wall', () => {
  const code = `const D=require(${JSON.stringify(path.join(folder, 'core.js'))});const s=D.example();s.target='400';const w=D.work(s);
    const at=[[2027,2,14,0,5],[2027,2,14,23,55],[2027,10,7,0,5],[2027,10,7,23,55]].map((a)=>D.today(new Date(...a)));
    console.log(JSON.stringify([w.days,w.sick,w.months.map((m)=>m.name),at]))`;
  const answers = ['UTC', 'America/New_York', 'America/Los_Angeles', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Asia/Kolkata', 'Australia/Lord_Howe', 'America/Sao_Paulo']
    .map((TZ) => execFileSync(process.execPath, ['-e', code], { env: { ...process.env, TZ }, encoding: 'utf8' }));
  assert.equal(new Set(answers).size, 1);
  assert.deepEqual(JSON.parse(answers[0])[3], ['2027-03-14', '2027-03-14', '2027-11-07', '2027-11-07']);
});

test('a slip in typing is named beside its own box', () => {
  const first = (over) => { const p = wrong(over); assert.equal(p.length, 1); return [p[0].at, p[0].message]; };
  assert.deepEqual(D.work(D.blank('2027-01-04')).problems.map((p) => p.at), ['done', 'target']);
  for (const v of ['-1', '1.5', 'ten', '1000', '1e2']) { assert.equal(first({ done: v })[0], 'done'); assert.equal(first({ target: v })[0], 'target'); }
  assert.equal(first({ target: '0' })[0], 'target');
  for (const v of ['', 'part', '0207-01-04', '2027-02-30', '2100-01-01']) assert.equal(first({ today: v })[0], 'today');
  assert.equal(first({ by: 'part' })[0], 'by');
  assert.equal(first({ weekdays: Array(7).fill(false) })[0], 'weekdays');
  assert.deepEqual(first({ breaks: [D.blankBreak(), off('2027-02-02', '2027-02-01')] }), ['break 1 to', 'The last day off is before the first one.']);
  assert.equal(first({ breaks: [off('', '2027-02-01')] })[0], 'break 0 from');
  assert.equal(first({ breaks: [off('', '', 'Trip')] })[0], 'break 0 from');
  assert.equal(first({ mode: 'start' })[0], 'start');
  assert.match(first({ mode: 'start', start: '2026-12-31', missed: '3' })[1], /^Only 2 school days have gone by/);
  assert.match(first({ mode: 'start', start: '2027-02-01', missed: '3' })[1], /^No school days have gone by/);
  assert.deepEqual(wrong({ breaks: [D.blankBreak()], missed: 'x' }), []);
});

test('the page keeps its promises', () => {
  const code = ['app.js', 'core.js'].map(read).join('\n'), page = read('index.html');
  for (const word of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'innerHTML', 'outerHTML', 'insertAdjacentHTML', 'eval(', 'getTimezoneOffset', 'toLocale', 'Intl.']) assert.equal(code.includes(word), false, word);
  /* No number of days is suggested, and no state is named. */
  assert.equal(D.blank('2027-01-04').target, '');
  assert.doesNotMatch(page + code, /\b1[78]\d\b(?! *[*,]? *(?:px|in|-?deg))/);
  assert.doesNotMatch(page, /\b(Texas|Florida|New York|California|Ohio|Pennsylvania|Georgia|Virginia)\b/);
  const tool = page.slice(page.indexOf('<form id="sd-form"'), page.indexOf('</form>'));
  for (const tag of tool.match(/<input [^>]*>/g)) assert.match(tag, /autocomplete="off"/);
  assert.match(page, /This page counts days only, and it does not know which rule is yours/);
  assert.match(page, /attendance-and-hours-log\.html/);
  assert.match(page, /homeschool-record-keeping-template\.html/);
  const w = D.work(D.example());
  assert.deepEqual(w.problems, []);
  assert.ok(w.left > 0 && w.slack > 0);
  assert.match(D.example().title, /Made-up/);
});
