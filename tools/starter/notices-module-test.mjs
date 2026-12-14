// Test for step 2 of the notices split (plan engine-v2-only, 1b): notices, fitLaterNotice, the routines (DAYS,
// dueRoutines), the engine-change trio (ENGINE_CHANGE, ENGINE_SEEN, lastEngineChange) and WIRING behind setWiring,
// out of hooks-main.mjs into tools/hooks/notices.mjs. Built-ins only. Run: node tools/starter/notices-module-test.mjs
import '../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

process.env.STARTER_BENCH = '1'; // (the session-start helpers write no state while timed or tested)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const imp = f => import(pathToFileURL(path.join(root, f)).href);
const src = f => fs.readFileSync(path.join(root, f), 'utf8');
let failed = 0;
const check = (ok, name, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${detail}`}`); if (!ok) failed++; };
const EXPORTED = ['notices', 'fitLaterNotice', 'dueRoutines', 'ENGINE_CHANGE', 'ENGINE_SEEN', 'lastEngineChange', 'setWiring'];

// 1. the module exports them, and imports nothing from the old engine body or the CLI (a cycle)
const file = path.join(root, 'tools/hooks/notices.mjs');
const M = fs.existsSync(file) ? await imp('tools/hooks/notices.mjs') : null;
check(!!M && EXPORTED.every(n => n in M), `tools/hooks/notices.mjs exports ${EXPORTED.join(', ')}`, M ? EXPORTED.filter(n => !(n in M)).join(', ') : 'no module');
check(!!M && !/from '\.\/(hooks-main|cli)\.mjs'/.test(src('tools/hooks/notices.mjs')), 'notices.mjs imports nothing from hooks-main.mjs or cli.mjs');

// 2. each moved function runs (a missing import only shows when the function is called), and setWiring feeds notices
if (M) {
  const cfg = (await imp('tools/hooks/settings.mjs')).config(), ran = {};
  for (const [n, call] of [['notices', () => M.notices(cfg)], ['fitLaterNotice', () => M.fitLaterNotice()], ['dueRoutines', () => M.dueRoutines('', '2026-12-14')],
    ['ENGINE_SEEN', () => M.ENGINE_SEEN()], ['lastEngineChange', () => M.lastEngineChange()]]) {
    try { call(); ran[n] = true; } catch (e) { ran[n] = String(e?.message || e).slice(0, 120); }
  }
  const bad = Object.entries(ran).filter(([, v]) => v !== true);
  check(!bad.length, 'every moved function runs without a missing name', JSON.stringify(Object.fromEntries(bad)));
  check(M.ENGINE_CHANGE instanceof RegExp && M.ENGINE_CHANGE.test('- 2026-12-14: engine upgraded to abc') && /engine-change-seen\.json$/.test(M.ENGINE_SEEN()), 'ENGINE_CHANGE matches an engine-change line; ENGINE_SEEN names its state file');
  M.setWiring(() => ['the hook command points at a missing file']);
  const withW = M.notices(cfg); M.setWiring(null);
  check(withW.some(x => /^WIRING BROKEN: the hook command points at a missing file/.test(x)) && !M.notices(cfg).some(x => /^WIRING BROKEN/.test(x)), 'setWiring: a wiring problem it reports shows as WIRING BROKEN in notices; none once cleared', JSON.stringify(withW.filter(x => /WIRING/.test(x))));
}

// 3. the old engine body no longer defines them, imports them, and re-exports the same objects
const main = src('tools/hooks/hooks-main.mjs');
const still = ['notices', 'fitLaterNotice', 'dueRoutines', 'DAYS', 'ENGINE_CHANGE', 'ENGINE_SEEN', 'lastEngineChange', 'WIRING'].filter(n => new RegExp(`^(export )?(function|const|let) ${n}\\b`, 'm').test(main));
check(!still.length, 'hooks-main.mjs no longer defines them', still.join(', '));
check(/from '\.\/notices\.mjs'/.test(main) && /setWiring\(d => \{/.test(main) && !/\bWIRING = d =>/.test(main), "hooks-main.mjs imports them from './notices.mjs' and hands the wiring check over with setWiring");
const H = await imp('tools/hooks/hooks-main.mjs');
const diff = ['notices', 'fitLaterNotice', 'dueRoutines', 'ENGINE_CHANGE'].filter(n => !M || H[n] !== M[n]);
check(!diff.length, 'hooks-main.mjs re-exports the same notices, fitLaterNotice, dueRoutines and ENGINE_CHANGE', diff.join(', '));

// 4. end to end: the notices command still prints the list (or "no notices."), exit 0
const r = spawnSync(process.execPath, [path.join(root, 'tools/hooks/hooks.mjs'), 'notices'], { cwd: root, encoding: 'utf8', env: { ...process.env, ANZUELO_NO_COMPILE_CACHE: '1', CLAUDE_CODE_SESSION_ID: '' } });
check(r.status === 0 && (r.stdout || '').trim().length > 0 && !/Error|is not defined/.test(r.stderr || ''), 'hooks.mjs notices prints its list, exit 0', `${r.status} ${(r.stdout || '').slice(0, 160)} ${(r.stderr || '').slice(0, 200)}`);

console.log(failed ? `notices-module-test: FAIL (${failed})` : 'notices-module-test: ALL PASS');
process.exit(failed ? 1 : 0);
