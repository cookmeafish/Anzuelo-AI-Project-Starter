#!/usr/bin/env node
// Plan publish-safe-by-design: the fixtures and tests that pin "done" for the publish check.
//   node tools/starter/publish-safe-test.mjs        (exit 0 = all pass; each line PASS/FAIL with its name)
// Every name below is invented (synthetic trigger): never a real project's items, people or words.
// The interface pinned:
//   tools/hooks/publish.mjs  publishCheck({ root, staged, message, log }) -> { hits: [{ file, line, kind, level }], notes, text }
//   tools/hooks/git-guard.mjs pre-commit | commit-msg <file>  (refuses through the check)
//   tools/public-copy.mjs <dest>  (run in the project: exit 1 with file:line per refused hit; flags listed, copy made)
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
const git = (cwd, ...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.hooksPath=/dev/null', ...a], { cwd, encoding: 'utf8' });
const put = (root, f, text) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); };

// (the synthetic private matters: two invented items, one invented logged message, one invented current request)
const ITEMS = ['Quillmere Lamp', 'Ostrander Kettle'];
const SAID = 'please keep the lantern shelf list exactly as I arranged it last winter with both kettles on the top row';
const LATE = 'the copper weathervane should point toward the orchard gate whenever northern gusts arrive early';
const FENCED = 'brindle saddle oilcloth hangs beside the cider press near polished pewter mugs';
const QUOTED = 'velvet hammock ropes sagged under heavy morning frost across the meadow fences';
const ASKED = 'please write the release note saying the garden shed lamps now dim slowly at dusk';
const SECRETS = [...ITEMS, 'quillmere-lamp', 'quillmereLamp', 'lantern shelf list exactly', 'copper weathervane', 'Zephyrine'];
// (the stored history line as the engine writes it: the short "prompt" and the full "said" with its line breaks)
const said = `${'x '.repeat(160)}\n${LATE}\n\`\`\`\n${FENCED}\n\`\`\`\n> ${QUOTED}\nsee \`${ASKED}\` here\n${SAID}`;
const hist = JSON.stringify({ key: 's|1', at: '2026-12-01', prompt: said.replace(/\s+/g, ' ').slice(0, 300), said, used: [], changed: [], answer: '' }) + '\n';

function fixture(name, { clean = false, cfg = { publishable: true }, history = true, priv = true } = {}) {
  const r = path.join(T, name); fs.mkdirSync(r, { recursive: true }); git(r, 'init', '-q');
  put(r, '.gitignore', 'private/\n.private-terms\ntools/hooks/state/\n.anzuelo/\n');
  put(r, 'tools/hooks/config.json', JSON.stringify(cfg));
  if (priv) put(r, 'private/items.md', ITEMS.map(i => `- ${i}`).join('\n') + '\n');
  if (history) put(r, 'tools/hooks/state/history.jsonl', hist);
  const it = clean ? 'the main item' : ITEMS[0], it2 = clean ? 'a backup item' : ITEMS[1];
  put(r, 'docs/plans/2026-12-01-tune.md', `# Plan\n\n- [ ] tune ${it} against ${it2}\n`);
  put(r, 'docs/CHANGELOG.md', `# Changelog\n\n- 2026-12-01: ${it} moved to the main list\n`);
  put(r, 'tools/score.mjs', `// weights tuned on ${it}\nexport const w = 1;\n`);
  put(r, 'docs/checks/user-requirements.md', clean ? '| 2026-12-01 | Keep a saved list exactly as the user built it | test |\n' : `| 2026-12-01 | "${SAID}" | test |\n`);
  if (!clean) {
    put(r, 'docs/research/talk.md', '# Notes\n\n[00:01:12] HOST: welcome back to the show\n[00:01:15] GUEST: thanks, today we cover garden tools\n[00:01:20] HOST: let us start with the first one\n');
    put(r, 'docs/notes/quillmere-lamp.md', '# Notes\n\nsee the list\n');
  }
  git(r, 'add', '-A'); return r;
}

