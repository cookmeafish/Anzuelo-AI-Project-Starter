#!/usr/bin/env node
// Moves a project made by an older starter (engine files at its root) to the engine-outside layout (.anzuelo/engine
// and .anzuelo/local). Dev-only: it lives in the starter and never ships; each project's own session runs it, after the
// owner says yes in that window. Plan: docs/plans/2026-11-07-engine-outside-the-project.md, task 7b.
//   node tools/starter/move-to-anzuelo.mjs "<project>"            dry run: lists what would happen, writes nothing
//   node tools/starter/move-to-anzuelo.mjs "<project>" --apply    moves, proves, commits; rolls back on any failure
//   options: --backup-dir <dir> (default ~/.anzuelo-backups), --quick (audit only, no v2 self-test; tests),
//            --fail-at <step> / --throw-at <step> (tests: a forced failure, or an error thrown, at that step, to prove
//            the rollback)
import { blockingStdio } from '../hooks/hidewin.mjs'; // child processes start hidden (no console windows); first, before any other import
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { kind, RECORDS, stateDirOf } from '../hooks/paths.mjs';
import { RULES_BLOCK } from '../hooks/sync.mjs';
blockingStdio(); // (stdout and stderr blocking: process.exit() never cuts the report; see hidewin.mjs)

const STARTER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2), opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const dest = argv[0] && !argv[0].startsWith('--') ? path.resolve(argv[0]) : null;
if (!dest) { console.error('usage: node tools/starter/move-to-anzuelo.mjs "<project>" [--apply] [--backup-dir <dir>] [--quick]'); process.exit(2); }
const apply = argv.includes('--apply'), quick = argv.includes('--quick'), failAt = opt('--fail-at'), throwAt = opt('--throw-at');
const at = (...p) => path.join(dest, ...p), has = (...p) => fs.existsSync(at(...p)), LOCAL = at('.anzuelo', 'local'), ENG = at('.anzuelo', 'engine');
const run = (args, cwd = dest, timeout = 900000) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8', timeout, env: cleanEnv() });
const git = (...a) => spawnSync('git', a, { cwd: dest, encoding: 'utf8', maxBuffer: 64 << 20 });
const sgit = (...a) => spawnSync('git', a, { cwd: STARTER, encoding: 'utf8', maxBuffer: 64 << 20 });
const zlist = r => String(r.stdout || '').split('\0').filter(Boolean);
const lf = t => String(t).replace(/\r\n/g, '\n');
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
function cleanEnv() { const e = { ...process.env }; for (const k of Object.keys(e)) if (/^(STARTER|ANZUELO)_ENGINE$|^ANZUELO_ROOT$|^CLAUDE_PROJECT_DIR$/.test(k)) delete e[k]; return e; }
const stop = (msg, code = 1) => { console.error(msg); process.exit(code); };

// ---- 1. where the folder stands ----
const oldEngine = has('tools', 'hooks', 'hooks.mjs'), newEngine = fs.existsSync(path.join(ENG, 'tools', 'hooks', 'hooks.mjs'));
if (newEngine && !oldEngine) { console.log(`already moved: ${dest} has its engine in .anzuelo/engine. Nothing to do.`); process.exit(0); }
if (newEngine && oldEngine) stop('both layouts are here (.anzuelo/engine and tools/hooks/hooks.mjs): a move was interrupted. Restore the backup first.');
if (!oldEngine) stop(`${dest} has no engine at its root (no tools/hooks/hooks.mjs): nothing to move.`);
if (!fs.existsSync(path.join(STARTER, '.git'))) stop('the starter has no git history here, so the project\'s edits to engine files cannot be told apart: run this from a starter clone.');
const isGit = git('rev-parse', '--is-inside-work-tree').stdout?.trim() === 'true';
if (isGit) {
  // (the move is one plain commit on a branch: not the end of a merge, rebase or cherry-pick, and not a detached HEAD.
  // Review of the move, 2026-12-13: a pending merge made the move commit a merge commit)
  const busy = ['MERGE_HEAD', 'rebase-merge', 'rebase-apply', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'BISECT_LOG'].find(n => fs.existsSync(path.resolve(dest, (git('rev-parse', '--git-path', n).stdout || '').trim() || '.git/' + n)));
  if (busy) stop(`git has an operation in progress here (${busy}): finish or abort it first, so the move is its own plain commit.`);
  if (git('symbolic-ref', '-q', 'HEAD').status !== 0) stop('HEAD is detached: check out a branch first, so the move commit lands on it.');
  if ((git('status', '--porcelain', '--untracked-files=no').stdout || '').trim()) stop('the project has uncommitted changes to tracked files: commit or set them aside first, so the move is its own commit.');
}
const localPlans = (() => { try { return fs.readdirSync(path.join(LOCAL, 'docs', 'plans')).filter(f => f.endsWith('.md') && f !== 'README.md'); } catch { return []; } })();
if (localPlans.length) stop(`plans in .anzuelo/local/docs/plans would go unseen once the project's docs/plans is kept: ${localPlans.join(', ')}. Move them into docs/plans first.`);

