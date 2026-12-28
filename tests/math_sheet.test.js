/* Math sheet maker (hq#2823). Run: node --test tests/math_sheet.test.js
   tests/test_math_sheet.py runs it too. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const M = require('../make/math-sheet/core.js');

/* Settings come from a fixed sequence, so a failure can be repeated. */
let state = 2823;
const roll = (n) => { state = (state * 48271) % 2147483647; return state % n; };
const pair = (lo, hi) => { const a = lo + roll(hi - lo + 1); const b = lo + roll(hi - lo + 1); return a < b ? [a, b] : [b, a]; };

function randomSettings() {
  const s = M.defaults();
  s.ops = M.OPS.filter(() => roll(2));
  if (!s.ops.length) s.ops = [M.OPS[roll(4)]];
  const top = [9, 20, 60, 130][roll(4)];
  for (const op of M.OPS) {
    for (const side of ['a', 'b']) {
      const [lo, hi] = M.LIMITS[op][side];
      s[op][side] = pair(lo, Math.min(hi, top));
    }
  }
  if (roll(2)) s.mul.facts = [...Array(13).keys()].filter(() => roll(4) === 0);
  if (roll(2)) s.div.facts = [...Array(13).keys()].filter((f) => f && roll(4) === 0);
  s.sub.negatives = !!roll(2);
  s.div.remainders = !!roll(2);
  s.count = 20 + roll(41);
  s.stacked = !!roll(2);
  s.large = !!roll(2);
  return s;
}
const inside = (n, [lo, hi]) => n >= lo && n <= hi;
/* The same problem written the other way around is the same problem. */
const sameAs = (p) => p.op + ':' + (p.op === 'add' || p.op === 'mul' ? [p.a, p.b].sort((x, y) => x - y) : [p.a, p.b]).join(',');

test('6,000 random sheets: every answer, range and repeat rule holds', () => {
  let sheets = 0;
  let problems = 0;
  let withRepeats = 0;
  while (sheets < 6000) {
    const s = randomSettings();
    if (M.validate(s).length) continue;
    sheets++;
    const { problems: list, poolSize } = M.build(s, roll(M.SEEDS));
    assert.equal(list.length, s.count);
    const label = JSON.stringify(s);
    for (const p of list) {
      problems++;
      assert.ok(s.ops.includes(p.op), label);
      const o = s[p.op];
      const facts = p.op === 'mul' || p.op === 'div' ? o.facts : [];
      if (p.op === 'add') assert.ok(p.answer - p.a === p.b && p.answer - p.b === p.a, label);
      if (p.op === 'sub') assert.ok(p.answer + p.b === p.a, label);
      if (p.op === 'mul') {
        let total = 0; // checked by adding up, not by the same operator
        for (let i = 0; i < p.a; i++) total += p.b;
        assert.equal(p.answer, total, label);
      }
      if (p.op === 'div') {
        assert.ok(p.b > 0 && p.remainder >= 0 && p.remainder < p.b, label);
        assert.equal(p.answer * p.b + p.remainder, p.a, label);
        assert.ok(inside(p.answer, o.b), label);
        assert.ok(facts.length ? facts.includes(p.b) : inside(p.b, o.a), label);
        if (!o.remainders) assert.equal(p.remainder, 0, label);
      } else {
        assert.equal(p.remainder, 0);
        const inOrder = (facts.length ? facts.includes(p.a) : inside(p.a, o.a)) && inside(p.b, o.b);
        const turned = facts.length > 0 && facts.includes(p.b) && inside(p.a, o.b);
        assert.ok(inOrder || turned, label + JSON.stringify(p));
      }
      if (p.op === 'sub' && !o.negatives) assert.ok(p.answer >= 0, label);
      const shown = M.answerText(p);
      assert.equal(shown, (p.answer < 0 ? '\u2212' : '') + Math.abs(p.answer) + (p.remainder ? ' R ' + p.remainder : ''));
    }
    const firstPass = list.slice(0, Math.min(s.count, poolSize)).map(sameAs);
    assert.equal(new Set(firstPass).size, firstPass.length, 'early repeat ' + label);
    if (s.count > poolSize) {
      withRepeats++;
      assert.equal(new Set(list.map(sameAs)).size, poolSize, label);
      if (poolSize > 1) for (let i = 1; i < list.length; i++) assert.notEqual(sameAs(list[i]), sameAs(list[i - 1]), label);
    }
  }
  assert.ok(problems > 200000 && withRepeats > 50, `${problems} problems, ${withRepeats} sheets with repeats`);
});

test('the pool is exactly every problem the settings allow', () => {
  for (let i = 0; i < 400; i++) {
    const s = randomSettings();
    if (M.validate(s).length) continue;
    for (const op of s.ops) {
      const o = s[op];
      const facts = op === 'mul' || op === 'div' ? o.facts : [];
      const firsts = facts.length ? facts : Array.from({ length: o.a[1] - o.a[0] + 1 }, (_, k) => o.a[0] + k);
      const want = new Set();
      for (const a of firsts) for (let b = o.b[0]; b <= o.b[1]; b++) {
        if (op === 'sub' && b > a && !o.negatives) continue;
        if (op === 'div') {
          for (let r = 0; r < (o.remainders ? a : 1); r++) want.add(sameAs({ op, a: a * b + r, b: a }));
        } else want.add(sameAs({ op, a, b }));
      }
      const got = M.pool(op, s).map((c) => sameAs({ op, a: Math.floor(c / 10000), b: c % 10000 }));
      assert.equal(got.length, want.size);
      assert.deepEqual(new Set(got), want);
    }
  }
});

