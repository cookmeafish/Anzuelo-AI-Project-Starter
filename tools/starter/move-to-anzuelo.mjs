#!/usr/bin/env node
// Moves a project made by an older starter (engine files at its root) to the engine-outside layout (.anzuelo/engine
// and .anzuelo/local). Dev-only: it lives in the starter and never ships; each project's own session runs it, after the
// owner says yes in that window. Plan: docs/plans/2026-11-07-engine-outside-the-project.md, task 7b.
//   node tools/starter/move-to-anzuelo.mjs "<project>"            dry run: lists what would happen, writes nothing
//   node tools/starter/move-to-anzuelo.mjs "<project>" --apply    moves, proves, commits; rolls back on any failure
//   options: --backup-dir <dir> (default ~/.anzuelo-backups), --quick (audit only, no v2 self-test; tests),
//            --fail-at <step> (tests: a forced failure at that step, to prove the rollback)
import { blockingStdio } from '../hooks/hidewin.mjs'; // child processes start hidden (no console windows); first, before any other import
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { kind, RECORDS } from '../hooks/paths.mjs';
blockingStdio(); // (stdout and stderr blocking: process.exit() never cuts the report; see hidewin.mjs)

const STARTER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2), opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const dest = argv[0] && !argv[0].startsWith('--') ? path.resolve(argv[0]) : null;
if (!dest) { console.error('usage: node tools/starter/move-to-anzuelo.mjs "<project>" [--apply] [--backup-dir <dir>] [--quick]'); process.exit(2); }
const apply = argv.includes('--apply'), quick = argv.includes('--quick'), failAt = opt('--fail-at');
const at = (...p) => path.join(dest, ...p), has = (...p) => fs.existsSync(at(...p)), LOCAL = at('.anzuelo', 'local'), ENG = at('.anzuelo', 'engine');
const run = (args, cwd = dest, timeout = 900000) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8', timeout, env: cleanEnv() });
const git = (...a) => spawnSync('git', a, { cwd: dest, encoding: 'utf8', maxBuffer: 64 << 20 });
const sgit = (...a) => spawnSync('git', a, { cwd: STARTER, encoding: 'utf8', maxBuffer: 64 << 20 });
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
if (isGit && (git('status', '--porcelain', '--untracked-files=no').stdout || '').trim()) stop('the project has uncommitted changes to tracked files: commit or set them aside first, so the move is its own commit.');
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
const isData = f => /^tools\/hooks\/[^/]+\.json$/.test(f); // (engine data a project's engine rewrites itself: dropped, the new engine has its own)
const editedBoth = [], codeEdits = [];
for (const f of present) if (!isData(f) && edited(f)) (kind(f) === 'both' ? editedBoth : codeEdits).push(f);
if (has('AGENTS.md') && edited('AGENTS.md')) editedBoth.push('AGENTS.md');
if (codeEdits.length) stop(`the project changed engine code, which has no local copy in the new layout: ${codeEdits.join(', ')}. Decide what to do with each edit first.`);
const walk = d => { const out = []; const go = r => { let es = []; try { es = fs.readdirSync(at(r), { withFileTypes: true }); } catch { return; } for (const e of es) { const p = `${r}/${e.name}`; e.isDirectory() ? go(p) : out.push(p); } }; go(d); return out; };
const engineSet = new Set(ENGINE);
// (a skill generated from an engine runbook goes with the engine: the removal deletes it, the engine makes it again)
const engineRunbooks = new Set(ENGINE.map(f => /^docs\/playbooks\/([^/]+)\.md$/.exec(f)?.[1]).filter(Boolean));
const engineGenerated = f => { const m = /^skills\/[^/]+\/SKILL\.md$/.test(f) && fs.readFileSync(at(f), 'utf8'); return !!m && /^generated:\s*true/m.test(m) && engineRunbooks.has(/^runbook:\s*(?:docs\/playbooks\/)?([^\s/]+?)(?:\.md)?\s*$/m.exec(m)?.[1]); };
const ownBoth = ['docs/playbooks', 'docs/checks', 'skills', 'tools/starter/runbooks'].flatMap(walk).filter(f => !engineSet.has(f) && kind(f) === 'both' && !engineGenerated(f));
const moveFiles = ['tools/hooks/config.json', 'tools/hooks/requirements.json', 'tools/packs-registry.json'].filter(f => has(f));
const keepFiles = walk('docs').filter(f => kind(f) === 'local' && !engineSet.has(f) && !RECORDS.test(f) && !/^docs\/(plans|reviews)\//.test(f));
const keepInProject = [...keepFiles, ...['docs/plans', 'docs/reviews'].filter(d => has(d) || d === 'docs/plans')];
const recordPaths = Object.fromEntries(walk('docs').filter(f => RECORDS.test(f)).map(f => [f, f]));

console.log(`Move of ${dest} to the engine-outside layout${apply ? '' : ' (dry run: nothing written)'}:
- engine files at the root removed: ${present.length} (backed up first)
- edited defaults kept as local copies in .anzuelo/local: ${editedBoth.length ? editedBoth.join(', ') : 'none'}
- the project's own runbooks, checks and skills moved into .anzuelo/local (the layout lists them only there): ${ownBoth.length ? ownBoth.join(', ') : 'none'}
- settings and records moved into .anzuelo/local: ${[...moveFiles, ...(has('tools/hooks/state') ? ['tools/hooks/state/'] : [])].join(', ') || 'none'}
- kept in the project and still read there: ${[...keepInProject, ...Object.keys(recordPaths)].join(', ') || 'none'}
- rules: ${has('AGENTS.md') ? (editedBoth.includes('AGENTS.md') ? 'AGENTS.md has project edits: it becomes the local copy of the rules' : 'AGENTS.md is the shipped rules: removed, the engine\'s are loaded') : 'no AGENTS.md'}; root CLAUDE.md ${has('CLAUDE.md') ? 'removed (CLAUDE.local.md loads the rules)' : 'absent'}`);
if (!apply) { console.log('\nRun again with --apply to move (a backup comes first; any failure rolls back).'); process.exit(0); }

// ---- 3. backup, and a rollback that undoes everything ----
const backupDir = path.resolve(opt('--backup-dir') || path.join(os.homedir(), '.anzuelo-backups'));
fs.mkdirSync(backupDir, { recursive: true });
const tarball = path.join(backupDir, `${path.basename(dest)}-${stamp}.tar.gz`);
if (spawnSync('tar', ['-czf', tarball, '-C', path.dirname(dest), path.basename(dest)]).status !== 0) stop('the backup failed: nothing was changed.');
if (isGit) git('tag', `anzuelo-move-${stamp}`);
const aside = `${dest}.failed-move-${stamp}`;
console.log(`\nBackup: ${tarball}${isGit ? ` (and git tag anzuelo-move-${stamp})` : ''}.\nRollback, if ever needed: mv "${dest}" "${aside}" && tar -xzf "${tarball}" -C "${path.dirname(dest)}"`);
const outsideBefore = new Set((() => { try { return fs.readdirSync(path.join(os.homedir(), '.anzuelo-state')); } catch { return []; } })());
function rollback(why) {
  console.error(`\nMove failed: ${why}\nRolling back.`);
  try { fs.renameSync(dest, aside); } catch (e) { stop(`rollback could not set the folder aside (${e.message}); restore by hand: tar -xzf "${tarball}" -C "${path.dirname(dest)}"`); }
  if (spawnSync('tar', ['-xzf', tarball, '-C', path.dirname(dest)]).status !== 0) stop(`rollback could not unpack ${tarball}; the moved folder is at ${aside}`);
  // (what the install made outside the folder: its state folder under the profile)
  try { for (const n of fs.readdirSync(path.join(os.homedir(), '.anzuelo-state'))) if (!outsideBefore.has(n) && n.startsWith(path.basename(dest).replace(/[^\w.-]+/g, '-'))) fs.rmSync(path.join(os.homedir(), '.anzuelo-state', n), { recursive: true, force: true }); } catch { }
  fs.rmSync(aside, { recursive: true, force: true });
  stop(`Rolled back: ${dest} is as it was before the move.`);
}
const step = name => { if (failAt === name) rollback(`forced failure at "${name}" (--fail-at)`); };

// ---- 4. the proof's "before": every project file's hash, and the audit ----
const SKIP_HASH = /^(\.git|\.cache|\.anzuelo|\.claude|\.codex|\.agents|\.gemini)(\/|$)|^(CLAUDE\.md|CLAUDE\.local\.md)$/;
const hashes = () => { const m = new Map(); const go = r => { for (const e of fs.readdirSync(r ? at(r) : dest, { withFileTypes: true })) { const p = r ? `${r}/${e.name}` : e.name; if (SKIP_HASH.test(p)) continue; if (e.isDirectory()) go(p); else if (e.isFile()) m.set(p, createHash('sha1').update(fs.readFileSync(at(p))).digest('hex')); } }; go(''); return m; };
const before = hashes(), decisionsBefore = has('docs/DECISIONS.md') ? lf(fs.readFileSync(at('docs/DECISIONS.md'))) : null;
const failLines = out => String(out || '').split('\n').filter(l => /^\s*FAIL\b/.test(l)).map(l => l.trim().slice(0, 160));
const fails = out => failLines(out).length;
const auditOutBefore = run(['tools/audit.mjs']).stdout, auditBefore = fails(auditOutBefore);
const v2Before = quick ? null : fails(run(['tools/hooks/v2/selftest.mjs'], dest, 1800000).stdout);
const copies = new Map(editedBoth.map(f => [f, fs.readFileSync(at(f))])), cfgBefore = has('tools/hooks/config.json') ? fs.readFileSync(at('tools/hooks/config.json')) : null;
const codexBefore = has('.codex', 'hooks.json') ? fs.readFileSync(at('.codex', 'hooks.json'), 'utf8') : null;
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
for (const f of ownBoth) if (has(f)) toLocal(f);
for (const f of moveFiles) toLocal(f);
if (cfgBefore) fs.writeFileSync(path.join(LOCAL, 'tools/hooks/config.json'), cfgBefore); // (the project's settings exactly: no adopted-app defaults)
if (removedBackup && fs.existsSync(path.join(removedBackup, 'tools/hooks/state'))) fs.cpSync(path.join(removedBackup, 'tools/hooks/state'), path.join(LOCAL, 'tools/hooks/state'), { recursive: true });
// (the removal's own backup goes: the tarball above holds everything, and its old engine code would trip the audit's
// sweeps. Then the engine's scratch, .cache: the layout keeps it in .anzuelo/local; left in the project, the audit
// stats a .cache under .anzuelo/local that is not there)
if (removedBackup) fs.rmSync(removedBackup, { recursive: true, force: true });
if (has('.cache')) { const to = path.join(LOCAL, '.cache'); if (fs.existsSync(to)) { fs.cpSync(at('.cache'), to, { recursive: true }); fs.rmSync(at('.cache'), { recursive: true, force: true }); } else fs.renameSync(at('.cache'), to); }
if (!has('docs/plans/README.md') && fs.existsSync(path.join(ENG, 'docs/plans/README.md'))) { fs.mkdirSync(at('docs/plans'), { recursive: true }); fs.copyFileSync(path.join(ENG, 'docs/plans/README.md'), at('docs/plans/README.md')); }
if (!hadSetup) fs.rmSync(path.join(LOCAL, 'SETUP-PROMPT.md'), { force: true });
fs.rmSync(path.join(LOCAL, '.starter', 'original-files.txt'), { force: true });
try { const pf = path.join(LOCAL, 'pre-install.json'), p = JSON.parse(fs.readFileSync(pf, 'utf8')); fs.writeFileSync(pf, JSON.stringify({ ...p, fresh: false }, null, 2) + '\n'); } catch { }
if (has('AGENTS.md') && !copies.has('AGENTS.md')) fs.rmSync(at('AGENTS.md'), { force: true });
fs.rmSync(at('CLAUDE.md'), { force: true });
// (the change log says what happened: moved, not a fresh install)
if (has('docs/DECISIONS.md')) { const t = fs.readFileSync(at('docs/DECISIONS.md'), 'utf8'); fs.writeFileSync(at('docs/DECISIONS.md'), t.replace(/(engine )installed( into \.anzuelo\/engine)(?![\s\S]*engine installed into)/, '$1moved$2')); }
// (Codex: the removal left the file without the engine's entries, and wire keeps such a file as it is. Rewired here,
// the project's own Codex hooks kept)
if (codexBefore && codexBefore.includes('hooks.mjs') && has('.codex', 'hooks.json') && !fs.readFileSync(at('.codex', 'hooks.json'), 'utf8').includes('hooks.mjs')) {
  let own = {}; try { own = JSON.parse(fs.readFileSync(at('.codex', 'hooks.json'), 'utf8')).hooks || {}; } catch { }
  fs.rmSync(at('.codex', 'hooks.json'));
  run([path.join(ENG, 'tools', 'hooks', 'wire.mjs')]);
  try { const j = JSON.parse(fs.readFileSync(at('.codex', 'hooks.json'), 'utf8')); for (const [ev, list] of Object.entries(own)) j.hooks[ev] = [...(j.hooks[ev] || []), ...[].concat(list)]; fs.writeFileSync(at('.codex', 'hooks.json'), JSON.stringify(j, null, 2) + '\n'); } catch { }
}
const sy = run([path.join(ENG, 'tools', 'hooks', 'hooks.mjs'), 'sync']);
if (sy.status !== 0) rollback(`sync after the move failed: ${(sy.stderr || sy.stdout).slice(-400)}`);
step('after-carry');

// ---- 7. proof: every project file the move did not mean to touch is byte for byte the same; the checks hold ----
const gone = [...present, ...removed, ...editedBoth, ...ownBoth, ...moveFiles, 'tools/hooks/state', 'AGENTS.md', 'CLAUDE.md'];
const meant = p => gone.some(g => p === g || p.startsWith(g.replace(/\/$/, '') + '/'));
const after = hashes(), changed = [];
for (const [p, h] of before) {
  if (meant(p)) continue;
  if (p === 'docs/DECISIONS.md') { if (!lf(fs.readFileSync(at(p))).startsWith(decisionsBefore)) changed.push(p); continue; }
  if (after.get(p) !== h) changed.push(p);
}
if (changed.length) rollback(`files the move should not touch changed: ${changed.slice(0, 10).join(', ')}`);
const auditOutAfter = run([path.join(ENG, 'tools', 'audit.mjs')]).stdout, auditAfter = fails(auditOutAfter);
if (auditAfter > auditBefore) {
  const was = new Set(failLines(auditOutBefore)), ls = String(auditOutAfter).split('\n'), out = [];
  ls.forEach((l, i) => { if (/^\s*FAIL\b/.test(l) && !was.has(l.trim().slice(0, 160))) out.push(l.trim(), ...ls.slice(i + 1, i + 4).filter(x => /^\s{2,}\S/.test(x) && !/^\s*(PASS|FAIL|WARN)\b/.test(x)).map(x => `  ${x.trim().slice(0, 220)}`)); });
  rollback(`the audit fails more after the move (${auditAfter} against ${auditBefore}):\n  ${out.join('\n  ')}`);
}
if (!quick) { const v2After = fails(run([path.join(ENG, 'tools', 'hooks', 'v2', 'selftest.mjs')], dest, 1800000).stdout); if (v2After > v2Before) rollback(`the v2 self-test fails more after the move (${v2After} against ${v2Before})`); }
step('after-proof');

// ---- 8. the move as its own commit ----
if (isGit) {
  git('add', '-A');
  const c = git('commit', '-q', '-m', 'Engine moved into .anzuelo/: its files left the project; edited defaults and the project\'s own runbooks, checks and skills are in .anzuelo/local');
  if (c.status !== 0 && !/nothing to commit/.test(`${c.stdout}${c.stderr}`)) rollback(`the move commit failed: ${(c.stderr || c.stdout).slice(-400)}`);
}
console.log(`\nMoved: the engine is in .anzuelo/engine at ${head.slice(0, 7)}, the project's files are as they were (${before.size - [...before.keys()].filter(meant).length} checked), the audit holds (${auditAfter} failing against ${auditBefore} before)${quick ? '' : ', the v2 self-test holds'}.${isGit ? ' The move is its own commit.' : ''}
Next, in this project's session: ${ownBoth.length ? `its own runbooks, checks and skills now live in .anzuelo/local, out of the project's git: "node .anzuelo/engine/tools/starter.mjs local-repo yes" gives them a history. ` : ''}${copies.has('AGENTS.md') ? 'AGENTS.md had project edits and is now the local copy of the rules: review it. ' : ''}The backup stays at ${tarball} until the owner removes it.`);
