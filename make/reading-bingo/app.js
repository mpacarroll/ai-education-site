/* Reading bingo: the page around the card (hq#2836). Nothing is sent or saved. */
(function () {
  var B = window.Bingo, D = B.data;
  var $ = function (id) { return document.getElementById(id); };
  var state = fresh('E', 'W'), before = [], open = -1, offered = [], message = '';

  function number() { return B.LOW + Math.floor(Math.random() * B.SPAN); }
  function fresh(band, theme) {
    return { band: band, theme: theme, number: number(), title: '', count: 1, everywhere: false, edits: {} };
  }
  function copy(s) {
    return { band: s.band, theme: s.theme, number: s.number, title: s.title, count: s.count, everywhere: s.everywhere, edits: Object.assign({}, s.edits) };
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function squaresNow() { return B.applyEdits(B.deal(state), state.edits); }
  function titleNow() { return state.title || D.themes[state.theme].title; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  /* Undo brings back the card. It leaves the title and set size alone unless
     the step being undone replaced those too. */
  function remember(whole) { before.push({ was: copy(state), whole: whole }); }
  function changeCard(next, done, whole) {
    var lost = Object.keys(state.edits).length;
    remember(whole);
    state = next;
    message = done + (lost ? ' The ' + plural(lost, 'square', 'squares') + ' you changed went with the last card.' : '');
    draw();
  }

  function draw() {
    var band = D.bands[state.band], squares = squaresNow(), free = B.freeIndex(state.band), size = band.size;
    document.querySelector('input[name=band][value=' + state.band + ']').checked = true;
    document.querySelector('input[name=theme][value=' + state.theme + ']').checked = true;
    $('about').textContent = D.themes[state.theme].about;
    if ($('title') !== document.activeElement) $('title').value = state.title;
    $('title').placeholder = D.themes[state.theme].title;
    $('count').value = state.count;

    $('cardtitle').textContent = titleNow();
    $('cardcode').textContent = B.code(state);
    var grid = $('grid');
    grid.className = 'bgrid-card n' + size;
    grid.textContent = '';
    squares.forEach(function (text, i) {
      var name = B.squareName(state.band, i), li = el('li');
      if (i === free) {
        li.className = 'free';
        li.append(el('span', 'sq', name), el('span', 'tx', text));
      } else {
        var b = el('button', i in state.edits ? 'changed' : '');
        b.type = 'button';
        b.dataset.i = i;
        b.append(el('span', 'sq', name), el('span', 'sr', ': '), el('span', 'tx', text), el('span', 'ch', i in state.edits ? 'Changed' : 'Change'));
        li.append(b);
      }
      grid.append(li);
    });

    var edits = Object.keys(state.edits).map(Number).sort(function (a, b) { return a - b; }), was = B.deal(state);
    $('edits').hidden = !edits.length;
    $('editlist').textContent = '';
    edits.forEach(function (i) {
      var li = el('li');
      li.append(el('b', '', B.squareName(state.band, i)), ' now says "' + state.edits[i] + '". It was "' + was[i] + '".');
      $('editlist').append(li);
    });

    var mine = B.written(state, state.edits).length;
    $('everyrow').hidden = !(state.count > 1 && mine);
    $('every').checked = state.everywhere;
    var set = B.cardSet(state, state.edits, state.count, state.everywhere);
    $('print').textContent = state.count === 1 ? 'Print this card' : 'Print ' + state.count + ' different cards';
    $('setnote').textContent = state.count === 1 ? '' :
      'Codes ' + set[0].code + ' to ' + set[set.length - 1].code + ', one card to a page. The card shown here is the first.' +
      (edits.length && !(state.everywhere && mine) ? ' Your changed squares are on the first card only.' : '') +
      (state.everywhere && mine && mine < edits.length ? ' Squares you swapped for another of our prompts are on the first card only.' : '');
    $('text').value = B.toText(state);
    $('text').rows = Math.min(10, $('text').value.split('\n').length + 1);

    var sheets = $('sheets');
    sheets.textContent = '';
    set.forEach(function (one) { sheets.append(sheet(one, size, free)); });

    $('status').textContent = message;
    $('undo').hidden = !before.length;
    message = '';
  }

  function sheet(one, size, free) {
    var s = el('section', 'sheet n' + size), top = el('div', 'stop');
    top.append(el('p', 'stitle', titleNow()), el('p', 'sname', 'Name'));
    var g = el('div', 'sgrid');
    one.squares.forEach(function (text, i) {
      g.append(el('div', 'scell' + (i === free ? ' sfree' : '') + (/\S{13}/.test(text) && text.length > 40 ? ' wide' : text.length > 50 ? ' long' : ''), text));
    });
    var row = size === 4 ? 'Four' : 'Five';
    s.append(top, g,
      el('p', 'show', 'Do what a square says, then color it in. ' + row + ' in a row is bingo: across, down or corner to corner.' +
        (state.band === 'P' ? ' Being read to counts.' : ' Listening counts as reading.')),
      el('p', 'scode', 'Card ' + one.code + (one.changed ? ', with ' + plural(one.changed, 'square', 'squares') + ' changed' : '') +
        '. Made at homeschoolaitutor.com/make/reading-bingo/'));
    return s;
  }

  /* Changing one square */
  function count() {
    var n = B.tidy($('mine').value).length;
    $('left').textContent = n + ' of ' + B.MAX_TEXT + ' characters';
  }
  function edit(i) {
    open = i; offered = [];
    $('dname').textContent = 'Change square ' + B.squareName(state.band, i);
    $('mine').value = squaresNow()[i];
    $('derr').textContent = '';
    mark('mine', false);
    $('back').hidden = !(i in state.edits);
    count();
    $('dialog').showModal();
    $('mine').focus();
    $('mine').select();
  }
  function closeDialog() {
    $('dialog').close();
  }
  function setSquare(i, text) {
    var original = B.deal(state)[i];
    remember(false);
    if (text === original) delete state.edits[i]; else state.edits[i] = text;
    message = 'Square ' + B.squareName(state.band, i) + ' now says "' + text + '".';
    closeDialog();
    draw();
    var b = document.querySelector('#grid [data-i="' + i + '"]');
    if (b) b.focus();
  }
  $('grid').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (b) edit(+b.dataset.i);
  });
  function mark(id, wrong) { if (wrong) $(id).setAttribute('aria-invalid', 'true'); else $(id).removeAttribute('aria-invalid'); }
  $('mine').addEventListener('input', function () { count(); $('derr').textContent = ''; mark('mine', false); });
  $('mine').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('dform').requestSubmit(); }
  });
  $('another').addEventListener('click', function () {
    var list = B.unused(state, squaresNow()), left = list.filter(function (t) { return offered.indexOf(t) < 0; });
    if (!left.length) { offered = []; left = list; }
    var pick = left[Math.floor(Math.random() * left.length)];
    offered.push(pick);
    $('mine').value = pick;
    $('derr').textContent = '';
    $('dsay').textContent = pick;
    count();
  });
  $('back').addEventListener('click', function () {
    var i = open, was = B.deal(state)[i], wrong = B.checkText(squaresNow(), i, was);
    if (wrong) { $('derr').textContent = 'The first prompt here is now on another square, so it cannot come back.'; return; }
    setSquare(i, was);
  });
  $('dform').addEventListener('submit', function (e) {
    e.preventDefault();
    var text = B.tidy($('mine').value), wrong = B.checkText(squaresNow(), open, text);
    if (wrong) { $('derr').textContent = wrong; mark('mine', true); $('mine').focus(); return; }
    if (text === squaresNow()[open]) { closeDialog(); return; }
    setSquare(open, text);
  });
  $('cancel').addEventListener('click', closeDialog);

  /* The controls */
  ['band', 'theme'].forEach(function (kind) {
    document.querySelectorAll('input[name=' + kind + ']').forEach(function (r) {
      r.addEventListener('change', function () {
        var next = copy(state);
        next[kind] = r.value; next.number = number(); next.edits = {};
        changeCard(next, 'New card: ' + D.bands[next.band].name + ', ' + D.themes[next.theme].name + '.');
      });
    });
  });
  $('deal').addEventListener('click', function () {
    var next = copy(state);
    next.number = number(); next.edits = {};
    changeCard(next, 'New card, code ' + B.code(next) + '.');
  });
  $('undo').addEventListener('click', function () {
    var last = before.pop();
    state = last.whole ? last.was : Object.assign(copy(state), { band: last.was.band, theme: last.was.theme, number: last.was.number, edits: last.was.edits });
    message = 'Back to the way it was. Card ' + B.code(state) + '.';
    draw();
    ($('undo').hidden ? $('deal') : $('undo')).focus();
  });
  $('title').addEventListener('input', function () { state.title = B.tidy(this.value).slice(0, B.MAX_TITLE); draw(); });
  $('count').addEventListener('change', function () { state.count = +this.value; draw(); });
  $('every').addEventListener('change', function () { state.everywhere = this.checked; draw(); });
  $('print').addEventListener('click', function () { window.print(); });

  $('copy').addEventListener('click', function () {
    var t = $('text'), say = function (words) { $('copied').textContent = words; };
    var byHand = function () { t.focus(); t.select(); say('The text is selected. Copy it with your keyboard or menu.'); };
    if (!navigator.clipboard) { byHand(); return; }
    navigator.clipboard.writeText(t.value).then(function () { say('Copied.'); }, byHand);
  });
  $('openform').addEventListener('submit', function (e) {
    e.preventDefault();
    var got = B.readText($('paste').value);
    $('perr').textContent = got.error || '';
    mark('paste', !!got.error);
    if (got.error) { $('paste').focus(); return; }
    $('paste').value = '';
    changeCard(got, 'Opened card ' + B.code(got) + '.', true);
    $('cardtitle').focus();
    $('cardtitle').scrollIntoView({ block: 'center' });
  });

  for (var n = 1; n <= B.MAX_CARDS; n++) {
    var o = el('option', '', n === 1 ? '1 card' : n + ' different cards');
    o.value = n;
    $('count').append(o);
  }
  $('tool').hidden = false;
  draw();
})();
