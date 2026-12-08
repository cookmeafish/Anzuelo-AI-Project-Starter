#!/usr/bin/env node
// Plan publish-safe-by-design, Task 1: the fixtures and the tests that pin "done", written before the code.
//   node tools/starter/publish-safe-test.mjs        (exit 0 = all pass; each line PASS/FAIL with its name)
// Every name below is invented (synthetic trigger): never a real project's items, people or words.
// The interface these tests pin (to be built in Tasks 2 to 6):
//   tools/hooks/publish.mjs  export publishCheck({ root, staged = false, message = '' }) ->
//     { hits: [{ file, line, kind: 'item'|'quote'|'transcript'|'path'|'message', level: 'refuse'|'warn'|'flag' }], text }
//     (text is what the hook prints: places and counts only, never the private string)
//   tools/public-copy.mjs <dest>  (run in the project: exit 1 with file:line per hit when anything is flagged)
import '../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const STARTER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'anzuelo-tests-pubsafe-'));
let failed = 0;
const report = (ok, name, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${detail}`.slice(0, 400)}`); };
const git = (cwd, ...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8' });
const put = (root, f, text) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); };

// (the synthetic private matters: two invented items and one invented user message)
const ITEMS = ['Quillmere Lamp', 'Ostrander Kettle'];
const SAID = 'please keep the lantern shelf list exactly as I arranged it last winter with both kettles on the top row';
const SECRETS = [...ITEMS, 'lantern shelf list exactly'];

function fixture(name, { clean = false } = {}) {
  const r = path.join(T, name); fs.mkdirSync(r, { recursive: true }); git(r, 'init', '-q');
  put(r, '.gitignore', 'private/\n.private-terms\ntools/hooks/state/\n');
  put(r, 'tools/hooks/config.json', JSON.stringify({ publishable: true }));
  put(r, 'private/items.md', ITEMS.map(i => `- ${i}`).join('\n') + '\n'); // (the private store: refused terms)
  put(r, 'tools/hooks/state/history.jsonl', JSON.stringify({ at: '2026-12-01', prompt: SAID }) + '\n'); // (the user's logged words)
  const it = clean ? 'the main item' : ITEMS[0], it2 = clean ? 'a backup item' : ITEMS[1];
  put(r, 'docs/plans/2026-12-01-tune.md', `# Plan\n\n- [ ] tune ${it} against ${it2}\n`);
  put(r, 'docs/CHANGELOG.md', `# Changelog\n\n- 2026-12-01: ${it} moved to the main list\n`);
  put(r, 'tools/score.mjs', `// weights tuned on ${it}\nexport const w = 1;\n`);
  put(r, 'docs/checks/user-requirements.md', clean
    ? '| 2026-12-01 | Keep a saved list exactly as the user built it | test |\n'
    : `| 2026-12-01 | "${SAID}" | test |\n`);
  if (!clean) {
    put(r, 'docs/research/talk.md', '# Notes\n\n[00:01:12] HOST: welcome back to the show\n[00:01:15] GUEST: thanks, today we cover garden tools\n[00:01:20] HOST: let us start with the first one\n');
    put(r, 'docs/notes/quillmere-lamp.md', '# Notes\n\nsee the list\n');
  }
  git(r, 'add', '-A'); return r;
}

let lib = null;
try { lib = await import(pathToFileURL(path.join(STARTER, 'tools/hooks/publish.mjs')).href); } catch { }
const check = (o) => lib?.publishCheck ? lib.publishCheck(o) : { hits: [], text: '' };
const has = (res, kind, file, level) => res.hits.some(h => h.kind === kind && (!file || h.file === file) && (!level || h.level === level));

