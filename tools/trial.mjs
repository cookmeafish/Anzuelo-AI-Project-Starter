#!/usr/bin/env node
// Proves the starter makes projects better and never worse. It builds realistic sample projects in a temp folder,
// brings the starter into each one (new, adopt, upgrade, and upgrade again), and checks every promise:
//   node tools/trial.mjs           all sample projects (about a minute)
//   node tools/trial.mjs --deep    also runs the engine's self-tests inside one adopted project (several minutes)
// Starter-only: projects never get this file. Prints TRIAL: PASS or TRIAL: FAIL with each broken promise.
// Each promise answers a question the user would otherwise have to ask: "did it touch my files?", "are my rules
// kept?", "are my secrets still out of git?", "do my own tests and git hooks still work?", "is it slower?", "does a
// second upgrade change anything?", "did anything private from the starter leak in?".
// (its hook promises were written for the old engine, v1, so it pins v1; the default engine, v2, has its own self-test)
process.env.STARTER_ENGINE ||= 'v1';
import { blockingStdio } from './hooks/hidewin.mjs'; // child processes start hidden (no console windows)
blockingStdio(); // (stdout and stderr blocking: process.exit() never cuts long output; see hidewin.mjs)
import { testDir, TEST_ROOT, cleanOld, cleanDead, watchStop, keepFailed } from './hooks/testtmp.mjs'; // fixtures under one temp root, removed at exit
cleanDead(); watchStop(); // (what a killed run left first: its process is gone; a STOP file ends this run)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { registerSuite } from './hooks/selftest-cache.mjs';

const STARTER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// --help, or a flag it doesn't know, prints the usage and runs nothing. Lesson (2026-11-06): a mistyped flag in a
// sibling tool started a 20-minute run.
{
  const odd = process.argv.slice(2).filter(a => /^-/.test(a) && a !== '--deep');
  if (odd.length) {
    const usage = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1).filter(l => /^\/\/ {2,}/.test(l)).map(l => l.replace(/^\/\/ /, '')).join('\n');
    const help = odd.every(a => a === '--help' || a === '-h');
    (help ? console.log : console.error)(`${help ? '' : `trial: unknown flag ${odd.join(', ')}; nothing was run. `}Usage:\n${usage}`);
    process.exit(help ? 0 : 2);
  }
}
// (its installs with the engine outside the project clone the starter's last commit: with uncommitted engine changes
// the trial would test that commit, not them, and could pass without ever running them. So it refuses, naming the
// files; the records a run writes don't count. Lesson (oversight, 2026-12-13): a pass for code that was never in the clone)
{
  const { isProofRecord } = await import('./hooks/selftest-cache.mjs');
  const st = spawnSync('git', ['status', '--porcelain', '--', 'tools', 'skills', 'packs', 'library', '.githooks', 'AGENTS.md'], { cwd: STARTER, encoding: 'utf8' });
  const dirty = st.status === 0 ? st.stdout.split('\n').filter(Boolean).map(l => l.slice(3).replace(/^"|"$/g, '')).filter(f => !isProofRecord(f) && !f.startsWith('tools/starter/reviews/')) : [];
  if (dirty.length) { console.error(`trial: not run. The engine has uncommitted changes (${dirty.slice(0, 5).join(', ')}${dirty.length > 5 ? `, and ${dirty.length - 5} more` : ''}), and the installs here clone the last commit, so those changes would not be tested. Commit them, then run the trial.`); process.exit(2); }
}
// (the trial runs on the machine as a test suite: another suite's hook timing sees it and says so, or waits. Lesson (a
// project's report): a timing taken during a release run's trial printed no "shared the machine" note)
let unregisterTrial = registerSuite({ suite: 'trial' }); process.on('exit', () => unregisterTrial());
const deep = process.argv.includes('--deep');
const env = { ...process.env, STARTER_ALLOW_DEV: '1' };
const run = (cmd, args, cwd, timeout = 300000) => spawnSync(cmd, args, { cwd, encoding: 'utf8', env, timeout });
const node = (args, cwd, timeout) => run(process.execPath, args, cwd, timeout);
const git = (args, cwd) => run('git', args, cwd);
const WORK = testDir('anzuelo-trial-');
const results = [];
const check = (project, promise, ok, detail = '') => results.push({ project, promise, ok: !!ok, detail });

const write = (dir, files) => { for (const [f, c] of Object.entries(files)) { const p = path.join(dir, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, c); } };
// every file under dir with its hash, skipping git's own data and the engine's local state
function snapshot(dir, skip = /^(\.git|tools\/hooks\/state|\.cache)(\/|$)/) {
  const out = {};
  (function walk(d) {
    for (const e of fs.readdirSync(path.join(dir, d), { withFileTypes: true })) {
      const p = d ? `${d}/${e.name}` : e.name;
      if (skip.test(p)) continue;
      if (e.isDirectory()) walk(p); else out[p] = crypto.createHash('sha1').update(fs.readFileSync(path.join(dir, p))).digest('hex');
    }
  })('');
  return out;
}
const gitRepo = (dir, msg = 'initial') => { git(['init', '-q', '-b', 'main'], dir); git(['config', 'user.email', 'trial'], dir); git(['config', 'user.name', 'Trial'], dir); git(['add', '-A'], dir); git(['commit', '-q', '-m', msg], dir); };
// an upgrade here skips its own self-test run (--deep runs the self-tests in an adopted project). Lesson: since upgrades
// run the self-tests, each trial upgrade took over the 5-minute limit on a busy machine and was killed mid-way.
const starterRun = (dir, ...flags) => node([path.join(STARTER, 'tools', 'new-project.mjs'), dir, '--dev', ...flags, ...(flags.includes('--upgrade') ? ['--no-selftest'] : [])], STARTER);
const ignored = (dir, p) => git(['check-ignore', '-q', '--no-index', p], dir).status === 0;

// ---------- the sample projects ----------
const SAMPLES = {
  'empty folder (new project)': { files: {}, mode: [] },
  'notes and data (knowledge, no git)': {
    files: { 'notes/trip ideas.md': '# Trip ideas\nKyoto in spring.\n', 'data/prices.csv': 'item,price\ntent,120\n', 'archive/old rules (CLAUDE.md).md': '# Old rules\nAlways cite sources.\n', 'README.md': '# My notes\n' },
    mode: ['--adopt'] },
  'node app with git, own rules, secrets and husky hooks': {
    files: {
      'package.json': JSON.stringify({ name: 'shop', version: '1.2.3', scripts: { test: 'node --test' } }, null, 2) + '\n',
      'src/price.mjs': 'export const total = (a, b) => a + b;\n',
      'test/price.test.mjs': "import test from 'node:test';\nimport assert from 'node:assert';\nimport { total } from '../src/price.mjs';\ntest('adds', () => assert.equal(total(2, 3), 5));\n",
      'AGENTS.md': '# Shop rules\n- Never change prices without a test.\n- Use metric units.\n',
      '.gitignore': 'node_modules/\n.env\ncoverage-custom/\n',
      '.env': 'API_KEY=not-a-real-key-123\n',
      '.env.example': 'API_KEY=\n',
      '.husky/pre-commit': '#!/bin/sh\necho own hook\n',
      '.claude/settings.json': JSON.stringify({ permissions: { allow: ['Bash(npm test)'] }, hooks: { Stop: [{ hooks: [{ type: 'command', command: 'echo mine' }] }] } }, null, 2) + '\n'
    },
    git: true, hooksPath: '.husky', mode: ['--adopt'] },
  'python app with CLAUDE.md only': {
    files: { 'app.py': 'print("hi")\n', 'CLAUDE.md': '# Python rules\n- Use type hints.\n', 'requirements.txt': 'requests\n' },
    git: true, mode: ['--adopt'] }
};

