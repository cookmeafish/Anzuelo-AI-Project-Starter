// Test for plan engine-v2-only 1c-3: hooks.mjs sends the six hook events to tools/hooks/entry.mjs, which runs prompt
// and stop under v2 from tools/hooks/events.mjs without loading the old engine body (hooks-main.mjs), and every other
// event through hooks-main's runEvent, once. Built-ins only. Run: node tools/starter/entry-test.mjs
import '../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const hooks = path.join(root, 'tools/hooks');
let failed = 0;
const check = (ok, name, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${String(detail).slice(0, 400)}`}`); if (!ok) failed++; };
const EVENTS = ['session', 'prompt', 'pretool', 'posttool', 'stop', 'subagentstop'];

// 1. the entry exists, and hooks.mjs sends the six events to it (anything else still goes to hooks-main.mjs)
const entry = path.join(hooks, 'entry.mjs'), entrySrc = fs.existsSync(entry) ? fs.readFileSync(entry, 'utf8') : '';
const hooksSrc = fs.readFileSync(path.join(hooks, 'hooks.mjs'), 'utf8');
check(!!entrySrc && /runEvent\(/.test(entrySrc) && /ANZUELO_DISPATCH/.test(entrySrc) && /from '\.\/events\.mjs'/.test(entrySrc), 'tools/hooks/entry.mjs exists, takes events.mjs, and runs other events through runEvent with ANZUELO_DISPATCH set');
check(/entry\.mjs/.test(hooksSrc) && /hooks-main\.mjs/.test(hooksSrc), 'hooks.mjs routes hook events to entry.mjs and the rest to hooks-main.mjs');

// 2. each event gives the same output through hooks.mjs as through hooks-main.mjs itself (the old path), as claude-code
// (for pretool both sides run pretool.mjs since plan 1c-5, so this proves only that the two entries agree; the move
// itself was proven by replaying every recorded pretool call before and after, 2026-12-16)
const tag = `entrytest${process.pid}`;
const input = (ev, sid) => JSON.stringify({ session_id: sid, transcript_path: path.join(root, '.cache', 'no-such-transcript.jsonl'), cwd: root,
  hook_event_name: ev, prompt: 'what does the audit check?', tool_name: 'Read', tool_input: { file_path: path.join(root, 'README.md') }, tool_response: {}, stop_hook_active: false, last_assistant_message: 'It checks the layout.' });
// (loads are seen through a module hook: HM=1 on stderr when hooks-main.mjs was loaded)
const watch = `data:text/javascript,import { registerHooks } from "node:module"; let hm = 0; registerHooks({ resolve(s, c, next) { const r = next(s, c); if (/hooks-main\\.mjs$/.test(r.url)) hm = 1; return r; } }); process.on("exit", () => process.stderr.write("\\nHM=" + hm + "\\n"));`;
const run = (file, ev, sid) => { const r = spawnSync(process.execPath, ['--import', watch, path.join(hooks, file), ev], { cwd: root, encoding: 'utf8', input: input(ev, sid), env: { ...process.env, CLAUDE_PROJECT_DIR: root, ANZUELO_NO_COMPILE_CACHE: '1' }, timeout: 120000 });
  return { status: r.status, out: (r.stdout || '').split(sid).join('SID').trim(), hm: /\nHM=1\n/.test(r.stderr || ''), err: (r.stderr || '').replace(/\nHM=\d\n/, '').slice(0, 300) }; };
const once = out => { if (!out) return true; try { JSON.parse(out); return true; } catch { return false; } };
const results = {};
try {
  for (const ev of EVENTS) {
    const old = run('hooks-main.mjs', ev, `${tag}a${ev}`), now = run('hooks.mjs', ev, `${tag}b${ev}`);
    results[ev] = now;
    check(now.status === 0 && old.status === 0 && now.out === old.out, `${ev}: the same output through hooks.mjs as through hooks-main.mjs`, JSON.stringify({ old: [old.status, old.out.slice(0, 150), old.err], now: [now.status, now.out.slice(0, 150), now.err] }));
    check(once(now.out), `${ev}: the event runs once (one JSON answer at most, never two)`, now.out.slice(0, 300));
  }
  check(/"hookEventName":"UserPromptSubmit"/.test(results.prompt?.out || ''), 'prompt: the reminder reaches the agent as UserPromptSubmit context', results.prompt?.out.slice(0, 200));
  // 3. prompt, stop and pretool never load hooks-main.mjs (pretool: about 13 ms of every tool call, plan 1c-5; so the
  // gain cannot quietly come back); posttool still does (so the watch itself is proven to see a load)
  check(results.prompt && !results.prompt.hm && results.stop && !results.stop.hm && results.pretool && !results.pretool.hm, 'prompt, stop and pretool run without loading hooks-main.mjs', JSON.stringify({ prompt: results.prompt?.hm, stop: results.stop?.hm, pretool: results.pretool?.hm }));
  check(!!results.posttool?.hm, 'posttool still loads hooks-main.mjs (the watch sees a load when there is one)', JSON.stringify(results.posttool));
  // 4. a command that is not an event still answers from hooks-main.mjs (the usage text, exit 1)
  const odd = spawnSync(process.execPath, [path.join(hooks, 'hooks.mjs'), 'no-such-command'], { cwd: root, encoding: 'utf8', input: '' });
  check(odd.status === 1 && /usage: node tools\/hooks\/hooks\.mjs/.test(odd.stdout), 'a command that is not an event still gets the usage text from hooks-main.mjs', `${odd.status} ${odd.stdout.slice(0, 120)}`);
  // 5. a body that cannot load is never silent: an event exits 1 (the host shows the error), a stop blocks once with it
  // (a module hook makes hooks-main.mjs, and the end check v2/end.mjs that a stop loads, throw as they load. Lesson
  // (review, 2026-12-14): the entry exited 0 and hid it)
  const broken = `data:text/javascript,import { registerHooks } from "node:module"; registerHooks({ load(u, c, next) { return /(hooks-main|pretool|v2\\/end)\\.mjs$/.test(u) ? { format: "module", source: "throw new Error('body-broken-on-purpose')", shortCircuit: true } : next(u, c); } });`;
  const crash = (ev, extra = {}) => spawnSync(process.execPath, ['--import', broken, path.join(hooks, 'hooks.mjs'), ev], { cwd: root, encoding: 'utf8', input: JSON.stringify({ session_id: `${tag}c`, ...extra }), env: { ...process.env, CLAUDE_PROJECT_DIR: root, ANZUELO_NO_COMPILE_CACHE: '1' }, timeout: 120000 });
  const pre = crash('pretool'), post = crash('posttool'), st = crash('stop');
  for (const [ev, r] of [['pretool', pre], ['posttool', post]])
    check(r.status === 1 && /body-broken-on-purpose/.test(r.stderr), `${ev}: a hook event whose engine body cannot load exits 1 with the error (never a quiet 0)`, `${r.status} ${r.stderr.slice(0, 200)}`);
  check(st.status === 0 && /"decision":"block"/.test(st.stdout) && /CRASHED \(body-broken-on-purpose\)/.test(st.stdout), 'a stop whose engine body cannot load blocks once, naming the error', `${st.status} ${st.stdout.slice(0, 200)}`);
  // (a safety guard that cannot load blocks one call per session with the error, then calls go on: REQ crash-visible,
  // AGENTS.md "a crashing hook blocks once with the error, so it gets fixed". It had no test, and it only told the
  // agent and let the call through; oversight, 2026-12-16)
  const guardBroken = broken.replace('(hooks-main|pretool|v2\\/end)', 'v2\\/guard');
  const gcrash = () => spawnSync(process.execPath, ['--import', guardBroken, path.join(hooks, 'hooks.mjs'), 'pretool'], { cwd: root, encoding: 'utf8', input: JSON.stringify({ session_id: `${tag}g`, tool_name: 'Read', tool_input: { file_path: 'README.md' } }), env: { ...process.env, CLAUDE_PROJECT_DIR: root, ANZUELO_NO_COMPILE_CACHE: '1' }, timeout: 120000 });
  const g1 = gcrash(), g2 = gcrash();
  check(guardBroken !== broken && g1.status === 0 && /"permissionDecision":"deny"/.test(g1.stdout) && /CRASHED \(body-broken-on-purpose\): no safety guard runs/.test(g1.stdout) && /\[hooks guard\] error/.test(g1.stderr) && g2.status === 0 && !/CRASHED|deny/.test(g2.stdout),
    'a guard that cannot load blocks the first call of the session with the error (the agent is asked to tell the user), and later calls go on', JSON.stringify({ g1: [g1.status, g1.stdout.slice(0, 160)], g2: [g2.status, g2.stdout.slice(0, 160)] }));
  // 6. the engine list (what every upgrade copies) holds entry.mjs, found by following hooks.mjs's imports
  const eng = spawnSync(process.execPath, [path.join(root, 'tools/new-project.mjs'), '--engine-files'], { cwd: root, encoding: 'utf8' });
  check(/"tools\/hooks\/entry\.mjs"/.test(eng.stdout), 'the engine file list holds tools/hooks/entry.mjs, so an upgrade copies it', eng.stdout.slice(0, 120));
} finally {
  // (the made-up sessions' state files, if any were written)
  for (const d of [path.join(hooks, 'state'), path.join(root, '.cache')]) try { for (const f of fs.readdirSync(d)) if (f.includes(tag)) fs.rmSync(path.join(d, f), { recursive: true, force: true }); } catch { }
}

console.log(failed ? `entry-test: FAIL (${failed})` : 'entry-test: ALL PASS');
process.exit(failed ? 1 : 0);
