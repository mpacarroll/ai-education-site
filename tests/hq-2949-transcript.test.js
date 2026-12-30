/* What a second person found by using make/transcript/ as a parent would (hq#2949).
   The expected numbers were worked out on paper before the page was opened. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const folder = path.join(__dirname, '..', 'make', 'transcript');
const T = require(path.join(folder, 'core.js'));
const read = (f) => fs.readFileSync(path.join(folder, f), 'utf8');

/* Each year is a list of "title|credit|grade|kind". */
function made(...years) {
  const s = T.blank();
  s.student.name = 'Sam Test';
  years.forEach((rows, i) => {
    s.years[i].courses = rows.map((r) => { const [title, credit, grade, kind] = r.split('|'); return { title, subject: 'Math', credit, grade, kind: kind || 'regular' }; });
  });
  return s;
}
const notes = (...years) => T.work(made(...years)).notes;

test('a mixed transcript with a repeat, half credits, percents, an F and a pass', () => {
  /* Points: 1 + 3.3 + 3.7 + 0 + 3 + 1.85 + 2.7 + 1 = 16.55 over 6.25 credits is 2.648.
     Extra: 0.5 honors, none for the honors F, 0.5 dual, 1 AP makes 18.55, which is 2.968. */
  const w = T.work(made(
    ['Algebra 1|1|D', 'English 9|1|89.9', 'Biology|1|A-|honors', 'PE|.5|P', 'Spanish 1|.5|F|honors'],
    ['Algebra 1|1|B', 'Composition|.5|92.99|dual', 'AP U.S. History|1|82.5|ap', 'Art|.25|A+', 'Health|.5|NP', 'Chemistry|1|IP']));
  assert.deepEqual([w.totals.gpa, w.totals.gpaWeighted, w.totals.earned, w.totals.progress], ['2.65', '2.97', 6250, 1000]);
  assert.equal(w.notes.length, 1);
});

test('a course listed again is pointed out, because it earns credit each time', () => {
  const [n, more] = notes(['Algebra 1|1|D'], [' algebra 1 |1|B']);
  assert.match(n.message, /listed 2 times and earns 2 credits in all\. Every letter or percent grade for it is in the average/);
  assert.deepEqual([n.year, n.course, more], [1, 0, undefined]);
  assert.match(notes(['Algebra 1|1|F'], ['Algebra 1|1|B'])[0].message, /earns 1 credit in all/);
  assert.equal(notes(['Algebra 1|1|F', 'Algebra 1|1|B']).length, 1);
  assert.doesNotMatch(notes(['Choir|.5|P'], ['Choir|.5|P'])[0].message, /average/);
  /* Two halves of one year, and a course still going, are not repeats. */
  assert.deepEqual(notes(['Algebra 1|.5|D', 'Algebra 1|.5|B'], ['Algebra 2|1|A']), []);
  assert.deepEqual(notes(['Algebra 1|1|D'], ['Algebra 1|1|IP']), []);
});

test('college credit hours typed as high school credits are pointed out', () => {
  /* An A for 3 and a C for 1 is 14 over 4, or 3.50. As one credit each it would be 3.00. */
  const s = made(['College Algebra|3|A|dual', 'English|1|C']);
  assert.equal(T.work(s).totals.gpa, '3.50');
  assert.match(T.work(s).notes[0].message, /College Algebra has 3 credits, so it counts 3 times as much as a 1-credit course/);
  assert.deepEqual(notes(['College Algebra|1|A|dual', 'English|1|C']), []);
  /* A family that counts every course in larger numbers is not told off for it. */
  assert.deepEqual(notes(['College Algebra|5|A|dual', 'English|5|C']), []);
});

test('a transcript with no student name is a draft', () => {
  const s = made(['Algebra 1|1|A']);
  assert.deepEqual(T.work(s).problems, []);
  s.student.name = ' ';
  assert.deepEqual(T.work(s).problems.map((p) => [p.student, p.message]), [['name', "The student's name is missing."]]);
  assert.deepEqual(T.work(T.blank()).problems, []);
});

test('the page shows the notes, warns about a full box, and claims no rule it cannot back up', () => {
  const page = read('index.html'), app = read('app.js');
  assert.match(page, /id="tr-check"/);
  assert.match(app, /result\.notes\.forEach/);
  assert.match(app, /That box is full at/);
  assert.match(page, /A course listed twice counts twice/);
  assert.match(page, /college's credit hours are a different measure/);
  assert.match(page, /A college may ask for a date of birth/);
  assert.doesNotMatch(page, /Colleges often ask/);
});
