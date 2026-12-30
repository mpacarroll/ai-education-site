/* High school transcript: the sums and the saved file (hq#2924).
   Every number is a whole number while it is being worked on: credits are held in
   thousandths, grade points and percents in hundredths. Nothing is rounded until the
   last step, so a tie such as 3.665 always goes up, to 3.67. */
(function (root) {
  var LETTERS = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-'];
  var PLAIN = ['A', 'B', 'C', 'D'];
  var KINDS = { regular: 'Regular', honors: 'Honors', ap: 'AP', dual: 'Dual enrollment' };
  var WEIGHTED = ['honors', 'ap', 'dual'];
  var LIMITS = { years: 12, courses: 150, bytes: 400000 };
  var STUDENT = { name: 80, school: 80, address: 120, contact: 80, birth: 30, graduation: 40, parent: 80, notes: 300 };
  var COURSE = { title: 90, subject: 40, credit: 8, grade: 12 };
  var YEAR = { label: 30, span: 20 };
  var NUMBER = 8;

  function startingScale() {
    return {
      plusMinus: true,
      points: { 'A+': '4.0', 'A': '4.0', 'A-': '3.7', 'B+': '3.3', 'B': '3.0', 'B-': '2.7', 'C+': '2.3', 'C': '2.0', 'C-': '1.7', 'D+': '1.3', 'D': '1.0', 'D-': '0.7' },
      cut: { 'A+': '97', 'A': '93', 'A-': '90', 'B+': '87', 'B': '83', 'B-': '80', 'C+': '77', 'C': '73', 'C-': '70', 'D+': '67', 'D': '63', 'D-': '60' },
      cutPlain: { 'A': '90', 'B': '80', 'C': '70', 'D': '60' },
      extra: { honors: '0.5', ap: '1.0', dual: '1.0' }
    };
  }
  function blankCourse() { return { title: '', subject: '', credit: '', grade: '', kind: 'regular' }; }
  function blankYear(label) { return { label: label || '', span: '', courses: [blankCourse()] }; }
  function blank() {
    var student = {};
    Object.keys(STUDENT).forEach(function (k) { student[k] = ''; });
    return {
      student: student, group: 'year', scale: startingScale(),
      years: ['9th grade', '10th grade', '11th grade', '12th grade'].map(blankYear)
    };
  }

  /* One line of plain text: no control characters, and none of the marks that flip
     the direction of the words after them. */
  function clean(s) {
    return String(s).replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  /* "3.67" with 2 places is 367. null when it is not a plain number that size. */
  function whole(text, places) {
    var m = /^(\d{0,4})(?:\.(\d*))?$/.exec(clean(text));
    if (!m || !(m[1] || m[2]) || (m[2] || '').length > places) return null;
    return Number((m[1] || '0') + ((m[2] || '') + '0000').slice(0, places));
  }
  /* 367 with 2 places is "3.67", and 350 is "3.5". least keeps that many places. */
  function show(n, places, least) {
    var s = String(n);
    while (s.length <= places) s = '0' + s;
    var head = s.slice(0, s.length - places), tail = s.slice(s.length - places);
    while (tail.length > (least || 0) && tail.slice(-1) === '0') tail = tail.slice(0, -1);
    return head + (tail ? '.' + tail : '');
  }

  function names(scale) { return scale.plusMinus ? LETTERS : PLAIN; }

  /* The scale as whole numbers, with anything wrong said in plain words. */
  function readScale(scale) {
    var out = { plusMinus: scale.plusMinus, points: {}, cut: {}, extra: {}, errors: [] };
    var list = names(scale), cuts = scale.plusMinus ? scale.cut : scale.cutPlain, before = null;
    function wrong(where, message) { out.errors.push({ where: where, message: message }); }
    list.forEach(function (l) {
      var p = whole(scale.points[l], 2), c = whole(cuts[l], 2);
      if (p === null || p > 500) wrong('points ' + l, 'Grade points for ' + l + ' must be a number from 0 to 5, such as 3.7.');
      if (c === null || c > 10000 || c < 1) wrong('cut ' + l, 'The lowest percent for ' + l + ' must be a number from 0.01 to 100.');
      if (before) {
        if (p !== null && out.points[before] !== null && p > out.points[before]) wrong('points ' + l, l + ' is worth more points than ' + before + '. Lower one or raise the other.');
        if (c !== null && out.cut[before] !== null && c >= out.cut[before]) wrong('cut ' + l, 'The lowest percent for ' + l + ' must be below the one for ' + before + '.');
      }
      out.points[l] = p; out.cut[l] = c; before = l;
    });
    WEIGHTED.forEach(function (k) {
      var e = whole(scale.extra[k], 2);
      if (e === null || e > 300) wrong('extra ' + k, 'Extra weight for ' + KINDS[k] + ' must be a number from 0 to 3, such as 0.5.');
      out.extra[k] = e;
    });
    return out;
  }

  /* What was typed in a grade box. kind is letter, percent, pass, nopass, progress or bad. */
  function readGrade(text) {
    var t = clean(text).toUpperCase().replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s*(PLUS|\+)$/, '+').replace(/\s*(MINUS|-)$/, '-');
    if (!t) return { kind: 'bad', message: 'needs a grade. Use IP if it is still in progress' };
    if (t === 'F' || LETTERS.indexOf(t) >= 0) return { kind: 'letter', letter: t, text: t };
    if (/^(P|PASS|PASSED)$/.test(t)) return { kind: 'pass', text: 'P' };
    if (/^(NP|NO PASS|NOT PASSED)$/.test(t)) return { kind: 'nopass', text: 'NP' };
    if (/^(IP|IN PROGRESS)$/.test(t)) return { kind: 'progress', text: 'IP' };
    var m = /^(\d{1,3}(?:\.\d{1,2})?) ?%?$/.exec(t);
    if (m) {
      var n = whole(m[1], 2);
      if (n > 10000) return { kind: 'bad', message: 'has a grade over 100 percent. Enter 100 or less' };
      if (n < 1000) return { kind: 'bad', message: 'has the grade ' + m[1] + ', which looks like grade points. Enter a letter or a percent, or F for a failing grade' };
      return { kind: 'percent', percent: n, text: show(n, 2) + '%' };
    }
    return { kind: 'bad', message: 'has a grade we cannot read. Use a letter such as B+, a percent such as 88, P, NP or IP' };
  }

  function letterFor(percent, scale) {
    var list = names(scale);
    for (var i = 0; i < list.length; i++) if (percent >= scale.cut[list[i]]) return list[i];
    return 'F';
  }
  function pointsFor(letter, scale) {
    if (letter === 'F') return 0;
    return scale.points[scale.plusMinus ? letter : letter.charAt(0)];
  }

  function isEmpty(c) { return !clean(c.title) && !clean(c.subject) && !clean(c.credit) && !clean(c.grade); }

  /* One course as numbers, or the reason it cannot be counted yet. */
  function readCourse(c, scale) {
    var wrong = [], title = clean(c.title), g = readGrade(c.grade), credit = whole(c.credit, 3);
    if (!title) wrong.push({ field: 'title', message: 'needs a course name' });
    if (credit === null || credit < 1 || credit > 20000) wrong.push({ field: 'credit', message: clean(c.credit) ? 'has a credit we cannot read. Use a number such as 1 or 0.5, up to 20' : 'needs a credit, such as 1 or 0.5' });
    if (g.kind === 'bad') wrong.push({ field: 'grade', message: g.message });
    if (wrong.length) return { errors: wrong };
    var out = {
      errors: wrong, title: title, subject: clean(c.subject) || 'Other', kind: c.kind, credit: credit,
      grade: g.text, counted: g.kind === 'letter' || g.kind === 'percent', status: g.kind, points: 0, extra: 0
    };
    if (out.counted) {
      out.letter = g.kind === 'letter' ? g.letter : letterFor(g.percent, scale);
      if (g.kind === 'percent') out.grade += ' (' + out.letter + ')';
      out.points = pointsFor(out.letter, scale);
      out.extra = c.kind === 'regular' || out.letter === 'F' ? 0 : scale.extra[c.kind];
    }
    out.earned = g.kind === 'pass' || (out.counted && out.letter !== 'F') ? credit : 0;
    out.progress = g.kind === 'progress' ? credit : 0;
    return out;
  }

  /* Credits (thousandths) times points (hundredths), added up. */
  function add(courses) {
    var t = { counted: 0, plain: 0, weighted: 0, earned: 0, progress: 0 };
    courses.forEach(function (c) {
      t.earned += c.earned; t.progress += c.progress;
      if (!c.counted) return;
      t.counted += c.credit;
      t.plain += c.credit * c.points;
      t.weighted += c.credit * (c.points + c.extra);
    });
    t.gpa = average(t.plain, t.counted);
    t.gpaWeighted = average(t.weighted, t.counted);
    return t;
  }
  /* Two decimal places, half goes up. null when nothing counts yet. */
  function average(sum, credits) {
    if (!credits) return null;
    return show(Math.floor((2 * sum + credits) / (2 * credits)), 2, 2);
  }
  /* The same division carried to five places and cut, not rounded, so a reader can see
     which way it rounded. exact says whether there was anything left over. */
  function longhand(sum, credits) {
    var n = sum * 1000;
    return { text: show(Math.floor(n / credits), 5, 2), exact: n % credits === 0 };
  }

  function bySubject(courses) {
    var order = [], map = Object.create(null);
    courses.forEach(function (c) {
      var key = c.subject.toLowerCase();
      if (!map[key]) { map[key] = { name: c.subject, courses: [] }; order.push(map[key]); }
      map[key].courses.push(c);
    });
    return order;
  }

  /* Things that add up but may not be what the parent meant: a course listed again, and a
     college's credit hours typed in as high school credits. Notes never stop a printout. */
  function notesOn(rows) {
    var notes = [], byName = Object.create(null), order = [], most = 0;
    rows.forEach(function (r) {
      var key = r.made.title.toLowerCase();
      if (!byName[key]) { byName[key] = []; order.push(key); }
      byName[key].push(r);
      if (r.made.kind !== 'dual' && r.made.credit > most) most = r.made.credit;
    });
    order.forEach(function (key) {
      var same = byName[key].filter(function (r) { return r.made.status !== 'progress'; }), last = same[same.length - 1];
      var size = same.reduce(function (n, r) { return n + r.made.credit; }, 0);
      /* Two half credits in one year are two halves of one course. */
      if (same.length < 2 || (size <= 1000 && same.every(function (r) { return r.year === last.year; }))) return;
      var earned = same.reduce(function (n, r) { return n + r.made.earned; }, 0);
      notes.push({ year: last.year, course: last.course, field: 'title', message: last.made.title + ' is listed ' + same.length + ' times and earns ' + show(earned, 3) + (earned === 1000 ? ' credit' : ' credits') + ' in all.' +
        (same.some(function (r) { return r.made.counted; }) ? ' Every letter or percent grade for it is in the average.' : '') +
        ' That is right for a class taken each year, such as choir. If it was repeated for a better grade, decide which rows count and explain it in the notes.' });
    });
    rows.forEach(function (r) {
      if (r.made.kind !== 'dual' || r.made.credit < 2000 || r.made.credit <= most) return;
      var n = show(r.made.credit, 3);
      notes.push({ year: r.year, course: r.course, field: 'credit', message: r.made.title + ' has ' + n + ' credits, so it counts ' + n + ' times as much as a 1-credit course. If ' + n + ' is the college\'s credit hours, change it to the high school credit you are giving.' });
    });
    return notes;
  }

  /* Everything the page and the printout show. problems lists what is left out. */
  function work(state) {
    var scale = readScale(state.scale), problems = scale.errors.map(function (e) { return { scale: e.where, message: e.message }; });
    var all = [], rows = [], groups = [], left = 0;
    if (scale.errors.length) return { ok: false, scale: scale, problems: problems, notes: [], left: 0, courses: [], groups: [], subjects: [], totals: add([]) };
    state.years.forEach(function (y, yi) {
      var label = clean(y.label), span = clean(y.span), name = label && span ? label + ', ' + span : label || span;
      var mine = [];
      y.courses.forEach(function (c, ci) {
        if (isEmpty(c)) return;
        var r = readCourse(c, scale), who = clean(c.title) || 'Course ' + (ci + 1) + (name ? ' in ' + name : '');
        r.errors.forEach(function (e) { problems.push({ year: yi, course: ci, field: e.field, message: who + ' ' + e.message + '.' }); });
        if (r.errors.length) { left++; return; }
        r.year = name;
        mine.push(r); rows.push({ year: yi, course: ci, made: r });
      });
      if (mine.length && !name) problems.push({ year: yi, course: -1, field: 'label', message: 'Year ' + (yi + 1) + ' needs a name, such as 9th grade.' });
      if (mine.length) groups.push({ name: name || 'Year ' + (yi + 1), courses: mine });
      all = all.concat(mine);
    });
    if (all.length && !clean(state.student.name)) problems.push({ student: 'name', message: 'The student\'s name is missing.' });
    var subjects = bySubject(all);
    if (state.group === 'subject') groups = subjects;
    return {
      ok: true, scale: scale, problems: problems, notes: notesOn(rows), left: left, courses: all,
      groups: groups.map(function (g) { return { name: g.name, courses: g.courses, totals: add(g.courses) }; }),
      subjects: subjects.map(function (s) { var t = add(s.courses); return { name: s.name, earned: t.earned, progress: t.progress }; }),
      totals: add(all)
    };
  }

  /* Nine digits written the way a social security number is. */
  function ssnIn(state) {
    var texts = Object.keys(STUDENT).map(function (k) { return state.student[k]; });
    state.years.forEach(function (y) {
      texts.push(y.label, y.span);
      y.courses.forEach(function (c) { texts.push(c.title, c.subject); });
    });
    return texts.some(function (t) { return /(^|\D)\d{3}[- .]\d{2}[- .]\d{4}(?!\d)/.test(t) || /\b(ssn|social security)\b\D{0,12}\d{9}(?!\d)/i.test(t); });
  }

  function toFile(state) {
    return JSON.stringify({ file: 'homeschool-transcript', version: 1, transcript: state }, null, 1) + '\n';
  }

  /* A file from disk could hold anything. Only known fields are copied, each one checked,
     into a new transcript. One bad field refuses the whole file, so nothing goes missing quietly. */
  function fromFile(text) {
    var data;
    function no(message) { var e = new Error(message); e.plain = true; throw e; }
    var broken = 'This transcript file is damaged or was changed by another program, so it was not opened. ';
    function box(v, what) {
      if (!v || typeof v !== 'object' || Array.isArray(v)) no(broken + 'The part that could not be read: ' + what + '.');
      return v;
    }
    function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined; }
    function words(o, k, max, what) {
      var v = own(o, k);
      if (typeof v !== 'string' || v.length > max) no(broken + 'The part that could not be read: ' + what + '.');
      return v.replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, ' ');
    }
    function list(o, k, max, what) {
      var v = own(o, k);
      if (!Array.isArray(v) || v.length > max) no(broken + 'The part that could not be read: ' + what + '.');
      return v;
    }
    try {
      if (text.length > LIMITS.bytes) no('That file is too big to be a transcript saved from this page.');
      try { data = JSON.parse(text.replace(/^\ufeff/, '')); } catch (e) { no('That is not a transcript saved from this page. Look for a file whose name ends in .json.'); }
      if (!data || typeof data !== 'object' || own(data, 'file') !== 'homeschool-transcript') no('That is not a transcript saved from this page. Look for a file whose name ends in .json.');
      if (own(data, 'version') !== 1) no('That file was saved by a different version of this page, and this one cannot read it.');
      var from = box(own(data, 'transcript'), 'the transcript'), out = blank(), count = 0;
      var student = box(own(from, 'student'), 'student details');
      Object.keys(STUDENT).forEach(function (k) { out.student[k] = words(student, k, STUDENT[k], 'student details'); });
      out.group = own(from, 'group');
      if (out.group !== 'year' && out.group !== 'subject') no(broken + 'The part that could not be read: how courses are grouped.');
      var scale = box(own(from, 'scale'), 'the grading scale');
      if (typeof own(scale, 'plusMinus') !== 'boolean') no(broken + 'The part that could not be read: the grading scale.');
      out.scale.plusMinus = scale.plusMinus;
      ['points', 'cut', 'cutPlain', 'extra'].forEach(function (part) {
        var o = box(own(scale, part), 'the grading scale');
        Object.keys(out.scale[part]).forEach(function (k) { out.scale[part][k] = words(o, k, NUMBER, 'the grading scale'); });
      });
      out.years = list(from, 'years', LIMITS.years, 'the list of years').map(function (y, i) {
        var what = 'year ' + (i + 1);
        box(y, what);
        return {
          label: words(y, 'label', YEAR.label, what), span: words(y, 'span', YEAR.span, what),
          courses: list(y, 'courses', LIMITS.courses, what).map(function (c, j) {
            var where = 'course ' + (j + 1) + ' in ' + what;
            box(c, where);
            if (++count > LIMITS.courses) no('That file has more than ' + LIMITS.courses + ' courses, which is more than this page can hold.');
            var kind = own(c, 'kind');
            if (typeof kind !== 'string' || !Object.prototype.hasOwnProperty.call(KINDS, kind)) no(broken + 'The part that could not be read: ' + where + '.');
            var made = { title: '', subject: '', credit: '', grade: '', kind: kind };
            Object.keys(COURSE).forEach(function (k) { made[k] = words(c, k, COURSE[k], where); });
            return made;
          })
        };
      });
      if (!out.years.length) no(broken + 'The part that could not be read: the list of years.');
      return { state: out };
    } catch (e) {
      if (e.plain) return { error: e.message };
      return { error: broken.trim() };
    }
  }

  function fileName(state) {
    var who = clean(state.student.name).normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    return (who ? who + '-' : '') + 'transcript.json';
  }

  function example() {
    var s = blank();
    s.student.name = 'Ana Example'; s.student.school = 'Example Family Homeschool'; s.student.address = '12 Sample Street, Anytown';
    s.student.graduation = 'Expected June 2027'; s.student.parent = 'Rosa Example';
    s.student.notes = 'Made-up example. Spanish 3 was taken at a made-up community college.';
    var rows = [
      ['2023-24', ['English 9|English|1|A-', 'Algebra 1|Math|1|B+', 'Biology with lab|Science|1|A', 'World History|Social studies|1|B', 'Spanish 1|World language|1|A', 'Physical Education|PE and health|0.5|P', 'Drawing|Arts|0.5|A']],
      ['2024-25', ['English 10|English|1|A', 'Geometry|Math|1|88', 'Chemistry with lab|Science|1|B', 'U.S. History|Social studies|1|A-|honors', 'Spanish 2|World language|1|A-', 'Health|PE and health|0.5|P', 'Photography|Arts|0.5|A']],
      ['2025-26', ['American Literature|English|1|A|honors', 'Algebra 2|Math|1|B', 'Physics|Science|1|B+', 'U.S. Government|Social studies|0.5|A', 'Economics|Social studies|0.5|B+', 'Spanish 3|World language|1|A-|dual', 'Computer Science|Computer science|1|94|ap']],
      ['2026-27', ['British Literature|English|1|IP', 'Precalculus|Math|1|IP|honors', 'Environmental Science|Science|1|IP', 'Psychology|Social studies|0.5|A']]
    ];
    s.years.forEach(function (y, i) {
      y.span = rows[i][0];
      y.courses = rows[i][1].map(function (r) { var p = r.split('|'); return { title: p[0], subject: p[1], credit: p[2], grade: p[3], kind: p[4] || 'regular' }; });
    });
    return s;
  }

  var api = {
    LETTERS: LETTERS, PLAIN: PLAIN, KINDS: KINDS, LIMITS: LIMITS, STUDENT: STUDENT, COURSE: COURSE, YEAR: YEAR, NUMBER: NUMBER,
    blank: blank, blankCourse: blankCourse, blankYear: blankYear, startingScale: startingScale, clean: clean, whole: whole, show: show, names: names,
    readScale: readScale, readGrade: readGrade, readCourse: readCourse, isEmpty: isEmpty, average: average, longhand: longhand, work: work,
    ssnIn: ssnIn, toFile: toFile, fromFile: fromFile, fileName: fileName, example: example
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Transcript = api;
})(this);
