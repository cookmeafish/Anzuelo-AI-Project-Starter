#!/usr/bin/env node
// Proves the starter makes projects better and never worse. It builds realistic sample projects in a temp folder,
// brings the starter into each one (new, adopt, upgrade, and upgrade again), and checks every promise:
//   node tools/trial.mjs           all sample projects (about a minute; they run in parallel, capped at the core
//                                  count, and TRIAL_SERIAL=1 node tools/trial.mjs runs them one at a time)
//   node tools/trial.mjs --deep    also runs the engine's self-tests inside one adopted project (several minutes)
// Starter-only: projects never get this file. Prints TRIAL: PASS or TRIAL: FAIL with each broken promise.
// Each promise answers a question the user would otherwise have to ask: "did it touch my files?", "are my rules
// kept?", "are my secrets still out of git?", "do my own tests and git hooks still work?", "is it slower?", "does a
// second upgrade change anything?", "did anything private from the starter leak in?".
import { blockingStdio } from './hooks/hidewin.mjs'; // child processes start hidden (no console windows)
blockingStdio(); // (stdout and stderr blocking: process.exit() never cuts long output; see hidewin.mjs)
import { testDir, TEST_ROOT, cleanOld, cleanDead, watchStop, keepFailed } from './hooks/testtmp.mjs'; // fixtures under one temp root, removed at exit
cleanDead(); watchStop(); // (what a killed run left first: its process is gone; a STOP file ends this run)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { registerSuite } from './hooks/selftest-cache.mjs';
// the samples and the helpers that build and check them live in their own module, so they can run in parallel
import { env, run, node, git, write, snapshot, gitRepo, starterRun, ignored, SAMPLES, STARTER, runSamples } from './trial-samples.mjs';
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
const WORK = testDir('anzuelo-trial-');
const results = [];
const check = (project, promise, ok, detail = '') => results.push({ project, promise, ok: !!ok, detail });

results.push(...await runSamples(Object.keys(SAMPLES), WORK, process.env.TRIAL_SERIAL ? { parallel: 1 } : {}));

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
    const henv = { ...genv, CLAUDE_PROJECT_DIR: dir }; delete henv.ANZUELO_ROOT;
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
  const henv = { ...genv, CLAUDE_PROJECT_DIR: dir }; delete henv.ANZUELO_ROOT;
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
