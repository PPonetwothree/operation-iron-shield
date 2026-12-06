/*
 * Headless harness for OPERATION IRON SHIELD.
 * Loads script.js with a minimal DOM stub so the engine can be exercised from Node.
 *
 *   node tools/headless.js test            -> automated regression test (several full playthroughs)
 *   node tools/headless.js sample          -> regenerates sample-simulation.json + SAMPLE_AAR.md
 *   node tools/headless.js scenario        -> regenerates scenario.json from the embedded config
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');

function makeEnv() {
  const store = {};
  const el = () => {
    const e = { children: [], firstChild: null, innerHTML: '', innerText: '', textContent: '', value: '', checked: false, dataset: {}, scrollTop: 0, hidden: false, clientWidth: 1200, clientHeight: 800,
      classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
      appendChild() {}, remove() {}, setAttribute() {}, addEventListener() {}, querySelector: () => el(), querySelectorAll: () => [] };
    return e;
  };
  const document = { readyState: 'complete', addEventListener() {}, querySelector: () => el(), querySelectorAll: () => [], createElement: () => el(), body: el(), getElementById: () => el() };
  const window = { addEventListener() {}, print() {} };
  const localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const ctx = { window, document, localStorage, console, setTimeout, clearTimeout, Date, Math, JSON, URL: { createObjectURL: () => '', revokeObjectURL() {} }, Blob: function () {}, FileReader: function () {}, PointerEvent: function () {} };
  ctx.window.localStorage = localStorage;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'script.js'), 'utf8'), ctx, { filename: 'script.js' });
  return ctx.window.IronShield;
}

const PREF_INJECT = { INJ01: 'verify', INJ02: 'contingency', INJ03: 'identify', INJ04: 'reprioritise', INJ05: 'coordinate', INJ06: 'deescalate' };

function play(I, seed, strategy) {
  I.newSimulation({ seed, profile: 'random' });
  let guard = 0;
  while (I.state.status !== 'ended' && guard++ < 1000) {
    const s = I.state;
    for (const inj of s.injects.filter(i => i.status === 'pending')) {
      const def = I.SCENARIO.injects.find(x => x.id === inj.id);
      I.resolveInject(inj.uid, strategy === 'random' ? def.options[(guard + s.turn) % def.options.length].id : PREF_INJECT[inj.id]);
    }
    if (strategy === 'standing' && s.turn > 0 && s.active === 'assess') { I.advanceTurn(); continue; }
    if (strategy === 'early' && s.turn >= 3 && (s.active === 'cont' || s.active === 'another')) { I.submit(s.active, s.active === 'cont' ? 'terminate' : 'conclude'); continue; }
    const opts = I.options().filter(o => !o.disabled).map(o => o.id);
    if (!opts.length) throw new Error('No options at ' + s.active);
    let pick;
    if (strategy === 'random') {
      pick = opts[(guard * 7 + s.turn) % opts.length];
      if (s.active === 'cont') pick = opts.includes('continue') ? 'continue' : opts[0];
      if (s.active === 'another') pick = opts.includes('next') ? 'next' : opts[0];
      if (s.active === 'suff' && s.ctx.loops >= 1) pick = 'accept';
    } else {
      const v = s.vars; // 'good' and 'early' share the heuristic commander
      const lastReport = s.reports.filter(r => r.turn === s.turn).slice(-1)[0];
      const want = {
        obj: v.escalation >= 35 ? 'restraint' : 'balanced',
        assess: 'deliberate',
        collect: v.intel < 60 ? 'surge' : 'standard',
        cop: s.reports.some(r => r.turn === s.turn && r.reliability < 55) ? 'high_rel' : 'fuse_all',
        suff: (s.ctx.loops < 1 && (v.intel < 62 || !lastReport)) ? 'request' : 'accept',
        gaps: opts[0], uncert: 'ack', request: (6 - s.hoursUsed) > 3.5 ? 'national' : 'recce',
        threat: s.perceived.redActivity * 0.85 < 30 ? 'low' : s.perceived.redActivity * 0.85 < 55 ? 'moderate' : 'high',
        redcap: s.perceived.redActivity > 60 ? 'Persistent' : s.perceived.redActivity < 35 ? 'Cautious' : 'Opportunistic',
        own: v.readiness < 65 ? 'maintain' : 'sustain',
        risk: v.resources < 40 ? 'reduce' : 'accept',
        cmd: 'proceed',
        prio: v.resources < 45 ? 'preserve' : v.infra < 75 ? 'infra' : v.readiness < 65 ? 'readiness' : 'airspace',
        alloc: v.resources < 45 ? 'contingency' : 'reserves',
        missions: 'retain', white: (s.ctx.adj && s.ctx.adj.rnd < -3) ? 'dispute' : 'accept',
        cont: v.resources < 45 ? 'reallocate' : 'continue', another: 'next'
      }[s.active];
      pick = opts.includes(want) ? want : opts[0];
    }
    if (!I.submit(s.active, pick)) throw new Error(`Submit failed at ${s.active} (${pick})`);
  }
  if (I.state.status !== 'ended') throw new Error('Simulation did not end');
  return I.state;
}

function assert(c, m) { if (!c) { throw new Error('ASSERTION FAILED: ' + m); } }

const mode = process.argv[2] || 'test';
const I = makeEnv();

if (mode === 'scenario') {
  fs.writeFileSync(path.join(ROOT, 'scenario.json'), JSON.stringify(I.SCENARIO, null, 2));
  console.log('scenario.json written');
} else if (mode === 'sample') {
  const seed = parseInt(process.argv[3] || '2026', 10);
  const s = play(I, seed, 'good');
  fs.writeFileSync(path.join(ROOT, 'sample-simulation.json'), JSON.stringify(s, null, 2));
  fs.writeFileSync(path.join(ROOT, 'SAMPLE_AAR.md'), I.aarMarkdown(s.aar));
  console.log(JSON.stringify({ seed, composite: s.aar.scores.composite, me: s.adjudications.map(a => a.me), objectives: s.aar.objectives.map(o => o.id + (o.ok ? '✓' : '✗')).join(' '), redProfiles: s.red.profileLog.map(p => p.to).join(' → ') }, null, 1));
} else {
  const results = [];
  for (const [seed, strat] of [[1, 'good'], [2, 'good'], [3, 'random'], [4, 'random'], [5, 'standing'], [6, 'good'], [7, 'random'], [8, 'early']]) {
    const s = play(I, seed, strat);
    const st = s.stats;
    assert(s.adjudications.length >= 1, 'at least one adjudication');
    assert(s.history.length === s.adjudications.length + 1, 'history snapshot per period');
    assert(Object.values(s.vars).every(v => v >= 0 && v <= 100), 'variables within 0–100');
    assert(s.aar && s.aar.lessons.length === 5, 'AAR has five lessons');
    assert(s.aar.scores.composite >= 0 && s.aar.scores.composite <= 100, 'composite within 0–100');
    assert(s.nodes.end === 'completed', 'END node completed');
    assert(s.changes.every(c => c.reason), 'every variable change has a reason');
    assert(s.adjudications.every(a => Math.abs(a.base - (a.terms.DQ + a.terms.RR + a.terms.IC + a.terms.CO + a.terms.ES)) < 0.6), 'adjudication base equals weighted sum');
    if (strat === 'early') assert(s.endedEarly && s.adjudications.length === 4, 'early termination after period 4');
    results.push({ seed, strat, periods: s.adjudications.length, composite: s.aar.scores.composite, objectives: s.aar.objectives.filter(o => o.ok).length, decisions: s.decisions.length, injects: s.injects.length, reassess: st.reassess, finalStage: s.aar.objectives.find(o => o.id === 'O4').detail });
  }
  // determinism: same seed + same choices -> same outcome
  const a = play(I, 99, 'good').aar.scores.composite, b = play(I, 99, 'good').aar.scores.composite;
  assert(a === b, 'seeded runs are reproducible');
  // reset semantics via API
  I.newSimulation({ seed: 5 }); assert(I.state.turn === 0 && I.state.decisions.length === 0 && I.state.active === 'start', 'new simulation starts clean');
  console.table(results);
  console.log('All headless tests passed.');
}
