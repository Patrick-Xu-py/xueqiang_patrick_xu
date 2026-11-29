(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var fmt = function (v, d) { return v.toFixed(d == null ? 1 : d); };
  var signed = function (v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1); };
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  // one shared helper for "Play" buttons: steps through states, can be stopped
  function player(btn, count, go, ms) {
    var timer = null;
    function stop() { clearTimeout(timer); timer = null; btn.textContent = '▶ Play'; }
    function tick(i) {
      go(i);
      if (i >= count - 1) { stop(); return; }
      timer = setTimeout(function () { tick(i + 1); }, ms);
    }
    btn.addEventListener('click', function () {
      if (timer) { stop(); return; }
      btn.textContent = '■ Stop';
      tick(0);
    });
    return { stop: stop };
  }

  /* ---------- copy BibTeX ---------- */
  (function () {
    var btn = $('#copy-bib');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var text = $('#bibtex').textContent;
      var done = function (msg) { btn.textContent = msg; setTimeout(function () { btn.textContent = 'Copy BibTeX'; }, 1800); };
      try {
        navigator.clipboard.writeText(text).then(function () { done('Copied'); }, function () { done('Select the text to copy'); });
      } catch (e) { done('Select the text to copy'); }
    });
  })();

  /* ---------- rounds toggle ---------- */
  (function () {
    var root = $('#rounds');
    if (!root) return;
    var table = $('table', root);
    var buttons = $$('button[data-round]', root);
    var rows = $$('tbody tr', table);
    function setRound(n) {
      table.setAttribute('data-round', n);
      buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-round') === n)); });
      rows.forEach(function (tr) {
        $$('.seg', tr).forEach(function (seg, i) {
          var on = i < n;
          seg.style.width = on ? seg.getAttribute('data-w') + '%' : '0%';
          seg.classList.toggle('off', !on);
        });
        var cum = $('.gainval', tr).getAttribute('data-cum').split(',');
        $('.gainval', tr).textContent = n === 0 ? '–' : signed(+cum[n]);
      });
    }
    var p = player($('.play', root), 4, setRound, 1100);
    buttons.forEach(function (b) {
      b.addEventListener('click', function () { p.stop(); setRound(+b.getAttribute('data-round')); });
    });
    setRound(3);
  })();

  /* ---------- one round, step by step ---------- */
  (function () {
    var root = $('#stepper');
    if (!root) return;
    var stage = $('.stage', root);
    var N = 240, COLS = 24, ROWS = 10, KEEP = 40, SEL = 8;
    var seed = 7;
    var rnd = function () { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

    // which dots survive the filters, and their (illustrative) divergence rank
    var idx = []; for (var i = 0; i < N; i++) idx.push(i);
    for (i = N - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
    var rank = {}; idx.slice(0, KEEP).forEach(function (d, r) { rank[d] = r; });
    // illustrative reward pattern for the first 64 dots (one GRPO step)
    var reward = []; for (i = 0; i < 64; i++) reward.push(rnd() < 0.42 ? 0.35 + 0.65 * rnd() : 0);

    var dots = [];
    for (i = 0; i < N; i++) {
      var d = el('i', 'sdot');
      d.style.transitionDelay = ((i % COLS) * 9) + 'ms';
      stage.appendChild(d); dots.push(d);
    }
    var steps = [
      { name: 'Train synthesizer', title: 'Train the synthesizer with a label-free reward',
        body: 'Each GRPO step samples 8 groups of 8 problem–hint pairs. The frozen model answers each problem 10 times without the hint and 10 times with it. A pair that fails a gate earns zero. The others earn the divergence their hint induces. This runs for 30 steps.',
        count: 'One GRPO step: 64 pairs \u00B7 filled = earns reward \u00B7 hollow = fails a gate, earns zero' },
      { name: 'Sample', title: 'Sample from the trained synthesizer',
        body: 'The trained synthesizer always receives the same instruction, so all variety comes from sampling. We draw about 48,000 generations.',
        count: '≈ 48,000 generations · each dot stands for about 200' },
      { name: 'Filter', title: 'De-duplicate and filter into a bank',
        body: 'Malformed outputs and semantic or lexical near-duplicates are removed. The consensus gates are not applied here: they shaped what the synthesizer learned to write, and that is their only role.',
        count: '≈ 8,000 problem–hint pairs in the bank' },
      { name: 'Select', title: 'Rank by early divergence and keep the lowest 20%',
        body: 'For each pair, the frozen model scores the first 512 tokens of 4 student responses with and without the hint. We keep the pairs where the hinted teacher stays closest to the student.',
        count: '≈ 1,600 pairs selected for distillation' },
      { name: 'Distill', title: 'Distill on the selected problems',
        body: 'The student samples 8 responses per problem from the problem alone. The frozen teacher reads the hint and supplies a next-token target at every position of those responses. This runs for 200 optimizer steps.',
        count: '200 OPSD steps · 8 student rollouts per problem' },
      { name: 'Next round', title: 'The distilled student starts the next round',
        body: 'The checkpoint with the best AMC23 accuracy becomes the new frozen model. It initializes the next synthesizer and computes the next round’s rewards, selection scores, and distillation targets.',
        count: 'Round 2 begins from the new θ₀' }
    ];
    // [chip, label] for the left and right model nodes at each step
    var nodes = [
      [['G\u03C6', 'synthesizer, in training'], null],
      [['G\u03C6', 'trained synthesizer'], null],
      [['G\u03C6', 'trained synthesizer'], null],
      [['\u03B8\u2080', 'frozen model scores each pair'], null],
      [['\u03B8\u2080 + c', 'teacher: frozen, reads the hint'], ['\u03B8', 'student: problem only']],
      [null, ['\u03B8\u2080', 'new frozen model']]
    ];
    var left = $('.n-left', stage), right = $('.n-right', stage);
    var ctl = $('.steps', root);
    var playBtn = $('.play', root);
    var buttons = steps.map(function (s, k) {
      var b = el('button', null, (k + 1) + '  ' + s.name);
      b.type = 'button';
      b.addEventListener('click', function () { p.stop(); go(k); });
      ctl.insertBefore(b, playBtn);
      return b;
    });
    var gx = function (c) { return 22 + c * (56 / (COLS - 1)); };
    var gy = function (r) { return 12 + r * (76 / (ROWS - 1)); };

    function place(dot, x, y, o, cls) {
      dot.style.left = x + '%'; dot.style.top = y + '%'; dot.style.opacity = o;
      dot.className = 'sdot' + (cls ? ' ' + cls : '');
    }
    function go(k) {
      stage.setAttribute('data-step', k);
      buttons.forEach(function (b, n) { b.setAttribute('aria-pressed', String(n === k)); });
      $('.step-title', root).textContent = steps[k].title;
      $('.step-body', root).textContent = steps[k].body;
      $('.step-count', root).textContent = steps[k].count;
      var nl = nodes[k][0], nr = nodes[k][1];
      left.style.opacity = nl ? 1 : 0; right.style.opacity = nr ? 1 : 0;
      if (nl) { $('b', left).textContent = nl[0]; $('span', left).textContent = nl[1]; }
      if (nr) { $('b', right).textContent = nr[0]; $('span', right).textContent = nr[1]; }
      left.classList.toggle('on', k === 4);
      right.classList.toggle('on', k >= 4);
      right.classList.toggle('moved', k === 5);
      dots.forEach(function (dot, n) {
        var c = n % COLS, r = Math.floor(n / COLS), kept = rank[n] != null, sel = kept && rank[n] < SEL;
        if (k === 0) {
          if (n < 64) {
            var g = Math.floor(n / 8), m = n % 8;
            place(dot, 26 + g * (48 / 7), 12 + m * (76 / 7), reward[n] ? reward[n] : 1, reward[n] ? 'rw' : 'zero');
          } else place(dot, 10, 50, 0);
        } else if (k === 1) {
          place(dot, gx(c), gy(r), 1);
        } else if (k === 2) {
          place(dot, gx(c), gy(r), kept ? 1 : 0.12);
        } else if (k === 3) {
          if (kept) place(dot, 22 + rank[n] * (56 / (KEEP - 1)), rank[n] % 2 ? 57 : 43, 1, sel ? 'sel' : '');
          else place(dot, gx(c), gy(r), 0);
        } else if (k === 4) {
          if (sel) place(dot, 44 + (rank[n] % 4) * 4, rank[n] < 4 ? 36 : 64, 1, 'sel');
          else if (kept) place(dot, 22 + rank[n] * (56 / (KEEP - 1)), rank[n] % 2 ? 57 : 43, 0);
          else place(dot, gx(c), gy(r), 0);
        } else {
          if (sel) place(dot, 44 + (rank[n] % 4) * 4, rank[n] < 4 ? 36 : 64, 0, 'sel'); else place(dot, gx(c), gy(r), 0);
        }
      });
    }
    var p = player(playBtn, steps.length, go, 2400);
    go(0);
  })();

  /* ---------- token-level divergence (schematic) ---------- */
  (function () {
    var root = $('#kl');
    if (!root) return;
    // near-agreement token: both models put most mass on the same word
    function same(w, ps, pt, alt) {
      return { w: w, c: [w, alt, 'other'], S: [ps, (1 - ps) * 0.7, (1 - ps) * 0.3], T: [pt, (1 - pt) * 0.7, (1 - pt) * 0.3] };
    }
    var toks = [
      same('The', 0.62, 0.60, 'To'), same('chance', 0.48, 0.50, 'probability'), same('the', 0.85, 0.85, 'that'),
      same('first', 0.90, 0.93, 'second'), same('ball', 0.80, 0.78, 'draw'), same('is', 0.92, 0.92, 'comes'),
      same('red', 0.95, 0.96, 'blue'), same('is', 0.93, 0.93, 'equals'), same('3/5', 0.94, 0.96, '3/10'),
      same('.', 0.90, 0.86, ','),
      { w: 'The', c: ['The', 'Given', 'Then', 'other'], S: [0.55, 0.15, 0.20, 0.10], T: [0.42, 0.33, 0.17, 0.08] },
      same('chance', 0.50, 0.50, 'probability'), same('the', 0.84, 0.84, 'that'), same('second', 0.88, 0.90, 'next'),
      { w: 'is', c: ['is', 'ball', 'given', 'other'], S: [0.60, 0.30, 0.05, 0.05], T: [0.50, 0.25, 0.20, 0.05] },
      same('red', 0.93, 0.94, 'blue'), same('is', 0.90, 0.88, 'becomes'),
      { w: '3/5', c: ['3/5', '2/4', '1/2', 'other'], S: [0.55, 0.35, 0.06, 0.04], T: [0.10, 0.82, 0.05, 0.03] },
      same('.', 0.88, 0.84, ','), same('So', 0.60, 0.60, 'Therefore'), same('P', 0.50, 0.52, 'the'), same('=', 0.90, 0.90, 'is'),
      { w: '9/25', c: ['9/25', '3/10', 'other'], S: [0.93, 0.03, 0.04], T: [0.70, 0.24, 0.06] }
    ];
    toks.forEach(function (t) {
      t.kl = t.T.reduce(function (a, p, i) { return a + p * Math.log(p / t.S[i]); }, 0);
    });
    var MAX = 0.5;
    var strip = $('.toks', root), slider = $('#kl-L', root), detail = $('.kl-detail', root);
    var current = 17;
    var buttons = toks.map(function (t, i) {
      var b = el('button', 'tok', t.w);
      b.type = 'button';
      var a = Math.min(1, t.kl / MAX);
      b.style.backgroundColor = 'rgba(90,70,145,' + (0.03 + 0.85 * a).toFixed(3) + ')';
      if (a > 0.5) b.style.color = '#fff';
      b.setAttribute('aria-label', 'Token ' + (i + 1) + ': ' + t.w + ', divergence ' + fmt(t.kl, 2) + ' nats');
      b.addEventListener('click', function () { show(i); });
      b.addEventListener('mouseenter', function () { show(i); });
      b.addEventListener('focus', function () { show(i); });
      strip.appendChild(b);
      return b;
    });
    function show(i) {
      current = i;
      var t = toks[i];
      buttons.forEach(function (b, n) { b.setAttribute('aria-pressed', String(n === i)); });
      var before = toks.slice(Math.max(0, i - 5), i).map(function (x) { return x.w; }).join(' ');
      $('.kl-pos', root).textContent = 'Position t = ' + (i + 1) + ', after “' + (i > 5 ? '… ' : '') + before + '”';
      $('.kl-val', root).textContent = fmt(t.kl, 2) + ' nats';
      var box = $('.cands', root);
      box.textContent = '';
      t.c.forEach(function (c, n) {
        var row = el('div', 'cand' + (c === t.w ? ' written' : ''));
        row.appendChild(el('span', 'cand-w', c));
        var bars = el('span', 'cand-bars');
        [['s', t.S[n]], ['t', t.T[n]]].forEach(function (pair) {
          var line = el('span', 'cand-line');
          var bar = el('i', 'cb ' + pair[0]); bar.style.width = (pair[1] * 100).toFixed(1) + '%';
          var track = el('span', 'cb-track'); track.appendChild(bar);
          line.appendChild(track); line.appendChild(el('span', 'cb-val', fmt(pair[1], 2)));
          bars.appendChild(line);
        });
        row.appendChild(bars);
        box.appendChild(row);
      });
    }
    function mean(n) { return toks.slice(0, n).reduce(function (a, t) { return a + t.kl; }, 0) / n; }
    function setL() {
      var L = +slider.value;
      buttons.forEach(function (b, n) { b.classList.toggle('in', n < L); });
      $('.kl-Lval', root).textContent = L;
      $('.kl-DL', root).textContent = fmt(mean(L), 3);
      $('.kl-D', root).textContent = fmt(mean(toks.length), 3);
    }
    slider.max = toks.length;
    slider.addEventListener('input', setL);
    show(current); setL();
  })();
})();
