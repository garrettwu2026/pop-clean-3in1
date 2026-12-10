const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const SITE = '/home/hatch/workspace/pop-clean-3in1/site';
const html = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
const appJs = fs.readFileSync(path.join(SITE, 'app.js'), 'utf8');

function makeCtx() {
  const grad = { addColorStop() {} };
  return new Proxy({}, {
    get(t, k) {
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => grad;
      if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      if (typeof k === 'string') return () => {};
      return undefined;
    },
    set() { return true; }
  });
}

let rafCb = null;
const dom = new JSDOM(html, {
  url: 'https://pop-clean-3in1.onrender.com/',
  runScripts: 'outside-only',
  pretendToBeVisual: true,
  beforeParse(window) {
    window.__POP_CLEAN_ENABLE_TEST_HOOK__ = true;
    window.HTMLCanvasElement.prototype.getContext = function () { return makeCtx(); };
    window.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAAA';
    window.requestAnimationFrame = (cb) => { rafCb = cb; return 1; };
    window.cancelAnimationFrame = () => {};
    window.AudioContext = class { constructor() { this.state = 'suspended'; this.currentTime = 0; this.sampleRate = 44100; this.destination = {}; } createOscillator() { return { connect() {}, start() {}, stop() {}, frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, type: '' }; } createGain() { return { connect() {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, value: 0 } }; } createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len), duration: len / 44100 }; } createBufferSource() { return { connect() {}, start() {}, stop() {}, buffer: null }; } createBiquadFilter() { const p = { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, value: 0 }; return { connect() {}, frequency: p, Q: p, gain: p, type: '' }; } resume() { return Promise.resolve(); } };
    window.navigator.vibrate = () => true;
    window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {} });
  }
});
const { window } = dom;
window.eval(appJs);
const T = window.__POP_CLEAN_TEST__;
const game = T.game;
const results = [];
function check(name, ok, detail = '') { results.push({ name, ok, detail }); console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : '')); }

// --- 1. Menu ---
const cards = window.document.querySelectorAll('.stage-card, [data-stage], .stage-play-btn');
check('menu shows 3 stage cards', window.document.querySelectorAll('.stage-play-btn').length === 3, 'play buttons: ' + window.document.querySelectorAll('.stage-play-btn').length);
const titleBefore = window.document.querySelector('h1') ? window.document.querySelector('h1').textContent : '';
T.toggleLanguage();
const titleAfter = window.document.querySelector('h1') ? window.document.querySelector('h1').textContent : '';
check('language toggle changes UI', titleBefore !== titleAfter, `"${titleBefore}" -> "${titleAfter}"`);
T.toggleLanguage(); // back to zh

// helper: extract one target with slow steady pull along pullAngle
function extractTarget(target, tool) {
  const now0 = 100000;
  T.beginHoldOnTarget(target, target.x, target.y, tool, now0);
  // step hold until emerged (in 100ms chunks)
  let t = now0;
  for (let i = 0; i < 40 && target.state !== 'emerged'; i++) { T.stepHoldMachine(100, tool); t += 100; }
  if (target.state !== 'emerged') return { ok: false, why: 'never emerged, state=' + target.state };
  // pull slowly along pullAngle: 4px per 60ms = ~67px/s
  const ex = Math.cos(target.pullAngle), ey = Math.sin(target.pullAngle);
  let px = target.x, py = target.y;
  for (let i = 0; i < 60 && !target.cleared; i++) {
    t += 60; px += ex * 4; py += ey * 4;
    T.updatePullMove(px, py, t, tool);
    if (target.state === 'idle' && target.brokenTimes > 0) return { ok: false, why: 'snapped during pull' };
  }
  T.releaseHoldPull(px, py);
  return { ok: target.cleared, why: target.cleared ? '' : 'not cleared after pull, state=' + target.state };
}

