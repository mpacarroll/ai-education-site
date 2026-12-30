/* Flash card maker (hq#2968). No DOM here, so node can test it.
   Reads the list, and works out where each card goes on each side of the paper. */
(function (root, make) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.FlashCards = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_CARDS = 150;
  /* Every length is in units of 1/96 inch. */
  var PAPERS = { letter: { w: 816, h: 1056 }, a4: { w: 210 / 25.4 * 96, h: 297 / 25.4 * 96 } };
  /* Each grid is 7 inches wide, with an even number of columns, so a fold-over card can
     take two places side by side. All of them fit both papers with half an inch to spare. */
  var SIZES = {
    small: { w: 168, h: 192, cols: 4, rows: 5, big: 60 },
    medium: { w: 336, h: 192, cols: 2, rows: 5, big: 72 },
    large: { w: 336, h: 312, cols: 2, rows: 3, big: 104 }
  };

  /* Reading the list ---------------------------------------------------- */

  var NAMES = { tab: 'tab', equals: 'equals sign', dash: 'dash with a space on each side', comma: 'comma' };
  var FIND = { tab: /\t/g, equals: /=+>?/g, dash: /[ \u00a0][-\u2013\u2014][ \u00a0]/g, comma: /[,\uff0c\u060c\u3001]/g };

  /* Straight quotes, and the curly ones a phone types. */
  var QUOTED = '"(?:[^"]|"")*"|[\\u201c\\u201e][^\\u201c\\u201d\\u201e]*[\\u201c\\u201d]';
  var MASK = new RegExp('(^|[\\t=,]|[ ][-\\u2013\\u2014][ ])(\\s*)(' + QUOTED + ')(?=\\s*(?:[\\t=,]|$)|[ ][-\\u2013\\u2014][ ])', 'g');

  /* The same line with each quoted part blanked out, so a comma inside quotes is not a divider.
     A quoted part starts a side of the card and ends right before a divider or the line end. */
  function mask(line) {
    return line.replace(MASK, function (all, before, gap, quoted) {
      return before + gap + quoted.replace(/[^]/g, '\u0001');
    });
  }
  function places(masked, kind) {
    var out = [], hit;
    FIND[kind].lastIndex = 0;
    while ((hit = FIND[kind].exec(masked))) {
      /* The = in >=, <= and != is part of a math sign. */
      if (kind === 'equals' && /[<>!]/.test(masked.charAt(hit.index - 1))) continue;
      out.push({ at: hit.index, end: hit.index + hit[0].length });
    }
    /* 1,000, one thousand: a comma with a space after it is there, so 1,000 stays whole. */
    if (kind === 'comma' && out.some(function (p) { return /^\s/.test(masked.slice(p.end, p.end + 1)); })) {
      out = out.filter(function (p) { return !(/\d/.test(masked.charAt(p.at - 1)) && /^\d{3}(?!\d)/.test(masked.slice(p.end, p.end + 4))); });
    }
    return out;
  }
  function isMinus(masked, p) {
    return /[\d)]$/.test(masked.slice(0, p.at)) && /^[\d(]/.test(masked.slice(p.end));
  }
  function unquote(text) {
    var t = text.trim();
    var m = /^"((?:[^"]|"")*)"$/.exec(t), curly = /^[\u201c\u201e]([^\u201c\u201d\u201e]*)[\u201c\u201d]$/.exec(t);
    return (m ? m[1].replace(/""/g, '"') : curly ? curly[1] : t).replace(/\s+/g, ' ').trim();
  }

  /* One line: {front, back, by, note} or {why}. kind is 'auto' or a divider name. */
  function readLine(line, kind) {
    var masked = mask(line);
    var by = '', hits = [];
    if (kind !== 'auto') {
      by = kind;
      hits = places(masked, kind);
    } else {
      ['tab', 'equals', 'dash', 'comma'].some(function (k) {
        var found = places(masked, k);
        /* 5 - 3, 2 is a subtraction and its answer. The dash there is a minus sign. */
        if (k === 'dash' && places(masked, 'comma').length) found = found.filter(function (p) { return !isMinus(masked, p); });
        if (!found.length) return false;
        by = k;
        hits = found;
        return true;
      });
    }
    if (!hits.length) {
      return { why: kind === 'auto' ? 'has no tab, equals sign, comma or spaced dash between a front and a back.' : 'has no ' + NAMES[kind] + ' in it.' };
    }
    var front = unquote(line.slice(0, hits[0].at));
    var back, note = '';
    if (by === 'tab' || (by === 'comma' && masked.indexOf('\u0001') >= 0)) {
      /* A row from a spreadsheet or a CSV file. Every column after the first goes on the back,
         so nothing is lost. */
      var rest = hits.map(function (p, i) { return unquote(line.slice(p.end, i + 1 < hits.length ? hits[i + 1].at : line.length)); }).filter(Boolean);
      back = rest.join(', ');
      if (rest.length > 1) note = (rest.length + 1) + ' columns. All after the first are on the back.';
    } else {
      back = unquote(line.slice(hits[0].end));
      if (hits.length > 1) note = 'More than one ' + NAMES[by] + '. We split at the first.';
    }
    if (!front && !back) return { why: 'has nothing on either side of the ' + NAMES[by] + '.' };
    if (!front) return { why: 'has nothing for the front.' };
    if (!back) return { why: 'has nothing for the back.' };
    return { front: front, back: back, by: by, note: note };
  }

  /* Every line that is not empty comes back, as a card or with the reason it is not one. */
  function read(text, kind) {
    var rows = [], empty = 0, made = 0;
    text.replace(/\r\n?|[\u2028\u2029]/g, '\n').split('\n').forEach(function (raw, i) {
      var line = raw.replace(/[\u0000-\u0008\u000b-\u001f\u007f\ufeff]/g, '');
      if (!line.trim()) { empty++; return; }
      var row = readLine(line, kind || 'auto');
      row.line = i + 1;
      row.text = line.trim();
      if (!row.why && ++made > MAX_CARDS) row = { line: row.line, text: row.text, why: 'is past the limit of ' + MAX_CARDS + ' cards.' };
      rows.push(row);
    });
    if (rows.length === 0) empty = 0;
    return { rows: rows, empty: empty };
  }

  function times(tables, upTo) {
    var out = [];
    tables.forEach(function (a) {
      for (var b = 1; b <= upTo; b++) out.push({ front: a + ' \u00d7 ' + b, back: String(a * b) });
    });
    return out;
  }

  /* 6, 18 and 68 are other numbers upside down, so they get a line under them. */
  function underline(text) {
    if (!/^[1689][01689]*$/.test(text)) return false;
    var over = text.split('').reverse().map(function (d) { return { 6: '9', 9: '6' }[d] || d; }).join('');
    return over !== text && over[0] !== '0';
  }

  /* Where things go ------------------------------------------------------ */

  function perSheet(size, flip) {
    var s = SIZES[size];
    return s.cols * s.rows / (flip === 'fold' ? 2 : 1);
  }

  /* The printed pages in order. flip is 'long', 'short' or 'fold'.
     Each page: {sheet, side, cells}. Each cell: {card, side, x, y, w, h, turn}, x and y from
     the top left corner of the paper. turn is 180 when the words are printed upside down. */
  function pages(count, size, paper, flip) {
    var s = SIZES[size], p = PAPERS[paper];
    var left = (p.w - s.cols * s.w) / 2, top = (p.h - s.rows * s.h) / 2;
    var each = perSheet(size, flip);
    var across = flip === 'fold' ? s.cols / 2 : s.cols;
    var out = [];
    for (var start = 0, sheet = 1; start < count; start += each, sheet++) {
      var front = { sheet: sheet, side: 'front', cells: [] };
      var back = { sheet: sheet, side: 'back', cells: [] };
      for (var i = start; i < Math.min(count, start + each); i++) {
        var col = (i - start) % across, row = Math.floor((i - start) / across);
        var y = top + row * s.h;
        if (flip === 'fold') {
          var x = left + col * 2 * s.w;
          front.cells.push({ card: i, side: 'front', x: x, y: y, w: s.w, h: s.h, turn: 0 });
          front.cells.push({ card: i, side: 'back', x: x + s.w, y: y, w: s.w, h: s.h, turn: 0 });
        } else {
          front.cells.push({ card: i, side: 'front', x: left + col * s.w, y: y, w: s.w, h: s.h, turn: 0 });
          back.cells.push(behind({ card: i, side: 'back', x: left + col * s.w, y: y, w: s.w, h: s.h }, p, flip));
        }
      }
      out.push(front);
      if (flip !== 'fold') out.push(back);
    }
    return out;
  }

  /* The place on the back page that is behind a place on the front page. On a long edge the
     paper turns like a page in a book, so left and right swap. On a short edge top and bottom
     swap, and the words are turned too, so each card still turns over like a page in a book. */
  function behind(c, p, flip) {
    c.x = flip === 'long' ? p.w - c.x - c.w : c.x;
    c.y = flip === 'long' ? c.y : p.h - c.y - c.h;
    c.turn = flip === 'long' ? 0 : 180;
    return c;
  }

  /* The four numbered marks and the middle one on the alignment test, for one side. */
  function marks(paper, flip, side) {
    var p = PAPERS[paper], half = 60;
    return [[150, 130], [p.w - 150, 130], [150, p.h - 130], [p.w - 150, p.h - 130], [p.w / 2, p.h / 2]].map(function (at, i) {
      var c = { label: i < 4 ? String(i + 1) : '', x: at[0] - half, y: at[1] - half, w: 2 * half, h: 2 * half, turn: 0 };
      return side === 'back' ? behind(c, p, flip) : c;
    });
  }

  return { MAX_CARDS: MAX_CARDS, PAPERS: PAPERS, SIZES: SIZES, read: read, times: times, underline: underline, perSheet: perSheet, pages: pages, marks: marks };
});
