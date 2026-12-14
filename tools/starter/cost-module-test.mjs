// Test for the move of the cost command out of hooks-main.mjs into tools/hooks/cost.mjs (plan engine-v2-only, 1b CLI).
// Built-ins only. Run: node tools/starter/cost-module-test.mjs
import '../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let failed = 0;
const check = (ok, name, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${detail}`}`); if (!ok) failed++; };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cost-module-'));
try {
  const tp = path.join(dir, 's1.jsonl'), at = s => `2026-10-01T10:${String(s).padStart(2, '0')}:00.000Z`;
  const u = (id, s, tools = 0) => ({ type: 'assistant', timestamp: at(s), message: { id, content: [{ type: 'text', text: 'x' }, ...Array(tools).fill({ type: 'tool_use', name: 'Bash', input: {} })], usage: { input_tokens: 10, cache_read_input_tokens: 1000, cache_creation_input_tokens: 100, output_tokens: 50 } } });
  const rows = [{ type: 'user', timestamp: at(0), message: { content: 'build the export' } }, u('m1', 1, 2), u('m1', 1), u('m2', 3, 1),
    { type: 'user', timestamp: at(4), message: { content: 'Another Claude session sent a message:\n<agent-message from="a1b2">[Subagent hand-back] The text below is the final report of a subagent this session delegated to.\nDone.</agent-message>' } },
    { type: 'user', timestamp: at(5), isCompactSummary: true, message: { content: 'This session is being continued from a previous conversation' } }, u('m3', 6),
    { type: 'user', timestamp: at(10), message: { content: 'what took so long?' } }, u('m4', 12)];
  fs.writeFileSync(tp, rows.map(r => JSON.stringify(r)).join('\n') + '\n');
  fs.mkdirSync(path.join(dir, 's1', 'subagents'), { recursive: true });
  fs.writeFileSync(path.join(dir, 's1', 'subagents', 'agent-a.jsonl'), JSON.stringify(u('h1', 2)) + '\n');

  const modFile = path.join(root, 'tools/hooks/cost.mjs');
  const M = fs.existsSync(modFile) ? await import(pathToFileURL(modFile).href) : null;
  check(!!M && typeof M.costOf === 'function' && typeof M.cmdCost === 'function' && typeof M.hookedSession === 'function', 'tools/hooks/cost.mjs exports costOf, cmdCost and hookedSession');
  const [a, b] = M ? M.costOf(tp, 5) : [];
  check(!!(a && b && a.prompt === 'build the export' && a.tools === 3 && a.read === 3000 && a.out === 150 && a.end - a.at === 6 * 60000 && a.helpers === 1 && a.helperTokens === 160 && a.helperRead === 1000
    && b.prompt === 'what took so long?' && b.read === 1000 && b.helpers === 0), 'costOf from cost.mjs: per request, streamed message once, compaction continues, helper tokens, hand-back starts no request', JSON.stringify([a, b]).slice(0, 300));

  const main = fs.readFileSync(path.join(root, 'tools/hooks/hooks-main.mjs'), 'utf8');
  check(!/function (costOf|cmdCost|eachLine|hookedSession)\b/.test(main), 'hooks-main.mjs no longer defines costOf, cmdCost, eachLine or hookedSession');
  check(/from '\.\/cost\.mjs'/.test(main), "hooks-main.mjs imports what it needs from './cost.mjs'");
  const H = await import(pathToFileURL(path.join(root, 'tools/hooks/hooks-main.mjs')).href);
  check(typeof H.costOf === 'function' && typeof H.cmdCost === 'function', 'hooks-main.mjs still exports costOf and cmdCost (re-exported)');

  const cli = fs.readFileSync(path.join(root, 'tools/hooks/cli.mjs'), 'utf8');
  check(!/H\.cmdCost/.test(cli) && /from '\.\/cost\.mjs'/.test(cli), "cli.mjs calls cmdCost imported from './cost.mjs', not H.cmdCost");

  const r = spawnSync(process.execPath, [path.join(root, 'tools/hooks/hooks.mjs'), 'cost', '--transcript', tp], { cwd: root, encoding: 'utf8', env: { ...process.env, ANZUELO_NO_COMPILE_CACHE: '1' } });
  check(r.status === 0 && /\| Started \| Minutes \| Tool calls \|/.test(r.stdout) && /build the export/.test(r.stdout) && /what took so long\?/.test(r.stdout), 'hooks.mjs cost --transcript prints the table, exit 0', `${r.status} ${(r.stdout || '').slice(0, 200)} ${(r.stderr || '').slice(0, 200)}`);
} finally { fs.rmSync(dir, { recursive: true, force: true }); }

console.log(failed ? `cost-module-test: FAIL (${failed})` : 'cost-module-test: ALL PASS');
process.exit(failed ? 1 : 0);
