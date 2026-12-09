#!/usr/bin/env node
// Starter-only, read-only. Renders this project's stored Stop holds (tools/hooks/state/stop-holds.jsonl, gitignored)
// through two engine commits' shortStop and prints counts per form: items, distinct kinds, cut lines, lines per hold,
// jargon hits, median and longest line. No user text: quotes and non-engine paths are masked, and kinds print only as
// counts unless --show-kinds (refused under CI or when stdout is not a terminal, so masked lines never land in a log).
// The holds file is read where it is, never copied; the commits are checked out in temporary worktrees removed at the
// end. Limit: stored holds keep the wording of when they were made, so this measures the shortener and its caps, not
// rewordings (those are pinned by the v2 selftest's KINDS test). (Text audit Task 4, 2026-12-09)
//   node tools/starter/text-replay.mjs --old <commit> [--new <commit>] [--holds <file>] [--show-kinds]
import { blockingStdio } from '../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
blockingStdio(); // (stdout and stderr blocking: process.exit() never cuts long output; see hidewin.mjs)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { lines } from '../hooks/jsonl.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// (the engine words a shown line must not hold; the v2 selftest's KINDS test keeps the same list and checks it matches)
export const JARGON = /tool calls|Issue line|\bhelpers?\b|self-test|\barmed\b|\(task \w+\)|Now \/ Next|\bcold\b|\b(this|the) turn\b|fresh reviewer|--why|node tools\/|STARTER-CHANGELOG|tools\/starter\/|command script|note on an answer/;
export const mask = l => (/^- [^"]{1,60}?: "/.test(l) ? l.slice(0, l.indexOf('"')) + '"…"' + l.slice(l.lastIndexOf('"') + 1) : l)
  .replace(/"[^"\n]*"/g, '"…"').replace(/(?<![\w/])(?!tools\/|docs\/)[\w.-]+(\/[\w.-]+)+\.\w+/g, '<file>');
// (the counts for one rendering of every hold: what a reader would see, per form)
export function stats(reasons, shortStop) {
  const lens = [], perHold = [], kinds = new Map(); let cut = 0, jargon = 0;
  for (const r of reasons) { const ls = String(shortStop(r)).split('\n').filter(l => /^- /.test(l) && !/^- and \d+ more$/.test(l)); perHold.push(ls.length);
    for (const l of ls) { lens.push(l.length); const k = mask(l); kinds.set(k, (kinds.get(k) || 0) + 1);
      if (/…/.test(l.replace(/"[^"]*"/g, ''))) cut++; if (JARGON.test(l.replace(/"[^"]*"/g, '""'))) jargon++; } }
  const s = [...lens].sort((a, b) => a - b);
  return { holds: reasons.length, items: lens.length, kinds: kinds.size, cut, jargon, median: s[s.length >> 1] || 0, longest: s.at(-1) || 0, maxLinesPerHold: Math.max(0, ...perHold), kindList: kinds };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
  const show = args.includes('--show-kinds');
  if (show && (process.env.CI || !process.stdout.isTTY)) { console.error('text-replay: --show-kinds prints masked hold lines, so it runs only in a terminal, never under CI or into a pipe or file'); process.exit(2); }
  const oldRef = opt('--old'), newRef = opt('--new') || 'HEAD', holdsFile = opt('--holds') || path.join(ROOT, 'tools/hooks/state/stop-holds.jsonl');
  if (!oldRef) { console.error('usage: node tools/starter/text-replay.mjs --old <commit> [--new <commit>] [--holds <file>] [--show-kinds]'); process.exit(2); }
  // (read line by line at any size, like every replay tool: tools/hooks/jsonl.mjs)
  const reasons = (() => { if (!fs.existsSync(holdsFile)) return null; const out = []; for (const l of lines(holdsFile)) { try { const r = JSON.parse(l).reason; if (typeof r === 'string') out.push(r); } catch { } } return out; })();
  if (!reasons) { console.error(`text-replay: no stored holds at ${path.relative(ROOT, holdsFile) || holdsFile}`); process.exit(2); }
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'text-replay-')), trees = [];
  const load = async (ref, name) => { const dir = path.join(base, name), r = spawnSync('git', ['-C', ROOT, 'worktree', 'add', '-q', '--detach', dir, ref], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`text-replay: cannot check out ${ref}: ${(r.stderr || '').trim()}`); trees.push(dir);
    return (await import(pathToFileURL(path.join(dir, 'tools/hooks/hooks-main.mjs')).href)).shortStop; };
  let code = 0;
  try {
    const [a, b] = [stats(reasons, await load(oldRef, 'old')), stats(reasons, await load(newRef, 'new'))];
    const row = (n, s) => `${n.padEnd(4)} holds ${s.holds}, items ${s.items}, kinds ${s.kinds}, cut ${s.cut}, jargon ${s.jargon}, median ${s.median}, longest ${s.longest}, max lines per hold ${s.maxLinesPerHold}`;
    console.log(row('old', a)); console.log(row('new', b));
    if (show) for (const [k, n] of [...b.kindList].sort((x, y) => y[1] - x[1])) console.log(`${String(n).padStart(4)}  ${k}`);
  } catch (e) { console.error(String(e.message || e)); code = 1; }
  finally { for (const d of trees) spawnSync('git', ['-C', ROOT, 'worktree', 'remove', '--force', d]); spawnSync('git', ['-C', ROOT, 'worktree', 'prune']); fs.rmSync(base, { recursive: true, force: true }); }
  process.exit(code);
}
