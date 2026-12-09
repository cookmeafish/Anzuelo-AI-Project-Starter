#!/usr/bin/env node
// A public copy of this project: its tracked files as git's index holds them (never unstaged edits), without the
// private half. It is written to a temporary folder beside the destination, the publish check runs on that copy as
// written (with this project's private lists), and only then is it moved into place; a refusal removes it. Flags are
// listed and also written to <dest>.flags.txt, outside the copy, for the request for the owner's OK to publish.
// Read-only for the project; it never pushes, and the copy carries no git history.
//   node tools/public-copy.mjs <new folder outside the project>
import './hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { publishCheck, privateDirOf, privateNameMasker } from './hooks/publish.mjs';

const say = (code, msg) => { console.log(msg); process.exit(code); };
const dest = process.argv[2];
if (!dest) say(2, 'usage: node tools/public-copy.mjs <new folder outside the project>');
const git = (args, opts = {}) => spawnSync('git', args, { cwd: root, maxBuffer: 1 << 30, ...opts });
const root = path.resolve(spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).stdout.trim() || process.cwd());
const inside = (a, b) => { const r = path.relative(b, a); return !r || (!r.startsWith('..') && !path.isAbsolute(r)); };
// (the real place of a path, through any symlink on the way, even when its last parts do not exist yet)
const real = p => { let head = path.resolve(p), tail = ''; for (;;) { try { return path.join(fs.realpathSync(head), tail); } catch { } const up = path.dirname(head); if (up === head) return path.resolve(p); tail = path.join(path.basename(head), tail); head = up; } };
const pd = privateDirOf(root), gitDirs = String(git(['rev-parse', '--path-format=absolute', '--git-dir', '--git-common-dir'], { encoding: 'utf8' }).stdout || '').split(/\r?\n/).filter(Boolean);
const to = path.resolve(dest), toReal = real(to);
// (the destination is never in the project, its private half or the repository, reached directly or through a link)
for (const [where, what] of [[root, 'outside the project'], [pd, 'outside the private half'], ...gitDirs.map(g => [g, 'outside the repository folder'])])
  if (inside(to, where) || inside(toReal, real(where))) say(2, `public copy: the folder must be ${what}.`);
if (fs.existsSync(to) && fs.readdirSync(to).length) say(2, 'public copy: the folder must be new or empty.');

const mask = privateNameMasker(root);
const entries = String(git(['ls-files', '-s', '-z'], { encoding: 'utf8' }).stdout || '').split('\0').filter(Boolean)
  .map(e => { const [meta, f] = e.split('\t'); const [mode, sha] = meta.split(' '); return { mode, sha, f }; })
  .filter(e => !inside(path.join(root, e.f), pd));
const blobs = new Map(); {
  // (every blob in one git call: the bytes as the index holds them)
  const out = git(['cat-file', '--batch'], { input: entries.filter(e => e.mode !== '160000').map(e => e.sha).join('\n') + '\n' }).stdout || Buffer.alloc(0);
  for (let i = 0; i < out.length;) { const nl = out.indexOf(10, i), [sha, type, size] = out.subarray(i, nl).toString().split(' '); if (type === 'missing' || !size) { i = nl + 1; continue; } const n = Number(size); blobs.set(sha, out.subarray(nl + 1, nl + 1 + n)); i = nl + 2 + n; }
}
// (checked before anything is written: a nested repository, .gitmodules, a .git path, a link that is absolute, leaves
// the project or reaches the private half or the repository (through a chain of links too), a tracked file deleted on
// disk. A link stays a link; what it points to is never copied)
const bad = [], links = new Set();
for (const { mode, sha, f } of entries) {
  if (mode === '160000') { bad.push(`- ${mask(f)}: a nested repository (submodule)`); continue; }
  if (f === '.gitmodules' || f.split('/').includes('.git')) { bad.push(`- ${mask(f)}: git's own file, not project content`); continue; }
  try { fs.lstatSync(path.join(root, f)); } catch { bad.push(`- ${mask(f)}: missing on disk (deleted but not committed): commit or restore it first`); continue; }
  if (mode !== '120000') continue;
  links.add(f); const t = (blobs.get(sha) || '').toString(), at = path.resolve(root, path.dirname(f), t), atReal = real(at);
  const why = path.isAbsolute(t) || /^[a-z]:/i.test(t) ? 'an absolute link' : !inside(at, root) || !inside(atReal, real(root)) ? 'a link that leaves the project'
    : inside(at, pd) || inside(atReal, real(pd)) ? 'a link into the private half' : gitDirs.some(g => inside(at, g) || inside(atReal, real(g))) ? 'a link into the repository folder' : '';
  if (why) bad.push(`- ${mask(f)}: ${why}`);
}
if (bad.length) say(1, `public copy: not made. Fix each part first (missing on disk ones: commit or restore them):\n${bad.join('\n')}`);

const tmp = path.join(path.dirname(to), `.${path.basename(to)}.public-copy-tmp-${crypto.randomBytes(4).toString('hex')}`);
let made = false;
try {
  fs.mkdirSync(tmp, { recursive: true });
  for (const { mode, sha, f } of entries) {
    const out = path.join(tmp, f); fs.mkdirSync(path.dirname(out), { recursive: true });
    if (mode === '120000') { fs.symlinkSync((blobs.get(sha) || '').toString(), out); continue; }
    fs.writeFileSync(out, blobs.get(sha) || Buffer.alloc(0)); fs.chmodSync(out, mode === '100755' ? 0o755 : 0o644); // (only the executable bit is carried)
  }
  const r = publishCheck({ root, copy: { dir: tmp, names: entries.map(e => e.f), links } });
  // (removed here: process.exit skips the finally below)
  if (r.hits.some(h => h.level === 'refuse')) { fs.rmSync(tmp, { recursive: true, force: true }); say(1, `public copy: not made. Fix or move each refused part first:\n${r.text}`); }
  const flags = `${to}.flags.txt`;
  fs.writeFileSync(flags, `${r.text || 'publish check: nothing refused, nothing to check'}\n`);
  if (fs.existsSync(to)) fs.rmdirSync(to);
  fs.renameSync(tmp, to); made = true;
  const changed = String(git(['diff', '--name-only', '-z'], { encoding: 'utf8' }).stdout || '').split('\0').filter(Boolean).length;
  if (r.text) console.log(r.text);
  console.log(`public copy: ${entries.length} file(s) copied from git's index to the new folder${changed ? ` (${changed} file(s) with unstaged edits went in as staged)` : ''}. It carries no git history. The list to check is also in ${flags}: show it to the owner when asking for the OK to publish.`);
} finally { if (!made) fs.rmSync(tmp, { recursive: true, force: true }); }
