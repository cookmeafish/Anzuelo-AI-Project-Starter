#!/usr/bin/env node
// A public copy of this project: its tracked files without the private half, made only when the publish check refuses
// nothing (parts to check are listed). Read-only for the project; writes only the new folder. It never pushes, and the
// copy carries no git history.
//   node tools/public-copy.mjs <new folder outside the project>
import './hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { publishCheck, privateDirOf, privateNameMasker } from './hooks/publish.mjs';

const dest = process.argv[2];
if (!dest) { console.log('usage: node tools/public-copy.mjs <new folder outside the project>'); process.exit(2); }
const root = path.resolve(spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).stdout.trim() || process.cwd());
const to = path.resolve(dest), inside = (a, b) => { const r = path.relative(b, a); return !r || (!r.startsWith('..') && !path.isAbsolute(r)); };
if (inside(to, root)) { console.log('public copy: the folder must be outside the project.'); process.exit(2); }
if (fs.existsSync(to) && fs.readdirSync(to).length) { console.log('public copy: the folder must be new or empty.'); process.exit(2); }
const r = publishCheck({ root });
if (r.hits.some(h => h.level === 'refuse')) { console.log(`public copy: not made. Fix or move each refused part first:\n${r.text}`); process.exit(1); }
const pd = privateDirOf(root);
const files = spawnSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).stdout.split('\0').filter(f => f && !inside(path.join(root, f), pd));
// (every file is checked before anything is written: a tracked file deleted on disk never leaves a half-made copy)
const gone = files.filter(f => { try { fs.lstatSync(path.join(root, f)); return false; } catch { return true; } });
if (gone.length) { console.log(`public copy: not made. ${gone.length} tracked file(s) are missing on disk (deleted but not committed): commit or restore them first:\n${gone.map(f => `- ${privateNameMasker(root)(f)}`).join('\n')}`); process.exit(1); } // (a private file name shows by its label)
for (const f of files) {
  const from = path.join(root, f), out = path.join(to, f); fs.mkdirSync(path.dirname(out), { recursive: true });
  if (fs.lstatSync(from).isSymbolicLink()) fs.symlinkSync(fs.readlinkSync(from), out); // (a link stays a link; its target is not copied)
  else fs.copyFileSync(from, out);
}
if (r.text) console.log(r.text);
console.log(`public copy: ${files.length} file(s) copied to the new folder. It carries no git history; review it (and each part listed to check) before publishing.`);
