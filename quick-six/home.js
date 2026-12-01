// Home — six test cards with each test's saved best (per mode where a test has modes).
(function () {
  var Q = window.QuickSix;
  var host = document.getElementById('homeCards');
  var html = '';
  Q.TESTS.forEach(function (t, i) {
    var lines = Q.bestSummary(t);
    var any = lines.some(function (s) { return !!s.entry; });
    var bestHtml;
    if (!any) {
      bestHtml = '<p class="best none">Not tried yet</p>';
    } else if (t.modes) {
      bestHtml = '<p class="best">Your best: ' + Q.bestText(t) + '</p>';
    } else {
      var b = lines[0].entry;
      bestHtml = '<p class="best">Your best: ' + b.display + ' · ' + b.grade + '</p>';
    }
    html += '<a class="tcard" href="./' + t.file + '">' +
      '<span class="n">TEST ' + (i + 1) + ' OF 6</span>' +
      '<h3>' + t.name + '</h3>' +
      '<p>' + t.blurb + '</p>' +
      bestHtml +
      '</a>';
  });
  host.innerHTML = html;
})();
