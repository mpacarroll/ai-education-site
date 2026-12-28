/* The scheduler behind /make/weekly-schedule/. No page code in here, so
   tests/weekly-schedule.test.js can run it in Node.

   build(input, locks) is a pure function: the same input and locks always give
   the same week. The "random" choices come from a fixed seed, never the clock.

   input = {
     children: [{id, name}],                          one to five
     days:     [{day: 0-6, start, end}],              day 0 is Monday, times are minutes after midnight
     rest:     {start, minutes} or null,              one break, at the same time each day
     subjects: [{id, name, who: [childId], how, times, minutes}]
   }
   how: 'each' (parent with one child), 'together' (parent with all of them at
   once) or 'own' (the child works alone, so the parent is free).
   locks = {sessionId: {day, start}} */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WeekSchedule = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STEP = 5, SLOTS = 24 * 60 / STEP, PARENT = 1;
  var DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  var LIMITS = { children: 5, subjects: 12, times: 14, minutesMin: 5, minutesMax: 240 };

  function childName(child, index) { return (child.name || '').trim() || 'Child ' + (index + 1); }
  function whole(n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n; }
  function onStep(n) { return whole(n) && n % STEP === 0; }

  /* Returns [{field, message}]. An empty list means build() can run. */
  function validate(input) {
    var errors = [];
    function add(field, message) { errors.push({ field: field, message: message }); }
    if (!input.children.length) add('children', 'Add at least one child.');
    if (input.children.length > LIMITS.children) add('children', 'This planner takes up to five children.');
    if (!input.days.length) add('days', 'Check at least one teaching day.');
    input.days.forEach(function (d) {
      var name = DAY_NAMES[d.day];
      if (!onStep(d.start) || !onStep(d.end)) add('day-' + d.day, name + ' needs a start and a finish time, in steps of 5 minutes.');
      else if (d.end <= d.start) add('day-' + d.day, name + ' has to finish after it starts.');
    });
    if (input.rest) {
      if (!onStep(input.rest.start)) add('rest-start', 'Give the break a start time, in steps of 5 minutes.');
      if (!onStep(input.rest.minutes) || input.rest.minutes < 5 || input.rest.minutes > 240) add('rest-minutes', 'Break length: use 5 to 240 minutes, in steps of 5.');
    }
    if (!input.subjects.length) add('subjects', 'Add at least one subject.');
    if (input.subjects.length > LIMITS.subjects) add('subjects', 'This planner takes up to 12 subjects.');
    input.subjects.forEach(function (s, i) {
      var name = (s.name || '').trim(), label = name || 'Subject ' + (i + 1);
      if (!name) add('name-' + s.id, label + ' needs a name.');
      if (!s.who.length) add('who-' + s.id, label + ': check who takes it.');
      if (!whole(s.times) || s.times < 1 || s.times > LIMITS.times) add('times-' + s.id, label + ': times a week can be 1 to 14.');
      if (!onStep(s.minutes) || s.minutes < LIMITS.minutesMin || s.minutes > LIMITS.minutesMax) add('minutes-' + s.id, label + ': use 5 to 240 minutes, in steps of 5.');
    });
    return errors;
  }

  /* Who takes each subject once a child is gone. With one child left the page has no "Who"
     boxes, so that child takes every subject. An empty list there could not be put right. */
  function whoAfter(subjects, children) {
    var left = children.map(function (c) { return c.id; });
    return subjects.map(function (s) {
      return left.length === 1 ? left.slice() : s.who.filter(function (id) { return left.indexOf(id) >= 0; });
    });
  }

  /* One session per lesson: a subject taught to each child gives each child a set. */
  function expand(input) {
    var bit = {}, groups = [], sessions = [];
    input.children.forEach(function (c, i) { bit[c.id] = 2 << i; });
    input.subjects.forEach(function (s) {
      var who = input.children.map(function (c) { return c.id; }).filter(function (id) { return s.who.indexOf(id) >= 0; });
      var together = s.how === 'together' && who.length > 1;
      (together ? [who] : who.map(function (id) { return [id]; })).forEach(function (ids) {
        var g = {
          index: groups.length, key: s.id + '|' + (together ? 'all' : ids[0]), subject: s.id, name: s.name.trim(), who: ids,
          kind: together ? 'together' : s.how === 'own' ? 'own' : 'each',
          minutes: s.minutes, len: s.minutes / STEP, times: s.times, mask: s.how === 'own' ? 0 : PARENT, items: []
        };
        ids.forEach(function (id) { g.mask |= bit[id]; });
        for (var n = 0; n < s.times; n++) {
          g.items.push(sessions.length);
          sessions.push({ id: g.key + '|' + n, group: g, number: n + 1 });
        }
        groups.push(g);
      });
    });
    return { groups: groups, sessions: sessions };
  }

  /* Small repeatable number source (mulberry32). */
  function numbers(seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function bits(n) { var c = 0; while (n) { c += n & 1; n >>= 1; } return c; }

  function makeProblem(input) {
    var P = expand(input);
    P.input = input;
    P.days = input.days.slice().sort(function (a, b) { return a.day - b.day; }).map(function (d) {
      var closed = new Uint8Array(SLOTS).fill(63), from = d.start / STEP, to = d.end / STEP, i;
      for (i = from; i < to; i++) closed[i] = 0;
      if (input.rest) {
        var a = input.rest.start / STEP, b = Math.min(SLOTS, a + input.rest.minutes / STEP);
        for (i = a; i < b; i++) closed[i] = 63;
      }
      var open = 0, run = 0, longest = 0;
      for (i = 0; i < SLOTS; i++) {
        if (closed[i]) run = 0; else { open++; run++; if (run > longest) longest = run; }
      }
      return { day: d.day, from: from, to: to, closed: closed, open: open, longest: longest };
    });
    P.open = P.days.reduce(function (n, d) { return n + d.open; }, 0);

    /* How uneven a set of days is, measured around the seven-day week. */
    var count = 1 << P.days.length, uneven = [], best = [];
    for (var m = 1; m < count; m++) {
      var at = P.days.filter(function (_, i) { return m >> i & 1; }).map(function (d) { return d.day; });
      uneven[m] = at.reduce(function (n, day, i) {
        var gap = i + 1 < at.length ? at[i + 1] - day : at[0] + 7 - day;
        return n + gap * gap;
      }, 0);
    }
    P.groups.forEach(function (g) {
      g.usable = 0;
      P.days.forEach(function (d, i) { if (d.longest >= g.len) g.usable |= 1 << i; });
      var usable = bits(g.usable);
      g.perDay = usable ? Math.ceil(g.times / usable) : 0;
      g.goal = Math.min(g.times, usable);
      var key = g.usable * 16 + g.goal;
      if (best[key] === undefined) {
        best[key] = Infinity;
        for (var k = 1; k < count; k++) if ((k & ~g.usable) === 0 && bits(k) === g.goal) best[key] = Math.min(best[key], uneven[k]);
      }
      g.best = best[key];
    });
    P.unevenness = function (g, mask) {
      if (!mask) return 0;
      var have = bits(mask);
      return have >= g.goal ? Math.max(0, uneven[mask] - g.best) : (g.goal - have) * 12;
    };
    P.people = input.children.length + 1;
    return P;
  }

  /* A week being worked on: where each session sits, and who is busy when. */
  function makeWeek(P) {
    var n = P.sessions.length;
    return {
      day: new Int8Array(n).fill(-1), at: new Int16Array(n),
      busy: P.days.map(function (d) { return d.closed.slice(); }),
      load: P.days.map(function () { return new Int16Array(P.people); }),
      count: P.groups.map(function () { return new Int8Array(P.days.length); }),
      mask: new Int16Array(P.groups.length)
    };
  }
  function copyWeek(w) {
    return {
      day: w.day.slice(), at: w.at.slice(), busy: w.busy.map(function (x) { return x.slice(); }),
      load: w.load.map(function (x) { return x.slice(); }), count: w.count.map(function (x) { return x.slice(); }), mask: w.mask.slice()
    };
  }
  function free(w, g, d, s) {
    if (s < 0 || s + g.len > SLOTS) return false;
    for (var i = s; i < s + g.len; i++) if (w.busy[d][i] & g.mask) return false;
    return true;
  }
  function put(P, w, i, d, s) {
    var g = P.sessions[i].group;
    for (var k = s; k < s + g.len; k++) w.busy[d][k] |= g.mask;
    for (var p = 0; p < P.people; p++) if (g.mask >> p & 1) w.load[d][p] += g.len;
    w.day[i] = d; w.at[i] = s; w.count[g.index][d]++; w.mask[g.index] |= 1 << d;
  }
  function take(P, w, i) {
    var g = P.sessions[i].group, d = w.day[i], s = w.at[i];
    if (d < 0) return;
    for (var k = s; k < s + g.len; k++) w.busy[d][k] &= ~g.mask;
    for (var p = 0; p < P.people; p++) if (g.mask >> p & 1) w.load[d][p] -= g.len;
    w.day[i] = -1;
    if (--w.count[g.index][d] === 0) w.mask[g.index] &= ~(1 << d);
  }

  /* Put one session in the best open place. Returns false if there is none. */
  function insert(P, w, i, random) {
    var g = P.sessions[i].group, bestCost = Infinity, bestDay = -1, bestAt = 0, usual = -1;
    g.items.some(function (j) { if (w.day[j] >= 0) { usual = w.at[j]; return true; } return false; });
    for (var d = 0; d < P.days.length; d++) {
      var day = P.days[d];
      if (w.count[g.index][d] >= g.perDay || day.longest < g.len) continue;
      var base = P.unevenness(g, w.mask[g.index] | 1 << d) * 5 + w.count[g.index][d] * 30;
      for (var p = 0; p < P.people; p++) if (g.mask >> p & 1) base += 40 * (w.load[d][p] + g.len) / day.open;
      if (random) base += random() * 12;
      var busy = w.busy[d];
      for (var s = day.from; s + g.len <= day.to; s++) {
        var clash = -1;
        for (var k = s + g.len - 1; k >= s; k--) if (busy[k] & g.mask) { clash = k; break; }
        if (clash >= 0) { s = clash; continue; }
        var cost = base + (s - day.from) * 0.25;
        if (usual >= 0) cost += Math.min(12, Math.abs(s - usual)) * 0.5;
        if (s > day.from && !(busy[s - 1] & g.mask)) cost += 4;
        if (cost < bestCost) { bestCost = cost; bestDay = d; bestAt = s; }
      }
    }
    if (bestDay < 0) return false;
    put(P, w, i, bestDay, bestAt);
    return true;
  }

  /* Lower is better. Lessons left out matter far more than anything else. */
  function score(P, w, home) {
    var total = 0, i, d, p;
    for (i = 0; i < P.sessions.length; i++) {
      if (w.day[i] < 0) total += 10000 * P.sessions[i].group.len;
      else if (home && home.day[i] >= 0 && (home.day[i] !== w.day[i] || home.at[i] !== w.at[i])) total += 200;
    }
    P.groups.forEach(function (g) {
      total += P.unevenness(g, w.mask[g.index]) * 12;
      var starts = [];
      g.items.forEach(function (j) { if (w.day[j] >= 0) starts.push(w.at[j]); });
      starts.sort(function (a, b) { return a - b; });
      var middle = starts[starts.length >> 1];
      starts.forEach(function (s) { total += Math.min(12, Math.abs(s - middle)) * 0.6; });
    });
    for (p = 0; p < P.people; p++) {
      var sum = 0;
      for (d = 0; d < P.days.length; d++) sum += w.load[d][p];
      for (d = 0; d < P.days.length; d++) {
        var off = w.load[d][p] - sum * P.days[d].open / P.open;
        total += off * off * 0.25;
        var left = w.load[d][p];
        for (i = P.days[d].from; left > 0; i++) {
          if (P.days[d].closed[i]) continue;
          if (w.busy[d][i] >> p & 1) left--; else total += p ? 3 : 0.5;
        }
      }
    }
    return total;
  }

  /* Hardest first: lessons that need more people, then longer ones. */
  function hardness(g) { return bits(g.mask) * 6 + (g.mask & PARENT ? 10 : 0) + g.len; }

  /* Take part of the week out, put it back another way, keep it if it is better. */
  function improve(P, w, fixed, home, rounds) {
    var random = numbers(2027), best = w, bestScore = score(P, w, home), n = P.sessions.length, stale = 0;
    if (P.sessions.every(function (_, i) { return fixed[i]; })) return best;
    for (var r = 0; r < rounds && stale < rounds / 2; r++) {
      var next = copyWeek(best), out = [], style = random(), i;
      var dayA = Math.floor(random() * P.days.length), dayB = Math.floor(random() * P.days.length);
      var person = 1 << Math.floor(random() * P.people), share = 0.1 + random() * 0.3;
      for (i = 0; i < n; i++) {
        if (fixed[i]) continue;
        var g = P.sessions[i].group, d = next.day[i];
        if (d < 0 || (style < 0.4 ? d === dayA || (d === dayB && random() < 0.5)
          : style < 0.7 ? random() < share
            : (g.mask & person) && (d === dayA || d === dayB || random() < 0.2))) {
          take(P, next, i);
          out.push({ i: i, rank: hardness(g) * (0.5 + random()) });
        }
      }
      if (!out.length) { stale++; continue; }
      out.sort(function (a, b) { return b.rank - a.rank || a.i - b.i; });
      for (i = 0; i < out.length; i++) insert(P, next, out[i].i, random);
      var s = score(P, next, home);
      if (s < bestScore - 1e-9) { best = next; bestScore = s; stale = 0; } else stale++;
    }
    return best;
  }

  function roundsFor(P) { return Math.max(200, Math.min(1800, Math.round(90000 / P.sessions.length))); }

  function fresh(P) {
    var w = makeWeek(P);
    P.sessions.map(function (s, i) { return { i: i, rank: hardness(s.group) }; })
      .sort(function (a, b) { return b.rank - a.rank || a.i - b.i; })
      .forEach(function (x) { insert(P, w, x.i, null); });
    return improve(P, w, new Uint8Array(P.sessions.length), null, roundsFor(P));
  }

  function lateFirst(P) { return function (a, b) { return hardness(P.sessions[b].group) - hardness(P.sessions[a].group) || a - b; }; }

  /* The first week, with the locked blocks moved in and only what they displace moved out. */
  function around(P, home, locks, released) {
    var w = makeWeek(P), fixed = new Uint8Array(P.sessions.length), out = [];
    P.sessions.forEach(function (s, i) {
      var lock = locks[s.id];
      if (!lock) return;
      var d = P.days.findIndex(function (x) { return x.day === lock.day; }), at = lock.start / STEP;
      if (d >= 0 && whole(at) && free(w, s.group, d, at)) { put(P, w, i, d, at); fixed[i] = 1; } else released.push(s.id);
    });
    P.sessions.forEach(function (s, i) {
      if (fixed[i]) return;
      var d = home.day[i];
      if (d >= 0 && w.count[s.group.index][d] < s.group.perDay && free(w, s.group, d, home.at[i])) put(P, w, i, d, home.at[i]);
      else out.push(i);
    });
    out.sort(lateFirst(P));
    var all = out.map(function (i) { return insert(P, w, i, null); }).every(Boolean);
    return { week: all ? w : improve(P, w, fixed, home, roundsFor(P)), fixed: fixed };
  }

  function build(input, locks) {
    var errors = validate(input);
    if (errors.length) return { errors: errors };
    var P = makeProblem(input), home = fresh(P), released = [], fixed = null, w = home;
    if (locks && Object.keys(locks).length) {
      var result = around(P, home, locks, released);
      w = result.week; fixed = result.fixed;
    }
    var blocks = P.sessions.map(function (s, i) {
      var g = s.group, placed = w.day[i] >= 0;
      return {
        id: s.id, subject: g.subject, name: g.name, who: g.who, kind: g.kind, minutes: g.minutes, number: s.number, times: g.times,
        placed: placed, day: placed ? P.days[w.day[i]].day : null, start: placed ? w.at[i] * STEP : null,
        locked: !!(fixed && fixed[i])
      };
    });
    var leftOver = blocks.filter(function (b) { return !b.placed; });
    var have = P.open * STEP;
    function need(person) {
      var total = 0;
      P.groups.forEach(function (g) { if (g.mask >> person & 1) total += g.minutes * g.times; });
      return { need: total, have: have, over: Math.max(0, total - have) };
    }
    return {
      errors: [], blocks: blocks, released: released,
      fits: leftOver.length === 0,
      leftOver: leftOver,
      leftOverMinutes: leftOver.reduce(function (n, b) { return n + b.minutes; }, 0),
      parent: need(0),
      children: input.children.map(function (c, i) { var x = need(i + 1); x.id = c.id; return x; }),
      tooLong: P.groups.filter(function (g) { return !g.usable; }).map(function (g) { return g.key; })
    };
  }

  /* Start times a parent may move a block to. Unlocked blocks in the way are
     fine, because the week is rebuilt around the move. */
  function openStarts(input, locks, id, day) {
    var P = makeProblem(input), w = makeWeek(P), d = P.days.findIndex(function (x) { return x.day === day; });
    var me = P.sessions.filter(function (s) { return s.id === id; })[0], starts = [];
    if (d < 0 || !me) return starts;
    P.sessions.forEach(function (s, i) {
      var lock = locks[s.id];
      if (!lock || s.id === id || lock.day !== day) return;
      if (free(w, s.group, d, lock.start / STEP)) put(P, w, i, d, lock.start / STEP);
    });
    for (var s = P.days[d].from; s + me.group.len <= P.days[d].to; s++) if (free(w, me.group, d, s)) starts.push(s * STEP);
    return starts;
  }

  return { build: build, validate: validate, openStarts: openStarts, whoAfter: whoAfter, childName: childName, DAY_NAMES: DAY_NAMES, LIMITS: LIMITS, STEP: STEP };
});
