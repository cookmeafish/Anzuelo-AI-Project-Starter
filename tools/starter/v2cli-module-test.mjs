// Test for the move of engine v2's begin/check command (v2Cli, previewOf) out of hooks-main.mjs into
// tools/hooks/v2cli.mjs (plan engine-v2-only, 1b CLI). Built-ins only. Run: node tools/starter/v2cli-module-test.mjs
import '../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let failed = 0;
const check = (ok, name, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${detail}`}`); if (!ok) failed++; };

// 1. the new module exists and previewOf reads an end-check reason as before
const modFile = path.join(root, 'tools/hooks/v2cli.mjs');
const M = fs.existsSync(modFile) ? await import(pathToFileURL(modFile).href) : null;
check(!!M && typeof M.v2Cli === 'function' && typeof M.previewOf === 'function', 'tools/hooks/v2cli.mjs exports v2Cli and previewOf');
if (M) {
  const tail = "\nFix what isn't done. Then tell the user.";
  const a = M.previewOf(`Not done yet:\n- (the health check would run here)\n- Run the tests${tail}`);
  const b = M.previewOf(`Not done yet:\n- (the health check would run here)${tail}`);
  const c = M.previewOf('');
  check(a.real === true && /Run the tests/.test(a.text) && !/health check/.test(a.text) && /Fix these, then send the answer once\./.test(a.text)
    && b.real === false && b.text === '' && c.real === false && c.text === '', 'previewOf: the health line dropped, real items kept, an empty reason is no preview', JSON.stringify({ a, b, c }));
}

// 2. the old engine body no longer defines them, and re-exports the same objects
const main = fs.readFileSync(path.join(root, 'tools/hooks/hooks-main.mjs'), 'utf8');
check(!/function (v2Cli|previewOf)\b/.test(main), 'hooks-main.mjs no longer defines v2Cli or previewOf');
check(/import \{ v2Cli, previewOf \} from '\.\/v2cli\.mjs'/.test(main), "hooks-main.mjs imports v2Cli and previewOf from './v2cli.mjs'");
const H = await import(pathToFileURL(path.join(root, 'tools/hooks/hooks-main.mjs')).href);
check(!!M && H.v2Cli === M.v2Cli && H.previewOf === M.previewOf, 'hooks-main.mjs re-exports the same v2Cli and previewOf');

// 3. the CLI calls the module, not the old body
const cli = fs.readFileSync(path.join(root, 'tools/hooks/cli.mjs'), 'utf8');
check(!/H\.v2Cli/.test(cli) && /import \{ v2Cli \} from '\.\/v2cli\.mjs'/.test(cli), "cli.mjs calls v2Cli imported from './v2cli.mjs', not H.v2Cli");

// 4. the command still works end to end (read-only: a session with no request recorded)
const r = spawnSync(process.execPath, [path.join(root, 'tools/hooks/hooks.mjs'), 'check', '--session', `zzv2cli-none-${process.pid}`], { cwd: root, encoding: 'utf8', env: { ...process.env, ANZUELO_NO_COMPILE_CACHE: '1', CLAUDE_CODE_SESSION_ID: '' } });
check(r.status === 1 && /CHECK: no request recorded/.test(r.stdout || ''), 'hooks.mjs check for a session with no request says so, exit 1', `${r.status} ${(r.stdout || '').slice(0, 200)} ${(r.stderr || '').slice(0, 200)}`);

console.log(failed ? `v2cli-module-test: FAIL (${failed})` : 'v2cli-module-test: ALL PASS');
process.exit(failed ? 1 : 0);
