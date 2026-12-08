#!/usr/bin/env node
// Starter-only. Replays every real-turn fixture through the hooks as Claude Code calls them, in fresh projects of each
// layout (plain; the engine in .anzuelo/engine; both in a folder whose name has a space), and compares what the user
// would see with what the user saw (the fixture's expected output, scrubbed the same way).
// (docs/plans/2026-11-13-real-turn-suite.md, Task 2)
//   node tools/starter/real-turns/run.mjs [<fixtures dir>] [--keep]
// Prints REAL TURNS: PASS (n) or one FAIL line per fixture and layout; exit 1 on any FAIL.
import '../../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { engineVocab, scrub } from './record.mjs';

const STARTER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const args = process.argv.slice(2), dir = args.find(a => !a.startsWith('--')) || path.join(STARTER, 'tools/starter/real-turns/fixtures');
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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort() : [];
  if (!files.length) { console.log(`REAL TURNS: no fixtures in ${dir}`); process.exit(1); }
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'anzuelo rt ')), vocab = engineVocab(), fails = [];
  try {
    const ps = projects(base);
    for (const f of files) { const fx = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      for (const [layout, p] of Object.entries(ps)) { const r = replay(fx, p, vocab);
        if (!r.ok) fails.push(`FAIL  ${fx.behavior} (${layout}): ${r.why || `saw ${JSON.stringify(r.got.slice(0, 160))}, expected ${JSON.stringify(r.want.slice(0, 160))}`}`); } }
  } finally { if (!args.includes('--keep')) fs.rmSync(base, { recursive: true, force: true }); }
  console.log(fails.length ? `${fails.join('\n')}\nREAL TURNS: FAIL (${fails.length} of ${files.length * 2})` : `REAL TURNS: PASS (${files.length * 2})`);
  process.exit(fails.length ? 1 : 0);
}
