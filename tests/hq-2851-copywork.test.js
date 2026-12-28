'use strict';
// Copywork sheet maker (hq#2851). Run: node --test tests/hq-2851-copywork.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const dir = path.join(__dirname, '..', 'make', 'copywork');
const core = require(path.join(dir, 'core.js'));
const passages = require(path.join(dir, 'passages.js'));

// About the real average letter width, at font size 1.
const measure = (t) => t.length * 0.5;
const make = (o) => core.layout(Object.assign({ kind: 'text', text: 'The cat sat.', size: 'medium',
  mode: 'tracecopy', left: false, name: true, paper: 'letter', measure }, o));
const cells = (r) => r.pages.flat().flatMap((x) => x.cells);
const words = (r) => cells(r).map((c) => c.text).filter(Boolean).join(' ');

test('every word survives wrapping, whole and in order, inside the line', () => {
  for (const p of passages) for (const size of Object.keys(core.SIZES)) for (const paper of ['letter', 'a4']) {
    const r = make({ text: p.text, size, paper });
    assert.equal(r.error, '');
    assert.equal(words(r), core.toLines(p.text).join(' '));
    for (const c of cells(r)) {
      assert.ok(c.x + r.inset + measure(c.text) * r.em <= c.x + c.w);
      assert.ok(c.x >= r.margin && c.x + c.w <= r.paper.w - r.margin + 1e-9);
    }
  }
});

test('the three lines match the letter heights and rows stay on the paper', () => {
  for (const size of Object.keys(core.SIZES)) for (const paper of ['letter', 'a4']) for (const kind of ['text', 'spelling']) {
    const r = make({ size, paper, kind, text: 'cat\ndog\nfish\nbird\nfrog\nhen\ncow' });
    for (const page of r.pages) for (const row of page) {
      assert.ok(Math.abs(row.base - row.top - core.SIZES[size]) < 1e-9);
      assert.ok(Math.abs(row.base - row.mid - 0.5 * r.em) < 1e-9);
      assert.ok(Math.abs(row.base - row.top - 0.919 * r.em) < 1e-9);
      assert.ok(row.base + 0.44 * r.em < r.paper.h - 11);
    }
  }
});

test('a line and the blank line under it are never split across pages', () => {
  const r = make({ text: passages.find((p) => p.id === 'meadow').text, mode: 'copy' });
  assert.ok(r.pages.length > 1);
  for (const page of r.pages) page.forEach((row, i) => {
    if (row.cells[0].text) assert.equal(page[i + 1].cells[0].text, '');
  });
});

test('modes: trace is gray, copy is dark, after gives at least as many blank lines', () => {
  const tones = (mode) => new Set(cells(make({ mode })).filter((c) => c.text).map((c) => c.tone));
  assert.deepEqual([...tones('trace')], ['trace']);
  assert.deepEqual([...tones('copy')], ['model']);
  const c = cells(make({ mode: 'after', text: passages.find((p) => p.id === 'mole').text }));
  const n = c.filter((x) => x.text).length;
  assert.ok(c.slice(0, n).every((x) => x.text));
  assert.ok(c.length - n >= n);
});

test('spelling: trace, copy, cover; a left hand gets the word on the right', () => {
  const right = make({ kind: 'spelling', text: 'cat, dog\nice cream', size: 'small' });
  const row = right.pages[0][0].cells;
  assert.deepEqual(row.map((c) => c.label), ['1 Trace', '2 Copy', '3 Cover and write']);
  assert.ok(row[0].x < row[1].x && row[1].x < row[2].x);
  assert.equal(words(right), 'cat dog ice cream');
  const left = make({ kind: 'spelling', text: 'cat', size: 'small', left: true }).pages[0][0].cells;
  assert.ok(left[0].x > left[1].x && left[1].x > left[2].x);
  const two = make({ kind: 'spelling', text: 'neighborhood', size: 'medium', left: true }).pages[0];
  assert.equal(two.length, 2);
  assert.ok(two[0].cells[0].x > two[0].cells[1].x);
});

test('a long word shrinks the sheet or is refused, never cut', () => {
  const r = make({ text: 'a ' + 'b'.repeat(24), size: 'large' });
  assert.equal(r.shrunk, true);
  assert.ok(words(r).includes('b'.repeat(24)));
  assert.match(make({ text: 'b'.repeat(90) }).error, /too long for one line/);
});

test('empty text gives blank lines, and huge text gives a plain error', () => {
  for (const kind of ['text', 'spelling']) {
    const r = make({ text: ' \n ', kind });
    assert.equal(r.empty, true);
    assert.equal(r.pages.length, 1);
    assert.ok(r.pages[0].length > 5);
  }
  assert.match(make({ text: 'word '.repeat(900), size: 'large' }).error, /limit is 20/);
  assert.match(make({ text: 'x '.repeat(3000) }).error, /5000 characters/);
});

test('accents are joined up, and letters outside the font are reported', () => {
  assert.deepEqual(core.toLines('Cafe\u0301\r\n\r\n  two   words '), ['Caf\u00e9', 'two words']);
  assert.deepEqual(core.missing('\u00c9\u00f1\u00fc\u00e7\u0141 \u201cok\u201d'), []);
  assert.deepEqual(core.missing('a\u0416\u{1F600}'), ['\u0416', '\u{1F600}']);
});

test('passages have full credits, plain punctuation, and fit the font', () => {
  assert.equal(passages.length, 28);
  assert.equal(new Set(passages.map((p) => p.id)).size, 28);
  for (const p of passages) {
    assert.ok(p.title && p.author && p.work && p.ebook > 0 && [1, 2, 3].includes(p.level), p.id);
    assert.ok(p.year > 1800 && p.year < 1931, p.id);
    assert.doesNotMatch(p.text, /--|[_\u2013\u2014\u2018-\u201d]| {2}/, p.id);
    assert.deepEqual(core.missing(p.text), []);
  }
  assert.ok(fs.readFileSync(path.join(dir, 'index.html'), 'utf8').includes('All 28 are'));
});

test('nothing typed is sent or stored, and the font license ships', () => {
  const code = ['core.js', 'page.js', 'passages.js'].map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  assert.doesNotMatch(code, /\bfetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|document\.cookie|WebSocket/);
  assert.match(fs.readFileSync(path.join(dir, 'fonts', 'OFL.txt'), 'utf8'), /SIL OPEN FONT LICENSE Version 1\.1/);
});