for (const [name, s] of Object.entries(SAMPLES)) {
  const dir = path.join(WORK, name.replace(/[^a-z0-9]+/gi, '-').replace(/-$/, ''));
  fs.mkdirSync(dir, { recursive: true });
  write(dir, s.files);
  if (s.git) { gitRepo(dir); if (s.hooksPath) git(['config', 'core.hooksPath', s.hooksPath], dir); }
  const before = snapshot(dir);
  const head = s.git ? git(['rev-parse', 'HEAD'], dir).stdout.trim() : '';
  const r = starterRun(dir, '--name', 'Trial', ...s.mode);
  check(name, 'the starter ran without an error', r.status === 0, (r.stderr || r.stdout).slice(-400));
  const after = snapshot(dir);

  // "did it touch my files?" Existing files keep their exact content; only these may grow, and only by appending
  const MAY_GROW = ['.gitignore', '.claude/settings.json'];
  for (const [f, h] of Object.entries(before)) {
    if (MAY_GROW.includes(f)) continue;
    check(name, `kept ${f} exactly as it was`, after[f] === h, after[f] ? 'content changed' : 'deleted');
  }
  if (before['.gitignore']) {
    const was = s.files['.gitignore'].split('\n').filter(Boolean), now = fs.readFileSync(path.join(dir, '.gitignore'), 'utf8').split(/\r?\n/);
    check(name, 'kept every existing .gitignore line', was.every(l => now.includes(l)), was.filter(l => !now.includes(l)).join(', '));
  }
  if (before['.claude/settings.json']) {
    const j = JSON.parse(fs.readFileSync(path.join(dir, '.claude/settings.json'), 'utf8'));
    check(name, "kept the user's own agent permissions and hooks", JSON.stringify(j.permissions || {}).includes('npm test') && JSON.stringify(j.hooks || {}).includes('echo mine'), JSON.stringify(j).slice(0, 300));
  }
  // "are my rules kept?" The user's rule files are untouched, and the starter's arrive beside them for setup to merge
  // the starter's rules are AGENTS.md (a clean clone has no CLAUDE.md: wire makes it on each machine)
  if (before['AGENTS.md'] || before['CLAUDE.md']) check(name, 'the starter\'s rules arrived as AGENTS.starter.md for setup to merge, and the project\'s own rules were kept for the merge check', after['AGENTS.starter.md'] && Object.keys(after).some(p => p.startsWith('.starter/original-rules/')));
  // "are my secrets still out of git?"
  if (s.files['.env']) check(name, '.env stays ignored by git', ignored(dir, '.env'));
  // a tracked .env.example must not keep ".env.*" out (Lesson: .env.local stayed unignored and git hygiene failed)
  if (s.files['.env.example'] && s.git) check(name, '.env.local is ignored while the tracked .env.example stays in git', ignored(dir, '.env.local') && !ignored(dir, '.env.example'));
  // (git can only answer inside a repository; a folder without git is checked once it becomes one)
  if (s.git) for (const p of ['tools/hooks/state/turn.json', '.codex/hooks.json', 'tools/starter.local.json', 'CLAUDE.md']) if (!before[p]) check(name, `${p} is ignored by git`, ignored(dir, p));
  if (s.git) {
    // "did it change my git history or hooks?"
    check(name, 'made no commit and left HEAD where it was', git(['rev-parse', 'HEAD'], dir).stdout.trim() === head);
    if (s.hooksPath) check(name, "kept the project's own git hooks switched on", git(['config', 'core.hooksPath'], dir).stdout.trim() === s.hooksPath);
  }
  // "do my own tests still pass?"
  if (s.files['package.json']) { const t = run(process.execPath, ['--test'], dir); check(name, "the project's own tests still pass", t.status === 0, (t.stdout + t.stderr).slice(-300)); }
  // "did anything private from the starter leak in?"
  for (const p of ['.starter-dev', '.private-terms', 'LICENSE', 'tools/trial.mjs', '.starter-template']) if (!before[p]) check(name, `no ${p} from the starter`, !fs.existsSync(path.join(dir, p)));
  check(name, "none of the starter's own plans came along", !fs.existsSync(path.join(dir, 'docs/plans')) || fs.readdirSync(path.join(dir, 'docs/plans')).every(n => n === 'README.md'));
  // "is everything wired and healthy?"
  const a = node(['tools/audit.mjs'], dir);
  check(name, 'the audit runs with no failed sweep', /audit: PASS/.test(a.stdout), a.stdout.split('\n').filter(l => /^FAIL|^\s+- /.test(l)).slice(0, 8).join(' | '));
  // "does the check a project runs after an upgrade pass here?" The v2 self-test, in every sample (adopted ones, with
  // their own rules, hooks and settings, too). Lessons (a project, 2026-11-13): it had only ever run in the starter; then
  // a fresh project passed while adopted ones failed on their own text, settings and hooks
  // (with packs/ and library/ parked, as a linked project has them: none of the starter's own paths. Lesson (a release,
  // 2026-11-15): the self-test read a pack's source path, passed in every sample, and crashed in every linked project)
  { const parked = path.join(WORK, `${path.basename(dir)}-selftest-parked`), moved = ['packs', 'library'].filter(d => fs.existsSync(path.join(dir, d)));
    fs.mkdirSync(parked, { recursive: true }); for (const d of moved) fs.renameSync(path.join(dir, d), path.join(parked, d));
    let v; try { v = node(['tools/hooks/v2/selftest.mjs'], dir); } finally { for (const d of moved) fs.renameSync(path.join(parked, d), path.join(dir, d)); }
    check(name, 'the v2 self-test passes in the project', v.status === 0 && /v2 selftest: ALL PASS/.test(v.stdout), (v.stdout.split('\n').filter(l => /^FAIL|^v2 selftest/.test(l)).slice(0, 5).join(' | ') || `${v.stderr || ''}`.slice(-300))); }
  // "does what the user saw still happen here?" The recorded real turns, through this sample's own hooks (Task 4)
  { const r = node([path.join(STARTER, 'tools/starter/real-turns/run.mjs'), '--project', dir], dir);
    check(name, 'the recorded real turns replay in the project', r.status === 0 && /REAL TURNS: PASS/.test(r.stdout), (r.stdout + r.stderr).slice(-300)); }
  // "is it slower?" The hooks stay within their speed budget
  const b = node(['tools/hooks/hooks.mjs', 'bench'], dir);
  check(name, 'the hooks stay within their speed budget', b.status === 0 && !/over budget|SLOW/i.test(b.stdout), b.stdout.slice(-300));

  // "does an upgrade keep my work, and a second upgrade change nothing?"
  write(dir, { 'docs/playbooks/my-own.md': '---\nname: my-own\nsummary: the project\'s own runbook\ntriggers: my own thing\nchecks: none - a sample runbook in the trial\n---\n# Playbook: my own\n## Steps\n1. Do it.\n## Done when\n- [ ] Done.\n' });
  // an outdated core check is refreshed by the upgrade; one the project marked "custom" is kept as it is
  // 3-way merge: an outdated entry still equal to what was shipped last time (tools/hooks/engine-checks.json) is refreshed;
  // one edited here is kept, marked "custom" and listed in the review; with no earlier shipped copy a differing entry is kept too
  const rqPath = path.join(dir, 'tools/hooks/requirements.json'), rq0 = JSON.parse(fs.readFileSync(rqPath, 'utf8'));
  const ecPath = path.join(dir, 'tools/hooks/engine-checks.json'), noPrev = /python/.test(name);
  const ec0 = fs.existsSync(ecPath) ? JSON.parse(fs.readFileSync(ecPath, 'utf8')) : { requirements: [] };
  const cited = rq0.requirements.find(r => r.tag === 'research-cited'), rooted = rq0.requirements.find(r => r.tag === 'debug-root-cause'), sec = rq0.requirements.find(r => r.tag === 'security-report');
  if (cited) { cited.require = { answerMatches: 'an old pattern' }; const e = ec0.requirements.find(r => r.tag === 'research-cited'); if (e) e.require = { answerMatches: 'an old pattern' }; } // as an older starter shipped it
  if (rooted) Object.assign(rooted, { custom: true, message: 'our own wording' });
  if (sec) sec.message = 'our own security wording'; // edited here, never shipped like this
  fs.writeFileSync(rqPath, JSON.stringify(rq0, null, 2) + '\n');
  if (noPrev) fs.rmSync(ecPath, { force: true }); else fs.writeFileSync(ecPath, JSON.stringify(ec0, null, 2) + '\n');
  // an older engine runbook: project.md with unlabeled "Done when" items, plus the project's own trigger, lessons and mark.
  // Lesson: project.md was never refreshed by upgrades, so done-when-labeled fired on the engine's own runbook.
  const pmPath = path.join(dir, 'docs/playbooks/project.md');
  const pmOld = fs.readFileSync(path.join(STARTER, 'docs/playbooks/project.md'), 'utf8').replace(/\s*\([^)]*\b(hooks?|judgment)\b[^)]*\)/g, '')
    .replace(/^triggers:\s*(.*)$/m, 'triggers: $1, our quarterly tidy-up').replace(/^---\r?\n/, '---\nhardened: 2026-10-01\n')
    .replace(/^## Pitfalls[^\n]*\n/m, m => m + '- Our own pitfall: run the sweeps before a release.\n')
    // a numbered section of its own (Lesson, field report: "### §11b Performance" vanished in an upgrade)
    .replace(/^### §12 /m, '### §11b Performance\n- Time the build after every change.\n\n### §12 ')
    // a check marker of the project's own on a Done-when item (Lesson, two field reports: an upgrade dropped it)
    .replace(/(Rule requests: every file was searched[^\n]*?)\.?\s*$/m, '$1 (answer: \\d+ hits?)') + '\n## Project lessons\n- Keep the menu to one screen.\n';
  // an older shipped version of a core check, from the starter's history, with no earlier engine-checks.json: never edited
  // here, so the upgrade refreshes it instead of keeping it as "custom". Lesson: older pack checks were all kept as edits.
  const firstRq = (() => { const g = git(['log', '--format=%H', '--reverse', '--', 'tools/hooks/requirements.json'], STARTER).stdout.split('\n')[0]; try { return JSON.parse(git(['show', `${g}:tools/hooks/requirements.json`], STARTER).stdout).requirements; } catch { return []; } })();
  const oldShipped = noPrev ? firstRq.find(o => o.tag !== 'research-cited' && rq0.requirements.some(r => r.tag === o.tag && !r.custom && JSON.stringify(r) !== JSON.stringify(o)) && !['security-report', 'debug-root-cause'].includes(o.tag)) : null;
  if (oldShipped) { rq0.requirements = rq0.requirements.map(r => r.tag === oldShipped.tag ? oldShipped : r); fs.writeFileSync(rqPath, JSON.stringify(rq0, null, 2) + '\n'); }
  fs.writeFileSync(pmPath, pmOld);
  // installed pack and enabled library skill whose checks this project never got (as with an older starter): the
  // upgrade adds them, with their rule-enforcement rows, and lists them in the review.
  // Lesson: upgrades merged only core checks, so the live hooks skipped pack and library checks the self-tests ran.
  const packSample = /knowledge/.test(name), packTags = ['knowledge-source-trigger', 'a11y-checked'];
  if (packSample) {
    const cfgP = path.join(dir, 'tools/hooks/config.json');
    fs.writeFileSync(cfgP, JSON.stringify({ ...JSON.parse(fs.readFileSync(cfgP, 'utf8')), autonomy: 'auto' }, null, 2) + '\n');
    fs.appendFileSync(path.join(dir, 'docs/DECISIONS.md'), '\n## Setup interview (2026-10-18)\n' + ['Involvement: decide', 'Focus: trip notes', 'Kind of work: knowledge', 'Visual interface: a small page',
      'Typical requests: see docs/BRIEF.md', 'Inputs: notes and prices', 'People: one', 'Sensitive data: none', 'Constraints: none', 'Quality bar: sourced', 'Always/never: none'].map(a => `- ${a.replace(': ', ': assumed - ')}`).join('\n') + '\n');
    const ip = node(['tools/packs.mjs', 'install', 'knowledge'], dir), en = node(['tools/skills.mjs', 'enable', 'frontend-design'], dir);
    check(name, 'the knowledge pack installs and frontend-design enables', ip.status === 0 && en.status === 0, `${ip.stdout.slice(-200)} ${ip.stderr.slice(0, 200)} ${en.stderr.slice(0, 200)}`);
    const rq = JSON.parse(fs.readFileSync(path.join(dir, 'tools/hooks/requirements.json'), 'utf8'));
    rq.requirements = rq.requirements.filter(r => !packTags.includes(r.tag));
    fs.writeFileSync(path.join(dir, 'tools/hooks/requirements.json'), JSON.stringify(rq, null, 2) + '\n');
    const ep = path.join(dir, 'docs/checks/rule-enforcement.md');
    fs.writeFileSync(ep, fs.readFileSync(ep, 'utf8').split('\n').filter(l => !packTags.some(t => l.includes(t))).join('\n'));
    // a pack skill as an older release shipped it (plus a trigger of the project's own), a pack file edited here, and an
    // engine from before the "Involvement" question. Lesson: pack files were never refreshed, and a new setup question
    // failed audit --setup with no word in the upgrade review.
    const kc = 'skills/knowledge-capture/SKILL.md', first = git(['log', '--format=%H', '--reverse', '--', `packs/knowledge/files/${kc}`], STARTER).stdout.split('\n')[0];
    fs.writeFileSync(path.join(dir, kc), git(['show', `${first}:packs/knowledge/files/${kc}`], STARTER).stdout.replace(/^triggers:(.*)$/m, 'triggers:$1, our trip tally'));
    fs.appendFileSync(path.join(dir, 'docs/checks/evidence-standards.md'), '\n- Our own rule: two sources for every price.\n');
    // a file the enabled skill gained after this project got it (its SKILL.md links it)
    fs.rmSync(path.join(dir, 'skills/frontend-design/templates.md'), { force: true });
    const dp = path.join(dir, 'docs/DECISIONS.md'), hp = path.join(dir, 'tools/hooks/setupinfo.mjs'); // (where the questions live)
    fs.writeFileSync(dp, fs.readFileSync(dp, 'utf8').replace(/^- Involvement:.*\n/m, ''));
    fs.writeFileSync(hp, fs.readFileSync(hp, 'utf8').replace("export const INTERVIEW = ['Involvement', ", 'export const INTERVIEW = ['));
  }
  // a project made before engine v2 has no tools/hooks/v2 folder
  fs.rmSync(path.join(dir, 'tools/hooks/v2'), { recursive: true, force: true });
  // (a project's copy of the project maker as an early install left it: upgrades never refreshed it, and once the engine
  // moved its body to hooks-main.mjs it no longer loaded. Lesson (a project's upgrade report))
  write(dir, { 'tools/new-project.mjs': "import { CORE_SKILLS } from './hooks/hooks.mjs';\nconsole.log(CORE_SKILLS);\n" });
  const mine = snapshot(dir);
  // the dry run's summary names the refreshed checks and their file, never a "(root)" file. Lesson (two field reports):
  // a refreshed check showed as "(root) 1", which reads as a file outside tools/, a reason to stop the upgrade
  // (and a dry run writes nothing: every file of the project, the engine's own included, hashes the same after it.
  // Lesson (a field report, 2026-11-10): in the other layout a dry run upgraded for real; this layout gets the same proof)
  {
    const d = starterRun(dir, '--upgrade', '--dry-run'), out = d.stdout || '', after = snapshot(dir);
    const changed = [...new Set([...Object.keys(mine), ...Object.keys(after)])].filter(k => mine[k] !== after[k]);
    check(name, 'a dry-run upgrade changes no file of the project', d.status === 0 && !changed.length, `${d.status} ${changed.slice(0, 5).join(', ')} ${(d.stderr || '').slice(0, 200)}`);
    if (cited && !noPrev) check(name, 'a dry-run upgrade lists refreshed checks by name and file, not as a root file', !/\(root\)/.test(out) && /refresh .*research-cited.* in tools\/hooks\/requirements\.json/.test(out), out.slice(0, 400));
  }
  const u1 = starterRun(dir, '--upgrade', '--accept-findings');
  check(name, 'an upgrade refreshes the project\'s copy of the project maker (tools/new-project.mjs), which an old install left stale',
    (() => { try { return fs.readFileSync(path.join(dir, 'tools/new-project.mjs')).equals(fs.readFileSync(path.join(STARTER, 'tools/new-project.mjs'))); } catch { return false; } })(), (u1.stdout || '').split('\n').filter(l => /new-project/.test(l)).join(' | ').slice(0, 300));
  const rq1 = JSON.parse(fs.readFileSync(rqPath, 'utf8')).requirements, starterRq = JSON.parse(fs.readFileSync(path.join(STARTER, 'tools/hooks/requirements.json'), 'utf8')).requirements;
  const review = (() => { try { return fs.readFileSync(path.join(dir, 'docs/DECISIONS.md'), 'utf8'); } catch { return ''; } })();
  if (cited && !noPrev) check(name, 'an upgrade refreshes an outdated core skill check the project never edited', JSON.stringify(rq1.find(r => r.tag === 'research-cited')?.require) === JSON.stringify(starterRq.find(r => r.tag === 'research-cited')?.require));
  if (cited && noPrev) check(name, 'with no earlier shipped copy, an upgrade keeps a differing core check and lists it in the review', rq1.find(r => r.tag === 'research-cited')?.require?.answerMatches === 'an old pattern' && /- check: research-cited, kept your edited version/.test(review));
  if (sec) check(name, 'an upgrade keeps a core check edited in the project, marks it custom and lists it in the review', rq1.find(r => r.tag === 'security-report')?.message === 'our own security wording' && rq1.find(r => r.tag === 'security-report')?.custom === true && /- check: security-report, kept your edited version/.test(review), review.slice(-600));
  if (rooted) check(name, 'an upgrade keeps a core check the project marked "custom"', rq1.find(r => r.tag === 'debug-root-cause')?.message === 'our own wording');
  if (oldShipped) check(name, 'with no earlier shipped copy, an upgrade still refreshes a check equal to an older shipped version', !rq1.find(r => r.tag === oldShipped.tag)?.custom && !new RegExp(`- check: ${oldShipped.tag}, kept`).test(review), oldShipped.tag);
  check(name, "an upgrade moves a pitfall the project wrote into an engine runbook to its Project lessons, and lists it in the review",
    /^## Project lessons[\s\S]*Our own pitfall: run the sweeps/m.test(fs.readFileSync(pmPath, 'utf8')) && /- lessons: docs\/playbooks\/project\.md became an engine file/.test(review), review.slice(-400));
  check(name, 'an upgrade keeps a section the project added to an engine runbook, under its Project lessons, and lists it in the review',
    /^## Project lessons[\s\S]*^### §11b Performance\n- Time the build after every change\./m.test(fs.readFileSync(pmPath, 'utf8')) && /- sections: docs\/playbooks\/project\.md is an engine file, so the section "§11b Performance"/.test(review), review.slice(-400));
  check(name, 'an upgrade runs without an error', u1.status === 0, (u1.stderr || u1.stdout).slice(-400));
  // (Lesson (two projects): upgrades never installed engine v2's folder, so after v2 became the default their prompt
  // and Stop hooks failed to load it and ran nothing)
  {
    const v2files = fs.readdirSync(path.join(STARTER, 'tools/hooks/v2')).filter(f => f.endsWith('.mjs'));
    const missing = v2files.filter(f => !fs.existsSync(path.join(dir, 'tools/hooks/v2', f)));
    const p = spawnSync(process.execPath, [path.join(dir, 'tools/hooks/hooks.mjs'), 'prompt'], { cwd: dir, encoding: 'utf8', input: JSON.stringify({ prompt: 'add a recipe card', session_id: 'trial-v2-load' }), env: { ...process.env, STARTER_ENGINE: 'v2' } });
    check(name, 'an upgrade installs engine v2 in a project made before it, and its prompt hook loads',
      !missing.length && !/\[hooks v2 \w+\] error/.test(p.stderr || ''), missing.length ? `missing: ${missing.join(', ')}` : (p.stderr || '').slice(0, 300));
  }
  check(name, "an upgrade keeps a check marker the project put on an engine runbook's Done-when item",
    /Rule requests: every file was searched[^\n]*\(answer: \\d\+ hits\?\)/.test(fs.readFileSync(pmPath, 'utf8')), (/Rule requests: every file was searched[^\n]*/.exec(fs.readFileSync(pmPath, 'utf8')) || [''])[0].slice(-160));
  const pmNew = fs.readFileSync(pmPath, 'utf8'), dw = (/^## Done when[^\n]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(pmNew)?.[1] || '').split('\n').filter(l => /^\s*- \[[ x]\]/.test(l));
  check(name, "an upgrade refreshes the engine's project runbook (every Done when item labeled) and keeps its trigger, lessons and hardened mark",
    dw.length && dw.every(l => /\b(hooks?\s*:|judgment\b)|\((?:file|ran|answer)\s*:/.test(l)) && /^triggers:.*our quarterly tidy-up/m.test(pmNew) && pmNew.includes('Keep the menu to one screen.') && /^hardened: 2026-10-01$/m.test(pmNew),
    dw.filter(l => !/\b(hooks?\s*:|judgment\b)|\((?:file|ran|answer)\s*:/.test(l)).slice(0, 2).join(' | ') || pmNew.slice(0, 300));
  if (packSample) {
    const ruleMap = fs.readFileSync(path.join(dir, 'docs/checks/rule-enforcement.md'), 'utf8');
    const got = packTags.filter(t => rq1.some(r => r.tag === t && (r.pack === 'knowledge' || r.skill === 'frontend-design')));
    check(name, 'an upgrade adds the new checks of an installed pack and an enabled library skill, with their rows, and lists them in the review',
      got.length === 2 && packTags.every(t => ruleMap.includes(t) && new RegExp(`- check: ${t}, added from`).test(review)), `got ${got.join(', ')} | ${review.slice(-500)}`);
    const kcNow = fs.readFileSync(path.join(dir, 'skills/knowledge-capture/SKILL.md'), 'utf8'), kcStarter = fs.readFileSync(path.join(STARTER, 'packs/knowledge/files/skills/knowledge-capture/SKILL.md'), 'utf8');
    const trig = t => (/^triggers:\s*(.*)$/m.exec(t)?.[1] || '').split(',').map(s => s.trim());
    check(name, "an upgrade refreshes a pack skill the project never edited, keeping the trigger it added, and keeps a pack file it edited",
      trig(kcStarter).every(t => trig(kcNow).includes(t)) && trig(kcNow).includes('our trip tally') && fs.readFileSync(path.join(dir, 'docs/checks/evidence-standards.md'), 'utf8').includes('Our own rule: two sources for every price.'),
      kcNow.slice(0, 300));
    check(name, 'an upgrade brings a file an enabled skill gained since, so its links resolve', fs.existsSync(path.join(dir, 'skills/frontend-design/templates.md')));
    // what the upgrade wrote is the engine's, so the next Stop doesn't count it as the agent's new files (plan-required)
    const ew = (() => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'tools/hooks/state/engine-writes.json'), 'utf8')); } catch { return {}; } })();
    check(name, "an upgrade records the files it wrote as the engine's, so they don't ask for a plan", ['skills/frontend-design/templates.md', 'skills/knowledge-capture/SKILL.md', 'tools/hooks/requirements.json'].every(f => ew[f]), Object.keys(ew).slice(0, 8).join(', '));
    check(name, 'an upgrade names a setup question added since the project was set up', /- interview: Involvement \(new setup question/.test(review), review.slice(-500));
  }
  const afterUp = snapshot(dir);
  check(name, "an upgrade keeps the project's own runbook", afterUp['docs/playbooks/my-own.md'] === mine['docs/playbooks/my-own.md']);
  for (const f of Object.keys(before)) if (!MAY_GROW.includes(f)) check(name, `an upgrade kept ${f}`, afterUp[f] === before[f]);
  const u2 = starterRun(dir, '--upgrade', '--accept-findings');
  const again = snapshot(dir, /^(\.git|tools\/hooks\/state|\.cache|\.starter-backup[^/]*|docs\/DECISIONS\.md|docs\/CHANGELOG\.md)(\/|$)/);
  const prev = Object.fromEntries(Object.entries(afterUp).filter(([f]) => !/^(\.starter-backup[^/]*|docs\/DECISIONS\.md|docs\/CHANGELOG\.md)(\/|$)/.test(f)));
  const diff = [...new Set([...Object.keys(prev), ...Object.keys(again)])].filter(f => prev[f] !== again[f]);
  check(name, 'a second upgrade changes nothing', u2.status === 0 && !diff.length, diff.slice(0, 8).join(', '));

  // "are my own saved checks still enforced after a plain upgrade?" One in requirements.json only, one a runbook already
  // says by marker, one moved to a runbook with its tag: a plain upgrade (no --accept-findings) moves the first into
  // docs/checks/always.md once, leaves the others, and does not roll back. Lesson (a field report): the after-check asked
  // for a convert only the upgrade brings, so every plain upgrade of a project with its own checks rolled back.
  if (s.files['package.json']) {
    const rqP = path.join(dir, 'tools/hooks/requirements.json'), own = JSON.parse(fs.readFileSync(rqP, 'utf8'));
    own.requirements.push({ tag: 'prices-tested', rule: '4', when: { answerMatches: 'price' }, require: { answerMatches: 'tested (with|by)' }, message: 'Say how a price change was tested (the test name)' },
      { tag: 'units-named', rule: '4', when: { answerMatches: 'weight' }, require: { answerMatches: '\\bkg\\b' }, message: 'Name the units' },
      { tag: 'stock-dated', rule: '4', when: { answerMatches: 'stock' }, require: { answerMatches: 'As of \\d' }, message: 'Date the stock count' });
    fs.writeFileSync(rqP, JSON.stringify(own, null, 2) + '\n');
    write(dir, { 'docs/playbooks/stock.md': '---\nname: stock\nsummary: Answer stock questions\ntriggers: the stock count\nchecks: none - a sample runbook in the trial\n---\n# Stock\n## Steps\n1. Count.\n## Done when\n- [ ] Units named (answer: \\bkg\\b)\n- [ ] Dated (answer: As of). <!-- req: stock-dated -->\n' });
    const u4 = starterRun(dir, '--upgrade'), al = (() => { try { return fs.readFileSync(path.join(dir, 'docs/checks/always.md'), 'utf8'); } catch { return ''; } })();
    const left = node(['tools/always.mjs', 'pending'], dir), engineLines = (fs.readFileSync(path.join(dir, 'docs/DECISIONS.md'), 'utf8').match(/^- \d{4}-\d\d-\d\d: engine rolled back/gm) || []).length;
    check(name, "a plain upgrade moves the project's own saved checks into docs/checks/always.md once each, skips the ones its runbooks already hold, and does not roll back",
      u4.status === 0 && (al.match(/req: prices-tested\b/g) || []).length === 1 && /\(the test name\)/.test(al) && !/req: (units-named|stock-dated)/.test(al) && left.status === 0 && engineLines === 0,
      `status ${u4.status} ${(u4.stderr || '').slice(0, 300)} | ${al.split('\n').filter(l => /req:/.test(l)).join(' / ') || 'no lines'} | pending ${left.stdout.trim()} | rollbacks ${engineLines}`);
  }

  // "if an upgrade breaks something, is my project exactly as it was?" A project file names the old self-test file, which
  // the upgrade retires (a doc names it too, which the upgrade rewrites): the references sweep then fails, the upgrade
  // rolls back, and every file must match. Lesson: a rollback left rewritten docs and new skill copies behind.
  if (!noPrev) {
    const oldRef = '`node tools/hooks/' + 'test-hooks.mjs`'; // split, so the starter's own audit doesn't read it as a reference
    write(dir, { 'tools/hooks/test-hooks.mjs': '// an old engine file\n', 'docs/old-notes.md': `# Old notes\nRun ${oldRef} after hook changes.\n`, 'tools/my-tool.mjs': `// run ${oldRef} before this tool\n` });
    // an enabled library skill as an older release shipped it, so the upgrade refreshes it and the sync rewrites its
    // mirrors. Lesson: a rollback restored the skill but left the new engine's mirrors and generated runbook skills.
    const fd = 'library/skills/frontend-design/SKILL.md', fdOld = git(['log', '--format=%H', '--reverse', '--', fd], STARTER).stdout.split('\n')[0];
    if (packSample && fdOld) { fs.writeFileSync(path.join(dir, 'skills/frontend-design/SKILL.md'), git(['show', `${fdOld}:${fd}`], STARTER).stdout); node(['tools/hooks/hooks.mjs', 'sync'], dir); }
    const pre = snapshot(dir, /^(\.git|tools\/hooks\/state|\.cache)(\/|$)/);
    const u3 = starterRun(dir, '--upgrade');
    const post = snapshot(dir, /^(\.git|tools\/hooks\/state|\.cache)(\/|$)/);
    // (but for the one dated line that records the rollback at the end of docs/DECISIONS.md)
    const decPath = path.join(dir, 'docs/DECISIONS.md'), dec = fs.existsSync(decPath) ? fs.readFileSync(decPath, 'utf8') : '';
    const lastLine = /- \d{4}-\d\d-\d\d: engine rolled back: [^\n]*\n$/.exec(dec), rest = lastLine ? dec.slice(0, lastLine.index) : null;
    const decOk = rest !== null && [rest, rest.replace(/\n$/, '')].some(t => crypto.createHash('sha1').update(t).digest('hex') === pre['docs/DECISIONS.md']);
    const moved = [...new Set([...Object.keys(pre), ...Object.keys(post)])].filter(f => pre[f] !== post[f] && !(f === 'docs/DECISIONS.md' && decOk));
    check(name, 'an upgrade that breaks a passing check rolls back to exactly the project it was, with its dated record line', u3.status === 1 && /ROLLED BACK/.test(u3.stderr) && /exactly as it was/.test(u3.stderr) && !moved.length,
      `status ${u3.status} | ${moved.slice(0, 6).join(', ')} | ${(u3.stderr || '').slice(0, 300)}`);
    // a rolled-back run never reads as a success: no change log ahead of the notice
    check(name, 'a rolled-back upgrade leads with ROLLED BACK and prints no change log', /^ROLLED BACK/.test(u3.stderr.trim()) && !/^(updated|created)\s/m.test(u3.stdout), u3.stdout.slice(0, 300));
    for (const f of ['tools/hooks/test-hooks.mjs', 'docs/old-notes.md', 'tools/my-tool.mjs']) fs.rmSync(path.join(dir, f), { force: true });
  }

  // "is everything that helps added, and nothing that doesn't?" The fit checklist starts undecided, and after the AI
  // fills it the way setup does (no question to the user), it validates. Run last: setup changes the project's files.
  if (s.files['package.json']) {
    const fit = (...a) => node(['tools/fit.mjs', ...a], dir);
    fit();
    const open = fit('check');
    const cp = path.join(dir, 'tools/hooks/config.json');
    fs.writeFileSync(cp, JSON.stringify({ ...JSON.parse(fs.readFileSync(cp, 'utf8')), autonomy: 'auto' }, null, 2) + '\n');
    const answers = ['Involvement: decide', 'Focus: the shop prices', 'Kind of work: software', 'Visual interface: no', 'Typical requests: see docs/BRIEF.md', 'Inputs: the code',
      'People: one', 'Sensitive data: the API key in .env', 'Constraints: none', 'Quality bar: tested', 'Always/never: none'];
    fs.appendFileSync(path.join(dir, 'docs/DECISIONS.md'), `\n## Setup interview (2026-10-18)\n${answers.map(a => `- ${a.replace(': ', ': assumed - ')}`).join('\n')}\n`);
    const inst = node(['tools/packs.mjs', 'install', 'app'], dir);
    const rows = JSON.parse(fit('--json').stdout || '[]');
    const list = rows.map(r => r.item === 'ripgrep' ? { item: r.item, kind: r.kind, decision: 'later - when: the code passes 500 files', reason: 'the agent search tool is fast enough until the code grows much larger' }
      : { item: r.item, kind: r.kind, decision: r.present ? 'add' : 'skip', reason: r.present ? `Worth it: ${r.item} is set up and its checks catch mistakes in the shop code / a little upkeep`
        : `${r.item} adds nothing a small priced-items shop needs yet, so it would only cost upkeep${r.signals.length ? `, even with ${r.signals.join(' and ')}` : ''}` });
    fs.writeFileSync(path.join(WORK, 'fit-decisions.json'), JSON.stringify(list));
    fit('decide', '--file', path.join(WORK, 'fit-decisions.json'));
    const done = fit('check'), sum = fit('summary');
    // "does the recommended last step of setup keep the project healthy?" link (or keep, or remove) takes packs/ and
    // library/ out of the project; the audit must still pass without them. Lesson: right after link, the audit failed on
    // library tags the project had never enabled. (Linking itself waits for setup to finish, so its effect is made here.)
    const parked = path.join(WORK, `${path.basename(dir)}-parked`);
    fs.mkdirSync(parked, { recursive: true });
    for (const d of ['packs', 'library']) if (fs.existsSync(path.join(dir, d))) fs.renameSync(path.join(dir, d), path.join(parked, d));
    const la = node(['tools/audit.mjs'], dir);
    for (const d of ['packs', 'library']) if (fs.existsSync(path.join(parked, d))) fs.renameSync(path.join(parked, d), path.join(dir, d));
    check(name, 'without packs/ and library/ (as after starter.mjs link) the audit still passes', /audit: PASS/.test(la.stdout),
      la.stdout.split('\n').filter(l => /^FAIL|^\s+- /.test(l)).slice(0, 6).join(' | '));
    check(name, 'the fit checklist starts undecided and validates after setup-style filling', /FIT: FAIL/.test(open.stdout) && inst.status === 0 && /FIT: PASS/.test(done.stdout) && /Added: [^.]*\bapp\b/.test(sum.stdout) && /Later: ripgrep \(when: the code passes 500 files\)/.test(sum.stdout),
      `${open.stdout.slice(-120)} | ${inst.stderr.slice(0, 200)} | ${done.stdout.slice(0, 400)} | ${sum.stdout.slice(0, 200)}`);
  }
}

// ---------- an adopted project with the engine in .anzuelo/engine ----------
// (its git hooks live in the engine's folder, and the project root has no tools/hooks: each hook finds the guard
// beside itself. Lesson (a project, 2026-11-13): every commit failed with "Cannot find module .../tools/hooks/git-guard.mjs")
{
  const name = 'adopted project with the engine in .anzuelo/engine', dir = path.join(WORK, 'engine-in-anzuelo');
  // (as the established app it stands for: its own tracked skills under .claude/skills/, one named like an engine skill,
  // and its own .claude/settings.local.json with the user's permissions, environment and a hook. Oversight, 2026-11-13)
  const ownSkill = '---\nname: release-notes\ndescription: Write the release notes\n---\n# Release notes\nRun `node .claude/skills/release-notes/make.js`.\n';
  const ownDebug = '---\nname: debug\ndescription: The project\'s own debugging steps\n---\n# Debug\nOpen the "logs" panel first.\n';
  const ownLocal = { permissions: { allow: ['Bash(yarn test:*)'], deny: ['Bash(rm -rf:*)'] }, env: { APP_MODE: 'dev' }, hooks: { PostToolUse: [{ matcher: 'Edit', hooks: [{ type: 'command', command: 'node scripts/own-lint.js' }] }] } };
  // (its own large rules files, for two tools, and its own scripts: the install sets light mode, no record asks, its
  // gates, and no screen items; the rules files are never written. Oversight, 2026-11-13)
  const bigRules = `# Project rules\n${'- Keep the "garden" logic in src/core; never call the network from a component.\n'.repeat(700)}`;
  // (a tracked app doc that happens to hold a name marker: the engine never rewrites it)
  const guideText = '# Guide\nWelcome to <!--name:PROJECT_NAME-->Garden App<!--/name-->, version 2.\n';
  // (no .gitignore of its own, and its own app data tracked in .cache/: neither is the engine's business)
  write(dir, { 'README.md': '# Garden log\n', 'notes/plants.md': 'Tomatoes by the fence.\n', '.claude/skills/release-notes/SKILL.md': ownSkill, '.claude/skills/release-notes/make.js': 'console.log("notes");\n', '.claude/skills/debug/SKILL.md': ownDebug, '.cache/app-data.json': '{"items":3}\n', 'docs/guide.md': guideText, 'CLAUDE.md': bigRules, 'AGENTS.md': '# Rules for another tool\nKeep answers short.\n', 'package.json': JSON.stringify({ name: 'garden', version: '1.0.0', scripts: { test: 'node -e 0', build: 'node -e 0', 'e2e:drive': 'node -e 0' } }, null, 2) + '\n' }); gitRepo(dir);
  const ownLocalRules = '# My notes for this machine\nAnswer in short paragraphs; the "staging" server is down on Fridays.\n';
  write(dir, { '.claude/settings.local.json': JSON.stringify(ownLocal, null, 2) + '\n', 'CLAUDE.local.md': ownLocalRules });
  // (an adopted project keeps the engine's state in the user's profile: a test profile here, never the real one)
  const thome = path.join(WORK, `home-${name.replace(/\W+/g, '-').slice(0, 40)}`); fs.mkdirSync(thome, { recursive: true });
  const genv = { ...env, ANZUELO_SESSION_GATE: 'off', USERPROFILE: thome, HOME: thome }; delete genv.CLAUDE_CODE_SESSION_ID; delete genv.CLAUDECODE;
  const inst = spawnSync(process.execPath, [path.join(STARTER, 'tools', 'starter.mjs'), 'install', dir], { cwd: STARTER, encoding: 'utf8', env: genv, timeout: 300000 });
  const hooksPath = git(['config', '--get', 'core.hooksPath'], dir).stdout.trim();
  const commit = (file, msg) => { write(dir, { [file]: 'x\n' }); spawnSync('git', ['add', file], { cwd: dir, env: genv }); return spawnSync('git', ['commit', '-q', '-m', msg], { cwd: dir, encoding: 'utf8', env: genv }); };
  const ok = commit('notes/beans.md', 'Add the beans'), credit = commit('notes/peas.md', 'Add the peas\n\nCo-Authored-By: Claude <noreply@anthropic.com>');
  check(name, 'a commit runs the engine\'s git guard from .anzuelo/engine and goes through; one crediting an AI is refused by it',
    inst.status === 0 && /\.anzuelo\/engine\/\.githooks$/.test(hooksPath.replace(/\\/g, '/')) && ok.status === 0 && credit.status !== 0 && !/Cannot find module/.test(`${ok.stderr}${credit.stderr}`),
    JSON.stringify({ inst: inst.status, err: (inst.stderr || '').slice(0, 200), hooksPath, ok: [ok.status, (ok.stderr || '').slice(0, 200)], credit: [credit.status, (credit.stderr || '').slice(0, 200)] }));
  // (its own skills untouched, the engine's copies hidden from git one by one, and a new skill of its own visible)
  const rd = f => { try { return fs.readFileSync(path.join(dir, f), 'utf8'); } catch { return null; } };
  write(dir, { '.claude/skills/garden-plan/SKILL.md': '---\nname: garden-plan\ndescription: Plan the beds\n---\n# Garden plan\n' });
  const st = git(['status', '--porcelain', '-uall'], dir).stdout, copies = fs.existsSync(path.join(dir, '.claude/skills/plan/.mirror'));
  check(name, 'its own skills under .claude/skills/ are kept as they were (one named like an engine skill too), the engine\'s skill copies stay out of git, and a new skill of its own shows in git status',
    rd('.claude/skills/release-notes/SKILL.md') === ownSkill && rd('.claude/skills/debug/SKILL.md') === ownDebug && !fs.existsSync(path.join(dir, '.claude/skills/debug/.mirror'))
      && copies && !/\.claude\/skills\/plan\//.test(st) && /\?\? \.claude\/skills\/garden-plan\/SKILL\.md/.test(st),
    JSON.stringify({ copies, status: st.split('\n').filter(l => /skills/.test(l)).slice(0, 6), ownDebugKept: rd('.claude/skills/debug/SKILL.md') === ownDebug }));
  // (a push goes through: the push check looks only at what the engine wrote, never the project's own skill, its own
  // .cache data or its missing .gitignore; one that would carry an engine file is refused)
  const remote = path.join(WORK, 'engine-in-anzuelo-remote.git'); git(['init', '-q', '--bare', remote], WORK);
  const push = spawnSync('git', ['push', '-q', remote, 'HEAD:main'], { cwd: dir, encoding: 'utf8', env: genv });
  spawnSync('git', ['add', '-f', 'CLAUDE.local.md'], { cwd: dir, env: genv }); spawnSync('git', ['commit', '-q', '--no-verify', '-m', 'Add local rules'], { cwd: dir, env: genv });
  const leak = spawnSync('git', ['push', '-q', remote, 'HEAD:main'], { cwd: dir, encoding: 'utf8', env: genv });
  spawnSync('git', ['reset', '-q', '--soft', 'HEAD~1'], { cwd: dir, env: genv }); spawnSync('git', ['rm', '-q', '--cached', 'CLAUDE.local.md'], { cwd: dir, env: genv });
  check(name, 'a push goes through the engine\'s push check: the project\'s own skill, its own .cache data and its missing .gitignore are not the engine\'s business; a push carrying an engine file is refused',
    push.status === 0 && leak.status !== 0 && /engine's files are committed/.test(leak.stderr || ''), JSON.stringify({ push: [push.status, (push.stderr || '').slice(0, 300)], leak: [leak.status, (leak.stderr || '').slice(0, 200)] }));
  const lr = rd('CLAUDE.local.md') || '';
  check(name, 'its own CLAUDE.local.md keeps every line of the user\'s; the engine only adds its import line', lr.includes(ownLocalRules.trim()) && /^@\.anzuelo\/(engine|local)\/AGENTS\.md$/m.test(lr), JSON.stringify(lr.slice(0, 300)));
  // (the acknowledgement works in this layout: the session note and the hints name .anzuelo/local/.cache/ for the
  // engine's scratch, and an Issue line written there, quoting something, shows "acknowledged")
  {
    const hk = path.join(dir, '.anzuelo/engine/tools/hooks/hooks.mjs'), sid = 'splitack', tp = path.join(dir, '.anzuelo/local/.cache', `${sid}.jsonl`);
    fs.mkdirSync(path.dirname(tp), { recursive: true });
    const henv = { ...genv, STARTER_ENGINE: 'v2', CLAUDE_PROJECT_DIR: dir }; delete henv.ANZUELO_ROOT;
    const row = r => fs.appendFileSync(tp, JSON.stringify({ timestamp: new Date().toISOString(), ...r }) + '\n');
    const hook = (cmd, extra) => { const r = spawnSync(process.execPath, [hk, cmd], { cwd: dir, encoding: 'utf8', env: henv, input: JSON.stringify({ session_id: sid, transcript_path: tp, ...extra }) }); return (r.stdout || '') + (r.stderr || ''); };
    const session = hook('session', { source: 'startup' });
    row({ type: 'user', message: { role: 'user', content: 'WHY DID THE EXPORT DROP THE "NOTES" COLUMN AGAIN' } });
    const hint = hook('prompt', { prompt: 'WHY DID THE EXPORT DROP THE "NOTES" COLUMN AGAIN' });
    // (where the session note sends the engine's scratch: the agent writes its Issue line there, as told)
    const told = /use (.+?)\/, never the app's own \.cache\//.exec(session)?.[1] || '', notes = path.resolve(dir, told || '.anzuelo/local/.cache', 'turn-notes.md'), line = 'Issue: the export dropped the "notes" column | runbook: learn-from-upset | fixed when: every column is in the export';
    const input = { file_path: notes, old_string: '', new_string: `${line}\n` };
    row({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'n1', name: 'Edit', input }] } }); fs.mkdirSync(path.dirname(notes), { recursive: true }); fs.appendFileSync(notes, `${line}\n`);
    const ack = hook('posttool', { tool_name: 'Edit', tool_input: input, tool_response: {} });
    check(name, 'the acknowledgement works with the engine in .anzuelo/: the session note sends the engine\'s scratch outside the app\'s folders (an adopted project: the user\'s profile), no hook text names the app\'s own .cache/turn-notes.md, and a quoted Issue line written there shows "acknowledged"',
      !!told && path.relative(dir, path.resolve(dir, told)).startsWith('..') && !/(?<![\w./-])\.cache\/turn-notes\.md/.test(session + hint) && /acknowledged: the export dropped the \\?"notes\\?" column/.test(ack) && !fs.existsSync(path.join(dir, '.cache/turn-notes.md')),
      JSON.stringify({ session: session.slice(-300), hint: hint.slice(0, 300), ack: ack.slice(0, 300) }));
    check(name, 'a tracked app doc holding a name marker is never rewritten by the engine\'s name sync (install and a session start)', rd('docs/guide.md') === guideText, JSON.stringify(rd('docs/guide.md')));
    // (the adopted-app defaults: light mode for its large rules, no record asks, its gates declared, screen items off;
    // its rules files untouched; the reminder at most 3 lines and no status dump at the start)
    let lc = {}; try { lc = JSON.parse(rd('.anzuelo/local/tools/hooks/config.json') || '{}'); } catch { }
    const hintLines = (() => { try { return String(JSON.parse(hint).hookSpecificOutput?.additionalContext || '').split('\n').length; } catch { return hint.trim() ? hint.split('\n').length : 0; } })();
    check(name, 'adopted-app defaults: light mode for its large rules (the reminder at most 3 lines, no status dump at the start), no record asks when it keeps no records, its own gates declared from package.json, screen items off for its own review script; its CLAUDE.md and AGENTS.md are never written',
      lc.light === true && lc.records === false && lc.appGates?.test === 'npm run test' && lc.appGates?.review === 'npm run e2e:drive' && (lc.suspended || []).some(s => s.item === 'check:a11y-checked')
        && hintLines <= 3 && !/docs\/STATUS\.md \(where things stand\)/.test(session) && rd('CLAUDE.md') === bigRules && rd('AGENTS.md') === '# Rules for another tool\nKeep answers short.\n',
      JSON.stringify({ light: lc.light, records: lc.records, appGates: lc.appGates, suspended: lc.suspended, hintLines, claude: rd('CLAUDE.md') === bigRules }));
    // (a session open across the install: its turn from before is never held, its asks from before are never tracked,
    // and a later turn of its own that edits the app's rules is judged in light mode (one round at most), with no record
    // asks and without the engine's audit judging the app, within the Stop budget. A field report, 2026-11-13: held four
    // rounds on asks from hours before the install, and 32 s per Stop, the engine's audit hitting its time limit)
    {
      const sid2 = 'across', tp2 = path.join(dir, '.anzuelo/local/.cache', `${sid2}.jsonl`), installAt = Date.parse(JSON.parse(rd('.anzuelo/local/pre-install.json') || '{}').at || '') || Date.now();
      const r2 = (r, ms) => fs.appendFileSync(tp2, JSON.stringify({ timestamp: new Date(ms).toISOString(), ...r }) + '\n');
      const stop2 = extra => { const t0 = Date.now(), r = spawnSync(process.execPath, [hk, 'stop'], { cwd: dir, encoding: 'utf8', env: henv, input: JSON.stringify({ session_id: sid2, transcript_path: tp2, ...extra }) }); return { ms: Date.now() - t0, out: r.stdout || '' }; };
      const asks = ['move the recipe tools out of the ignored folder', 'have the path test skip that folder', 'copy the set in and run that test', 'fix those comments only', 'rename the pantry list', 'add a print view', 'sort the shopping list by aisle', 'remove the old export', 'check the oven timer page'];
      asks.forEach((a, i) => r2({ type: 'user', message: { role: 'user', content: `Please ${a}.` } }, installAt - 3600_000 + i * 1000));
      r2({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'b1', name: 'Edit', input: { file_path: path.join(dir, 'docs/guide.md'), old_string: 'x', new_string: 'y' } }] } }, installAt - 3000_000);
      r2({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Working on it.' }] } }, installAt + 60_000);
      const before = stop2({ stop_hook_active: false });
      const now = Date.now(); r2({ type: 'user', message: { role: 'user', content: 'Add a line to the rules about naming buttons.' } }, now);
      fs.appendFileSync(path.join(dir, 'CLAUDE.md'), '- Buttons are named for what they do.\n');
      r2({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'a1', name: 'Edit', input: { file_path: path.join(dir, 'CLAUDE.md'), old_string: 'x', new_string: 'y' } }] } }, now + 500);
      r2({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Done.' }] } }, now + 1000);
      const after = [stop2({ stop_hook_active: false }), stop2({ stop_hook_active: true })];
      const so2 = (await import('./hooks/paths.mjs')).stateOutside(path.join(dir, '.anzuelo/local'), dir); let log = [];
      try { log = JSON.parse(fs.readFileSync(path.join(so2 || path.join(dir, '.anzuelo/local'), 'tools/hooks/state', `v2-log.${sid2}.json`), 'utf8')).items; } catch { }
      const blocks = after.filter(a => /"decision":\s*"block"|left before this is done/.test(a.out)).length, said = before.out + after.map(a => a.out).join('');
      check(name, 'a session open across the install: its turn from before is never held and its asks from before are never tracked; a later turn editing the app\'s rules is held at most once (light mode), with no record asks and no health check of the engine\'s, each Stop under 3 s',
        !/left before this is done|"decision":\s*"block"/.test(before.out) && !log.some(i => asks.some(a => i.text.includes(a))) && blocks <= 1 && !/CHANGELOG|STATUS\.md|health check/.test(said) && [before, ...after].every(a => a.ms < 3000),
        JSON.stringify({ before: before.out.slice(0, 200), log: log.map(i => i.text.slice(0, 40)), blocks, ms: [before, ...after].map(a => a.ms), after: after.map(a => a.out.slice(0, 200)) }));
    }
    // (the .anzuelo layout in a real install: packs and the library found in the engine, git hooks on, setup with no
    // leftover or starter-copy items, the names file and menu read from .anzuelo/local, a pack's content folders made on
    // first use. Plan anzuelo-layout-gaps, Task 4: proven in a real install, not only in a linked test copy)
    {
      const E = p => JSON.stringify(path.join(dir, '.anzuelo/engine/tools', p)), probe = spawnSync(process.execPath, ['--input-type=module', '-e', `const f = await import(${E('hooks/fit.mjs')}), s = await import(${E('hooks/setup.mjs')}), n = await import(${E('hooks/names.mjs')}), m = await import(${E('hooks/menu.mjs')});
        console.log(JSON.stringify({ pack: f.findPack('gui')?.kind || null, lib: f.findLibrary()?.kind || null, hooks: f.FIT_FEATURES.find(x => x.item === 'git hooks').present(), setup: s.setupProblems().filter(p => /packs\\/ or library\\/ is still|what happens to the starter/.test(p)), name: n.namesIn(${JSON.stringify(dir)}).PROJECT_NAME || '', menu: Object.keys(m.menuOf(${JSON.stringify(dir)}).codes).length }));`], { cwd: dir, encoding: 'utf8', env: genv });
      let lay = {}; try { lay = JSON.parse(probe.stdout.trim().split('\n').pop()); } catch { }
      // (the sample's setup interview is never done, so its setup prompt is set aside for this one install, then put back)
      const sp = [path.join(dir, '.anzuelo/local/SETUP-PROMPT.md'), path.join(dir, 'SETUP-PROMPT.md')].filter(f => fs.existsSync(f)); for (const f of sp) fs.renameSync(f, `${f}.aside`);
      const pk = spawnSync(process.execPath, [path.join(dir, '.anzuelo/engine/tools/packs.mjs'), 'install', 'knowledge'], { cwd: dir, encoding: 'utf8', env: genv, timeout: 120000 });
      for (const f of sp) fs.renameSync(`${f}.aside`, f);
      const empty = ['inbox', 'outputs', 'sources', 'docs/knowledge'].filter(d => fs.existsSync(path.join(dir, d)));
      check(name, 'the .anzuelo layout in a real install: packs and the library are found in the engine, git hooks read as on, setup has no leftover or starter-copy items, the names file and menu come from .anzuelo/local, and a pack makes no empty content folders',
        lay.pack === 'engine' && lay.lib === 'engine' && lay.hooks === true && Array.isArray(lay.setup) && !lay.setup.length && !!lay.name && pk.status === 0 && !empty.length,
        JSON.stringify({ lay, probeErr: (probe.stderr || '').slice(0, 160), pack: pk.status, empty, packOut: (pk.stdout || pk.stderr || '').slice(0, 160) }));
    }
  }
  // (its own .claude/settings.local.json merged: every key of the user's kept, the engine's hooks added)
  let local = {}; try { local = JSON.parse(rd('.claude/settings.local.json') || '{}'); } catch { }
  const hooksTxt = JSON.stringify(local.hooks || {});
  check(name, 'its own .claude/settings.local.json is merged, never replaced: the user\'s permissions, environment and own hook stay, and the engine\'s hooks are added',
    JSON.stringify(local.permissions) === JSON.stringify(ownLocal.permissions) && JSON.stringify(local.env) === JSON.stringify(ownLocal.env) && /own-lint\.js/.test(hooksTxt) && /\.anzuelo\/engine\/tools\/hooks\/hooks\.mjs/.test(hooksTxt),
    JSON.stringify({ permissions: local.permissions, env: local.env, hooks: Object.keys(local.hooks || {}) }));
}

