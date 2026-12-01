// CPS Test — 5s / 10s rounds. Clock starts on the first tap; taps after time-up do not count.
(function () {
  var Q = window.QuickSix;
  var pad = document.getElementById('cpsPad');
  var big = document.getElementById('cpsBig');
  var small = document.getElementById('cpsSmall');
  var countEl = document.getElementById('cpsCount');
  var timeEl = document.getElementById('cpsTime');
  var duration = 5, clicks = 0, state = 'idle', startAt = 0, raf = null, endTimer = null;

  document.getElementById('cpsSeg').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b || state === 'running') return;
    Q.hideResult(); // a settled round's result belongs to the old duration — collapse it
    duration = Number(b.getAttribute('data-dur'));
    var btns = this.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('on', btns[i] === b);
    reset();
  });
  function reset() {
    clicks = 0; state = 'idle';
    if (endTimer) { clearTimeout(endTimer); endTimer = null; }
    if (raf) { cancelAnimationFrame(raf); raf = null; }
    countEl.textContent = '0';
    timeEl.textContent = duration.toFixed(1) + 's';
    pad.className = 'pad';
    big.textContent = 'Tap here to start';
    small.textContent = 'The clock starts on your first tap';
  }
  function tick() {
    var left = duration - (performance.now() - startAt) / 1000;
    timeEl.textContent = Math.max(0, left).toFixed(1) + 's';
    if (left > 0 && state === 'running') raf = requestAnimationFrame(tick);
  }
  function finish() {
    if (state === 'done') return;
    state = 'done';
    if (raf) cancelAnimationFrame(raf);
    timeEl.textContent = '0.0s';
    pad.classList.add('locked');
    var cps = Math.round((clicks / duration) * 100) / 100;
    big.textContent = cps + ' CPS';
    small.textContent = clicks + ' clicks in ' + duration + ' seconds';
    Q.showResult({
      testId: 'cps_' + duration,
      scoreHtml: cps + ' <small>clicks per second</small>',
      grade: Q.gradeCps(cps),
      detail: clicks + ' clicks in ' + duration + ' seconds flat.',
      entry: { value: cps, display: cps + ' CPS', grade: Q.gradeCps(cps) }
    });
  }
  pad.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (state === 'done') return;
    if (state === 'running' && performance.now() - startAt >= duration * 1000) {
      finish(); // deadline reached — this tap does not count, even if the timer is late
      return;
    }
    if (state === 'idle') {
      state = 'running';
      startAt = performance.now();
      endTimer = setTimeout(finish, duration * 1000);
      raf = requestAnimationFrame(tick);
    }
    clicks++;
    countEl.textContent = clicks;
    big.textContent = clicks;
    small.textContent = 'Keep going';
  });
  document.getElementById('againBtn').addEventListener('click', function () {
    Q.hideResult();
    reset();
  });
  reset();
})();
