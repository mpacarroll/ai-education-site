/* Word search maker (hq#2892). Run: node --test tests/hq-2892-word-search.test.js
   The checker below reads only the finished grid. It cuts the grid into lines of text and
   searches those, and shares no code with the generator, which walks a letter tree. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const W = require('../make/word-search/core.js');

const HERE = path.join(__dirname, '..', 'make', 'word-search');
const RUDE = W.blockedWords();
const flip = (s) => [...s].reverse().join('');

/* Settings come from a fixed sequence, so a failure can be repeated. */
let state = 2892;
const roll = (n) => { state = (state * 48271) % 2147483647; return state % n; };
const pick = (list) => list[roll(list.length)];

/* Every row, column and diagonal as a string, with the cell under each letter. */
function linesOf(rows) {
  const n = rows.length;
  const groups = new Map();
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      for (const key of ['r' + r, 'c' + c, 'd' + (r - c), 'u' + (r + c)]) {
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push([r, c]);
      }
    }
  }
  return [...groups.values()].map((cells) => ({ cells, text: cells.map(([r, c]) => rows[r][c]).join('') }));
}
/* Each distinct run of cells that reads as the word, either way. */
function findAll(lines, word) {
  const hits = [];
  const ways = new Set([word, flip(word)]);
  for (const line of lines) {
    for (const w of ways) {
      for (let at = line.text.indexOf(w); at >= 0; at = line.text.indexOf(w, at + 1)) {
        hits.push(line.cells.slice(at, at + w.length).map((x) => x.join()));
      }
    }
  }
  return hits;
}

function check(p, options) {
  const label = JSON.stringify(options);
  const n = { small: 10, medium: 14, large: 18 }[options.size];
  if (!p.words.length) { assert.deepEqual(p.rows, [], label); return; }
  assert.equal(p.rows.length, n, label);
  for (const row of p.rows) assert.match(row, new RegExp('^[A-Z\u00d1]{' + n + '}$'), label);
  const lines = linesOf(p.rows);
  const runs = [];
  for (const w of p.words) {
    const hits = findAll(lines, w.letters);
    assert.equal(hits.length, 1, w.letters + ' is in the grid ' + hits.length + ' times. ' + label);
    // The answer page points at that place, reading the right way.
    const dr = Math.sign(w.endRow - w.row);
    const dc = Math.sign(w.endCol - w.col);
    const cells = [...w.letters].map((ch, k) => {
      assert.equal(p.rows[w.row - 1 + dr * k][w.col - 1 + dc * k], ch, label);
      return [w.row - 1 + dr * k, w.col - 1 + dc * k].join();
    });
    assert.deepEqual([...cells].sort(), [...hits[0]].sort(), label);
    assert.equal(cells[cells.length - 1], [w.endRow - 1, w.endCol - 1].join(), label);
    if (options.level === 'easy') assert.ok((dr === 0 && dc === 1) || (dr === 1 && dc === 0), label);
    const route = { '0,1': 'across', '1,0': 'down', '1,1': 'diagonal, down and right', '-1,1': 'diagonal, up and right', '0,-1': 'across, backward', '-1,0': 'up', '-1,-1': 'diagonal, up and left', '1,-1': 'diagonal, down and left' }[dr + ',' + dc];
    assert.equal(w.route, route, label);
    runs.push(new Set(cells));
  }
  const flat = lines.map((l) => ({ cells: l.cells, text: l.text.replaceAll('\u00d1', 'N') }));
  const all = flat.map((l) => l.text).join('|');
  for (const bad of RUDE) {
    if (!all.includes(bad) && !all.includes(flip(bad))) continue; // saves time only
    for (const hit of findAll(flat, bad)) {
      assert.ok(runs.some((run) => hit.every((x) => run.has(x))), 'a blocked word is in the grid. ' + label);
    }
  }
}