// --- 2. Each stage full flow ---
const counts = {};
for (const stageId of ['pore', 'ear', 'pimple']) {
  T.startStage(stageId);
  const tool0 = T.getActiveTool();
  counts[stageId] = game.targets.length;
  check(`[${stageId}] targets generated`, game.targets.length >= 15, 'n=' + game.targets.length + ' regular=' + game.regularTotal);
  check(`[${stageId}] hidden boss exists`, !!game.hiddenTarget && !!game.hiddenTarget.spotKey, 'spot=' + game.hiddenSpotKey);
  check(`[${stageId}] starts at steam step 0`, game.stepIndex === 0 && T.getCurrentStepDef().kind === 'steam', 'step=' + game.stepIndex + ' kind=' + T.getCurrentStepDef().kind);
  // steam: simulate holding towel via game loop flag
  game.isSteaming = true;
  game.steamPct = 100; game.stepReady = true;
  T.advanceToNextStep();
  check(`[${stageId}] advance steam->step1`, game.stepIndex === 1, 'step=' + game.stepIndex);
  const tool = T.getActiveTool();
  check(`[${stageId}] tools 2-3 offered`, game.stepTools.length >= 2 && game.stepTools.length <= 3, 'n=' + game.stepTools.length + ' ids=' + game.stepTools.map(x => x.id).join(','));
  // TAP test: short hold on a fresh target must NOT extract
  const tapTarget = game.targets.find(x => !x.cleared);
  const beforeTap = game.totalExtractedCount;
  T.beginHoldOnTarget(tapTarget, tapTarget.x, tapTarget.y, tool, 200000);
  T.stepHoldMachine(180, tool); // < 400ms
  T.releaseHoldPull(tapTarget.x, tapTarget.y);
  check(`[${stageId}] tap (180ms) extracts nothing`, !tapTarget.cleared && game.totalExtractedCount === beforeTap, 'cleared=' + tapTarget.cleared);
  // REAL extraction
  const extTarget = game.targets.find(x => !x.cleared && x !== tapTarget);
  const r = extractTarget(extTarget, tool);
  check(`[${stageId}] hold+pull extracts`, r.ok, r.why + ' extracted=' + game.totalExtractedCount + ' maxMm=' + game.maxExtractedMm);
  // FAST pull snaps
  const snapTarget = game.targets.find(x => !x.cleared);
  const brokenBefore = game.brokenCount;
  T.beginHoldOnTarget(snapTarget, snapTarget.x, snapTarget.y, tool, 300000);
  for (let i = 0; i < 40 && snapTarget.state !== 'emerged'; i++) T.stepHoldMachine(100, tool);
  // yank fast: 300px in one 16ms move
  const ex = Math.cos(snapTarget.pullAngle), ey = Math.sin(snapTarget.pullAngle);
  T.updatePullMove(snapTarget.x + ex * 300, snapTarget.y + ey * 300, 300016, tool);
  check(`[${stageId}] too-fast pull snaps`, game.brokenCount === brokenBefore + 1 && !snapTarget.cleared, 'broken=' + game.brokenCount);
  // walk remaining steps to skincare: set stepReady and advance
  for (let i = 0; i < 5; i++) { game.stepReady = true; T.advanceToNextStep(); }
  check(`[${stageId}] reaches skincare step 6`, game.stepIndex === 6 && T.getCurrentStepDef().kind === 'skincare', 'step=' + game.stepIndex + ' kind=' + T.getCurrentStepDef().kind);
  // skincare: wipe grid until 100%
  let guard = 0;
  while (game.careCoveragePct < 100 && guard++ < 5000) {
    T.handleSkincareMove(30 + (guard % 20) * 16, 30 + Math.floor(guard / 20) * 16);
  }
  check(`[${stageId}] skincare reaches 100%`, game.careCoveragePct >= 100, 'pct=' + game.careCoveragePct + ' guard=' + guard);
  T.finishStage();
  const resVisible = !window.document.getElementById('screen-result').classList.contains('hidden');
  check(`[${stageId}] result screen shown`, resVisible, '');
  const lb = T.loadLeaderboard(stageId === 'pimple' ? 'pimple' : stageId);
  check(`[${stageId}] leaderboard has entry`, Array.isArray(lb) && lb.length >= 1, 'entries=' + (lb && lb.length));
  // check 14 sub-scores rendered
  const resText = window.document.getElementById('screen-result').textContent;
  check(`[${stageId}] result shows sub-scores + KPI`, resText.includes('mm') && game.maxExtractedMm > 0, 'maxMm=' + game.maxExtractedMm);
}
console.log('target counts:', JSON.stringify(counts));

// --- 3. Boss probability ---
let boss = 0; const N = 200;
for (let i = 0; i < N; i++) { T.startStage('pore'); if (game.isBossStage) boss++; }
check('boss probability ~18%', boss / N >= 0.10 && boss / N <= 0.28, (boss / N * 100).toFixed(1) + '% over ' + N);

// --- 4. Density ---
T.startStage('pore'); const normalN = game.targets.length;
window.__POP_CLEAN_TEST__.getSettings().density = 'dense';
T.startStage('pore'); const denseN = game.targets.length;
check('dense roughly doubles normal', denseN > normalN * 1.5, `normal=${normalN} dense=${denseN}`);
window.__POP_CLEAN_TEST__.getSettings().density = 'normal';

// --- 5. Mobile layout CSS ---
const css = fs.readFileSync(path.join(SITE, 'styles.css'), 'utf8');
check('CSS mobile portrait + max-width', /max-width:\s*460px/.test(css) && /390px/.test(css), '');
check('no external CDN/Three.js in files', !/https?:\/\/(cdn|unpkg|cdnjs)/.test(appJs + html) && !/three\.js|THREE/.test(appJs), '');

// --- 6. Leaderboard migration (zit -> pimple) ---
window.localStorage.clear();
window.localStorage.setItem('popClean3in1_lb_zit', JSON.stringify([{ score: 500, timeSec: 120 }, { score: 300, timeSec: 90 }]));
const migrated = T.loadLeaderboard('pimple');
check('zit leaderboard migrates to pimple', migrated.length === 2 && migrated[0].score === 500, 'len=' + migrated.length);
check('zit key removed after migration', window.localStorage.getItem('popClean3in1_lb_zit') === null, '');

const failed = results.filter(r => !r.ok);
console.log('\n==== SUMMARY: ' + (results.length - failed.length) + '/' + results.length + ' passed ====');
if (failed.length) { console.log('FAILED:'); failed.forEach(f => console.log(' - ' + f.name + ' ' + f.detail)); process.exitCode = 1; }
