// Test for tools/upgrade-compare.mjs: an upgrade's audit that did not finish is never read as passing, and a sweep that
// failed before and fails on new findings after names them. Built-ins only. Run: node tools/starter/upgrade-compare-test.mjs
import '../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let failed = 0;
const check = (ok, name, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${String(detail).slice(0, 400)}`}`); if (!ok) failed++; };
const C = await import(pathToFileURL(path.join(root, 'tools/upgrade-compare.mjs')).href).catch(e => ({ err: e }));
check(!C.err && typeof C.parseAudit === 'function' && typeof C.newFindings === 'function' && typeof C.unfinished === 'function', 'upgrade-compare.mjs exports parseAudit, newFindings and unfinished', C.err?.message);

if (!C.err) {
  const audit = (rows, last = 'audit: FAIL (3 sweeps, 1 failed)') => [...rows, '', last].join('\n');
  const full = { status: 1, stdout: audit(['PASS   1. a', 'FAIL   2. browser safety (never the installed Chrome/Edge)', '        - tools/old.py drives the installed browser', 'PASS   3. c']) };
  const grew = { status: 1, stdout: audit(['PASS   1. a', 'FAIL   2. browser safety (never the installed Chrome/Edge)', '        - tools/old.py drives the installed browser', '        - .cache/lib/cookies.py drives the installed browser', 'PASS   3. c']) };
  // an audit stopped at its time limit, after sweep 1: sweep 2 never ran, and nothing says it passed
  const cut = { status: null, signal: 'SIGTERM', error: Object.assign(new Error('spawnSync node ETIMEDOUT'), { code: 'ETIMEDOUT' }), stdout: 'PASS   1. a\n' };
  const crashed = { status: 1, stdout: 'PASS   1. a\nTypeError: boom\n' };
  const b = C.parseAudit(full), g = C.parseAudit(grew), t = C.parseAudit(cut), k = C.parseAudit(crashed);
  check(b.finished && g.finished && b.failed.length === 1 && b.details['browser safety (never the installed Chrome/Edge)']?.length === 1, 'parseAudit: a finished audit, its failed sweeps and their finding lines');
  check(t.finished === false && /time limit/.test(t.why) && k.finished === false && /without its result/.test(k.why), 'parseAudit: an audit stopped at its time limit or one that crashed is not finished, and says why', JSON.stringify({ t: t.why, k: k.why }));
  // (an older engine's audit prints its rows but no result line: it finished when it exited 0, or 1 with a FAIL row)
  const oldPass = C.parseAudit({ status: 0, stdout: 'PASS  1. tools compile\n' }), oldFail = C.parseAudit({ status: 1, stdout: 'FAIL  1. tools compile\n' });
  check(oldPass.finished && oldFail.finished && oldFail.failed.length === 1, 'parseAudit: an older audit with no result line finished when it exited by itself (0, or 1 with a FAIL row)', JSON.stringify({ oldPass, oldFail }));
  const nf = C.newFindings(b, g);
  check(nf.length === 1 && nf[0][1].length === 1 && /cookies\.py/.test(nf[0][1][0]), 'newFindings: a sweep that failed before names the finding it gained after', JSON.stringify(nf));
  check(!C.newFindings(b, C.parseAudit(full)).length && !C.newFindings(b, g, s => /browser/.test(s)).length, 'newFindings: the same findings, or a sweep that is only new candidates, name nothing');
  const u = C.unfinished(b, t);
  check(u.length === 1 && u[0][0] === 'after' && !C.unfinished(b, g).length, 'unfinished: the audit after the upgrade that did not finish is named; two finished audits name nothing', JSON.stringify(u.map(x => x[0])));
}

// new-project.mjs uses them: the summary says NOT CHECKED when an audit did not finish, and new findings are review items
const np = fs.readFileSync(path.join(root, 'tools/new-project.mjs'), 'utf8');
check(/parseAudit\(a\)/.test(np) && /newFindings\(before, after, onlyNew\)/.test(np) && /unfinished\(before, after\)/.test(np) && /regressions NOT CHECKED/.test(np) && /NOT COMPARED/.test(np), 'new-project.mjs: the upgrade reads its audits through parseAudit, names new findings and says NOT CHECKED when an audit did not finish');
// (a big project's audit prints megabytes: spawnSync's 1 MB default cut it off (ENOBUFS) and the upgrade compared
// nothing. Seen 2026-12-20 on a project whose audit printed 2.4 MB)
const auditSpawn = np.split('\n').find(l => /spawnSync\(process\.execPath, \[path\.join\(dest, 'tools', 'audit\.mjs'\)\]/.test(l)) || '';
check(/maxBuffer: (64 << 20|1 << 2[6-9]|1 << 30)/.test(auditSpawn), 'new-project.mjs: the upgrade reads the audit with a buffer of at least 64 MB, so a big project\'s audit is not cut off', auditSpawn.slice(0, 200));

console.log(failed ? `upgrade-compare-test: FAIL (${failed})` : 'upgrade-compare-test: ALL PASS');
process.exit(failed ? 1 : 0);