// (a repository with worktrees, or its own git LFS set up, keeps git's hooks path as it is after the install)
{
  const name = 'adopted project with worktrees or git LFS, engine in .anzuelo/engine';
  // (an adopted project keeps the engine's state in the user's profile: a test profile here, never the real one)
  const thome = path.join(WORK, `home-${name.replace(/\W+/g, '-').slice(0, 40)}`); fs.mkdirSync(thome, { recursive: true });
  const genv = { ...env, ANZUELO_SESSION_GATE: 'off', USERPROFILE: thome, HOME: thome }; delete genv.CLAUDE_CODE_SESSION_ID; delete genv.CLAUDECODE;
  const make = (sub, setup) => { const d = path.join(WORK, sub); write(d, { 'README.md': '# Shapes\n' }); gitRepo(d); setup(d);
    const r = spawnSync(process.execPath, [path.join(STARTER, 'tools', 'starter.mjs'), 'install', d], { cwd: STARTER, encoding: 'utf8', env: genv, timeout: 300000 });
    return { inst: r.status, hp: git(['config', '--get', 'core.hooksPath'], d).stdout.trim() }; };
  const wt = make('engine-in-anzuelo-worktree', d => git(['worktree', 'add', '-q', path.join(WORK, 'engine-in-anzuelo-worktree-wt')], d));
  const lfs = make('engine-in-anzuelo-lfs', d => { git(['config', '--local', 'filter.lfs.clean', 'git-lfs clean -- %f'], d); write(d, { '.gitattributes': '*.psd filter=lfs diff=lfs merge=lfs -text\n' }); });
  check(name, 'a repository with worktrees, or its own git LFS, keeps git\'s hooks path as it was (unset); the install still succeeds',
    wt.inst === 0 && lfs.inst === 0 && wt.hp === '' && lfs.hp === '', JSON.stringify({ wt, lfs }));
}

