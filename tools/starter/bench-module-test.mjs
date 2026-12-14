// Test for the move of the bench command out of hooks-main.mjs into tools/hooks/bench.mjs (plan engine-v2-only, 1b CLI).
// Built-ins only. Run: node tools/starter/bench-module-test.mjs
import '../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let failed = 0;
const check = (ok, name, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${detail}`}`); if (!ok) failed++; };

// 1. the new module exists and its bench times the three hook events
const modFile = path.join(root, 'tools/hooks/bench.mjs');
const M = fs.existsSync(modFile) ? await import(pathToFileURL(modFile).href) : null;
check(!!M && typeof M.bench === 'function', 'tools/hooks/bench.mjs exports bench');
const b = M ? M.bench(1) : {};
check(['prompt', 'pretool', 'stop'].every(k => Number.isFinite(b[k]) && b[k] > 0), 'bench(1) from bench.mjs gives a time in ms for prompt, pretool and stop', JSON.stringify(b));

// 2. the old engine body no longer defines it, and still offers it to its importers
const main = fs.readFileSync(path.join(root, 'tools/hooks/hooks-main.mjs'), 'utf8');
check(!/function bench\b/.test(main), 'hooks-main.mjs no longer defines bench');
check(/import \{ bench \} from '\.\/bench\.mjs'/.test(main), "hooks-main.mjs imports bench from './bench.mjs'");
const H = await import(pathToFileURL(path.join(root, 'tools/hooks/hooks-main.mjs')).href);
check(typeof H.bench === 'function' && M && H.bench === M.bench, 'hooks-main.mjs re-exports the same bench');

// 3. the CLI calls the module, not the old body
const cli = fs.readFileSync(path.join(root, 'tools/hooks/cli.mjs'), 'utf8');
check(!/H\.bench/.test(cli) && /import \{ bench \} from '\.\/bench\.mjs'/.test(cli), "cli.mjs calls bench imported from './bench.mjs', not H.bench");

// 4. the command still works end to end
const r = spawnSync(process.execPath, [path.join(root, 'tools/hooks/hooks.mjs'), 'bench'], { cwd: root, encoding: 'utf8', env: { ...process.env, ANZUELO_NO_COMPILE_CACHE: '1' } });
check(/prompt \d+ ms, pretool \d+ ms, stop \d+ ms \(budget \d+ ms\)/.test(r.stdout || ''), 'hooks.mjs bench prints the three times and the budget', `${r.status} ${(r.stdout || '').slice(0, 200)} ${(r.stderr || '').slice(0, 200)}`);

console.log(failed ? `bench-module-test: FAIL (${failed})` : 'bench-module-test: ALL PASS');
process.exit(failed ? 1 : 0);
