#!/usr/bin/env node
// rules-split.mjs: a dry run changes nothing; --apply moves each big project section word for word into docs/rules/,
// leaves its heading and one pointer line, keeps the engine's sections and small ones, ignores a heading inside a code
// fence, never overwrites an existing rules file, and updates a twin AGENTS.md. Invented content only.
import '../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const TOOL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'rules-split.mjs');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'anzuelo-tests-rulessplit-'));
let failed = 0;
const report = (ok, name, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${String(detail).slice(0, 300)}`}`); };
try {
  const big = Array.from({ length: 60 }, (_, i) => `- the lantern shelf keeps item ${i} beside the copper kettle`).join('\n');
  const fenced = '```\n## not a heading inside a fence\n```';
  const text = `# Project\n\nintro line\n\n## Hard rules (each has a check)\n${big}\n\n## Lantern shelf notes\n${big}\n${fenced}\n\n## Small notes\n- one line\n`;
  fs.writeFileSync(path.join(T, 'CLAUDE.md'), text); fs.writeFileSync(path.join(T, 'AGENTS.md'), text);
  fs.mkdirSync(path.join(T, 'docs', 'rules'), { recursive: true }); fs.writeFileSync(path.join(T, 'docs', 'rules', 'lantern-shelf-notes.md'), 'kept\n');
  const run = (...a) => spawnSync(process.execPath, [TOOL, '--budget-kb', '1', ...a], { cwd: T, encoding: 'utf8', windowsHide: true });
  const dry = run();
  report(dry.status === 0 && fs.readFileSync(path.join(T, 'CLAUDE.md'), 'utf8') === text && /would move .*Lantern shelf notes/.test(dry.stdout) && !/Hard rules|Small notes/.test(dry.stdout.split('\n').filter(l => /would move/.test(l)).join('\n')),
    'rules-split: a dry run changes nothing and plans only the big project section', dry.stdout + dry.stderr);
  const ap = run('--apply'), now = fs.readFileSync(path.join(T, 'CLAUDE.md'), 'utf8'), moved = path.join(T, 'docs', 'rules', 'lantern-shelf-notes-2.md');
  const body = fs.existsSync(moved) ? fs.readFileSync(moved, 'utf8') : '';
  report(ap.status === 0 && fs.readFileSync(path.join(T, 'docs', 'rules', 'lantern-shelf-notes.md'), 'utf8') === 'kept\n' && body.includes(big) && body.includes(fenced)
    && now.includes('## Lantern shelf notes\nRead docs/rules/lantern-shelf-notes-2.md before working on this.') && !now.includes('item 59 beside the copper kettle\n```')
    && now.includes(`## Hard rules (each has a check)\n${big}`) && now.includes('## Small notes\n- one line') && now.length < text.length - big.length + 200,
    'rules-split: --apply moves the big section word for word (its fenced lines too), leaves one pointer line, keeps the engine and small sections, and never overwrites an existing rules file', ap.stdout + ap.stderr);
  report(fs.readFileSync(path.join(T, 'AGENTS.md'), 'utf8') === now, 'rules-split: a twin AGENTS.md gets the same text');
  // (the owner's rules stay loaded: a dated line, a NEVER/MUST line, and the line a requirements row points at stay in
  // the loaded part word for word; the moved file keeps them too; --check passes, and fails for a row whose line goes)
  const R = path.join(T, 'r'); fs.mkdirSync(path.join(R, 'docs', 'checks'), { recursive: true });
  const dated = '- 2026-12-01: lanterns are lit from the left (the owner)', never = 'Kettles NEVER sit on the top shelf.', pointed = '- the pewter mugs hang by size, smallest first';
  const notes = `# P\n\n## Hard rules\n- one\n\n## Shelf care\n${big}\n${dated}\n${never}\n${pointed}\n`;
  fs.writeFileSync(path.join(R, 'CLAUDE.md'), notes);
  const req = rs => fs.writeFileSync(path.join(R, 'docs', 'checks', 'user-requirements.md'), `| # | Date | What | Rule / doc | REQ tag |\n|---|---|---|---|---|\n${rs.join('\n')}\n`);
  req(['| 1 | 2026-12-01 | a hard rule | 3 | x |', '| 2 | 2026-12-02 | mugs by size | CLAUDE.md: the pewter mugs hang by size | doc |', '| 3 | 2026-12-03 | setup | SETUP-PROMPT.md | doc |']);
  const runR = (...a) => spawnSync(process.execPath, [TOOL, '--budget-kb', '1', ...a], { cwd: R, encoding: 'utf8', windowsHide: true });
  const ck = runR('--check'), ap2 = runR('--apply'), loaded = fs.readFileSync(path.join(R, 'CLAUDE.md'), 'utf8'), mv = path.join(R, 'docs', 'rules', 'shelf-care.md');
  report(ck.status === 0 && /0 would lose/.test(ck.stdout) && ap2.status === 0 && [dated, never, pointed].every(l => loaded.includes(`## Shelf care\n`) && loaded.includes(l)) && !loaded.includes('item 59')
    && fs.existsSync(mv) && [dated, never, pointed].every(l => fs.readFileSync(mv, 'utf8').includes(l)),
    "rules-split: the owner's rules stay loaded: a dated line, a NEVER line and a line a requirements row points at stay word for word, the detail moves, and --check passes", ck.stdout + ap2.stdout + loaded.slice(0, 300));
  // (shaped like a real project's notes: a starred principle, a topic index of links, a dated owner rule, a section of
  // rules only, and two plain ones. Only plain detail moves, biggest first, and only until the whole load is under the
  // budget; file names are short and clean. Lesson (a project's dry run, 2026-12-20): it would have moved the index and
  // the starred sections, under names like "-the-qa-rule-...")
  const E = path.join(T, 'e'); fs.mkdirSync(E);
  const filler = (w, n) => Array.from({ length: n }, (_, i) => `- ${w} note ${i} about the lantern rack and its brass hooks`).join('\n');
  const shaped = ['# Notes', '', '## ⭐ THE QA RULE: check three times (the owner: "check it all")', filler('qa', 30), '',
    '## — The topic index: read the file for your task', ...Array.from({ length: 30 }, (_, i) => `- [Topic ${i}](docs/rules/topic-${i}.md): when you touch part ${i}`), '',
    '## Shelf labels (owner, 2026-11-15)', filler('label', 20), '', '## Testing', ...Array.from({ length: 20 }, (_, i) => `- Every change ${i} MUST pass its test first.`), '',
    '## Version: bump it', filler('version', 25), '', '## — Design notes: the long ones', filler('design', 60), ''].join('\n');
  fs.writeFileSync(path.join(E, 'CLAUDE.md'), shaped);
  const runE = (...a) => spawnSync(process.execPath, [TOOL, ...a], { cwd: E, encoding: 'utf8', windowsHide: true });
  const kb = Buffer.byteLength(shaped) / 1024, ex = runE('--budget-kb', String(Math.ceil(kb - 2)), '--apply'), after = fs.readFileSync(path.join(E, 'CLAUDE.md'), 'utf8');
  const files = fs.existsSync(path.join(E, 'docs', 'rules')) ? fs.readdirSync(path.join(E, 'docs', 'rules')) : [];
  report(ex.status === 0 && files.join() === 'design-notes.md' && ['qa note 29', 'Topic 29', 'label note 19', 'change 19 MUST', 'version note 24'].every(s => after.includes(s)) && !after.includes('design note 59'),
    'rules-split: on notes shaped like a real project, a starred principle, a topic index, a dated owner rule and a rules-only section stay; only the biggest plain section moves, under a short clean name, and moving stops once under the budget', `${files.join()} | ${ex.stdout.slice(0, 400)}`);
} finally { fs.rmSync(T, { recursive: true, force: true }); }
console.log(failed ? `rules-split-test: ${failed} failed` : 'rules-split-test: ALL PASS');
process.exit(failed ? 1 : 0);
