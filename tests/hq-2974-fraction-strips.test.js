'use strict';

// Checks for hq#2974: strips and number lines have equal parts, matching wholes and true labels.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const zlib = require('node:zlib');

const ROOT = path.join(__dirname, '..');
const HERE = path.join(ROOT, 'make', 'fraction-strips');
const F = require(path.join(HERE, 'core.js'));
const page = fs.readFileSync(path.join(HERE, 'index.html'), 'utf8');
const script = fs.readFileSync(path.join(HERE, 'page.js'), 'utf8');

/* Paper sizes in units of 1/96 inch, written out here and not taken from core.js. */
const PAPER = { letter: [8.5 * 96, 11 * 96], a4: [210 * 96 / 25.4, 297 * 96 / 25.4] };
const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const line = (o) => F.plan({ start: '0', end: '2', step: '1/4', labels: 'all', style: 'simple', every: '2', ...o });
const words = (o) => { const p = line(o); assert.equal(p.why, undefined, p.why); return p.marks.map((m) => F.plain(m.words)); };

/* Every set of upright lines on one row, left to right. */
function rows(items) {
  const got = new Map();
  for (const t of items) if (t.line && t.x1 === t.x2) { if (!got.has(t.y1)) got.set(t.y1, []); got.get(t.y1).push(t.x1); }
  return [...got.values()];
}
function inside(items, paper) {
  for (const t of items) for (const [x, y] of t.line ? [[t.x1, t.y1], [t.x2, t.y2]] : [[t.x, t.y]]) {
    assert.ok(x >= 36 && x <= PAPER[paper][0] - 36 && y >= 36 && y <= PAPER[paper][1] - 36, JSON.stringify(t));
  }
}

test('every strip is one whole long, in equal parts, whatever strips are picked', () => {
  for (const paper of ['letter', 'a4']) for (let set = 1; set < 4096; set++) {
    const parts = ALL.filter((d) => set & (1 << (d - 1)));
    const items = F.strips(parts, set % 2 === 0, paper), got = rows(items), left = (PAPER[paper][0] - 720) / 2;
    assert.equal(got.length, parts.length);
    got.forEach((xs, r) => {
      assert.equal(xs.length, parts[r] + 1);
      xs.forEach((x, i) => near((x - left) * parts[r], i * 720));
      assert.equal(xs[0], got[0][0]);
      assert.equal(xs[parts[r]], got[0].at(-1));
    });
    inside(items, paper);
  }
});

test('labels on strips: one for each part, in its middle, or none', () => {
  for (const d of ALL) {
    const items = F.strips([d], true, 'letter');
    const tops = items.filter((t) => t.text === (d === 1 ? '1 whole' : '1') && t.size > 13), low = items.filter((t) => t.text === String(d) && t.size > 13);
    assert.equal(tops.length, d);
    if (d > 1) assert.equal(low.length, d);
    tops.forEach((t, i) => near(t.x, 48 + 720 * (2 * i + 1) / (2 * d)));
    assert.equal(F.strips([d], false, 'letter').filter((t) => t.text).length, 1);
  }
});

test('number lines: equal steps, true labels, all lines the same', () => {
  for (let steps = 1; steps <= 100; steps++) for (const d of [1, 3, 7, 12, 500]) {
    const made = line({ start: `-${steps}/${2 * d}`, end: `${steps}/${2 * d}`, step: `1/${d}`, labels: 'none' });
    assert.equal(made.why, undefined, made.why);
    assert.equal(made.steps, steps);
    made.marks.forEach((m, i) => {
      near(m.x * steps, i * 640);
      const w = m.words, n = (w.minus ? -1 : 1) * (Number(w.whole || 0) + (w.top ? w.top / w.bottom : 0));
      near(n, (2 * i - steps) / (2 * d));
    });
  }
  const made = line({});
  for (const paper of ['letter', 'a4']) for (let count = 1; count <= 8; count++) {
    const items = F.lines(made, count, paper), got = rows(items);
    assert.equal(got.length, count);
    for (const xs of got) assert.deepEqual(xs, got[0]);
    inside(items, paper);
    /* Nothing on one line reaches down into the next. */
    const each = items.length / count, ys = (list) => list.flatMap((t) => (t.line ? [t.y1, t.y2] : [t.y - t.size, t.y]));
    for (let r = 1; r < count; r++) assert.ok(Math.max(...ys(items.slice((r - 1) * each, r * each))) + 12 < Math.min(...ys(items.slice(r * each, (r + 1) * each))));
  }
});

