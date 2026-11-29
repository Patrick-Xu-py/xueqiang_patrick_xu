// Builds blog/opse/index.html from body.html, style.css and interactive.js.
// Math in body.html (\( ... \) and $$ ... $$) is pre-rendered with KaTeX, so the
// published page needs no math script. Run: cd blog/_src && npm install && node opse/build.js
const fs = require('fs');
const path = require('path');
const katex = require('katex');

const R = String.raw;
const k = (tex) => katex.renderToString(tex, { throwOnError: true });
const K = (tex) =>
  `<div class="eq">${katex.renderToString(tex, { throwOnError: true, displayMode: true })}</div>`;
const f1 = (v) => v.toFixed(1);
const signed = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);

/* ---------- data (all from the paper) ---------- */
const table1 = [
  { model: 'Qwen3-4B-Instruct-2507', short: 'Qwen3-4B', rows: [
    ['Base', true, 85.6, 61.4, 47.1, 28.9, 55.7],
    ['OPSD', false, 84.8, 62.4, 45.6, 29.5, 55.6],
    ['GRPO', false, 84.4, 61.7, 45.6, 29.1, 55.2],
    ['R-Zero', true, 84.7, 61.2, 46.3, 29.1, 55.3],
    ['G-Zero', true, 85.1, 62.6, 47.1, 29.2, 56.0],
    ['OPSE', true, 88.3, 64.8, 51.2, 31.6, 59.0],
  ]},
  { model: 'OLMo-3-7B-Instruct', short: 'OLMo-3-7B', rows: [
    ['Base', true, 80.5, 52.8, 37.8, 23.3, 48.6],
    ['OPSD', false, 80.5, 52.8, 38.3, 22.4, 48.5],
    ['GRPO', false, 80.9, 52.6, 38.6, 23.5, 48.9],
    ['R-Zero', true, 80.3, 51.5, 37.5, 22.3, 47.9],
    ['G-Zero', true, 80.3, 52.9, 39.2, 24.7, 49.3],
    ['OPSE', true, 82.1, 53.1, 40.9, 24.2, 50.1],
  ]},
  { model: 'Ministral-3-8B-Instruct-2512', short: 'Ministral-3-8B', rows: [
    ['Base', true, 71.9, 37.8, 28.1, 17.2, 38.7],
    ['OPSD', false, 62.2, 33.3, 27.4, 13.8, 34.2],
    ['GRPO', false, 72.0, 38.3, 27.8, 16.7, 38.7],
    ['R-Zero', true, 70.7, 37.2, 26.9, 15.7, 37.6],
    ['G-Zero', true, 70.8, 39.9, 29.2, 17.4, 39.3],
    ['OPSE', true, 71.4, 42.6, 31.3, 18.2, 40.9],
  ]},
];

const rounds = [
  ['AMC23', 85.6, 88.3, 89.5, 90.0],
  ['AIME24', 61.4, 64.8, 66.0, 66.6],
  ['AIME25', 47.1, 51.2, 56.2, 59.0],
  ['HMMT25', 28.9, 31.6, 33.6, 34.9],
  ['Average', 55.7, 59.0, 61.3, 62.6],
];

const BASE = 55.7;
const designGroups = [
  { title: 'Synthesizer reward', note: 'one component removed at a time', rows: [
    ['Full reward', 59.0, true],
    ['No consensus-preserving gate', 58.3],
    ['No consensus-strengthening gate', 58.2],
    ['No divergence term', 57.7],
    ['No synthesizer training', 57.6],
  ]},
  { title: 'Which 20% of the bank to distill on', note: 'ranked by hint-induced KL', rows: [
    ['Lowest KL, first 512 tokens', 59.0, true],
    ['Lowest KL, full responses', 59.6],
    ['Highest KL, full responses', 57.9],
    ['Random 20%', 56.7],
  ]},
  { title: 'What the teacher sees', note: 'same problems, different privileged context', rows: [
    ['Self-written hint', 59.0, true, 'peak'],
    ['Majority answer of 10 samples', 58.2, false, 'peak'],
    ['A full sampled solution', 53.5, false, 'at step 200'],
  ]},
];

