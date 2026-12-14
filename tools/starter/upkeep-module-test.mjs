// Test for the move of the upkeep helpers (usage, CORE_RUNBOOKS, curateDue, hardenDue, staleKnowledge, upgradeReview,
// upgradeProblems, openPlans) out of hooks-main.mjs into tools/hooks/upkeep.mjs (plan engine-v2-only, 1b, notices
// split step 1). Built-ins only. Run: node tools/starter/upkeep-module-test.mjs
import '../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const imp = f => import(pathToFileURL(path.join(root, f)).href);
const src = f => fs.readFileSync(path.join(root, f), 'utf8');
let failed = 0;
const check = (ok, name, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${detail}`}`); if (!ok) failed++; };
const FNS = ['usage', 'curateDue', 'hardenDue', 'staleKnowledge', 'upgradeReview', 'upgradeProblems', 'openPlans'];
const NAMES = [...FNS, 'CORE_RUNBOOKS'];

// 1. the module exports them, and imports nothing from the old engine body (a cycle)
const file = path.join(root, 'tools/hooks/upkeep.mjs');
const M = fs.existsSync(file) ? await imp('tools/hooks/upkeep.mjs') : null;
check(!!M && FNS.every(n => typeof M[n] === 'function') && Array.isArray(M.CORE_RUNBOOKS), `tools/hooks/upkeep.mjs exports ${NAMES.join(', ')}`, M ? NAMES.filter(n => !(n in M)).join(', ') : 'no module');
check(!!M && !/from '\.\/(hooks-main|cli)\.mjs'/.test(src('tools/hooks/upkeep.mjs')), 'upkeep.mjs imports nothing from hooks-main.mjs or cli.mjs');

// 2. each moved function runs (a missing import in an ES module only shows when the function is called)
if (M) {
  const H0 = await imp('tools/hooks/settings.mjs'), cfg = H0.config(), ran = {};
  for (const [n, call] of [['usage', () => M.usage()], ['curateDue', () => M.curateDue(cfg, false)], ['hardenDue', () => M.hardenDue([], {}, cfg)],
    ['staleKnowledge', () => M.staleKnowledge(cfg)], ['upgradeReview', () => M.upgradeReview()], ['upgradeProblems', () => M.upgradeProblems(cfg)], ['openPlans', () => M.openPlans()]]) {
    try { call(); ran[n] = true; } catch (e) { ran[n] = String(e?.message || e).slice(0, 120); }
  }
  const bad = Object.entries(ran).filter(([, v]) => v !== true);
  check(!bad.length, 'every moved function runs without a missing name', JSON.stringify(Object.fromEntries(bad)));
  const plans = M.openPlans();
  check(Array.isArray(plans) && plans.every(p => typeof p.p === 'string' && typeof p.left === 'number'), 'openPlans() lists this repository\'s open plans with their steps left', JSON.stringify(plans.slice(0, 2)));
}

// 3. the old engine body no longer defines them, and re-exports the same objects
const main = src('tools/hooks/hooks-main.mjs');
const still = NAMES.filter(n => new RegExp(`^(export )?(function|const) ${n}\\b`, 'm').test(main));
check(!still.length, 'hooks-main.mjs no longer defines them', still.join(', '));
check(/from '\.\/upkeep\.mjs'/.test(main), "hooks-main.mjs imports them from './upkeep.mjs'");
const H = await imp('tools/hooks/hooks-main.mjs');
const diff = NAMES.filter(n => !M || H[n] !== M[n]);
check(!diff.length, 'hooks-main.mjs re-exports the same objects', diff.join(', '));

// 4. their user: notices (moved on to tools/hooks/notices.mjs) imports them from upkeep.mjs, and still runs
check(/from '\.\/upkeep\.mjs'/.test(src('tools/hooks/notices.mjs')) && /^export function notices\b/m.test(src('tools/hooks/notices.mjs')), 'notices.mjs defines notices and imports the upkeep helpers from upkeep.mjs');
let n = null; try { n = H.notices((await imp('tools/hooks/settings.mjs')).config()); } catch (e) { n = String(e?.message || e); }
check(Array.isArray(n), 'notices() still runs and returns its list', typeof n === 'string' ? n.slice(0, 160) : '');

console.log(failed ? `upkeep-module-test: FAIL (${failed})` : 'upkeep-module-test: ALL PASS');
process.exit(failed ? 1 : 0);
