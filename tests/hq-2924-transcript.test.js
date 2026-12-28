/* The sums, the saved file and the promises on make/transcript/ (hq#2924).
   Run: node --test tests/hq-2924-transcript.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const folder = path.join(__dirname, '..', 'make', 'transcript');
const T = require(path.join(folder, 'core.js'));
const read = (f) => fs.readFileSync(path.join(folder, f), 'utf8');

function made(rows, over) {
  const s = T.blank();
  s.student.name = 'Test Student';
  s.years = [{ label: '9th grade', span: '', courses: rows.map(([credit, grade, kind, subject], i) => ({ title: 'Course ' + i, subject: subject || 'Math', credit: String(credit), grade: String(grade), kind: kind || 'regular' })) }];
  return Object.assign(s, over);
}
const gpa = (s) => { const t = T.work(s).totals; return [t.gpa, t.gpaWeighted]; };

test('a small transcript worked out by hand', () => {
  /* 1 x 4.0 + 1 x 3.3 + 0.5 x 3.0 = 8.8 over 2.5 credits is 3.52.
     Honors adds 1 x 0.5 and AP adds 0.5 x 1.0, so 9.8 over 2.5 is 3.92. */
  const w = T.work(made([[1, 'A'], [1, 'B+', 'honors'], [0.5, 'B', 'ap'], [0.5, 'P'], [1, 'IP', 'ap'], [1, 'NP']]));
  assert.deepEqual([w.totals.gpa, w.totals.gpaWeighted], ['3.52', '3.92']);
  assert.equal(T.show(w.totals.plain, 5), '8.8');
  assert.equal(w.totals.counted, 2500);
  assert.equal(w.totals.earned, 3000);
  assert.equal(w.totals.progress, 1000);
  assert.deepEqual(w.problems, []);
});

test('ties round up, where ordinary decimals go wrong', () => {
  /* 3.665 and 1.005 are stored a hair low as decimals, so toFixed would drop them. */
  assert.equal((1.005).toFixed(2), '1.00');
  const half = (a, b, s) => { s = made([[1, 'A'], [1, 'B']]); s.scale.points.A = a; s.scale.points['A+'] = a; s.scale.points['A-'] = b; s.scale.points['B+'] = b; s.scale.points.B = b; for (const l of ['B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-']) s.scale.points[l] = '0'; return gpa(s)[0]; };
  assert.equal(half('3.67', '3.66'), '3.67');
  assert.equal(half('1.01', '1.00'), '1.01');
  assert.equal(half('2.68', '2.67'), '2.68');
  assert.equal(half('4', '3.99'), '4.00');
  assert.equal(T.average(3665, 10), '3.67');
  assert.equal(T.average(36649, 100), '3.66');
  assert.equal(T.average(0, 10), '0.00');
  assert.equal(T.average(0, 0), null);
});

