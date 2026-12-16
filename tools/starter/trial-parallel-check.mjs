// The trial's sample projects give the same promises run in parallel as one after another, and the pool never runs
// more at once than the machine has cores. Calls the sample runner directly (tools/trial-samples.mjs), so it needs no
// commit: the trial's own refusal of uncommitted engine changes stays as it is. Slow (a few minutes): run by hand when
// tools/trial.mjs or tools/trial-samples.mjs changes; not a *-test.mjs, so the v2 self-test does not run it.
//   node tools/starter/trial-parallel-check.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0;
const report = (ok, name, detail = '') => { if (ok) { pass++; console.log(`PASS  ${name}`); } else { fail++; console.log(`FAIL  ${name}${detail ? `  -> ${String(detail).slice(0, 400)}` : ''}`); } };

let M = null;
try { M = await import(path.join(root, 'tools/trial-samples.mjs')); } catch (e) { report(false, 'tools/trial-samples.mjs loads', e.message); }
if (M) {
  report(typeof M.runSample === 'function' && typeof M.runSamples === 'function' && typeof M.poolSize === 'function' && M.SAMPLES && typeof M.SAMPLES === 'object',
    'tools/trial-samples.mjs exports SAMPLES, runSample, runSamples and poolSize');
  report(Object.keys(M.SAMPLES || {}).length === 4, 'the 4 sample projects are defined in the module', Object.keys(M.SAMPLES || {}).join(', '));
  const cores = os.availableParallelism ? os.availableParallelism() : os.cpus().length;
  report(M.poolSize(1000) === cores && M.poolSize(2) === Math.min(2, cores) && M.poolSize(0) === 1,
    'the pool runs at most one sample per core, and at least one', JSON.stringify({ cores, big: M.poolSize(1000), two: M.poolSize(2), zero: M.poolSize(0) }));
  const tr = fs.readFileSync(path.join(root, 'tools/trial.mjs'), 'utf8');
  report(/trial: not run\. The engine has uncommitted changes/.test(tr) && /from '\.\/trial-samples\.mjs'/.test(tr) && !/^const SAMPLES = \{/m.test(tr),
    'trial.mjs keeps its refusal of uncommitted engine changes and takes the samples from the module');
  report(/TRIAL_SERIAL/.test(tr), 'trial.mjs runs the samples one at a time when TRIAL_SERIAL is set');
  // a pool smaller than the samples still runs every one (a lane that ran one sample and stopped dropped the rest on a
  // machine with fewer cores than samples); names that are no sample fail fast, one failed result each
  const pw = fs.mkdtempSync(path.join(os.tmpdir(), 'anzuelo-trialpool-'));
  try {
    const r = await M.runSamples(['no sample 1', 'no sample 2', 'no sample 3'], pw, { parallel: 2 });
    report(r.length === 3 && r.every((x, i) => x && x.project === `no sample ${i + 1}` && x.ok === false), 'a pool of 2 gives a result for each of 3 samples, in order',
      JSON.stringify(r.map(x => x && x.project)));
  } finally { fs.rmSync(pw, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  // (two samples, so the check stays a few minutes: the smallest new project and an adopted one with git)
  const names = Object.keys(M.SAMPLES).filter(n => /^empty folder|^python app/.test(n));
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'anzuelo-trialpar-'));
  try {
    const a = path.join(work, 'serial'), b = path.join(work, 'parallel'); fs.mkdirSync(a); fs.mkdirSync(b);
    const key = r => `${r.project} | ${r.promise} | ${r.ok}`;
    const serial = (await M.runSamples(names, a, { parallel: 1 })).map(key).sort();
    const par = (await M.runSamples(names, b, { parallel: 2 })).map(key).sort();
    const onlyS = serial.filter(k => !par.includes(k)), onlyP = par.filter(k => !serial.includes(k));
    report(names.length === 2 && serial.length >= 40 && !onlyS.length && !onlyP.length,
      'two samples keep the same promises with the same verdicts in parallel as one after another',
      `serial ${serial.length}, parallel ${par.length}; only serial: ${onlyS.slice(0, 5).join(' / ')}; only parallel: ${onlyP.slice(0, 5).join(' / ')}`);
    const kept = serial.filter(k => / \| true$/.test(k)).length;
    report(kept * 10 >= serial.length * 9, 'the samples really ran: at least 90% of their promises kept', `${kept} of ${serial.length}`);
  } finally { fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}
console.log(`trial-parallel: ${fail ? 'FAIL' : 'ALL PASS'} (${pass} passed, ${fail} failed)`);
process.exit(fail ? 1 : 0);
