/* Page code for the weekly schedule maker. The scheduling is in schedule.js.
   Nothing typed here is sent or stored. */
(function () {
  'use strict';
  var W = window.WeekSchedule, $ = function (id) { return document.getElementById(id); };
  var KIND = { each: 'with you', together: 'with you, together', own: 'on their own' };
  var nextId = 1, children = [], subjects = [], locks = {}, input = null, week = null, touched = false, editing = null;

  /* el('p', {class: 'x', text: 'y'}, [kids]). Text only, never markup. */
  function el(tag, attrs, kids) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (k === 'text') node.textContent = v;
      else if (k === 'on') Object.keys(v).forEach(function (e) { node.addEventListener(e, v[e]); });
      else if (v === true) node.setAttribute(k, '');
      else if (v !== false && v !== null && v !== undefined) node.setAttribute(k, v);
    });
    (kids || []).forEach(function (kid) { if (kid) node.append(kid); });
    return node;
  }
  function clock(minutes, half) {
    var h = Math.floor(minutes / 60), text = (h % 12 || 12) + ':' + String(minutes % 60).padStart(2, '0');
    return half ? text + (h % 24 < 12 ? ' AM' : ' PM') : text;
  }
  function span(minutes) {
    var h = Math.floor(minutes / 60), m = minutes % 60;
    return (h ? h + ' h' : '') + (h && m ? ' ' : '') + (m || !h ? m + ' min' : '');
  }
  function many(n, word) { return n.toLocaleString('en-US') + ' ' + word + (n === 1 ? '' : 's'); }
  function list(names) { return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]; }
  function readTime(node) { var m = /^(\d\d):(\d\d)/.exec(node.value); return m ? +m[1] * 60 + +m[2] : NaN; }
  function readNumber(node) { return node.value.trim() === '' ? NaN : Number(node.value); }
  function nameOf(id) {
    var from = input ? input.children : children, i = from.findIndex(function (c) { return c.id === id; });
    return W.childName(from[i], i);
  }
  function whoText(b) { return b.who.length === input.children.length && b.who.length > 1 ? 'everyone' : list(b.who.map(nameOf)); }

  /* ---- the form ---- */
  function changed() {
    touched = true;
    if (week) $('ws-stale').hidden = false;
  }
  function drawChildren() {
    var box = $('ws-child-rows');
    box.replaceChildren.apply(box, children.map(function (c, i) {
      return el('div', { class: 'ws-row' }, [
        el('label', {}, ['Child ' + (i + 1), el('input', {
          type: 'text', maxlength: 20, autocomplete: 'off', id: 'ws-child-' + c.id, value: c.name,
          on: { input: function (e) { c.name = e.target.value; labelChildren(); } }
        })]),
        children.length > 1 && el('button', { type: 'button', class: 'ws-remove', text: 'Remove', 'aria-label': 'Remove child ' + (i + 1), on: { click: function () { removeChild(c, i); } } })
      ]);
    }));
    $('ws-add-child').disabled = children.length >= W.LIMITS.children;
    $('ws-add-child').textContent = children.length >= W.LIMITS.children ? 'Five children is the most' : 'Add a child';
  }
  function labelChildren() {
    document.querySelectorAll('[data-child]').forEach(function (n) {
      var i = children.findIndex(function (c) { return c.id === n.dataset.child; });
      if (i >= 0) n.textContent = W.childName(children[i], i);
    });
  }
  function addChild(name) {
    var c = { id: 'c' + nextId++, name: name || '' };
    subjects.forEach(function (s) { if (s.who.length === children.length) s.who.push(c.id); });
    children.push(c);
    return c;
  }
  function removeChild(c, i) {
    children.splice(i, 1);
    subjects.forEach(function (s) { s.who = s.who.filter(function (id) { return id !== c.id; }); });
    changed(); drawChildren(); drawSubjects();
    $('ws-child-' + children[Math.min(i, children.length - 1)].id).focus();
  }

  function drawDays(chosen) {
    var box = $('ws-day-rows');
    box.replaceChildren.apply(box, W.DAY_NAMES.map(function (name, d) {
      var set = chosen[d], id = 'ws-day-' + d;
      var on = el('input', { type: 'checkbox', id: id, checked: !!set });
      var hours = el('select', { id: id + '-hours', 'aria-label': name + ' hours' }, [el('option', { value: 'usual', text: 'Usual hours' }), el('option', { value: 'own', text: 'Different hours', selected: !!(set && set.start) })]);
      var from = el('input', { type: 'time', step: 300, id: id + '-start', value: set && set.start || $('ws-start').value });
      var to = el('input', { type: 'time', step: 300, id: id + '-end', value: set && set.end || $('ws-end').value });
      var times = el('span', { class: 'ws-line' }, [el('label', {}, [name + ' start', from]), el('label', {}, [name + ' finish', to])]);
      function show() { hours.hidden = !on.checked; times.hidden = !on.checked || hours.value === 'usual'; }
      on.addEventListener('change', show);
      hours.addEventListener('change', function () { from.value = $('ws-start').value; to.value = $('ws-end').value; show(); });
      show();
      return el('div', { class: 'ws-day' }, [el('label', { class: 'ws-check' }, [on, name]), hours, times]);
    }));
  }

  function drawSubjects() {
    var box = $('ws-subject-rows'), solo = children.length === 1;
    box.replaceChildren.apply(box, subjects.map(function (s, i) {
      var title = el('legend', { text: s.name || 'Subject ' + (i + 1) });
      var remove = el('button', { type: 'button', class: 'ws-remove', text: 'Remove', 'aria-label': 'Remove ' + (s.name || 'subject ' + (i + 1)), on: { click: function () {
        subjects.splice(i, 1); changed(); drawSubjects();
        var next = subjects[Math.min(i, subjects.length - 1)];
        (next ? $('ws-name-' + next.id) : $('ws-add-subject')).focus();
      } } });
      var how = solo && s.how === 'together' ? 'each' : s.how;
      return el('fieldset', { class: 'ws-subject' }, [title,
        !solo && el('fieldset', { class: 'ws-who', id: 'ws-who-' + s.id, tabindex: -1 }, [el('legend', { text: 'Who:' })].concat(children.map(function (c, n) {
          return el('label', { class: 'ws-check' }, [el('input', { type: 'checkbox', checked: s.who.indexOf(c.id) >= 0, on: { change: function (e) {
            s.who = s.who.filter(function (id) { return id !== c.id; });
            if (e.target.checked) s.who.push(c.id);
          } } }), el('span', { 'data-child': c.id, text: W.childName(c, n) })]);
        }))),
        el('div', { class: 'ws-row' }, [
          el('label', {}, ['Subject', el('input', { type: 'text', maxlength: 30, autocomplete: 'off', id: 'ws-name-' + s.id, value: s.name, on: { input: function (e) {
            s.name = e.target.value;
            title.textContent = s.name.trim() || 'Subject ' + (i + 1);
            remove.setAttribute('aria-label', 'Remove ' + title.textContent);
          } } })]),
          el('label', {}, ['How', el('select', { id: 'ws-how-' + s.id, on: { change: function (e) { s.how = e.target.value; } } }, [
            el('option', { value: 'each', text: solo ? 'With you' : 'With you, one at a time', selected: how === 'each' }),
            !solo && el('option', { value: 'together', text: 'With you, all together', selected: how === 'together' }),
            el('option', { value: 'own', text: 'On their own', selected: how === 'own' })])]),
          el('label', {}, ['Times a week', el('input', { type: 'number', inputmode: 'numeric', min: 1, max: 14, step: 1, id: 'ws-times-' + s.id, value: s.times, on: { input: function (e) { s.times = e.target.value; } } })]),
          el('label', {}, ['Minutes each', el('input', { type: 'number', inputmode: 'numeric', min: 5, max: 240, step: 5, id: 'ws-minutes-' + s.id, value: s.minutes, on: { input: function (e) { s.minutes = e.target.value; } } })]),
          remove])
      ]);
    }));
    $('ws-add-subject').disabled = subjects.length >= W.LIMITS.subjects;
  }
  function addSubject(name, how, times, minutes, who) {
    var s = { id: 's' + nextId++, name: name, how: how, times: times, minutes: minutes, who: who || children.map(function (c) { return c.id; }) };
    subjects.push(s);
    return s;
  }
  function drawRest() { $('ws-rest-more').hidden = !$('ws-rest').checked; }

  var EXAMPLES = {
    start: function () {
      addChild();
      addSubject('Math', 'each', 5, 30); addSubject('Reading', 'own', 5, 30);
      addSubject('Science', 'each', 2, 45); addSubject('History', 'each', 2, 45);
      return { start: '09:00', end: '13:00', days: [{}, {}, {}, {}, {}], rest: ['12:00', 30] };
    },
    three: function () {
      var a = addChild('Ana').id, b = addChild('Ben').id; addChild('Cleo');
      addSubject('Read-aloud', 'together', 5, 20); addSubject('Math', 'each', 5, 30); addSubject('Reading', 'own', 5, 30);
      addSubject('Science', 'together', 2, 45); addSubject('Writing', 'each', 3, 20, [a, b]); addSubject('Piano practice', 'own', 4, 20, [a]);
      return { start: '09:00', end: '14:00', days: [{}, {}, { start: '09:00', end: '12:00' }, {}, {}], rest: ['12:00', 45] };
    },
    hour: function () {
      addChild();
      addSubject('Math', 'each', 1, 25); addSubject('Reading', 'own', 1, 20); addSubject('Read-aloud', 'each', 1, 15);
      return { start: '10:00', end: '11:00', days: { 5: {} }, rest: null };
    }
  };
  function load(name) {
    children = []; subjects = []; locks = {}; week = null; input = null;
    var set = EXAMPLES[name]();
    $('ws-start').value = set.start; $('ws-end').value = set.end;
    $('ws-rest').checked = !!set.rest;
    if (set.rest) { $('ws-rest-start').value = set.rest[0]; $('ws-rest-minutes').value = set.rest[1]; }
    drawChildren(); drawDays(set.days); drawSubjects(); drawRest(); showErrors([]);
    $('ws-result').hidden = true;
    $('ws-sheet').replaceChildren();
    document.body.classList.remove('ws-ready');
  }

  function readForm() {
    var usual = { start: readTime($('ws-start')), end: readTime($('ws-end')) }, days = [];
    W.DAY_NAMES.forEach(function (_, d) {
      if (!$('ws-day-' + d).checked) return;
      var own = $('ws-day-' + d + '-hours').value === 'own';
      days.push({ day: d, start: own ? readTime($('ws-day-' + d + '-start')) : usual.start, end: own ? readTime($('ws-day-' + d + '-end')) : usual.end });
    });
    return {
      children: children.map(function (c) { return { id: c.id, name: c.name }; }), days: days,
      rest: $('ws-rest').checked ? { start: readTime($('ws-rest-start')), minutes: readNumber($('ws-rest-minutes')) } : null,
      subjects: subjects.map(function (s) {
        return { id: s.id, name: s.name, who: s.who.slice(), how: s.how, times: s.times === '' ? NaN : Number(s.times), minutes: s.minutes === '' ? NaN : Number(s.minutes) };
      })
    };
  }

  /* Which box to jump to for an error from validate(). */
  function fieldFor(name) {
    var day = /^day-(\d)$/.exec(name);
    if (day) return $($('ws-day-' + day[1] + '-hours').value === 'own' ? 'ws-day-' + day[1] + '-end' : 'ws-end');
    if (name === 'days') return $('ws-day-0');
    if (name === 'children') return $('ws-add-child');
    if (name === 'subjects') return $('ws-add-subject');
    return $('ws-' + name);
  }
  function showErrors(errors) {
    var box = $('ws-errors');
    document.querySelectorAll('.ws [aria-invalid]').forEach(function (n) { n.removeAttribute('aria-invalid'); n.removeAttribute('aria-describedby'); });
    box.hidden = !errors.length;
    if (!errors.length) { box.replaceChildren(); return; }
    box.replaceChildren(el('p', { text: errors.length === 1 ? 'One thing to fix first.' : errors.length + ' things to fix first.' }),
      el('ul', {}, errors.map(function (e, n) {
        var target = fieldFor(e.field);
        if (target && target.matches('input:not([type=checkbox])')) {
          target.setAttribute('aria-invalid', 'true');
          target.setAttribute('aria-describedby', ((target.getAttribute('aria-describedby') || '') + ' ws-error-' + n).trim());
        }
        return el('li', { id: 'ws-error-' + n }, [el('a', { href: '#' + (target ? target.id : 'ws-form'), text: e.message, on: { click: function (ev) { ev.preventDefault(); if (target) target.focus(); } } })]);
      })));
    box.focus();
  }

  /* ---- the week ---- */
  function run(from) {
    var next = W.build(from, locks);
    next.released.forEach(function (id) { delete locks[id]; });
    input = from; week = next;
    draw();
    return next;
  }
  /* One message for the usual hours, not the same one for every day that uses them. */
  function tidy(errors) {
    var said = false;
    return errors.filter(function (e) {
      if (!/^day-/.test(e.field) || $('ws-' + e.field + '-hours').value === 'own') return true;
      if (said) return false;
      e.message = /after it starts/.test(e.message) ? 'Your usual finish has to be later than your usual start.' : 'Give your usual start and finish times, in steps of 5 minutes.';
      return (said = true);
    });
  }
  function buildFromForm() {
    var from = readForm(), errors = tidy(W.validate(from));
    showErrors(errors);
    if (errors.length) return;
    /* Forget locks for lessons that are no longer on the list. */
    var before = Object.keys(locks).length, known = {};
    if (before) W.build(from).blocks.forEach(function (b) { known[b.id] = true; });
    Object.keys(locks).forEach(function (id) { if (!known[id]) delete locks[id]; });
    run(from);
    var lost = before - Object.keys(locks).length;
    $('ws-stale').hidden = true;
    $('ws-result').hidden = false;
    $('ws-status').textContent = lost ? many(lost, 'locked block') + ' no longer fitted these details and ' + (lost === 1 ? 'was' : 'were') + ' released.' : '';
    fit();
    $('ws-result-title').focus({ preventScroll: true });
    $('ws-result').scrollIntoView();
  }

  function blockButton(b, child) {
    var length = b.minutes + ' min, ' + KIND[b.kind];
    return el('button', {
      type: 'button', class: 'ws-block k-' + b.kind + (b.locked ? ' locked' : ''), 'data-block': b.id, 'data-for': child || '',
      on: { click: function () { openMove(b); } }
    }, b.placed
      ? [el('span', { text: clock(b.start) }), el('b', { text: b.name }), el('small', { text: length }), b.locked && el('small', { class: 'lock', text: 'Locked' })]
      : [el('b', { text: b.name + ', ' + whoText(b) }), el('small', { text: 'lesson ' + b.number + ' of ' + b.times + ', ' + length })]);
  }
  function onDay(day) {
    return week.blocks.filter(function (b) { return b.placed && b.day === day; }).sort(function (a, b) { return a.start - b.start; });
  }
  function total(blocks) { return blocks.reduce(function (n, b) { return n + b.minutes; }, 0); }

  /* A child's day with the break and any free stretch shown between lessons. */
  function childDay(day, id) {
    var mine = onDay(day.day).filter(function (b) { return b.who.indexOf(id) >= 0; }), items = [], at = day.start, rest = null;
    if (input.rest) {
      rest = { start: Math.max(day.start, input.rest.start), end: Math.min(day.end, input.rest.start + input.rest.minutes) };
      if (rest.start >= rest.end) rest = null;
    }
    function row(from, word, to) { if (to > from) items.push(el('li', { class: 'ws-gap', text: clock(from) + ' ' + word + ', ' + span(to - from) })); }
    mine.forEach(function (b) {
      if (rest && b.start >= rest.end) {
        row(at, 'free', rest.start); row(rest.start, 'break', rest.end);
        at = rest.end; rest = null;
      }
      row(at, 'free', b.start);
      items.push(el('li', {}, [blockButton(b, id)]));
      at = b.start + b.minutes;
    });
    if (!items.length) items.push(el('li', { class: 'ws-gap', text: 'No lessons' }));
    return el('div', { class: 'ws-person' }, [el('h4', {}, [nameOf(id), el('span', { text: mine.length ? span(total(mine)) : '' })]), el('ul', {}, items)]);
  }
  function yourDay(day) {
    var mine = onDay(day.day).filter(function (b) { return b.kind !== 'own'; });
    return el('div', { class: 'ws-person ws-you' }, [el('h4', {}, ['You', el('span', { text: mine.length ? span(total(mine)) : '' })]),
      el('ul', {}, mine.length ? mine.map(function (b) { return el('li', { text: clock(b.start) + ' ' + b.name + (input.children.length > 1 ? ', ' + whoText(b) : '') }); }) : [el('li', { text: 'No teaching' })])]);
  }

  function verdict() {
    if (week.fits) {
      return el('div', { class: 'ws-verdict' }, [el('p', {}, [el('strong', { text: 'Everything fits.' })]),
        el('p', { text: many(week.blocks.length, 'lesson') + ' placed. You teach for ' + span(week.parent.need) + ' of the ' + span(week.parent.have) + ' open this week.' })]);
    }
    var why = [];
    if (week.parent.over) why.push('You are needed for ' + many(week.parent.need, 'minute') + ' and the week has ' + many(week.parent.have, 'open minute') + '. That is ' + many(week.parent.over, 'minute') + ' too many.');
    week.children.forEach(function (c) {
      if (c.over) why.push(nameOf(c.id) + ' has ' + many(c.need, 'minute') + ' of lessons and the week has ' + many(c.have, 'open minute') + '. That is ' + many(c.over, 'minute') + ' too many.');
    });
    var longOnes = week.blocks.filter(function (b) { return b.number === 1 && week.tooLong.indexOf(b.id.replace(/\|\d+$/, '')) >= 0; });
    longOnes.forEach(function (b) { why.push(b.name + ' for ' + whoText(b) + ' takes ' + b.minutes + ' minutes, longer than any open stretch in your days.'); });
    if (!why.length) why.push('There are enough minutes in total, but no open gap long enough was found at the right time. Not every arrangement is tried, so placing one by hand may still work.');
    return el('div', { class: 'ws-verdict no' }, [
      el('p', {}, [el('strong', { text: 'This week does not fit. ' + many(week.leftOverMinutes, 'minute') + ' of lessons ' + (week.leftOverMinutes === 1 ? 'has' : 'have') + ' no place.' })])
    ].concat(why.map(function (t) { return el('p', { text: t }); }), [
      el('p', { text: 'Left out. Choose one to place it by hand:' }),
      el('ul', {}, week.leftOver.map(function (b) { return el('li', {}, [blockButton(b)]); })),
      el('p', { text: 'To make room, add time to a day, teach a subject less often, or set one to "On their own" or "all together".' })]));
  }

  function draw() {
    var box = $('ws-week');
    $('ws-verdict').replaceChildren(verdict());
    box.style.setProperty('--rows', input.children.length + 2);
    box.replaceChildren.apply(box, sortedDays().map(function (day) {
      return el('section', { class: 'ws-dayplan', 'aria-label': W.DAY_NAMES[day.day] }, [el('h3', { text: W.DAY_NAMES[day.day] }), yourDay(day)]
        .concat(input.children.map(function (c) { return childDay(day, c.id); })));
    }));
    $('ws-unlock-all').hidden = !Object.keys(locks).length;
    drawSheet();
  }
  function sortedDays() { return input.days.slice().sort(function (a, b) { return a.day - b.day; }); }

  /* ---- moving and locking ---- */
  function fillStarts(b) {
    var day = +$('ws-move-day').value, starts = W.openStarts(input, locks, b.id, day), select = $('ws-move-start');
    var want = b.placed ? b.start : starts[0], near = starts[0];
    starts.forEach(function (s) { if (Math.abs(s - want) < Math.abs(near - want)) near = s; });
    select.replaceChildren.apply(select, starts.map(function (s) { return el('option', { value: s, text: clock(s, true), selected: s === near }); }));
    select.disabled = $('ws-do-move').disabled = !starts.length;
    $('ws-dialog-none').hidden = !!starts.length;
  }
  function openMove(b) {
    editing = b;
    $('ws-dialog-title').textContent = b.name + ', ' + whoText(b);
    $('ws-dialog-now').textContent = (b.placed ? W.DAY_NAMES[b.day] + ' at ' + clock(b.start, true) : 'Not placed yet') + ', ' + b.minutes + ' minutes, ' + KIND[b.kind] + '.' + (b.locked ? ' Locked.' : '');
    var days = $('ws-move-day');
    days.replaceChildren.apply(days, sortedDays().map(function (d) { return el('option', { value: d.day, text: W.DAY_NAMES[d.day], selected: b.day === d.day }); }));
    $('ws-do-unlock').hidden = !b.locked;
    fillStarts(b);
    $('ws-dialog').returnValue = 'cancel';
    $('ws-dialog').showModal();
    days.focus();
  }
  function closeMove() {
    var b = editing, action = $('ws-dialog').returnValue, before = {};
    editing = null;
    if (!b) return;
    if (action !== 'move' && action !== 'unlock') { focusBlock(b.id); return; }
    week.blocks.forEach(function (x) { before[x.id] = x.placed ? x.day + '@' + x.start : ''; });
    if (action === 'move') locks[b.id] = { day: +$('ws-move-day').value, start: +$('ws-move-start').value };
    else delete locks[b.id];
    var now = run(input), others = now.blocks.filter(function (x) { return x.id !== b.id && before[x.id] !== (x.placed ? x.day + '@' + x.start : ''); }).length;
    var me = now.blocks.find(function (x) { return x.id === b.id; });
    var where = me.placed ? W.DAY_NAMES[me.day] + ' at ' + clock(me.start, true) : 'the left-out list';
    $('ws-status').textContent = b.name + ', ' + whoText(b) + (action === 'move' ? ': locked on ' + where + '. ' : ': unlocked, now on ' + where + '. ') +
      (others ? many(others, 'other lesson') + ' moved.' : 'Nothing else moved.') + (now.fits ? '' : ' The week does not fit, see above.');
    touched = true;
    fit();
    focusBlock(b.id);
  }
  function focusBlock(id) {
    var node = Array.prototype.find.call(document.querySelectorAll('[data-block]'), function (n) { return n.dataset.block === id; });
    if (node) node.focus();
  }

  /* ---- printing ---- */
  function drawSheet() {
    var days = sortedDays();
    function cell(day, id) {
      var mine = onDay(day.day).filter(function (b) { return id ? b.who.indexOf(id) >= 0 : b.kind !== 'own'; });
      return el('td', {}, mine.map(function (b) {
        var note = id ? (b.kind === 'own' ? '' : b.kind === 'together' ? ' (together)' : ' (with parent)') : input.children.length > 1 ? ', ' + whoText(b) : '';
        return el('p', {}, [el('span', { text: clock(b.start) }), b.name + ', ' + b.minutes + ' min' + note]);
      }));
    }
    $('ws-sheet').replaceChildren(
      el('h2', { text: 'Our week' }),
      el('table', {}, [
        el('thead', {}, [el('tr', {}, [el('th', { text: '' })].concat(days.map(function (d) { return el('th', { text: W.DAY_NAMES[d.day] }); })))]),
        el('tbody', {}, [el('tr', {}, [el('th', { text: 'Parent' })].concat(days.map(function (d) { return cell(d); })))].concat(input.children.map(function (c) {
          return el('tr', {}, [el('th', { text: nameOf(c.id) })].concat(days.map(function (d) { return cell(d, c.id); })));
        })))]),
      el('p', { class: 'foot-line', text: (input.rest ? 'Break at ' + clock(input.rest.start) + ' for ' + input.rest.minutes + ' minutes. ' : '') +
        (week.fits ? '' : 'Did not fit: ' + week.leftOver.map(function (b) { return b.name + ' (' + whoText(b) + ', ' + b.minutes + ' min)'; }).join('; ') + '. ') +
        'Made at homeschoolaitutor.com/make/weekly-schedule/' }));
    document.body.classList.add('ws-ready');
  }
  /* 7.2 inches is the usable height on both papers, less a little for rounding. */
  function fit() {
    if (!week) return;
    var sheet = $('ws-sheet'), size = 13, room = 7.2 * 96;
    do { sheet.style.fontSize = size + 'pt'; size -= 0.25; } while (sheet.scrollHeight > room && size >= 6.5);
    $('ws-print-help').textContent = sheet.scrollHeight > room
      ? 'This week is too full for one page at a size you could read, so it prints on more than one page.'
      : 'Prints sideways on one page of US Letter or A4.';
  }

  /* ---- wiring ---- */
  $('ws-form').addEventListener('submit', function (e) { e.preventDefault(); buildFromForm(); });
  $('ws-form').addEventListener('input', changed);
  $('ws-form').addEventListener('change', changed);
  $('ws-rest').addEventListener('change', drawRest);
  $('ws-add-child').addEventListener('click', function () { var c = addChild(); changed(); drawChildren(); drawSubjects(); $('ws-child-' + c.id).focus(); });
  $('ws-add-subject').addEventListener('click', function () { var s = addSubject('', 'each', 2, 30); changed(); drawSubjects(); $('ws-name-' + s.id).focus(); });
  document.querySelectorAll('[data-example]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (touched && !window.confirm('Replace what you have entered with this example?')) return;
      load(b.dataset.example);
      touched = false;
      buildFromForm();
    });
  });
  $('ws-rebuild').addEventListener('click', buildFromForm);
  $('ws-edit').addEventListener('click', function () { $('ws-form').scrollIntoView(); $('ws-child-' + children[0].id).focus({ preventScroll: true }); });
  $('ws-unlock-all').addEventListener('click', function () { locks = {}; run(input); fit(); $('ws-status').textContent = 'Every block is unlocked.'; $('ws-result-title').focus({ preventScroll: true }); });
  $('ws-move-day').addEventListener('change', function () { fillStarts(editing); });
  $('ws-dialog').addEventListener('close', closeMove);
  $('ws-print').addEventListener('click', function () { fit(); window.print(); });
  window.addEventListener('beforeprint', fit);
  window.addEventListener('beforeunload', function (e) { if (touched) e.preventDefault(); });

  load('start');
  $('ws-form').hidden = false;
})();
