/* Reading bingo: the card itself, with no page in it (hq#2836).
   A card is fixed by its code, for example EW1-48213: age band, theme, prompt
   list version, then a number. Squares a person changes are kept beside it. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./prompts.js'));
  else root.Bingo = make(root.BINGO_PROMPTS);
})(typeof self !== 'undefined' ? self : this, function (data) {
  var MAX_TEXT = 70, MAX_TITLE = 40, MAX_CARDS = 30;
  var LOW = 10000, SPAN = 90000;
  var FREE = 'Free square. Read anything you like.';

  function rng(text) {
    var h = 2166136261;
    for (var i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () {
      h = (h + 0x6D2B79F5) | 0;
      var t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(list, next) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(next() * (i + 1)), t = a[i];
      a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function tidy(text) {
    return String(text).replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  }
  function same(text) {
    var loose = tidy(text).toLowerCase().replace(/[\s!-\/:-@[-`{-~\u2018-\u201f]/g, '');
    return loose || tidy(text);
  }

  function code(card) { return card.band + card.theme + data.VERSION + '-' + card.number; }
  function readCode(text) {
    var m = /^([A-Z])([A-Z])(\d+)\s*-?\s*(\d{5})$/.exec(tidy(text).toUpperCase());
    if (!m || !data.bands[m[1]] || !data.themes[m[2]] || +m[4] < LOW) {
      return { error: 'That is not a card code. A code looks like EW' + data.VERSION + '-48213, and it is printed at the bottom of the card.' };
    }
    if (+m[3] !== data.VERSION) {
      return { error: 'That code is from a different version of our prompt list, so we cannot open the same card.' };
    }
    return { band: m[1], theme: m[2], number: +m[4] };
  }

  /* Prompts that may appear on a card, theme squares first. */
  function pool(band, theme) {
    var b = data.bands[band];
    return theme === 'A' ? { own: [], rest: b.any.concat(b.N, b.H) } : { own: b[theme], rest: b.any };
  }
  function squareCount(band) { var n = data.bands[band].size; return n * n; }
  function freeIndex(band) { return data.bands[band].size === 5 ? 12 : -1; }
  function squareName(band, index) {
    var n = data.bands[band].size;
    return 'ABCDE'[index % n] + (Math.floor(index / n) + 1);
  }

  function deal(card) {
    var next = rng(code(card)), p = pool(card.band, card.theme), free = freeIndex(card.band);
    var need = squareCount(card.band) - (free < 0 ? 0 : 1);
    var own = p.own.length ? need / 2 : 0;
    var picks = shuffle(shuffle(p.own, next).slice(0, own).concat(shuffle(p.rest, next).slice(0, need - own)), next);
    if (free >= 0) picks.splice(free, 0, FREE);
    return picks;
  }

  /* edits is { squareIndex: text } */
  function applyEdits(squares, edits) {
    return squares.map(function (text, i) { return Object.prototype.hasOwnProperty.call(edits, i) ? edits[i] : text; });
  }
  function checkText(squares, index, text) {
    text = tidy(text);
    if (!text) return 'Type something for this square, or cancel.';
    if (text.length > MAX_TEXT) return 'That is ' + text.length + ' characters. ' + MAX_TEXT + ' is the most that fits in a square.';
    var key = same(text);
    for (var i = 0; i < squares.length; i++) {
      if (i !== index && same(squares[i]) === key) return 'That prompt is already on this card. Each square has to be different.';
    }
    return '';
  }
  function unused(card, squares) {
    var on = squares.map(same), p = pool(card.band, card.theme);
    return p.own.concat(p.rest).filter(function (t) { return on.indexOf(same(t)) < 0; });
  }
  /* Squares the person wrote, as opposed to ones swapped for another of ours. */
  function written(card, edits) {
    var p = pool(card.band, card.theme), ours = p.own.concat(p.rest).map(same);
    return Object.keys(edits).map(Number).sort(function (a, b) { return a - b; })
      .map(function (i) { return edits[i]; })
      .filter(function (t) { return ours.indexOf(same(t)) < 0; });
  }

  /* The first card is the one on screen. The rest use the numbers after it. */
  function cardSet(card, edits, count, everywhere) {
    var out = [], mine = everywhere ? written(card, edits) : [];
    for (var c = 0; c < count; c++) {
      var one = { band: card.band, theme: card.theme, number: (card.number - LOW + c) % SPAN + LOW };
      var squares = deal(one), changed = 0;
      if (c === 0) {
        changed = Object.keys(edits).length;
        squares = applyEdits(squares, edits);
      } else if (mine.length) {
        var on = squares.map(same), free = freeIndex(card.band);
        var spots = shuffle(squares.map(function (_, i) { return i; }).filter(function (i) { return i !== free; }), rng(code(one) + ' mine'));
        mine.forEach(function (text) {
          if (on.indexOf(same(text)) >= 0) return;
          squares[spots[changed++]] = text;
        });
      }
      out.push({ code: code(one), squares: squares, changed: changed });
    }
    return out;
  }

  /* The card as a few lines of plain text that readText opens again. */
  function toText(state) {
    var lines = [code(state)];
    if (state.title) lines.push('Title: ' + state.title);
    if (state.count > 1) lines.push('Cards: ' + state.count);
    if (state.count > 1 && state.everywhere && written(state, state.edits).length) lines.push('My squares on every card: yes');
    Object.keys(state.edits).map(Number).sort(function (a, b) { return a - b; }).forEach(function (i) {
      lines.push(squareName(state.band, i) + ': ' + state.edits[i]);
    });
    return lines.join('\n');
  }
  function readText(text) {
    var lines = String(text).split(/\r\n|\r|\n/).map(tidy).filter(Boolean);
    if (!lines.length) return { error: 'Paste a card code first.' };
    var state = readCode(lines[0]);
    if (state.error) return state;
    state.title = ''; state.count = 1; state.everywhere = false; state.edits = {};
    var original = deal(state), names = {};
    original.forEach(function (_, i) { if (i !== freeIndex(state.band)) names[squareName(state.band, i)] = i; });
    for (var l = 1; l < lines.length; l++) {
      var m = /^([^:]+?)\s*:\s*(.+)$/.exec(lines[l]), key = m && m[1].toUpperCase();
      if (key === 'TITLE') {
        if (m[2].length > MAX_TITLE) return { error: 'The title is too long. ' + MAX_TITLE + ' characters is the most that fits.' };
        state.title = m[2];
      } else if (key === 'CARDS' && /^\d+$/.test(m[2]) && +m[2] >= 1 && +m[2] <= MAX_CARDS) {
        state.count = +m[2];
      } else if (key === 'MY SQUARES ON EVERY CARD' && /^(yes|no)$/i.test(m[2])) {
        state.everywhere = /^yes$/i.test(m[2]);
      } else if (m && Object.prototype.hasOwnProperty.call(names, key)) {
        if (m[2] !== original[names[key]]) state.edits[names[key]] = m[2];
      } else {
        return { error: 'We could not read this line: "' + lines[l].slice(0, 60) + '". Nothing was changed.' };
      }
    }
    var squares = applyEdits(original, state.edits);
    for (var i in state.edits) {
      var wrong = checkText(squares, +i, state.edits[i]);
      if (wrong) return { error: 'Square ' + squareName(state.band, +i) + ': ' + wrong + ' Nothing was changed.' };
    }
    return state;
  }

  return {
    data: data, MAX_TEXT: MAX_TEXT, MAX_TITLE: MAX_TITLE, MAX_CARDS: MAX_CARDS, LOW: LOW, SPAN: SPAN,
    tidy: tidy, same: same, code: code, readCode: readCode, deal: deal, applyEdits: applyEdits, checkText: checkText,
    unused: unused, written: written, cardSet: cardSet, toText: toText, readText: readText,
    squareName: squareName, freeIndex: freeIndex
  };
});