// ---- 2. inventory ----
const ENGINE = JSON.parse(run([path.join(STARTER, 'tools', 'new-project.mjs'), '--engine-files'], STARTER).stdout || '[]');
if (!ENGINE.length) stop('could not read the engine file list (new-project.mjs --engine-files).');
const shipped = rel => (sgit('log', '--format=%H', '--', rel).stdout || '').split('\n').filter(Boolean).map(c => lf(sgit('show', `${c}:${rel}`).stdout || ''));
// (the rules file carries the project's name and one-line description: compared with those filled-in parts left out)
const unname = t => lf(t).replace(/<!--name:(\w+)-->[\s\S]*?<!--\/name-->/g, '<!--name:$1--><!--/name-->').split('\n').filter((_, i) => i !== 2).join('\n');
// (every blob the starter ever shipped at each path, from one pass over its history: a file is unedited when its
// content, line endings aside, is one of them. A git show per version took thousands of calls)
const shippedBlobs = new Map();
for (const l of (sgit('log', '--raw', '--no-abbrev', '--no-renames', '--format=').stdout || '').split('\n')) {
  const m = /^:\S+ \S+ \S+ ([0-9a-f]{40}) \S+\t(.+)$/.exec(l); if (!m) continue;
  if (!shippedBlobs.has(m[2])) shippedBlobs.set(m[2], new Set()); shippedBlobs.get(m[2]).add(m[1]);
}
const blobId = buf => createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');
const edited = rel => {
  const raw = fs.readFileSync(at(rel)), mine = lf(raw.toString('utf8'));
  if (rel === 'AGENTS.md') return !shipped(rel).some(s => unname(s) === unname(mine));
  const ids = shippedBlobs.get(rel); // (raw bytes too: a binary file's bytes are not text)
  if (ids && (ids.has(blobId(raw)) || ids.has(blobId(Buffer.from(mine))))) return false;
  // (and the starter's file as it is on disk: a project made from a starter with uncommitted work has those bytes)
  try { const s = fs.readFileSync(path.join(STARTER, rel)); return !(s.equals(raw) || lf(s.toString('utf8')) === mine); } catch { return true; }
};
const present = ENGINE.filter(f => has(f));
const moveFiles = ['tools/hooks/config.json', 'tools/hooks/requirements.json', 'tools/packs-registry.json'].filter(f => has(f));
// (engine data a project's engine rewrites itself, such as defaults.json: the new engine has its own. An edited one is
// named, never dropped silently; the backup keeps it. Review of the move, 2026-12-13)
const isData = f => /^tools\/hooks\/[^/]+\.json$/.test(f) && !moveFiles.includes(f);
const editedBoth = [], codeEdits = [], dataEdits = [];
for (const f of present) if (!moveFiles.includes(f) && edited(f)) (isData(f) ? dataEdits : kind(f) === 'both' ? editedBoth : codeEdits).push(f);
if (has('AGENTS.md') && edited('AGENTS.md')) editedBoth.push('AGENTS.md');
if (codeEdits.length) stop(`the project changed engine code, which has no local copy in the new layout: ${codeEdits.join(', ')}. Decide what to do with each edit first.`);
// (the project's own files that call engine scripts by their root paths: the removal keeps those engine files, so the
// move would fail its audit and roll back. Asked from the removal's own scan, so the two never disagree, and refused
// here, before the backup. Lesson (a reproduction, 2026-12-16): a package.json calling tools/audit.mjs made --apply
// fail after the backup, and the dry run named nothing)
const users = new Map();
for (const m of (run([path.join(STARTER, 'tools', 'new-project.mjs'), dest, '--remove', '--dry-run']).stdout || '').matchAll(/^kept\s+(\S+) \(used by (.+)\)$/gm))
  for (const u of m[2].split(', ')) users.set(u, [...(users.get(u) || []), m[1]]);
