/* Math sheet maker: problems, answers and sheet codes. No page access here,
   so tests/math_sheet.test.js can run it in Node (hq#2823).

   A printed sheet code must keep making the same sheet. If you change how
   problems are listed, drawn or ordered, raise VERSION and keep the old way
   for old codes. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MathSheet = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = 1;
  var OPS = ['add', 'sub', 'mul', 'div'];
  var SIGN = { add: '+', sub: '\u2212', mul: '\u00d7', div: '\u00f7' };
  var NAME = { add: 'Addition', sub: 'Subtraction', mul: 'Multiplication', div: 'Division' };
  var MIN_COUNT = 20;
  var MAX_COUNT = 60;
  var SEEDS = 1 << 20;
  var MAX_FACT = 12;

  /* a is the first number and b the second. For division, a is the number you
     divide by and b is the answer. */
  var LIMITS = {
    add: { a: [0, 999], b: [0, 999] },
    sub: { a: [0, 999], b: [0, 999] },
    mul: { a: [0, 99], b: [0, 99] },
    div: { a: [1, 99], b: [0, 99] }
  };
  var FIELD = {
    add: { a: 'the first number', b: 'the second number' },
    sub: { a: 'the first number', b: 'the number you take away' },
    mul: { a: 'the first number', b: 'the second number' },
    div: { a: 'the number you divide by', b: 'the answer' }
  };

  function defaults() {
    return {
      ops: ['mul'],
      add: { a: [0, 10], b: [0, 10] },
      sub: { a: [0, 20], b: [0, 10], negatives: false },
      mul: { a: [1, 12], b: [1, 12], facts: [] },
      div: { a: [1, 12], b: [1, 12], facts: [], remainders: false },
      count: 30,
      stacked: false,
      large: false
    };
  }

  function hasFacts(op, s) { return (op === 'mul' || op === 'div') && s[op].facts.length > 0; }

  /* Returns a list of { op, field, message }. Empty means the settings work. */
  function validate(s) {
    var errors = [];
    function add(op, field, message) { errors.push({ op: op, field: field, message: message }); }
    if (!s.ops.length) add(null, 'ops', 'Pick at least one operation.');
    if (!Number.isInteger(s.count) || s.count < MIN_COUNT || s.count > MAX_COUNT) {
      add(null, 'count', 'Choose from ' + MIN_COUNT + ' to ' + MAX_COUNT + ' problems, as a whole number.');
    }
    s.ops.forEach(function (op) {
      var ok = true;
      if (hasFacts(op, s) && !s[op].facts.every(function (f) { return Number.isInteger(f) && f >= LIMITS[op].a[0] && f <= MAX_FACT; })) {
        add(op, 'facts', 'Pick facts from ' + LIMITS[op].a[0] + ' to ' + MAX_FACT + '.');
      }
      ['a', 'b'].forEach(function (side) {
        if (side === 'a' && hasFacts(op, s)) return;
        var range = s[op][side];
        var limit = LIMITS[op][side];
        var bad = range.some(function (n) { return !Number.isInteger(n) || n < limit[0] || n > limit[1]; });
        if (bad) {
          ok = false;
          add(op, side, 'For ' + FIELD[op][side] + ', use whole numbers from ' + limit[0] + ' to ' + limit[1] + '.');
        } else if (range[0] > range[1]) {
          ok = false;
          add(op, side, 'For ' + FIELD[op][side] + ', the "from" number is bigger than the "to" number.');
        }
      });
      if (ok && op === 'sub' && !s.sub.negatives && s.sub.b[0] > s.sub.a[1]) {
        add(op, 'b', 'Every answer here would be below zero. Use smaller numbers to take away, or allow answers below zero.');
      }
    });
    return errors;
  }

  function inRange(n, r) { return n >= r[0] && n <= r[1]; }

  /* Every different problem the settings allow, as numbers (left * 10000 + right).
     3 + 4 and 4 + 3 count as the same problem, and so do 3 x 4 and 4 x 3. */
  function pool(op, s) {
    var o = s[op];
    var out = [];
    var a, b, r;
    if (op === 'add' || (op === 'mul' && !hasFacts(op, s))) {
      for (a = o.a[0]; a <= o.a[1]; a++) {
        for (b = o.b[0]; b <= o.b[1]; b++) {
          if (b < a && inRange(b, o.a) && inRange(a, o.b)) continue;
          out.push(a * 10000 + b);
        }
      }
    } else if (op === 'mul') {
      o.facts.forEach(function (f) {
        for (b = o.b[0]; b <= o.b[1]; b++) {
          if (b < f && o.facts.indexOf(b) >= 0 && inRange(f, o.b)) continue;
          out.push(f * 10000 + b);
        }
      });
    } else if (op === 'sub') {
      for (a = o.a[0]; a <= o.a[1]; a++) {
        for (b = o.b[0]; b <= o.b[1]; b++) {
          if (b > a && !o.negatives) break;
          out.push(a * 10000 + b);
        }
      }
    } else {
      var divisors = o.facts;
      if (!divisors.length) {
        divisors = [];
        for (a = o.a[0]; a <= o.a[1]; a++) divisors.push(a);
      }
      divisors.forEach(function (d) {
        for (b = o.b[0]; b <= o.b[1]; b++) {
          for (r = 0; r < (o.remainders ? d : 1); r++) out.push((d * b + r) * 10000 + d);
        }
      });
    }
    return out;
  }

  function canFlip(op, s, a, b) {
    if (op === 'mul' && hasFacts(op, s)) return true;
    if (op !== 'add' && op !== 'mul') return false;
    return inRange(b, s[op].a) && inRange(a, s[op].b);
  }

  function solve(op, a, b) {
    if (op === 'add') return { answer: a + b, remainder: 0 };
    if (op === 'sub') return { answer: a - b, remainder: 0 };
    if (op === 'mul') return { answer: a * b, remainder: 0 };
    return { answer: Math.floor(a / b), remainder: a % b };
  }

  function answerText(p) {
    var n = p.answer < 0 ? '\u2212' + (-p.answer) : String(p.answer);
    return p.remainder ? n + ' R ' + p.remainder : n;
  }

  /* mulberry32, a small public domain generator: the same seed gives the same
     numbers in every browser. */
  function randomFrom(seed) {
    var t = seed >>> 0;
    return function (n) {
      t = (t + 0x6D2B79F5) >>> 0;
      var x = Math.imul(t ^ (t >>> 15), t | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return Math.floor((((x ^ (x >>> 14)) >>> 0) / 4294967296) * n);
    };
  }

  /* Draws from 0 to size - 1 with no repeats, without copying a big list. */
  function drawer(size, rand) {
    var moved = new Map();
    var left = size;
    return function () {
      var i = rand(left);
      left--;
      var hit = moved.has(i) ? moved.get(i) : i;
      moved.set(i, moved.has(left) ? moved.get(left) : left);
      return hit;
    };
  }

  function shuffle(list, rand) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = rand(i + 1);
      var keep = list[i];
      list[i] = list[j];
      list[j] = keep;
    }
    return list;
  }

  /* { problems, poolSize }. Nothing repeats until every problem the settings
     allow has been used once. Operations get an even share while they last. */
  function build(s, seed) {
    var rand = randomFrom(seed);
    var ops = OPS.filter(function (op) { return s.ops.indexOf(op) >= 0; });
    var pools = ops.map(function (op) { return pool(op, s); });
    var poolSize = pools.reduce(function (n, p) { return n + p.length; }, 0);
    if (!poolSize) throw new Error('These settings leave no problems to print.');
    var problems = [];
    while (problems.length < s.count) {
      var want = Math.min(s.count - problems.length, poolSize);
      var draws = pools.map(function (p) { return { left: p.length, next: drawer(p.length, rand) }; });
      var turn = rand(ops.length);
      var round = [];
      var last = problems[problems.length - 1];
      while (round.length < want) {
        var k = turn++ % ops.length;
        if (!draws[k].left) continue;
        draws[k].left--;
        var code = pools[k][draws[k].next()];
        var key = ops[k] + code;
        if (want === 1 && poolSize > 1 && last && last.key === key) continue;
        round.push({ op: ops[k], key: key, a: Math.floor(code / 10000), b: code % 10000 });
      }
      shuffle(round, rand);
      if (last && round.length > 1 && last.key === round[0].key) round.push(round.shift());
      problems = problems.concat(round);
    }
    problems.forEach(function (p) {
      if (p.a !== p.b && canFlip(p.op, s, p.a, p.b) && rand(2)) {
        var keep = p.a;
        p.a = p.b;
        p.b = keep;
      }
      var done = solve(p.op, p.a, p.b);
      p.answer = done.answer;
      p.remainder = done.remainder;
    });
    return { problems: problems, poolSize: poolSize };
  }

  function listWords(words) {
    if (words.length < 2) return words.join('');
    return words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1];
  }

  function title(s) {
    var ops = OPS.filter(function (op) { return s.ops.indexOf(op) >= 0; });
    if (ops.length > 2) return 'Mixed practice';
    if (ops.length === 2) return 'Mixed practice: ' + listWords(ops.map(function (op) { return NAME[op].toLowerCase(); }));
    if (!hasFacts(ops[0], s)) return NAME[ops[0]];
    var facts = s[ops[0]].facts;
    if (facts.length > 6) return NAME[ops[0]] + ' facts';
    return NAME[ops[0]] + ': ' + listWords(facts.map(function (f) { return f + 's'; }));
  }

  /* Sheet codes. Settings and seed as bits, then a 10 bit check, written in
     letters and digits that are hard to mix up on paper (no I, L, O or U). */
  var ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  var WIDTHS = [4, 5, 7, 10];

  function crc10(bits) {
    var crc = 0x155;
    for (var i = 0; i < bits.length; i++) {
      var top = ((crc >> 9) & 1) ^ (bits[i] === '1' ? 1 : 0);
      crc = (crc << 1) & 0x3FF;
      if (top) crc ^= 0x233;
    }
    return crc;
  }

  function bin(n, width) {
    var t = n.toString(2);
    while (t.length < width) t = '0' + t;
    return t;
  }

  function packNumbers(nums) {
    var max = Math.max.apply(null, nums);
    var w = 0;
    while (max >= 1 << WIDTHS[w]) w++;
    return bin(w, 2) + nums.map(function (n) { return bin(n, WIDTHS[w]); }).join('');
  }

  function encode(s, seed) {
    if (validate(s).length) throw new Error('Fix the settings first.');
    var bits = bin(VERSION, 3);
    OPS.forEach(function (op) { bits += s.ops.indexOf(op) >= 0 ? '1' : '0'; });
    OPS.forEach(function (op) {
      if (s.ops.indexOf(op) < 0) return;
      var o = s[op];
      if (op === 'sub') bits += o.negatives ? '1' : '0';
      if (op === 'div') bits += o.remainders ? '1' : '0';
      if (op === 'add' || op === 'sub') { bits += packNumbers(o.a.concat(o.b)); return; }
      if (hasFacts(op, s)) {
        bits += '1';
        for (var f = 0; f <= MAX_FACT; f++) bits += o.facts.indexOf(f) >= 0 ? '1' : '0';
        bits += packNumbers(o.b);
      } else {
        bits += '0' + packNumbers(o.a.concat(o.b));
      }
    });
    bits += bin(s.count - MIN_COUNT, 6) + (s.stacked ? '1' : '0') + (s.large ? '1' : '0') + bin(seed, 20);
    while (bits.length % 5) bits += '0';
    bits += bin(crc10(bits), 10);
    var text = '';
    for (var i = 0; i < bits.length; i += 5) text += ALPHABET[parseInt(bits.slice(i, i + 5), 2)];
    return text.match(/.{1,4}/g).join('-');
  }

  /* { settings, seed }, or null when the code is not one of ours. */
  function decode(text) {
    var clean = String(text).toUpperCase().replace(/[\s\-\u2010-\u2015\u2212]/g, '')
      .replace(/O/g, '0').replace(/[IL]/g, '1');
    if (clean.length < 9 || clean.length > 60) return null;
    var bits = '';
    for (var i = 0; i < clean.length; i++) {
      var v = ALPHABET.indexOf(clean[i]);
      if (v < 0) return null;
      bits += bin(v, 5);
    }
    var body = bits.slice(0, -10);
    if (crc10(body) !== parseInt(bits.slice(-10), 2)) return null;
    var at = 0;
    function take(width) {
      if (at + width > body.length) throw new Error('short');
      var n = parseInt(body.slice(at, at + width), 2);
      at += width;
      return n;
    }
    function numbers(count) {
      var width = WIDTHS[take(2)];
      var out = [];
      while (out.length < count) out.push(take(width));
      return out;
    }
    try {
      if (take(3) !== VERSION) return null;
      var s = defaults();
      s.ops = OPS.filter(function () { return take(1); });
      s.ops.forEach(function (op) {
        var o = s[op];
        if (op === 'sub') o.negatives = !!take(1);
        if (op === 'div') o.remainders = !!take(1);
        if ((op === 'mul' || op === 'div') && take(1)) {
          for (var f = 0; f <= MAX_FACT; f++) if (take(1)) o.facts.push(f);
          o.b = numbers(2);
        } else {
          var n = numbers(4);
          o.a = n.slice(0, 2);
          o.b = n.slice(2);
        }
      });
      s.count = MIN_COUNT + take(6);
      s.stacked = !!take(1);
      s.large = !!take(1);
      var seed = take(20);
      if (validate(s).length || encode(s, seed).replace(/-/g, '') !== clean) return null;
      return { settings: s, seed: seed };
    } catch (e) {
      return null;
    }
  }

  /* How a sheet is cut into pages. Row heights and type sizes are in 1/96 inch and leave room on
     both US Letter and A4 inside half inch margins; see sheet.css. */
  function layout(s) {
    if (s.large) {
      return {
        problems: s.stacked ? { cols: 4, perPage: 20, row: 158, size: 28 } : { cols: 2, perPage: 20, row: 78, size: 30 },
        key: { cols: 2, perPage: 40, row: 39, size: 24 }
      };
    }
    var cols = s.stacked ? (s.count <= 20 ? 4 : s.count <= 30 ? 5 : 6) : (s.count <= 40 ? 2 : 3);
    var rows = Math.ceil(s.count / cols);
    var keyCols = s.count <= 30 ? 2 : 3;
    return {
      problems: { cols: cols, perPage: s.count, row: Math.min(Math.floor(790 / rows), s.stacked ? 158 : 80), size: cols === 6 ? 18 : 20 },
      key: { cols: keyCols, perPage: s.count, row: Math.min(Math.floor(790 / Math.ceil(s.count / keyCols)), 44), size: 15 }
    };
  }

  function pages(list, perPage) {
    var out = [];
    for (var i = 0; i < list.length; i += perPage) out.push(list.slice(i, i + perPage));
    return out;
  }

  return {
    OPS: OPS, SIGN: SIGN, NAME: NAME, LIMITS: LIMITS, SEEDS: SEEDS, MAX_FACT: MAX_FACT,
    MIN_COUNT: MIN_COUNT, MAX_COUNT: MAX_COUNT,
    defaults: defaults, validate: validate, pool: pool, build: build, solve: solve,
    answerText: answerText, title: title, encode: encode, decode: decode, layout: layout, pages: pages
  };
});