// (an app whose dev server watches its own folder: with "stateOutside", a whole turn of hooks creates or changes no file
// inside the project; the engine's state goes to the user's profile. And nothing under .anzuelo/ or in the skill copies
// is a page or a file a test runner collects. Review of a large app, 2026-11-13)
{
  const name = 'adopted app that watches its own folder, engine in .anzuelo/engine, state kept outside';
  const dir = path.join(WORK, 'engine-in-anzuelo-watched'), home = path.join(WORK, 'watched-home');
  write(dir, { 'README.md': '# Watched app\n', 'src/main.js': 'console.log(1);\n' }); gitRepo(dir); fs.mkdirSync(home, { recursive: true });
  const genv = { ...env, ANZUELO_SESSION_GATE: 'off', USERPROFILE: home, HOME: home }; delete genv.CLAUDE_CODE_SESSION_ID; delete genv.CLAUDECODE;
  const inst = spawnSync(process.execPath, [path.join(STARTER, 'tools', 'starter.mjs'), 'install', dir], { cwd: STARTER, encoding: 'utf8', env: genv, timeout: 300000 });
  const cf = path.join(dir, '.anzuelo/local/config.json'); try { fs.writeFileSync(cf, JSON.stringify({ ...JSON.parse(fs.readFileSync(cf, 'utf8')), stateOutside: true }, null, 2)); } catch { }
  const list = d => { const out = {}; const walk = p => { for (const e of fs.readdirSync(p, { withFileTypes: true })) { const f = path.join(p, e.name); if (e.name === '.git') continue; if (e.isDirectory()) walk(f); else out[path.relative(dir, f)] = fs.statSync(f).mtimeMs; } }; walk(d); return out; };
  const before = list(dir), hk = path.join(dir, '.anzuelo/engine/tools/hooks/hooks.mjs'), sid = 'watched', tp = path.join(home, `${sid}.jsonl`);
  fs.writeFileSync(tp, JSON.stringify({ type: 'user', timestamp: new Date().toISOString(), message: { role: 'user', content: 'fix the label' } }) + '\n');
  const henv = { ...genv, STARTER_ENGINE: 'v2', CLAUDE_PROJECT_DIR: dir }; delete henv.ANZUELO_ROOT;
  const hook = (cmd, extra) => spawnSync(process.execPath, [hk, cmd], { cwd: dir, encoding: 'utf8', env: henv, input: JSON.stringify({ session_id: sid, transcript_path: tp, ...extra }) }).stdout || '';
  const session = hook('session', { source: 'startup' }); hook('prompt', { prompt: 'fix the label' }); hook('pretool', { tool_name: 'Bash', tool_input: { command: 'git status' } }); hook('posttool', { tool_name: 'Bash', tool_input: { command: 'git status' }, tool_response: {} }); hook('stop', {});
  const after = list(dir), changed = Object.keys(after).filter(f => after[f] !== before[f]);
  // (where the engine keeps this project's state: a test copy's goes under the tests' own root, a real one's to the profile)
  const so = (await import('./hooks/paths.mjs')).stateOutside(path.join(dir, '.anzuelo/local'), dir), outside = so && fs.existsSync(path.join(so, 'tools/hooks/state')) ? [path.basename(so)] : [];
  const pages = Object.keys(after).filter(f => /^(\.anzuelo|\.claude[\\/]skills|\.agents[\\/]skills)[\\/]/.test(f) && /\.html?$|\.test\.|\.spec\.|(^|[\\/])__tests__[\\/]/i.test(f));
  check(name, 'with the state kept outside, a whole turn of hooks creates or changes no file inside the project, its state goes outside it (for this test copy, under the tests\' own root), and the session note names that place for the engine\'s scratch',
    inst.status === 0 && !changed.length && outside.length === 1 && session.includes(outside[0]), JSON.stringify({ inst: inst.status, changed: changed.slice(0, 8), outside, session: session.slice(-240) }));
  check(name, 'nothing under .anzuelo/ or in the skill copies is a page or a file a test runner collects (*.html, *.test.*, *.spec.*, __tests__/)', !pages.length, pages.slice(0, 8).join(', '));
}

