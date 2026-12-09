#!/usr/bin/env node
// Starter-only. Replays every real-turn fixture through the hooks as Claude Code calls them, in fresh projects of each
// layout (plain; the engine in .anzuelo/engine; both in a folder whose name has a space), and compares what the user
// would see with what the user saw (the fixture's expected output, scrubbed the same way).
// (docs/plans/2026-11-13-real-turn-suite.md, Task 2)
//   node tools/starter/real-turns/run.mjs [<fixtures dir>] [--keep]
//   node tools/starter/real-turns/run.mjs --project <dir>   (after an upgrade: replay in that project, name what broke)
// Prints REAL TURNS: PASS (n) or one FAIL line per fixture and layout; exit 1 on any FAIL.
import { blockingStdio } from '../../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
blockingStdio(); // (stdout and stderr blocking: process.exit() never cuts long output; see hidewin.mjs)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { engineVocab, scrub } from './record.mjs';

const STARTER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const args = process.argv.slice(2), dir = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--project') || path.join(STARTER, 'tools/starter/real-turns/fixtures');
const env = { ...process.env }; for (const k of ['ANZUELO_ROOT', 'CLAUDECODE', 'CLAUDE_PROJECT_DIR', 'CLAUDE_CODE_SESSION_ID']) delete env[k];
const run = (cmd, a, o = {}) => spawnSync(cmd, a, { encoding: 'utf8', env, maxBuffer: 64 << 20, timeout: 300000, ...o });

// (the projects, made once per run: a plain new project, and an established folder with the engine installed in .anzuelo/engine)
function projects(base) {
  const plain = path.join(base, 'plain project'), inst = path.join(base, 'installed project');
  run(process.execPath, [path.join(STARTER, 'tools/new-project.mjs'), plain, '--name', 'Sample', '--git']);
  fs.mkdirSync(inst, { recursive: true }); fs.writeFileSync(path.join(inst, 'README.md'), '# Sample app\n');
  const g = (...a) => run('git', a, { cwd: inst }); g('init', '-q'); g('add', '-A'); g('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--no-verify', '-m', 'app');
  run(process.execPath, [path.join(STARTER, 'tools/starter.mjs'), 'install', inst, '--private', 'no', '--gitignore', 'no'], { cwd: STARTER });
  return { plain, installed: inst };
}

// (what the user sees from each kind of hook output)
const shown = (kind, out) => { let j = {}; try { j = JSON.parse(out.stdout || '{}'); } catch { }
  return kind === 'hook_system_message' ? j.systemMessage || ''
    : kind === 'hook_additional_context' ? j.hookSpecificOutput?.additionalContext || ''
    : j.reason || j.hookSpecificOutput?.permissionDecisionReason || String(out.stderr || ''); };

export function replay(fx, proj, vocab) {
  const hooks = [path.join(proj, '.anzuelo/engine/tools/hooks/hooks.mjs'), path.join(proj, 'tools/hooks/hooks.mjs')].find(f => fs.existsSync(f));
  if (!hooks) return { ok: false, why: 'no engine in the project' };
  const tp = path.join(os.tmpdir(), `anzuelo-rt-${process.pid}-${Date.now()}.jsonl`);
  fs.writeFileSync(tp, fx.rows.map(r => JSON.stringify(r)).join('\n') + '\n');
  try {
    const out = run(process.execPath, [hooks, fx.event], { cwd: proj, input: JSON.stringify({ ...fx.input, transcript_path: tp, cwd: proj }), env: { ...env, CLAUDE_PROJECT_DIR: proj } });
    const got = scrub(shown(fx.expected.kind, out), vocab).trim(), want = String(fx.expected.content).trim();
    return { ok: got === want, got, want };
  } finally { fs.rmSync(tp, { force: true }); }
}