/* ---------- chart A: gain over base, by method and model ---------- */
function chartGains() {
  const lo = -5, hi = 4, span = hi - lo;
  const pos = (v) => ((v - lo) / span) * 100;
  const ticks = [-4, -2, 0, 2, 4];
  const panels = table1.map((g) => {
    const base = g.rows[0][6];
    const rows = g.rows.slice(1).map((r) => {
      const d = Math.round((r[6] - base) * 10) / 10;
      const left = Math.min(pos(0), pos(d));
      const width = Math.abs(pos(d) - pos(0));
      const isO = r[0] === 'OPSE';
      const cls = `bar ${isO ? 'is-opse' : ''} ${d < 0 ? 'neg' : 'pos'}`;
      return `<div class="g-row${isO ? ' is-opse' : ''}" title="${r[0]} on ${g.short}: ${f1(r[6])}% (${signed(d)} pp vs. base ${f1(base)}%)">
        <span class="g-name">${r[0]}<span class="g-tag">${r[1] ? 'zero-data' : 'curated data'}</span></span>
        <span class="track" style="--zero:${pos(0).toFixed(2)}%">
          ${width > 0 ? `<span class="${cls}" style="left:${left.toFixed(2)}%;width:${width.toFixed(2)}%"></span>` : ''}
        </span>
        <span class="g-val">${signed(d)}</span>
      </div>`;
    }).join('\n');
    const axis = ticks.map((t) => `<span style="left:${pos(t).toFixed(2)}%">${t > 0 ? '+' + t : t === 0 ? '0' : '−' + Math.abs(t)}</span>`).join('');
    return `<div class="g-panel">
      <div class="g-head"><span class="g-model">${g.short}</span><span class="g-base">base ${f1(base)}%</span></div>
      ${rows}
      <div class="g-row g-axis" aria-hidden="true"><span></span><span class="axis">${axis}</span><span></span></div>
    </div>`;
  }).join('\n');
  return `<div class="gains" role="img" aria-label="Change in four-benchmark average accuracy relative to the base model, in percentage points, for five methods on three models. OPSE gains 3.3, 1.5 and 2.2 points; no baseline gains more than 0.7.">${panels}</div>`;
}

/* ---------- table 1 ---------- */
function fullTable() {
  const body = table1.map((g) => g.rows.map((r, i) => {
    const best = [2, 3, 4, 5, 6].map((c) => Math.max(...g.rows.map((x) => x[c])));
    const cells = [2, 3, 4, 5, 6].map((c, j) =>
      `<td class="num${r[c] === best[j] ? ' best' : ''}${c === 6 ? ' avg' : ''}">${f1(r[c])}</td>`).join('');
    return `<tr class="${r[0] === 'OPSE' ? 'is-opse' : ''}${i === 0 ? ' group-start' : ''}">
      ${i === 0 ? `<th scope="rowgroup" rowspan="${g.rows.length}" class="model">${g.model.replace(/-Instruct/, '-<wbr>Instruct')}</th>` : ''}
      <th scope="row">${r[0]}</th><td class="zd">${r[0] === 'Base' ? '' : r[1] ? 'yes' : 'no'}</td>${cells}</tr>`;
  }).join('\n')).join('\n');
  return `<div class="scroll"><table class="results">
    <thead><tr><th>Model</th><th>Method</th><th>Zero-data</th><th class="num">AMC23</th><th class="num">AIME24</th><th class="num">AIME25</th><th class="num">HMMT25</th><th class="num">Avg.</th></tr></thead>
    <tbody>${body}</tbody></table></div>`;
}