if (deep) {
  const dir = fs.readdirSync(WORK).map(n => path.join(WORK, n)).find(d => fs.existsSync(path.join(d, 'package.json')));
  // mid-setup, like a real project: SETUP-PROMPT.md still there, the fit checklist decided, autonomy on, a plan open.
  // Lesson: the self-tests read the project's own checklist, plans and setup state instead of their sandbox.
  const cfgP = path.join(dir, 'tools/hooks/config.json');
  try { fs.writeFileSync(cfgP, JSON.stringify({ ...JSON.parse(fs.readFileSync(cfgP, 'utf8')), autonomy: 'auto' }, null, 2) + '\n'); } catch { }
  write(dir, { 'docs/plans/2026-10-18-setup.md': '# Setup: plan\n- [x] interview\n- [ ] runbooks\n', 'tools/hooks/state/setup.json': '{"prompts":1}' });
  // and the project's own content the fixtures must never see: real duplicates in an originals folder, a decided fit
  // checklist with a "later" row about the project's own files, and files that match it.
  // Lesson: in a big project the fit and dedupe tests read the project's real checklist, files and duplicates.
  try { const c = JSON.parse(fs.readFileSync(cfgP, 'utf8')); c.protectedOriginals = [...new Set([...(c.protectedOriginals || []), 'sources/**'])]; fs.writeFileSync(cfgP, JSON.stringify(c, null, 2) + '\n'); } catch { }
  write(dir, { 'sources/trip-a.png': 'same bytes', 'sources/trip-a-copy.png': 'same bytes', 'sources/trip-b.png': 'same bytes',
    ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`notes/trip-${i}.md`, `# Trip ${i}\n`])) });
  node(['tools/fit.mjs'], dir);
  const fitRows = JSON.parse(node(['tools/fit.mjs', '--json'], dir).stdout || '[]').map(r => ({ item: r.item, kind: r.kind,
    decision: r.item === 'fd' ? 'later - when: more than 6 trip files' : r.present ? 'add' : 'skip',
    reason: r.present ? `Worth it: ${r.item} is set up in this project and keeps its checks running / a little upkeep` : `${r.item} adds nothing this sample project needs, so it would only cost upkeep${r.signals.length ? `, even with ${r.signals.join(' and ')}` : ''}` }));
  fs.writeFileSync(path.join(WORK, 'deep-fit.json'), JSON.stringify(fitRows));
  node(['tools/fit.mjs', 'decide', '--file', path.join(WORK, 'deep-fit.json')], dir);
  // (--full: --deep is for the whole engine suite in a real project, not the starter's proof of it)
  // (the trial steps aside while its own child suite runs, which registers itself: it would otherwise wait on its parent)
  unregisterTrial();
  const t = node(['tools/hooks/selfcheck.mjs', '--full'], dir, 1800000);
  unregisterTrial = registerSuite({ suite: 'trial' });
  check('deep', "the engine's self-tests pass inside an adopted project mid-setup", fs.existsSync(path.join(dir, 'SETUP-PROMPT.md')) && /ALL PASS/.test(t.stdout), t.stdout.split('\n').filter(l => /^FAIL/.test(l)).slice(0, 5).join(' | '));
}