if (users.size) stop(`the project's own files call engine scripts at paths the move removes: ${[...users].map(([u, fs_]) => `${u === '(hook settings)' ? 'its own hook settings' : u} (${fs_.join(', ')})`).join('; ')}. Change each call to .anzuelo/engine/<the same path> (it works once the move is done), commit, then run the move again.`);
const walk = d => { const out = []; const go = r => { let es = []; try { es = fs.readdirSync(at(r), { withFileTypes: true }); } catch { return; } for (const e of es) { const p = `${r}/${e.name}`; e.isDirectory() ? go(p) : out.push(p); } }; go(d); return out; };
const engineSet = new Set(ENGINE);
// (a skill generated from an engine runbook goes with the engine: the removal deletes it, the engine makes it again)
const engineRunbooks = new Set(ENGINE.map(f => /^docs\/playbooks\/([^/]+)\.md$/.exec(f)?.[1]).filter(Boolean));
const engineGenerated = f => { const m = /^skills\/[^/]+\/SKILL\.md$/.test(f) && fs.readFileSync(at(f), 'utf8'); return !!m && /^generated:\s*true/m.test(m) && engineRunbooks.has(/^runbook:\s*(?:docs\/playbooks\/)?([^\s/]+?)(?:\.md)?\s*$/m.exec(m)?.[1]); };
// (the project's own runbooks, checks and skills stay where they are, tracked in its git, and the engine lists them
// from there through keepInProject: a skill folder with no engine file in it is kept whole, so files added to it later
// stay in the project too. Review of the move, 2026-12-13: moved into .anzuelo/local they left the project's clones)
const ownBoth = ['docs/playbooks', 'docs/checks', 'skills', 'tools/starter/runbooks'].flatMap(walk).filter(f => !engineSet.has(f) && kind(f) === 'both' && !engineGenerated(f));
const ownKeep = [...new Set(ownBoth.map(f => { const s = /^skills\/[^/]+/.exec(f)?.[0]; return s && !ENGINE.some(e => e.startsWith(s + '/')) ? s : f; }))];
const keepFiles = walk('docs').filter(f => kind(f) === 'local' && !engineSet.has(f) && !RECORDS.test(f) && !/^docs\/(plans|reviews)\//.test(f));
const keepInProject = [...keepFiles, ...['docs/plans', 'docs/reviews'].filter(d => has(d) || d === 'docs/plans'), ...ownKeep];
const recordPaths = Object.fromEntries(walk('docs').filter(f => RECORDS.test(f)).map(f => [f, f]));
// (git's view: files it does not track stay out of the move commit, and files it tracks under .cache, an app's own,
// stay where they are. Review of the move, 2026-12-13: git add -A committed untracked files, and tracked .cache files
// left git unannounced)
const untracked = isGit ? zlist(git('ls-files', '-z', '--others', '--exclude-standard')) : [];
const trackedCache = isGit ? zlist(git('ls-files', '-z', '--', '.cache')) : [];
const codexOwn = (() => { try { const j = JSON.parse(fs.readFileSync(at('.codex', 'hooks.json'), 'utf8')); return JSON.stringify(j).includes('hooks.mjs') ? j : null; } catch { return null; } })();
const list = a => a.length ? a.join(', ') : 'none';

console.log(`Move of ${dest} to the engine-outside layout${apply ? '' : ' (dry run: nothing written)'}:
- engine files at the root removed: ${present.length} (backed up first)
- edited defaults kept as local copies in .anzuelo/local: ${list(editedBoth)}
- edited engine data files dropped (the new engine has its own; the backup keeps these): ${list(dataEdits)}
- the project's own runbooks, checks and skills stay in the project, tracked as before, and the engine lists them there: ${list(ownKeep)}
- settings and records moved into .anzuelo/local: ${list([...moveFiles, ...(has('tools/hooks/state') ? ['tools/hooks/state/'] : [])])}
- kept in the project and still read there: ${list([...keepFiles, ...Object.keys(recordPaths)])}
- the engine's scratch (.cache) moved into .anzuelo/local${trackedCache.length ? `, except the files git tracks there, which stay: ${trackedCache.join(', ')}` : ''}
- files git does not track stay out of the move commit: ${untracked.length ? `${untracked.length} (${untracked.slice(0, 8).join(', ')}${untracked.length > 8 ? ', ...' : ''})` : 'none'}
- rules: ${has('AGENTS.md') ? (editedBoth.includes('AGENTS.md') ? 'AGENTS.md has project edits: they become the local copy of the rules' : 'AGENTS.md is the shipped rules: the engine\'s are loaded') : 'no AGENTS.md'}; the root AGENTS.md then holds the rules in a block the engine refreshes on each sync, for Codex and other agents that read it, kept out of git like CLAUDE.local.md; root CLAUDE.md ${has('CLAUDE.md') ? 'removed (CLAUDE.local.md loads the rules)' : 'absent'}; root DIRECTORY.md ${has('DIRECTORY.md') ? 'removed (the engine makes it in .anzuelo/local)' : 'absent'}
- Codex: ${codexOwn ? '.codex/hooks.json rewired to .anzuelo/engine, the project\'s own Codex hooks kept' : 'not wired here'}`);
if (!apply) { console.log('\nRun again with --apply to move (a backup comes first; any failure rolls back).'); process.exit(0); }

// ---- 3. backup, and a rollback that undoes everything ----
const backupDir = path.resolve(opt('--backup-dir') || path.join(os.homedir(), '.anzuelo-backups'));
fs.mkdirSync(backupDir, { recursive: true });
const tarball = path.join(backupDir, `${path.basename(dest)}-${stamp}.tar.gz`);
if (spawnSync('tar', ['-czf', tarball, '-C', path.dirname(dest), path.basename(dest)]).status !== 0) stop('the backup failed: nothing was changed.');
if (isGit) git('tag', `anzuelo-move-${stamp}`);
const aside = `${dest}.failed-move-${stamp}`;
console.log(`\nBackup: ${tarball}${isGit ? ` (and git tag anzuelo-move-${stamp})` : ''}.\nRollback, if ever needed: mv "${dest}" "${aside}" && tar -xzf "${tarball}" -C "${path.dirname(dest)}"`);
// (this project's own state folder outside it, by its exact name: a neighbour whose name shares the prefix is never
// touched. Review of the move, 2026-12-13: the rollback matched folders by name prefix)
const stateDir = stateDirOf(dest), stateWas = fs.existsSync(stateDir);
function rollback(why) {
  console.error(`\nMove failed: ${why}\nRolling back.`);
  try { fs.renameSync(dest, aside); } catch (e) { stop(`rollback could not set the folder aside (${e.message}); restore by hand: tar -xzf "${tarball}" -C "${path.dirname(dest)}"`); }
  if (spawnSync('tar', ['-xzf', tarball, '-C', path.dirname(dest)]).status !== 0) stop(`rollback could not unpack ${tarball}; the moved folder is at ${aside}`);
  // (what the install made outside the folder: its own state folder, when it was not there before)
  if (!stateWas) fs.rmSync(stateDir, { recursive: true, force: true });
  fs.rmSync(aside, { recursive: true, force: true });
  stop(`Rolled back: ${dest} is as it was before the move.`);
}
const step = name => {
  if (failAt === name) rollback(`forced failure at "${name}" (--fail-at)`);
  if (throwAt === name) throw new Error(`an error thrown at "${name}" (--throw-at)`);
};

// (from here on, any error at all rolls back: a throw from a file copy or read included. Review of the move,
// 2026-12-13: only the checked failures did)
try {
// ---- 4. the proof's "before": every project file's hash, and the audit ----
// (the agents' wiring is hashed too: only the engine's own wiring files may change, the rest of .claude, .codex,
// .agents and .gemini, a project's own commands or agents, must not)
const SKIP_HASH = /^(\.git|\.cache|\.anzuelo)(\/|$)/;
const WIRING = /^(\.claude\/settings(\.local)?\.json|\.claude\/skills\/.*|\.agents\/skills\/.*|\.codex\/hooks\.json|\.gemini\/settings\.json|CLAUDE\.local\.md)$/;
const hashes = () => { const m = new Map(); const go = r => { for (const e of fs.readdirSync(r ? at(r) : dest, { withFileTypes: true })) { const p = r ? `${r}/${e.name}` : e.name; if (SKIP_HASH.test(p)) continue; if (e.isDirectory()) go(p); else if (e.isFile()) m.set(p, createHash('sha1').update(fs.readFileSync(at(p))).digest('hex')); } }; go(''); return m; };
const hashOf = f => { try { return createHash('sha1').update(fs.readFileSync(f)).digest('hex'); } catch { return null; } };
const before = hashes(), decisionsBefore = has('docs/DECISIONS.md') ? lf(fs.readFileSync(at('docs/DECISIONS.md'))) : null;
const cacheBefore = new Map(trackedCache.map(f => [f, hashOf(at(f))]));
const failLines = out => String(out || '').split('\n').filter(l => /^\s*FAIL\b/.test(l)).map(l => l.trim().slice(0, 160));
const fails = out => failLines(out).length;
const auditOutBefore = run(['tools/audit.mjs']).stdout, auditBefore = fails(auditOutBefore);
const v2Before = quick ? null : fails(run(['tools/hooks/v2/selftest.mjs'], dest, 1800000).stdout);
const copies = new Map(editedBoth.map(f => [f, fs.readFileSync(at(f))])), cfgBefore = has('tools/hooks/config.json') ? fs.readFileSync(at('tools/hooks/config.json')) : null;
// (what goes into .anzuelo/local, as it is right before the removal: the proof checks each arrived byte for byte)
const movedBefore = new Map([...moveFiles, ...walk('tools/hooks/state')].map(f => [f, hashOf(at(f))]));
step('before-remove');

// ---- 5. remove the old engine, then install the new one ----
const rm = run([path.join(STARTER, 'tools', 'new-project.mjs'), dest, '--remove']);
if (rm.status !== 0) rollback(`the engine removal failed: ${(rm.stderr || rm.stdout).slice(-400)}`);
const removed = rm.stdout.split('\n').map(l => /^removed\s+(\S.*)$/.exec(l)?.[1]).filter(Boolean);
// (engine files the removal kept because the project's own code uses them stay; the ones it kept because the project
// changed them, or as part of a changed skill, are this script's to place: the edits become local copies below and the
// unchanged rest comes from the engine)
const usedByCode = new Set(rm.stdout.split('\n').map(l => /^kept\s+(\S+) \((?:used by|loaded by) /.exec(l)?.[1]).filter(Boolean));
const removedBackup = (() => { try { const d = at('.cache', 'engine-removed'); return path.join(d, fs.readdirSync(d).sort().pop()); } catch { return null; } })();
step('after-remove');
fs.mkdirSync(LOCAL, { recursive: true });
const lcfg = path.join(LOCAL, 'config.json'), lcWas = (() => { try { return JSON.parse(fs.readFileSync(lcfg, 'utf8')); } catch { return {}; } })();
fs.writeFileSync(lcfg, JSON.stringify({ ...lcWas, keepInProject, recordPaths, stateOutside: lcWas.stateOutside ?? false }, null, 2) + '\n');
const hadSetup = has('SETUP-PROMPT.md');
const ins = run([path.join(STARTER, 'tools', 'starter.mjs'), 'install', dest, '--private', 'no']);
if (ins.status !== 0) rollback(`the install failed: ${(ins.stderr || ins.stdout).slice(-400)}`);
step('after-install');

// ---- 6. carry over, and undo what install assumes about a new or adopted folder ----
const toLocal = (rel, buf) => { const to = path.join(LOCAL, rel); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, buf ?? fs.readFileSync(at(rel))); if (buf === undefined || has(rel)) fs.rmSync(at(rel), { force: true }); };
const head = (spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ENG, encoding: 'utf8' }).stdout || '').trim();
const bo = path.join(LOCAL, 'based-on.json'), based = (() => { try { return JSON.parse(fs.readFileSync(bo, 'utf8')); } catch { return { at: head, files: {} }; } })();
for (const [f, buf] of copies) { toLocal(f, buf); based.files[f] = head; }
fs.writeFileSync(bo, JSON.stringify(based, null, 2) + '\n');
const leftover = present.filter(f => has(f) && !usedByCode.has(f) && !copies.has(f));
for (const f of leftover) fs.rmSync(at(f), { force: true });
for (const f of moveFiles) toLocal(f);
if (cfgBefore) fs.writeFileSync(path.join(LOCAL, 'tools/hooks/config.json'), cfgBefore); // (the project's settings exactly: no adopted-app defaults)
if (removedBackup && fs.existsSync(path.join(removedBackup, 'tools/hooks/state'))) fs.cpSync(path.join(removedBackup, 'tools/hooks/state'), path.join(LOCAL, 'tools/hooks/state'), { recursive: true });
// (proof that everything moved into .anzuelo/local arrived byte for byte, checked as it lands: the new engine's sync
// below rewrites its own caches in the state folder, as it does in any project)
const missing = [...[...movedBefore].filter(([f, h]) => hashOf(path.join(LOCAL, f)) !== h).map(([f]) => f),
  ...[...copies].filter(([f, b]) => hashOf(path.join(LOCAL, f)) !== createHash('sha1').update(b).digest('hex')).map(([f]) => f)];
