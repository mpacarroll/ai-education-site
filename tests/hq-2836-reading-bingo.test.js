// Reading bingo at make/reading-bingo/ (hq#2836). Run: node --test tests/hq-2836-reading-bingo.test.js
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const dir = path.join(__dirname, '..', 'make', 'reading-bingo');
const data = require(path.join(dir, 'prompts.js'));
const B = require(path.join(dir, 'core.js'));

const bands = Object.keys(data.bands), themes = Object.keys(data.themes);
const all = (b) => ['any', 'W', 'N', 'H'].flatMap((k) => data.bands[b][k]);
const each = (fn) => bands.forEach((band) => themes.forEach((theme) => fn(band, theme)));
const card = (band, theme, number = 48213) => ({ band, theme, number });
const state = (over) => ({ band: 'E', theme: 'W', number: 48213, title: '', count: 1, everywhere: false, edits: {}, ...over });

test('every band has at least 45 different prompts that fit a square', () => {
  for (const b of bands) {
    const list = all(b);
    assert.ok(list.length >= 45, b);
    assert.equal(new Set(list.map(B.same)).size, list.length, `${b} repeats a prompt`);
    for (const t of list) {
      assert.ok(t.length <= B.MAX_TEXT, t);
      assert.equal(t, B.tidy(t));
      assert.doesNotMatch(t, /[!\u2013\u2014\u2018-\u201d]/, t);
      assert.doesNotMatch(t, /\b(buy|purchase|yard|backyard|brother|sister|sibling|mom|dad|mother|father|parents|church|bible|christmas)\b/i, t);
    }
  }
});

test('the prompt list has not changed without a new version', () => {
  const sum = crypto.createHash('sha256').update(JSON.stringify([bands, bands.map((b) => [data.bands[b].size, data.bands[b].any, data.bands[b].W, data.bands[b].N, data.bands[b].H])])).digest('hex').slice(0, 16);
  assert.deepEqual([data.VERSION, sum], [1, '5f1c48839fb1d115'], 'Raise VERSION in prompts.js, then update this line. Old codes would open different cards.');
});

test('a code always opens the same card', () => {
  each((b, t) => assert.deepEqual(B.deal(card(b, t)), B.deal(card(b, t))));
  assert.deepEqual(B.deal(card('P', 'N', 10000)).slice(0, 3), ['Read a favorite book two days in a row','Guess what happens next before the page turns','Find the moon in a book, then look for it tonight']);
});

test('cards have the right size, theme share, free square and no repeats', () => {
  each((b, t) => {
    const size = b === 'P' ? 16 : 25, own = new Set(t === 'A' ? [] : data.bands[b][t]);
    for (let n = 10000; n < 10300; n++) {
      const s = B.deal(card(b, t, n));
      assert.equal(s.length, size);
      assert.equal(new Set(s.map(B.same)).size, size);
      if (size === 25) assert.match(s[12], /^Free square/);
      else assert.ok(!s.some((x) => /^Free square/.test(x)));
      if (t !== 'A') assert.equal(s.filter((x) => own.has(x)).length, size === 16 ? 8 : 12);
      else assert.ok(!s.some((x) => data.bands[b].W.includes(x)), 'a winter square on an any time card');
    }
  });
});

test('thirty cards are thirty different cards, even as sets of squares in any order', () => {
  each((b, t) => {
    for (const n of [10000, 48213, 99990]) {
      const set = B.cardSet(card(b, t, n), {}, 30, false);
      assert.equal(set.length, 30);
      assert.equal(new Set(set.map((c) => c.code)).size, 30);
      assert.equal(new Set(set.map((c) => c.squares.join('|'))).size, 30);
      assert.equal(new Set(set.map((c) => [...c.squares].sort().join('|'))).size, 30);
      set.forEach((c) => assert.deepEqual(c.squares, B.deal(B.readCode(c.code))));
    }
  });
});

test('written squares go on every card once, and swapped ones do not', () => {
  const swap = B.unused(state(), B.deal(state()))[0];
  const edits = { 0: 'Bring a book to share', 3: swap, 24: 'Read to the baby' };
  for (const c of B.cardSet(state(), edits, 30, true)) {
    assert.equal(c.squares.filter((x) => x === 'Bring a book to share').length, 1);
    assert.equal(c.squares.filter((x) => x === 'Read to the baby').length, 1);
    assert.match(c.squares[12], /^Free/);
    assert.equal(new Set(c.squares.map(B.same)).size, 25);
  }
  const set = B.cardSet(state(), edits, 3, true);
  assert.deepEqual(set.map((c) => c.changed), [3, 2, 2]);
  assert.deepEqual(B.cardSet(state(), edits, 3, false).map((c) => c.changed), [3, 0, 0]);
});

test('text brings back the card, title, set and changes', () => {
  const s = state({ title: 'Co-op: January', count: 12, everywhere: true, edits: { 0: 'Read: "Heidi", ch. 1', 24: 'Read to the baby' } });
  const text = B.toText(s);
  assert.equal(text, 'EW1-48213\nTitle: Co-op: January\nCards: 12\nMy squares on every card: yes\nA1: Read: "Heidi", ch. 1\nE5: Read to the baby');
  assert.deepEqual(B.readText(text), s);
  assert.deepEqual(B.readText(' ew1 48213\r\n\r\n a1:  Read   a map '), state({ edits: { 0: 'Read a map' } }));
});

test('text that cannot be right is refused with a plain reason', () => {
  const two = B.deal(state())[1];
  for (const [text, why] of [
    ['', /Paste/], ['hello', /not a card code/], ['XW1-48213', /not a card code/], ['EW1-00012', /not a card code/],
    ['EW9-48213', /different version/], ['EW1-48213\nC3: x', /could not read/], ['EW1-48213\nF1: x', /could not read/],
    ['PW1-48213\nE1: x', /could not read/], ['EW1-48213\nCards: 31', /could not read/], ['EW1-48213\nconstructor: x', /could not read/],
    [`EW1-48213\nA1: ${two}`, /already on this card/], [`EW1-48213\nA1: ${'a'.repeat(71)}`, /71 characters/],
    [`EW1-48213\nTitle: ${'a'.repeat(41)}`, /too long/],
  ]) assert.match(B.readText(text).error || '', why, text);
});

test('a square must be filled, short and different', () => {
  const s = B.deal(state());
  assert.match(B.checkText(s, 0, ' \u200b '), /Type something/);
  assert.match(B.checkText(s, 0, s[5].toUpperCase() + '.'), /already/);
  assert.equal(B.checkText(s, 0, s[0]), '');
  assert.equal(B.checkText(s, 0, '\u8aad\u66f8'), '');
  const free = B.unused(state(), s);
  assert.ok(free.length > 5 && free.every((t) => !s.includes(t)));
});

test('prompts quoted on the page are really in the lists', () => {
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  const part = html.slice(html.indexOf('What is on the cards'), html.indexOf('For a co-op'));
  const quotes = [...part.matchAll(/"([A-Z][^"]+)\."/g)].map((m) => m[1]);
  assert.equal(quotes.length, 8);
  quotes.forEach((q, i) => assert.ok(all(bands[Math.floor(i / 2)]).includes(q), q));
});
