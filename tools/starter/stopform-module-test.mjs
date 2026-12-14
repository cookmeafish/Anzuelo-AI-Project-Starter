// Test for plan engine-v2-only 1c, task 1: the stop helpers (hookHost, syncIfStale, v2StopForm, shortStop) move out of
// hooks-main.mjs into tools/hooks/stopform.mjs, so a v2 entry can run prompt and stop without loading the old engine
// body. Built-ins only. Run: node tools/starter/stopform-module-test.mjs
import '../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const imp = f => import(pathToFileURL(path.join(root, f)).href);
const src = f => fs.readFileSync(path.join(root, f), 'utf8');
let failed = 0;
const check = (ok, name, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${detail}`}`); if (!ok) failed++; };
const NAMES = ['hookHost', 'syncIfStale', 'v2StopForm', 'shortStop'];

// 1. the module exports them, and loading it never loads hooks-main.mjs (checked in a fresh process)
const file = path.join(root, 'tools/hooks/stopform.mjs');
const M = fs.existsSync(file) ? await imp('tools/hooks/stopform.mjs') : null;
check(!!M && NAMES.every(n => typeof M[n] === 'function'), `tools/hooks/stopform.mjs exports ${NAMES.join(', ')}`, M ? NAMES.filter(n => typeof M[n] !== 'function').join(', ') : 'no module');
const probe = spawnSync(process.execPath, ['--input-type=module', '-e', `
  import { registerHooks } from 'node:module';
  const seen = []; registerHooks({ resolve(s, c, next) { const r = next(s, c); seen.push(r.url); return r; } }); // (no catch: without the hook this check would prove nothing)
  await import(${JSON.stringify(pathToFileURL(file).href)});
  process.stdout.write(JSON.stringify(seen.filter(u => /hooks-main\\.mjs$/.test(u))));`], { cwd: root, encoding: 'utf8' });
check(fs.existsSync(file) && probe.status === 0 && probe.stdout.trim() === '[]', 'loading stopform.mjs never loads hooks-main.mjs', `${probe.status} ${probe.stdout.slice(0, 120)} ${probe.stderr.slice(0, 200)}`);

// 2. each moved function runs and behaves as before
if (M) {
  check(M.hookHost({}, { CLAUDE_PROJECT_DIR: '/x' }) === 'claude-code' && M.hookHost({ turn_id: 't' }, {}) === 'codex' && M.hookHost({}, {}) === 'other', 'hookHost: claude-code, codex and other');
  const short = M.shortStop('Not done yet:\n- one\n- two\n- three\n- four\nFix what isn\'t done.');
  check(typeof short === 'string' && /one/.test(short) && short.length > 0, 'shortStop gives the short form', short.slice(0, 120));
  let ok = true; try { M.syncIfStale({}, 0); } catch (e) { ok = String(e?.message || e); }
  check(ok === true, 'syncIfStale runs (nothing known to sync: no change)', String(ok));
  const st = fs.mkdtempSync(path.join(os.tmpdir(), 'stopform-test-'));
  try {
    const held = M.v2StopForm({ decision: 'block', reason: 'Not done yet:\n- one\n- two' }, {}, 'claude-code', st, 'sfA'), passed = M.v2StopForm(null, {}, 'claude-code', st, 'sfA');
    check(!!held && typeof held === 'object' && JSON.stringify(held).includes('one'), 'v2StopForm shapes a held turn for claude-code', JSON.stringify(held).slice(0, 160));
    check(passed === null || passed === undefined || typeof passed === 'object', 'v2StopForm takes a passed turn without error', JSON.stringify(passed));
  } finally { fs.rmSync(st, { recursive: true, force: true }); }
  check(/export function v2StopForm\(out, cfg = config\(\), host = 'other'/.test(src('tools/hooks/stopform.mjs')), "v2StopForm's default host is 'other' (every caller passes the host; HOST stays with the dispatcher)");
}

// 3. the old engine body no longer defines them, keeps its HOST, and re-exports the same functions
const main = src('tools/hooks/hooks-main.mjs');
const still = NAMES.filter(n => new RegExp(`^export function ${n}\\b`, 'm').test(main));
check(!still.length, 'hooks-main.mjs no longer defines them', still.join(', '));
check(/from '\.\/stopform\.mjs'/.test(main) && /^let HOST = 'other';/m.test(main), "hooks-main.mjs imports them from './stopform.mjs' and keeps its own HOST");
const H = await imp('tools/hooks/hooks-main.mjs');
const diff = NAMES.filter(n => !M || H[n] !== M[n]);
check(!diff.length, 'hooks-main.mjs re-exports the same functions', diff.join(', '));

console.log(failed ? `stopform-module-test: FAIL (${failed})` : 'stopform-module-test: ALL PASS');
process.exit(failed ? 1 : 0);
