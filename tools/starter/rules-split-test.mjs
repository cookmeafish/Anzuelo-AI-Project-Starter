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
  const run = (...a) => spawnSync(process.execPath, [TOOL, ...a], { cwd: T, encoding: 'utf8', windowsHide: true });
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
} finally { fs.rmSync(T, { recursive: true, force: true }); }
console.log(failed ? `rules-split-test: ${failed} failed` : 'rules-split-test: ALL PASS');
process.exit(failed ? 1 : 0);
