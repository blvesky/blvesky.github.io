// Typing Test — random common English words, 30s / 60s rounds.
// WPM = (correct characters / 5) / minutes, final score measured against the full selected
// duration. Accuracy = correct / typed characters. Wrong chars marked red live.
// The passage grows as you type, so a round always lasts the full time. Paste and drop are
// blocked for scored runs, and input after the deadline is ignored.
(function () {
  var Q = window.QuickSix;
  var WORDS = ('the of and a to in is you that it he was for on are as with his they i at be this have from or one had by word but not what all were we when your can said there use an each which she do how their if will up other about out many then them these so some her would make like him into time has look two more write go see number no way could people my than first water been call who oil its now find long down day did get come made may part over new sound take only little work know place year live me back give most very after thing our just name good sentence man think say great where help through much before line right too mean old any same tell boy follow came want show also around form three small set put end does another well large must big even such because turn here why ask went men read need land different home us move try kind hand picture again change off play spell air away animal house point page letter mother answer found study still learn should world high every near add food between own below country plant last school father keep tree never start city earth eye light thought head under story saw left few while along might close something seem next hard open example begin life always those both paper together got group often run').split(' ');

  var box = document.getElementById('typeBox');
  var input = document.getElementById('typeInput');
  var timeEl = document.getElementById('typeTime');
  var wpmEl = document.getElementById('typeWpm');
  var accEl = document.getElementById('typeAcc');
  var duration = 30, target = '', typed = '', started = false, done = false, startAt = 0, timer = null;
  var spans = []; // one <span> per target character, kept in sync with target

  function moreWords(n) {
    var words = [];
    for (var i = 0; i < n; i++) words.push(WORDS[Math.floor(Math.random() * WORDS.length)]);
    return words.join(' ');
  }
  function addSpans(from, to) {
    for (var i = from; i < to; i++) {
      var s = document.createElement('span');
      s.className = 'ch';
      s.textContent = target[i] === ' ' ? ' ' : target[i];
      box.appendChild(s);
      spans.push(s);
    }
  }
  function growText() {
    var extra = moreWords(60);
    var from = target.length;
    target += (target ? ' ' : '') + extra;
    addSpans(from, target.length);
  }
  function paint(from, to) {
    // Repaint classes for indices [from, to] — covers typed/untyped state and the cursor.
    for (var i = Math.max(0, from); i <= to && i < target.length; i++) {
      var cls = 'ch';
      if (i < typed.length) cls += typed[i] === target[i] ? ' ok' : ' bad';
      else if (i === typed.length && !done) cls += ' cur';
      if (spans[i]) spans[i].className = cls;
    }
  }
  function stats(final) {
    var correct = 0;
    for (var i = 0; i < typed.length; i++) if (typed[i] === target[i]) correct++;
    var mins;
    if (final) mins = duration / 60;
    else mins = started ? Math.max(1, (performance.now() - startAt) / 1000) / 60 : 0;
    var wpm = mins > 0 ? Math.round((correct / 5) / mins) : 0;
    var acc = typed.length ? Math.round((correct / typed.length) * 100) : null;
    return { correct: correct, wpm: wpm, acc: acc };
  }
  function refreshHud() {
    var s = stats(false);
    wpmEl.textContent = s.wpm;
    accEl.textContent = s.acc === null ? '—' : s.acc + '%';
  }
  function finish() {
    if (done) return;
    done = true;
    clearInterval(timer);
    input.disabled = true;
    timeEl.textContent = '0';
    var s = stats(true);
    paint(0, typed.length);
    Q.showResult({
      testId: 'typing_' + duration,
      scoreHtml: s.wpm + ' <small>words per minute</small>',
      grade: Q.gradeTyping(s.wpm),
      detail: 'Accuracy ' + (s.acc === null ? 0 : s.acc) + '% · ' + s.correct + ' correct characters out of ' + typed.length + ' typed, in ' + duration + ' seconds.',
      entry: { value: s.wpm, display: s.wpm + ' WPM', grade: Q.gradeTyping(s.wpm) }
    });
  }
  function startClock() {
    started = true;
    startAt = performance.now();
    timer = setInterval(function () {
      var left = duration - (performance.now() - startAt) / 1000;
      timeEl.textContent = Math.max(0, Math.ceil(left));
      refreshHud();
      if (left <= 0) finish();
    }, 100);
  }
  function reset() {
    typed = ''; started = false; done = false;
    clearInterval(timer);
    input.disabled = false;
    input.value = '';
    timeEl.textContent = duration;
    wpmEl.textContent = '0';
    accEl.textContent = '—';
    target = ''; spans = [];
    box.innerHTML = '';
    growText(); growText();
    paint(0, 0);
  }
  document.getElementById('typeSeg').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b || started) return;
    duration = Number(b.getAttribute('data-dur'));
    var btns = this.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('on', btns[i] === b);
    reset();
  });
  // Scored runs are typed by hand: paste and drag-drop never reach the input.
  function blockCheat(e) { e.preventDefault(); }
  input.addEventListener('paste', blockCheat);
  input.addEventListener('drop', blockCheat);
  box.addEventListener('drop', blockCheat);
  input.addEventListener('beforeinput', function (e) {
    if (e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop') e.preventDefault();
  });
  input.addEventListener('input', function () {
    if (done) return;
    if (started && (performance.now() - startAt) / 1000 >= duration) {
      input.value = typed; // past the deadline — this input does not count
      finish();
      return;
    }
    var prevLen = typed.length;
    typed = input.value;
    if (!started && typed.length > 0) startClock();
    if (target.length - typed.length < 300) growText();
    paint(Math.min(prevLen, typed.length), Math.max(prevLen, typed.length));
    refreshHud();
  });
  // Keep the hidden-ish input focused when tapping the word box.
  box.addEventListener('click', function () { if (!done) input.focus(); });
  document.getElementById('againBtn').addEventListener('click', function () {
    Q.hideResult();
    reset();
    input.focus();
  });
  reset();
})();
