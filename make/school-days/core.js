/* School day counter: the counting (hq#2945).
   A date is a whole number of days since January 1, 1970. There are no clocks or time
   zones in here, so a day can never be lost or gained when the clocks change. */
(function (root) {
  var LIMITS = { days: 999, breaks: 40, name: 40, title: 60, ahead: 3660 };
  var FIRST = '2000-01-01', LAST = '2099-12-31';
  var WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function parts(n) {
    var d = new Date(n * 864e5);
    return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), w: weekday(n) };
  }
  function weekday(n) { return (n + 4) % 7; }
  /* '2027-02-29' is not a date, so it gives null and does not slide to March 1. */
  function day(text) {
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text || '');
    if (!m || text < FIRST || text > LAST) return null;
    var n = Date.UTC(+m[1], m[2] - 1, +m[3]) / 864e5, p = parts(n);
    return p.m === m[2] - 1 && p.d === +m[3] ? n : null;
  }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function iso(n) { var p = parts(n); return p.y + '-' + two(p.m + 1) + '-' + two(p.d); }
  /* The date where the visitor is, taken from their own clock. */
  function today(now) { return now.getFullYear() + '-' + two(now.getMonth() + 1) + '-' + two(now.getDate()); }
  function long(n) { var p = parts(n); return WEEKDAYS[p.w] + ', ' + MONTHS[p.m] + ' ' + p.d + ', ' + p.y; }
  function short(n) { var p = parts(n); return MONTHS[p.m].slice(0, 3) + ' ' + p.d + ', ' + p.y; }
  function clean(text) { return String(text || '').replace(/\s+/g, ' ').trim(); }
  function whole(text) { return /^\d{1,3}$/.test(clean(text)) ? +clean(text) : null; }

  function blank(date) {
    return { title: '', today: date, todayDone: false, mode: 'count', done: '', start: '', missed: '', target: '', by: '',
      weekdays: [false, true, true, true, true, true, false], breaks: [blankBreak()] };
  }
  function blankBreak() { return { name: '', from: '', to: '' }; }
  function example() {
    var s = blank('2027-01-05');
    s.title = 'Made-up example';
    s.mode = 'start'; s.start = '2026-08-24'; s.missed = '4'; s.target = '165'; s.by = '2027-05-28';
    s.breaks = [{ name: 'Thanksgiving', from: '2026-11-25', to: '2026-11-27' }, { name: 'Winter break', from: '2026-12-21', to: '2027-01-01' },
      { name: 'Grandma visits', from: '2027-02-12', to: '2027-02-15' }, { name: 'Spring break', from: '2027-03-22', to: '2027-03-26' }];
    return s;
  }

  function work(s) {
    var problems = [], add = function (at, message) { problems.push({ at: at, message: message }); };
    var DATE = 'Pick a full date between 2000 and 2099.', NUMBER = 'Type a whole number from 0 to ' + LIMITS.days + '.';

    var now = day(s.today), start = null, done = 0, missed = 0;
    if (now === null) add('today', DATE);
    if (s.mode === 'start') {
      start = day(s.start);
      if (start === null) add('start', s.start ? DATE : 'Pick your first school day.');
      missed = clean(s.missed) ? whole(s.missed) : 0;
      if (missed === null) add('missed', NUMBER);
    } else {
      done = whole(s.done);
      if (done === null) add('done', clean(s.done) ? NUMBER : 'Type how many days you have done. Use 0 if you have not begun.');
    }
    if (!s.weekdays.some(Boolean)) add('weekdays', 'Check at least one day of the week.');

    var breaks = [];
    s.breaks.forEach(function (b, i) {
      if (!clean(b.name) && !b.from && !b.to) return;
      var from = day(b.from), to = b.to ? day(b.to) : from;
      if (from === null) return add('break ' + i + ' from', b.from ? DATE : 'Pick the first day off, or remove this row.');
      if (to === null) return add('break ' + i + ' to', DATE);
      if (to < from) return add('break ' + i + ' to', 'The last day off is before the first one.');
      breaks.push({ row: i, name: clean(b.name) || 'Day off', from: from, to: to });
    });

    var target = whole(s.target), by = s.by ? day(s.by) : null;
    if (!target) add('target', clean(s.target) ? 'Type a whole number from 1 to ' + LIMITS.days + '.' : 'Type the number of school days you are aiming for.');
    if (s.by && by === null) add('by', DATE);
    if (problems.length) return { problems: problems };

    function off(n) { return breaks.some(function (b) { return n >= b.from && n <= b.to; }); }
    function teaching(n) { return s.weekdays[weekday(n)]; }
    function school(n) { return teaching(n) && !off(n); }
    function count(a, b) { for (var n = a, c = 0; n <= b; n++) if (school(n)) c++; return c; }

    var from = s.todayDone ? now + 1 : now, planned = null;
    if (start !== null) {
      planned = count(start, from - 1);
      if (missed > planned) {
        add('missed', planned ? 'Only ' + planned + (planned === 1 ? ' school day has' : ' school days have') + ' gone by since you started, so this cannot be more than ' + planned + '.'
          : 'No school days have gone by yet, so leave this empty.');
        return { problems: problems };
      }
      done = planned - missed;
      from = Math.max(from, start);
    }

    var week = s.weekdays.filter(Boolean).length, left = Math.max(0, target - done), days = [], n = from;
    /* One week more than is needed, for the sick week. */
    if (left) for (; days.length < left + week && n < from + LIMITS.ahead; n++) if (school(n)) days.push(n);
    var sick = days.length === left + week ? days[left + week - 1] : null;
    days = days.slice(0, left);
    var result = { problems: problems, today: now, from: from, start: start, planned: planned, missed: missed, done: done, target: target, left: left,
      met: !left, over: Math.max(0, done - target), week: week, by: by, weekdays: s.weekdays.slice(), days: days, finish: null, breaks: [], months: [] };
    result.tooFar = days.length < left;
    if (result.met || result.tooFar) return result;

    var finish = result.finish = days[left - 1];
    result.sick = sick;
    if (by !== null) {
      result.slack = count(finish + 1, by);
      result.late = days.filter(function (d) { return d > by; }).length;
      /* A lost week uses up spare days first. What is left over lands after the date. */
      result.sickSlack = Math.max(0, result.slack - week);
      result.sickLate = result.late ? result.late + week : Math.max(0, week - result.slack);
    }

    /* What each break did, so a typing slip is easy to see. */
    var since = start === null ? from : Math.min(start, from);
    /* The tally opens with the month of the next school day, so marks begin there too. */
    var opens = Math.max(from, days[0] - parts(days[0]).d + 1);
    result.breaks = breaks.map(function (b, i) {
      var taught = 0, taken = 0, shared = 0, marks = [];
      for (var d = b.from; d <= b.to; d++) {
        if (!teaching(d)) continue;
        taught++;
        if (d < since) continue;
        taken++;
        if (breaks.slice(0, i).some(function (o) { return d >= o.from && d <= o.to; })) shared++;
        if (d >= opens && d <= finish) marks.push(d);
      }
      return { row: b.row, name: b.name, from: b.from, to: b.to, taught: taught, taken: taken, shared: shared, marks: marks, over: taught > 0 && !taken, after: b.from > finish };
    });

    /* Every month from the first day left to the last, even one with no school in it. */
    var total = done;
    for (var p = parts(days[0]), end = parts(finish), i = 0, y = p.y, m = p.m; y < end.y || (y === end.y && m <= end.m); m === 11 ? (m = 0, y++) : m++) {
      var month = { y: y, m: m, name: MONTHS[m] + ' ' + y, days: [], total: 0 };
      while (i < days.length && parts(days[i]).m === m && parts(days[i]).y === y) month.days.push(days[i++]);
      total += month.days.length;
      month.total = total;
      month.last = month.days.length ? month.days[month.days.length - 1] : null;
      result.months.push(month);
    }
    return result;
  }

  /* One month of the tally: a row for each week, a cell for each teaching weekday.
     Kinds: 'day' has a box, 'off' is in a break, '' is outside the count. */
  function weeks(result, month) {
    var first = Date.UTC(month.y, month.m, 1) / 864e5, rows = [], has = {}, off = {};
    month.days.forEach(function (n) { has[n] = true; });
    result.breaks.forEach(function (b) { b.marks.forEach(function (n) { off[n] = true; }); });
    for (var sunday = first - weekday(first); sunday < first + 31 && parts(Math.max(sunday, first)).m === month.m; sunday += 7) {
      var row = [];
      for (var w = 0; w < 7; w++) {
        if (!result.weekdays[w]) continue;
        var n = sunday + w, inside = parts(n).m === month.m;
        row.push({ n: n, d: inside ? parts(n).d : 0, kind: !inside ? '' : has[n] ? 'day' : off[n] ? 'off' : '', last: n === result.finish });
      }
      rows.push(row);
    }
    /* Weeks before the first box and after the last are left out. */
    var used = function (r) { return r.some(function (c) { return c.kind; }); };
    while (rows.length && !used(rows[0])) rows.shift();
    while (rows.length && !used(rows[rows.length - 1])) rows.pop();
    return rows;
  }

  var api = { LIMITS: LIMITS, WEEKDAYS: WEEKDAYS, MONTHS: MONTHS, day: day, iso: iso, today: today, long: long, short: short, clean: clean, blank: blank, blankBreak: blankBreak, example: example, work: work, weeks: weeks };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SchoolDays = api;
})(typeof window === 'undefined' ? this : window);