const bad = results.filter(r => !r.ok);
// Status word in color only for a person at a terminal (writing-standards.md "In the terminal"); pipes get plain text.
// (sample projects commit from this process: the engine-bypassed git gate is for real sessions, not test copies)
process.env.ANZUELO_SESSION_GATE = 'off';
// (nor is the session that runs the tests theirs: "begin" in a sample would record it, with its whole transcript)
delete process.env.CLAUDE_CODE_SESSION_ID; delete process.env.CLAUDECODE;
const COLOR = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = s => COLOR ? `\x1b[${s === 'PASS' ? 32 : 31}m${s}\x1b[0m` : s;
for (const r of bad) console.log(`${paint('FAIL')}  [${r.project}] ${r.promise}${r.detail ? `: ${r.detail.replace(/\s+/g, ' ').slice(0, 300)}` : ''}`);
console.log(`\nTRIAL: ${paint(bad.length ? 'FAIL' : 'PASS')} (${results.length - bad.length} of ${results.length} promises kept across ${Object.keys(SAMPLES).length} sample projects)`);
if (!bad.length) fs.rmSync(WORK, { recursive: true, force: true }); else console.log(`Sample projects kept for a look: ${keepFailed(WORK, 'trial')}`);
process.exit(bad.length ? 1 : 0);