/* Lists made to cause trouble: few letters, words cut from other words, words turned around. */
function randomList() {
  const alphabet = pick(['AB', 'ABC', 'CATCHES', 'STOPING', 'AEIOUNRSTLD', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'ACDEIKNPRSTU', 'A\u00d1ONE']);
  const longest = pick([3, 5, 8, 12, 20]);
  const list = [];
  const total = 1 + roll(26);
  while (list.length < total) {
    let w = '';
    const mode = roll(6);
    const base = list.length ? pick(list) : '';
    if (mode === 0 && base.length > 2) { const at = roll(base.length - 1); w = base.slice(at, at + 2 + roll(base.length)); }
    else if (mode === 1 && base) w = flip(base);
    else if (mode === 2 && base) w = pick([...alphabet]) + base;
    else for (let k = 1 + roll(longest); k > 0; k--) w += pick([...alphabet]);
    list.push(w);
  }
  return list;
}
/* The same letters as a person might type them. */
const ACCENTS = { A: '\u00e1', E: '\u00e9', I: '\u00ef', O: '\u00f6', U: '\u00fc', C: '\u00e7' };
function dress(w) {
  let out = '';
  [...w].forEach((ch, i) => {
    let c = roll(2) ? ch : ch.toLowerCase();
    if (ACCENTS[ch] && roll(12) === 0) c = ACCENTS[ch];
    out += (i && roll(15) === 0 ? pick(['-', '\'', '\u2019']) : '') + c;
  });
  if (w.length > 5 && roll(6) === 0) out = out.slice(0, 3) + ' ' + out.slice(3);
  return out;
}

