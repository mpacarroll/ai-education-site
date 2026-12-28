// The copywork page: reads the form, draws the sheets as SVG, prints them (hq#2851).
// Nothing typed here is sent or stored.
(function () {
  'use strict';
  var core = window.CopyworkCore, passages = window.CopyworkPassages;
  var FONT = '"Copywork Print"';
  var NS = 'http://www.w3.org/2000/svg';
  var form = document.getElementById('cw-form');
  if (!form) return;
  var $ = function (id) { return document.getElementById(id); };
  var out = $('cw-pages'), status = $('cw-status'), error = $('cw-error');
  var note = $('cw-note'), printBtn = $('cw-print'), select = $('cw-passage');
  var ready = false, timer = 0;
  var ctx = document.createElement('canvas').getContext('2d');

  function measure(text) {
    ctx.font = '100px ' + FONT;
    return ctx.measureText(text).width / 100;
  }
  function value(name) {
    var el = form.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : '';
  }
  function svg(tag, attrs, text) {
    var el = document.createElementNS(NS, tag);
    Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    if (text) el.textContent = text;
    return el;
  }
  // Typing redraws the sheet, and a screen reader reads these lines out, so only a new line is written.
  function say(el, text) { if (el.textContent !== text) el.textContent = text; }
  function round(n) { return Math.round(n * 1000) / 1000; }

  ['One line', 'A few lines', 'Longer'].forEach(function (label, i) {
    var group = document.createElement('optgroup');
    group.label = label;
    passages.forEach(function (p) {
      if (p.level !== i + 1) return;
      var opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.title + ' (' + p.author.split(',')[0] + ')';
      group.appendChild(opt);
    });
    select.appendChild(group);
  });
  select.value = 'happy-thought';

  function passage() {
    return passages.filter(function (p) { return p.id === select.value; })[0];
  }

  function showSource(p) {
    var box = $('cw-source');
    box.textContent = 'From ' + p.work + ' by ' + p.author + ', ' + p.year + '. ';
    if (p.author === 'Traditional') box.textContent = 'Traditional rhyme, as printed in ' + p.work + ', ' + p.year + '. ';
    var a = document.createElement('a');
    a.href = 'https://www.gutenberg.org/ebooks/' + p.ebook;
    a.textContent = 'Project Gutenberg ebook ' + p.ebook;
    box.appendChild(a);
  }

  function rule(x1, x2, y, kind) {
    var a = { x1: round(x1), x2: round(x2), y1: round(y), y2: round(y) };
    if (kind === 'mid') { a.stroke = '#6E7F92'; a['stroke-width'] = 0.25; a['stroke-dasharray'] = '2.4 1.8'; }
    else { a.stroke = kind === 'base' ? '#333' : '#8593A3'; a['stroke-width'] = kind === 'base' ? 0.4 : 0.25; }
    return svg('line', a);
  }

  function drawPage(result, rows, index, options, source) {
    var p = result.paper, m = result.margin, total = result.pages.length;
    // Half a millimeter short of the paper, so no browser spills a blank page.
    var h = p.h - 0.5;
    var el = svg('svg', { viewBox: '0 0 ' + p.w + ' ' + h, width: p.w + 'mm', height: h + 'mm',
      role: 'img', 'class': 'cw-sheet', 'aria-label': 'Sheet preview, page ' + (index + 1) + ' of ' + total });
    el.appendChild(svg('rect', { width: p.w, height: h, fill: '#FFF' }));
    if (options.name) {
      var y = m + 6, split = p.w - m - 52;
      [['Name', m, 13, split - 6], ['Date', split, 11, p.w - m]].forEach(function (f) {
        el.appendChild(svg('text', { x: f[1], y: y, 'class': 'cw-small', 'font-size': 4.6, fill: '#333' }, f[0]));
        el.appendChild(svg('line', { x1: f[1] + f[2], x2: f[3], y1: y, y2: y, stroke: '#333', 'stroke-width': 0.3 }));
      });
    }
    rows.forEach(function (r) {
      r.cells.forEach(function (c) {
        if (c.label) {
          // At the right end, clear of a tall or accented first letter.
          el.appendChild(svg('text', { x: round(c.x + c.w), y: round(r.top - 1.3), 'text-anchor': 'end', 'class': 'cw-small', 'font-size': 2.9, fill: '#555' }, c.label));
        }
        el.appendChild(rule(c.x, c.x + c.w, r.top, 'top'));
        el.appendChild(rule(c.x, c.x + c.w, r.mid, 'mid'));
        el.appendChild(rule(c.x, c.x + c.w, r.base, 'base'));
        if (c.text) {
          el.appendChild(svg('text', { x: round(c.x + result.inset), y: round(r.base), 'class': 'cw-letters',
            'font-size': round(result.em), fill: c.tone === 'trace' ? '#A6A6A6' : '#111' }, c.text));
        }
      });
    });
    var foot = p.h - 7;
    if (source) el.appendChild(svg('text', { x: m, y: foot, 'class': 'cw-small', 'font-size': 2.9, fill: '#555' }, source));
    if (total > 1) {
      el.appendChild(svg('text', { x: p.w - m, y: foot, 'text-anchor': 'end', 'class': 'cw-small', 'font-size': 2.9, fill: '#555' },
        'Page ' + (index + 1) + ' of ' + total));
    }
    return el;
  }

  function setPaper(paper) {
    var sheet = $('cw-css').sheet, rules = sheet.cssRules;
    for (var i = rules.length - 1; i >= 0; i--) {
      if (/^@page/.test(rules[i].cssText)) sheet.deleteRule(i);
    }
    sheet.insertRule('@page{size:' + (paper === 'a4' ? 'A4' : 'letter') + ' portrait;margin:0}', sheet.cssRules.length);
  }

  function render() {
    clearTimeout(timer);
    timer = 0;
    var source = value('source'), spelling = source === 'spelling';
    ['passage', 'own', 'spelling'].forEach(function (k) { $('cw-' + k + '-box').hidden = k !== source; });
    $('cw-mode-box').hidden = spelling;
    $('cw-left-box').hidden = !spelling;
    var p = passage();
    showSource(p);
    if (!ready) return;
    var options = {
      kind: spelling ? 'spelling' : 'text',
      text: source === 'passage' ? p.text : $(spelling ? 'cw-words' : 'cw-text').value,
      size: value('size'), mode: value('mode'), left: $('cw-left').checked,
      name: $('cw-name').checked, paper: value('paper'), measure: measure
    };
    var result = core.layout(options);
    out.textContent = '';
    say(error, result.error);
    error.hidden = !result.error;
    ['cw-text', 'cw-words'].forEach(function (id) {
      var bad = !!result.error && !$(id).closest('[hidden]');
      if (bad) $(id).setAttribute('aria-invalid', 'true'); else $(id).removeAttribute('aria-invalid');
      $(id).setAttribute('aria-describedby', id + '-help' + (bad ? ' cw-error' : ''));
    });
    printBtn.disabled = !!result.error;
    if (result.error) { say(note, ''); say(status, 'No sheet to print yet.'); return; }
    setPaper(options.paper);
    var credit = '';
    if (source === 'passage') credit = (p.author === 'Traditional' ? '' : p.author + ', ') + p.work + ', ' + p.year;
    result.pages.forEach(function (rows, i) {
      out.appendChild(drawPage(result, rows, i, options, credit));
    });
    var n = result.pages.length;
    say(status, (n === 1 ? '1 page' : n + ' pages') + ', ' + (options.paper === 'a4' ? 'A4' : 'US Letter') + '.' +
      (result.empty ? ' Nothing is typed yet, so this is a blank lined sheet.' : ''));
    var notes = [];
    if (result.shrunk) {
      notes.push('"' + result.widest + '" does not fit on one line at the size you chose, so this sheet uses the ' + result.size + ' size.');
    }
    if (result.missing.length) {
      notes.push('The practice lettering has no ' + result.missing.slice(0, 8).join(' ') + ' so your browser drew ' +
        (result.missing.length === 1 ? 'it' : 'them') + ' in another font. Check that part of the sheet.');
    }
    say(note, notes.join(' '));
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    render();
    if (!printBtn.disabled) window.print();
  });
  form.addEventListener('change', render);
  form.addEventListener('input', function (e) {
    if (e.target.tagName !== 'TEXTAREA') return;
    clearTimeout(timer);
    timer = setTimeout(render, 200);
  });
  // A print started from the browser menu gets the newest text too.
  window.addEventListener('beforeprint', function () { if (timer) render(); });

  render();
  document.fonts.load('100px ' + FONT, 'a').then(function (faces) {
    if (!faces.length) throw new Error('font');
    ready = true;
    render();
  }).catch(function () {
    status.textContent = '';
    error.textContent = 'The practice lettering did not load. Check your connection and reload the page.';
    error.hidden = false;
  });
})();
