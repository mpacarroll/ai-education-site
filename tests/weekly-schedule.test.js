/* Rules for the week maker at make/weekly-schedule/ (hq#2824).
   Run: node --test tests/weekly-schedule.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const folder = path.join(__dirname, '..', 'make', 'weekly-schedule');
const W = require(path.join(folder, 'schedule.js'));

/* A repeatable stream, so a failure can be run again by its number. */
function stream(seed) {
  let x = (seed * 2654435761 + 1) >>> 0;
  const next = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  for (let i = 0; i < 5; i++) next();
  return next;
}
const pick = (r, list) => list[Math.floor(r() * list.length)];
const int = (r, a, b) => a + Math.floor(r() * (b - a + 1));

function randomInput(seed) {
  const r = stream(seed);
  const children = Array.from({ length: int(r, 1, 5) }, (_, i) => ({ id: 'c' + i, name: r() < 0.5 ? '' : 'Kid' + i }));
  let days = [0, 1, 2, 3, 4, 5, 6].filter((d) => r() < (d < 5 ? 0.85 : 0.2));
  if (!days.length) days = [2];
  const start = int(r, 84, 126) * 5, length = int(r, 12, 84) * 5;
  const input = {
    children,
    days: days.map((day) => r() < 0.25 ? { day, start: start + int(r, 0, 6) * 5, end: start + 30 + int(r, 1, 20) * 5 } : { day, start, end: start + length }),
    rest: r() < 0.7 ? { start: start + int(r, 0, 60) * 5, minutes: int(r, 1, 12) * 5 } : null,
    subjects: Array.from({ length: int(r, 1, 7) }, (_, i) => {
      const who = children.filter(() => r() < 0.7).map((c) => c.id);
      return { id: 's' + i, name: 'Subject ' + i, who: who.length ? who : [children[0].id], how: pick(r, ['each', 'together', 'own']), times: int(r, 1, 7), minutes: int(r, 2, 16) * 5 };
    })
  };
  return { input, r };
}

function checkRules(input, week, label) {
  const child = Object.fromEntries(input.children.map((c) => [c.id, []]));
  const parent = [];
  let expected = 0;
  for (const s of input.subjects) expected += s.times * (s.how === 'together' && s.who.length > 1 ? 1 : s.who.length);
  assert.equal(week.blocks.length, expected, label + ' every lesson is accounted for');
  assert.equal(new Set(week.blocks.map((b) => b.id)).size, expected, label + ' ids are unique');
  for (const b of week.blocks.filter((x) => x.placed)) {
    const d = input.days.find((x) => x.day === b.day), end = b.start + b.minutes;
    assert.ok(d, label + ' only teaching days');
    assert.equal(b.start % 5, 0);
    assert.ok(b.start >= d.start && end <= d.end, label + ' inside the hours of the day');
    if (input.rest) assert.ok(end <= input.rest.start || b.start >= input.rest.start + input.rest.minutes, label + ' keeps the break clear');
    const span = { day: b.day, start: b.start, end, id: b.id };
    b.who.forEach((id) => child[id].push(span));
    if (b.kind !== 'own') parent.push(span);
  }
  const clash = (list) => {
    const s = list.slice().sort((a, b) => a.day - b.day || a.start - b.start);
    return s.some((x, i) => i && s[i - 1].day === x.day && s[i - 1].end > x.start);
  };
  assert.equal(clash(parent), false, label + ' the parent is in one lesson at a time');
  for (const id in child) assert.equal(clash(child[id]), false, label + ' each child is in one place at a time');

  const left = week.blocks.filter((b) => !b.placed).reduce((n, b) => n + b.minutes, 0);
  assert.equal(week.leftOverMinutes, left);
  assert.equal(week.fits, left === 0);
  if (week.parent.over || week.children.some((c) => c.over)) assert.equal(week.fits, false, label + ' says so when it cannot fit');

  /* Repeats spread out: no day gets more than its share, unless a lock put it there. */
  const longest = (d) => {
    if (!input.rest) return d.end - d.start;
    const a = Math.min(d.end, Math.max(d.start, input.rest.start)), b = Math.min(d.end, Math.max(d.start, input.rest.start + input.rest.minutes));
    return Math.max(a - d.start, d.end - b);
  };
  const groups = {};
  week.blocks.forEach((b) => { (groups[b.id.replace(/\|\d+$/, '')] ||= []).push(b); });
  for (const key in groups) {
    const g = groups[key], days = input.days.filter((d) => longest(d) >= g[0].minutes).length;
    const share = days ? Math.ceil(g[0].times / days) : 0;
    for (const d of input.days) {
      const here = g.filter((b) => b.placed && b.day === d.day);
      const locked = here.filter((b) => b.locked).length;
      assert.ok(here.length <= Math.max(share, locked), `${label} ${key} is spread over the week`);
    }
  }
}

