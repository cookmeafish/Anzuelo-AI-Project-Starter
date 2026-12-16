// Test for tools/starter/routing-replay.mjs (plan engine-v2-only, Task 3): on a made-up transcript it counts the turns,
// what each opened, and which work turns the planned end check would ask, with the filters; and its output never holds
// the request text (only counts and runbook names are kept). Built-ins only. Run: node tools/starter/routing-replay-test.mjs
import '../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let failed = 0;
const check = (ok, name, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${detail}`}`); if (!ok) failed++; };

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'routing-replay-test-'));
try {
  // a session in the starter itself (its runbooks: plan, summarize, ...), as the host writes it
  const folder = path.join(home, '.claude', 'projects', root.replace(/[^A-Za-z0-9]/g, '-'));
  fs.mkdirSync(folder, { recursive: true });
  const user = text => ({ type: 'user', promptSource: 'typed', message: { role: 'user', content: text } });
  const tool = (name, input) => ({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', name, input }] } });
  const lines = [
    user('please plan the zephyrine migration in steps'), tool('Read', { file_path: path.join(root, 'docs/playbooks/plan.md') }), tool('Write', { file_path: '/x/plan.md' }),
    user('Resumed after a restart. Continue where you left off.'), tool('Edit', { file_path: '/x/a.txt' }),
    user('build the quillwort page with a sortable table'), tool('Edit', { file_path: '/x/b.txt' }),
    user('how is the quillwort page going'),
    { type: 'user', isMeta: true, message: { content: 'a hook note' } },
    { type: 'user', message: { content: [{ type: 'tool_result', content: 'ok' }] } },
  ];
  fs.writeFileSync(path.join(folder, 's1.jsonl'), lines.map(l => JSON.stringify(l)).join('\n') + '\n');
  const r = spawnSync(process.execPath, [path.join(root, 'tools/starter/routing-replay.mjs'), '--project', root, '--json'], { env: { ...process.env, HOME: home, USERPROFILE: home }, encoding: 'utf8', timeout: 120000 });
  let out = null; try { out = JSON.parse(r.stdout); } catch { }
  const c = out?.rows?.[0] || {};
  check(r.status === 0 && c.turns === 4, 'each request the user typed is one turn (hook notes and tool results are not)', `${r.status} ${JSON.stringify(c)} ${(r.stderr || '').slice(0, 300)}`);
  check(c.openedAny === 1 && c.work === 3, 'the runbook a turn read counts as opened; an edit or a write makes it work', JSON.stringify(c));
  check(c.asked === 2 && c.askedAfterFilters === 1, 'work that opened no runbook is asked; a resume message is filtered out, a new task is not', JSON.stringify(c));
  check(!/zephyrine|quillwort|sortable|Resumed/i.test(r.stdout + r.stderr), 'the output holds no request text', (r.stdout + r.stderr).slice(0, 300));
  const s = spawnSync(process.execPath, [path.join(root, 'tools/starter/routing-replay.mjs'), '--project', root, '--sample', 'filtered', '5'], { env: { ...process.env, HOME: home, USERPROFILE: home }, encoding: 'utf8', timeout: 120000 });
  check(/quillwort/.test(s.stderr) && !/quillwort/.test(s.stdout), 'a sample for judging goes to the terminal (stderr) only, never into the counts', `${s.stdout.slice(0, 200)} | ${s.stderr.slice(0, 200)}`);
} finally { fs.rmSync(home, { recursive: true, force: true }); }

console.log(failed ? `routing-replay-test: FAIL (${failed})` : 'routing-replay-test: ALL PASS');
process.exit(failed ? 1 : 0);
