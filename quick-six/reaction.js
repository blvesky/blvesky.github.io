// Reaction Time — mechanics and scoring identical to the original Reflex Check build:
// 3 rounds, green delay 1400ms + random*2600ms, early tap voids the round, score = average (best shown too).
(function () {
  var Q = window.QuickSix;
  var pad = document.getElementById('pad');
  var padBig = document.getElementById('padBig');
  var padSmall = document.getElementById('padSmall');
  var roundsInfo = document.getElementById('roundsInfo');
  var times = [], state = 'idle', timer = null, greenAt = 0;

  function summarize(ts) {
    var sum = 0, best = ts[0];
    for (var i = 0; i < ts.length; i++) { sum += ts[i]; if (ts[i] < best) best = ts[i]; }
    return { best: best, avg: Math.round(sum / ts.length) };
  }
  function reset(text, small) {
    pad.className = 'pad';
    padBig.textContent = text; padSmall.textContent = small || '';
  }
  pad.addEventListener('pointerdown', function () {
    if (state === 'idle' || state === 'shown') {
      state = 'waiting';
      pad.className = 'pad wait';
      padBig.textContent = 'Wait for green…';
      padSmall.textContent = 'Tap the instant it turns green. Not before.';
      var delay = 1400 + Math.random() * 2600;
      timer = setTimeout(function () {
        state = 'ready';
        greenAt = 0; // stamped two frames out — see below
        pad.className = 'pad ready';
        padBig.textContent = 'Tap!';
        padSmall.textContent = '';
        // One rAF callback runs before the green frame is painted, so its
        // timestamp can lead the moment the green is actually visible. The
        // second rAF only fires after that frame has been presented, and
        // its timestamp is that frame's time — start the clock there.
        requestAnimationFrame(function () {
          requestAnimationFrame(function (ts) { greenAt = ts; });
        });
      }, delay);
    } else if (state === 'waiting') {
      clearTimeout(timer);
      state = 'idle';
      reset('Too soon — that round does not count', 'Tap to restart this round');
    } else if (state === 'ready') {
      if (!greenAt) return; // green class applied but not painted yet — not a measurable tap
      var ms = Math.round(performance.now() - greenAt);
      times.push(ms);
      if (times.length >= 3) {
        var s = summarize(times);
        state = 'done';
        pad.classList.add('locked');
        reset('Average ' + s.avg + ' ms', 'Best round ' + s.best + ' ms');
        roundsInfo.textContent = 'All three rounds done';
        Q.showResult({
          testId: 'reaction',
          scoreHtml: s.avg + ' <small>ms average</small>',
          grade: Q.gradeReaction(s.avg),
          detail: 'Best single round: ' + s.best + ' ms. Rounds: ' + times.join(', ') + ' ms.',
          entry: { value: s.avg, display: s.avg + ' ms', grade: Q.gradeReaction(s.avg), lowerBetter: true }
        });
      } else {
        state = 'shown';
        reset(ms + ' ms', 'Tap for the next round');
        roundsInfo.textContent = 'Round ' + (times.length + 1) + ' of 3 · ' + times.length + ' done';
      }
    }
  });
  document.getElementById('againBtn').addEventListener('click', function () {
    clearTimeout(timer);
    times = []; state = 'idle'; greenAt = 0;
    pad.classList.remove('locked');
    reset('Tap to start', 'Red means wait. Green means go.');
    roundsInfo.textContent = 'Round 1 of 3';
    Q.hideResult();
  });
})();
