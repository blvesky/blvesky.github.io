// Sequence Memory — state machine identical to the original Reflex Check build:
// sequence grows +1 per level, tap returns ok/complete/fail, flash step = max(320, 560 - len*18)ms.
(function () {
  var Q = window.QuickSix;
  function makeSequenceGame(rng) {
    var rand = rng || Math.random;
    var seq = [], pos = 0, accepting = false;
    return {
      nextLevel: function () { seq.push(Math.floor(rand() * 9)); pos = 0; accepting = false; return seq.slice(); },
      beginInput: function () { pos = 0; accepting = true; },
      tap: function (i) {
        if (!accepting) return 'ignore';
        if (i !== seq[pos]) { accepting = false; return 'fail'; }
        pos++;
        if (pos >= seq.length) { accepting = false; return 'complete'; }
        return 'ok';
      },
      level: function () { return seq.length; },
      completed: function () { return seq.length - 1; },
      sequence: function () { return seq.slice(); }
    };
  }

  var grid = document.getElementById('grid');
  var seqStatus = document.getElementById('seqStatus');
  var startBtn = document.getElementById('seqStart');
  var tiles = [], i, t;
  for (i = 0; i < 9; i++) {
    t = document.createElement('button');
    t.type = 'button'; t.className = 'tile';
    t.setAttribute('data-i', i);
    grid.appendChild(t); tiles.push(t);
  }
  var game = makeSequenceGame(Math.random);
  var playing = false, finished = false;

  // Each tile has its own sine tone (C major ladder), played on flash and on tap.
  var FREQS = [262, 294, 330, 349, 392, 440, 494, 523, 587];
  var AC = window.AudioContext || window.webkitAudioContext;
  var ac = null;
  function tone(freq, durMs, type) {
    if (!AC) return;
    try {
      if (!ac) ac = new AC();
      if (ac.state === 'suspended') ac.resume();
      var t = ac.currentTime;
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + durMs / 1000);
      o.connect(g); g.connect(ac.destination);
      o.start(t); o.stop(t + durMs / 1000 + 0.05);
    } catch (e) {}
  }
  function tileTone(idx, durMs) { tone(FREQS[idx % FREQS.length], durMs); }
  function warmAudio() { // create/resume inside the Start tap so playback tones are allowed
    if (!AC) return;
    try { if (!ac) ac = new AC(); if (ac.state === 'suspended') ac.resume(); } catch (e) {}
  }

  function flash(idx, dur) {
    return new Promise(function (resolve) {
      tiles[idx].classList.add('lit');
      tileTone(idx, Math.min(dur, 320));
      setTimeout(function () { tiles[idx].classList.remove('lit'); setTimeout(resolve, 160); }, dur);
    });
  }
  function playSeq() {
    var seq = game.sequence();
    playing = true;
    seqStatus.textContent = 'Watch — ' + seq.length + (seq.length === 1 ? ' tile' : ' tiles');
    var step = Math.max(320, 560 - seq.length * 18);
    var p = Promise.resolve();
    seq.forEach(function (idx) { p = p.then(function () { return flash(idx, step); }); });
    p.then(function () {
      playing = false;
      game.beginInput();
      seqStatus.textContent = 'Your turn — same order';
    });
  }
  startBtn.addEventListener('click', function () {
    this.style.display = 'none';
    warmAudio();
    game.nextLevel();
    setTimeout(playSeq, 400);
  });
  function onTile() {
    if (playing || finished) return;
    var idx = Number(this.getAttribute('data-i'));
    var r = game.tap(idx);
    if (r === 'ignore') return;
    var el = this;
    el.classList.add('lit');
    if (r === 'fail') tone(140, 260, 'triangle'); else tileTone(idx, 180);
    setTimeout(function () { el.classList.remove('lit'); }, 180);
    if (r === 'fail') {
      finished = true;
      var lvl = game.completed();
      seqStatus.textContent = 'Wrong tile — you held ' + lvl + (lvl === 1 ? ' tile' : ' tiles');
      Q.showResult({
        testId: 'sequence',
        scoreHtml: lvl + ' <small>tiles in a row</small>',
        grade: Q.gradeSequence(lvl),
        detail: 'You cleared level ' + lvl + ' and missed on level ' + (lvl + 1) + '.',
        entry: { value: lvl, display: lvl + ' tiles', grade: Q.gradeSequence(lvl) }
      });
    } else if (r === 'complete') {
      seqStatus.textContent = 'All of it. Next level adds one more.';
      setTimeout(function () { game.nextLevel(); playSeq(); }, 800);
    }
  }
  for (i = 0; i < tiles.length; i++) tiles[i].addEventListener('click', onTile);
  document.getElementById('againBtn').addEventListener('click', function () {
    game = makeSequenceGame(Math.random);
    playing = false; finished = false;
    for (var j = 0; j < tiles.length; j++) tiles[j].classList.remove('lit');
    seqStatus.textContent = 'Ready when you are';
    startBtn.style.display = '';
    Q.hideResult();
  });
})();