test('how numbers are written', () => {
  assert.deepEqual(words({}), ['0', '1/4', '1/2', '3/4', '1', '1 1/4', '1 1/2', '1 3/4', '2']);
  assert.deepEqual(words({ style: 'same', end: '1 1/2' }), ['0', '1/4', '2/4', '3/4', '1', '1 1/4', '1 2/4']);
  assert.deepEqual(words({ style: 'over', end: '1 1/2' }), ['0', '1/4', '2/4', '3/4', '4/4', '5/4', '6/4']);
  assert.deepEqual(words({ start: '-1', end: '1', step: '1/3' }), ['-1', '-2/3', '-1/3', '0', '1/3', '2/3', '1']);
  /* Adding 0.1 again and again in a browser gives 0.30000000000000004 and 0.7999999999999999. */
  assert.deepEqual(words({ end: '1', step: '.1' }), ['0', '0.1', '0.2', '0.3', '0.4', '0.5', '0.6', '0.7', '0.8', '0.9', '1']);
  assert.deepEqual(words({ start: '-0.05', end: '0.05', step: '0.025' }), ['-0.05', '-0.025', '0', '0.025', '0.05']);
  assert.deepEqual(words({ start: '\u22123', end: '3', step: '3' }), ['-3', '0', '3']);
  assert.deepEqual(words({ start: '0.5', end: '1', step: '1/4' }), ['1/2', '3/4', '1']);
  assert.equal(words({ start: '-10', end: '10', step: '1' }).length, 21);
  const shown = (o) => line(o).marks.filter((m) => m.shown).map((m) => F.plain(m.words));
  assert.deepEqual(shown({ end: '100', step: '1', labels: 'some', every: '25' }), ['0', '25', '50', '75', '100']);
  assert.deepEqual(shown({ labels: 'ends' }), ['0', '2']);
  assert.equal(line({ labels: 'ends' }).marks.filter((m) => m.blank).length, 7);
  assert.deepEqual(shown({ labels: 'none' }), []);
});

test('the printed end numbers never reach the first and last blanks', () => {
  for (const [start, end, step] of [['1000', '2000', '50'], ['-100', '0', '5'], ['100 1/12', '101 3/4', '1/12'], ['10 3/10', '16 3/10', '3/10'], ['0', '2', '1/4'], ['-100000', '100000', '20000']]) {
    const made = line({ start, end, step, labels: 'ends' });
    assert.equal(made.why, undefined, made.why);
    const gap = F.AXIS / made.steps;
    for (const m of [made.marks[0], made.marks[made.steps]]) assert.ok(F.wide(m.words, made.size) / 2 + 12 < gap, `${start} to ${end}`);
  }
  const far = line({ start: '99999 1/12', end: '100000', step: '1/12', labels: 'ends' });
  assert.equal(far.why, undefined, far.why);
  assert.equal(line({ labels: 'ends' }).size, 22, 'a line with room keeps its large numbers');
  assert.match(line({ start: '1000 1/12', end: '1001 3/4', step: '1/12', labels: 'ends' }).why, /no room to write under 21 marks\. For blanks, use 1\d steps or fewer/);
});

test('numbers we read, and ones we do not', () => {
  for (const [text, n, d] of [['5', 5, 1], [' -3 ', -3, 1], ['+2', 2, 1], ['.5', 1, 2], ['0.250', 1, 4], ['6/8', 3, 4], ['-1 1/2', -3, 2], ['1,000', 1000, 1], ['3 / 4', 3, 4], ['100000', 100000, 1], ['-0', 0, 1], ['1.000000', 1, 1]]) {
    const r = F.number(text);
    assert.deepEqual([r.n, r.d], [n, d], text);
    assert.ok(!Object.is(r.n, -0));
  }
  for (const text of ['', ' ', 'cat', '1e5', '1/0', '1/', '--3', '1..2', '0.1234', '100001', '1 3/2', '1/1001', '1,00', 'Infinity', '9'.repeat(24), '1/2/3']) assert.match(F.number(text).why || '', /\.$/, text);
});

