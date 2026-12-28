/* High school transcript: the page around the sums (hq#2924).
   Nothing is sent. The only place work is kept is a file the parent saves. */
(function () {
  var T = window.Transcript;
  var $ = function (id) { return document.getElementById(id); };
  var state = T.blank(), before = [], dirty = false, asked = false, result = null, timer = 0;
  var PAGE_HEIGHT = 9.8 * 96; /* US Letter less half-inch margins, with a little to spare. */

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function credits(n) { return T.show(n, 3); }
  function points(n) { return T.show(n, 2, 1); }
  function say(text) {
    $('tr-said').textContent = text; $('tr-undo').hidden = !before.length;
    $('tr-said').parentNode.classList.toggle('on', !!text);
  }
  function remember() { before.push(JSON.stringify(state)); if (before.length > 20) before.shift(); }
  function anything() { return JSON.stringify(state) !== JSON.stringify(T.blank()); }

  /* The boxes to type in */
  function box(label, cls, value, max, set) {
    var l = el('label', cls), i = el('input');
    i.type = 'text'; i.autocomplete = 'off'; i.maxLength = max; i.value = value;
    i.addEventListener('input', function () { set(i.value); changed(); });
    l.append(el('span', '', label), i);
    return l;
  }
  function row(y, yi, c, ci) {
    var r = el('div', 'tr-row');
    r.setAttribute('role', 'group');
    r.setAttribute('aria-label', 'Course ' + (ci + 1));
    function field(name, label) {
      var b = box(label, 'f-' + name, c[name], T.COURSE[name], function (v) { c[name] = v; }), i = b.lastChild;
      i.dataset.at = yi + ' ' + ci + ' ' + name;
      return b;
    }
    var title = field('title', 'Course'), subject = field('subject', 'Subject'), credit = field('credit', 'Credit'), grade = field('grade', 'Grade');
    subject.lastChild.setAttribute('list', 'tr-subjects');
    credit.lastChild.inputMode = 'decimal';
    var kind = el('label', 'f-kind'), pick = el('select');
    pick.autocomplete = 'off';
    Object.keys(T.KINDS).forEach(function (k) { var o = el('option', '', T.KINDS[k]); o.value = k; pick.append(o); });
    pick.value = c.kind;
    pick.addEventListener('change', function () { c.kind = pick.value; changed(); });
    kind.append(el('span', '', 'Type'), pick);
    var gone = el('button', 'tr-remove', 'Remove');
    gone.type = 'button';
    gone.setAttribute('aria-label', 'Remove course ' + (ci + 1) + (y.label ? ' from ' + y.label : ''));
    gone.addEventListener('click', function () {
      remember();
      y.courses.splice(ci, 1);
      if (!y.courses.length) y.courses.push(T.blankCourse());
      changed(true);
      say((T.clean(c.title) || 'The empty row') + ' was removed.');
      focus(yi, Math.min(ci, y.courses.length - 1), 'title');
    });
    var err = el('p', 'tr-err');
    err.id = 'tr-err-' + yi + '-' + ci;
    r.append(title, subject, credit, grade, kind, gone, err);
    r.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.isComposing || e.target.tagName !== 'INPUT') return;
      e.preventDefault();
      if (ci === y.courses.length - 1) addCourse(yi); else focus(yi, ci + 1, 'title');
    });
    return r;
  }
  function focus(yi, ci, field) {
    var n = ci < 0 ? document.querySelector('[data-year="' + yi + '"]') : document.querySelector('[data-at="' + yi + ' ' + ci + ' ' + field + '"]');
    if (n) n.focus();
  }
  function count() { return state.years.reduce(function (n, y) { return n + y.courses.length; }, 0); }
  function addCourse(yi) {
    if (count() >= T.LIMITS.courses) { say('This page holds up to ' + T.LIMITS.courses + ' courses.'); return; }
    state.years[yi].courses.push(T.blankCourse());
    changed(true);
    focus(yi, state.years[yi].courses.length - 1, 'title');
  }
  function drawYears() {
    var home = $('tr-years');
    home.textContent = '';
    state.years.forEach(function (y, yi) {
      var f = el('div', 'tr-year'), head = el('div', 'tr-yearhead');
      f.setAttribute('role', 'group');
      f.setAttribute('aria-label', y.label || 'Year ' + (yi + 1));
      var label = box('Grade or year', '', y.label, T.YEAR.label, function (v) { y.label = v; f.setAttribute('aria-label', v || 'Year ' + (yi + 1)); });
      label.lastChild.dataset.year = yi;
      var span = box('Dates, optional', '', y.span, T.YEAR.span, function (v) { y.span = v; });
      span.lastChild.placeholder = '2026-27';
      head.append(label, span);
      if (yi) {
        var up = el('button', 'tr-remove', 'Move up');
        up.type = 'button';
        up.setAttribute('aria-label', 'Move up ' + (y.label || 'year ' + (yi + 1)));
        up.addEventListener('click', function () {
          remember();
          state.years.splice(yi, 1); state.years.splice(yi - 1, 0, y);
          changed(true); say((y.label || 'The year') + ' moved up.'); focus(yi - 1, -1);
        });
        head.append(up);
      }
      if (state.years.length > 1) {
        var gone = el('button', 'tr-remove', 'Remove year');
        gone.type = 'button';
        gone.setAttribute('aria-label', 'Remove year: ' + (y.label || 'year ' + (yi + 1)) + ' and its courses');
        gone.addEventListener('click', function () {
          remember();
          state.years.splice(yi, 1);
          changed(true); say((y.label || 'The year') + ' and its courses were removed.');
          focus(Math.min(yi, state.years.length - 1), -1);
        });
        head.append(gone);
      }
      f.append(head);
      y.courses.forEach(function (c, ci) { f.append(row(y, yi, c, ci)); });
      var add = el('button', 'tr-btn', 'Add a course');
      add.type = 'button';
      add.setAttribute('aria-label', 'Add a course to ' + (y.label || 'year ' + (yi + 1)));
      add.addEventListener('click', function () { addCourse(yi); });
      f.append(add);
      home.append(f);
    });
    $('tr-add-year').disabled = state.years.length >= T.LIMITS.years;
  }
  function drawScale() {
    var home = $('tr-letters'), grid = el('div', 'tr-lettergrid'), part = state.scale.plusMinus ? 'cut' : 'cutPlain';
    T.names(state.scale).forEach(function (l) {
      var f = el('div', 'tr-letter');
      f.setAttribute('role', 'group');
      f.setAttribute('aria-label', l.replace('+', ' plus').replace('-', ' minus'));
      var c = box('Lowest %', '', state.scale[part][l], T.NUMBER, function (v) { state.scale[part][l] = v; });
      var p = box('Points', '', state.scale.points[l], T.NUMBER, function (v) { state.scale.points[l] = v; });
      c.lastChild.dataset.scale = 'cut ' + l; p.lastChild.dataset.scale = 'points ' + l;
      c.lastChild.inputMode = p.lastChild.inputMode = 'decimal';
      f.append(el('b', '', l), c, p);
      grid.append(f);
    });
    home.textContent = '';
    home.append(grid);
    $('tr-plusminus').checked = state.scale.plusMinus;
    ['honors', 'ap', 'dual'].forEach(function (k) { document.querySelector('[data-scale="extra ' + k + '"]').value = state.scale.extra[k]; });
  }
  function drawAll() {
    document.querySelectorAll('[data-student]').forEach(function (i) { i.value = state.student[i.dataset.student]; });
    document.querySelector('input[name=tr-group][value=' + state.group + ']').checked = true;
    drawYears(); drawScale(); refresh();
  }
  function changed(rows) {
    dirty = true;
    /* Undo puts back a whole earlier copy, so it goes away once there is new typing to lose. */
    if (rows) drawYears(); else if (before.length || $('tr-said').textContent) { before = []; say(''); }
    refresh();
  }

  /* Work it out again and show it */
  function refresh() {
    result = T.work(state);
    var t = result.totals, some = result.courses.length > 0;
    $('tr-numbers').hidden = !some;
    $('tr-empty').hidden = some || !result.ok;
    $('tr-gpa-plain').textContent = t.gpa || 'None yet';
    $('tr-gpa-weighted').textContent = t.gpaWeighted || 'None yet';
    $('tr-earned').textContent = credits(t.earned);
    $('tr-progress').textContent = credits(t.progress);
    // Written only when it changes, or a screen reader would hear it again on every key.
    var ssn = T.ssnIn(state) ? 'Something you typed looks like a social security number. Please take it off.' : '';
    if ($('tr-ssn').textContent !== ssn) $('tr-ssn').textContent = ssn;
    marks();
    problems();
    if (some) working();
    clearTimeout(timer);
    timer = setTimeout(function () {
      var words = some ? (t.gpa ? 'Unweighted ' + t.gpa + ', weighted ' + t.gpaWeighted + ', ' : '') + 'Credits earned: ' + credits(t.earned) + '.' : '';
      if ($('tr-live').textContent !== words) $('tr-live').textContent = words;
      sheets();
    }, 350);
  }
  /* A box is marked wrong once it has something wrong in it and the parent has moved on,
     or when they ask to print. */
  function marks() {
    var now = document.activeElement, byRow = {};
    result.problems.forEach(function (p) {
      var i = p.student ? document.querySelector('[data-student="' + p.student + '"]') : p.scale ? document.querySelector('[data-scale="' + p.scale + '"]') : p.course < 0 ? document.querySelector('[data-year="' + p.year + '"]') :
        document.querySelector('[data-at="' + p.year + ' ' + p.course + ' ' + p.field + '"]');
      p.box = i;
      p.show = !!i && (asked || (i !== now && T.clean(i.value) !== ''));
      if (p.show && p.course >= 0) (byRow[p.year + '-' + p.course] = byRow[p.year + '-' + p.course] || []).push(p.message);
    });
    var bad = result.problems.filter(function (p) { return p.show; });
    document.querySelectorAll('#tr-tool input[type=text]').forEach(function (i) {
      var p = bad.filter(function (b) { return b.box === i; })[0];
      if (p) i.setAttribute('aria-invalid', 'true'); else i.removeAttribute('aria-invalid');
      if (i.dataset.at) {
        if (p) i.setAttribute('aria-describedby', 'tr-err-' + p.year + '-' + p.course); else if (/grade$/.test(i.dataset.at)) i.setAttribute('aria-describedby', 'tr-grade-help'); else i.removeAttribute('aria-describedby');
      } else if (i.dataset.scale) {
        if (p) i.setAttribute('aria-describedby', 'tr-scale-error'); else i.removeAttribute('aria-describedby');
      }
    });
    document.querySelectorAll('.tr-row .tr-err').forEach(function (e) { e.textContent = (byRow[e.id.slice(7)] || []).join(' '); });
    $('tr-scale-error').textContent = bad.filter(function (p) { return p.scale; }).map(function (p) { return p.message; }).join(' ');
  }
  function goTo(p) {
    var li = el('li'), b = el('button', 'tr-link', p.message);
    b.type = 'button';
    b.addEventListener('click', function () {
      if (p.scale && !/^extra/.test(p.scale)) $('tr-scale').open = true;
      if (p.box) p.box.focus(); else focus(p.year, p.course, p.field);
    });
    li.append(b);
    return li;
  }
  function problems() {
    var home = $('tr-problems'), list = home.querySelector('ul');
    home.hidden = !result.problems.length;
    $('tr-problems-title').textContent = !result.ok ? 'Fix the grading scale to see the averages.' :
      result.left ? plural(result.left, 'course is', 'courses are') + ' not counted yet.' : 'One more thing before you print.';
    list.textContent = '';
    result.problems.forEach(function (p) { list.append(goTo(p)); });
    var check = $('tr-check').querySelector('ul');
    $('tr-check').hidden = !result.notes.length;
    check.textContent = '';
    result.notes.forEach(function (n) { check.append(goTo(n)); });
  }

  function sentence(sum, t) {
    var d = T.longhand(sum, t.counted), answer = T.average(sum, t.counted);
    return T.show(sum, 5) + ' grade points \u00f7 ' + credits(t.counted) + (t.counted === 1000 ? ' credit = ' : ' credits = ') + d.text + (d.exact ? (d.text === answer ? '' : ', rounded to ' + answer) : '..., rounded to ' + answer);
  }
  function cells(r, tag, list) {
    list.forEach(function (x, i) { var c = el(tag, i > 1 ? 'n' : '', x); if (tag === 'th') c.scope = 'col'; r.append(c); });
    return r;
  }
  function working() {
    var home = $('tr-working'), t = result.totals, rest = result.courses.filter(function (c) { return !c.counted; });
    home.textContent = '';
    if (t.counted) {
      var wrap = el('div', 'tr-scroll'), table = el('table'), head = el('thead'), body = el('tbody'), foot = el('tfoot');
      wrap.tabIndex = 0; wrap.setAttribute('role', 'region'); wrap.setAttribute('aria-label', 'The math, course by course');
      head.append(cells(el('tr'), 'th', ['Course', 'Grade', 'Credit', 'Points', 'Credit \u00d7 points', 'Extra', 'Weighted']));
      result.courses.forEach(function (c) {
        if (!c.counted) return;
        body.append(cells(el('tr'), 'td', [c.title, c.grade, credits(c.credit), points(c.points), T.show(c.credit * c.points, 5), c.extra ? '+' + points(c.extra) : '0', T.show(c.credit * (c.points + c.extra), 5)]));
      });
      foot.append(cells(el('tr'), 'td', ['Total', '', credits(t.counted), '', T.show(t.plain, 5), '', T.show(t.weighted, 5)]));
      table.append(head, body, foot); wrap.append(table);
      home.append(wrap, el('p', '', 'Unweighted: ' + sentence(t.plain, t) + '.'), el('p', '', 'Weighted: ' + sentence(t.weighted, t) + '.'));
    }
    if (rest.length) home.append(el('p', '', 'Not in the average: ' + rest.map(function (c) { return c.title + ' (' + c.grade + ')'; }).join(', ') + '.'));
  }

  /* The printed pages */
  function page(size, snug) {
    var p = el('div', 'tr-page' + (snug ? ' snug' : '')), inner = el('div');
    p.style.fontSize = size + 'pt';
    p.append(inner);
    $('tr-sheets').append(p);
    return inner;
  }
  function tall(inner) { return inner.offsetHeight > PAGE_HEIGHT; }
  function studentName() { return T.clean(state.student.name); }
  function top() {
    var f = document.createDocumentFragment(), who = el('div', 'about'), s = state.student;
    f.append(el('h3', '', 'High School Transcript'));
    [['Student', s.name], ['School', s.school], ['Date of birth', s.birth], ['Address', s.address], ['Graduation', s.graduation], ['Phone or email', s.contact]].forEach(function (x) {
      var v = T.clean(x[1]);
      if (!v) return;
      var p = el('p');
      p.append(el('b', '', x[0] + ': '), v);
      who.append(p);
    });
    if (result.problems.length) {
      f.append(el('p', 'draft', ['Draft.'].concat(result.left ? plural(result.left, 'course', 'courses') + ' left out because something is missing.' : [],
        result.problems.filter(function (p) { return p.student || p.course < 0; }).map(function (p) { return p.message; })).join(' ')));
    }
    f.append(who);
    return f;
  }
  function table() {
    var t = el('table', 'list'), h = el('thead'), r = el('tr');
    ['Course', state.group === 'year' ? 'Subject' : 'Year', 'Type', 'Credit', 'Grade'].forEach(function (x, i) {
      var c = el('th', 'c' + (i + 1) + (i === 3 ? ' n' : ''), x); c.scope = 'col'; r.append(c);
    });
    h.append(r); t.append(h);
    return t;
  }
  function groupRow(g, again) {
    var r = el('tr', 'grp'), c = el('th'), t = g.totals;
    c.colSpan = 5; c.scope = 'rowgroup';
    if (!again) c.append(el('span', '', credits(t.earned) + (t.earned === 1000 ? ' credit' : ' credits') + (t.progress ? ', ' + credits(t.progress) + ' in progress' : '') + (t.gpa && state.group === 'year' ? ', unweighted average ' + t.gpa : '')));
    c.append(g.name + (again ? ', continued' : ''));
    r.append(c);
    return r;
  }
  function courseRow(c) {
    var r = el('tr');
    r.append(el('td', '', c.title), el('td', '', state.group === 'year' ? c.subject : c.year), el('td', '', T.KINDS[c.kind]), el('td', 'n', credits(c.credit)), el('td', 'g', c.grade));
    return r;
  }
  function used(test) { return result.courses.some(test); }
  function end() {
    var e = el('div', 'end'), sums = el('div', 'sums'), t = result.totals, a = el('div'), b = el('div'), dl = el('dl'), many = result.subjects.length > 16, ds = el('dl', many ? 'three' : result.subjects.length > 4 && !result.subjects.some(function (s) { return s.progress; }) ? 'two' : '');
    function line(d, name, value, math) { var x = el('div'); x.append(el('dt', '', name), el('dd', '', value)); if (math) x.append(el('dd', 'math', math)); d.append(x); }
    a.append(el('h4', '', 'Summary'));
    line(dl, 'Credits earned', credits(t.earned));
    if (t.progress) line(dl, 'Credits in progress', credits(t.progress));
    if (t.gpa) {
      line(dl, 'Grade point average, unweighted', t.gpa, sentence(t.plain, t));
      if (t.weighted !== t.plain) line(dl, 'Grade point average, weighted', t.gpaWeighted, sentence(t.weighted, t));
    }
    a.append(dl);
    b.append(el('h4', '', 'Credits by subject'));
    result.subjects.forEach(function (s) { line(ds, s.name, credits(s.earned) + (s.progress ? ' (+' + credits(s.progress) + ' in progress)' : '')); });
    b.append(ds);
    /* A long list of subjects gets the full width under the summary. */
    if (many) sums.className = 'sums many';
    sums.append(a, b);

    var scale = result.scale, st = el('table', 'scale'), sh = el('thead'), sb = el('tbody'), r1 = el('tr'), r2 = el('tr'), r3 = el('tr'), list = T.names(scale);
    function first(r, x, scope) { var h = el('th', '', x); h.scope = scope; r.append(h); }
    first(r1, 'Grading scale', 'col'); first(r2, 'Lowest percent', 'row'); first(r3, 'Grade points', 'row');
    list.concat('F').forEach(function (l) {
      first(r1, l, 'col');
      r2.append(el('td', '', l === 'F' ? 'below' : T.show(scale.cut[l], 2)));
      r3.append(el('td', '', l === 'F' ? '0' : points(scale.points[l])));
    });
    sh.append(r1); sb.append(r2, r3); st.append(sh, sb);
    var key = [], extra = ['honors', 'ap', 'dual'].filter(function (k) { return used(function (c) { return c.kind === k && c.extra; }); });
    if (!scale.plusMinus && used(function (c) { return c.letter && c.letter.length > 1; })) key.push('Plus and minus grades count the same as the plain letter.');
    if (extra.length) key.push('Weighted average adds ' + extra.map(function (k) { return points(scale.extra[k]) + ' for ' + (k === 'ap' ? 'AP' : T.KINDS[k].toLowerCase()); }).join(', ') + '.');
    if (used(function (c) { return c.status === 'percent'; })) key.push('Percents are not rounded before they are matched to a letter.');
    if (used(function (c) { return c.status === 'pass'; })) key.push('P: passed, credit earned, not in the average.');
    if (used(function (c) { return c.status === 'nopass'; })) key.push('NP: not passed, no credit, not in the average.');
    if (used(function (c) { return c.status === 'progress'; })) key.push('IP: in progress, not in the average.');
    if (used(function (c) { return c.letter === 'F'; })) key.push('F: no credit, counted in the average as 0.');
    e.append(sums, st);
    if (key.length) e.append(el('p', 'key', key.join(' ')));
    if (T.clean(state.student.notes)) e.append(el('p', 'notes', 'Notes: ' + T.clean(state.student.notes)));
    e.append(el('p', 'vow', 'I made this transcript as the student\'s parent or guardian. To the best of my knowledge, it is correct.'));
    var sign = el('div', 'sign'), parent = T.clean(state.student.parent);
    sign.append(el('p', '', 'Signature' + (parent ? ' of ' + parent : ' of parent or guardian')), el('p', '', 'Date'));
    e.append(sign);
    return e;
  }
  function fillOne(size, snug) {
    var inner = page(size, snug), t = table();
    inner.append(top(), t);
    result.groups.forEach(function (g) {
      var b = el('tbody');
      b.append(groupRow(g));
      g.courses.forEach(function (c) { b.append(courseRow(c)); });
      t.append(b);
    });
    inner.append(end());
    return !tall(inner);
  }
  function fillMany(size) {
    var inner, t = table();
    function next(name) {
      inner = page(size);
      var c = el('p', 'cont');
      c.append(el('span', '', name), el('span', 'no', 'Page 1 of 1'));
      inner.append(c);
    }
    var again = 'High School Transcript' + (studentName() ? ', ' + studentName() : '');
    next('');
    inner.append(top(), t);
    result.groups.forEach(function (g) {
      var b = el('tbody'), i = 0;
      b.append(groupRow(g)); t.append(b);
      while (i < g.courses.length) {
        b.append(courseRow(g.courses[i])); i++;
        if (!tall(inner)) continue;
        /* Take back the row that did not fit, and one more if it would be alone on
           either side of the break. */
        var here = b.rows.length - 1, back = 1;
        if (i === g.courses.length && here > 3) back = 2;
        if (here - back < 2) back = here;
        var first = b === t.tBodies[0];
        if (back === here && first) back = 1;
        if (here - back < 1 && first) continue;
        for (var k = 0; k < back; k++) { b.lastChild.remove(); i--; }
        if (b.rows.length < 2) b.remove();
        next(again);
        t = table(); inner.append(t);
        b = el('tbody'); b.append(groupRow(g, i > 0)); t.append(b);
      }
    });
    var e = end();
    inner.append(e);
    if (tall(inner)) { e.remove(); next(again); inner.append(e); }
    /* Dozens of subjects can still be too long for a page, and a page that runs over makes
       every page number wrong. Use smaller type for this one. */
    for (var s = size - 0.5; tall(inner) && s >= 5; s -= 0.5) inner.parentNode.style.fontSize = s + 'pt';
    var all = $('tr-sheets').querySelectorAll('.no');
    all.forEach(function (n, i) { n.textContent = 'Page ' + (i + 1) + ' of ' + all.length; });
  }
  function sheets() {
    clearTimeout(timer);
    var home = $('tr-sheets'), show = result.ok && result.courses.length > 0, sizes = [[11], [10.5], [10], [10, true], [9.5, true], [9, true], [8.5, true]], done = false;
    document.body.classList.toggle('tr-ready', show);
    $('tr-preview').hidden = !show;
    home.textContent = '';
    if (!show) return;
    home.style.setProperty('--z', 1);
    for (var i = 0; i < sizes.length && !done; i++) {
      home.textContent = '';
      done = fillOne(sizes[i][0], sizes[i][1]);
    }
    if (!done) { home.textContent = ''; fillMany(10); }
    $('tr-pages').textContent = plural(home.children.length, 'page', 'pages') + ', on US Letter or A4.' + (result.problems.length ? ' It is marked as a draft until the list above is empty.' : '');
    fit();
  }
  function fit() {
    var width = $('tr-preview').clientWidth;
    if (width) $('tr-sheets').style.setProperty('--z', Math.min(1, width / (8.2 * 96)));
  }

  /* Save, open, undo */
  function save() {
    var a = el('a'), name = T.fileName(state), url = URL.createObjectURL(new Blob([T.toFile(state)], { type: 'application/json' }));
    a.href = url; a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
    dirty = false;
    say('Your browser is saving ' + name + '. Check that it is in your downloads before you close this page.');
  }
  /* Undo goes away at the next key press, so typing that was never saved is asked about first. */
  function mayReplace(what) {
    return !(dirty && anything()) || window.confirm(what + ' takes the place of what you typed. Go on?');
  }
  function replace(next, words) {
    if (anything()) remember();
    state = next; asked = false;
    drawAll();
    say(words);
  }
  function openFile(file) {
    $('tr-file-error').textContent = '';
    function no(m) { $('tr-file-error').textContent = m + (anything() ? ' What you have here has not changed.' : ''); }
    if (file.size > T.LIMITS.bytes) { no('That file is too big to be a transcript saved from this page.'); return; }
    file.text().then(function (text) {
      var got = T.fromFile(text);
      if (got.error) { no(got.error); return; }
      if (!mayReplace('The saved file')) return;
      replace(got.state, 'Your saved transcript is open.');
      dirty = false;
    }, function () { no('Your browser could not read that file. Try choosing it again.'); });
  }

  /* A box stops taking letters at its limit without a word, so a long paste would be cut quietly. */
  $('tr-tool').addEventListener('input', function (e) {
    if (e.target.maxLength > 0 && e.target.value.length >= e.target.maxLength) say('That box is full at ' + e.target.maxLength + ' characters. Check that the end was not cut off.');
  });
  document.querySelectorAll('[data-save]').forEach(function (b) { b.addEventListener('click', save); });
  $('tr-open').addEventListener('click', function () { $('tr-file').click(); });
  $('tr-file').addEventListener('change', function () { var f = this.files[0]; this.value = ''; if (f) openFile(f); });
  $('tr-example').addEventListener('click', function () { if (!mayReplace('The example')) return; replace(T.example(), 'This is a made-up student.'); dirty = false; });
  $('tr-clear').addEventListener('click', function () { replace(T.blank(), 'Everything was cleared.'); dirty = before.length > 0; });
  $('tr-undo').addEventListener('click', function () {
    if (!before.length) return;
    state = JSON.parse(before.pop()); dirty = true;
    drawAll();
    say('Put back.');
    if ($('tr-undo').hidden) $('tr-open').focus();
  });
  document.querySelectorAll('[data-student]').forEach(function (i) {
    i.maxLength = T.STUDENT[i.dataset.student];
    i.addEventListener('input', function () { state.student[i.dataset.student] = i.value; changed(); });
  });
  ['honors', 'ap', 'dual'].forEach(function (k) {
    var i = document.querySelector('[data-scale="extra ' + k + '"]');
    i.maxLength = T.NUMBER;
    i.addEventListener('input', function () { state.scale.extra[k] = i.value; changed(); });
  });
  $('tr-plusminus').addEventListener('change', function () { state.scale.plusMinus = this.checked; drawScale(); changed(); });
  $('tr-scale-reset').addEventListener('click', function () { remember(); state.scale = T.startingScale(); drawScale(); changed(true); say('The starting scale is back.'); });
  document.querySelectorAll('input[name=tr-group]').forEach(function (r) { r.addEventListener('change', function () { state.group = r.value; changed(); }); });
  $('tr-add-year').addEventListener('click', function () { state.years.push(T.blankYear('')); changed(true); focus(state.years.length - 1, -1); });
  $('tr-tool').addEventListener('focusout', function () { setTimeout(function () { result = result || T.work(state); marks(); }, 0); });
  $('tr-print').addEventListener('click', function () {
    asked = true;
    refresh();
    if (!result.courses.length && !result.problems.length) { asked = false; say('Add a course before you print.'); focus(0, 0, 'title'); return; }
    if (result.problems.length) { $('tr-problems').focus(); return; }
    sheets();
    window.print();
  });
  /* The browser offers the page title as the name of a PDF. */
  var title = document.title;
  window.addEventListener('beforeprint', function () {
    sheets();
    if (document.body.classList.contains('tr-ready')) document.title = (studentName() ? studentName() + ' ' : '') + 'High School Transcript';
  });
  window.addEventListener('afterprint', function () { document.title = title; });
  window.addEventListener('resize', fit);
  window.addEventListener('beforeunload', function (e) { if (dirty && anything()) { e.preventDefault(); e.returnValue = ''; } });

  $('tr-tool').hidden = false;
  drawAll();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (result.courses.length) sheets(); });
})();