test('thousands of random transcripts match an independent calculation', () => {
  /* The check uses exact fractions in BigInt and reads the scale a different way. */
  let seed = 2924;
  const rand = (n) => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return Math.floor(((t ^ (t >>> 14)) >>> 0) / 4294967296 * n); };
  const frac = (s) => { const [a, b = ''] = s.split('.'); return [BigInt(a + b), 10n ** BigInt(b.length)]; };
  const plus = ([a, b], [c, d]) => [a * d + c * b, b * d];
  const times = ([a, b], [c, d]) => [a * c, b * d];
  const round = ([a, b], [c, d]) => { /* (a/b) / (c/d), to hundredths, half up */
    const top = a * d * 100n, low = b * c, q = top / low, up = (top % low) * 2n >= low ? 1n : 0n, n = String(q + up).padStart(3, '0');
    return n.slice(0, -2) + '.' + n.slice(-2);
  };
  const points = { 'A+': '4.0', A: '4', 'A-': '3.7', 'B+': '3.3', B: '3', 'B-': '2.7', 'C+': '2.3', C: '2', 'C-': '1.7', 'D+': '1.3', D: '1', 'D-': '0.7', F: '0' };
  const thirds = { ...points, 'A-': '3.67', 'B+': '3.33', 'B-': '2.67', 'C+': '2.33', 'C-': '1.67', 'D+': '1.33', 'D-': '0.67' };
  const lows = [[97, 'A+'], [93, 'A'], [90, 'A-'], [87, 'B+'], [83, 'B'], [80, 'B-'], [77, 'C+'], [73, 'C'], [70, 'C-'], [67, 'D+'], [63, 'D'], [60, 'D-'], [-1, 'F']];
  const kinds = ['regular', 'honors', 'ap', 'dual'], sizes = ['1', '0.5', '.25', '0.333', '1.5', '2', '0.125', '10'];
  let ties = 0;
  for (let n = 0; n < 6000; n++) {
    const pm = rand(3) > 0, table = rand(2) ? points : thirds, extra = { regular: '0', honors: ['0.5', '0.25', '1'][rand(3)], ap: ['1', '0.75'][rand(2)], dual: ['1', '0'][rand(2)] };
    const rows = [], total = { c: [0n, 1n], p: [0n, 1n], w: [0n, 1n], e: [0n, 1n], ip: [0n, 1n] };
    const short = n % 2; /* Half are short with whole and half credits, where ties are common. */
    for (let i = 1 + rand(short ? 6 : 45); i > 0; i--) {
      const credit = sizes[rand(short ? 2 : sizes.length)], kind = kinds[rand(4)], roll = rand(20), c = frac(credit);
      let grade, letter = null;
      if (roll === 0) { grade = 'IP'; total.ip = plus(total.ip, c); }
      else if (roll === 1) { grade = 'P'; total.e = plus(total.e, c); }
      else if (roll === 2) grade = 'NP';
      else if (roll < 9) {
        const cents = 1000 + rand(9001); grade = String(cents / 100);
        letter = pm ? lows.find(([low]) => cents >= low * 100)[1] : ['A', 'B', 'C', 'D', 'F'][[9000, 8000, 7000, 6000, 0].findIndex((low) => cents >= low)];
      } else { letter = Object.keys(points)[rand(13)]; grade = letter; if (!pm) letter = letter[0]; }
      if (letter) {
        const p = frac(table[letter]);
        total.c = plus(total.c, c); total.p = plus(total.p, times(c, p));
        total.w = plus(total.w, times(c, letter === 'F' ? p : plus(p, frac(extra[kind]))));
        if (letter !== 'F') total.e = plus(total.e, c);
      }
      rows.push([credit, grade, kind, ['Math', ' math', 'Science', 'Arts'][rand(4)]]);
    }
    const s = made(rows);
    s.scale.plusMinus = pm;
    for (const l of T.LETTERS) s.scale.points[l] = table[l];
    Object.assign(s.scale.extra, { honors: extra.honors, ap: extra.ap, dual: extra.dual });
    /* Spread over years, and grouped either way: the total must not care. */
    const all = s.years[0].courses;
    s.years = [{ label: '9', span: '', courses: all.filter((_, i) => i % 2) }, { label: '10', span: '', courses: all.filter((_, i) => !(i % 2)) }];
    s.group = rand(2) ? 'year' : 'subject';
    const w = T.work(s), t = w.totals;
    assert.deepEqual(w.problems, []);
    if (total.c[0] === 0n) { assert.equal(t.gpa, null); continue; }
    assert.equal(t.gpa, round(total.p, total.c), JSON.stringify(rows));
    assert.equal(t.gpaWeighted, round(total.w, total.c), JSON.stringify(rows));
    if (total.p[0] * total.c[1] * 1000n % (total.p[1] * total.c[0]) === 0n && (total.p[0] * total.c[1] * 1000n / (total.p[1] * total.c[0])) % 10n === 5n) ties++;
    for (const [mine, theirs] of [[t.counted, total.c], [t.earned, total.e], [t.progress, total.ip]]) assert.equal(BigInt(mine) * theirs[1], theirs[0] * 1000n);
    assert.equal(w.subjects.reduce((a, x) => a + x.earned, 0), t.earned);
    assert.equal(w.groups.reduce((a, x) => a + x.totals.earned, 0), t.earned);
    assert.ok(w.subjects.length <= 3);
  }
  assert.ok(ties > 50, 'the random set should hold real ties, and held ' + ties);
});

test('percents become letters by the lowest percent, with no rounding first', () => {
  const scale = T.readScale(T.startingScale()), plain = T.readScale({ ...T.startingScale(), plusMinus: false });
  const letter = (g, s) => { const c = T.readCourse({ title: 'x', subject: '', credit: '1', grade: g, kind: 'regular' }, s || scale); return c.letter; };
  assert.deepEqual(['100', '97', '96.99', '93%', '92.99 %', '90', '89.99', '60', '59.99', '10'].map((g) => letter(g)), ['A+', 'A+', 'A', 'A', 'A-', 'A-', 'B+', 'D-', 'F', 'F']);
  assert.deepEqual(['90', '89.99', '60', '59'].map((g) => letter(g, plain)), ['A', 'B', 'D', 'F']);
  const s = made([[1, 89]]); s.scale.cut['A-'] = '89';
  assert.equal(gpa(s)[0], '3.70');
});

