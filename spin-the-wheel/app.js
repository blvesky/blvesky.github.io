// Spin the Wheel — weighted picker with elimination mode, share links and a big-screen live mode.
// Pure front end: the list lives in this browser only (localStorage), share links ride in the URL hash.
// Geometry: sector i starts at the top (-90 deg) and runs clockwise; slices are sized by weight.
// After the wheel rotates `rotation` degrees clockwise, the fixed top pointer lands in winnerIndex().
// Elimination never destroys the roster: entries carry stable ids, eliminated ones are only
// flagged (in elimination order, so undo is a pop), and the wheel draws the still-active subset.
(function () {
  var KEY = 'spinWheelEntriesV1';
  var HISTORY_KEY = 'spinWheelHistoryV1';
  var EXTRAS_KEY = 'spinWheelExtrasV1';
  var MIN = 2, MAX = 40;
  var NAME_MAX = 24;
  // Paid-extras configuration. The code check below is a placeholder for a real
  // storefront check: replace `code` with issued codes (or a server call) and
  // paste the payment link (itch.io / Gumroad / Stripe) into `buyUrl` before charging.
  var EXTRAS_CFG = { code: 'WHEEL-EXTRAS-2026', buyUrl: '' };
  var COLORS = ['#B5442C', '#C9A25E', '#6FA287', '#5B7FB8', '#C97A5F', '#A08B71', '#C96F7B', '#8A9A5B', '#7A7268', '#4E7A6F', '#946B4A', '#6B7FA3', '#B5442C', '#C9A25E', '#6FA287', '#5B7FB8'];
  var LIGHT = { '#C9A25E': true };
  var PRESETS = [
    { name: 'Classroom roll call', entries: [['Emma', 1], ['Liam', 1], ['Olivia', 1], ['Noah', 1], ['Ava', 1], ['Mason', 1], ['Sophia', 1], ['Lucas', 1]] },
    { name: 'Giveaway draw', entries: [['Ticket 101', 1], ['Ticket 102', 1], ['Ticket 103', 1], ['Ticket 104', 1], ['Ticket 105', 1], ['Ticket 106', 1]] },
    { name: "Who's on duty today", entries: ['Board', 'Floor', 'Windows', 'Plants', 'Bins', 'Door monitor'].map(function (n) { return [n, 1]; }) },
    { name: 'What\u2019s for dinner', entries: [['Tacos', 1], ['Sushi', 1], ['Burgers', 1], ['Pasta', 1], ['Noodles', 2], ['Salad', 1], ['Pizza night', 2]] }
  ];
  var DEFAULTS = PRESETS[0].entries;

  function cleanText(t) { return (t || '').replace(/^\s+|\s+$/g, ''); }
  function clampWeight(w) {
    w = parseFloat(w);
    if (!isFinite(w) || w <= 0) return 1;
    return Math.min(99, Math.max(0.1, Math.round(w * 10) / 10));
  }
  var nextId = 1;
  function mkEntry(name, weight) {
    return { id: nextId++, name: cleanText(name).slice(0, NAME_MAX), weight: clampWeight(weight) };
  }
  function totalWeight(entries) { return entries.reduce(function (s, e) { return s + e.weight; }, 0); }

  // Sector layout in degrees, clockwise from the top, sized by weight.
  function sectorSpans(entries) {
    var total = totalWeight(entries) || 1;
    var spans = [], acc = 0;
    for (var i = 0; i < entries.length; i++) {
      var sweep = (entries[i].weight / total) * 360;
      spans.push({ start: acc, sweep: sweep });
      acc += sweep;
    }
    return spans;
  }
  function winnerIndex(rotation, entries) {
    if (!entries.length) return -1;
    var rel = ((-rotation) % 360 + 360) % 360;
    var spans = sectorSpans(entries);
    for (var i = 0; i < spans.length; i++) {
      if (rel >= spans[i].start && rel < spans[i].start + spans[i].sweep) return i;
    }
    return spans.length - 1;
  }
  // Pick the winner by weight, then aim the pointer strictly inside that sector.
  // The margin is a fraction of the sector itself, so even a hair-thin slice
  // (weight 0.1 against several 99s) keeps a positive-width landing interval
  // inside the chosen sector — the landed winner always equals the picked one.
  function planSpin(currentRotation, entries, rnd) {
    var total = totalWeight(entries);
    var pick = rnd() * total, target = 0, acc = 0;
    for (var i = 0; i < entries.length; i++) { acc += entries[i].weight; if (pick < acc) { target = i; break; } }
    var span = sectorSpans(entries)[target];
    var margin = Math.min(span.sweep * 0.22, 12);
    var relTarget = span.start + margin + rnd() * (span.sweep - margin * 2);
    var targetMod = ((360 - relTarget) % 360 + 360) % 360;
    var curMod = ((currentRotation % 360) + 360) % 360;
    var delta = ((targetMod - curMod) % 360 + 360) % 360;
    return { target: target, finalRotation: currentRotation + 360 * 5 + delta };
  }

  /* ----- share-link state: JSON -> base64url in the URL hash ----- */
  function encodeState(state) {
    var json = JSON.stringify(state);
    var b64 = btoa(unescape(encodeURIComponent(json)));
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decodeState(str) {
    try {
      var b64 = str.replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      var obj = JSON.parse(decodeURIComponent(escape(atob(b64))));
      if (!obj || !Array.isArray(obj.e) || obj.e.length < MIN || obj.e.length > MAX) return null;
      var entries = obj.e.map(function (p) { return mkEntry(p[0], p[1]); }).filter(function (e) { return e.name; });
      if (entries.length < MIN) return null;
      var out = [];
      if (Array.isArray(obj.o)) {
        obj.o.forEach(function (i) {
          if (typeof i === 'number' && i >= 0 && i < entries.length && out.indexOf(i) === -1) out.push(i);
        });
        if (out.length >= entries.length) out = []; // a round always leaves someone standing
      }
      return { entries: entries, elim: !!obj.x, sound: obj.s !== 0, out: out };
    } catch (e) { return null; }
  }
  function stateFromHash(hash) {
    var m = /[#&]w=([A-Za-z0-9_-]+)/.exec(hash || '');
    return m ? decodeState(m[1]) : null;
  }

  /* ----- paid extras: code check (placeholder) + on/off flag ----- */
  function extrasOn() {
    try { return window.localStorage.getItem(EXTRAS_KEY) === '1'; } catch (e) { return false; }
  }
  function verifyExtrasCode(code) {
    return !!code && cleanText(code).toUpperCase() === EXTRAS_CFG.code.toUpperCase();
  }
  function setExtrasOn() {
    try { window.localStorage.setItem(EXTRAS_KEY, '1'); } catch (e) { /* ignore */ }
  }

  window.SpinWheel = {
    sectorSpans: sectorSpans, winnerIndex: winnerIndex, planSpin: planSpin,
    encodeState: encodeState, decodeState: decodeState, stateFromHash: stateFromHash,
    totalWeight: totalWeight, clampWeight: clampWeight, PRESETS: PRESETS, MIN: MIN, MAX: MAX,
    extrasOn: extrasOn, verifyExtrasCode: verifyExtrasCode
  };

  /* ---------- drawing ---------- */
  function drawWheel(canvas, entries, rotationDeg) {
    var ctx = canvas.getContext('2d');
    var S = canvas.width, C = S / 2, R = C - 10;
    var n = entries.length;
    ctx.clearRect(0, 0, S, S);
    if (!n) return;
    var spans = sectorSpans(entries);
    var rot = (rotationDeg || 0) * Math.PI / 180;
    for (var i = 0; i < n; i++) {
      var a0 = -Math.PI / 2 + spans[i].start * Math.PI / 180 + rot;
      var a1 = a0 + spans[i].sweep * Math.PI / 180;
      ctx.beginPath();
      ctx.moveTo(C, C);
      ctx.arc(C, C, R, a0, a1);
      ctx.closePath();
      ctx.fillStyle = COLORS[i % COLORS.length];
      ctx.fill();
      ctx.strokeStyle = '#FAF6EF';
      ctx.lineWidth = 3;
      ctx.stroke();
      if (spans[i].sweep < 9) continue; // too thin to label
      var label = entries[i].name;
      if (label.length > 12) label = label.slice(0, 12);
      ctx.save();
      ctx.translate(C, C);
      ctx.rotate(a0 + (a1 - a0) / 2);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = LIGHT[COLORS[i % COLORS.length]] ? '#2B2622' : '#FFFDF8';
      var fs = spans[i].sweep > 40 ? 34 : spans[i].sweep > 22 ? 27 : 21;
      ctx.font = '600 ' + fs + "px -apple-system,'Segoe UI',Roboto,sans-serif";
      ctx.fillText(label, R - 24, 0);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(C, C, 56, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFDF8';
    ctx.fill();
    ctx.strokeStyle = 'rgba(43,38,34,0.10)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#B5442C';
    ctx.font = "800 25px -apple-system,'Segoe UI',Roboto,sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SPIN', C, C);
  }

  /* ---------- tiny WebAudio sounds (no files, no network) ---------- */
  var audioCtx = null;
  function beep(freq, dur, type, gain, when) {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      var t = audioCtx.currentTime + (when || 0);
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || 'square'; o.frequency.value = freq;
      g.gain.setValueAtTime(gain || 0.05, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t); o.stop(t + dur);
    } catch (e) { /* sound is a garnish, never a blocker */ }
  }
  function tick() { beep(1400, 0.03, 'square', 0.03); }
  function cheer() { [523, 659, 784, 1047].forEach(function (f, i) { beep(f, 0.22, 'triangle', 0.07, i * 0.09); }); }

  /* ---------- confetti ---------- */
  function burstConfetti(canvas) {
    var ctx = canvas.getContext('2d');
    var S = canvas.width, parts = [], i;
    for (i = 0; i < 90; i++) {
      parts.push({
        x: S / 2, y: S / 2, vx: (Math.random() - 0.5) * 17, vy: -Math.random() * 13 - 3,
        s: 6 + Math.random() * 8, c: COLORS[i % COLORS.length], r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3
      });
    }
    var frames = 0;
    (function step() {
      ctx.clearRect(0, 0, S, S);
      frames++;
      for (var j = 0; j < parts.length; j++) {
        var p = parts[j];
        p.x += p.vx; p.y += p.vy; p.vy += 0.35; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
        ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        ctx.restore();
      }
      if (frames < 70) requestAnimationFrame(step); else ctx.clearRect(0, 0, S, S);
    })();
  }

  /* ---------- page ---------- */
  function init() {
    var wheelCv = document.getElementById('wheel');
    if (!wheelCv) return;
    var confettiCv = document.getElementById('confetti');
    var rowsBox = document.getElementById('rows');
    var tip = document.getElementById('tip');
    var resultBox = document.getElementById('resultBox');
    var resultText = document.getElementById('resultText');
    var resultNote = document.getElementById('resultNote');
    var spinBtn = document.getElementById('spinBtn');
    var leftCount = document.getElementById('leftCount');
    var elimToggle = document.getElementById('elimToggle');
    var soundToggle = document.getElementById('soundToggle');
    var shareOut = document.getElementById('shareOut');
    var shareUrl = document.getElementById('shareUrl');
    var panel = document.querySelector('.panel');

    var entries = DEFAULTS.map(function (p) { return mkEntry(p[0], p[1]); });
    var elim = false, rotation = 0, spinning = false, lastResult = null;
    var elimOrder = []; // entry ids, in the order they were eliminated (undo = pop)
    var spinLocked = []; // panel controls disabled by the mid-spin lock
    var history = [];
    try { history = JSON.parse(window.localStorage.getItem(HISTORY_KEY) || '[]'); if (!Array.isArray(history)) history = []; } catch (e) { history = []; }

    // A shared link beats the saved list — the sender's wheel wins.
    var shared = stateFromHash(window.location.hash);
    if (shared) {
      entries = shared.entries; elim = shared.elim; soundToggle.checked = shared.sound;
      elimOrder = shared.out.map(function (i) { return entries[i].id; });
    } else {
      try {
        var saved = JSON.parse(window.localStorage.getItem(KEY) || 'null');
        if (saved && Array.isArray(saved.e) && saved.e.length >= MIN) {
          var loaded = saved.e.slice(0, MAX).map(function (p) { return mkEntry(p[0], p[1]); }).filter(function (e) { return e.name; });
          if (loaded.length >= MIN) {
            entries = loaded;
            elim = !!saved.x;
            if (saved.s === 0) soundToggle.checked = false;
            if (Array.isArray(saved.o)) {
              elimOrder = saved.o.filter(function (i) { return typeof i === 'number' && i >= 0 && i < entries.length; })
                .map(function (i) { return entries[i].id; });
              if (elimOrder.length >= entries.length) elimOrder = [];
            }
          }
        }
      } catch (e) { /* private mode etc. — defaults are fine */ }
    }
    if (!elim) elimOrder = []; // elimination off means nobody sits out, whatever a saved state says
    elimToggle.checked = elim;

    function activePairs() {
      var pairs = [];
      for (var i = 0; i < entries.length; i++) {
        if (elimOrder.indexOf(entries[i].id) === -1) pairs.push({ entry: entries[i], rosterIdx: i });
      }
      return pairs;
    }
    function activeEntries() { return activePairs().map(function (p) { return p.entry; }); }
    // The one entry left when an elimination round completes, else null.
    function roundWinner() {
      if (!elim) return null;
      var pairs = activePairs();
      return pairs.length === 1 ? pairs[0].entry.name : null;
    }
    function outIndices() {
      return elimOrder.map(function (id) {
        for (var i = 0; i < entries.length; i++) if (entries[i].id === id) return i;
        return -1;
      }).filter(function (i) { return i >= 0; });
    }

    function persist() {
      try {
        window.localStorage.setItem(KEY, JSON.stringify({
          e: entries.map(function (e) { return [e.name, e.weight]; }),
          o: outIndices(),
          x: elim ? 1 : 0, s: soundToggle.checked ? 1 : 0
        }));
      } catch (e) { /* ignore */ }
    }
    function persistHistory() {
      try { window.localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-500))); } catch (e) { /* ignore */ }
    }
    function currentState() {
      var st = { v: 1, e: entries.map(function (e) { return [e.name, e.weight]; }), x: elim ? 1 : 0, s: soundToggle.checked ? 1 : 0 };
      var o = outIndices();
      if (o.length) st.o = o;
      return st;
    }

    function render() {
      var standing = roundWinner();
      drawWheel(wheelCv, activeEntries(), rotation);
      rowsBox.innerHTML = '';
      var total = totalWeight(activeEntries()) || 1;
      entries.forEach(function (entry, idx) {
        var isOut = elimOrder.indexOf(entry.id) !== -1;
        var row = document.createElement('div');
        row.className = 'opt-row' + (isOut ? ' out' : '');
        var dot = document.createElement('span');
        dot.className = 'dot'; dot.style.background = COLORS[idx % COLORS.length];
        var inp = document.createElement('input');
        inp.className = 'opt-input'; inp.type = 'text'; inp.maxLength = NAME_MAX; inp.value = entry.name;
        inp.setAttribute('aria-label', 'Entry name');
        inp.disabled = spinning || isOut;
        inp.addEventListener('change', function () {
          var t = cleanText(inp.value);
          if (t) { entries[idx].name = t; persist(); render(); }
          else { inp.value = entry.name; tip.textContent = 'An entry can\u2019t be blank.'; }
        });
        var wWrap = document.createElement('span');
        wWrap.className = 'w-wrap';
        var lab = document.createElement('label'); lab.textContent = 'Weight';
        var range = document.createElement('input');
        range.className = 'w-range'; range.type = 'range'; range.min = '1'; range.max = '10'; range.step = '1'; range.value = String(Math.min(10, Math.max(1, Math.round(entry.weight))));
        range.setAttribute('aria-label', 'Weight slider');
        range.disabled = spinning || isOut;
        var num = document.createElement('input');
        num.className = 'w-num'; num.type = 'number'; num.min = '0.1'; num.max = '99'; num.step = '0.5'; num.value = String(entry.weight);
        num.setAttribute('aria-label', 'Weight value');
        num.disabled = spinning || isOut;
        function setWeight(w) { entries[idx].weight = clampWeight(w); persist(); render(); }
        range.addEventListener('input', function () { setWeight(range.value); });
        num.addEventListener('change', function () { setWeight(num.value); });
        wWrap.appendChild(lab); wWrap.appendChild(range); wWrap.appendChild(num);
        var pct = document.createElement('span');
        pct.className = 'pct';
        pct.textContent = isOut ? 'out' : Math.round((entry.weight / total) * 100) + '%';
        var rm = document.createElement('button');
        rm.type = 'button'; rm.className = 'opt-rm'; rm.textContent = '\u00D7'; rm.title = 'Remove';
        rm.disabled = spinning;
        rm.addEventListener('click', function () {
          // The floor is on entries still on the wheel, not the roster size:
          // removing an active entry must never leave fewer than MIN standing
          // (an already-eliminated entry can always go — it changes nothing).
          if (!isOut && activePairs().length <= MIN) { tip.textContent = 'Keep at least 2 entries — a one-slice wheel is just a plate.'; return; }
          var removedId = entries[idx].id;
          entries.splice(idx, 1);
          elimOrder = elimOrder.filter(function (id) { return id !== removedId; });
          lastResult = null; persist(); render();
        });
        row.appendChild(dot); row.appendChild(inp); row.appendChild(wWrap); row.appendChild(pct); row.appendChild(rm);
        rowsBox.appendChild(row);
      });
      spinBtn.disabled = spinning || activeEntries().length < MIN || !!standing;
      spinBtn.textContent = standing ? 'DONE' : 'SPIN';
      // Status line is built from DOM nodes + textContent only: entry names are
      // user/share-link data and must never reach an HTML sink.
      leftCount.textContent = '';
      if (standing) {
        leftCount.appendChild(document.createTextNode('Last one standing: '));
        var strong = document.createElement('strong');
        strong.textContent = standing;
        leftCount.appendChild(strong);
      } else if (elim) {
        var strong2 = document.createElement('strong');
        strong2.textContent = String(activeEntries().length);
        leftCount.appendChild(strong2);
        leftCount.appendChild(document.createTextNode(' still on the wheel'));
      }
      // Lock every draw-affecting control while the wheel is turning; the spin
      // itself runs on a frozen snapshot (see spinOnce), so nothing can move mid-draw.
      // Only elements this lock disabled are re-enabled afterwards, so controls
      // that are disabled for other reasons (an eliminated entry's inputs) stay so.
      if (panel && spinning) {
        var ctrls = panel.querySelectorAll('input, button, textarea, select');
        for (var c = 0; c < ctrls.length; c++) {
          if (!ctrls[c].disabled) { ctrls[c].disabled = true; spinLocked.push(ctrls[c]); }
        }
      } else if (!spinning && spinLocked.length) {
        spinLocked.forEach(function (el) { el.disabled = false; });
        spinLocked = [];
      }
      var undoBtn = document.getElementById('undoElimBtn');
      var restartBtn = document.getElementById('restartRoundBtn');
      if (undoBtn) undoBtn.disabled = spinning || !elimOrder.length;
      if (restartBtn) restartBtn.disabled = spinning || !elimOrder.length;
      var elimActions = document.getElementById('elimActions');
      if (elimActions) elimActions.className = elim ? 'actions' : 'actions hide';
      var importLock = document.getElementById('importLock');
      if (importLock) importLock.textContent = extrasOn() ? '' : 'Part of Extras — see the Extras section below.';
      var histInfo = document.getElementById('historyInfo');
      if (histInfo) histInfo.textContent = history.length
        ? history.length + (history.length === 1 ? ' draw' : ' draws') + ' recorded on this browser.'
        : 'No draws recorded yet. Every spin is written down here.';
      renderExtras();
    }

    function renderExtras() {
      var status = document.getElementById('extrasStatus');
      if (!status) return;
      var on = extrasOn();
      status.textContent = on
        ? 'Extras are on for this browser: bulk import and history export are included.'
        : 'Bulk import and CSV export of your draw history are the paid extras. Already have a code? Enter it here to turn them on.';
      var row = document.getElementById('extrasRow');
      if (row) row.className = on ? 'add-row hide' : 'add-row';
      var buyWrap = document.getElementById('extrasBuyWrap');
      if (buyWrap) {
        if (!on && EXTRAS_CFG.buyUrl) {
          buyWrap.className = 'sec-d';
          document.getElementById('extrasBuy').href = EXTRAS_CFG.buyUrl;
        } else buyWrap.className = 'sec-d hide';
      }
    }

    var presetBox = document.getElementById('presets');
    PRESETS.forEach(function (preset) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'preset'; b.textContent = preset.name;
      b.addEventListener('click', function () {
        if (spinning) return;
        entries = preset.entries.map(function (p) { return mkEntry(p[0], p[1]); });
        elimOrder = []; lastResult = null;
        resultBox.className = 'result hide';
        persist(); render();
      });
      presetBox.appendChild(b);
    });

    document.getElementById('addBtn').addEventListener('click', function () {
      if (spinning) return;
      var inp = document.getElementById('newOpt');
      var t = cleanText(inp.value);
      if (!t) { tip.textContent = 'Type an entry first, then hit Add.'; return; }
      if (entries.length >= MAX) { tip.textContent = 'That\u2019s ' + MAX + ' already — the wheel is full.'; return; }
      entries.push(mkEntry(t, 1));
      inp.value = ''; tip.textContent = '';
      persist(); render();
    });
    document.getElementById('newOpt').addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') document.getElementById('addBtn').click();
    });

    // Bulk import (paid extra): one entry per line, optional weight after a "|".
    function importList(text) {
      if (!extrasOn()) return null;
      var added = 0, skipped = 0;
      String(text || '').split(/\r?\n/).forEach(function (line) {
        var t = cleanText(line);
        if (!t) return;
        var name = t, weight = 1;
        var bar = t.lastIndexOf('|');
        if (bar > 0) {
          var w = parseFloat(t.slice(bar + 1));
          if (isFinite(w)) { name = cleanText(t.slice(0, bar)); weight = w; }
        }
        name = stripCsvGuard(name); // undo the csvCell export guard, same rule both ways
        if (!name || entries.length >= MAX) { skipped++; return; }
        entries.push(mkEntry(name, weight)); added++;
      });
      if (added) { lastResult = null; persist(); render(); }
      return { added: added, skipped: skipped };
    }
    document.getElementById('importBtn').addEventListener('click', function () {
      if (spinning) return;
      if (!extrasOn()) {
        tip.textContent = 'Bulk import is one of the Extras — turn them on below first.';
        var sec = document.getElementById('extrasSec');
        if (sec && sec.scrollIntoView) sec.scrollIntoView();
        return;
      }
      var box = document.getElementById('importText');
      var res = importList(box.value);
      if (!res || (!res.added && !res.skipped)) { tip.textContent = 'Paste at least one entry per line first.'; return; }
      tip.textContent = 'Added ' + res.added + (res.added === 1 ? ' entry' : ' entries') +
        (res.skipped ? ' — ' + res.skipped + ' skipped (blank, or past the ' + MAX + '-entry limit).' : '.');
      if (res.added) box.value = '';
    });

    elimToggle.addEventListener('change', function () {
      if (spinning) return;
      elim = elimToggle.checked;
      // Turning elimination off ends the round: everyone goes back on the
      // wheel, otherwise the already-eliminated would stay excluded forever
      // (activePairs() filters on elimOrder regardless of the mode flag).
      if (!elim) elimOrder = [];
      persist(); render();
    });
    soundToggle.addEventListener('change', persist);
    document.getElementById('resetBtn').addEventListener('click', function () {
      if (spinning) return;
      entries = DEFAULTS.map(function (p) { return mkEntry(p[0], p[1]); });
      elimOrder = []; lastResult = null; resultBox.className = 'result hide';
      persist(); render();
    });
    function undoElim() {
      if (spinning || !elimOrder.length) return;
      elimOrder.pop(); persist(); render();
    }
    function restartRound() {
      if (spinning || !elimOrder.length) return;
      elimOrder = []; persist(); render();
    }
    document.getElementById('undoElimBtn').addEventListener('click', undoElim);
    document.getElementById('restartRoundBtn').addEventListener('click', restartRound);

    /* ----- draw history + CSV export (export is a paid extra) ----- */
    function csvCell(v) {
      v = String(v == null ? '' : v);
      // Spreadsheet formula injection: a cell whose first character is =, +, -
      // or @ (optionally after a tab/CR) is executed as a formula by Excel and
      // Sheets, and entry names are user/share-link data. Prefix a single quote
      // so the value is stored as plain text; stripCsvGuard() on the import side
      // removes exactly this guard again, so an export -> import round-trip
      // restores the original name.
      if (/^[\t\r]*[=+\-@]/.test(v)) v = "'" + v;
      return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    }
    // Inverse of the csvCell guard: a leading ' that csvCell added (i.e. one
    // directly followed by =, +, -, @, tab or CR) is stripped; a name that
    // genuinely starts with an apostrophe ("'Tis") is left untouched.
    function stripCsvGuard(v) {
      if (v.length > 1 && v.charAt(0) === "'" && /[=+\-@\t\r]/.test(v.charAt(1))) return v.slice(1);
      return v;
    }
    function historyCsv() {
      var lines = ['time,mode,winner'];
      history.forEach(function (h) { lines.push([csvCell(h.t), csvCell(h.m), csvCell(h.w)].join(',')); });
      return lines.join('\n') + '\n';
    }
    document.getElementById('exportBtn').addEventListener('click', function () {
      if (!extrasOn()) {
        tip.textContent = 'History export is one of the Extras — turn them on below first.';
        var sec = document.getElementById('extrasSec');
        if (sec && sec.scrollIntoView) sec.scrollIntoView();
        return;
      }
      if (!history.length) { tip.textContent = 'No draws to export yet.'; return; }
      var blob = new Blob([historyCsv()], { type: 'text/csv' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'wheel-draw-history.csv';
      document.body.appendChild(a); a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      tip.textContent = 'History downloaded as a CSV file.';
    });
    document.getElementById('clearHistoryBtn').addEventListener('click', function () {
      history = []; persistHistory(); render();
      tip.textContent = 'Draw history cleared.';
    });
    document.getElementById('extrasBtn').addEventListener('click', function () {
      var code = document.getElementById('extrasCode').value;
      if (verifyExtrasCode(code)) {
        setExtrasOn(); render();
        tip.textContent = 'Extras are on. Bulk import and history export are ready above.';
      } else {
        tip.textContent = 'That code doesn\u2019t match. Check it and try again.';
      }
    });

    function buildShareUrl() {
      return window.location.href.split('#')[0] + '#w=' + encodeState(currentState());
    }
    document.getElementById('shareBtn').addEventListener('click', function () {
      if (spinning) return;
      shareUrl.value = buildShareUrl();
      shareOut.className = 'share-out show';
      copyShare();
    });
    document.getElementById('copyBtn').addEventListener('click', copyShare);
    function copyShare() {
      shareUrl.select();
      function done() { tip.textContent = 'Link copied. Send it anywhere — it opens this exact wheel.'; }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(shareUrl.value).then(done, function () {
          try { document.execCommand('copy'); } catch (e) { /* field stays selected for manual copy */ }
          tip.textContent = 'Link is in the box — copy it and send it anywhere.';
        });
      } else {
        try { document.execCommand('copy'); done(); } catch (e) { tip.textContent = 'Link is in the box — copy it and send it anywhere.'; }
      }
    }

    function enterLive() {
      document.body.classList.add('live');
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(function () { /* class alone is fine */ });
      }
      render();
    }
    function exitLive() {
      document.body.classList.remove('live');
      if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
      render();
    }
    document.getElementById('liveBtn').addEventListener('click', enterLive);
    document.getElementById('liveExitBtn').addEventListener('click', exitLive);
    document.getElementById('liveRestartBtn').addEventListener('click', restartRound);
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && document.body.classList.contains('live')) exitLive();
    });
    // The browser can leave fullscreen without our key handler ever seeing it
    // (Esc is intercepted, or the user exits from browser UI) — stay in sync.
    document.addEventListener('fullscreenchange', function () {
      if (!document.fullscreenElement && document.body.classList.contains('live')) {
        document.body.classList.remove('live');
        render();
      }
    });

    function spinOnce(fast) {
      return new Promise(function (resolve) {
        var pairs = activePairs();
        if (spinning || pairs.length < MIN || roundWinner()) { resolve(null); return; }
        spinning = true;
        resultBox.className = 'result hide';
        render();
        // Freeze the draw: names, weights and sector layout are snapshotted now,
        // and every draw-affecting control is locked until the wheel stops.
        var drawEntries = pairs.map(function (p) { return { name: p.entry.name, weight: p.entry.weight }; });
        var plan = planSpin(rotation, drawEntries, Math.random);
        var start = rotation, deltaTotal = plan.finalRotation - rotation;
        var dur = fast ? 60 : 4200, t0 = null, lastIdx = winnerIndex(rotation, drawEntries);
        function frame(ts) {
          if (!t0) t0 = ts;
          var t = Math.min(1, (ts - t0) / dur);
          var ease = 1 - Math.pow(1 - t, 4);
          rotation = start + deltaTotal * ease;
          drawWheel(wheelCv, drawEntries, rotation);
          var idxNow = winnerIndex(rotation, drawEntries);
          if (idxNow !== lastIdx) { lastIdx = idxNow; if (soundToggle.checked && !fast) tick(); }
          if (t < 1) { requestAnimationFrame(frame); return; }
          rotation = plan.finalRotation;
          spinning = false;
          var idx = winnerIndex(rotation, drawEntries);
          lastResult = drawEntries[idx].name;
          resultText.textContent = lastResult;
          resultNote.textContent = elim ? 'Off the wheel it goes. Spin again for the next one.' : 'No take-backs. Well — one more spin never hurt anyone.';
          resultBox.className = 'result';
          if (soundToggle.checked) cheer();
          burstConfetti(confettiCv);
          if (elim) {
            elimOrder.push(pairs[idx].entry.id);
            persist();
            var standing = roundWinner();
            if (standing) resultNote.textContent = 'And that leaves one name standing: ' + standing + '.';
          }
          history.push({ t: new Date().toISOString(), m: elim ? 'elimination' : 'pick', w: lastResult });
          persistHistory();
          render();
          resolve(lastResult);
        }
        requestAnimationFrame(frame);
      });
    }
    spinBtn.addEventListener('click', function () { spinOnce(false); });

    // No test hooks are exposed in production: an earlier build published a
    // window.SpinWheel.app object whose setEntries/setElim could rewrite the
    // roster and mode mid-spin while settlement read the live state. The draw
    // can now only be changed through the panel, which the spin lock disables
    // for the whole animation. Headless tests drive the real UI instead.

    render();
  }
  if (typeof document !== 'undefined' && document.getElementById) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
})();
