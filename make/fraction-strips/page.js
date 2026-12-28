/* The form, the preview and printing. Reading and placing are in core.js (hq#2974).
   Pages are drawn as SVG, because a browser can round the edge of an ordinary box to a whole
   pixel, and then sevenths would not be equal. */
(function () {
  'use strict';
  var F = window.FractionStrips;
  var $ = function (id) { return document.getElementById(id); };
  var form = $('fs-form');
  if (!F || !form) return;
  var NS = 'http://www.w3.org/2000/svg', timer = 0;
  var NAMES = ['', 'wholes', 'halves', 'thirds', 'fourths', 'fifths', 'sixths', 'sevenths', 'eighths', 'ninths', 'tenths', 'elevenths', 'twelfths'];
  var FIELDS = ['start', 'end', 'step', 'every'];
  var ticks = Array.from(form.querySelectorAll('input[name="part"]'));

  function picked(name) { return form.querySelector('input[name="' + name + '"]:checked').value; }
  /* A screen reader reads these lines out, so only a new line is written. */
  function say(id, text) { if ($(id).textContent !== text) $(id).textContent = text; }
  function mark(node, wrong) { if (wrong) node.setAttribute('aria-invalid', 'true'); else node.removeAttribute('aria-invalid'); }

  function svg(tag, set) {
    var n = document.createElementNS(NS, tag);
    for (var k in set) n.setAttribute(k, set[k]);
    return n;
  }

  function show(items, paper, label) {
    var p = F.PAPERS[paper], box = $('fs-pages');
    box.textContent = '';
    var frame = document.createElement('div');
    frame.className = 'fs-frame fs-on-' + paper;
    /* Two units short of the paper, so rounding cannot add an empty page. */
    var page = svg('svg', { viewBox: '0 0 ' + p.w + ' ' + (p.h - 2), role: 'img', 'aria-label': label });
    items.forEach(function (t) {
      if (t.line) page.appendChild(svg('line', { x1: t.x1, y1: t.y1, x2: t.x2, y2: t.y2, 'stroke-width': t.w, 'class': 'fs-' + t.line }));
      else page.appendChild(svg('text', { x: t.x, y: t.y, 'font-size': t.size, 'text-anchor': t.anchor })).textContent = t.text;
    });
    frame.appendChild(page);
    box.appendChild(frame);
  }

  function setPaper(paper) {
    var css = $('fs-css').sheet;
    for (var i = css.cssRules.length - 1; i >= 0; i--) if (/^@page/.test(css.cssRules[i].cssText)) css.deleteRule(i);
    css.insertRule('@page{size:' + (paper === 'a4' ? 'A4' : 'letter') + ' portrait;margin:0}', css.cssRules.length);
  }

  function nothing(why) {
    var p = document.createElement('p');
    p.className = 'fs-paperonly';
    p.textContent = 'Nothing to print yet. ' + why;
    $('fs-pages').textContent = '';
    $('fs-pages').appendChild(p);
    say('fs-status', 'Nothing to print yet. Fix the line in red.');
  }

  /* Draws everything from the form. Returns the field to fix, or null. */
  function render() {
    clearTimeout(timer);
    timer = 0;
    var make = picked('make'), paper = picked('paper'), name = paper === 'a4' ? 'A4' : 'US Letter';
    $('fs-strips').hidden = make !== 'strips';
    $('fs-lines').hidden = make !== 'lines';
    setPaper(paper);
    say('fs-how', 'In the print window, choose ' + name + ' paper, portrait, and 100 percent scale.');
    if (make === 'strips') {
      var parts = ticks.filter(function (t) { return t.checked; }).map(function (t) { return Number(t.value); });
      var why = parts.length ? '' : 'Check at least one kind of strip.';
      say('fs-part-error', why);
      ticks.forEach(function (t) { mark(t, !!why); });
      if (why) { nothing(why); return ticks[0]; }
      var labeled = picked('words') === 'labeled';
      var list = parts.map(function (d) { return NAMES[d]; }).join(', ');
      show(F.strips(parts, labeled, paper), paper, 'One page of ' + (labeled ? 'labeled' : 'blank') + ' strips, all the same length: ' + list);
      say('fs-status', parts.length + (parts.length === 1 ? ' strip' : ' strips, all the same length,') + ' on one page.');
      return null;
    }
    var labels = picked('labels');
    $('fs-every-row').hidden = labels !== 'some';
    var made = F.plan({ start: $('fs-start').value, end: $('fs-end').value, step: $('fs-step').value, every: $('fs-every').value, labels: labels, style: $('fs-style').value });
    $('fs-style-row').hidden = !FIELDS.slice(0, 3).some(function (k) { return /[\/\u2044]/.test($('fs-' + k).value); });
    FIELDS.forEach(function (k) { mark($('fs-' + k), made.at === k); });
    say('fs-line-error', made.why && made.at !== 'every' ? made.why : '');
    say('fs-every-error', made.at === 'every' ? made.why : '');
    if (made.why) { nothing(made.why); return $('fs-' + made.at); }
    var count = Number($('fs-count').value), what = 'from ' + made.from + ' to ' + made.to + ' in steps of ' + made.by;
    show(F.lines(made, count, paper), paper, 'One page of ' + count + (count === 1 ? ' number line ' : ' number lines ') + what);
    say('fs-status', count + (count === 1 ? ' line ' : ' lines ') + what + ', on one page.');
    return null;
  }

  function later() { clearTimeout(timer); timer = setTimeout(render, 400); }
  form.addEventListener('input', later);
  /* Boxes and circles redraw at once. A text box waits for its timer: redrawing as it loses
     focus could move the button being clicked out from under the pointer. */
  form.addEventListener('change', function (ev) { if (ev.target.type !== 'text') render(); });
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var fix = render();
    if (fix) fix.focus();
    else window.print();
  });
  [['fs-all', true], ['fs-none', false]].forEach(function (b) {
    $(b[0]).addEventListener('click', function () {
      ticks.forEach(function (t) { t.checked = b[1]; });
      render();
    });
  });
  /* A print started from the browser menu gets the newest numbers too. */
  window.addEventListener('beforeprint', function () { if (timer) render(); });
  render();
})();
