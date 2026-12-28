/* The form, the preview and printing. The puzzle is made in core.js (hq#2892). */
(function () {
  'use strict';
  var W = window.WordSearch;
  var $ = function (id) { return document.getElementById(id); };
  var form = $('ws-form');
  if (!W || !form) return;
  var SVG = 'http://www.w3.org/2000/svg';
  var LEVEL = { easy: 'across and down', hard: 'all eight directions' };
  var timer = 0;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function draw(tag, attrs, text) {
    var n = document.createElementNS(SVG, tag);
    Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function picked(name) { return form.querySelector('input[name="' + name + '"]:checked').value; }
  function count(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }
  function freshNumber() { $('ws-number').value = 1 + Math.floor(Math.random() * W.MAX_NUMBER); }

  /* One cell is 20 units. The answer grid adds a row and a column of numbers. */
  function grid(p, isKey) {
    var n = p.n;
    var edge = isKey ? 20 : 0;
    var svg = draw('svg', { viewBox: -edge + ' ' + -edge + ' ' + (n * 20 + edge) + ' ' + (n * 20 + edge), role: 'img',
      'aria-label': (isKey ? 'The same grid with each word outlined' : 'Letter grid') + ', ' + n + ' rows of ' + n + ' letters', 'class': 'ws-grid' });
    svg.appendChild(draw('rect', { x: 0.75, y: 0.75, width: n * 20 - 1.5, height: n * 20 - 1.5, 'class': 'ws-box' }));
    var used = {};
    if (isKey) {
      p.words.forEach(function (w) {
        var x1 = w.col * 20 - 10, y1 = w.row * 20 - 10, x2 = w.endCol * 20 - 10, y2 = w.endRow * 20 - 10;
        var length = Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2));
        var half = w.inside ? 6.6 : 8.6;
        svg.appendChild(draw('rect', { x: -half, y: -half, width: length + 2 * half, height: 2 * half, rx: half, 'class': 'ws-ring',
          transform: 'translate(' + x1 + ' ' + y1 + ') rotate(' + Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI + ')' }));
        var steps = w.letters.length - 1;
        for (var k = 0; k <= steps; k++) used[(w.row - 1 + (w.endRow - w.row) / steps * k) + ',' + (w.col - 1 + (w.endCol - w.col) / steps * k)] = true;
      });
      for (var i = 1; i <= n; i++) {
        svg.appendChild(draw('text', { x: i * 20 - 10, y: -6, 'class': 'ws-edge' }, i));
        svg.appendChild(draw('text', { x: -10, y: i * 20 - 6.5, 'class': 'ws-edge' }, i));
      }
    }
    p.rows.forEach(function (row, r) {
      row.split('').forEach(function (ch, c) {
        svg.appendChild(draw('text', { x: c * 20 + 10, y: r * 20 + 14.6, 'class': isKey && !used[r + ',' + c] ? 'ws-letter ws-other' : 'ws-letter' }, ch));
      });
    });
    return svg;
  }

  function sheet(p, o, isKey) {
    var frame = el('div', 'ws-frame ws-on-' + o.paper + (isKey ? ' ws-iskey' : ''));
    var page = el('section', 'ws-page');
    page.setAttribute('aria-label', isKey ? 'Answer page' : 'Puzzle page');
    page.appendChild(el('p', 'ws-title', (isKey ? 'Answers: ' : '') + o.title));
    if (!isKey) {
      var lines = el('p', 'ws-lines');
      lines.appendChild(el('span', '', 'Name'));
      lines.appendChild(el('span', '', 'Date'));
      page.appendChild(lines);
      page.appendChild(el('p', 'ws-tip', (o.level === 'easy' ? 'Words go across and down.' : 'Words go across, down and on a diagonal, forward and backward.') +
        (p.words.some(function (w) { return w.inside; }) ? ' A short word can be inside a longer one.' : '')));
    }
    page.appendChild(grid(p, isKey));
    var longest = Math.max.apply(null, p.words.map(function (w) { return w.text.length; }));
    var list = el('ul', 'ws-list' + (longest > 14 ? ' ws-long' : ''));
    p.words.forEach(function (w) {
      var li = el('li', '', w.text);
      if (isKey) li.appendChild(el('span', '', ': row ' + w.row + ', column ' + w.col + ', ' + w.route));
      list.appendChild(li);
    });
    page.appendChild(list);
    if (isKey && p.out.length) {
      page.appendChild(el('p', 'ws-tip', 'Not in this puzzle: ' + p.out.slice(0, 6).map(function (x) { return x.text; }).join(', ') +
        (p.out.length > 6 ? ' and ' + (p.out.length - 6) + ' more' : '') + '.'));
    }
    var foot = el('p', 'ws-foot');
    foot.appendChild(el('span', '', 'Puzzle ' + o.number + ', ' + p.n + ' by ' + p.n + ', ' + LEVEL[o.level]));
    foot.appendChild(el('span', '', 'homeschoolaitutor.com/make/word-search/'));
    page.appendChild(foot);
    frame.appendChild(page);
    return frame;
  }

  function setPaper(paper) {
    var css = $('ws-css').sheet;
    for (var i = css.cssRules.length - 1; i >= 0; i--) if (/^@page/.test(css.cssRules[i].cssText)) css.deleteRule(i);
    css.insertRule('@page{size:' + (paper === 'a4' ? 'A4' : 'letter') + ' portrait;margin:.5in}', css.cssRules.length);
  }

  function showOut(p, size) {
    var box = $('ws-out');
    box.textContent = '';
    if (p.out.length) {
      box.appendChild(el('p', 'ws-error', 'Left out of the puzzle: ' + p.out.length));
      var list = el('ul', 'ws-reasons');
      var past = p.out.filter(function (x) { return x.why === 'extra'; });
      p.out.forEach(function (x) {
        if (x.why === 'extra') return;
        var li = el('li');
        li.appendChild(el('b', '', x.text));
        li.appendChild(document.createTextNode(' ' + W.reason(x, size)));
        list.appendChild(li);
      });
      if (past.length) {
        var li = el('li', '', 'Past the limit of ' + W.MAX_WORDS + ' words: ');
        li.appendChild(el('b', '', past.map(function (x) { return x.text; }).join(', ')));
        list.appendChild(li);
      }
      box.appendChild(list);
    }
    var joined = W.together(p.words);
    if (joined) box.appendChild(el('p', 'ws-help', joined));
    var inner = p.words.filter(function (w) { return w.inside; });
    if (inner.length) {
      box.appendChild(el('p', 'ws-help', 'Found inside another word: ' + inner.map(function (w) { return w.text + ' in ' + w.inside; }).join(', ') + '.'));
    }
  }

  /* A screen reader reads these lines out, so only a new line is written. */
  function say(id, text) { if ($(id).textContent !== text) $(id).textContent = text; }

  function noSheet(why) {
    say('ws-status', why);
    $('ws-pages').appendChild(el('p', 'ws-paperonly', why));
  }

  /* Draws both pages from the form. Returns the field to fix, or null. */
  function render() {
    clearTimeout(timer);
    timer = 0;
    var number = $('ws-number');
    var typed = number.value.trim();
    var good = /^\d+$/.test(typed) && Number(typed) >= 1 && Number(typed) <= W.MAX_NUMBER;
    say('ws-number-error', good ? '' : 'Type a whole number from 1 to ' + W.MAX_NUMBER + '.');
    if (good) number.removeAttribute('aria-invalid');
    else number.setAttribute('aria-invalid', 'true');
    $('ws-pages').textContent = '';
    if (!good) { noSheet('No puzzle yet. Fix the puzzle number.'); return number; }
    var o = { text: $('ws-words').value, size: picked('size'), level: picked('level'), number: Number(typed), paper: picked('paper'), title: $('ws-title').value.trim() || 'Word Search' };
    var p = W.build(o);
    showOut(p, o.size);
    setPaper(o.paper);
    if (!p.words.length) {
      noSheet(p.out.length ? 'No puzzle yet. None of these words can go in the grid.' : 'No puzzle yet. Type at least one word.');
      return $('ws-words');
    }
    $('ws-pages').appendChild(sheet(p, o, false));
    if ($('ws-key').checked) $('ws-pages').appendChild(sheet(p, o, true));
    say('ws-status', 'Puzzle ' + o.number + ' with ' + count(p.words.length, 'word') + '.' + (p.out.length ? ' ' + count(p.out.length, 'entry').replace('entrys', 'entries') + ' left out, listed under the word box.' : ''));
    return null;
  }

  function later() { clearTimeout(timer); timer = setTimeout(render, 400); }

  form.addEventListener('input', later);
  /* Boxes and circles redraw at once. A text box waits for its timer: redrawing as it loses
     focus could move the button being clicked out from under the pointer. */
  form.addEventListener('change', function (ev) {
    if (ev.target.type === 'radio' || ev.target.type === 'checkbox') render();
  });
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var fix = render();
    if (fix) fix.focus();
    else window.print();
  });
  $('ws-again').addEventListener('click', function () {
    freshNumber();
    var fix = render();
    if (fix) fix.focus();
  });
  $('ws-clear').addEventListener('click', function () {
    $('ws-words').value = '';
    render();
    $('ws-words').focus();
  });
  /* A print started from the browser menu gets the newest words too. */
  window.addEventListener('beforeprint', function () { if (timer) render(); });
  freshNumber();
  render();
})();