// An expected output changes only in a commit whose message names the behavior: each later commit to a fixture must.
export function unnamedChanges(repo, dir, files) {
  const out = [];
  for (const f of files) { const b = f.slice(0, -5), log = run('git', ['log', '--diff-filter=M', '--format=%h %s', '--', path.join(dir, f)], { cwd: repo }).stdout || '';
    for (const l of log.split('\n').filter(Boolean)) if (!l.includes(b)) out.push(`FAIL  ${b}: commit ${l.slice(0, 7)} changed the fixture without naming the behavior in its message`); }
  return out;
}
// (each fixture's behavior as the contract words it, so a failure in a project says what the user would lose)
const behaviorText = () => { const m = new Map(); try { for (const l of fs.readFileSync(path.join(STARTER, 'tools/starter/user-contract.md'), 'utf8').split('\n')) { const c = l.split('|').map(x => x.trim()); if (c.length > 3) for (const f of c[2].split(/[,\s]+/)) m.set(f, c[1]); } } catch { } return m; };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // --self-test: the commit-message rule in a temp repo with no hooks; a change named passes, one unnamed fails
  if (args.includes('--self-test')) { const r = fs.mkdtempSync(path.join(os.tmpdir(), 'anzuelo-rt-git-')), g = (...a) => run('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: r }), fx = path.join(r, 'fx', 'a-fixture.json');
    try { g('init', '-q'); fs.mkdirSync(path.dirname(fx)); fs.writeFileSync(fx, '{"v":1}'); g('add', '-A'); g('commit', '-q', '-m', 'first');
      const named = () => { fs.writeFileSync(fx, `{"v":${Date.now()}}`); g('commit', '-q', '-am', 'a-fixture: the line changed'); };
      named(); const ok = unnamedChanges(r, path.join(r, 'fx'), ['a-fixture.json']).length === 0;
      fs.writeFileSync(fx, '{"v":0}'); g('commit', '-q', '-am', 'a tweak'); const bad = unnamedChanges(r, path.join(r, 'fx'), ['a-fixture.json']);
      const pass = ok && bad.length === 1 && /without naming/.test(bad[0]); console.log(`RUN SELF-TEST: ${pass ? 'PASS' : `FAIL (named ok: ${ok}; unnamed: ${JSON.stringify(bad)})`}`); process.exit(pass ? 0 : 1);
    } finally { fs.rmSync(r, { recursive: true, force: true }); } }
  // --project <dir>: the post-upgrade check, in that project and through its own hooks (plan real-turn suite, Task 4)
  const pi = args.indexOf('--project'), inProject = pi >= 0 ? path.resolve(args[pi + 1] || '.') : '';
  if (inProject) { const fdir = path.join(STARTER, 'tools/starter/real-turns/fixtures'), names = behaviorText(), vocab = engineVocab(), broke = [];
    const fl = fs.existsSync(fdir) ? fs.readdirSync(fdir).filter(f => f.endsWith('.json')).sort() : [];
    for (const f of fl) { const fx = JSON.parse(fs.readFileSync(path.join(fdir, f), 'utf8')), r = replay(fx, inProject, vocab);
      if (!r.ok) broke.push(`BROKE here: ${names.get(f.slice(0, -5)) || fx.behavior} (fixture ${fx.behavior}${r.why ? `: ${r.why}` : ''})`); }
    console.log(broke.length ? `${broke.join('\n')}\nREAL TURNS: FAIL (${broke.length} of ${fl.length})` : `REAL TURNS: PASS (${fl.length})`);
    process.exit(broke.length ? 1 : 0); }
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort() : [];
  if (!files.length) { console.log(`REAL TURNS: no fixtures in ${dir}`); process.exit(1); }
  const fails = unnamedChanges(STARTER, dir, files);
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'anzuelo rt ')), vocab = engineVocab();
  try {
    const ps = projects(base);
    for (const f of files) { const fx = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      for (const [layout, p] of Object.entries(ps)) { const r = replay(fx, p, vocab);
        if (!r.ok) fails.push(`FAIL  ${fx.behavior} (${layout}): ${r.why || `saw ${JSON.stringify(r.got.slice(0, 160))}, expected ${JSON.stringify(r.want.slice(0, 160))}`}`); } }
  } finally { if (!args.includes('--keep')) fs.rmSync(base, { recursive: true, force: true }); }
  console.log(fails.length ? `${fails.join('\n')}\nREAL TURNS: FAIL (${fails.length} of ${files.length * 2})` : `REAL TURNS: PASS (${files.length * 2})`);
  process.exit(fails.length ? 1 : 0);
}