test('600 random families: every rule holds and the same input gives the same week', () => {
  let fits = 0;
  for (let seed = 1; seed <= 600; seed++) {
    const { input } = randomInput(seed);
    const week = W.build(input);
    assert.deepEqual(week.errors, []);
    checkRules(input, week, 'family ' + seed);
    if (week.fits) fits++;
    if (seed % 4 === 0) assert.deepEqual(W.build(JSON.parse(JSON.stringify(input))), week);
  }
  assert.ok(fits > 150 && fits < 550, 'the random families cover both weeks that fit and weeks that do not: ' + fits);
});

test('300 random families with locked blocks: locks are kept and every rule still holds', () => {
  let moved = 0;
  for (let seed = 1001; seed <= 1300; seed++) {
    const { input, r } = randomInput(seed);
    const locks = {}, first = W.build(input);
    for (let n = 0; n < 3; n++) {
      const b = pick(r, first.blocks), day = pick(r, input.days).day, starts = W.openStarts(input, locks, b.id, day);
      if (starts.length) { locks[b.id] = { day, start: pick(r, starts) }; moved++; }
    }
    const week = W.build(input, locks);
    checkRules(input, week, 'family ' + seed);
    assert.deepEqual(week.released, []);
    for (const id in locks) {
      const b = week.blocks.find((x) => x.id === id);
      assert.deepEqual({ day: b.day, start: b.start, locked: b.locked }, { ...locks[id], locked: true });
    }
    if (seed % 4 === 0) {
      const back = Object.fromEntries(Object.entries(locks).reverse());
      assert.deepEqual(W.build(input, back), week, 'the order of locking does not matter');
    }
  }
  assert.ok(moved > 500);
});

/* Weeks cut from a full timetable, so a fit is known to exist. */
function solvable(seed) {
  const r = stream(seed), kids = int(r, 1, 5);
  const children = Array.from({ length: kids }, (_, i) => ({ id: 'c' + i, name: '' }));
  const days = [0, 1, 2, 3, 4].map((day) => ({ day, start: 540, end: 540 + 240 }));
  const subjects = [];
  /* The same day pattern five times: parent goes round the children, the rest work alone. */
  const turns = Math.max(kids, 2), slot = Math.floor(240 / turns / 5) * 5;
  for (let t = 0; t < turns; t++) children.forEach((c, i) => {
    if (r() < 0.12) return;
    subjects.push({ id: `s${t}-${i}`, name: 'Work', who: [c.id], how: (i + t) % turns === 0 ? 'each' : 'own', times: pick(r, [3, 4, 5, 5]), minutes: Math.max(5, slot - (r() < 0.4 ? 5 : 0)) });
  });
  return { children, days, rest: null, subjects: subjects.slice(0, 12) };
}

test('150 tight weeks that are known to fit are filled', () => {
  const missed = [];
  for (let seed = 1; seed <= 150; seed++) {
    const input = solvable(seed);
    if (input.subjects.length && !W.build(input).fits) missed.push(seed);
  }
  assert.ok(missed.length <= 0, 'missed: ' + missed.join(', '));
});

const one = (over) => ({
  children: [{ id: 'a', name: 'Ana' }], days: [0, 1, 2, 3, 4].map((day) => ({ day, start: 540, end: 720 })), rest: null,
  subjects: [{ id: 'm', name: 'Math', who: ['a'], how: 'each', times: 5, minutes: 30 }], ...over
});

test('repeats land on spaced days', () => {
  for (const [times, want] of [[1, 1], [2, 2], [3, 3], [5, 5]]) {
    const week = W.build(one({ subjects: [{ id: 'm', name: 'Math', who: ['a'], how: 'each', times, minutes: 30 }] }));
    const days = week.blocks.map((b) => b.day).sort();
    assert.equal(new Set(days).size, want);
    if (times === 3) assert.deepEqual(days, [0, 2, 4]);
    if (times === 2) assert.ok(days[1] - days[0] >= 3);
  }
});

