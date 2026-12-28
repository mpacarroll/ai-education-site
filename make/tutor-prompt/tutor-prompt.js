/* Page wiring for the tutor prompt builder. Typed text only ever goes into textContent. */
(function () {
  'use strict';
  var T = window.TutorPrompt;
  var form = document.getElementById('tp-form');
  if (!T || !form) return;
  function $(id) { return document.getElementById('tp-' + id); }
  var ROOT = '../../';
  var made = false;

  Object.keys(T.SUBJECTS).forEach(function (key) {
    var o = document.createElement('option');
    o.value = key;
    o.textContent = T.SUBJECTS[key].name;
    $('subject').appendChild(o);
  });
  form.hidden = false;

  function read() {
    return {
      subject: $('subject').value, level: $('level').value, topic: $('topic').value, stuck: $('stuck').value,
      minutes: $('minutes').value, replies: $('replies').value,
      typist: form.querySelector('input[name=tp-typist]:checked').value
    };
  }

  function showErrors(errors) {
    ['subject', 'level', 'topic'].forEach(function (name) {
      var box = $(name + '-error');
      box.textContent = errors[name] || '';
      box.hidden = !errors[name];
      if (errors[name]) $(name).setAttribute('aria-invalid', 'true');
      else $(name).removeAttribute('aria-invalid');
    });
  }

  function say(el, text) { if (el.textContent !== text) el.textContent = text; }

  function warn() {
    ['topic', 'stuck'].forEach(function (name) {
      var found = T.privateDetail($(name).value);
      say($(name + '-private'), found ? 'This looks like ' + found + '. Take it out before you copy the prompt.' : '');
    });
  }

  function render(input) {
    var r = T.build(input);
    $('prompt').textContent = r.prompt;
    $('slip-0').textContent = r.slips[0];
    $('slip-1').textContent = r.slips[1];
    say($('out-private'), r.warning ? 'Your text looks like it has ' + r.warning + ' in it. Take it out above before you copy.' : '');
    $('guide').hidden = !r.guide;
    $('noguide').hidden = !!r.guide;
    if (r.guide) {
      $('guide-name').textContent = r.guide.title;
      $('check').href = ROOT + r.guide.check;
      $('pack').textContent = r.guide.title;
      $('pack').href = ROOT + r.guide.page;
      $('ages').textContent = 'written for ages ' + r.guide.ages.join(' to ');
    } else {
      $('noguide-text').textContent = input.subject === 'other'
        ? 'We have free placement checks for many subjects. Each one is a 15-minute chat with any AI that names the week to start at.'
        : 'We do not have a guide that matches this subject at this level. The free checks for other subjects are all in one list.';
      $('shelf-line').hidden = !r.shelf;
      if (r.shelf) {
        $('shelf').href = ROOT + r.shelf;
        $('shelf').textContent = 'See the guides nearest to ' + r.subjectName.toLowerCase();
      }
    }
    document.querySelectorAll('.tp-said').forEach(function (el) { el.textContent = ''; });
    $('out').hidden = false;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var input = read();
    var errors = T.check(input);
    showErrors(errors);
    warn();
    var first = Object.keys(errors)[0];
    if (first) { $('out').hidden = true; $(first).focus(); return; }
    made = true;
    render(input);
    $('out-h').focus();
  });

  function changed() {
    warn();
    if (!made) return;
    var input = read();
    var errors = T.check(input);
    showErrors(errors);
    if (Object.keys(errors).length) $('out').hidden = true;
    else render(input);
  }
  form.addEventListener('input', changed);
  form.addEventListener('change', changed);

  function select(el) {
    var range = document.createRange();
    range.selectNodeContents(el);
    var s = window.getSelection();
    s.removeAllRanges();
    s.addRange(range);
  }

  document.querySelectorAll('[data-copy]').forEach(function (button) {
    var said = button.parentNode.querySelector('.tp-said');
    button.addEventListener('click', function () {
      var el = document.getElementById(button.dataset.copy);
      function ok() { said.textContent = 'Copied. Now paste it into your AI chat.'; }
      function byHand() {
        select(el);
        var copied = false;
        try { copied = document.execCommand('copy'); } catch (err) { /* fall through to the message */ }
        if (copied) ok();
        else said.textContent = 'Your browser blocked the copy. The text is selected, so copy it from the menu or keyboard.';
      }
      said.textContent = '';
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(el.textContent).then(ok, byHand);
      else byHand();
    });
  });
})();
