// Aim Test — 30 targets, one at a time, random spot in the arena.
// Score = average ms per target; each click on empty arena is a miss and adds
// MISS_PENALTY ms to the total before averaging. Total time shown alongside.
(function () {
  var Q = window.QuickSix;
  var TOTAL = 30, SIZE = 56, MISS_PENALTY = 300;
  var arena = document.getElementById('arena');
  var msg = document.getElementById('aimMsg');
  var msgHtml = msg.innerHTML;
  var countEl = document.getElementById('aimCount');
  var lastEl = document.getElementById('aimLast');
  var target = null, hits = 0, misses = 0, shownAt = 0, runStart = 0, times = [], running = false;

  function updateCount() {
    countEl.textContent = hits + ' / ' + TOTAL + (misses ? ' · ' + misses + (misses === 1 ? ' miss' : ' misses') : '');
  }

  function place() {
    var w = arena.clientWidth, h = arena.clientHeight;
    var x = Math.floor(Math.random() * Math.max(1, w - SIZE));
    var y = Math.floor(Math.random() * Math.max(1, h - SIZE));
    target.style.left = x + 'px';
    target.style.top = y + 'px';
    shownAt = performance.now();
  }
  function start() {
    msg.style.display = 'none';
    hits = 0; misses = 0; times = []; running = true;
    updateCount();
    lastEl.textContent = '—';
    target = document.createElement('button');
    target.type = 'button';
    target.className = 'target';
    target.setAttribute('aria-label', 'target');
    target.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (!running) return;
      var now = performance.now();
      var ms = Math.round(now - shownAt);
      times.push(ms);
      hits++;
      lastEl.textContent = ms + ' ms';
      updateCount();
      if (hits >= TOTAL) finish(now);
      else place();
    });
    arena.appendChild(target);
    runStart = performance.now();
    place();
  }
  // Clicking the empty arena is a miss: it costs time on the final average.
  arena.addEventListener('pointerdown', function (e) {
    if (!running || e.target !== arena) return;
    misses++;
    lastEl.textContent = 'miss (+' + MISS_PENALTY + ' ms)';
    updateCount();
  });
  function finish(now) {
    running = false;
    var totalMs = Math.round(now - runStart);
    var sum = 0;
    for (var i = 0; i < times.length; i++) sum += times[i];
    var avg = Math.round((sum + misses * MISS_PENALTY) / TOTAL);
    if (target) { target.remove(); target = null; }
    msg.style.display = 'flex';
    msg.innerHTML = '<p>All ' + TOTAL + ' targets down.<br />Average ' + avg + ' ms per target.</p>';
    Q.showResult({
      testId: 'aim',
      scoreHtml: avg + ' <small>ms per target</small>',
      grade: Q.gradeAim(avg),
      detail: TOTAL + ' targets in ' + (totalMs / 1000).toFixed(1) + ' seconds total. ' +
        (misses ? misses + (misses === 1 ? ' miss' : ' misses') + ', +' + MISS_PENALTY + ' ms each, folded into the average.' : 'No misses — every click landed.') +
        ' Your score is the average time across all ' + TOTAL + ' targets.',
      entry: { value: avg, display: avg + ' ms avg', grade: Q.gradeAim(avg), lowerBetter: true }
    });
  }
  function bindStart() {
    var b = document.getElementById('aimStart');
    if (b) b.addEventListener('click', start);
  }
  bindStart();
  document.getElementById('againBtn').addEventListener('click', function () {
    running = false;
    if (target) { target.remove(); target = null; }
    hits = 0; misses = 0; times = [];
    updateCount();
    lastEl.textContent = '—';
    msg.innerHTML = msgHtml;
    msg.style.display = 'flex';
    bindStart();
    Q.hideResult();
  });
})();