test('a line that cannot be drawn is refused, with a way out', () => {
  for (const [o, at, why] of [
    [{ step: '0' }, 'step', /step is zero/],
    [{ step: '-1' }, 'step', /below zero/],
    [{ end: '-1' }, 'end', /smaller than the start/],
    [{ end: '0' }, 'end', /same number/],
    [{ end: '5', step: '2' }, 'end', /do not land on 5\. End at 4 or 6/],
    [{ end: '1', step: '3' }, 'end', /bigger than the whole line\. End at 3/],
    [{ end: '101', step: '1', labels: 'none' }, 'step', /101 steps, too many to read/],
    [{ end: '100000', step: '0.001' }, 'step', /100,000,000 steps/],
    [{ end: '100', step: '1' }, 'step', /run into each other.*every \d+th mark/],
    [{ end: '30', step: '1', labels: 'ends' }, 'step', /no room to write.*20 steps/],
    [{ labels: 'some', every: '1' }, 'every', /2 or more/],
    [{ labels: 'some', every: 'x' }, 'every', /2 or more/],
    [{ labels: 'some', every: '9' }, 'every', /only 8 steps/],
    [{ start: 'x' }, 'start', /^The start is not a number/],
  ]) {
    const p = line(o);
    assert.equal(p.at, at, JSON.stringify(o));
    assert.match(p.why, why);
  }
  /* The way out works: the mark count it names is one that fits. */
  for (const o of [{ end: '100', step: '1' }, { start: '-20', end: '20', step: '1' }, { end: '5', step: '1/12' }, { start: '1000', end: '1050', step: '1' }]) {
    const every = /every (\d+)/.exec(line(o).why)[1];
    assert.equal(line({ ...o, labels: 'some', every }).why, undefined);
    if (every > 2) assert.ok(line({ ...o, labels: 'some', every: String(every - 1) }).why);
  }
});

test('typed text never becomes markup, and nothing is sent or stored', () => {
  assert.doesNotMatch(script, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\b/);
  assert.doesNotMatch(script, /fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|cookie|location\.(hash|search)/);
});

