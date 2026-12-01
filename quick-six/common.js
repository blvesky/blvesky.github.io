// Quick Six — shared bits: test registry, best-score storage, grades, cross-links.
// Grades look at the raw score only. No population percentiles anywhere on this site.
(function () {
  var KEY = 'quickSixBest.v1';
  var PRO_KEY = 'quickSixPro.v1';
  var EXPORT_KEY = 'quickSixExport.v1';

  // ---- monetisation config (placeholders — set real values before charging) ----
  var CONFIG = {
    FREE_EXPORTS_PER_MONTH: 3,        // score-card PNG exports per month on the free tier
    UNLOCK_CODE: 'QUICKSIX-UNLOCK',   // placeholder unlock code — replace before launch
    PAY_LINK: ''                      // placeholder checkout/tip URL — empty hides the buy button
  };

  var TESTS = [
    { id: 'reaction', name: 'Reaction Time', file: 'reaction.html', unit: 'ms',
      blurb: 'Wait for green, then tap as fast as you can. Three rounds, averaged.' },
    { id: 'sequence', name: 'Sequence Memory', file: 'sequence.html', unit: 'tiles',
      blurb: 'Tiles light up one by one. Tap them back in the same order.' },
    { id: 'number', name: 'Number Memory', file: 'number.html', unit: 'digits',
      blurb: 'A number flashes up, then it is gone. Type it back. Each round adds a digit.' },
    { id: 'cps', name: 'CPS Test', file: 'cps.html', unit: 'CPS',
      blurb: 'Clicks per second. Pick 5 or 10 seconds and tap the box as fast as you can.',
      modes: [{ key: 'cps_5', label: '5s' }, { key: 'cps_10', label: '10s' }] },
    { id: 'aim', name: 'Aim Test', file: 'aim.html', unit: 'ms avg',
      blurb: 'Thirty targets, one at a time. Hit each one as soon as it shows up.' },
    { id: 'typing', name: 'Typing Test', file: 'typing.html', unit: 'WPM',
      blurb: 'Common English words, 30 or 60 seconds on the clock. Speed and accuracy both count.',
      modes: [{ key: 'typing_30', label: '30s' }, { key: 'typing_60', label: '60s' }] }
  ];

  function loadBest() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; }
    catch (e) { return {}; }
  }
  function saveBest(id, entry) {
    var all = loadBest();
    all[id] = entry;
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) {}
    return all;
  }
  // entry: { value:number, display:string, grade:string, lowerBetter?:bool }
  // returns { isBest:boolean, prev:entry|null }
  function recordBest(id, entry) {
    var all = loadBest();
    var prev = all[id] || null;
    var better = !prev || (entry.lowerBetter ? entry.value < prev.value : entry.value > prev.value);
    if (better) { saveBest(id, entry); return { isBest: true, prev: prev }; }
    return { isBest: false, prev: prev };
  }

  // ---- grades: thresholds for reaction / sequence / number match the original Reflex Check build ----
  function gradeReaction(avg) {
    if (avg <= 220) return 'Faster than a blink';
    if (avg <= 260) return 'Hands quicker than thought';
    if (avg <= 300) return 'Quick and steady';
    if (avg <= 350) return 'Smooth and consistent';
    if (avg <= 420) return 'Steady and unhurried';
    return 'Easy does it';
  }
  function gradeSequence(level) {
    if (level >= 10) return 'Long sequences? No problem';
    if (level >= 8) return 'A replay button in your head';
    if (level >= 6) return 'That memory holds up';
    if (level >= 4) return 'Keeping up just fine';
    if (level >= 2) return 'Still warming up';
    return 'Tripped up on round one';
  }
  function gradeNumber(len) {
    if (len >= 11) return 'A walking phone book';
    if (len >= 9) return 'Long numbers stick';
    if (len >= 7) return 'Sharp with numbers';
    if (len >= 5) return 'Five or six digits, easy';
    if (len >= 3) return 'Short-number specialist';
    return 'Give three digits another go';
  }
  function gradeCps(cps) {
    if (cps >= 8) return 'That is a lot of clicks';
    if (cps >= 6.5) return 'Properly quick fingers';
    if (cps >= 5) return 'Solid clicking';
    if (cps >= 3.5) return 'Steady pace';
    return 'Just getting warmed up';
  }
  function gradeAim(avgMs) {
    if (avgMs <= 350) return 'Snap aim';
    if (avgMs <= 500) return 'Sharp eyes, quick hands';
    if (avgMs <= 650) return 'Decent tracking';
    if (avgMs <= 850) return 'Getting there';
    return 'Room to sharpen up';
  }
  function gradeTyping(wpm) {
    if (wpm >= 80) return 'Properly fast';
    if (wpm >= 60) return 'Fast typist';
    if (wpm >= 40) return 'Solid everyday speed';
    if (wpm >= 25) return 'Getting comfortable';
    return 'Early days. It picks up fast';
  }

  function fmtBest(id) {
    var b = loadBest()[id];
    return b ? b.display : null;
  }

  // Per-test best lines: mode tests (CPS, typing) keep one best per mode key.
  // Returns [{ label:string|null, entry:entry|null }].
  function bestSummary(t) {
    var all = loadBest();
    if (t.modes) {
      return t.modes.map(function (m) { return { label: m.label, entry: all[m.key] || null }; });
    }
    return [{ label: null, entry: all[t.id] || null }];
  }
  function bestText(t) {
    return bestSummary(t).map(function (s) {
      return (s.label ? s.label + ' ' : '') + (s.entry ? s.entry.display : '—');
    }).join(' · ');
  }

  // ---- unlock gate + export quota ----
  function isUnlocked() {
    try { return localStorage.getItem(PRO_KEY) === '1'; } catch (e) { return false; }
  }
  function validateUnlockCode(code) {
    return String(code || '').trim().toUpperCase() === String(CONFIG.UNLOCK_CODE).toUpperCase();
  }
  function unlock(code) {
    if (!validateUnlockCode(code)) return false;
    try { localStorage.setItem(PRO_KEY, '1'); } catch (e) {}
    return true;
  }
  function monthKey() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2);
  }
  function exportQuota() {
    var used = 0;
    try {
      var rec = JSON.parse(localStorage.getItem(EXPORT_KEY) || 'null');
      if (rec && rec.month === monthKey()) used = rec.count || 0;
    } catch (e) {}
    var limit = CONFIG.FREE_EXPORTS_PER_MONTH;
    return { used: used, limit: limit, remaining: Math.max(0, limit - used), unlocked: isUnlocked() };
  }
  function noteExport() {
    var q = exportQuota();
    try { localStorage.setItem(EXPORT_KEY, JSON.stringify({ month: monthKey(), count: q.used + 1 })); } catch (e) {}
  }

  // ---- score card PNG export ----
  // Async: done(result) fires exactly once, after the PNG download is really
  // on its way — or after generation failed. The free quota is only counted
  // on success; a failed render reports { ok:false, reason:'render' } and
  // costs the user nothing.
  function exportScoreCard(done) {
    done = done || function () {};
    if (!isUnlocked() && exportQuota().remaining <= 0) {
      done({ ok: false, reason: 'quota', quota: exportQuota() });
      return;
    }
    // Measure before drawing: the canvas height follows the number of score
    // lines, so a full card (all 8 modes) never runs into the footer and no
    // row is clipped. Increments here must match the draw loop below.
    var rows = TESTS.map(function (t) { return { t: t, lines: bestSummary(t) }; });
    var contentBottom = 330;
    rows.forEach(function (r) {
      contentBottom += 46;
      r.lines.forEach(function (s) { contentBottom += s.entry ? 96 : 52; });
      contentBottom += 26;
    });
    var W = 1080, H = contentBottom + 150;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    g.fillStyle = '#FFFDF8'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#B5442C'; g.fillRect(0, 0, W, 14);
    g.textAlign = 'left';
    g.fillStyle = '#A79E93';
    g.font = '700 30px system-ui, sans-serif';
    g.fillText('Q U I C K   S I X', 72, 108);
    g.fillStyle = '#2B2622';
    g.font = '700 76px Georgia, serif';
    g.fillText('My Score Card', 72, 196);
    g.fillStyle = '#7A7268';
    g.font = '400 30px system-ui, sans-serif';
    g.fillText(new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }), 72, 248);
    var y = 330;
    rows.forEach(function (r) {
      var t = r.t;
      g.fillStyle = '#2B2622';
      g.font = '600 36px system-ui, sans-serif';
      g.fillText(t.name, 72, y);
      y += 46;
      r.lines.forEach(function (s) {
        g.font = '700 44px system-ui, sans-serif';
        if (s.entry) {
          g.fillStyle = '#B5442C';
          g.fillText((s.label ? s.label + '  ' : '') + s.entry.display, 72, y);
          g.fillStyle = '#7A7268';
          g.font = '400 28px system-ui, sans-serif';
          g.fillText(s.entry.grade || '', 74, y + 36);
          y += 44;
        } else {
          g.fillStyle = '#A79E93';
          g.fillText((s.label ? s.label + '  ' : '') + 'Not tried yet', 72, y);
        }
        y += 52;
      });
      g.fillStyle = 'rgba(43,38,34,.10)';
      g.fillRect(72, y - 26, W - 144, 2);
      y += 26;
    });
    g.fillStyle = '#A79E93';
    g.font = '400 26px system-ui, sans-serif';
    g.fillText('Six quick tests — reaction, memory, CPS, aim, typing.', 72, H - 84);
    g.fillText('Scores saved locally in the browser. Nothing uploaded.', 72, H - 44);
    function succeed() {
      if (!isUnlocked()) noteExport();
      done({ ok: true, quota: exportQuota() });
    }
    function fail() {
      done({ ok: false, reason: 'render', quota: exportQuota() });
    }
    function deliver(href, revoke) {
      var a = document.createElement('a');
      a.href = href;
      a.download = 'quick-six-score-card.png';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { a.remove(); if (revoke) revoke(); }, 4000);
      succeed();
    }
    if (cv.toBlob) {
      try {
        cv.toBlob(function (blob) {
          if (!blob) { fail(); return; }
          var url = URL.createObjectURL(blob);
          deliver(url, function () { URL.revokeObjectURL(url); });
        }, 'image/png');
      } catch (e) { fail(); }
    } else {
      try { deliver(cv.toDataURL('image/png'), null); }
      catch (e) { fail(); }
    }
  }
  function wireExport(btnId, msgId) {
    var b = document.getElementById(btnId);
    if (!b) return;
    var m = document.getElementById(msgId);
    b.addEventListener('click', function () {
      exportScoreCard(function (r) {
        if (!m) return;
        if (r.ok) {
          m.textContent = r.quota.unlocked
            ? 'Score card saved as PNG. Unlimited exports unlocked.'
            : 'Score card saved as PNG. ' + r.quota.remaining + ' free export' + (r.quota.remaining === 1 ? '' : 's') + ' left this month.';
        } else if (r.reason === 'quota') {
          m.textContent = 'All ' + r.quota.limit + ' free exports for this month are used up. Unlock unlimited exports on the Your scores page.';
        } else {
          m.textContent = 'Export failed — the score card PNG could not be created. This did not use one of your free exports.';
        }
      });
    });
  }

  function renderCrossLinks(currentId) {
    var host = document.getElementById('crossLinks');
    if (!host) return;
    var html = '';
    TESTS.forEach(function (t, i) {
      if (t.id === currentId) return;
      var any = bestSummary(t).some(function (s) { return !!s.entry; });
      html += '<a class="tcard" href="' + t.file + '">' +
        '<span class="n">TEST ' + (i + 1) + ' OF 6</span>' +
        '<h3>' + t.name + '</h3>' +
        '<p>' + t.blurb + '</p>' +
        (any ? '<p class="best">Your best: ' + bestText(t) + '</p>' : '<p class="best none">Not tried yet</p>') +
        '</a>';
    });
    host.innerHTML = html;
  }

  function hideResult() {
    var box = document.getElementById('result');
    if (box) box.classList.remove('on');
    // A stale export verdict ("saved", "used up", …) must not greet the
    // next round — clear it whenever a result is dismissed or restarted.
    var m = document.getElementById('exportMsg');
    if (m) m.textContent = '';
  }

  function showResult(opts) {
    // opts: { testId, scoreHtml, grade, detail, entry }
    var rec = recordBest(opts.testId, opts.entry);
    var box = document.getElementById('result');
    document.getElementById('resScore').innerHTML = opts.scoreHtml;
    document.getElementById('resGrade').textContent = opts.grade;
    document.getElementById('resDetail').textContent = opts.detail || '';
    var bl = document.getElementById('resBest');
    if (rec.isBest) bl.textContent = 'New best for this test. Saved on this device.';
    else if (rec.prev) bl.textContent = 'Your best so far: ' + rec.prev.display + ' — saved on this device.';
    else bl.textContent = 'Saved on this device.';
    box.classList.add('on');
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    renderCrossLinks(opts.testId);
    return rec;
  }

  window.QuickSix = {
    TESTS: TESTS, CONFIG: CONFIG, loadBest: loadBest, recordBest: recordBest, fmtBest: fmtBest,
    bestSummary: bestSummary, bestText: bestText,
    gradeReaction: gradeReaction, gradeSequence: gradeSequence, gradeNumber: gradeNumber,
    gradeCps: gradeCps, gradeAim: gradeAim, gradeTyping: gradeTyping,
    renderCrossLinks: renderCrossLinks, showResult: showResult, hideResult: hideResult,
    isUnlocked: isUnlocked, validateUnlockCode: validateUnlockCode, unlock: unlock,
    exportQuota: exportQuota, exportScoreCard: exportScoreCard, wireExport: wireExport
  };
  // Test pages carry an #exportBtn inside the result box; wire it here.
  wireExport('exportBtn', 'exportMsg');
})();
