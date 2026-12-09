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
import { spawn, spawnSync } from 'node:child_process';
import { publishCheck, privateDirOf, privateNameMasker } from './hooks/publish.mjs';

const say = (code, msg) => { console.log(msg); process.exit(code); };
const dest = process.argv[2];
if (!dest) say(2, 'usage: node tools/public-copy.mjs <new folder outside the project>\n(run it from the project root: it copies the repository of the current folder)');
const git = (args, opts = {}) => spawnSync('git', args, { cwd: root, maxBuffer: 1 << 30, ...opts });
const root = path.resolve(spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).stdout.trim() || process.cwd());
const inside = (a, b) => { const r = path.relative(b, a); return !r || (!r.startsWith('..') && !path.isAbsolute(r)); };
// (the real place of a path, through any symlink on the way, even when its last parts do not exist yet)
const real = p => { let head = path.resolve(p), tail = ''; for (;;) { try { return path.join(fs.realpathSync(head), tail); } catch { } const up = path.dirname(head); if (up === head) return path.resolve(p); tail = path.join(path.basename(head), tail); head = up; } };
const pd = privateDirOf(root), gitDirs = String(git(['rev-parse', '--path-format=absolute', '--git-dir', '--git-common-dir'], { encoding: 'utf8' }).stdout || '').split(/\r?\n/).filter(Boolean);
const to = path.resolve(dest), flags = `${to}.flags.txt`;
const lst = p => { try { return fs.lstatSync(p); } catch { return null; } };
// (the destination and its flag list are never in the project, its private half or the repository, reached directly or
// through a link; the destination is no link itself, and the flag list does not exist yet: it is never written through
// a link or over a file. Lessons (a review): a link at the flag list's path overwrote a tracked file)
for (const [p, label] of [[to, 'folder'], [flags, 'flag list (<folder>.flags.txt)']])
  for (const [where, what] of [[root, 'outside the project'], [pd, 'outside the private half'], ...gitDirs.map(g => [g, 'outside the repository folder'])])
    if (inside(p, where) || inside(real(p), real(where))) say(2, `public copy: the ${label} must be ${what}.`);
if (lst(to)?.isSymbolicLink()) say(2, 'public copy: the folder must be a real folder, not a link.');
if (lst(to) && (!lst(to).isDirectory() || fs.readdirSync(to).length)) say(2, 'public copy: the folder must be new or empty.');
if (lst(flags)) say(2, `public copy: ${path.basename(flags)} already exists beside the folder: move or delete it first.`);

const mask = privateNameMasker(root), win = process.platform === 'win32';
const ls = git(['ls-files', '-s', '-z'], { encoding: 'utf8' });
if (ls.status !== 0 || ls.error) say(1, `public copy: not made. git could not list the files (${ls.error?.code || `exit ${ls.status}`}).`);
// (split at the first tab only: a tab can be part of a file name)
const entries = String(ls.stdout).split('\0').filter(Boolean)
  .map(e => { const t = e.indexOf('\t'), [mode, sha, stage] = e.slice(0, t).split(' '); return { mode, sha, stage, f: e.slice(t + 1) }; })
  .filter(e => !inside(path.join(root, e.f), pd));
// (every blob in one streamed git call, no buffer cap; each must come back as a blob of its stated size, or the copy
// stops: a missing or cut-off blob never becomes an empty file the check passes. Lesson (a review))
const blobs = new Map(), want = [...new Set(entries.filter(e => e.mode !== '160000' && e.stage === '0').map(e => e.sha))];
const cat = await new Promise(done => {
  const c = spawn('git', ['cat-file', '--batch'], { cwd: root }), parts = [];
  c.stdout.on('data', d => parts.push(d)); c.on('error', e => done({ err: e.code || String(e) })); c.on('close', code => done({ code, out: Buffer.concat(parts) }));
  c.stdin.on('error', () => { }); c.stdin.end(want.join('\n') + (want.length ? '\n' : ''));
});
if (cat.err || cat.code !== 0) say(1, `public copy: not made. git could not read the files (${cat.err || `exit ${cat.code}`}).`);
for (let i = 0, out = cat.out; i < out.length;) {
  const nl = out.indexOf(10, i); if (nl < 0) break; const [sha, type, size] = out.subarray(i, nl).toString().split(' ');
  if (type !== 'blob') { i = nl + 1; continue; } const n = Number(size); if (nl + 1 + n > out.length) break;
  blobs.set(sha, out.subarray(nl + 1, nl + 1 + n)); i = nl + 2 + n;
}
// (checked before anything is written: a nested repository, .gitmodules, a .git path, a link that is absolute, leaves
// the project or reaches the private half or the repository (through a chain of links too), a tracked file deleted on
// disk. A link stays a link; what it points to is never copied)
const bad = [], links = new Map(), seen = new Set();
for (const { mode, sha, stage, f } of entries) {
  if (stage !== '0') { if (!seen.has(f)) bad.push(`- ${mask(f)}: unmerged (resolve the merge first)`); seen.add(f); continue; }
  if (mode === '160000') { bad.push(`- ${mask(f)}: a nested repository (submodule)`); continue; }
  const segs = f.split('/').map(s => win ? s.toLowerCase() : s);
  if (segs.join('/') === '.gitmodules' || segs.includes('.git')) { bad.push(`- ${mask(f)}: git's own file, not project content`); continue; }
  if (!blobs.has(sha)) { bad.push(`- ${mask(f)}: git could not give its staged content (missing or cut off)`); continue; }
  try { fs.lstatSync(path.join(root, f)); } catch { bad.push(`- ${mask(f)}: missing on disk (deleted but not committed): commit or restore it first`); continue; }
  if (mode !== '120000') continue;
  const t = blobs.get(sha).toString(); links.set(f, t); const at = path.resolve(root, path.dirname(f), t), atReal = real(at);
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
    if (mode === '120000') { fs.symlinkSync(blobs.get(sha).toString(), out); continue; }
    fs.writeFileSync(out, blobs.get(sha), { flag: 'wx' }); fs.chmodSync(out, mode === '100755' ? 0o755 : 0o644); // (only the executable bit is carried)
  }
  const r = publishCheck({ root, copy: { dir: tmp, names: entries.map(e => e.f), links } }); // (links: name -> target, checked as names)
  // (removed here: process.exit skips the finally below)
  if (r.hits.some(h => h.level === 'refuse')) { fs.rmSync(tmp, { recursive: true, force: true }); say(1, `public copy: not made. Fix or move each refused part first:\n${r.text}`); }
  if (lst(to)) fs.rmdirSync(to);
  fs.renameSync(tmp, to); made = true;
  // (only after the copy is in place, and 'wx': never through a link, never over a file)
  fs.writeFileSync(flags, `${r.text || 'publish check: nothing refused, nothing to check'}\n`, { flag: 'wx' });
  const changed = String(git(['diff', '--name-only', '-z'], { encoding: 'utf8' }).stdout || '').split('\0').filter(Boolean).length;
  if (r.text) console.log(r.text);
  console.log(`public copy: ${entries.length} file(s) copied from git's index to the new folder${changed ? ` (${changed} file(s) with unstaged edits went in as staged)` : ''}. It carries no git history. The list to check is also in ${flags}: show it to the owner when asking for the OK to publish.`);
} finally { if (!made) fs.rmSync(tmp, { recursive: true, force: true }); }