/* ---------- rounds table with stacked gain bars (interactive) ---------- */
function roundsTable() {
  const max = 12;
  const r1 = (x) => Math.round(x * 10) / 10;
  const body = rounds.map((r) => {
    const gains = [r[2] - r[1], r[3] - r[2], r[4] - r[3]].map(r1);
    const cum = [0, r1(r[2] - r[1]), r1(r[3] - r[1]), r1(r[4] - r[1])];
    const segs = gains.map((g, i) =>
      `<span class="seg r${i + 1}" data-w="${((g / max) * 100).toFixed(2)}" style="width:${((g / max) * 100).toFixed(2)}%" title="Round ${i + 1}: ${signed(g)} pp"></span>`).join('');
    return `<tr class="${r[0] === 'Average' ? 'is-avg' : ''}">
      <th scope="row">${r[0]}</th>
      <td class="num c0">${f1(r[1])}</td><td class="num c1">${f1(r[2])}</td><td class="num c2">${f1(r[3])}</td><td class="num c3">${f1(r[4])}</td>
      <td class="gaincell"><span class="stack">${segs}</span><span class="gainval" data-cum="${cum.join(',')}">${signed(cum[3])}</span></td></tr>`;
  }).join('\n');
  return `<div id="rounds">
    <div class="ctl" role="group" aria-label="Show results after">
      <button type="button" data-round="0" aria-pressed="false">Base</button>
      <button type="button" data-round="1" aria-pressed="false">Round 1</button>
      <button type="button" data-round="2" aria-pressed="false">Round 2</button>
      <button type="button" data-round="3" aria-pressed="true">Round 3</button>
      <button type="button" class="play">\u25B6 Play</button>
    </div>
    <div class="scroll"><table class="rounds" data-round="3">
    <thead><tr><th>Benchmark</th><th class="num c0">Base</th><th class="num c1">Round 1</th><th class="num c2">Round 2</th><th class="num c3">Round 3</th>
    <th class="gainhead">Gain over base, pp
      <span class="legend"><span><i class="sw r1"></i>round 1</span><span><i class="sw r2"></i>round 2</span><span><i class="sw r3"></i>round 3</span></span></th></tr></thead>
    <tbody>${body}</tbody></table></div></div>`;
}

/* ---------- design-choice dot plot ---------- */
function chartDesign() {
  const lo = 53, hi = 60, span = hi - lo;
  const pos = (v) => ((v - lo) / span) * 100;
  const ticks = [53, 54, 55, 56, 57, 58, 59, 60];
  const axis = (cls) => `<div class="d-row d-axis ${cls}" aria-hidden="true"><span></span><span class="axis">${ticks.map((t) => `<span style="left:${pos(t).toFixed(2)}%">${t}</span>`).join('')}</span><span></span></div>`;
  const groups = designGroups.map((g) => {
    const rows = g.rows.map((r) => {
      const [label, v, isO, when] = r;
      const left = Math.min(pos(BASE), pos(v));
      const width = Math.abs(pos(v) - pos(BASE));
      return `<div class="d-row${isO ? ' is-opse' : ''}" title="${label}: ${f1(v)}%${when ? ' (' + when + ')' : ''}, ${signed(Math.round((v - BASE) * 10) / 10)} pp vs. base">
        <span class="d-name">${label}${isO ? '<span class="d-tag">OPSE</span>' : ''}</span>
        <span class="track dots" style="--base:${pos(BASE).toFixed(2)}%">
          <span class="stem" style="left:${left.toFixed(2)}%;width:${width.toFixed(2)}%"></span>
          <span class="dot" style="left:${pos(v).toFixed(2)}%"></span>
        </span>
        <span class="d-val">${f1(v)}${when ? `<span class="d-when">${when}</span>` : ''}</span>
      </div>`;
    }).join('\n');
    return `<div class="d-group"><div class="d-head"><span class="d-title">${g.title}</span><span class="d-note">${g.note}</span></div>${rows}</div>`;
  }).join('\n');
  return `<div class="design" role="img" aria-label="Four-benchmark average accuracy on Qwen3-4B for reward ablations, selection rules and teacher contexts, against a base accuracy of 55.7 percent. Values are listed in the text.">
    <div class="d-row d-baselabel" aria-hidden="true"><span></span><span class="axis"><span style="left:${pos(BASE).toFixed(2)}%">base ${f1(BASE)}</span></span><span></span></div>
    ${groups}
    ${axis('bottom')}
    <div class="d-axis-title">Four-benchmark average accuracy on Qwen3-4B (%)</div>
  </div>`;
}

