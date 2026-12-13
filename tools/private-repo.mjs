// The private half's own git repository (.anzuelo/local, when the user said yes to one at install): its history follows
// the project's. It gets the project's git identity where it has none, ignores the engine's churn (.cache/ and hook
// state), and commits what changed, as the user, never pushed (it has no remote). Called by install and upgrade, and by
// the project's post-commit hook with the project commit's subject. A folder with no repository is skipped silently.
// Lesson (2026-12-13): the engine made the repository and never committed to it; one project's records sat
// uncommitted from setup on, another's repository had no commit and no identity.
import './hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

// (every GIT_* variable is dropped: a git hook runs with GIT_INDEX_FILE, and at times GIT_DIR, GIT_WORK_TREE or
// GIT_CONFIG_PARAMETERS, pointing at the PROJECT's repository, so "add" and "commit" here could have written the
// private files into the project's index and history. The author is the identity configured here, never an exported
// one. A short timeout per call and no signing prompt: a hook must never hang. Two reviews, 2026-12-13)
const ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
const run = (cwd, a, input) => spawnSync('git', a, { cwd, encoding: 'utf8', timeout: 15000, env: ENV, input });
const git = (cwd, ...a) => run(cwd, a);
const IGNORE = ['.cache/', 'tools/hooks/state/'];
const real = p => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };

// The folder is a repository of its own (its top level is the folder itself, not an enclosing project's).
export const isPrivateRepo = loc => fs.existsSync(path.join(loc, '.git')) && real((git(loc, 'rev-parse', '--show-toplevel').stdout || '').trim() || '/nonexistent') === real(loc);

// (a merge, cherry-pick, revert or rebase in progress there, or files left unmerged: never concluded by a hook, which
// would commit conflict markers as a two-parent commit)
function busy(loc) {
  const gd = path.resolve(loc, (git(loc, 'rev-parse', '--git-dir').stdout || '.git').trim());
  if (['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge', 'rebase-apply'].some(f => fs.existsSync(path.join(gd, f)))) return true;
  return !!(git(loc, 'diff', '--name-only', '--diff-filter=U').stdout || '').trim();
}

// The project's identity copied into the private repository where it has none of its own.
export function ensurePrivateRepo(loc, project) {
  if (!isPrivateRepo(loc)) return false;
  for (const k of ['user.name', 'user.email']) {
    if ((git(loc, 'config', '--local', '--get', k).stdout || '').trim()) continue;
    const v = (git(project, 'config', '--get', k).stdout || '').trim(); if (v) git(loc, 'config', '--local', k, v);
  }
  const gi = path.join(loc, '.gitignore'), have = fs.existsSync(gi) ? fs.readFileSync(gi, 'utf8') : '', lines = have.split(/\r?\n/).map(l => l.trim());
  const add = IGNORE.filter(l => !lines.includes(l) && !lines.includes(l.replace(/\/$/, '')));
  if (add.length) fs.writeFileSync(gi, `${have}${have && !have.endsWith('\n') ? '\n' : ''}${add.join('\n')}\n`);
  return true;
}

// Commits every change in the private repository; '' when there is none, or no repository, a merge or rebase in
// progress, or no identity to use.
export function commitPrivate(loc, project, subject) {
  if (!ensurePrivateRepo(loc, project) || busy(loc)) return '';
  git(loc, 'add', '-A');
  if (git(loc, 'diff', '--cached', '--quiet').status === 0) return '';
  if (!(git(loc, 'config', '--get', 'user.email').stdout || '').trim()) return '';
  const r = git(loc, '-c', 'commit.gpgsign=false', 'commit', '-q', '--no-edit', '-m', subject);
  return r.status === 0 ? (git(loc, 'rev-parse', '--short', 'HEAD').stdout || '').trim() : '';
}

// What the audit names: no commit yet, or changes not committed.
export function privateRepoState(loc) {
  if (!isPrivateRepo(loc)) return null;
  const commits = git(loc, 'rev-parse', '-q', '--verify', 'HEAD').status === 0;
  const dirty = (git(loc, 'status', '--porcelain').stdout || '').split('\n').filter(Boolean).length;
  return { commits, dirty };
}