if (missing.length) rollback(`files moved into .anzuelo/local did not arrive byte for byte: ${missing.slice(0, 10).join(', ')}`);
// (the removal's own backup goes: the tarball above holds everything, and its old engine code would trip the audit's
// sweeps. Then the engine's scratch, .cache, goes into .anzuelo/local, where the layout keeps it; files git tracks
// there are the project's own and stay)
if (removedBackup) fs.rmSync(removedBackup, { recursive: true, force: true });
if (has('.cache')) {
  const to = path.join(LOCAL, '.cache'), keepT = new Set(trackedCache);
  if (!keepT.size && !fs.existsSync(to)) fs.renameSync(at('.cache'), to);
  else {
    for (const f of walk('.cache')) if (!keepT.has(f)) { const t = path.join(LOCAL, f); fs.mkdirSync(path.dirname(t), { recursive: true }); fs.copyFileSync(at(f), t); fs.rmSync(at(f), { force: true }); }
    const prune = d => { let es = []; try { es = fs.readdirSync(at(d), { withFileTypes: true }); } catch { return; } for (const e of es) if (e.isDirectory()) prune(`${d}/${e.name}`); try { if (!fs.readdirSync(at(d)).length) fs.rmdirSync(at(d)); } catch { } };
    prune('.cache');
  }
}
if (!has('docs/plans/README.md') && fs.existsSync(path.join(ENG, 'docs/plans/README.md'))) { fs.mkdirSync(at('docs/plans'), { recursive: true }); fs.copyFileSync(path.join(ENG, 'docs/plans/README.md'), at('docs/plans/README.md')); }
if (!hadSetup) fs.rmSync(path.join(LOCAL, 'SETUP-PROMPT.md'), { force: true });
fs.rmSync(path.join(LOCAL, '.starter', 'original-files.txt'), { force: true });
try { const pf = path.join(LOCAL, 'pre-install.json'), p = JSON.parse(fs.readFileSync(pf, 'utf8')); fs.writeFileSync(pf, JSON.stringify({ ...p, fresh: false }, null, 2) + '\n'); } catch { }
// (rules: Claude Code loads them through CLAUDE.local.md; the old root AGENTS.md goes, and the sync below writes the
// rules inline into a marked block of a new one, for Codex, which follows no import (sync.mjs syncRulesBlock))
fs.rmSync(at('AGENTS.md'), { force: true });
fs.rmSync(at('CLAUDE.md'), { force: true });
fs.rmSync(at('DIRECTORY.md'), { force: true }); // (the engine makes it in .anzuelo/local; the root copy was the old engine's)
// (the change log says what happened: moved, not a fresh install)
if (has('docs/DECISIONS.md')) { const t = fs.readFileSync(at('docs/DECISIONS.md'), 'utf8'); fs.writeFileSync(at('docs/DECISIONS.md'), t.replace(/(engine )installed( into \.anzuelo\/engine)(?![\s\S]*engine installed into)/, '$1moved$2')); }
// (Codex: the removal left the file without the engine's entries, and wire keeps such a file as it is. Rewired here,
// the project's own Codex hooks kept; a failed wire or an unreadable file rolls back, never drops them)
const ownCodex = {};
if (codexOwn && has('.codex', 'hooks.json') && !fs.readFileSync(at('.codex', 'hooks.json'), 'utf8').includes('hooks.mjs')) {
  Object.assign(ownCodex, JSON.parse(fs.readFileSync(at('.codex', 'hooks.json'), 'utf8')).hooks || {});
  fs.rmSync(at('.codex', 'hooks.json'));
  const w = run([path.join(ENG, 'tools', 'hooks', 'wire.mjs')]);
  if (w.status !== 0) rollback(`wiring Codex failed: ${(w.stderr || w.stdout).slice(-400)}`);
  const j = JSON.parse(fs.readFileSync(at('.codex', 'hooks.json'), 'utf8'));
  for (const [ev, l] of Object.entries(ownCodex)) j.hooks[ev] = [...(j.hooks[ev] || []), ...[].concat(l)];
  fs.writeFileSync(at('.codex', 'hooks.json'), JSON.stringify(j, null, 2) + '\n');
}
const sy = run([path.join(ENG, 'tools', 'hooks', 'hooks.mjs'), 'sync']);
if (sy.status !== 0) rollback(`sync after the move failed: ${(sy.stderr || sy.stdout).slice(-400)}`);
step('after-carry');