test('a sheet code brings back the same sheet and settings', () => {
  for (let i = 0; i < 4000; i++) {
    const s = randomSettings();
    if (M.validate(s).length) continue;
    const seed = roll(M.SEEDS);
    const code = M.encode(s, seed);
    const back = M.decode(code.toLowerCase().replace(/-/g, i % 2 ? ' ' : '').replace(/0/g, 'o').replace(/1/g, 'l'));
    assert.ok(back, code);
    assert.equal(back.seed, seed);
    assert.deepEqual(M.build(back.settings, back.seed), M.build(s, seed));
    for (const k of ['ops', 'count', 'stacked', 'large']) assert.deepEqual(back.settings[k], s[k]);
    assert.equal(M.title(back.settings), M.title(s));
  }
});

test('one wrong or swapped character never opens a different sheet', () => {
  const s = M.defaults();
  s.ops = ['mul', 'div'];
  const code = M.encode(s, 777777).replace(/-/g, '');
  for (let i = 0; i < code.length; i++) {
    for (const c of '0123456789ABCDEFGHJKMNPQRSTVWXYZ') {
      if (c !== code[i]) assert.equal(M.decode(code.slice(0, i) + c + code.slice(i + 1)), null);
    }
    if (i && code[i] !== code[i - 1]) {
      assert.equal(M.decode(code.slice(0, i - 1) + code[i] + code[i - 1] + code.slice(i + 1)), null);
    }
  }
  for (const bad of ['', 'hello', '7777-7777-7777', code + '0', code.slice(1), '\u{1F600}'.repeat(9), 'U'.repeat(20)]) {
    assert.equal(M.decode(bad), null, bad);
  }
});

test('a code printed today keeps making the same sheet', () => {
  const s = M.defaults();
  s.mul.facts = [7, 8];
  const code = M.encode(s, 2823);
  assert.equal(code, '4M0R-0E2G-05GE-F7');
  const { problems } = M.build(M.decode(code).settings, 2823);
  assert.equal(problems.map((p) => `${p.a}x${p.b}=${p.answer}`).join(' '), [
    '6x8=48 7x5=35 11x7=77 7x8=56 12x7=84 7x7=49 6x7=42 3x8=24 11x8=88 7x3=21',
    '7x10=70 2x7=14 1x7=7 12x8=96 8x1=8 7x9=63 9x8=72 8x8=64 8x4=32 8x10=80',
    '2x8=16 7x4=28 5x8=40 2x7=14 8x3=24 7x7=49 8x8=64 7x11=77 5x7=35 7x12=84',
  ].join(' '));
});

test('mixed sheets share problems evenly while they last', () => {
  const s = M.defaults();
  s.ops = [...M.OPS];
  s.count = 40;
  const tally = {};
  for (const p of M.build(s, 5).problems) tally[p.op] = (tally[p.op] || 0) + 1;
  assert.deepEqual(tally, { add: 10, sub: 10, mul: 10, div: 10 });
  s.ops = ['add', 'mul'];
  s.add = { a: [1, 1], b: [1, 3] };
  const list = M.build(s, 9).problems;
  assert.equal(list.filter((p) => p.op === 'add').length, 3);
});

test('settings that cannot work are refused in plain words', () => {
  const messages = (change) => { const s = M.defaults(); s.ops = [...M.OPS]; change(s); return M.validate(s).map((e) => e.message).join(' '); };
  assert.equal(messages(() => {}), '');
  assert.match(messages((s) => { s.ops = []; }), /at least one/);
  for (const n of [19, 61, 20.5, NaN]) assert.match(messages((s) => { s.count = n; }), /20 to 60/);
  assert.match(messages((s) => { s.add.a = [9, 3]; }), /bigger/);
  assert.match(messages((s) => { s.add.b = [0, 1000]; }), /0 to 999/);
  assert.match(messages((s) => { s.div.a = [0, 5]; }), /1 to 99/);
  assert.match(messages((s) => { s.div.facts = [0, 5]; }), /1 to 12/);
  assert.match(messages((s) => { s.sub = { a: [0, 5], b: [6, 9], negatives: false }; }), /below zero/);
  assert.equal(messages((s) => { s.sub = { a: [0, 5], b: [6, 9], negatives: true }; }), '');
  assert.equal(messages((s) => { s.mul.facts = [7]; s.mul.a = [NaN, NaN]; }), '');
});

test('page layouts never pass the space left on the paper', () => {
  for (let count = 20; count <= 60; count++) for (const stacked of [false, true]) for (const large of [false, true]) {
    const s = { ...M.defaults(), count, stacked, large };
    const plan = M.layout(s);
    for (const part of [plan.problems, plan.key]) {
      const groups = M.pages([...Array(count).keys()], part.perPage);
      assert.deepEqual(groups.flat(), [...Array(count).keys()]);
      for (const g of groups) assert.ok(Math.ceil(g.length / part.cols) * part.row <= 790, JSON.stringify({ count, stacked, large }));
    }
  }
});