test('a one-hour week works', () => {
  const week = W.build(one({ days: [{ day: 5, start: 600, end: 660 }], subjects: [
    { id: 'm', name: 'Math', who: ['a'], how: 'each', times: 1, minutes: 30 }, { id: 'r', name: 'Reading', who: ['a'], how: 'own', times: 1, minutes: 30 }] }));
  assert.equal(week.fits, true);
});

test('a week that cannot fit is counted in minutes', () => {
  const week = W.build(one({ children: [{ id: 'a' }, { id: 'b' }], days: [{ day: 0, start: 540, end: 600 }],
    subjects: [{ id: 'm', name: 'Math', who: ['a', 'b'], how: 'each', times: 1, minutes: 45 }] }));
  assert.equal(week.fits, false);
  assert.deepEqual(week.parent, { need: 90, have: 60, over: 30 });
  assert.equal(week.leftOverMinutes, 45);
  assert.equal(week.children[0].over, 0);
  const own = W.build(one({ children: [{ id: 'a' }, { id: 'b' }], days: [{ day: 0, start: 540, end: 600 }],
    subjects: [{ id: 'm', name: 'Math', who: ['a', 'b'], how: 'own', times: 1, minutes: 45 }] }));
  assert.equal(own.fits, true, 'work on their own can overlap');
  const together = W.build(one({ children: [{ id: 'a' }, { id: 'b' }], days: [{ day: 0, start: 540, end: 600 }],
    subjects: [{ id: 'm', name: 'Math', who: ['a', 'b'], how: 'together', times: 1, minutes: 45 }] }));
  assert.equal(together.blocks.length, 1);
  assert.equal(together.fits, true);
});

test('a lesson longer than any open stretch is named', () => {
  const week = W.build(one({ days: [{ day: 0, start: 540, end: 660 }], rest: { start: 590, minutes: 20 },
    subjects: [{ id: 'm', name: 'Math', who: ['a'], how: 'each', times: 1, minutes: 60 }] }));
  assert.deepEqual(week.tooLong, ['m|a']);
  assert.equal(week.leftOverMinutes, 60);
});

test('locking a block where it stands changes nothing else', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const { input, r } = randomInput(seed), first = W.build(input), b = pick(r, first.blocks);
    if (!b.placed || !first.fits) continue;
    const week = W.build(input, { [b.id]: { day: b.day, start: b.start } });
    assert.deepEqual(week.blocks.map((x) => [x.day, x.start]), first.blocks.map((x) => [x.day, x.start]));
  }
});

test('a lock that no longer works is released and reported', () => {
  const week = W.build(one(), { 'm|a|0': { day: 6, start: 540 }, 'm|a|1': { day: 1, start: 700 } });
  assert.deepEqual(week.released, ['m|a|0', 'm|a|1']);
  assert.equal(week.fits, true);
});

test('bad input is refused in plain words', () => {
  const messages = (over) => W.build(one(over)).errors.map((e) => e.message).join(' ');
  assert.match(messages({ days: [] }), /at least one teaching day/);
  assert.match(messages({ days: [{ day: 0, start: 600, end: 540 }] }), /Monday has to finish after it starts/);
  assert.match(messages({ days: [{ day: 0, start: NaN, end: 540 }] }), /Monday needs a start/);
  assert.match(messages({ rest: { start: 720, minutes: 7 } }), /Break length/);
  assert.match(messages({ subjects: [{ id: 'm', name: ' ', who: [], how: 'each', times: 0, minutes: 33 }] }), /needs a name.*check who.*1 to 14.*5 to 240/);
});

test('removing children never leaves a subject nobody takes and no box to fix it', () => {
  const subjects = [{ who: ['a', 'b'] }, { who: ['a'] }, { who: ['a', 'b', 'c'] }];
  assert.deepEqual(W.whoAfter(subjects, [{ id: 'b' }, { id: 'c' }]), [['b'], [], ['b', 'c']]);
  assert.deepEqual(W.whoAfter([{ who: ['b'] }, { who: [] }, { who: ['b', 'c'] }], [{ id: 'c' }]), [['c'], ['c'], ['c']]);
});

test('nothing on the page sends or stores what a parent types', () => {
  const code = ['app.js', 'schedule.js'].map((f) => fs.readFileSync(path.join(folder, f), 'utf8')).join('\n');
  for (const word of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'innerHTML', 'Date.now', 'Math.random']) {
    assert.equal(code.includes(word), false, word);
  }
});