test('plus and minus can be turned off, and F gets no extra weight', () => {
  const s = made([[1, 'A-'], [1, 'B+']]);
  assert.equal(gpa(s)[0], '3.50');
  const t = made([[1, 'A-'], [1, 'B-']]); t.scale.plusMinus = false;
  assert.equal(gpa(t)[0], '3.50');
  assert.deepEqual(gpa(made([[1, 'F', 'ap'], [1, 'A']])), ['2.00', '2.00']);
});

test('grades are read the way people type them', () => {
  const kind = (g) => { const r = T.readGrade(g); return r.letter || r.kind; };
  assert.deepEqual([' b+ ', 'B +', 'a\u2212', 'A minus', 'c plus', 'f', 'pass', 'np', 'In progress', '88.5%'].map(kind), ['B+', 'B+', 'A-', 'A-', 'C+', 'F', 'pass', 'nopass', 'progress', 'percent']);
  for (const g of ['', 'E', 'F+', '4.0', '3.67', '0', '101', '1000', '88,5', '88.555', '-5', 'A++', '<b>A</b>', '1e2', 'constructor', '__proto__']) assert.equal(kind(g), 'bad', g);
  assert.match(T.readGrade('3.7').message, /grade points/);
});

test('a half-finished row is named, not quietly dropped or counted', () => {
  const s = made([[1, 'A'], ['', 'B'], ['1', ''], ['abc', 'A'], ['0', 'A'], ['21', 'A']]);
  s.years[0].courses.push(T.blankCourse());
  const w = T.work(s);
  assert.equal(w.totals.gpa, '4.00');
  assert.equal(w.left, 5);
  assert.deepEqual(w.problems.map((p) => [p.course, p.field]), [[1, 'credit'], [2, 'grade'], [3, 'credit'], [4, 'credit'], [5, 'credit']]);
  s.years[0].label = ' ';
  assert.match(T.work(s).problems.at(-1).message, /Year 1 needs a name/);
});

test('a scale that makes no sense stops the averages and says why', () => {
  const bad = (change) => { const s = made([[1, 'A']]); change(s.scale); const w = T.work(s); assert.equal(w.ok, false); assert.equal(w.totals.gpa, null); return w.problems[0].message; };
  assert.match(bad((c) => { c.points.B = '3.5'; }), /B is worth more points than B\+/);
  assert.match(bad((c) => { c.cut.B = '90'; }), /must be below the one for B\+/);
  assert.match(bad((c) => { c.points.A = 'x'; }), /from 0 to 5/);
  assert.match(bad((c) => { c.extra.ap = '9'; }), /Extra weight for AP/);
});

test('the math shown is cut, not rounded, and says when it ends exactly', () => {
  assert.deepEqual(T.longhand(3665, 10), { text: '3.665', exact: true });
  assert.deepEqual(T.longhand(1100, 3), { text: '3.66666', exact: false });
  assert.deepEqual(T.longhand(4000, 10), { text: '4.00', exact: true });
  assert.equal(T.show(50, 3), '0.05');
});

test('a saved file opens to the same transcript', () => {
  const s = T.example();
  s.group = 'subject'; s.scale.plusMinus = false; s.scale.extra.ap = '0.75'; s.years[0].courses[0].title = '<img src=x onerror=alert(1)> & "caf\u00e9"'; s.years[1].courses[0].credit = 'half';
  assert.deepEqual(T.fromFile(T.toFile(s)).state, s);
  assert.deepEqual(T.fromFile('\ufeff' + T.toFile(s)).state, s);
  assert.equal(T.fileName(s), 'ana-example-transcript.json');
  s.student.name = '../../\u00c9lo\u00efse: "x"';
  assert.equal(T.fileName(s), 'eloise-x-transcript.json');
  s.student.name = '';
  assert.equal(T.fileName(s), 'transcript.json');
});

