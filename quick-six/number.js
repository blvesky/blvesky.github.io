// Number Memory — rounds identical to the original Reflex Check build:
// starts at 3 digits, first digit never 0, show time = max(1800, len*750)ms, +1 digit per correct answer.
(function () {
  var Q = window.QuickSix;
  function makeNumberRound(len, rng) {
    var rand = rng || Math.random;
    var s = String(1 + Math.floor(rand() * 9));
    for (var i = 1; i < len; i++) s += String(Math.floor(rand() * 10));
    return s;
  }

  var digitsEl = document.getElementById('digits');
  var numStatus = document.getElementById('numStatus');
  var numStart = document.getElementById('numStart');
  var numIn = document.getElementById('numIn');
  var numInput = document.getElementById('numInput');
  var barWrap = document.getElementById('barWrap');
  var barFill = document.getElementById('barFill');
  var curLen = 3, curStr = '', bestLen = 0, barTimer = null, done = false;

  function numRound() {
    curStr = makeNumberRound(curLen, Math.random);
    digitsEl.textContent = curStr;
    numStatus.textContent = curLen + ' digits — get them in your head';
    numStart.style.display = 'none';
    numIn.style.display = 'none';
    var dur = Math.max(1800, curLen * 750);
    barWrap.style.display = 'block';
    barFill.style.transition = 'none';
    barFill.style.width = '100%';
    setTimeout(function () {
      barFill.style.transition = 'width ' + dur + 'ms linear';
      barFill.style.width = '0%';
    }, 30);
    clearTimeout(barTimer);
    barTimer = setTimeout(function () {
      digitsEl.textContent = '';
      barWrap.style.display = 'none';
      numStatus.textContent = 'Now type it back, every digit';
      numIn.style.display = 'block';
      numInput.value = '';
      numInput.focus();
    }, dur);
  }
  numStart.addEventListener('click', numRound);
  document.getElementById('numSubmit').addEventListener('click', function () {
    if (done) return;
    var v = numInput.value.replace(/\s/g, '');
    if (v === curStr) {
      bestLen = curLen;
      curLen++;
      numStatus.textContent = 'Right. Next one is ' + curLen + ' digits.';
      numIn.style.display = 'none';
      setTimeout(numRound, 800);
    } else {
      done = true;
      numStatus.textContent = 'That was ' + curStr + ' — run over';
      numIn.style.display = 'none';
      Q.showResult({
        testId: 'number',
        scoreHtml: bestLen + ' <small>digits held</small>',
        grade: Q.gradeNumber(bestLen),
        detail: bestLen > 0
          ? 'You got every digit right up to ' + bestLen + ' digits, and missed at ' + (bestLen + 1) + '. The number was ' + curStr + '.'
          : 'The first number was ' + curStr + '. Three digits is a rough place to start cold.',
        entry: { value: bestLen, display: bestLen + ' digits', grade: Q.gradeNumber(bestLen) }
      });
    }
  });
  numInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') document.getElementById('numSubmit').click();
  });
  document.getElementById('againBtn').addEventListener('click', function () {
    clearTimeout(barTimer);
    curLen = 3; curStr = ''; bestLen = 0; done = false;
    digitsEl.textContent = '';
    barWrap.style.display = 'none';
    numIn.style.display = 'none';
    numInput.value = '';
    numStatus.textContent = 'Starts at 3 digits';
    numStart.style.display = '';
    Q.hideResult();
  });
})();