/* ---------- page ---------- */
const css = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8');
const js = fs.readFileSync(path.join(__dirname, 'interactive.js'), 'utf8');
const template = fs.readFileSync(path.join(__dirname, 'body.html'), 'utf8');
const headings = Array.from(template.matchAll(/^<h2 id="([\w-]+)">([^<]+)<\/h2>/gm));
const contents = '<ol>' + headings.map(([, id, title]) =>
  `<li><a href="#${id}">${title}</a></li>`).join('') + '</ol>';
const body = template
  .replaceAll('{{contents}}', contents)
  .replace(/\{\{chartGains\}\}/, chartGains())
  .replace(/\{\{fullTable\}\}/, fullTable())
  .replace(/\{\{roundsTable\}\}/, roundsTable())
  .replace(/\{\{chartDesign\}\}/, chartDesign())
  .replace(/\$\$([\s\S]+?)\$\$/g, (_, t) => K(t.trim()))
  .replace(/\\\(([\s\S]+?)\\\)/g, (_, t) => k(t.trim()));

const TITLE = 'Creating a capability asymmetry from zero data';
const DESC = 'OPSE trains a language model to write its own problems and its own hints, then distills the hinted copy of the model back into the model itself.';
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<!-- Generated by blog/_src/opse/build.js. Edit the sources there and rebuild. -->
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-0B5LHBSZYY"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-0B5LHBSZYY');
</script>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${TITLE} | Xueqiang (Patrick) Xu</title>
<meta name="author" content="Xueqiang Xu">
<meta name="description" content="${DESC}">
<meta property="og:type" content="article">
<meta property="og:title" content="${TITLE}">
<meta property="og:description" content="${DESC}">
<link rel="icon" href="../../favicon.ico?v=1">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,600;12..96,700&family=JetBrains+Mono:wght@400;500&family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;1,8..60,400&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../assets/katex/katex.min.css">
<style>
${css}
</style>
</head>
<body>
<nav class="sitenav" aria-label="Site"><a href="../../">Xueqiang (Patrick) Xu</a><span aria-hidden="true">/</span><a href="../">Blog</a></nav>
${body}
<script>
${js}
</script>
</body>
</html>
`;

const blog = path.join(__dirname, '..', '..');
fs.mkdirSync(path.join(blog, 'opse'), { recursive: true });
fs.writeFileSync(path.join(blog, 'opse', 'index.html'), html);

// Shared KaTeX stylesheet and fonts for all posts, copied from the installed package.
const kd = path.join(path.dirname(require.resolve('katex/package.json')), 'dist');
const ka = path.join(blog, 'assets', 'katex');
fs.mkdirSync(path.join(ka, 'fonts'), { recursive: true });
// keep only woff2 sources so the page never asks for files the repo does not ship
const kcss = fs.readFileSync(path.join(kd, 'katex.min.css'), 'utf8')
  .replace(/,url\(fonts\/[^)]+\.woff\) format\("woff"\)/g, '')
  .replace(/,url\(fonts\/[^)]+\.ttf\) format\("truetype"\)/g, '');
fs.writeFileSync(path.join(ka, 'katex.min.css'), kcss);
for (const f of fs.readdirSync(path.join(kd, 'fonts'))) {
  if (f.endsWith('.woff2')) fs.copyFileSync(path.join(kd, 'fonts', f), path.join(ka, 'fonts', f));
}
console.log('built blog/opse/index.html,', html.length, 'bytes');