// ---- 7. proof: every project file the move did not mean to touch is byte for byte the same, everything moved
// arrived byte for byte, and the checks hold ----
const gone = [...present, ...removed, ...editedBoth, ...moveFiles, 'tools/hooks/state', 'AGENTS.md', 'CLAUDE.md', 'DIRECTORY.md'];
const meant = p => WIRING.test(p) || gone.some(g => p === g || p.startsWith(g.replace(/\/$/, '') + '/'));
const after = hashes(), changed = [], wiring = [];
for (const [p, h] of before) {
  if (WIRING.test(p)) { if (after.get(p) !== h) wiring.push(p); continue; }
  // (a skill generated from the project's own runbook is made again by the new engine's generator: its text may change)
  if (/^skills\/[^/]+\/SKILL\.md$/.test(p) && after.get(p) !== h && has(p) && /^generated:\s*true/m.test(fs.readFileSync(at(p), 'utf8'))) { wiring.push(p); continue; }
  if (meant(p)) continue;
  if (p === 'docs/DECISIONS.md') { if (!lf(fs.readFileSync(at(p))).startsWith(decisionsBefore)) changed.push(p); continue; }
  if (after.get(p) !== h) changed.push(p);
}
for (const [f, h] of cacheBefore) if (hashOf(at(f)) !== h) changed.push(f);
if (changed.length) rollback(`files the move should not touch changed: ${changed.slice(0, 10).join(', ')}`);
if (Object.keys(ownCodex).length) {
  const fin = JSON.parse(fs.readFileSync(at('.codex', 'hooks.json'), 'utf8')).hooks || {}, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const lost = Object.entries(ownCodex).flatMap(([ev, l]) => [].concat(l).filter(h => !(fin[ev] || []).some(x => same(x, h))));
  if (lost.length || !JSON.stringify(fin).includes('.anzuelo/engine/tools/hooks/hooks.mjs')) rollback(`the Codex wiring lost ${lost.length ? `${lost.length} of the project's own hooks` : 'the engine\'s hooks'}`);
}
const auditOutAfter = run([path.join(ENG, 'tools', 'audit.mjs')]).stdout, auditAfter = fails(auditOutAfter);
if (auditAfter > auditBefore) {
  const was = new Set(failLines(auditOutBefore)), ls = String(auditOutAfter).split('\n'), out = [];
  ls.forEach((l, i) => { if (/^\s*FAIL\b/.test(l) && !was.has(l.trim().slice(0, 160))) out.push(l.trim(), ...ls.slice(i + 1, i + 4).filter(x => /^\s{2,}\S/.test(x) && !/^\s*(PASS|FAIL|WARN)\b/.test(x)).map(x => `  ${x.trim().slice(0, 220)}`)); });
  rollback(`the audit fails more after the move (${auditAfter} against ${auditBefore}):\n  ${out.join('\n  ')}`);
}
if (!quick) { const v2After = fails(run([path.join(ENG, 'tools', 'hooks', 'v2', 'selftest.mjs')], dest, 1800000).stdout); if (v2After > v2Before) rollback(`the v2 self-test fails more after the move (${v2After} against ${v2Before})`); }
step('after-proof');

// ---- 8. the move as its own commit: what the move changed, never a file git did not track before ----
if (isGit) {
  git('add', '-A');
  const added = new Set(zlist(git('diff', '--cached', '--name-only', '-z', '--diff-filter=A'))), back = untracked.filter(f => added.has(f));
  if (back.length && spawnSync('git', ['reset', '-q', '--pathspec-from-file=-', '--pathspec-file-nul'], { cwd: dest, input: back.join('\0') + '\0' }).status !== 0) rollback('could not leave the untracked files out of the move commit');
  // (the root AGENTS.md now holds only the engine's rules block, made per machine and ignored: it leaves git, as the
  // old rules copy it replaces)
  if (has('AGENTS.md') && !fs.readFileSync(at('AGENTS.md'), 'utf8').replace(RULES_BLOCK, '').trim() && git('ls-files', '--error-unmatch', 'AGENTS.md').status === 0) git('rm', '-q', '--cached', '--', 'AGENTS.md');
  const c = git('commit', '-q', '-m', 'Engine moved into .anzuelo/: its files left the project; edited defaults are local copies in .anzuelo/local, and the project\'s own runbooks, checks and skills stay here');
  if (c.status !== 0 && !/nothing to commit/.test(`${c.stdout}${c.stderr}`)) rollback(`the move commit failed: ${(c.stderr || c.stdout).slice(-400)}`);
}
console.log(`\nMoved: the engine is in .anzuelo/engine at ${head.slice(0, 7)}, the project's files are as they were (${before.size - [...before.keys()].filter(meant).length} checked), everything moved arrived byte for byte (${movedBefore.size + copies.size}), the audit holds (${auditAfter} failing against ${auditBefore} before)${quick ? '' : ', the v2 self-test holds'}.${isGit ? ' The move is its own commit.' : ''}${wiring.length ? `\nAgent wiring and generated skills updated, as expected: ${wiring.join(', ')}.` : ''}
Next, in this project's session: ${dataEdits.length ? `the edited engine data files (${dataEdits.join(', ')}) were dropped; the backup has them if a setting there is still wanted. ` : ''}${copies.has('AGENTS.md') ? 'AGENTS.md had project edits and is now the local copy of the rules: review it. ' : ''}${untracked.length ? `Files git did not track are still untracked (${untracked.length}). ` : ''}The backup stays at ${tarball} until the owner removes it.`);
} catch (e) { rollback(`an unexpected error: ${String(e?.stack || e).split('\n').slice(0, 3).join(' | ')}`); }
