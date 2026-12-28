/* School day counter: the page around the counting (hq#2945).
   Nothing is sent, and nothing is kept once the page is closed. */
(function () {
  var D = window.SchoolDays;
  var $ = function (id) { return document.getElementById(id); };
  var FIELDS = ['today', 'done', 'start', 'missed', 'target', 'by', 'title'];
  var state = D.blank(D.today(new Date())), result = null, ran = false, timer = 0, rows = 0;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function days(n, kind) { return n + ' ' + (kind ? kind + ' ' : '') + (n === 1 ? 'day' : 'days'); }

  /* The form */
  function read() {
    FIELDS.forEach(function (f) {
      var i = $('sd-' + f);
      /* A half-typed date has an empty value. 'part' keeps it from passing for an empty box. */
      state[f] = i.validity.badInput ? 'part' : i.value;
    });
    state.todayDone = $('sd-todaydone').checked;
    state.mode = document.querySelector('[name=sd-mode]:checked').value;
    document.querySelectorAll('[data-weekday]').forEach(function (i) { state.weekdays[i.dataset.weekday] = i.checked; });
    state.breaks = Array.from($('sd-breaks').children, function (r) {
      var b = {};
      r.querySelectorAll('input').forEach(function (i) { b[i.dataset.part] = i.validity.badInput ? 'part' : i.value; });
      return b;
    });
  }
  function fill() {
    FIELDS.forEach(function (f) { $('sd-' + f).value = state[f]; });
    $('sd-todaydone').checked = state.todayDone;
    document.querySelectorAll('[name=sd-mode]').forEach(function (i) { i.checked = i.value === state.mode; });
    document.querySelectorAll('[data-weekday]').forEach(function (i) { i.checked = state.weekdays[i.dataset.weekday]; });
    $('sd-breaks').textContent = '';
    state.breaks.forEach(addBreak);
    mode();
  }
  function mode() {
    var count = document.querySelector('[name=sd-mode]:checked').value === 'count';
    $('sd-bycount').hidden = !count;
    $('sd-bystart').hidden = count;
  }
  function addBreak(b) {
    var r = el('div', 'sd-break'), id = 'sd-break-' + rows++;
    r.setAttribute('role', 'group');
    [['name', 'Name, optional', 'text'], ['from', 'First day off', 'date'], ['to', 'Last day off', 'date']].forEach(function (f) {
      var box = el('div', 'sd-field'), label = el('label', '', f[1]), i = el('input'), err = el('p', 'sd-err');
      i.type = f[2]; i.autocomplete = 'off'; i.id = label.htmlFor = id + '-' + f[0]; i.dataset.part = f[0];
      if (f[0] === 'name') i.maxLength = D.LIMITS.name; else { i.min = '2000-01-01'; i.max = '2099-12-31'; }
      i.value = b[f[0]]; err.id = i.id + '-err';
      box.append(label, i, err);
      r.append(box);
    });
    var gone = el('button', 'sd-remove', 'Remove');
    gone.type = 'button';
    gone.addEventListener('click', function () {
      var all = Array.from($('sd-breaks').children), at = all.indexOf(r), name = D.clean(r.querySelector('input').value);
      r.remove();
      if (all.length === 1) addBreak(D.blankBreak());
      number();
      $('sd-breaks').children[Math.min(at, $('sd-breaks').children.length - 1)].querySelector('input').focus();
      $('sd-said').textContent = (name || 'The break') + ' was removed.';
      changed();
    });
    r.append(gone, el('p', 'sd-did'));
    $('sd-breaks').append(r);
    number();
    return r;
  }
  function number() {
    var all = $('sd-breaks').children;
    Array.from(all).forEach(function (r, i) {
      r.setAttribute('aria-label', 'Break ' + (i + 1));
      r.querySelector('.sd-remove').setAttribute('aria-label', 'Remove break ' + (i + 1));
    });
    $('sd-add').disabled = all.length >= D.LIMITS.breaks;
  }

  /* Errors sit under the box they are about. */
  function boxFor(at) {
    var p = at.split(' ');
    return p[0] === 'break' ? $('sd-breaks').children[p[1]].querySelector('[data-part=' + p[2] + ']') : $('sd-' + at);
  }
  function showProblems(problems) {
    document.querySelectorAll('#sd-form .sd-err').forEach(function (e) { e.textContent = ''; });
    document.querySelectorAll('#sd-form [aria-invalid]').forEach(function (i) {
      i.removeAttribute('aria-invalid');
      describe(i, false);
    });
    problems.forEach(function (p) {
      var i = boxFor(p.at);
      $(i.id + '-err').textContent = p.message;
      if (p.at === 'weekdays') return;
      i.setAttribute('aria-invalid', 'true');
      describe(i, true);
    });
  }
  function describe(i, on) {
    var id = i.id + '-err', now = (i.getAttribute('aria-describedby') || '').split(' ').filter(function (x) { return x && x !== id; });
    if (on) now.unshift(id);
    if (now.length) i.setAttribute('aria-describedby', now.join(' ')); else i.removeAttribute('aria-describedby');
  }

  /* The answer in words */
  function headline(r) {
    if (r.met) return r.over ? 'You are past your number' : 'You have reached your number';
    if (r.tooFar) return 'No finish date within ten years';
    return r.finish === r.today ? 'You finish today' : 'You finish ' + D.long(r.finish);
  }
  function verdict(r) {
    var out = [], n = r.week;
    if (r.start !== null) {
      out.push(r.start >= r.from && !r.planned ? (r.start > r.today ? 'Your first school day is still ahead, so no days are done yet.' : 'No school days had gone by yet, so no days are done.')
        : 'From ' + D.short(r.start) + ' there have been ' + days(r.planned, 'school') + '.' + (r.missed ? ' Taking off ' + r.missed + ' missed leaves ' + r.done + ' done.' : ''));
    }
    if (r.met) {
      out.push('You have done ' + r.done + ' of ' + r.target + (r.over ? ', which is ' + r.over + ' more than you were aiming for.' : '.') + ' There is nothing left to count.');
      return out;
    }
    out.push('You have done ' + r.done + ' of ' + r.target + ', so ' + (r.left === 1 ? '1 school day is' : r.left + ' school days are') + ' left.' + (r.tooFar ? '' : ' The next one is ' + D.long(r.days[0]) + '.'));
    if (r.tooFar) {
      out.push('Counting forward ten years finds only ' + days(r.days.length, 'school') + '. Check your target, the days you teach and the dates of your breaks.');
      return out;
    }
    if (r.finish - r.today > 366) out.push('That is more than a year away. If it looks wrong, check your target and the days you teach.');
    if (r.by !== null) {
      if (r.late) out.push('That is too late for ' + D.long(r.by) + '. ' + days(r.late, 'school') + (r.late === 1 ? ' falls' : ' fall') + ' after it. To be done in time you would have to teach on ' + (r.late === 1 ? '1 more day' : r.late + ' more days') + ' before then, such as a weekend or a day now marked as a break.');
      else out.push(r.slack ? 'That leaves ' + days(r.slack, 'spare school') + ', up to and including ' + D.long(r.by) + '.' : 'There are no spare school days. Your "must be done by" date is ' + D.long(r.by) + '.');
    }
    if (r.sick !== null) {
      var s = 'One more sick week, which for you is ' + days(n, 'school') + ', moves the finish to ' + D.long(r.sick) + '.';
      if (r.by !== null) s += r.sickLate ? ' That would leave ' + days(r.sickLate, 'school') + ' after your "must be done by" date.' : ' You would still have ' + (r.sickSlack ? days(r.sickSlack, 'spare school') : 'just enough days, with none to spare') + '.';
      out.push(s);
    }
    return out;
  }
  function did(b) {
    if (!b.taught) return 'You do not teach on ' + (b.from === b.to ? 'that day' : 'any of those days') + ', so this changes nothing.';
    if (b.over) return 'This was over before the count begins, so it changes nothing.';
    if (b.after) return 'This begins after you finish, so it does not move the date.';
    return 'Takes out ' + days(b.taken, 'school') + '.' + (b.shared ? ' ' + (b.shared === b.taken ? (b.taken === 1 ? 'It is' : 'All are') : b.shared + (b.shared === 1 ? ' is' : ' are')) + ' in another break too, and counted once.' : '');
  }

  function calculate() {
    clearTimeout(timer);
    read();
    var w = D.work(state), good = !w.problems.length;
    showProblems(w.problems);
    result = good ? w : null;
    $('sd-result').hidden = !good;
    document.querySelectorAll('.sd-did').forEach(function (p) { p.textContent = ''; });
    document.body.classList.remove('sd-ready');
    if (!good) return w;
    var words = verdict(w);
    $('sd-headline').textContent = headline(w);
    $('sd-verdict').replaceChildren.apply($('sd-verdict'), words.map(function (t) { return el('p', '', t); }));
    $('sd-verdict').classList.toggle('no', !!(w.tooFar || w.late));
    $('sd-more').hidden = w.met || w.tooFar;
    if ($('sd-more').hidden) return w;
    w.breaks.forEach(function (b) { $('sd-breaks').children[b.row].querySelector('.sd-did').textContent = did(b); });
    $('sd-months').replaceChildren.apply($('sd-months'), w.months.map(function (m) {
      var tr = el('tr'), th = el('th', '', m.name);
      th.scope = 'row';
      tr.append(th, el('td', 'n', m.days.length), el('td', '', m.last === null ? 'None' : D.WEEKDAYS[(m.last + 4) % 7] + ', ' + D.short(m.last)), el('td', 'n', m.total));
      return tr;
    }));
    sheets();
    return w;
  }
  function changed() {
    if (!ran) return;
    clearTimeout(timer);
    timer = setTimeout(function () {
      var w = calculate();
      $('sd-live').textContent = w.problems.length ? '' : headline(w);
      if (w.problems.length) $('sd-said').textContent = 'Fix the box with a note under it to see the finish date again.';
      else if (/^Fix/.test($('sd-said').textContent)) $('sd-said').textContent = '';
    }, 400);
  }

  /* The printed tally. The sizes are inches on a page 10 inches tall, less a little to spare. */
  function sheets() {
    var r = result, months = r.months.filter(function (m) { return m.days.length; }), few = r.week <= 2;
    var per = few ? 20 : 12, home = $('sd-sheets'), pages = [], i;
    for (i = 0; i < months.length; i += per) pages.push(months.slice(i, i + per));
    var marked = r.breaks.filter(function (b) { return b.marks.length; }), lines = marked.map(function (b) {
      return b.name + ', ' + D.short(b.from) + (b.to > b.from ? ' to ' + D.short(b.to) : '');
    });
    var offs = 'Days off: ' + lines.join('. ') + '.', space = marked.length ? 0.14 + 0.17 * Math.ceil(offs.length / 95) : 0, apart = space > 1.4;
    home.textContent = '';
    home.style.setProperty('--z', 1);
    /* Later pages keep the columns and the box size of the first one. */
    var n = months.length, cols = n <= 2 && !few ? 1 : n <= (few ? 6 : 10) ? 2 : few ? 4 : 3, high = cols === 1 ? 0.8 : 0.5;
    var head = 1.05 + 0.32 * (Math.ceil((D.clean(state.title).length || 1) / 24) - 1);
    pages.forEach(function (list, p) {
      var grids = list.map(function (m) { return D.weeks(r, m); }), tall = 0, count = 0;
      for (var g = 0; g < grids.length; g += cols) { tall += Math.max.apply(null, grids.slice(g, g + cols).map(function (x) { return x.length; })); count++; }
      var room = 9.75 - head - (apart || p < pages.length - 1 ? 0 : space) - count * 0.56;
      var page = top(p + 1, pages.length + (apart ? 1 : 0)), box = el('div', 'months');
      page.classList.toggle('big', cols === 1);
      /* Each week also has 3 pixels between it and the next one. */
      page.style.setProperty('--h', (high = Math.max(0.16, Math.min(high, room / tall - 0.035))).toFixed(3) + 'in');
      page.style.setProperty('--cols', cols);
      list.forEach(function (m, k) { box.append(table(r, m, grids[k], cols)); });
      page.append(box);
      if (marked.length && !apart && p === pages.length - 1) page.append(el('p', 'offs', offs));
      home.append(page);
      /* If words took more room than expected, shrink the boxes until the page fits. */
      while (page.offsetHeight > 10.95 * 96 && high > 0.14) page.style.setProperty('--h', (high -= 0.01).toFixed(3) + 'in');
    });
    if (apart) {
      var last = top(pages.length + 1, pages.length + 1);
      last.append(el('p', 'offs', offs));
      home.append(last);
    }
    $('sd-pages').textContent = home.children.length + (home.children.length === 1 ? ' page' : ' pages') + ', with ' + (r.left === 1 ? '1 box' : r.left + ' boxes') + ' to cross off.';
    document.body.classList.add('sd-ready');
    fit();
  }
  function top(page, of) {
    var r = result, p = el('div', 'sd-page'), key = el('div', 'key');
    p.append(el('h4', '', D.clean(state.title) || 'School days left'));
    p.append(el('p', '', days(r.left, 'school') + ' to go. ' + r.done + ' of ' + r.target + ' were done before ' + D.short(r.from) + '.' + (of > 1 ? ' Page ' + page + ' of ' + of + '.' : '')));
    p.append(el('p', '', 'Last day: ' + D.long(r.finish) + '.' + (r.by !== null ? ' Must be done by ' + D.short(r.by) + '.' : '')));
    [['day', 'Cross off when done'], ['last', 'Last day'], ['off', 'Day off']].forEach(function (k) {
      if (k[0] === 'off' && !r.breaks.some(function (b) { return b.marks.length; })) return;
      var s = el('span');
      s.append(el('i', k[0]), k[1]);
      key.append(s);
    });
    p.append(key);
    return p;
  }
  function table(r, m, grid, cols) {
    var t = el('table'), cap = el('caption', '', cols > 3 ? m.name.replace(/^(\w{3})\w*/, '$1') : m.name), head = el('tr'), body = el('tbody');
    cap.append(el('span', '', (cols < 3 ? days(m.days.length) + ', ' : '') + m.total + ' of ' + r.target));
    D.WEEKDAYS.forEach(function (w, i) { if (r.weekdays[i]) head.append(el('th', '', w.slice(0, 3))); });
    grid.forEach(function (row) {
      var tr = el('tr');
      row.forEach(function (c) {
        var td = el('td', c.kind + (c.last ? ' last' : ''));
        if (c.kind === 'off') td.append(el('b', '', c.d)); else if (c.kind) td.textContent = c.d;
        tr.append(td);
      });
      body.append(tr);
    });
    var th = el('thead');
    th.append(head);
    t.append(cap, th, body);
    return t;
  }
  function fit() {
    var width = $('sd-more').clientWidth;
    if (width) $('sd-sheets').style.setProperty('--z', Math.min(1, width / (8.2 * 96)));
  }

  /* Buttons and typing */
  function submit(e) {
    if (e) e.preventDefault();
    ran = true;
    $('sd-said').textContent = '';
    $('sd-live').textContent = '';
    var w = calculate();
    if (!w.problems.length) { $('sd-headline').focus(); return; }
    var first = boxFor(w.problems[0].at);
    (first.tagName === 'INPUT' ? first : first.querySelector('input')).focus();
  }
  function reset(to, words) {
    ran = false;
    state = to;
    fill();
    showProblems([]);
    result = null;
    $('sd-result').hidden = true;
    document.body.classList.remove('sd-ready');
    $('sd-said').textContent = words;
  }
  $('sd-form').addEventListener('submit', submit);
  $('sd-form').addEventListener('input', function () { mode(); changed(); });
  $('sd-add').addEventListener('click', function () { addBreak(D.blankBreak()).querySelector('input').focus(); });
  $('sd-example').addEventListener('click', function () {
    read();
    var now = JSON.stringify(state), used = now !== JSON.stringify(D.blank(state.today)) && now !== JSON.stringify(D.example());
    if (used && !window.confirm('The example takes the place of what you typed. Go on?')) return;
    reset(D.example(), '');
    submit();
    $('sd-said').textContent = 'This is made up, and so is the number of days aimed for. Start over to use your own.';
  });
  $('sd-clear').addEventListener('click', function () {
    reset(D.blank(D.today(new Date())), 'Everything was cleared.');
    $('sd-today').focus();
  });
  $('sd-print').addEventListener('click', function () { calculate(); if (result) window.print(); });
  /* The browser offers the page title as the name of a PDF. */
  var title = document.title;
  window.addEventListener('beforeprint', function () {
    if (ran) calculate();
    if (document.body.classList.contains('sd-ready')) document.title = D.clean(state.title) || 'School days left';
  });
  window.addEventListener('afterprint', function () { document.title = title; });
  window.addEventListener('resize', fit);

  fill();
  $('sd-tool').hidden = false;
})();