test('the page says what the code does, and its links and ids are good', () => {
  assert.equal(F.WHOLE / 96, 7.5);
  assert.ok(page.includes('7.5 inches (19.05 cm)') && page.includes(`up to ${F.MAX_STEPS} steps`));
  for (const [, link] of page.matchAll(/(?:href|src)=["']([^"'#:]+)["'#]/g)) assert.ok(fs.existsSync(path.join(HERE, link)), link);
  const ids = [...page.matchAll(/\bid=["']([^"']+)["']/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, list] of page.matchAll(/(?:for|aria-labelledby|aria-describedby)=["']([^"']+)["']/g)) for (const id of list.split(' ')) assert.ok(ids.includes(id), id);
  for (const [, id] of script.matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.includes(id), id);
  for (const file of fs.readdirSync(HERE)) assert.doesNotMatch(fs.readFileSync(path.join(HERE, file), 'utf8'), /[\u2013\u2014]/, file);
});

/* The rest prints with a real browser and measures the PDF. It is skipped where Playwright is
   not installed: NODE_PATH=$(npm root -g) node --test tests/hq-2974-fraction-strips.test.js */
let chromium = null;
try { ({ chromium } = require('playwright')); } catch { /* skipped below */ }

/* Upright lines in a PDF, in points, as {x, y} of the middle. Reads only what a line needs. */
function upright(pdf) {
  const out = [], raw = pdf.toString('latin1');
  let at = 0;
  while ((at = raw.indexOf('stream', at)) >= 0) {
    if (raw.slice(at - 3, at) === 'end') { at += 6; continue; }
    const from = at + 6 + (raw[at + 6] === '\r' ? 2 : 1), to = raw.indexOf('endstream', from);
    at = to + 9;
    let text;
    try { text = zlib.inflateSync(pdf.subarray(from, to)).toString('latin1'); } catch { continue; }
    if (!/\sre\s|\sl\s/.test(text) || !/\scm\s/.test(text)) continue;
    let m = [1, 0, 0, 1, 0, 0], num = [], last = null;
    const stack = [], put = ([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
    for (const w of text.split(/\s+/)) {
      if (/^-?[\d.]+$/.test(w)) { num.push(Number(w)); continue; }
      if (w === 'q') stack.push(m);
      else if (w === 'Q') m = stack.pop();
      else if (w === 'cm') { const [a, b, c, d, e, f] = num; m = [a * m[0] + b * m[2], a * m[1] + b * m[3], c * m[0] + d * m[2], c * m[1] + d * m[3], e * m[0] + f * m[2] + m[4], e * m[1] + f * m[3] + m[5]]; }
      else if (w === 'm') last = put(num);
      else if (w === 'l' && last) {
        const p = put(num);
        if (Math.abs(p[0] - last[0]) < 1e-3 && Math.abs(p[1] - last[1]) > 5) out.push({ x: p[0], y: (p[1] + last[1]) / 2 });
        last = p;
      }
      num = [];
    }
  }
  return out;
}

test('real PDFs: equal parts, and one whole matches across strips', { skip: !chromium && 'Playwright is not installed' }, async () => {
  const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2' };
  const server = http.createServer((ask, answer) => {
    const file = path.join(ROOT, ask.url.endsWith('/') ? ask.url + 'index.html' : ask.url);
    fs.readFile(file, (bad, body) => { answer.writeHead(bad ? 404 : 200, { 'content-type': types[path.extname(file)] || 'text/plain' }); answer.end(body); });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const browser = await chromium.launch();
  try {
    const tab = await browser.newPage();
    await tab.route((url) => url.hostname !== '127.0.0.1', (r) => r.abort());
    await tab.goto(`http://127.0.0.1:${server.address().port}/make/fraction-strips/`);
    const print = async (paper) => {
      await tab.check(`[name=paper][value=${paper}]`);
      const pdf = await tab.pdf({ preferCSSPageSize: true });
      assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length, 1, 'one page');
      const got = new Map();
      for (const l of upright(pdf)) { const y = Math.round(l.y); got.set(y, [...(got.get(y) || []), l.x]); }
      return [...got.values()].map((xs) => xs.sort((a, b) => a - b));
    };
    /* A hundredth of a point is about 4 thousandths of a millimeter. */
    const even = (xs, parts, inches) => {
      assert.equal(xs.length, parts + 1);
      assert.ok(Math.abs(xs[parts] - xs[0] - inches * 72) < 0.02, `${xs[parts] - xs[0]} points long`);
      xs.forEach((x, i) => assert.ok(Math.abs(x - xs[0] - i * (xs[parts] - xs[0]) / parts) < 0.01, `part ${i} of ${parts}`));
    };
    await tab.click('#fs-all');
    for (const words of ['labeled', 'blank']) for (const paper of ['letter', 'a4']) {
      await tab.check(`[name=words][value=${words}]`);
      const got = (await print(paper)).sort((a, b) => a.length - b.length);
      assert.equal(got.length, 12);
      got.forEach((xs, i) => { even(xs, i + 1, 7.5); assert.ok(Math.abs(xs[0] - got[0][0]) < 0.01); });
    }
    await tab.check('[name=make][value=lines]');
    for (const [start, end, step, labels, steps] of [['0', '1', '1/7', 'all', 7], ['-10', '10', '1', 'all', 20], ['0', '1', '0.1', 'ends', 10], ['0', '100', '1', 'none', 100]]) {
      for (const [id, v] of [['start', start], ['end', end], ['step', step]]) await tab.fill(`#fs-${id}`, v);
      await tab.check(`[name=labels][value=${labels}]`);
      for (const paper of ['a4', 'letter']) {
        const got = await print(paper);
        assert.equal(got.length, 5);
        got.forEach((xs) => even(xs, steps, 640 / 96));
      }
    }
  } finally { await browser.close(); server.close(); }
});