let lib = null;
try { lib = await import(pathToFileURL(path.join(STARTER, 'tools/hooks/publish.mjs')).href); } catch { }
const check = o => lib?.publishCheck ? lib.publishCheck(o) : { hits: [], notes: [], text: '' };
const has = (res, kind, file, level) => res.hits.some(h => h.kind === kind && (!file || h.file === file) && (!level || h.level === level));
const refused = res => res.hits.filter(h => h.level === 'refuse');
const guard = (cwd, ...a) => spawnSync(process.execPath, [path.join(STARTER, 'tools/hooks/git-guard.mjs'), ...a], { cwd, encoding: 'utf8', env: { ...process.env, ANZUELO_ROOT: cwd, CLAUDE_PROJECT_DIR: cwd } });
const shown = [];

try {
  // 0. the setting: every project starts publishable
  const defaults = JSON.parse(fs.readFileSync(path.join(STARTER, 'tools/hooks/defaults.json'), 'utf8'));
  report(defaults.publishable === true, 'publish-safe: "publishable" defaults to true in the engine defaults', JSON.stringify({ publishable: defaults.publishable }));

  // 1. leaks caught: the 4 kinds, a file name and the commit message
  const bad = fixture('bad'), r1 = check({ root: bad, staged: true, message: `tune ${ITEMS[0]}` }); shown.push(r1.text);
  report(lib?.publishCheck && has(r1, 'item', 'docs/plans/2026-12-01-tune.md', 'refuse') && has(r1, 'item', 'docs/CHANGELOG.md', 'refuse') && has(r1, 'item', 'tools/score.mjs', 'refuse'),
    'publish-safe: a private item in a plan, a changelog line and a code comment is refused', JSON.stringify(r1.hits));
  report(has(r1, 'quote', 'docs/checks/user-requirements.md', 'refuse'), 'publish-safe: the user\'s logged words quoted (8+ distinctive words) in user-requirements are refused', JSON.stringify(r1.hits));
  report(has(r1, 'transcript', 'docs/research/talk.md', 'flag'), 'publish-safe: a pasted transcript is flagged "check this", not refused', JSON.stringify(r1.hits));
  report(has(r1, 'path', 'docs/notes/quillmere-lamp.md', 'refuse') && !/quillmere/i.test(r1.text), 'publish-safe: a private item in a file name (slug form) is refused, shown by a neutral label', r1.text.slice(0, 300));
  report(has(r1, 'message', null, 'refuse'), 'publish-safe: a private item in the commit message is refused', JSON.stringify(r1.hits));
  report(r1.hits.every(h => Number.isInteger(h.line) || h.kind === 'path'), 'publish-safe: each hit names its line', JSON.stringify(r1.hits));

  // 2. the stored history as the engine writes it: the full "said", minus fenced, quoted and inline code
  const fm = fixture('format', { clean: true });
  put(fm, 'docs/a.md', `${LATE}\n`); put(fm, 'docs/b.md', `${FENCED}\n`); put(fm, 'docs/c.md', `${QUOTED}\n`); put(fm, 'docs/d.md', `${ASKED}\n`);
  put(fm, 'docs/e.md', 'lantern shelf list exactly as I arranged it last winter with both kettles\n'); git(fm, 'add', '-A');
  const rf = check({ root: fm, staged: true });
  report(has(rf, 'quote', 'docs/a.md', 'refuse'), 'publish-safe: words past the first 300 characters of a logged message are checked (the full "said")', JSON.stringify(rf.hits));
  report(!has(rf, 'quote', 'docs/b.md') && !has(rf, 'quote', 'docs/c.md') && !has(rf, 'quote', 'docs/d.md'), 'publish-safe: fenced code, "> " quoted lines and inline code in a message are not the user\'s words', JSON.stringify(rf.hits));
  report(has(rf, 'quote', 'docs/e.md', 'flag') && !has(rf, 'quote', 'docs/e.md', 'refuse'), 'publish-safe: a quote of 6-7 distinctive words is flagged, not refused', JSON.stringify(rf.hits));

  // 3. binary and non-UTF-8 staged files never shift another file's lines
  const bin = fixture('bin', { clean: true });
  fs.writeFileSync(path.join(bin, 'a.bin'), Buffer.from([0xff, 0xfe, 0, 1, 2, 0x80, 0x81, 10, 0xc3]));
  fs.writeFileSync(path.join(bin, 'b-latin.txt'), Buffer.from([0x63, 0x61, 0x66, 0xe9, 10, 0xe9, 0xe8, 10]));
  put(bin, 'c.md', `first line\nabout ${ITEMS[0]}\n`); git(bin, 'add', '-A');
  const rb = check({ root: bin, staged: true });
  report(rb.hits.some(h => h.kind === 'item' && h.file === 'c.md' && h.line === 2), 'publish-safe: after a binary and a Latin-1 staged file, a later file\'s hit keeps its file and line', JSON.stringify(rb.hits));

  // 4. split layout: config, history and the private half under .anzuelo/local
  const sp = fixture('split', { clean: true, history: false, priv: false, cfg: {} });
  fs.mkdirSync(path.join(sp, '.anzuelo/engine'), { recursive: true });
  put(sp, '.anzuelo/local/tools/hooks/config.json', JSON.stringify({ forbiddenTerms: ['Zephyrine'] }));
  put(sp, '.anzuelo/local/tools/hooks/state/history.jsonl', hist); put(sp, '.anzuelo/local/private/items.md', `- ${ITEMS[1]}\n`);
  put(sp, 'docs/s.md', `Zephyrine\n${SAID}\nabout ${ITEMS[1]}\n`); git(sp, 'add', '-A');
  const rs = check({ root: sp, staged: true }); shown.push(rs.text);
  report(rs.hits.some(h => h.file === 'docs/s.md' && h.line === 1 && h.level === 'refuse') && has(rs, 'quote', 'docs/s.md', 'refuse') && rs.hits.some(h => h.file === 'docs/s.md' && h.line === 3 && h.kind === 'item'),
    'publish-safe: with the engine split, config, history and the private half are read from .anzuelo/local', JSON.stringify(rs.hits));

  // 5. publishable false turns refusals into warnings
  const off = fixture('off', { cfg: { publishable: false } }), ro = check({ root: off, staged: true });
  report(ro.hits.length > 0 && refused(ro).length === 0 && ro.hits.some(h => h.level === 'warn'), 'publish-safe: "publishable": false turns each refusal into a warning', JSON.stringify(ro.hits.slice(0, 4)));

  // 6. the commit message: a quote of past words is refused, a quote of the current request is only flagged
  const cm = fixture('msg', { clean: true });
  const tr = path.join(T, 'transcript.jsonl'); fs.writeFileSync(tr, JSON.stringify({ type: 'user', message: { content: ASKED } }) + '\n');
  put(cm, 'tools/hooks/state/v2-turn.s.json', JSON.stringify({ at: new Date().toISOString(), transcript: tr }));
  const rq = check({ root: cm, staged: true, message: SAID }), ra = check({ root: cm, staged: true, message: ASKED.replace(/^please write the release note saying /, '') });
  report(has(rq, 'message', null, 'refuse'), 'publish-safe: a commit message quoting the user\'s logged words is refused', JSON.stringify(rq.hits));
  report(ra.hits.some(h => h.kind === 'message' && h.level === 'flag') && !has(ra, 'message', null, 'refuse'), 'publish-safe: a commit message quoting the current request (text the user asked for) is flagged, not refused', JSON.stringify(ra.hits));

  // 7. only the lines a commit adds count
  const ad = fixture('added', { clean: true }); git(ad, 'commit', '-q', '-m', 'base');
  put(ad, 'docs/old.md', `about ${ITEMS[0]}\n`); git(ad, 'add', '-A'); git(ad, 'commit', '-q', '--no-verify', '-m', 'old');
  put(ad, 'docs/old.md', `about ${ITEMS[0]}\nan unrelated line\n`); git(ad, 'add', '-A'); const r7a = check({ root: ad, staged: true });
  put(ad, 'docs/old.md', `about ${ITEMS[0]}\nan unrelated line\nand ${ITEMS[1]}\n`); git(ad, 'add', '-A'); const r7b = check({ root: ad, staged: true });
  report(refused(r7a).length === 0 && r7b.hits.some(h => h.file === 'docs/old.md' && h.line === 3 && h.level === 'refuse') && !r7b.hits.some(h => h.line === 1),
    'publish-safe: a commit is judged on the lines it adds, so old content never blocks an unrelated change', JSON.stringify({ a: r7a.hits, b: r7b.hits }));

  // 8. what never counts: the config's own term list, a vendored LICENSE only when it is the project's own
  const ex = fixture('exempt', { clean: true, cfg: { publishable: true, forbiddenTerms: ['Zephyrine'] } });
  put(ex, 'LICENSE', 'Copyright Zephyrine\n'); put(ex, 'vendor/LICENSE', `Copyright ${ITEMS[0]}\n`); git(ex, 'add', '-A');
  const re = check({ root: ex, staged: true });
  report(!re.hits.some(h => h.file === 'tools/hooks/config.json' || h.file === 'LICENSE') && has(re, 'item', 'vendor/LICENSE', 'refuse'),
    'publish-safe: the config\'s own term list and the project\'s top LICENSE are not refused; a LICENSE in a subfolder is checked', JSON.stringify(re.hits));

  // 9. a messy private half (to-dos, dates, weekdays) gives no refusal on ordinary text
  const ms = fixture('messy', { clean: true, priv: false });
  put(ms, 'private/items.md', '- Monday\n- 2026\n- call bank\n- todo\n- [ ] fix list\n- plan\n'); put(ms, 'private/todo.md', '- buy paint\n- Friday\n- the main item\n');
  put(ms, 'docs/m.md', 'On Monday in 2026, call the bank, buy paint and fix the list for the main item.\n'); git(ms, 'add', '-A');
  report(refused(check({ root: ms, staged: true })).length === 0, 'publish-safe: a messy private half (to-dos, dates, weekdays, other files) refuses nothing in ordinary text', '');

  // 10. camelCase and slug forms of an item
  const cc = fixture('camel', { clean: true }); put(cc, 'src/quillmereLamp.ts', 'export const quillmereLamp = 1;\n'); git(cc, 'add', '-A');
  const rc = check({ root: cc, staged: true }); shown.push(rc.text);
  report(has(rc, 'path', 'src/quillmereLamp.ts', 'refuse') && has(rc, 'item', 'src/quillmereLamp.ts', 'refuse') && !/quillmere/i.test(rc.text), 'publish-safe: an item in camelCase (file name and code) is refused, the name never shown', rc.text.slice(0, 300));

  // 11. never a silent pass: no history, no private half, an unreadable private file
  const nh = fixture('nohist', { clean: true, history: false, priv: false }), rn = check({ root: nh, staged: true });
  report(rn.notes.some(n => /quote check off: no history/.test(n)) && rn.notes.some(n => /no private half/.test(n)) && /quote check off/.test(rn.text), 'publish-safe: with no history or private half it says so in one line each', JSON.stringify(rn.notes));
  if (process.getuid?.() !== 0) {
    const ur = fixture('unread', { clean: true }); fs.chmodSync(path.join(ur, 'private/items.md'), 0); let ru = null, err = '';
    try { ru = check({ root: ur, staged: true }); } catch (e) { err = String(e.message); }
    fs.chmodSync(path.join(ur, 'private/items.md'), 0o644);
    report(ru && ru.notes.some(n => /could not be read/.test(n)), 'publish-safe: an unreadable private file is skipped with a one-line note, never a crash', err || JSON.stringify(ru?.notes));
  }

  // 12. through the commit hook itself (removing either call to the check fails this)
  const g1 = guard(bad, 'pre-commit'), mf = path.join(T, 'msg.txt'); fs.writeFileSync(mf, `tune ${ITEMS[0]}\n`); const g2 = guard(bad, 'commit-msg', mf);
  const good = fixture('good', { clean: true }), g3 = guard(good, 'pre-commit');
  const sc = path.join(T, 'msg-v.txt'); fs.writeFileSync(sc, `tune the main item\n# ------------------------ >8 ------------------------\n+about ${ITEMS[0]}\n`); const g4 = guard(good, 'commit-msg', sc);
  shown.push(g1.stderr, g2.stderr, g3.stderr, g4.stderr);
  report(g1.status === 1 && /publish-safe/.test(g1.stderr) && g2.status === 1 && /publish-safe/.test(g2.stderr), 'publish-safe: git-guard pre-commit and commit-msg refuse through the check', JSON.stringify({ g1: [g1.status, g1.stderr.slice(0, 160)], g2: [g2.status, g2.stderr.slice(0, 160)] }));
  const quiet = fixture('quiet', { clean: true, history: false, priv: false }), g5 = guard(quiet, 'pre-commit'), g6 = guard(quiet, 'commit-msg', sc);
  report(g5.status === 0 && g6.status === 0 && !/publish check/.test(g5.stderr + g6.stderr), 'publish-safe: the commit hooks stay silent unless they refuse or flag (the "no history" and "no private half" notes are for the audit and public-copy; rule 18)', JSON.stringify({ g5: g5.stderr.slice(0, 200), g6: g6.stderr.slice(0, 200) }));
  // (the audit's private-terms sweep matches .private-terms exactly as the hook does: one shared matcher)
  const ptr = lib?.plainTermsRe?.(['ab12', 'zeph']);
  report(!!ptr && ptr.test('see ab12-notes') && ptr.test('zeph_x') && !ptr.test('xab12y') && !ptr.test('zephyrine') && /plainTermsRe\(terms\)/.test(fs.readFileSync(path.join(STARTER, 'tools/audit.mjs'), 'utf8')),
    'publish-safe: a .private-terms entry matches joined by - or _ but never inside a longer word, in the hook and in the audit\'s sweep alike', '');
  report(g3.status === 0 && g4.status === 0,'publish-safe: a clean commit passes the hook, and commit -v\'s diff below the scissors line is not the message', JSON.stringify({ g3: [g3.status, g3.stderr.slice(0, 200)], g4: [g4.status, g4.stderr.slice(0, 200)] }));

  // 13. public-copy: refuses with file:line on a refusal; copies with the flags listed; links and missing files
  const pc = spawnSync(process.execPath, [path.join(STARTER, 'tools/public-copy.mjs'), path.join(T, 'copy1')], { cwd: bad, encoding: 'utf8' }); shown.push(pc.stdout, pc.stderr);
  report(pc.status === 1 && /docs\/plans\/2026-12-01-tune\.md:3/.test(pc.stdout) && /docs\/checks\/user-requirements\.md:1/.test(pc.stdout) && !fs.existsSync(path.join(T, 'copy1')),
    'publish-safe: public-copy refuses on the fixture, lists each refused hit as file:line, and writes nothing', JSON.stringify({ status: pc.status, out: (pc.stdout + pc.stderr).slice(0, 300) }));
  const fl = fixture('flagonly', { clean: true }); put(fl, 'docs/t.md', '[00:01:12] HOST: hi\n[00:01:15] GUEST: hello\n[00:01:20] HOST: so\n'); fs.symlinkSync('docs/t.md', path.join(fl, 'link.md')); git(fl, 'add', '-A'); git(fl, 'commit', '-q', '-m', 'x');
  const pf = spawnSync(process.execPath, [path.join(STARTER, 'tools/public-copy.mjs'), path.join(T, 'copy2')], { cwd: fl, encoding: 'utf8' });
  report(pf.status === 0 && /docs\/t\.md:1/.test(pf.stdout) && fs.lstatSync(path.join(T, 'copy2/link.md')).isSymbolicLink() && !fs.existsSync(path.join(T, 'copy2/private')),
    'publish-safe: public-copy copies when only flags are found, lists them, keeps a link a link, and leaves the private half out', JSON.stringify({ status: pf.status, out: (pf.stdout + pf.stderr).slice(0, 300) }));
  fs.rmSync(path.join(fl, 'docs/t.md'));
  const pg = spawnSync(process.execPath, [path.join(STARTER, 'tools/public-copy.mjs'), path.join(T, 'copy3')], { cwd: fl, encoding: 'utf8' });
  report(pg.status === 1 && /missing on disk/.test(pg.stdout) && !fs.existsSync(path.join(T, 'copy3')), 'publish-safe: a tracked file deleted on disk stops public-copy before anything is written', JSON.stringify({ status: pg.status, out: pg.stdout.slice(0, 200) }));

  // 14. no friction: the clean twin, the starter's own files (with fixture history, not this machine's), speed
  const r2 = check({ root: good, staged: true, message: 'tune the main item' });
  report(lib?.publishCheck && r2.hits.length === 0, 'publish-safe: the clean twin (generic names, principle-only row) has no hits', JSON.stringify(r2.hits));
  const fh = path.join(T, 'history.jsonl'); fs.writeFileSync(fh, hist);
  const own = lib?.publishCheck ? check({ root: STARTER, log: fh }) : { hits: [{ level: 'refuse' }] };
  const ownRefused = refused(own).filter(h => h.file !== 'tools/starter/publish-safe-test.mjs'); // (this file holds the fixture's own words)
  report(ownRefused.length === 0, 'publish-safe: 0 refusals on the starter\'s own tracked files (fixture history)', JSON.stringify(ownRefused.slice(0, 5)));
  const big = fixture('big', { clean: true });
  for (let i = 0; i < 2000; i++) put(big, `docs/many/n${i}.md`, `# Note ${i}\n\n${'plain generic text about the main item. '.repeat(20)}\n`);
  git(big, 'add', '-A'); const t0 = Date.now(); check({ root: big, staged: true }); const ms0 = Date.now() - t0;
  report(lib?.publishCheck && ms0 < 3000, 'publish-safe: 2000 staged files are checked within the hook\'s budget (3 s)', `${ms0} ms`);
  const all = shown.join('\n').toLowerCase();
  report(lib?.publishCheck && SECRETS.every(s => !all.includes(s.toLowerCase())), 'publish-safe: no private string appears in the check\'s, the hook\'s or public-copy\'s output', 'a private string was printed');

  // 15. edge cases: a worktree finds the private half and the history in the main folder; the staged blob counts
  const wt = path.join(T, 'wt'); git(bad, 'commit', '-q', '-m', 'base'); git(bad, 'worktree', 'add', '-q', wt);
  put(wt, 'docs/x.md', `about ${ITEMS[1]}\n`); put(wt, 'docs/q.md', `as asked: ${SAID}\n`); git(wt, 'add', 'docs/x.md', 'docs/q.md');
  fs.rmSync(path.join(bad, 'tools/hooks/state/quote-index.json'), { force: true }); // (the main folder's own check wrote it above)
  const rw = check({ root: wt, staged: true });
  report(has(rw, 'item', 'docs/x.md', 'refuse') && has(rw, 'quote', 'docs/q.md', 'refuse') && !fs.existsSync(path.join(bad, 'tools/hooks/state/quote-index.json')),
    'publish-safe: in a git worktree the private half and the user\'s logged words are found in the main folder (no cache written there)', JSON.stringify(rw.hits));
  const st = fixture('staged', { clean: true }); put(st, 'docs/y.md', `about ${ITEMS[0]}\n`); git(st, 'add', 'docs/y.md'); put(st, 'docs/y.md', 'about the main item\n');
  const st2 = fixture('staged2', { clean: true }); put(st2, 'docs/y.md', 'about the main item\n'); git(st2, 'add', 'docs/y.md'); put(st2, 'docs/y.md', `about ${ITEMS[0]}\n`);
  report(has(check({ root: st, staged: true }), 'item', 'docs/y.md', 'refuse') && !has(check({ root: st2, staged: true }), 'item', 'docs/y.md'), 'publish-safe: the staged content counts, not the working tree', '');

  // 16. known gaps, recorded (expected to pass: the limit as it stands; a later fix changes these on purpose)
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
