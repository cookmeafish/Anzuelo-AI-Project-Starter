// Test for the move of the trigger log and the word whitelist out of hooks-main.mjs into tools/hooks/triggers.mjs
// (plan engine-v2-only, 1b CLI). Built-ins only. Run: node tools/starter/triggers-module-test.mjs
import '../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let failed = 0;
const check = (ok, name, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${detail}`}`); if (!ok) failed++; };
const NAMES = ['logTrigger', 'upsetBefore', 'decideTrigger', 'ignoreWord', 'wordChangesSince'];

// 1. the new module exports them
const modFile = path.join(root, 'tools/hooks/triggers.mjs');
const M = fs.existsSync(modFile) ? await import(pathToFileURL(modFile).href) : null;
check(!!M && NAMES.every(n => typeof M[n] === 'function'), `tools/hooks/triggers.mjs exports ${NAMES.join(', ')}`, M ? NAMES.filter(n => typeof M[n] !== 'function').join(', ') : 'no module');

// 2. the old engine body no longer defines them, and re-exports the same objects
const main = fs.readFileSync(path.join(root, 'tools/hooks/hooks-main.mjs'), 'utf8');
const still = [...NAMES, 'triggerRows', 'logWordChange'].filter(n => new RegExp(`(function ${n}\\b|const ${n}\\s*=)`).test(main));
check(!still.length && !/const TRIGGERS\b/.test(main), 'hooks-main.mjs no longer defines the trigger log or the whitelist', still.join(', '));
check(/from '\.\/triggers\.mjs'/.test(main), "hooks-main.mjs imports them from './triggers.mjs'");
const H = await import(pathToFileURL(path.join(root, 'tools/hooks/hooks-main.mjs')).href);
const diff = NAMES.filter(n => !M || H[n] !== M[n]);
check(!diff.length, 'hooks-main.mjs re-exports the same five functions', diff.join(', '));

// 3. the CLI calls the module, not the old body
const cli = fs.readFileSync(path.join(root, 'tools/hooks/cli.mjs'), 'utf8');
check(!/H\.ignoreWord/.test(cli) && /import \{ ignoreWord \} from '\.\/triggers\.mjs'/.test(cli), "cli.mjs calls ignoreWord imported from './triggers.mjs', not H.ignoreWord");

// 4. end to end, in a copy of the engine (its root is where it sits): a logged trigger holding the word is counted
const c = fs.mkdtempSync(path.join(os.tmpdir(), 'triggers-module-'));
try {
  fs.cpSync(path.join(root, 'tools'), path.join(c, 'tools'), { recursive: true, filter: s => !/[\\/](state|starter|node_modules)([\\/]|$)/.test(path.relative(root, s)) });
  fs.writeFileSync(path.join(c, 'tools/hooks/config.json'), '{}\n');
  fs.mkdirSync(path.join(c, 'tools/hooks/state'), { recursive: true });
  fs.writeFileSync(path.join(c, 'tools/hooks/state/triggers.jsonl'), JSON.stringify({ at: new Date().toISOString(), kinds: ['upset'], text: 'that was sick work' }) + '\n');
  const r = spawnSync(process.execPath, [path.join(c, 'tools/hooks/hooks.mjs'), 'ignore-word', 'upset', 'sick'], { cwd: c, encoding: 'utf8', env: { ...process.env, ANZUELO_NO_COMPILE_CACHE: '1', CLAUDE_CODE_SESSION_ID: '' } });
  const cfg = JSON.parse(fs.readFileSync(path.join(c, 'tools/hooks/config.json'), 'utf8'));
  const log = fs.existsSync(path.join(c, 'tools/hooks/state/words-changed.jsonl')) ? fs.readFileSync(path.join(c, 'tools/hooks/state/words-changed.jsonl'), 'utf8') : '';
  check(r.status === 0 && /whitelisted: "sick".*it was in 1 logged trigger\b/.test(r.stdout || '') && cfg.ignoreWords?.upset?.includes('sick') && /"word":"sick"/.test(log),
    'hooks.mjs ignore-word in a copy: whitelist written, the change logged, the logged trigger counted', `${r.status} ${(r.stdout || '').slice(0, 200)} ${(r.stderr || '').slice(0, 300)}`);
} finally { fs.rmSync(c, { recursive: true, force: true }); }

console.log(failed ? `triggers-module-test: FAIL (${failed})` : 'triggers-module-test: ALL PASS');
process.exit(failed ? 1 : 0);
