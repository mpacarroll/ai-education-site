/* The form, the preview and printing. The math is in core.js (hq#2823). */
(function () {
  'use strict';
  var M = window.MathSheet;
  var form = document.getElementById('ms-form');
  if (!M || !form) return;
  var $ = function (id) { return document.getElementById(id); };
  var pagesBox = $('ms-pages');
  var status = $('ms-status');
  var seed = freshSeed();

  function freshSeed() { return Math.floor(Math.random() * M.SEEDS); }
  function boxes(name) { return Array.prototype.slice.call(document.querySelectorAll('input[name="' + name + '"]')); }
  function picked(name) { return boxes(name).filter(function (b) { return b.checked; }).map(function (b) { return b.value; }); }
  function whole(id) {
    var v = $(id).value.trim();
    return /^\d+$/.test(v) ? Number(v) : NaN;
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function read() {
    var s = M.defaults();
    s.ops = picked('op');
    M.OPS.forEach(function (op) {
      ['a', 'b'].forEach(function (side) { s[op][side] = [whole(op + '-' + side + '-from'), whole(op + '-' + side + '-to')]; });
    });
    s.mul.facts = picked('mul-fact').map(Number);
    s.div.facts = picked('div-fact').map(Number);
    s.sub.negatives = $('sub-negatives').checked;
    s.div.remainders = $('div-remainders').checked;
    s.count = whole('count');
    s.stacked = picked('layout')[0] === 'stacked';
    s.large = $('large').checked;
    return s;
  }

  function fill(s) {
    boxes('op').forEach(function (b) { b.checked = s.ops.indexOf(b.value) >= 0; });
    s.ops.forEach(function (op) {
      ['a', 'b'].forEach(function (side) {
        $(op + '-' + side + '-from').value = s[op][side][0];
        $(op + '-' + side + '-to').value = s[op][side][1];
      });
    });
    ['mul', 'div'].forEach(function (op) {
      boxes(op + '-fact').forEach(function (b) { b.checked = s[op].facts.indexOf(Number(b.value)) >= 0; });
    });
    $('sub-negatives').checked = s.sub.negatives;
    $('div-remainders').checked = s.div.remainders;
    $('count').value = s.count;
    boxes('layout').forEach(function (b) { b.checked = (b.value === 'stacked') === s.stacked; });
    $('large').checked = s.large;
  }

  function showSections(s) {
    M.OPS.forEach(function (op) { $(op + '-set').hidden = s.ops.indexOf(op) < 0; });
    ['mul', 'div'].forEach(function (op) { $(op + '-a-box').hidden = s[op].facts.length > 0; });
  }

  function showErrors(errors) {
    ['ops', 'count'].concat(M.OPS).forEach(function (k) {
      var mine = errors.filter(function (e) { return (e.op || e.field) === k; });
      var box = $(k + '-error');
      box.textContent = mine.map(function (e) { return e.message; }).join(' ');
      box.hidden = !mine.length;
    });
    M.OPS.forEach(function (op) {
      ['a', 'b'].forEach(function (side) {
        var bad = errors.some(function (e) { return e.op === op && e.field === side; });
        ['from', 'to'].forEach(function (end) { mark($(op + '-' + side + '-' + end), bad, op + '-error'); });
      });
    });
    mark($('count'), errors.some(function (e) { return e.field === 'count'; }), 'count-error');
  }

  function mark(input, bad, errorId) {
    if (bad) {
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', errorId);
    } else {
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
    }
  }

  function across(p) { return p.a + ' ' + M.SIGN[p.op] + ' ' + p.b + ' ='; }

  function problem(p, n, stacked) {
    var li = el('li');
    li.appendChild(el('span', 'ms-num', n + '.'));
    if (!stacked) {
      li.appendChild(el('span', '', across(p)));
      li.appendChild(el('span', 'ms-blank'));
      return li;
    }
    li.appendChild(el('span', 'sr', across(p)));
    var box;
    if (p.op === 'div') {
      box = el('span', 'ms-long');
      box.appendChild(el('span', '', p.b));
      box.appendChild(el('span', 'ms-house', p.a));
    } else {
      box = el('span', 'ms-stack');
      box.appendChild(el('span', '', p.a));
      var low = el('span', 'ms-low');
      low.appendChild(el('span', '', M.SIGN[p.op]));
      low.appendChild(el('span', '', p.b));
      box.appendChild(low);
    }
    box.setAttribute('aria-hidden', 'true');
    li.appendChild(box);
    return li;
  }

  function solved(p, n) {
    var li = el('li');
    li.appendChild(el('span', 'ms-num', n + '.'));
    var line = el('span', '', across(p) + ' ');
    line.appendChild(el('span', 'ms-answer', M.answerText(p)));
    li.appendChild(line);
    return li;
  }

  function paper(s, isKey, group, first, part, parts, code) {
    var plan = M.layout(s)[isKey ? 'key' : 'problems'];
    var frame = el('div', 'ms-frame' + (isKey ? ' ms-iskey' : ''));
    var page = el('section', 'ms-page');
    page.setAttribute('aria-label', (isKey ? 'Answer key' : 'Sheet') + (parts > 1 ? ', page ' + part + ' of ' + parts : ''));
    var head = el('div', 'ms-head');
    var title = el('p', 'ms-title', '');
    title.appendChild(el('span', '', (isKey ? 'Answer key. ' : '') + M.title(s)));
    if (parts > 1) title.appendChild(el('small', '', 'Page ' + part + ' of ' + parts));
    head.appendChild(title);
    if (!isKey) {
      var lines = el('p', 'ms-lines');
      lines.appendChild(el('span', '', 'Name'));
      lines.appendChild(el('span', '', 'Date'));
      head.appendChild(lines);
      if (s.ops.indexOf('div') >= 0 && s.div.remainders) head.appendChild(el('p', 'ms-note', 'Some division problems have a remainder. Write it after an R, such as 4 R 2.'));
    }
    page.appendChild(head);
    var list = el('ol', 'ms-list' + (!isKey && s.stacked ? ' ms-tight' : ''));
    list.style.setProperty('--cols', plan.cols);
    list.style.setProperty('--row', plan.row);
    list.style.setProperty('--size', plan.size);
    group.forEach(function (p, i) { list.appendChild(isKey ? solved(p, first + i) : problem(p, first + i, s.stacked)); });
    page.appendChild(list);
    var foot = el('p', 'ms-foot');
    var left = el('span', '', 'Sheet code ');
    left.appendChild(el('b', '', code));
    foot.appendChild(left);
    foot.appendChild(el('span', '', 'homeschoolaitutor.com/make/math-sheet/'));
    page.appendChild(foot);
    frame.appendChild(page);
    return frame;
  }

  /* Draws the sheet from the form. Returns the first problem with the settings, or null. */
  function draw(note) {
    var s = read();
    showSections(s);
    var errors = M.validate(s);
    showErrors(errors);
    pagesBox.textContent = '';
    if (errors.length) {
      status.textContent = 'No sheet yet. Fix the settings marked in the form.';
      pagesBox.appendChild(el('p', 'ms-paperonly', 'No sheet to print yet. Fix the settings marked in the form.'));
      return errors[0];
    }
    var made = M.build(s, seed);
    var code = M.encode(s, seed);
    var plan = M.layout(s);
    [false, true].forEach(function (isKey) {
      var per = plan[isKey ? 'key' : 'problems'].perPage;
      var groups = M.pages(made.problems, per);
      groups.forEach(function (g, i) { pagesBox.appendChild(paper(s, isKey, g, i * per + 1, i + 1, groups.length, code)); });
    });
    pagesBox.classList.toggle('ms-nokey', !$('key').checked);
    var extra = s.count - made.poolSize;
    var text = s.count + ' problems.';
    if (extra > 0) {
      text = 'These settings make only ' + made.poolSize + ' different problem' + (made.poolSize === 1 ? '' : 's') +
        ', so ' + extra + ' of the ' + s.count + (extra === 1 ? ' is a repeat.' : ' are repeats.');
    }
    status.textContent = (note ? note + ' ' : '') + text;
    return null;
  }

  function focusError(e) {
    var target = e.field === 'ops' ? boxes('op')[0] : e.field === 'count' ? $('count') : $(e.op + '-' + e.field + '-from');
    target.focus();
  }

  form.addEventListener('change', function () { draw(); });
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var error = draw();
    if (error) focusError(error);
    else window.print();
  });
  $('again').addEventListener('click', function () {
    seed = freshSeed();
    var error = draw('New problems.');
    if (error) focusError(error);
  });
  $('code-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var input = $('code');
    var found = M.decode(input.value);
    if (!found) {
      $('code-error').textContent = input.value.trim()
        ? 'That is not a sheet code from this page. Check each letter and number against the bottom of the sheet.'
        : 'Type the sheet code first.';
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    $('code-error').textContent = '';
    input.removeAttribute('aria-invalid');
    seed = found.seed;
    fill(found.settings);
    draw('Sheet opened.');
    $('preview').focus();
  });
  /* Catches a number typed just before printing from the browser menu. */
  window.addEventListener('beforeprint', function () { draw(); });
  draw();
})();