test('6,000 random lists: each word once, no blocked word, and every word accounted for', () => {
  const seen = { words: 0, inside: 0 };
  for (let i = 0; i < 6000; i++) {
    const list = randomList();
    const options = { text: list.map(dress).join(pick(['\n', ', ', ';', '\r\n'])), size: pick(['small', 'medium', 'large']), level: pick(['easy', 'hard']), number: 1 + roll(9999) };
    const p = W.build(options);
    const label = JSON.stringify(options);
    check(p, options);
    const n = { small: 10, medium: 14, large: 18 }[options.size];
    const kept = p.words.map((w) => w.letters);
    assert.equal(p.words.length + p.out.length, list.length, label);
    assert.equal(new Set(kept).size, kept.length, label);
    assert.ok(kept.length <= 20, label);
    for (const w of kept) assert.ok(list.includes(w), label);
    // Each reason is true.
    const whys = {};
    for (const o of p.out) {
      (whys[o.why] = whys[o.why] || []).push(o);
      seen[o.why] = (seen[o.why] || 0) + 1;
      assert.ok(W.reason(o, options.size).length > 10);
    }
    const plain = (t) => t.normalize('NFD').replace(/n\u0303/gi, '\u00d1').replace(/[\u0300-\u036f '\u2019-]/g, '').toUpperCase();
    const allowed = new Set(['single', 'repeat', 'long', 'extra', 'backward', 'twice', 'room']);
    for (const why of Object.keys(whys)) assert.ok(allowed.has(why), why + label);
    assert.equal((whys.single || []).length, list.filter((w) => w.length === 1).length, label);
    for (const o of whys.long || []) assert.ok(plain(o.text).length > n, label);
    for (const w of new Set(list)) if (w.length > n) assert.ok(!kept.includes(w), label);
    for (const o of whys.backward || []) {
      assert.equal(options.level, 'easy', label);
      const host = plain(o.other);
      assert.ok(kept.includes(host) && host.includes(flip(plain(o.text))) && !host.includes(plain(o.text)), label);
    }
    for (const o of whys.twice || []) {
      const w = plain(o.text);
      for (const host of [o.other, o.other2]) assert.ok(kept.includes(plain(host)) && (plain(host).includes(w) || plain(host).includes(flip(w))), label);
    }
    seen.words += kept.length;
    seen.inside += p.words.filter((w) => w.inside).length;
  }
  for (const k of ['inside', 'single', 'repeat', 'long', 'extra', 'backward', 'twice']) assert.ok(seen[k] > 100, k + ' came up ' + seen[k]);
});

const SPELLING = ('because believe different friend enough thought through though together another important question answer ' +
  'beautiful favorite Wednesday February library probably surprise school people water would could should their there where ' +
  'were which while white write right night light bright flight knight know known knew new now how who what when then than ' +
  'was saw no on not top stop pot spot post is it in at an to of as class grass pass assess title canal peacock shuttle analyze ' +
  'cat catch cattle rain train brain drain paint chain').split(' ');

test('2,000 spelling lists: medium and large grids almost always hold every word', () => {
  let asked = 0;
  let noRoom = 0;
  for (let i = 0; i < 2000; i++) {
    const words = Array.from({ length: 20 }, () => pick(SPELLING));
    const options = { text: words.join('\n'), size: pick(['medium', 'large']), level: pick(['easy', 'hard']), number: 1 + roll(9999) };
    const p = W.build(options);
    check(p, options);
    asked += 20;
    noRoom += p.out.filter((o) => o.why === 'room').length;
  }
  assert.ok(noRoom < asked / 1000, noRoom + ' of ' + asked + ' had no room');
});

test('500 lists too big for the small grid: what fits is right, and the rest is named', () => {
  let noRoom = 0;
  for (let i = 0; i < 500; i++) {
    const list = new Set();
    while (list.size < 20) {
      let w = pick([...list, '']).slice(0, roll(6));
      while (w.length < 4 + roll(7)) w += pick([...'ETAOINSRHLDCUMFPGWYBVK']);
      list.add(w);
    }
    const options = { text: [...list].join('\n'), size: 'small', level: pick(['easy', 'hard']), number: 1 + roll(9999) };
    const p = W.build(options);
    check(p, options);
    assert.ok(p.words.length >= 5, JSON.stringify(options));
    assert.deepEqual([...p.words, ...p.out].map((w) => w.text).sort(), [...list].sort());
    noRoom += p.out.filter((o) => o.why === 'room').length;
  }
  assert.ok(noRoom > 500, noRoom + ' had no room');
});

test('the checker itself catches a second copy, a backward copy and a diagonal copy', () => {
  const blank = Array.from({ length: 10 }, () => 'XQXQXQXQXQ');
  const put = (rows, r, text) => rows.map((x, i) => (i === r ? text + x.slice(text.length) : x));
  assert.equal(findAll(linesOf(put(blank, 0, 'CAT')), 'CAT').length, 1);
  assert.equal(findAll(linesOf(put(put(blank, 0, 'CAT'), 4, 'TAC')), 'CAT').length, 2);
  const slant = blank.map((x, i) => (i < 3 ? x.slice(0, i) + 'CAT'[i] + x.slice(i + 1) : x));
  assert.equal(findAll(linesOf(slant), 'CAT').length, 1);
  assert.equal(findAll(linesOf(put(blank, 0, 'LEVEL')), 'LEVEL').length, 1);
});

test('the same words, settings and number give the same puzzle in any order; a new number does not', () => {
  const o = { text: 'snail, paint, chain, braid', size: 'medium', level: 'hard', number: 41 };
  const a = W.build(o).rows.join('');
  assert.equal(W.build(o).rows.join(''), a);
  assert.equal(W.build({ ...o, text: 'BRAID\nchain\nPaint\nsnail' }).rows.join(''), a);
  const others = new Set();
  for (let n = 1; n <= 200; n++) others.add(W.build({ ...o, number: n }).rows.join(''));
  assert.equal(others.size, 200);
  // Pinned, so a change that would alter puzzles people already printed is seen.
  assert.equal(W.build(o).rows[0], 'MLLIANSDRNAMEL');
});

test('a word inside another shares its place, or is named with the reason', () => {
  const go = (text, level) => W.build({ text, size: 'medium', level, number: 5 });
  const outs = (p) => p.out.map((o) => o.text + ' ' + o.why);
  let p = go('cat, catch', 'easy');
  assert.deepEqual(p.words.map((w) => [w.text, w.inside]), [['cat', 'catch'], ['catch', '']]);
  assert.deepEqual(outs(go('cat, catch, cattle', 'hard')), ['cat twice']);
  assert.deepEqual(outs(go('an, banana', 'hard')), ['an twice']);
  assert.deepEqual(outs(go('was, saw', 'easy')), ['was backward']);
  assert.equal(W.reason(go('was, saw', 'easy').out[0], 'medium'), 'is "saw" spelled backward, and the easy puzzle has no backward words. Pick hard to keep both.');
  assert.match(W.reason(go('catch, tac', 'easy').out[0], 'medium'), /^reads backward inside "catch", and/);
  p = go('was, saw', 'hard');
  assert.equal(p.words.length, 2);
  assert.deepEqual(outs(p), []);
  assert.equal(go('eve, level', 'easy').words.length, 2);
});

test('typed words: accents, marks, two words, lists pasted with numbers', () => {
  const letters = (text) => W.readList(text, 'large').words.map((w) => w.text + '=' + w.letters);
  assert.deepEqual(letters('caf\u00e9\ncafe\u0301s\npi\u00f1ata\nstra\u00dfe\n\u0153uvre'), ['caf\u00e9=CAFE', 'cafe\u0301s=CAFES', 'pi\u00f1ata=PI\u00d1ATA', 'stra\u00dfe=STRASSE', '\u0153uvre=OEUVRE']);
  assert.deepEqual(letters('well-known, don\u2019t, ice   cream, "yes"'), ['well-known=WELLKNOWN', 'don\u2019t=DONT', 'ice cream=ICECREAM', '"yes"=YES']);
  assert.deepEqual(letters('1. cat\n2) dog\n- fish\n\u2022 bird\n\n  '), ['cat=CAT', 'dog=DOG', 'fish=FISH', 'bird=BIRD']);
  const whys = (text) => W.readList(text, 'small').out.map((o) => o.why);
  assert.deepEqual(whys('3rd, c++, \u043a\u043e\u0442, \ud83d\ude00, ..., a, red blue green pink, Cat, cat, supercalifragilistic'),
    ['symbols', 'symbols', 'symbols', 'symbols', 'letters', 'single', 'phrase', 'repeat', 'long']);
  assert.deepEqual(W.build({ text: '', size: 'small', level: 'easy', number: 1 }), { n: 10, rows: [], words: [], out: [] });
  assert.equal(W.build({ text: 'x'.repeat(5000), size: 'large', level: 'easy', number: 1 }).out[0].why, 'long');
});

test('spelling words typed on one line are not joined without a word (hq#2949)', () => {
  const said = (text) => W.together(W.build({ text, size: 'medium', level: 'easy', number: 5 }).words);
  assert.match(said('cat dog fish\nsnail'), /^In the grid as one word: cat dog fish is CATDOGFISH\. If you meant separate words, put a comma/);
  assert.match(said('ice cream'), /ice cream is ICECREAM/);
  assert.equal(said("cat, dog, don't, well-known"), '');
  assert.match(fs.readFileSync(path.join(HERE, 'page.js'), 'utf8'), /W\.together\(p\.words\)/);
});

test('the blocked list is long enough to matter and is not readable in any page file', () => {
  assert.ok(RUDE.length > 100);
  for (const w of RUDE) assert.match(w, /^[A-Z]{3,}$/);
  const tokens = new Set(fs.readdirSync(HERE).map((f) => fs.readFileSync(path.join(HERE, f), 'utf8')).join(' ').toUpperCase().match(/[A-Z]+/g));
  assert.equal(RUDE.filter((w) => tokens.has(w)).length, 0);
});

test('what the page says about the printable matches its own page, and links and ids exist', () => {
  const page = fs.readFileSync(path.join(HERE, 'index.html'), 'utf8');
  const shop = fs.readFileSync(path.join(HERE, '../../printables/word-study-practice-pages.html'), 'utf8');
  assert.ok(page.includes('weekly word lists, a word sort, dictation, a personal word collection and a review check. You choose the words. A 10-page US Letter PDF, $7.00 on Etsy.'));
  for (const said of ['<p>Weekly word lists, a word study sheet, a word sort, dictation, a personal word collection, a review check and a term review. You choose the words.</p>', 'A 10-page PDF', 'US Letter PDF', '>$7.00<', 'Buy on Etsy']) assert.ok(shop.includes(said), said);
  assert.equal(page.split('word-study-practice-pages').length, 2);
  for (const [, link] of page.matchAll(/(?:href|src)=["']([^"'#:]+)["'#]/g)) assert.ok(fs.existsSync(path.join(HERE, link)), link);
  const ids = [...page.matchAll(/\bid=["']([^"']+)["']/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, list] of page.matchAll(/(?:for|aria-labelledby|aria-describedby)=["']([^"']+)["']/g)) for (const id of list.split(' ')) assert.ok(ids.includes(id), id);
});
