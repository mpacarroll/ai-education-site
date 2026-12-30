/* Fraction strips and number lines: reading numbers and placing marks (hq#2974).
   Every number is a pair of whole numbers, top and bottom. A place on the paper is worked out
   from its own count, never by adding the last one on, so no error can build up.
   Places are in units of 1/96 inch from the corner of the paper. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.FractionStrips = make();
})(this, function () {
  'use strict';

  var PAPERS = { letter: { w: 816, h: 1056 }, a4: { w: 210 * 96 / 25.4, h: 297 * 96 / 25.4 } };
  var WHOLE = 720;       /* one whole strip: 7.5 inches on both papers */
  var STRIP = 72;        /* a strip is 3/4 inch tall */
  var AXIS = 640;        /* a number line from first mark to last */
  var ARROW = 26;        /* how far the line runs on past its end marks */
  var MAX_STEPS = 100;
  var WRITE = 32;        /* room to write a number by hand, 1/3 inch */
  var BLANK = 24;        /* the short line to write on */
  var BIG = 22, SMALL = 13;
  /* How wide the site's bold type is, in ems, each a little over the real width. */
  var EMS = { 0: 0.66, 1: 0.46, 2: 0.6, 3: 0.62, 4: 0.66, 5: 0.63, 6: 0.65, 7: 0.59, 8: 0.64, 9: 0.65, '.': 0.26, '\u2212': 0.61 };
  var FRAC = 0.86;       /* fraction digits against whole digits */

  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { var t = a % b; a = b; b = t; } return a; }
  function lcm(a, b) { return a / gcd(a, b) * b; }
  function ratio(n, d) { var g = gcd(n, d) || 1; return { n: n / g || 0, d: d / g }; }

  /* Reads 5, -3, 0.25, .5, 3/4 and 1 1/2. Returns {n, d, slash} or {why}. The limits keep
     every product below well inside the whole numbers a browser holds exactly. */
  function number(text) {
    var t = String(text).replace(/[\u2212\u2013\u2014]/g, '-').replace(/\u2044/g, '/').trim().replace(/\s+/g, ' ').replace(/^([-+]) /, '$1');
    if (!t) return { why: 'is empty. Type a number.' };
    var m, sign = t[0] === '-' ? -1 : 1, bare = t.replace(/^[-+]/, ''), n, d = 1, slash = false;
    if (/^\d{1,3}(,\d{3})+$/.test(bare)) bare = bare.replace(/,/g, '');
    if ((m = /^(\d*)\.(\d+)$/.exec(bare)) || (m = /^(\d+)\.?()$/.exec(bare))) {
      var places = m[2].replace(/0+$/, '');
      if (places.length > 3) return { why: 'has more than 3 decimal places. Use 3 or fewer.' };
      if (m[1].length > 12) return { why: 'is too big. Stay between -100,000 and 100,000.' };
      d = Math.pow(10, places.length);
      n = Number(m[1] || 0) * d + Number(places || 0);
    } else if ((m = /^(?:(\d{1,12}) )?(\d{1,12}) ?\/ ?(\d{1,12})$/.exec(bare))) {
      d = Number(m[3]);
      if (!d) return { why: 'has a zero under the line. A fraction cannot be split into zero parts.' };
      if (d > 1000) return { why: 'has a bottom number over 1,000. Use a smaller one.' };
      if (m[1] && Number(m[2]) >= d) return { why: 'mixes a whole number with a fraction of 1 or more. Write it like 1 1/2.' };
      if (Number(m[1] || 0) > 1e5) return { why: 'is too big. Stay between -100,000 and 100,000.' };
      n = Number(m[1] || 0) * d + Number(m[2]);
      slash = true;
    } else return { why: 'is not a number we can read. Type it like 5, -3, 0.25, 3/4 or 1 1/2.' };
    if (n > 1e5 * d) return { why: 'is too big. Stay between -100,000 and 100,000.' };
    var r = ratio(sign * n, d);
    r.slash = slash;
    return r;
  }

  /* How one number is written: {minus, whole, top, bottom}. Each is text, and may be empty.
     style: simple 1/2 and 1 1/2, same 2/4 and 1 2/4, over 2/4 and 6/4, decimal 0.5. */
  function write(n, d, style, bottom) {
    var minus = n < 0 ? '\u2212' : '', r = ratio(Math.abs(n), d);
    if (style === 'decimal') {
      var places = 0, ten = 1;
      while (ten % r.d) { ten *= 10; places++; }
      var digits = String(r.n * (ten / r.d));
      while (digits.length <= places) digits = '0' + digits;
      return { minus: minus, whole: places ? digits.slice(0, -places) + '.' + digits.slice(-places) : digits, top: '', bottom: '' };
    }
    if (style !== 'simple') r = { n: r.n * (bottom / r.d), d: bottom };
    if (!r.n) return { minus: '', whole: '0', top: '', bottom: '' };
    if (style === 'over' && r.d > 1) return { minus: minus, whole: '', top: String(r.n), bottom: String(r.d) };
    var over = r.n % r.d, whole = (r.n - over) / r.d;
    return { minus: minus, whole: whole || !over ? String(whole) : '', top: over ? String(over) : '', bottom: over ? String(r.d) : '' };
  }
  function plain(w) { return (w.minus ? '-' : '') + w.whole + (w.whole && w.top ? ' ' : '') + (w.top ? w.top + '/' + w.bottom : ''); }
  function ems(text) { return text.split('').reduce(function (sum, c) { return sum + EMS[c]; }, 0); }
  function part(w) { return Math.max(ems(w.top), ems(w.bottom)) * FRAC; }
  function wide(w, size) {
    var lead = ems(w.minus + w.whole);
    return (lead + (w.top ? (lead ? 0.12 : 0) + part(w) : 0)) * size;
  }

  /* Checks a number line. Returns {why, at} with the field to fix, or the finished plan. */
  function plan(o) {
    var read = {}, names = { start: 'The start', end: 'The end', step: 'The step' };
    for (var k in names) {
      read[k] = number(o[k]);
      if (read[k].why) return { at: k, why: names[k] + ' ' + read[k].why };
    }
    /* Put all three over one bottom number. From here on it is whole numbers only. */
    var d = lcm(lcm(read.start.d, read.end.d), read.step.d);
    var a = read.start.n * (d / read.start.d), b = read.end.n * (d / read.end.d), s = read.step.n * (d / read.step.d);
    var slash = read.start.slash || read.end.slash || read.step.slash;
    var style = slash ? o.style : 'decimal', bottom = lcm(read.start.d, read.step.d);
    function name(n) { return plain(write(n, d, slash ? 'simple' : 'decimal')); }
    if (s === 0) return { at: 'step', why: 'The step is zero, so the line would never move. Type a step above zero.' };
    if (s < 0) return { at: 'step', why: 'The step is below zero. Type a step above zero. For numbers below zero, make the start a minus number.' };
    if (b === a) return { at: 'end', why: 'The start and the end are the same number. Make the end bigger.' };
    if (b < a) return { at: 'end', why: 'The end is smaller than the start. A number line gets bigger from left to right, so swap them.' };
    var left = (b - a) % s, steps = (b - a - left) / s;
    if (left) {
      return { at: 'end', why: 'Steps of ' + name(s) + ' from ' + name(a) + ' do not land on ' + name(b) + '. ' +
        (steps ? 'End at ' + name(b - left) + ' or ' + name(b - left + s) + ', or change the step.' : 'The step is bigger than the whole line. End at ' + name(a + s) + ', or use a smaller step.') };
    }
    if (steps > MAX_STEPS) return { at: 'step', why: 'That makes ' + String(steps).replace(/\B(?=(\d{3})+$)/g, ',') + ' steps, too many to read. The most is ' + MAX_STEPS + '. Use a bigger step or a shorter line.' };
    var marks = [], gap = AXIS / steps, every = 1;
    for (var i = 0; i <= steps; i++) marks.push({ x: i * AXIS / steps, words: write(a + i * s, d, style, bottom) });
    function widest(n, size) {
      var most = 0;
      for (var i = 0; i <= steps; i += n) most = Math.max(most, wide(marks[i].words, size));
      return most;
    }
    function fits(n, size) { return widest(n, size) + 7 <= gap * n; }
    if (o.labels === 'some') {
      every = /^\s*\d{1,3}\s*$/.test(o.every) ? Number(o.every) : 0;
      if (every < 2) return { at: 'every', why: 'Type a whole number, 2 or more, for how often to print a number.' };
      if (every > steps) return { at: 'every', why: 'The line has only ' + steps + (steps === 1 ? ' step' : ' steps') + ', so only the start would get a number. Type a smaller number.' };
    }
    var size = BIG;
    if (o.labels === 'ends') {
      /* The printed end numbers get smaller before they reach the first and last blanks. */
      var need = function (size) { return Math.max(WRITE, Math.max(wide(marks[0].words, size), wide(marks[steps].words, size)) / 2 + BLANK / 2 + 1); };
      if (steps > 1) while (size > SMALL && need(size) > gap) size--;
      if (steps > 1 && need(size) > gap) return { at: 'step', why: 'There is no room to write under ' + (steps + 1) + ' marks. For blanks, use ' + Math.floor(AXIS / need(SMALL)) + ' steps or fewer.' };
    } else if (o.labels !== 'none') {
      while (size > SMALL && !fits(every, size)) size--;
      if (!fits(every, size)) {
        var n = every;
        while (n <= steps && !fits(n, SMALL)) n++;
        return { at: o.labels === 'some' ? 'every' : 'step', why: 'The numbers would run into each other. ' + (n <= steps ? 'Print a number at every ' + nth(n) + ' mark or fewer, or use a bigger step.' : 'Use a bigger step.') };
      }
    }
    marks.forEach(function (m, i) {
      m.shown = o.labels === 'all' || (o.labels === 'some' && i % every === 0) || (o.labels === 'ends' && (i === 0 || i === steps));
      m.blank = o.labels === 'ends' && !m.shown;
    });
    return { marks: marks, steps: steps, size: size, every: every, from: name(a), to: name(b), by: name(s), slash: slash };
  }
  function nth(n) {
    var t = n % 100;
    return n + (t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  }

  /* Drawings are lists of lines and words, so a test can measure them. */
  function line(kind, x1, y1, x2, y2, w) { return { line: kind, x1: x1, y1: y1, x2: x2, y2: y2, w: w }; }
  function word(text, x, y, size, anchor) { return { text: text, x: x, y: y, size: size, anchor: anchor || 'middle' }; }

  /* A number with its middle at x and its top at y. */
  function draw(w, x, y, size) {
    var out = [], lead = w.minus + w.whole, small = size * FRAC, cap = 0.7;
    if (!w.top) return [word(lead, x, y + size * cap, size)];
    var all = wide(w, size), over = part(w) * size, mid = x + all / 2 - over / 2, bar = y + small * cap + 4;
    if (lead) out.push(word(lead, mid - over / 2 - 0.12 * size, bar + size * cap / 2, size, 'end'));
    out.push(word(w.top, mid, y + small * cap, small), line('bar', mid - over / 2, bar, mid + over / 2, bar, 1.3), word(w.bottom, mid, bar + 4 + small * cap, small));
    return out;
  }

  /* One page of strips, one for each number of parts. */
  function strips(parts, labeled, paper) {
    var p = PAPERS[paper], left = (p.w - WHOLE) / 2, top = (p.h - 12 * STRIP) / 2 - 12, out = [];
    parts.forEach(function (d, row) {
      var y = top + row * STRIP;
      if (!row) out.push(line('cut', left, y, left + WHOLE, y, 1.5));
      out.push(line('cut', left, y + STRIP, left + WHOLE, y + STRIP, 1.5));
      for (var i = 0; i <= d; i++) {
        var x = left + i * WHOLE / d;
        out.push(line(i === 0 || i === d ? 'side' : 'part', x, y, x, y + STRIP, 1.5));
        if (labeled && i < d) {
          var mid = left + (2 * i + 1) * WHOLE / (2 * d);
          if (d === 1) out.push(word('1 whole', mid, y + STRIP / 2 + 9, 26));
          else out.push.apply(out, draw({ minus: '', whole: '', top: '1', bottom: String(d) }, mid, y + STRIP / 2 - 19.2, 25));
        }
      }
    });
    out.push(word('Print at 100 percent. Each strip is then 7.5 inches (19.05 cm) long.', p.w / 2, top + parts.length * STRIP + 26, 12));
    return out;
  }

  /* One page of number lines, all the same. */
  function lines(made, count, paper) {
    var p = PAPERS[paper], left = (p.w - AXIS) / 2, room = (p.h - 96) / count, out = [];
    for (var row = 0; row < count; row++) {
      var y = 48 + room * row + room / 2 - 18;
      out.push(line('axis', left - ARROW, y, left + AXIS + ARROW, y, 2));
      [[left - ARROW, 1], [left + AXIS + ARROW, -1]].forEach(function (e) {
        out.push(line('head', e[0], y, e[0] + 9 * e[1], y - 6, 2), line('head', e[0], y, e[0] + 9 * e[1], y + 6, 2));
      });
      made.marks.forEach(function (m) {
        var x = left + m.x, half = m.shown || made.marks.length < 22 ? 12 : 7;
        out.push(line('mark', x, y - half, x, y + half, made.steps > 50 && !m.shown ? 1 : 1.6));
        if (m.shown) out.push.apply(out, draw(m.words, x, y + 20, made.size));
        if (m.blank) out.push(line('write', x - BLANK / 2, y + 46, x + BLANK / 2, y + 46, 1));
      });
    }
    return out;
  }

  return { PAPERS: PAPERS, WHOLE: WHOLE, AXIS: AXIS, MAX_STEPS: MAX_STEPS, number: number, write: write, plain: plain, wide: wide, plan: plan, strips: strips, lines: lines };
});