test('the fullest transcript the page allows still fits in a file it will open', () => {
  const s = T.blank(), wide = '\u6f22';
  for (const k of Object.keys(T.STUDENT)) s.student[k] = wide.repeat(T.STUDENT[k]);
  s.years = Array.from({ length: T.LIMITS.years }, () => ({ label: 'x'.repeat(T.YEAR.label), span: 'x'.repeat(T.YEAR.span), courses: [] }));
  for (let i = 0; i < T.LIMITS.courses; i++) s.years[i % 12].courses.push({ title: wide.repeat(T.COURSE.title), subject: wide.repeat(T.COURSE.subject), credit: '1', grade: 'A', kind: 'dual' });
  assert.ok(Buffer.byteLength(T.toFile(s)) < T.LIMITS.bytes);
  assert.deepEqual(T.fromFile(T.toFile(s)).state, s);
});

test('a file that is not ours, or was tampered with, is refused in plain words', () => {
  const good = () => JSON.parse(T.toFile(T.example()));
  const files = ['', 'hello', '[]', 'null', '7', '{}', '{"file":"other"}', 'x'.repeat(T.LIMITS.bytes + 1)];
  const spoil = [
    (d) => { d.version = 2; }, (d) => { d.transcript = null; }, (d) => { d.transcript = []; }, (d) => { d.transcript.group = 'toString'; },
    (d) => { d.transcript.student.name = { toString: 1 }; }, (d) => { delete d.transcript.student.birth; }, (d) => { d.transcript.student.name = 'x'.repeat(81); },
    (d) => { d.transcript.scale.plusMinus = 'yes'; }, (d) => { d.transcript.scale.points.A = 4; }, (d) => { d.transcript.scale.cut = 'A'; },
    (d) => { d.transcript.years = {}; }, (d) => { d.transcript.years = []; }, (d) => { d.transcript.years = Array(13).fill(d.transcript.years[0]); }, (d) => { d.transcript.years[0] = null; },
    (d) => { d.transcript.years[0].courses = Array(151).fill(d.transcript.years[0].courses[0]); }, (d) => { d.transcript.years[0].courses[0].kind = 'constructor'; },
    (d) => { d.transcript.years[0].courses[0].kind = ['ap']; }, (d) => { d.transcript.years[1].courses[2].credit = 1; }, (d) => { d.transcript.years.forEach((y) => { y.courses = Array(40).fill(y.courses[0]); }); }
  ];
  for (const change of spoil) { const d = good(); change(d); files.push(JSON.stringify(d)); }
  for (const f of files) {
    const got = T.fromFile(f);
    assert.equal(got.state, undefined, f.slice(0, 80));
    assert.match(got.error, /^(That|This) .*\.$/);
    assert.doesNotMatch(got.error, /undefined|JSON\b|TypeError/);
  }
});

test('extra keys and control characters in a file do not come through', () => {
  const text = T.toFile(T.example()).replace('"group"', '"__proto__": {"polluted": "yes"}, "constructor": 1, "group"').replace('Ana Example', 'Ana\\u202e\\u0000 Example');
  const s = T.fromFile(text).state;
  assert.equal({}.polluted, undefined);
  assert.equal(s.polluted, undefined);
  assert.deepEqual(Object.keys(s).sort(), ['group', 'scale', 'student', 'years']);
  assert.doesNotMatch(s.student.name, /[\u0000-\u001f\u202e]/);
});

test('something that looks like a social security number is caught', () => {
  const at = (v) => { const s = T.blank(); s.student.notes = v; return T.ssnIn(s); };
  for (const v of ['123-45-6789', 'id 123 45 6789', 'SSN: 123456789']) assert.equal(at(v), true, v);
  for (const v of ['555-123-4567', '(555) 123-4567', '2026-27', '12345-6789', '01-02-2009', '']) assert.equal(at(v), false, v);
});

test('the page keeps its promises', () => {
  const code = ['app.js', 'core.js'].map(read).join('\n');
  for (const word of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'innerHTML', 'outerHTML', 'insertAdjacentHTML', 'eval(', 'toFixed', 'parseFloat', 'Math.round']) assert.equal(code.includes(word), false, word);
  const page = read('index.html');
  assert.match(page, /Leave off social security numbers/);
  assert.match(page, /It is not accreditation/);
  assert.match(page, /Whether it goes on this page is your choice/);
  for (const tag of page.match(/<input [^>]*(?:data-|name="tr-|id="tr-plus)[^>]*>/g)) assert.match(tag, /autocomplete="off"/);
  const w = T.work(T.example());
  assert.deepEqual(w.problems, []);
  assert.match(T.example().student.notes, /Made-up/);
});
