/* Word search maker (hq#2892). No DOM here, so node can test it.
   Same words, size, level and puzzle number always give the same puzzle. */
(function (root, make) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.WordSearch = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SIZES = { small: 10, medium: 14, large: 18 };
  var MAX_WORDS = 20;
  var MAX_NUMBER = 9999;
  var LONGEST = SIZES.large;
  /* [row step, column step]. Easy uses the first two. */
  var DIRS = [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1]];
  var ROUTE = ['across', 'down', 'diagonal, down and right', 'diagonal, up and right',
    'across, backward', 'up', 'diagonal, up and left', 'diagonal, down and left'];
  var TRIES = 60;
  var COMMON = 'EEEEEAAAAIIIOOOTTTNNNRRRSSSLLLDDUUCCMMPPHHGGBBFFYYWWKKVVJXQZ';

  /* Words the filler letters must never spell, kept unreadable in the source:
     each is spelled backward, moved 7 letters along, then the list is base64. */
  var HIDDEN = 'U0hVSCBaQlVIIExaWUggWlpIIFpTU0hJIEtZSEFaSEkgT0pBUEkgRktWVlNJIFJKVlNTVkkgSVZWSSBZTE5OQkkgVEJJIEFBQkkgVVZZSUhKIFJVUE9KIEFQU0ogTFVQSEpWSiBSSlZKIFZVVkogVVZWSiBXSFlKIFZTQkogVEJKIEFVQkogVVRISyBSSlBLIFZLU1BLIExPSkJWSyBJVEJLIExSRksgTkhNIEFZSE0gRkFBSE0gUkpNIFJKQk0gUkJNIFdUUE4gUlZWTiBTU0xPIFVQVllMTyBZTFNBUE8gTFZPIFZUVk8gWUxSVlZPIEZVWVZPIFdUQk8gQVZQS1AgQVpMSlVQIEdHUFEgWUxLVlEgTFJQUiBTU1BSIFJSUiBaRlIgSFBJSFMgVkhNVFMgWUxaVlMgTEtZTFQgT0FMVCBIS1lMUFQgTVNQVCBBWkxTVlQgVVZZVlQgWUxLWUJUIEtMUkhVIFBHSFUgVllOTFUgSE5OUFUgWUxOTlBVIExTV1dQVSBMS0JVIEZOWVYgVktMVyBMTFcgVlFMS1VMVyBaUFVMVyBSQk9XIFdUUFcgWlpQVyBWVlcgVVlWVyBSSlBZVyBGWlpCVyBIQUJXIFZBQlcgWUxMQlggTFdIWSBBWlBXSFkgS1lIQUxZIExaWlBMT0paIFRCQVZZSlogVUxUTFogRUxaIEFQT1ogQU9aIFJVSFJaIE5IU1ogQUJTWiBBVlVaIEdIV1ogVFlMV1ogSlBXWiBCTUFaIEtQV0JBWiBMS1BKUEJaIExTSlBBWkxBIEFQQSBZTFpaVkEgRlVVSFlBIEtZQkEgQUhEQSBGU05CIEhVUE5IQyBMV0hDIEhOWUxDIFJVSEQgTFlWT0QgV1ZEIE1BRA==';
  var blocked = null;
  function blockedWords() {
    if (!blocked) {
      blocked = atob(HIDDEN).split(' ').map(function (w) {
        return w.split('').reverse().map(function (c) {
          return String.fromCharCode((c.charCodeAt(0) - 65 + 19) % 26 + 65);
        }).join('');
      });
    }
    return blocked;
  }

  /* Reading the list ---------------------------------------------------- */

  var SPELLED = { '\u00c6': 'AE', '\u0152': 'OE', '\u00d8': 'O', '\u0141': 'L', '\u0110': 'D', '\u00d0': 'D', '\u00de': 'TH', '\u1e9e': 'SS' };
  /* Spaces, hyphens, dashes, apostrophes, quotes and end marks are left out of the grid. */
  var SKIP = /[\s\-\u2010-\u2015\u2212'\u2018\u2019\u201b\u02bc\u00b4`"\u201c\u201d.!?:()\u00b7]/;

  /* The capital letters a typed word puts in the grid, or null if it holds anything else.
     Accents come off, but the Spanish N with a tilde stays: it is its own letter. */
  function fold(text) {
    var out = '';
    var chars = Array.from(text.normalize('NFKC'));
    for (var i = 0; i < chars.length; i++) {
      if (SKIP.test(chars[i])) continue;
      var up = chars[i].toUpperCase().normalize('NFC');
      if (up === '\u00d1') { out += up; continue; }
      up = up.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      up = SPELLED[up] || up;
      if (!/^[A-Z]*$/.test(up)) return null;
      out += up;
    }
    return out;
  }

  function shorten(text) {
    var chars = Array.from(text);
    return chars.length > 40 ? chars.slice(0, 37).join('') + '...' : text;
  }

  /* Splits the box into words to use and words left out, each with a reason. */
  function readList(text, size) {
    var n = SIZES[size];
    var words = [];
    var out = [];
    var seen = Object.create(null);
    String(text).replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, '').split(/[\r\n\t,;\u2028\u2029\u2022]+/).forEach(function (part) {
      var typed = part.replace(/^\s*(?:\d{1,3}[.)]\s*|[-*\u2013]\s+)/, '').replace(/\s+/g, ' ').replace(/([-'.!?])\1+/g, '$1').trim();
      if (!typed) {
        if (part.trim()) out.push({ text: shorten(part.trim()), why: 'letters' });
        return;
      }
      var show = shorten(typed);
      var letters = fold(typed);
      if (!letters) { out.push({ text: show, why: letters === null ? 'symbols' : 'letters' }); return; }
      if (typed.split(' ').length > 3) { out.push({ text: show, why: 'phrase' }); return; }
      if (letters.length === 1) { out.push({ text: show, why: 'single' }); return; }
      if (seen[letters]) { out.push({ text: show, why: 'repeat', other: seen[letters] }); return; }
      if (letters.length > n) { out.push({ text: show, why: 'long', length: letters.length }); return; }
      if (words.length === MAX_WORDS) { out.push({ text: show, why: 'extra' }); return; }
      seen[letters] = show;
      words.push({ text: show, letters: letters });
    });
    return { words: words, out: out };
  }

  /* Which words get their own place ------------------------------------- */

  function backward(s) { return s.split('').reverse().join(''); }

  /* Every place w reads inside host, either way. A palindrome counts once. */
  function insideOf(w, host) {
    var rev = backward(w);
    var found = [];
    for (var i = 0; i + w.length <= host.length; i++) {
      var piece = host.substr(i, w.length);
      if (piece === w) found.push({ at: i, forward: true });
      else if (piece === rev) found.push({ at: i, forward: false });
    }
    return found;
  }

  /* A word already spelled inside one longer word is found there, because a place of its
     own would put it in the grid twice. One that would show up twice anyway is left out. */
  function plan(words, easy) {
    var hosts = [];
    var nested = [];
    var out = [];
    words.slice().sort(function (a, b) {
      return b.letters.length - a.letters.length || (a.letters < b.letters ? -1 : 1);
    }).forEach(function (w) {
      var hits = [];
      hosts.forEach(function (h) {
        insideOf(w.letters, h.letters).forEach(function (hit) { hit.host = h; hits.push(hit); });
      });
      if (!hits.length) hosts.push(w);
      else if (hits.length > 1) out.push({ text: w.text, why: 'twice', other: hits[0].host.text, other2: hits[1].host.text });
      else if (easy && !hits[0].forward) out.push({ text: w.text, why: 'backward', other: hits[0].host.text, whole: hits[0].host.letters.length === w.letters.length });
      else nested.push({ word: w, host: hits[0].host, at: hits[0].at, forward: hits[0].forward });
    });
    return { hosts: hosts, nested: nested, out: out };
  }

  /* Making the grid ----------------------------------------------------- */

  function dice(text) {
    var h = 2166136261;
    for (var i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return function (n) {
      h = (h + 0x6D2B79F5) | 0;
      var t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) % n;
    };
  }
  function shuffle(list, roll) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = roll(i + 1);
      var t = list[i];
      list[i] = list[j];
      list[j] = t;
    }
    return list;
  }

  /* Letter tree of the listed words and the blocked words. */
  function tree(words) {
    var top = {};
    function add(s, mark) {
      var node = top;
      for (var i = 0; i < s.length; i++) node = node[s[i]] || (node[s[i]] = {});
      node[mark] = s;
    }
    /* To the eye an N with a tilde still spells the word, so block those spellings too. */
    function addBad(done, rest) {
      if (!rest) { add(done, 'bad'); return; }
      addBad(done + rest[0], rest.slice(1));
      if (rest[0] === 'N') addBad(done + '\u00d1', rest.slice(1));
    }
    blockedWords().forEach(function (w) { addBad('', w); });
    words.forEach(function (w) { add(w.letters, 'word'); });
    return top;
  }

  function spot(r, c, dir, length) {
    return { r: r, c: c, dir: dir, length: length, r2: r + DIRS[dir][0] * (length - 1), c2: c + DIRS[dir][1] * (length - 1) };
  }
  function sameCells(a, b) {
    return (a.r === b.r && a.c === b.c && a.r2 === b.r2 && a.c2 === b.c2) ||
      (a.r === b.r2 && a.c === b.c2 && a.r2 === b.r && a.c2 === b.c);
  }
  function holds(place, r, c) {
    var d = DIRS[place.dir];
    var k = d[0] ? (r - place.r) * d[0] : (c - place.c) * d[1];
    return k >= 0 && k < place.length && place.r + d[0] * k === r && place.c + d[1] * k === c;
  }

  function Board(n, top) {
    this.n = n;
    this.top = top;
    this.cells = new Array(n * n).fill('');
    this.places = {};   // letters of a listed word: its one place
    this.hosts = [];
  }
  /* True when nothing through this cell spells a listed word out of its place, or a blocked
     word. A blocked word wholly inside one word the visitor typed is part of that word. */
  Board.prototype.clean = function (r, c) {
    var n = this.n;
    for (var d = 0; d < 8; d++) {
      var dr = DIRS[d][0];
      var dc = DIRS[d][1];
      for (var back = 0; back < LONGEST; back++) {
        var r0 = r - dr * back;
        var c0 = c - dc * back;
        if (r0 < 0 || c0 < 0 || r0 >= n || c0 >= n || !this.cells[r0 * n + c0]) break;
        var node = this.top;
        for (var k = 0; ; k++) {
          var rr = r0 + dr * k;
          var cc = c0 + dc * k;
          if (rr < 0 || cc < 0 || rr >= n || cc >= n) break;
          node = node[this.cells[rr * n + cc]];
          if (!node) break;
          if (k < back || !(node.word || node.bad)) continue;
          var hit = spot(r0, c0, d, k + 1);
          if (node.word && !(this.places[node.word] && sameCells(this.places[node.word], hit))) return false;
          if (node.bad && !this.hosts.some(function (h) { return holds(h, hit.r, hit.c) && holds(h, hit.r2, hit.c2); })) return false;
        }
      }
    }
    return true;
  };
  /* Puts a word and the words nested in it on the board, or changes nothing. */
  Board.prototype.put = function (word, inner, r, c, dir) {
    var n = this.n;
    var place = spot(r, c, dir, word.letters.length);
    if (place.r2 < 0 || place.c2 < 0 || place.r2 >= n || place.c2 >= n) return false;
    var wrote = [];
    var k;
    for (k = 0; k < place.length; k++) {
      var i = (r + DIRS[dir][0] * k) * n + c + DIRS[dir][1] * k;
      if (this.cells[i] && this.cells[i] !== word.letters[k]) return false;
      if (!this.cells[i]) wrote.push([i, word.letters[k]]);
    }
    var self = this;
    this.places[word.letters] = place;
    inner.forEach(function (x) {
      var length = x.word.letters.length;
      var from = x.forward ? x.at : x.at + length - 1;
      self.places[x.word.letters] = spot(r + DIRS[dir][0] * from, c + DIRS[dir][1] * from, x.forward ? dir : (dir + 4) % 8, length);
    });
    this.hosts.push(place);
    wrote.forEach(function (w) { self.cells[w[0]] = w[1]; });
    var ok = wrote.length > 0;
    for (k = 0; ok && k < wrote.length; k++) ok = this.clean(Math.floor(wrote[k][0] / n), wrote[k][0] % n);
    if (ok) return true;
    wrote.forEach(function (w) { self.cells[w[0]] = ''; });
    this.hosts.pop();
    delete this.places[word.letters];
    inner.forEach(function (x) { delete self.places[x.word.letters]; });
    return false;
  };
  Board.prototype.fill = function (letters, roll) {
    for (var i = 0; i < this.cells.length; i++) {
      if (this.cells[i]) continue;
      var tried = {};
      var done = false;
      var order = shuffle(letters.slice(), roll);
      for (var j = 0; j < order.length && !done; j++) {
        if (tried[order[j]]) continue;
        tried[order[j]] = true;
        this.cells[i] = order[j];
        done = this.clean(Math.floor(i / this.n), i % this.n);
      }
      if (!done) return false;
    }
    return true;
  };

  /* One go at placing every word. Later goes pack words together by crossing them. */
  function attempt(n, top, planned, easy, pack, roll) {
    var board = new Board(n, top);
    var left = [];
    planned.hosts.forEach(function (word) {
      var inner = planned.nested.filter(function (x) { return x.host === word; });
      var spots = [];
      var ways = shuffle(easy ? [0, 1] : [0, 1, 2, 3, 4, 5, 6, 7], roll);
      ways.forEach(function (dir, rank) {
        for (var i = 0; i < n * n; i++) {
          var r = Math.floor(i / n);
          var c = i % n;
          var end = spot(r, c, dir, word.letters.length);
          if (end.r2 < 0 || end.c2 < 0 || end.r2 >= n || end.c2 >= n) continue;
          var shared = 0;
          for (var k = 0; k < word.letters.length; k++) {
            var have = board.cells[(r + DIRS[dir][0] * k) * n + c + DIRS[dir][1] * k];
            if (!have) continue;
            if (have !== word.letters[k]) { shared = -1; break; }
            shared++;
          }
          if (shared >= 0) spots.push({ r: r, c: c, dir: dir, rank: pack ? -shared : rank });
        }
      });
      shuffle(spots, roll);
      spots.sort(function (a, b) { return a.rank - b.rank; });
      if (!spots.some(function (s) { return board.put(word, inner, s.r, s.c, s.dir); })) left.push(word);
    });
    return { board: board, left: left };
  }

  function build(options) {
    var n = SIZES[options.size];
    var easy = options.level !== 'hard';
    var list = readList(options.text, options.size);
    var words = list.words;
    var noRoom = [];
    var planned;
    var made = null;
    var roll = dice([options.number, options.size, easy ? 'easy' : 'hard'].concat(words.map(function (w) { return w.letters; }).sort()).join(' '));

    while (words.length && !made) {
      planned = plan(words, easy);
      var top = tree(planned.hosts.concat(planned.nested.map(function (x) { return x.word; })));
      var letters = (COMMON + planned.hosts.map(function (w) { return w.letters; }).join('')).split('');
      var best = null;
      for (var t = 0; t < TRIES && !(best && !best.left.length); t++) {
        var go = attempt(n, top, planned, easy, t >= TRIES / 3, roll);
        if ((!best || go.left.length < best.left.length) && go.board.fill(letters, roll)) best = go;
      }
      if (best && !best.left.length) made = best.board;
      else {
        /* Something has no room. Take it out, then plan again: a word that was nested in it,
           or left out because of it, may now need a place of its own. */
        var gone = best ? best.left : [planned.hosts[planned.hosts.length - 1]];
        noRoom = noRoom.concat(gone);
        words = words.filter(function (w) { return gone.indexOf(w) < 0; });
      }
    }

    var out = list.out.concat(made ? planned.out : [], noRoom.map(function (w) { return { text: w.text, why: 'room' }; }));
    if (!made) return { n: n, rows: [], words: [], out: out };
    var rows = [];
    for (var r = 0; r < n; r++) rows.push(made.cells.slice(r * n, r * n + n).join(''));
    return {
      n: n,
      rows: rows,
      out: out,
      words: words.filter(function (w) { return made.places[w.letters]; }).map(function (w) {
        var p = made.places[w.letters];
        var home = planned.nested.filter(function (x) { return x.word === w; })[0];
        return { text: w.text, letters: w.letters, row: p.r + 1, col: p.c + 1, endRow: p.r2 + 1, endCol: p.c2 + 1, route: ROUTE[p.dir], inside: home ? home.host.text : '' };
      })
    };
  }

  /* Plain sentences for a word that is not in the puzzle. */
  function reason(o, size) {
    var n = SIZES[size];
    switch (o.why) {
      case 'letters': return 'has no letters in it.';
      case 'symbols': return 'has a number, a symbol or a letter from another alphabet. The grid holds only the letters A to Z and the Spanish \u00d1.';
      case 'phrase': return 'is more than three words in a row. Put a comma or a new line between words.';
      case 'single': return 'is one letter, which would show up all over the grid.';
      case 'repeat': return 'has the same letters as "' + o.other + '", which is already in the list.';
      case 'long': return 'has ' + o.length + ' letters. This grid holds words of up to ' + n + '.' +
        (o.length <= LONGEST ? ' Pick a larger grid to keep it.' : '');
      case 'extra': return 'is past the limit of ' + MAX_WORDS + ' words.';
      case 'backward': return (o.whole ? 'is "' + o.other + '" spelled backward' : 'reads backward inside "' + o.other + '"') + ', and the easy puzzle has no backward words. Pick hard to keep both.';
      case 'twice': return 'would be in the grid twice, ' + (o.other === o.other2 ? 'both times inside "' + o.other + '".' : 'inside "' + o.other + '" and "' + o.other2 + '".');
      default: return 'did not fit with the other words. Try ' + (n < LONGEST ? 'a larger grid, ' : '') + 'fewer words or a new puzzle.';
    }
  }

  /* A line with a space in it goes in the grid as one long word. Right for ice cream, wrong
     for three spelling words typed on one line, so the page says which lines it joined. */
  function together(words) {
    var joined = words.filter(function (w) { return /\s/.test(w.text); }).map(function (w) { return w.text + ' is ' + w.letters; });
    return joined.length ? 'In the grid as one word: ' + joined.join(', ') + '. If you meant separate words, put a comma or a new line between them.' : '';
  }

  return { together: together, SIZES: SIZES, MAX_WORDS: MAX_WORDS, MAX_NUMBER: MAX_NUMBER, fold: fold, readList: readList, build: build, reason: reason, blockedWords: blockedWords };
});
