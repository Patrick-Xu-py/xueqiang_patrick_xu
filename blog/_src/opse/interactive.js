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
        $('.gainval', tr).textContent = signed(+cum[n]);
      });
    }
    var p = player($('.play', root), 4, setRound, 1100);
    buttons.forEach(function (b) {
      b.addEventListener('click', function () { p.stop(); setRound(+b.getAttribute('data-round')); });
    });
    setRound(3);
  })();

  (function () {
    var link = $('.zoom-link');
    var dialog = $('#overview-dialog');
    if (!dialog || typeof dialog.showModal !== 'function') return;
    link.addEventListener('click', function (event) {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      dialog.showModal();
      $('.zoom-scroll', dialog).scrollTo(0, 0);
    });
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
