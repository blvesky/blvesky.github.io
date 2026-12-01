// Scores dashboard — aggregates the best result of every test from localStorage
// (per mode for CPS and typing), plus the score-card PNG export and its unlock gate.
(function () {
  var Q = window.QuickSix;
  var host = document.getElementById('scoreRows');
  var note = document.getElementById('scoreNote');
  function render() {
    var doneCount = 0;
    var html = '';
    Q.TESTS.forEach(function (t) {
      var lines = Q.bestSummary(t);
      var any = lines.some(function (s) { return !!s.entry; });
      if (any) doneCount++;
      var gradeText, valueText;
      if (!any) {
        gradeText = '<span class="g" style="color:#A79E93">Not tried yet</span>';
        valueText = '<span class="v" style="color:#A79E93">—</span>';
      } else if (t.modes) {
        gradeText = '<span class="g">' + lines.map(function (s) {
          return s.label + ': ' + (s.entry ? s.entry.grade : '—');
        }).join(' · ') + '</span>';
        valueText = '<span class="v">' + lines.map(function (s) {
          return '<small>' + s.label + '</small> ' + (s.entry ? s.entry.display : '—');
        }).join('  ') + '</span>';
      } else {
        var b = lines[0].entry;
        gradeText = '<span class="g">' + b.grade + '</span>';
        valueText = '<span class="v">' + b.display + '</span>';
      }
      html += '<a class="scorerow" href="./' + t.file + '"><span class="inner">' +
        '<span class="k">' + t.name + '</span>' + gradeText +
        '</span>' + valueText +
        '<span class="go">Run</span></a>';
    });
    host.innerHTML = html;
    note.textContent = doneCount === 0
      ? 'Nothing saved yet. Run any test and its best score lands here.'
      : doneCount + ' of 6 tests done. ' + (doneCount < 6 ? 'The rest are one tap away.' : 'Full set. Now beat one of them.');
  }
  document.getElementById('clearBtn').addEventListener('click', function () {
    if (!window.confirm('Clear all saved scores? This cannot be undone.')) return;
    try { localStorage.removeItem('quickSixBest.v1'); } catch (e) {}
    render();
  });

  // ---- score card export + unlock ----
  var exportBtn = document.getElementById('scoreExportBtn');
  var exportMsg = document.getElementById('exportMsg');
  var unlockRow = document.getElementById('unlockRow');
  var unlockInput = document.getElementById('unlockInput');
  var unlockMsg = document.getElementById('unlockMsg');
  var payLink = document.getElementById('payLink');
  if (payLink && Q.CONFIG.PAY_LINK) { payLink.href = Q.CONFIG.PAY_LINK; payLink.style.display = ''; }
  function refreshExportUi() {
    var q = Q.exportQuota();
    if (q.unlocked) {
      exportBtn.textContent = 'Export score card (PNG) — unlimited';
      if (unlockRow) unlockRow.style.display = 'none';
    } else {
      exportBtn.textContent = 'Export score card (PNG) — ' + q.remaining + ' of ' + q.limit + ' free left this month';
      if (unlockRow) unlockRow.style.display = q.remaining <= 0 ? '' : 'none';
    }
  }
  exportBtn.addEventListener('click', function () {
    Q.exportScoreCard(function (r) {
      if (r.ok) {
        exportMsg.textContent = r.quota.unlocked
          ? 'Saved as PNG. Exports are unlimited on this device.'
          : 'Saved as PNG. ' + r.quota.remaining + ' free export' + (r.quota.remaining === 1 ? '' : 's') + ' left this month.';
      } else if (r.reason === 'quota') {
        exportMsg.textContent = 'All ' + r.quota.limit + ' free exports for this month are used up. Unlock unlimited exports below.';
      } else {
        exportMsg.textContent = 'Export failed — the score card PNG could not be created. This did not use one of your free exports.';
      }
      refreshExportUi();
    });
  });
  document.getElementById('unlockBtn').addEventListener('click', function () {
    if (Q.unlock(unlockInput.value)) {
      unlockMsg.textContent = 'Unlocked. Score-card exports are now unlimited on this device.';
      exportMsg.textContent = '';
      refreshExportUi();
    } else {
      unlockMsg.textContent = 'That code does not match. Check it and try again.';
    }
  });
  refreshExportUi();
  render();
})();