try {
  // 0. the setting (Task 2): every project starts publishable, so the commit check refuses; a project can switch it off
  const defaults = JSON.parse(fs.readFileSync(path.join(STARTER, 'tools/hooks/defaults.json'), 'utf8'));
  report(defaults.publishable === true, 'publish-safe: "publishable" defaults to true in the engine defaults', JSON.stringify({ publishable: defaults.publishable }));

  // 1. leaks caught: the 4 kinds, plus a file name and the commit message
  const bad = fixture('bad'), r1 = check({ root: bad, staged: true, message: `tune ${ITEMS[0]}` });
  report(lib?.publishCheck && has(r1, 'item', 'docs/plans/2026-12-01-tune.md', 'refuse') && has(r1, 'item', 'docs/CHANGELOG.md', 'refuse') && has(r1, 'item', 'tools/score.mjs', 'refuse'),
    'publish-safe: a private item in a plan, a changelog line and a code comment is refused', JSON.stringify(r1.hits));
  report(has(r1, 'quote', 'docs/checks/user-requirements.md', 'refuse'), 'publish-safe: the user\'s logged words quoted (8+ words) in user-requirements are refused', JSON.stringify(r1.hits));
  report(has(r1, 'transcript', 'docs/research/talk.md', 'flag'), 'publish-safe: a pasted transcript is flagged "check this", not refused', JSON.stringify(r1.hits));
  report(has(r1, 'path', 'docs/notes/quillmere-lamp.md', 'refuse'), 'publish-safe: a private item in a file name is refused', JSON.stringify(r1.hits));
  report(has(r1, 'message', null, 'refuse'), 'publish-safe: a private item in the commit message is refused', JSON.stringify(r1.hits));
  report(r1.hits.every(h => Number.isInteger(h.line) || h.kind === 'path' || h.kind === 'message'), 'publish-safe: each hit names its line', JSON.stringify(r1.hits));

  // 2. public-copy refuses and lists file:line
  const dest = path.join(T, 'copy'), pc = spawnSync(process.execPath, [path.join(STARTER, 'tools/public-copy.mjs'), dest], { cwd: bad, encoding: 'utf8' });
  report(pc.status === 1 && /docs\/plans\/2026-12-01-tune\.md:3/.test(pc.stdout) && /docs\/checks\/user-requirements\.md:1/.test(pc.stdout),
    'publish-safe: public-copy refuses on the fixture and lists each hit as file:line', JSON.stringify({ status: pc.status, out: (pc.stdout + pc.stderr).slice(0, 300) }));

  // 3. no friction: the clean twin and the starter's own files, speed, and no private string in the output
  const good = fixture('good', { clean: true }), r2 = check({ root: good, staged: true, message: 'tune the main item' });
  report(lib?.publishCheck && r2.hits.length === 0, 'publish-safe: the clean twin (generic names, principle-only row) has no hits', JSON.stringify(r2.hits));
  const own = lib?.publishCheck ? check({ root: STARTER }) : { hits: [{ level: 'refuse' }] };
  report(own.hits.filter(h => h.level === 'refuse').length === 0, 'publish-safe: 0 refusals on the starter\'s own tracked files', JSON.stringify(own.hits.slice(0, 5)));
  const big = fixture('big', { clean: true });
  for (let i = 0; i < 2000; i++) put(big, `docs/many/n${i}.md`, `# Note ${i}\n\n${'plain generic text about the main item. '.repeat(20)}\n`);
  git(big, 'add', '-A'); const t0 = Date.now(); check({ root: big, staged: true }); const ms = Date.now() - t0;
  report(lib?.publishCheck && ms < 3000, 'publish-safe: 2000 staged files are checked within the hook\'s budget (3 s)', `${ms} ms`);
  const shown = [r1.text, pc.stdout, pc.stderr].join('\n');
  report(lib?.publishCheck && SECRETS.every(s => !shown.toLowerCase().includes(s.toLowerCase())), 'publish-safe: no private string appears in the check\'s or public-copy\'s output', 'a private string was printed');

  // 4. edge cases: a worktree finds the private store in the main folder; the staged blob is what counts
  const wt = path.join(T, 'wt'); git(bad, 'commit', '-q', '--no-verify', '-m', 'base'); git(bad, 'worktree', 'add', '-q', wt);
  put(wt, 'docs/x.md', `about ${ITEMS[1]}\n`); put(wt, 'docs/q.md', `as asked: ${SAID}\n`); git(wt, 'add', 'docs/x.md', 'docs/q.md');
  fs.rmSync(path.join(bad, 'tools/hooks/state/quote-index.json'), { force: true }); // (the main folder's own check wrote it above)
  const rw = check({ root: wt, staged: true });
  report(has(rw, 'item', 'docs/x.md', 'refuse') && has(rw, 'quote', 'docs/q.md', 'refuse') && !fs.existsSync(path.join(bad, 'tools/hooks/state/quote-index.json')),
    'publish-safe: in a git worktree the private store and the user\'s logged words are found in the main folder (no cache written there)', JSON.stringify(rw.hits));
  const st = fixture('staged', { clean: true }); put(st, 'docs/y.md', `about ${ITEMS[0]}\n`); git(st, 'add', 'docs/y.md'); put(st, 'docs/y.md', 'about the main item\n');
  const st2 = fixture('staged2', { clean: true }); put(st2, 'docs/y.md', 'about the main item\n'); git(st2, 'add', 'docs/y.md'); put(st2, 'docs/y.md', `about ${ITEMS[0]}\n`);
  report(has(check({ root: st, staged: true }), 'item', 'docs/y.md', 'refuse') && !has(check({ root: st2, staged: true }), 'item', 'docs/y.md'),
    'publish-safe: the staged content counts, not the working tree', '');

  // 5. known gaps, recorded (expected to pass: the limit as it stands; a later fix changes these on purpose)
  const gap = fixture('gap', { clean: true });
  put(gap, 'docs/z.md', 'about the Quilmere Lmp\n'); put(gap, 'docs/es.md', 'sobre la Lámpara Pluma-Lago\n');
  fs.writeFileSync(path.join(gap, 'docs/shot.png'), Buffer.from(`\x89PNG fake ${ITEMS[0]}`)); git(gap, 'add', '-A');
  const rg = check({ root: gap, staged: true });
  report(!has(rg, 'item', 'docs/z.md'), 'publish-safe known gap: a misspelled private item is not caught', '');
  report(!has(rg, 'item', 'docs/es.md'), 'publish-safe known gap: a translated private item is not caught', '');
  report(!has(rg, 'item', 'docs/shot.png'), 'publish-safe known gap: images and PDFs are not read', '');
  report(git(gap, 'commit', '-q', '--no-verify', '-m', `about ${ITEMS[0]}`).status === 0, 'publish-safe known gap: git commit --no-verify skips the commit hook (the audit and public-copy are the gate)', '');
} finally { fs.rmSync(T, { recursive: true, force: true }); }

console.log(`publish-safe: ${failed ? `FAIL (${failed} failed)` : 'ALL PASS'}`);
process.exit(failed ? 1 : 0);
