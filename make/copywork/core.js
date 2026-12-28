// Page layout for the copywork sheet (hq#2851). No DOM here, so node can test it.
// All lengths are millimeters on the paper.
(function (root) {
  'use strict';

  var PAPERS = { letter: { w: 215.9, h: 279.4 }, a4: { w: 210, h: 297 } };
  // Height from the baseline to the top line.
  var SIZES = { large: 19.05, medium: 12.7, small: 9.525 };
  var ORDER = ['large', 'medium', 'small'];

  // Edges of the flat letters in Playwrite DE Grund, as a share of the font
  // size: z and x stand on 0 and reach 0.5, and T reaches 0.919. The three
  // guide lines are drawn at these heights, so letters meet them exactly.
  var CAP = 0.919;
  var X_HEIGHT = 0.5;

  var MARGIN = 15;
  var INSET = 1.5;     // from the start of a rule to the first letter
  var CELL_GAP = 5;
  var DESCENT = 0.48;  // how far g and p hang down, as a multiple of the letter height
  var LABEL = 4.4;     // room for "1 Trace" above a spelling cell
  var HEADER = 17;     // room for the name and date line
  var FOOTER = 12;
  var PITCH = 1.55;    // one writing row, as a multiple of the letter height
  var MAX_PAGES = 20;
  var MAX_CHARS = 5000;

  // Characters the font holds, read from the font file.
  var COVERED = 'd,20-7e,a0-a3,a5,a7-ac,ae-b1,b4,b6-b8,ba-bb,bf-137,139-148,14a-17e,1a0-1a1,1af-1b0,1cd-1dc,1fc-1fd,218-21b,237,2c6-2c7,2d8-2dd,300-304,306-30c,312,31b,323,326-328,335-338,1e80-1e85,1e9e,1ea0-1ef9,2009,2013-2014,2018-201a,201c-201e,2022,2026,2032-2033,2039-203a,20ac,2122,220f,2212,222b,2248,2260,2264-2265,25cc'
    .split(',').map(function (r) {
      var p = r.split('-');
      return [parseInt(p[0], 16), parseInt(p[1] || p[0], 16)];
    });

  function missing(text) {
    var out = [];
    Array.from(text).forEach(function (ch) {
      var c = ch.codePointAt(0);
      var ok = c === 10 || COVERED.some(function (r) { return c >= r[0] && c <= r[1]; });
      if (!ok && out.indexOf(ch) < 0) out.push(ch);
    });
    return out;
  }

  // One entry per typed line, spaces tidied, empty lines dropped.
  function toLines(text) {
    return String(text || '').normalize('NFC')
      .replace(/[\u200b-\u200d\u2060\ufeff\u00ad]/g, '')
      .split(/\r\n|[\n\r\u2028\u2029]/)
      .map(function (l) { return l.replace(/\s+/g, ' ').trim(); })
      .filter(Boolean);
  }

  function toWords(text) {
    return toLines(String(text || '').replace(/[,;]/g, '\n'));
  }

  // measure(text) gives the width at font size 1.
  function wrap(line, width, em, measure) {
    var out = [], cur = '';
    line.split(' ').forEach(function (word) {
      var next = cur ? cur + ' ' + word : word;
      if (cur && measure(next) * em > width) { out.push(cur); cur = word; } else cur = next;
    });
    if (cur) out.push(cur);
    return out;
  }

  function widest(items, measure) {
    return items.reduce(function (best, item) {
      var w = measure(item);
      return w > best.w ? { w: w, item: item } : best;
    }, { w: 0, item: '' });
  }

  function emOf(size) { return SIZES[size] / CAP; }

  // Keeps the chosen size if every word fits, else the next size down that does.
  function pickSize(size, width, wide) {
    for (var i = ORDER.indexOf(size); i < ORDER.length; i++) {
      if (wide * emOf(ORDER[i]) <= width) return ORDER[i];
    }
    return null;
  }

  function fail(message) { return { error: message, pages: [] }; }

  // options: kind 'text' or 'spelling', text, size, mode, left, name, paper, measure
  function layout(o) {
    var paper = PAPERS[o.paper] || PAPERS.letter;
    if (String(o.text || '').length > MAX_CHARS) {
      return fail('That is more than ' + MAX_CHARS + ' characters. Split it into shorter sheets.');
    }
    var spelling = o.kind === 'spelling';
    var full = paper.w - 2 * MARGIN;
    var lines = spelling ? toWords(o.text) : toLines(o.text);
    var pieces = spelling ? lines : lines.join(' ').split(' ').filter(Boolean);
    var wide = widest(pieces, o.measure);
    // A hair of slack, since a browser may place glyphs a little wider on paper.
    var room = (full - 2 * INSET) * 0.99;
    var size = pickSize(o.size, room, wide.w);
    if (!size) {
      return fail('"' + (wide.item.length > 40 ? wide.item.slice(0, 40) + '...' : wide.item) +
        '" is too long for one line, even at the smallest size. Shorten it or put a space in it.');
    }
    var h = SIZES[size], em = emOf(size);
    var rows = spelling ? spellingRows(lines, o.left) : textRows();

    function cell(x, w, text, tone, label) {
      return { x: x, w: w, text: text || '', tone: tone || '', label: label || '' };
    }
    function row(text, tone) { return [cell(MARGIN, full, text, tone)]; }

    // Groups of rows that stay together on a page.
    function textRows() {
      var wrapped = [];
      lines.forEach(function (l) { wrapped = wrapped.concat(wrap(l, room, em, o.measure)); });
      if (o.mode === 'after') {
        return wrapped.map(function (t) { return [row(t, 'model')]; })
          .concat(wrapped.map(function () { return [row()]; }));
      }
      return wrapped.map(function (t) {
        if (o.mode === 'trace') return [row(t, 'trace')];
        if (o.mode === 'copy') return [row(t, 'model'), row()];
        return [row(t, 'trace'), row()];
      });
    }

    // Three boxes across when every word fits, else two and one, else stacked.
    // For a left hand the word to look at moves to the right of the box in use.
    function spellingRows(words, left) {
      var cols = 3, w = 0;
      for (; cols > 1; cols--) {
        w = (full - (cols - 1) * CELL_GAP) / cols;
        if (wide.w * em <= (w - 2 * INSET) * 0.99) break;
      }
      if (cols === 1) w = full;
      function at(i) { return MARGIN + (left ? cols - 1 - i : i) * (w + CELL_GAP); }
      return words.map(function (word) {
        var a = [word, 'trace', '1 Trace'], b = ['', '', '2 Copy'], c = ['', '', '3 Cover and write'];
        var make = function (i, p) { return cell(at(i), w, p[0], p[1], p[2]); };
        if (cols === 3) return [[make(0, a), make(1, b), make(2, c)]];
        if (cols === 2) return [[make(0, a), make(1, b)], [cell(MARGIN, full, '', '', c[2])]];
        return [[make(0, a)], [make(0, b)], [make(0, c)]];
      });
    }

    var pitch = h * PITCH + (spelling ? LABEL : 0);
    var top = MARGIN + (o.name ? HEADER : 0);
    var space = paper.h - FOOTER - top;
    // The last row needs room for its descenders, not for a whole row gap.
    var lastRow = h * (1 + DESCENT) + (spelling ? LABEL : 0);
    var perPage = 1 + Math.floor((space - lastRow) / pitch);
    var pages = [[]];
    rows.forEach(function (group) {
      if (pages[pages.length - 1].length + group.length > perPage) pages.push([]);
      group.forEach(function (r) { pages[pages.length - 1].push(r); });
    });
    // Fill any room left with blank lines to write on.
    if (!spelling || !lines.length) {
      pages.forEach(function (p) { while (p.length < perPage) p.push(row()); });
    }
    if (pages.length > MAX_PAGES) {
      return fail('This would make ' + pages.length + ' pages, and the limit is ' + MAX_PAGES +
        '. Shorten the text or choose a smaller size.');
    }
    return {
      error: '', empty: !lines.length, size: size, shrunk: size !== o.size, widest: wide.item,
      missing: missing(pieces.join('')), em: em, height: h, paper: paper, margin: MARGIN, inset: INSET,
      pages: pages.map(function (list) {
        return list.map(function (cells, i) {
          var y = top + i * pitch + (spelling ? LABEL : 0);
          return { top: y, mid: y + h - X_HEIGHT * em, base: y + h, cells: cells };
        });
      })
    };
  }

  var api = { layout: layout, wrap: wrap, toLines: toLines, toWords: toWords, missing: missing,
    PAPERS: PAPERS, SIZES: SIZES, CAP: CAP, X_HEIGHT: X_HEIGHT, MAX_PAGES: MAX_PAGES, MAX_CHARS: MAX_CHARS };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CopyworkCore = api;
})(this);
