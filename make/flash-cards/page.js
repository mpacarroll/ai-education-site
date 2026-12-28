/* The form, the preview and printing. Reading and placing are in core.js (hq#2968).
   Typed text only ever goes in with textContent. */
(function () {
  'use strict';
  var F = window.FlashCards;
  var $ = function (id) { return document.getElementById(id); };
  var form = $('fc-form');
  if (!F || !form) return;
  var PAD = 15;          /* clear space inside a card, about 4 mm, so a small shift cannot cut a word */
  var KEEP_WHOLE = 16;   /* a word shrinks to 12 points before it is broken across lines */
  var SMALLEST = 12;     /* 9 points */
  var timer = 0, tested = false, fits = {};

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function typed(tag, cls, text) { var n = el(tag, cls, text); n.dir = 'auto'; return n; }
  function picked(name) { return form.querySelector('input[name="' + name + '"]:checked').value; }
  function count(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }
  function u(n) { return 'calc(' + Math.round(n * 1000) / 1000 + ' * var(--u))'; }
  /* A screen reader reads these lines out, so only a new line is written. */
  function say(id, text) { if ($(id).textContent !== text) $(id).textContent = text; }

  /* The biggest type that fits: {size, broken}, or null if not even the smallest does. */
  function fit(text, size) {
    var key = size + ' ' + text;
    if (key in fits) return fits[key];
    var s = F.SIZES[size], ruler = $('fc-ruler'), w = s.w - 2 * PAD, h = s.h - 2 * PAD;
    ruler.style.width = w + 'px';
    ruler.textContent = text;
    ruler.dir = 'auto';
    function ok(px, broken) {
      ruler.style.fontSize = px + 'px';
      ruler.style.overflowWrap = broken ? 'anywhere' : 'normal';
      return ruler.scrollWidth <= w && ruler.scrollHeight <= h;
    }
    function biggest(low, high, broken) {
      if (!ok(low, broken)) return 0;
      while (low < high) {
        var mid = Math.ceil((low + high) / 2);
        if (ok(mid, broken)) low = mid; else high = mid - 1;
      }
      return low;
    }
    ruler.style.whiteSpace = 'normal';
    var px = biggest(KEEP_WHOLE, s.big, false), broken = false;
    /* One line reads better than a split sum such as x = 2, if the type stays near as big. */
    ruler.style.whiteSpace = 'nowrap';
    var flat = px ? biggest(Math.ceil(px * 0.6), px, false) : 0;
    ruler.style.whiteSpace = 'normal';
    if (flat) px = flat;
    if (!px) px = biggest(SMALLEST, KEEP_WHOLE - 1, false);
    if (!px) { px = biggest(SMALLEST, KEEP_WHOLE, true); broken = true; }
    ruler.textContent = '';
    /* A hair smaller than it could be: a printer rounds letter widths its own way. */
    return (fits[key] = px ? { size: px * 0.97, broken: broken, line: !!flat } : null);
  }

  function put(node, c) {
    node.style.left = u(c.x);
    node.style.top = u(c.y);
    node.style.width = u(c.w);
    node.style.height = u(c.h);
    return node;
  }

  function blank(paper, label, foot) {
    var frame = el('div', 'fc-frame fc-on-' + paper);
    var page = el('section', 'fc-page');
    page.setAttribute('aria-label', label);
    page.appendChild(el('p', 'fc-foot', foot));
    frame.appendChild(page);
    return { frame: frame, page: page };
  }

  function sheet(p, cards, o, sheets) {
    var name = 'Sheet ' + p.sheet + ' of ' + sheets + (o.flip === 'fold' ? '' : ', ' + p.side + 's');
    var made = blank(o.paper, name, name + (o.flip === 'fold' ? '. Cut on the solid lines, fold on the dashed line' : p.side === 'front' ? '. Cut on these lines' : ''));
    p.cells.forEach(function (c) {
      var box = put(el('div', 'fc-card' + (p.side === 'front' ? ' fc-cut' : '') + (c.turn ? ' fc-turn' : '') + (o.flip === 'fold' ? ' fc-fold-' + c.side : '')), c);
      var words = cards[c.card][c.side], type = fit(words, o.size);
      var inner = typed('p', 'fc-words' + (type.broken ? ' fc-broken' : '') + (type.line ? ' fc-line' : '') + (F.underline(words) ? ' fc-under' : ''), words);
      inner.style.fontSize = u(type.size);
      box.appendChild(inner);
      made.page.appendChild(box);
    });
    return made.frame;
  }

  function testPage(o, side) {
    var made = blank(o.paper, 'Test sheet, ' + side, 'Alignment test, ' + side + ', flip on ' + o.flip + ' edge');
    F.marks(o.paper, o.flip, side).forEach(function (m) {
      var box = put(el('div', 'fc-mark' + (m.turn ? ' fc-turn' : '')), m);
      box.appendChild(el('i', 'fc-h'));
      box.appendChild(el('i', 'fc-v'));
      if (side === 'back') box.appendChild(el('i', 'fc-ring'));
      if (m.label) box.appendChild(el('b', '', m.label));
      made.page.appendChild(box);
    });
    var lines = side === 'front' ? [
      'Alignment test: front',
      'Print both pages on one sheet, two-sided, flipped on the ' + o.flip + ' edge. Then hold the sheet up to a light.',
      'Each number should be behind its own number, and each cross on top of its own cross.',
      'If 1 is behind 4, choose the other flip on the web page, or in the print window, but not both.',
      'If the crosses miss by less than the small ring, the words will still be inside your cards. If they miss by more, print it again: paper can feed a little crooked.'
    ] : ['Alignment test: back'];
    var words = el('div', 'fc-test-words fc-test-' + side);
    lines.forEach(function (t) { words.appendChild(el('p', '', t)); });
    made.page.appendChild(words);
    return made.frame;
  }

  function setPaper(paper) {
    var css = $('fc-css').sheet;
    for (var i = css.cssRules.length - 1; i >= 0; i--) if (/^@page/.test(css.cssRules[i].cssText)) css.deleteRule(i);
    css.insertRule('@page{size:' + (paper === 'a4' ? 'A4' : 'letter') + ' portrait;margin:0}', css.cssRules.length);
  }

  /* What we read, line by line. */
  function showRead(got, left, broken, o) {
    var box = $('fc-out');
    box.textContent = '';
    if (left.length) {
      box.appendChild(el('p', 'fc-error', 'Left out: ' + count(left.length, 'line')));
      var list = el('ul', 'fc-reasons');
      left.slice(0, 20).forEach(function (r) {
        var li = el('li', '', 'Line ' + r.line + ' ');
        li.appendChild(document.createTextNode(r.why + ' '));
        li.appendChild(el('b', '')).appendChild(el('bdi', '', r.text.length > 60 ? Array.from(r.text).slice(0, 60).join('') + '...' : r.text));
        list.appendChild(li);
      });
      if (left.length > 20) list.appendChild(el('li', '', 'And ' + (left.length - 20) + ' more, marked in the table.'));
      box.appendChild(list);
    }
    if (broken.length) {
      box.appendChild(el('p', 'fc-help', 'A long word is split across lines on ' + (broken.length === 1 ? 'the card from line ' : 'the cards from lines ') + broken.join(', ') + '.' + (o.size === 'small' ? ' A wider card may keep it whole.' : '')));
    }
    var body = $('fc-rows');
    body.textContent = '';
    got.rows.forEach(function (r) {
      var tr = el('tr', r.why ? 'fc-bad' : '');
      tr.appendChild(el('th', '', r.line)).scope = 'row';
      if (r.why) {
        var td = el('td');
        td.colSpan = 2;
        td.appendChild(el('b', '', 'Left out: '));
        td.appendChild(el('bdi', '', r.text));
        tr.appendChild(td);
      } else {
        tr.appendChild(typed('td', '', r.front));
        var back = tr.appendChild(el('td'));
        back.appendChild(typed('div', '', r.back));
        if (r.note) back.appendChild(el('small', '', r.note));
      }
      body.appendChild(tr);
    });
    $('fc-read').hidden = !got.rows.length;
    $('fc-empty').textContent = got.empty ? count(got.empty, 'empty line') + ' skipped.' : '';
  }

  function options() { return { size: picked('size'), paper: picked('paper'), flip: picked('flip') }; }

  function mark(nodes, wrong) {
    nodes.forEach(function (n) { if (wrong) n.setAttribute('aria-invalid', 'true'); else n.removeAttribute('aria-invalid'); });
  }

  /* Draws everything from the form. Returns the field to fix, or null. */
  function render() {
    clearTimeout(timer);
    timer = 0;
    var o = options(), from = picked('from'), cards = [], fix = null, why = '', left = [];
    $('fc-own').hidden = from !== 'own';
    $('fc-times').hidden = from !== 'times';
    $('fc-test-row').hidden = o.flip === 'fold';
    var ticks = Array.from(form.querySelectorAll('input[name="table"]'));
    if (from === 'own') {
      var got = F.read($('fc-list').value, $('fc-by').value), broken = [];
      got.rows.forEach(function (r) {
        if (r.why) return;
        var a = fit(r.front, o.size), b = fit(r.back, o.size);
        if (!a || !b) {
          r.why = 'is too long for this card size, even in small type (the ' + (a ? 'back' : b ? 'front' : 'front and the back') + '). Shorten it or choose a bigger card.';
          return;
        }
        if (a.broken || b.broken) broken.push(r.line);
        cards.push(r);
      });
      left = got.rows.filter(function (r) { return r.why; });
      showRead(got, left, broken, o);
      if (!cards.length) {
        fix = $('fc-list');
        why = got.rows.length ? 'None of these lines makes a card yet. Put a front and a back on each line, like this: aqua = water' : 'Type at least one line, with a front and a back, like this: aqua = water';
      }
      mark([$('fc-list')], !!fix);
      say('fc-list-error', why);
    } else {
      cards = F.times(ticks.filter(function (t) { return t.checked; }).map(function (t) { return Number(t.value); }), Number(picked('upto')));
      if (!cards.length) { fix = ticks[0]; why = 'Check at least one times table.'; }
      mark(ticks, !!fix);
      say('fc-table-error', why);
    }
    setPaper(o.paper);
    var box = $('fc-pages');
    box.textContent = '';
    $('fc-test').textContent = '';
    if (o.flip !== 'fold') ['front', 'back'].forEach(function (side) { $('fc-test').appendChild(testPage(o, side)); });
    var paper = o.paper === 'a4' ? 'A4' : 'US Letter';
    say('fc-how', 'In the print window, choose ' + paper + ' paper and 100 percent scale. ' + (o.flip === 'fold' ? 'Print on one side.' : 'Turn on two-sided printing and choose flip on ' + o.flip + ' edge.'));
    if (fix) {
      say('fc-status', 'No cards yet. ' + why);
      box.appendChild(el('p', 'fc-paperonly', 'No cards yet. ' + why));
      return fix;
    }
    var all = F.pages(cards.length, o.size, o.paper, o.flip), sheets = all[all.length - 1].sheet;
    all.forEach(function (p) { box.appendChild(sheet(p, cards, o, sheets)); });
    say('fc-status', count(cards.length, 'card') + ' on ' + count(sheets, 'sheet') + ' of paper' +
      (o.flip === 'fold' ? ', printed on one side.' : ', printed on both sides.' + (o.flip === 'short' ? ' The backs are upside down here on purpose, because of the short edge flip.' : '')) +
      (left.length ? ' ' + count(left.length, 'line') + ' left out, listed under your list.' : ''));
    return null;
  }

  function later() { clearTimeout(timer); timer = setTimeout(render, 400); }

  form.addEventListener('input', later);
  /* Boxes and circles redraw at once. A text box waits for its timer: redrawing as it loses
     focus could move the button being clicked out from under the pointer. */
  form.addEventListener('change', function (ev) { if (ev.target.id !== 'fc-list') render(); });
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    document.body.classList.remove('fc-testing');
    var fix = render();
    if (fix) fix.focus();
    else window.print();
  });
  $('fc-clear').addEventListener('click', function () {
    $('fc-list').value = '';
    render();
    $('fc-list').focus();
  });
  $('fc-test-print').addEventListener('click', function () {
    if (timer) render();
    tested = true;
    document.body.classList.add('fc-testing');
    window.print();
  });
  window.addEventListener('afterprint', function () {
    if (tested) document.body.classList.remove('fc-testing');
    tested = false;
  });
  /* A print started from the browser menu gets the newest words too. */
  window.addEventListener('beforeprint', function () { if (timer) render(); });
  render();
  /* The type is measured, so measure again when the site's own type has loaded. */
  if (document.fonts && document.fonts.load) {
    document.fonts.load('700 20px "Atkinson Hyperlegible"').then(function () { fits = {}; render(); }, function () {});
  }
})();
