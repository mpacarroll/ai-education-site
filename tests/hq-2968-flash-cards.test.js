'use strict';

// Checks for hq#2968: the flash card maker reads every line, and every back is behind its front.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const HERE = path.join(__dirname, '..', 'make', 'flash-cards');
const F = require(path.join(HERE, 'core.js'));
const page = fs.readFileSync(path.join(HERE, 'index.html'), 'utf8');
const script = fs.readFileSync(path.join(HERE, 'page.js'), 'utf8');

const one = (line, kind) => F.read(line, kind).rows[0];
const pair = (line, kind) => { const r = one(line, kind); return r.why ? null : [r.front, r.back]; };

/* Paper sizes in units of 1/96 inch, written out here and not taken from core.js. */
const PAPER = { letter: [8.5 * 96, 11 * 96], a4: [210 * 96 / 25.4, 297 * 96 / 25.4] };

/* A real sheet of paper. Look at the front, hold it up, and turn it over sideways, the way
   you turn a page in a book. through() says which spot on the front has a given spot of the
   back page behind it. A printer that flips on the long edge prints the back so it is the
   right way up after a sideways turn. One that flips on the short edge prints it so it is the
   right way up after a top over bottom turn, which is the same page turned half way round. */
function through([x, y], [w, h], flip) {
  if (flip === 'short') { x = w - x; y = h - y; }
  return [w - x, y];
}
const near = (a, b) => Math.abs(a - b) < 1e-6;
const corners = (c) => [[c.x, c.y], [c.x + c.w, c.y], [c.x, c.y + c.h], [c.x + c.w, c.y + c.h]];
function bounds(points) {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

for (const size of ['small', 'medium', 'large']) {
  for (const paper of ['letter', 'a4']) {
    for (const flip of ['long', 'short']) {
      test(`each back is behind its own front: ${size}, ${paper}, ${flip} edge, 1 to 150 cards`, () => {
        for (let count = 1; count <= 150; count++) {
          const pages = F.pages(count, size, paper, flip);
          assert.equal(pages.length % 2, 0);
          const seen = { front: [], back: [] };
          for (let n = 0; n < pages.length; n += 2) {
            const [front, back] = [pages[n], pages[n + 1]];
            assert.deepEqual([front.side, back.side, front.sheet, back.sheet], ['front', 'back', n / 2 + 1, n / 2 + 1]);
            assert.equal(front.cells.length, back.cells.length);
            const boxes = back.cells.map((c) => bounds(corners(c).map((p) => through(p, PAPER[paper], flip))));
            for (const f of front.cells) {
              const mine = bounds(corners(f));
              const behind = back.cells.filter((c, i) => boxes[i].every((v, k) => near(v, mine[k])));
              assert.deepEqual(behind.map((c) => c.card), [f.card], `${count} cards, card ${f.card}`);
              assert.equal(f.turn, 0);
              /* The words stand up after the sideways turn. */
              assert.equal((behind[0].turn + (flip === 'short' ? 180 : 0)) % 360, 0);
              /* Half an inch of clear paper all round, and no two cards overlap. */
              assert.ok(mine[0] >= 47.9 && mine[1] >= 47.9 && mine[2] <= PAPER[paper][0] - 47.9 && mine[3] <= PAPER[paper][1] - 47.9);
              for (const g of front.cells) if (g !== f) assert.ok(g.x >= f.x + f.w - 1e-6 || f.x >= g.x + g.w - 1e-6 || g.y >= f.y + f.h - 1e-6 || f.y >= g.y + g.h - 1e-6);
            }
            seen.front.push(...front.cells.map((c) => c.card));
            seen.back.push(...back.cells.map((c) => c.card));
          }
          const want = Array.from({ length: count }, (_, i) => i);
          for (const side of ['front', 'back']) assert.deepEqual(seen[side].sort((a, b) => a - b), want);
        }
      });
    }
    test(`a fold-over card folds onto itself: ${size}, ${paper}, 1 to 150 cards`, () => {
      for (let count = 1; count <= 150; count++) {
        const seen = [];
        for (const p of F.pages(count, size, paper, 'fold')) {
          const fronts = p.cells.filter((c) => c.side === 'front');
          assert.equal(p.cells.length, 2 * fronts.length);
          for (const f of fronts) {
            const b = p.cells.find((c) => c.side === 'back' && c.card === f.card);
            /* Fold the back over the line between them. It must cover the front exactly. */
            const line = f.x + f.w;
            const folded = bounds(corners(b).map(([x, y]) => [2 * line - x, y]));
            assert.ok(folded.every((v, k) => near(v, bounds(corners(f))[k])));
            assert.equal(f.turn + b.turn, 0);
            assert.ok(f.x >= 47.9 && b.x + b.w <= PAPER[paper][0] - 47.9 && f.y >= 47.9 && f.y + f.h <= PAPER[paper][1] - 47.9);
            seen.push(f.card);
          }
          for (const f of p.cells) for (const g of p.cells) if (g !== f) assert.ok(g.x >= f.x + f.w - 1e-6 || f.x >= g.x + g.w - 1e-6 || g.y >= f.y + f.h - 1e-6 || f.y >= g.y + g.h - 1e-6);
        }
        assert.deepEqual(seen, Array.from({ length: count }, (_, i) => i));
      }
    });
  }
}

test('the check above can fail: a wrong flip puts other cards behind', () => {
  const [front, back] = F.pages(10, 'medium', 'letter', 'long');
  const at = (c) => bounds(corners(c).map((p) => through(p, PAPER.letter, 'short')));
  const wrong = back.cells.find((c) => near(at(c)[0], front.cells[0].x) && near(at(c)[1], front.cells[0].y));
  assert.notEqual(wrong.card, 0);
});

test('the test sheet marks line up, and a wrong flip puts 1 behind 4', () => {
  for (const paper of ['letter', 'a4']) for (const flip of ['long', 'short']) {
    const other = flip === 'long' ? 'short' : 'long';
    const front = F.marks(paper, flip, 'front'), back = F.marks(paper, flip, 'back');
    const behind = (f, how) => back.filter((b) => bounds(corners(b).map((p) => through(p, PAPER[paper], how))).every((v, k) => near(v, bounds(corners(f))[k]))).map((b) => b.label);
    for (const f of front) assert.deepEqual(behind(f, flip), [f.label]);
    assert.deepEqual(behind(front[0], other), ['4']);
    assert.deepEqual(behind(front[3], other), ['1']);
  }
});

test('the kinds of divider', () => {
  for (const [line, want] of [
    ['aqua = water', ['aqua', 'water']],
    ['aqua\twater', ['aqua', 'water']],
    ['aqua,water', ['aqua', 'water']],
    ['aqua - water', ['aqua', 'water']],
    ['aqua \u2013 water', ['aqua', 'water']],
    ['terra = earth, land', ['terra', 'earth, land']],
    ['3 + 4 = 7', ['3 + 4', '7']],
    ['10 - 3 = 7', ['10 - 3', '7']],
    ['10 - 3, 7', ['10 - 3', '7']],
    ['10 - 3', ['10', '3']],
    ['7 \u00d7 8,56', ['7 \u00d7 8', '56']],
    ['\u00bd + \u00bc = \u00be', ['\u00bd + \u00bc', '\u00be']],
    ['Montgomery, Alabama - state capital', ['Montgomery, Alabama', 'state capital']],
    ['well-known, famous', ['well-known', 'famous']],
    ['"Paris, France","capital, city"', ['Paris, France', 'capital, city']],
    ['Paris,"a city, in France"', ['Paris', 'a city, in France']],
    ['"say ""hi""",greet', ['say "hi"', 'greet']],
    ['cat,"a = b - c"', ['cat', 'a = b - c']],
    ['5" = five inches', ['5"', 'five inches']],
    ['"one","two","three",,', ['one', 'two, three']],
    ['one\ttwo\t\tthree\t', ['one', 'two, three']],
    ['caf\u00e9 = \u5496\u5561', ['caf\u00e9', '\u5496\u5561']],
    ['\u05e9\u05dc\u05d5\u05dd = peace', ['\u05e9\u05dc\u05d5\u05dd', 'peace']],
    ['\u0645\u0627\u0621\u060c water', ['\u0645\u0627\u0621', 'water']],
    ['<b>x</b> = <img src=x onerror=alert(1)>', ['<b>x</b>', '<img src=x onerror=alert(1)>']],
  ]) assert.deepEqual(pair(line), want, line);
  assert.deepEqual(pair('a, b = c', 'comma'), ['a', 'b = c']);
  assert.deepEqual(pair('a = b - c', 'dash'), ['a = b', 'c']);
  assert.match(one('a = b = c').note, /split at the first/);
  assert.match(one('a\tb\tc').note, /3 columns/);
  assert.equal(one('a = b').note, '');
});

test('messy lists: a phone\'s curly quotes, a comma inside a number, and signs with = in them (hq#2973)', () => {
  for (const [line, want] of [
    ['\u201cParis, France\u201d,\u201ccapital city\u201d', ['Paris, France', 'capital city']],
    ['\u201eParis, France\u201c, \u201ecapital, city\u201c', ['Paris, France', 'capital, city']],
    ['Paris,\u201ca city, in France\u201d', ['Paris', 'a city, in France']],
    ['\u201cHi,\u201d she said = greeting', ['\u201cHi,\u201d she said', 'greeting']],
    ['1,000, one thousand', ['1,000', 'one thousand']],
    ['one thousand, 1,000', ['one thousand', '1,000']],
    ['1,234,567, a big number', ['1,234,567', 'a big number']],
    ['10,100', ['10', '100']],
    ['x >= 5, at least five', ['x >= 5', 'at least five']],
    ['x <= 5 = at most five', ['x <= 5', 'at most five']],
    ['aqua => water', ['aqua', 'water']],
    ['sol == sun', ['sol', 'sun']],
  ]) assert.deepEqual(pair(line), want, line);
  assert.equal(one('1,000, one thousand').note, '');
});

test('no line is dropped without a word', () => {
  const got = F.read('a = b\r\n\r\njust words\n= c\nd =\n=\n\u2028e,f');
  assert.deepEqual(got.rows.map((r) => [r.line, !!r.why]), [[1, false], [3, true], [4, true], [5, true], [6, true], [8, false]]);
  assert.equal(got.empty, 2);
  for (const r of got.rows) if (r.why) assert.match(r.why, /^(has|is) .*\.$/);
  assert.match(one('a = b', 'comma').why, /no comma/);
  const many = F.read(Array.from({ length: 160 }, (_, i) => `f${i} = b${i}`).join('\n'));
  assert.equal(many.rows.length, 160);
  assert.equal(many.rows.filter((r) => !r.why).length, F.MAX_CARDS);
  assert.ok(many.rows.slice(150).every((r) => /limit of 150/.test(r.why)));
  /* Any junk: each line that is not empty comes back once, with all its letters and digits. */
  const bits = ['a', '7', '"', '""', '\u201c', '\u201d', '>', ',', '=', ' - ', '\t', ' ', '\u05d0', '<', '&', '\\', "'"];
  let seed = 5;
  const next = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 20000; i++) {
    const line = Array.from({ length: 1 + next(12) }, () => bits[next(bits.length)]).join('');
    const rows = F.read(line).rows;
    assert.equal(rows.length, line.trim() ? 1 : 0, JSON.stringify(line));
    if (!rows.length) continue;
    const letters = (t) => t.replace(/[^a7\u05d0<&\\']/g, '');
    assert.equal(letters(rows[0].why ? rows[0].text : rows[0].front + rows[0].back), letters(line), JSON.stringify(line));
  }
});

test('a very long line does not hang the page', () => {
  const start = Date.now();
  F.read('"'.repeat(20000)); F.read('"a'.repeat(20000)); F.read('\u201c'.repeat(20000)); F.read(',\u201ca'.repeat(20000)); F.read('='.repeat(20000)); F.read('1,000'.repeat(20000)); F.read(' '.repeat(20000) + 'x'); F.read(',  '.repeat(20000));
  assert.ok(Date.now() - start < 3000);
});

test('times tables', () => {
  assert.equal(F.times([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 12).length, 144);
  assert.ok(144 <= F.MAX_CARDS);
  for (const c of F.times([7, 12], 12)) {
    const [a, b] = c.front.split(' \u00d7 ').map(Number);
    let sum = 0;
    for (let i = 0; i < b; i++) sum += a;
    assert.equal(c.back, String(sum));
  }
  for (const t of ['6', '9', '66', '68', '18', '81', '99']) assert.ok(F.underline(t), t);
  for (const t of ['8', '10', '11', '69', '56', '64', 'six', '6 \u00d7 9', '']) assert.ok(!F.underline(t), t);
});

test('typed text never becomes markup, and nothing is sent or stored', () => {
  assert.doesNotMatch(script, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\b/);
  assert.doesNotMatch(script, /fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|cookie|location\.(hash|search)/);
});

test('the page matches the sizes, and its links and ids are good', () => {
  for (const [size, words] of [['small', '1&frac34; by 2 inches (44 by 51 mm)'], ['medium', '3&frac12; by 2 inches (89 by 51 mm)'], ['large', '3&frac12; by 3&frac14; inches (89 by 83 mm)']]) {
    assert.ok(page.includes(words));
    const s = F.SIZES[size], mm = words.match(/\((\d+) by (\d+)/);
    assert.deepEqual([Math.round(s.w / 96 * 25.4), Math.round(s.h / 96 * 25.4)], [Number(mm[1]), Number(mm[2])]);
  }
  assert.ok(page.includes(`up to ${F.MAX_CARDS}`));
  for (const [, link] of page.matchAll(/(?:href|src)=["']([^"'#:]+)["'#]/g)) assert.ok(fs.existsSync(path.join(HERE, link)), link);
  const ids = [...page.matchAll(/\bid=["']([^"']+)["']/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, list] of page.matchAll(/(?:for|aria-labelledby|aria-describedby)=["']([^"']+)["']/g)) for (const id of list.split(' ')) assert.ok(ids.includes(id), id);
  for (const file of fs.readdirSync(HERE)) assert.doesNotMatch(fs.readFileSync(path.join(HERE, file), 'utf8'), /[\u2013\u2014]/, file);
});
