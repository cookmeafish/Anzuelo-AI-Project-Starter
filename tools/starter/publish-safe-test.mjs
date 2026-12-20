#!/usr/bin/env node
// Plan publish-safe-by-design: the fixtures and tests that pin "done" for the publish check.
//   node tools/starter/publish-safe-test.mjs        (exit 0 = all pass; each line PASS/FAIL with its name)
// Every name below is invented (synthetic trigger): never a real project's items, people or words.
// The interface pinned:
//   tools/hooks/publish.mjs  publishCheck({ root, staged, message, log, sid }) -> { hits: [{ file, line, kind, level, place }], notes, text }
//   tools/hooks/git-guard.mjs pre-commit | commit-msg <file>  (refuses through the check)
//   tools/public-copy.mjs <dest>  (exit 1 with file:line per refused hit; flags listed, copy made)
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

// (the synthetic private matters: invented items, logged messages and requests)
const ITEMS = ['Quillmere Lamp', 'Ostrander Kettle'];
const SAID = 'please keep the lantern shelf list exactly as I arranged it last winter with both kettles on the top row';
const LATE = 'the copper weathervane should point toward the orchard gate whenever northern gusts arrive early';
const FENCED = 'brindle saddle oilcloth hangs beside the cider press near polished pewter mugs';
const QUOTED = 'velvet hammock ropes sagged under heavy morning frost across the meadow fences';
const PASTED = 'tangerine kayaks drifted past seven granite lighthouses before sunrise yesterday';
const ASKED = 'please write the release note saying the garden shed lamps now dim slowly at dusk';
const OLD_ASK = 'kindly draft the porch bulletin explaining how lanterns flicker during evening thunderstorms';
const OTHER = 'compose the gazette paragraph describing walnut benches restored beside the quarry pond';
// (ordinary sentences that look a little like code or errors: they are the user's words)
const PLAIN = ['at the harbor we stacked seventeen crimson buoys beside the ferry ramp', 'Error budgets guide which brittle services receive extra careful weekend attention', 'mix the barley flour slowly until the dough turns smooth and glossy;'];
// (code and error output inside a message: not the user's words)
const CODE = ['    const lanternBuoys = harborCrates.filter(x => x.visible && x.walnutReady);', "TypeError: Cannot read properties of undefined (reading 'walnutHarborCratesLantern')", '    at Object.<anonymous> (/srv/walnut/harbor/crates.js:12:5)'];
const SECRETS = [...ITEMS, 'quillmere-lamp', 'quillmereLamp', 'lantern shelf list exactly', 'copper weathervane', 'Zephyrine', 'Brindlecove', 'Harrowgate'];
const said = `${'x '.repeat(160)}\n${LATE}\n\`\`\`\n${FENCED}\n\`\`\`\n> ${QUOTED}\n<pasted_content>${PASTED}</pasted_content>\nsee \`${ASKED}\` here\n${PLAIN.join('\n')}\n${CODE.join('\n')}\n${SAID}`;
const line = s => JSON.stringify({ key: 's|1', at: '2026-12-01', prompt: s.replace(/\s+/g, ' ').slice(0, 300), said: s, used: [], changed: [], answer: '' }) + '\n';
const hist = line(said);

function fixture(name, { clean = false, cfg = { publishable: true }, history = true, priv = true, items = ITEMS.map(i => `- ${i}`).join('\n') + '\n' } = {}) {
  const r = path.join(T, name); fs.mkdirSync(r, { recursive: true }); git(r, 'init', '-q');
  put(r, '.gitignore', 'private/\n.private-terms\ntools/hooks/state/\n.anzuelo/\n');
  put(r, 'tools/hooks/config.json', JSON.stringify(cfg));
  if (priv) put(r, 'private/items.md', items);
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
const stage = (r, files) => { for (const [f, t] of Object.entries(files)) put(r, f, t); git(r, 'add', '-A'); };

let lib = null;
try { lib = await import(pathToFileURL(path.join(STARTER, 'tools/hooks/publish.mjs')).href); } catch { }
const check = o => lib?.publishCheck ? lib.publishCheck(o) : { hits: [], notes: [], text: '' };
const has = (res, kind, file, level) => res.hits.some(h => h.kind === kind && (!file || h.file === file) && (!level || h.level === level));
const at = (res, file, ln) => res.hits.filter(h => h.file === file && (ln === undefined || h.line === ln));
const refused = res => res.hits.filter(h => h.level === 'refuse');
const env = cwd => ({ ...process.env, ANZUELO_ROOT: cwd, CLAUDE_PROJECT_DIR: cwd, ANZUELO_SESSION_GATE: 'off' });
const guard = (cwd, ...a) => spawnSync(process.execPath, [path.join(STARTER, 'tools/hooks/git-guard.mjs'), ...a], { cwd, encoding: 'utf8', env: env(cwd) });
const shown = [];

try {
  // 0. the setting: every project starts publishable; the engine stores the request in full
  const defaults = JSON.parse(fs.readFileSync(path.join(STARTER, 'tools/hooks/defaults.json'), 'utf8'));
  report(defaults.publishable === true, 'publish-safe: "publishable" defaults to true in the engine defaults', JSON.stringify({ publishable: defaults.publishable }));
  report(/said: String\(userWordsOf\(a\.heard \|\| ''\)\)\.slice\(0, 8000\)/.test(fs.readFileSync(path.join(STARTER, 'tools/hooks/v2/end.mjs'), 'utf8')), 'publish-safe: the engine (v2/end.mjs) stores the request in full ("said"), so its quote check is on', '');

  // 1. leaks caught: the 4 kinds, a file name and the commit message
  const bad = fixture('bad'), r1 = check({ root: bad, staged: true, message: `tune ${ITEMS[0]}` }); shown.push(r1.text);
  report(lib?.publishCheck && has(r1, 'item', 'docs/plans/2026-12-01-tune.md', 'refuse') && has(r1, 'item', 'docs/CHANGELOG.md', 'refuse') && has(r1, 'item', 'tools/score.mjs', 'refuse'),
    'publish-safe: a private item in a plan, a changelog line and a code comment is refused', JSON.stringify(r1.hits));
  report(has(r1, 'quote', 'docs/checks/user-requirements.md', 'refuse'), 'publish-safe: the user\'s logged words quoted (8+ distinctive words) in user-requirements are refused', JSON.stringify(r1.hits));
  report(has(r1, 'transcript', 'docs/research/talk.md', 'flag'), 'publish-safe: a pasted transcript (3 timestamped lines) is flagged "check this", not refused', JSON.stringify(r1.hits));
  report(has(r1, 'path', 'docs/notes/quillmere-lamp.md', 'refuse') && !/quillmere/i.test(r1.text), 'publish-safe: a private item in a file name (slug form) is refused, shown by a neutral label', r1.text.slice(0, 300));
  report(has(r1, 'message', null, 'refuse'), 'publish-safe: a private item in the commit message is refused', JSON.stringify(r1.hits));
  report(r1.hits.every(h => Number.isInteger(h.line) || h.kind === 'path'), 'publish-safe: each hit names its line', JSON.stringify(r1.hits));

  // 2. the stored history as the engine writes it: the full "said", minus fenced, quoted, pasted, inline code, code and errors
  const fm = fixture('format', { clean: true });
  stage(fm, { 'docs/a.md': `${LATE}\n`, 'docs/b.md': `${FENCED}\n`, 'docs/c.md': `${QUOTED}\n`, 'docs/d.md': `${ASKED}\n`, 'docs/p.md': `${PASTED}\n`,
    'docs/e.md': 'shelf list exactly as I arranged it last winter with both kettles\n', 'docs/f.md': 'lantern shelf list exactly as I arranged it last winter with both kettles\n',
    'docs/lk.md': 'lantern shelf [list](https://example.org/a) exactly as I arranged it last winter with both kettles on the top row\n',
    ...Object.fromEntries(PLAIN.map((p, i) => [`docs/g${i + 1}.md`, `${p}\n`])),'docs/h.md': CODE.join('\n') + '\n', 'docs/t2.md': '[00:01:12] HOST: hi there\n[00:01:15] GUEST: hello again\n' });
  const rf = check({ root: fm, staged: true });
  report(has(rf, 'quote', 'docs/a.md', 'refuse'), 'publish-safe: words past the first 300 characters of a logged message are checked (the full "said")', JSON.stringify(rf.hits));
  report(!at(rf, 'docs/b.md').length && !at(rf, 'docs/c.md').length && !at(rf, 'docs/d.md').length && !at(rf, 'docs/p.md').length, 'publish-safe: fenced code, "> " quoted lines, pasted blocks and inline code in a message are not the user\'s words', JSON.stringify(rf.hits));
  report(has(rf, 'quote', 'docs/e.md', 'flag') && !has(rf, 'quote', 'docs/e.md', 'refuse'), 'publish-safe: a quote of 7 distinctive words is flagged, not refused', JSON.stringify(at(rf, 'docs/e.md')));
  report(has(rf, 'quote', 'docs/lk.md', 'refuse'), 'publish-safe: a quote broken by a markdown link is read by the link\'s text', JSON.stringify(at(rf, 'docs/lk.md')));
  report(has(rf, 'quote', 'docs/f.md', 'refuse'),'publish-safe: a quote of exactly 8 distinctive words is refused', JSON.stringify(at(rf, 'docs/f.md')));
  report([1, 2, 3].every(n => at(rf, `docs/g${n}.md`, 1).some(h => h.kind === 'quote')), 'publish-safe: ordinary sentences that start "at the", "Error ..." or end in ";" are still the user\'s words', JSON.stringify(rf.hits.filter(h => /g\d/.test(h.file))));
  report(!at(rf, 'docs/h.md').length, 'publish-safe: code, an error line and a stack line in a message are not the user\'s words', JSON.stringify(at(rf, 'docs/h.md')));
  report(!at(rf, 'docs/t2.md').length, 'publish-safe: two timestamped lines are not yet a transcript', JSON.stringify(at(rf, 'docs/t2.md')));

  // 3. the staged diff: binary, non-UTF-8, -diff, NUL bytes, odd names, and git settings that change prefixes
  const bin = fixture('bin', { clean: true });
  fs.writeFileSync(path.join(bin, 'a.bin'), Buffer.from([0xff, 0xfe, 0, 1, 2, 0x80, 0x81, 10, 0xc3]));
  fs.writeFileSync(path.join(bin, 'b-latin.txt'), Buffer.from([0x63, 0x61, 0x66, 0xe9, 10, 0xe9, 0xe8, 10]));
  fs.writeFileSync(path.join(bin, 'b-nul.txt'), Buffer.concat([Buffer.from('zero\0byte\n'), Buffer.from(`then ${ITEMS[1]}\n`)]));
  put(bin, '.gitattributes', 'secret.md -diff\nconv.md diff=hide\n'); put(bin, 'secret.md', `about ${ITEMS[1]}\n`); put(bin, 'conv.md', `about ${ITEMS[1]}\n`);
  git(bin, 'config', 'diff.hide.textconv', 'true'); // (a textconv filter that shows nothing)
  put(bin, 'odd "name\\x.md', `about ${ITEMS[0]}\n`); put(bin, 'c.md', `first line\nabout ${ITEMS[0]}\n`); put(bin, 'd.md', `+diff --git a/x b/x\ndiff --git a/y b/y\nabout ${ITEMS[1]}\n`);
  git(bin, 'add', '-A'); git(bin, 'config', 'diff.noprefix', 'true'); git(bin, 'config', 'diff.mnemonicPrefix', 'true');
  const rb = check({ root: bin, staged: true });
  report(at(rb, 'c.md', 2).length && at(rb, 'secret.md', 1).length && at(rb, 'conv.md', 1).length && at(rb, 'b-nul.txt', 2).length && at(rb, 'odd "name\\x.md', 1).length && at(rb, 'd.md', 3).length,
    'publish-safe: the staged diff keeps every file and line: after binary and Latin-1 files, with NUL bytes, -diff, a quoted name, "diff --git" inside a file, and noprefix/mnemonicPrefix set', JSON.stringify(rb.hits));

  // 4. split layout: config, history and the private half under .anzuelo/local
  const sp = fixture('split', { clean: true, history: false, priv: false, cfg: {} });
  fs.mkdirSync(path.join(sp, '.anzuelo/engine'), { recursive: true });
  put(sp, '.anzuelo/local/tools/hooks/config.json', JSON.stringify({ forbiddenTerms: ['Zephyrine'] }));
  put(sp, '.anzuelo/local/tools/hooks/state/history.jsonl', hist); put(sp, '.anzuelo/local/private/items.md', `- ${ITEMS[1]}\n`);
  stage(sp, { 'docs/s.md': `Zephyrine\n${SAID}\nabout ${ITEMS[1]}\n` });
  const rs = check({ root: sp, staged: true }); shown.push(rs.text);
  report(at(rs, 'docs/s.md', 1).some(h => h.level === 'refuse') && has(rs, 'quote', 'docs/s.md', 'refuse') && at(rs, 'docs/s.md', 3).some(h => h.kind === 'item'),
    'publish-safe: with the engine split, config, history and the private half are read from .anzuelo/local', JSON.stringify(rs.hits));
  // (a split project that tracks its own private/ at the root: one private half, .anzuelo/local/private; the tracked
  // private/ is the project's content, checked like any file, never read as the items list)
  put(sp, 'private/items.md', `- Velmora Tide\nabout ${ITEMS[1]}\n`); git(sp, 'add', '-f', 'private/items.md');
  stage(sp, { 'docs/t.md': 'at Velmora Tide\n' });
  const rsp = check({ root: sp, staged: true });
  report(lib?.privateDirOf?.(sp) === path.join(sp, '.anzuelo/local/private') && !at(rsp, 'docs/t.md').length && at(rsp, 'private/items.md', 2).some(h => h.level === 'refuse'),
    'publish-safe: in a split project with its own tracked private/, the private half is .anzuelo/local/private alone; the tracked private/ is checked as content, never read as the items list', JSON.stringify({ dir: lib?.privateDirOf?.(sp) === path.join(sp, '.anzuelo/local/private'), t: at(rsp, 'docs/t.md'), p: at(rsp, 'private/items.md') }));

  // 5. publishable false turns refusals into warnings
  const ro = check({ root: fixture('off', { cfg: { publishable: false } }), staged: true });
  report(ro.hits.length > 0 && refused(ro).length === 0 && ro.hits.some(h => h.level === 'warn'), 'publish-safe: "publishable": false turns each refusal into a warning', JSON.stringify(ro.hits.slice(0, 4)));

  // 6. the commit message: past words refused; this session's requests since the last commit only flagged
  const cm = fixture('msg', { clean: true }); git(cm, 'commit', '-q', '-m', 'base');
  fs.appendFileSync(path.join(cm, 'tools/hooks/state/history.jsonl'), line(OLD_ASK) + line(OTHER));
  const soon = new Date(Date.now() + 60000).toISOString(), tr = path.join(T, 'tr1.jsonl'), tr2 = path.join(T, 'tr2.jsonl');
  fs.writeFileSync(tr, [{ type: 'user', sessionId: 's1', timestamp: '2000-01-01T00:00:00Z', message: { content: OLD_ASK } }, { type: 'user', sessionId: 's1', timestamp: soon, message: { content: ASKED } },
    { type: 'assistant', sessionId: 's1', timestamp: soon, message: { content: [{ type: 'text', text: 'done' }] } },
    { type: 'user', sessionId: 's2', timestamp: soon, message: { content: OTHER } }].map(x => JSON.stringify(x)).join('\n') + '\n'); // (a line of another session in this file never counts)
  stage(cm, { 'docs/r.md': `${ASKED}\n` });
  fs.writeFileSync(tr2, JSON.stringify({ type: 'user', sessionId: 's2', timestamp: soon, message: { content: OTHER } }) + '\n');
  put(cm, 'tools/hooks/state/v2-turn.s1.json', JSON.stringify({ transcript: tr })); put(cm, 'tools/hooks/state/v2-turn.s2.json', JSON.stringify({ transcript: tr2 }));
  const msg = m => check({ root: cm, staged: true, message: m, sid: 's1' });
  report(has(msg(SAID), 'message', null, 'refuse'), 'publish-safe: a commit message quoting the user\'s logged words is refused', '');
  const ra = msg(ASKED);
  report(ra.hits.some(h => h.kind === 'message' && h.level === 'flag') && !has(ra, 'message', null, 'refuse'), 'publish-safe: a commit message quoting this session\'s request since the last commit (text the user asked for) is flagged, not refused', JSON.stringify(ra.hits));
  report(has(ra, 'quote', 'docs/r.md', 'flag') && !has(ra, 'quote', 'docs/r.md', 'refuse'), 'publish-safe: a staged file quoting this session\'s request (text the user asked to have written) is flagged, not refused', JSON.stringify(ra.hits));
  const ro2 = msg(OLD_ASK);
  report(ro2.hits.some(h => h.kind === 'message' && h.level === 'flag') && !has(ro2, 'message', null, 'refuse'), 'publish-safe: a request of this session stays "asked for" after a commit in between: flagged', JSON.stringify(ro2.hits));
  report(has(msg(OTHER), 'message', null, 'refuse'), 'publish-safe: a request from another session is not "asked for": refused', '');
  report(has(check({ root: cm, staged: true, message: OLD_ASK, sid: '' }), 'message', null, 'refuse'), 'publish-safe known gap: with no session id (Codex, a terminal) a dictated message is refused', '');

  // 7. only the lines a commit adds count
  const ad = fixture('added', { clean: true }); git(ad, 'commit', '-q', '-m', 'base');
  put(ad, 'docs/old.md', `about ${ITEMS[0]}\n`); git(ad, 'add', '-A'); git(ad, 'commit', '-q', '--no-verify', '-m', 'old');
  stage(ad, { 'docs/old.md': `about ${ITEMS[0]}\nan unrelated line\n` }); const r7a = check({ root: ad, staged: true });
  stage(ad, { 'docs/old.md': `about ${ITEMS[0]}\nan unrelated line\nand ${ITEMS[1]}\n` }); const r7b = check({ root: ad, staged: true });
  report(refused(r7a).length === 0 && at(r7b, 'docs/old.md', 3).some(h => h.level === 'refuse') && !r7b.hits.some(h => h.line === 1),
    'publish-safe: a commit is judged on the lines it adds, so old content never blocks an unrelated change', JSON.stringify({ a: r7a.hits, b: r7b.hits }));

  // 8. what never counts: the config's own term list, the project's top LICENSE, .private-terms itself, engine text
  const ex = fixture('exempt', { clean: true, cfg: { publishable: true, forbiddenTerms: ['Zephyrine'] } });
  put(ex, '.private-terms', 'Pemb\n'); put(ex, 'LICENSE', 'Copyright Zephyrine\n'); put(ex, 'vendor/LICENSE', `Copyright ${ITEMS[0]}\n`);
  const agents = fs.readFileSync(path.join(STARTER, 'AGENTS.md'), 'utf8').split('\n').map(l => l.replace(/[*`_]/g, '').replace(/^[-\d.\s]+/, '').trim()).find(l => l.split(/\s+/).length >= 14 && lib?.userText?.(l).trim() === l) || '';
  fs.appendFileSync(path.join(ex, 'tools/hooks/state/history.jsonl'), line(agents)); put(ex, 'docs/engine.md', `${agents}\n`);
  git(ex, 'add', '-A'); git(ex, 'add', '-f', '.private-terms');
  const re = check({ root: ex, staged: true });
  report(!re.hits.some(h => ['tools/hooks/config.json', 'LICENSE', '.private-terms'].includes(h.file)) && has(re, 'item', 'vendor/LICENSE', 'refuse'),
    'publish-safe: the config\'s own term list, the project\'s top LICENSE and .private-terms itself are not refused; a LICENSE in a subfolder is checked', JSON.stringify(re.hits));
  report(agents && !at(re, 'docs/engine.md').length, 'publish-safe: words the user shares with the engine\'s own rules are the engine\'s, not a quote', JSON.stringify(at(re, 'docs/engine.md')));

  // 9. items: list formats, long items, common single words, the generic list, items.txt
  const fmt = fixture('items', { clean: true, items: '# My items\n1. Brindlecove Harbor\n| Saltmarsh Ledger | a notebook |\n|---|---|\n- Tamberlyn Press: the old printing shop\n- Wexford Amber Lantern Crate Company\n- Kitchen\n- Quorvenna\n- Monday\n- Fernwick Abbey - the stone gate\n- Galloran Mews — a Thornquist yard\n- Obsidian\n- Zephyrine\n' });
  put(fmt, 'private/generic.txt', 'Quorvenna\n');
  stage(fmt, { 'docs/g.md': 'at Galloran Mews\n\nand at Fernwick Abbey\n', 'docs/i.md': 'visit Brindlecove Harbor\nsee the Saltmarsh Ledger\nprinted at Tamberlyn Press\nthe amber crate from wexford lantern company\nthe kitchen sink\nQuorvenna\nBrindlecove Harbors\nbrindlecoveHarbor2\na notebook from an old printing shop\nat Fernwick Abbey\nat Galloran Mews\nthe stone gate and a Thornquist yard\nwe met at Brindlecove\nHarbor today\nnotes in obsidian\nsee [Saltmarsh Ledger](https://example.org/x)\nthe amber\ncrate from wexford\nlantern company\nat Tamberlyn\nPress kitchen\nsee brindlecoveharbor\nvisit getzephyrine.com\nxbrindlecove harbor\n' });
  const ri = check({ root: fmt, staged: true }), L = n => at(ri, 'docs/i.md', n);
  report([1, 2, 3, 4, 7, 8, 10, 11, 16].every(n => L(n).some(h => h.level === 'refuse')), 'publish-safe: items from a numbered list, a table row, "Name: description", "Name - description", "Name — description", a long item (by its distinctive words), a plural, camelCase with a number, and a markdown link\'s text are refused', JSON.stringify(ri.hits));
  report(L(5).length === 1 && L(5)[0].level === 'flag' && !L(6).length && !L(9).length && !L(12).length, 'publish-safe: a single everyday-word item only flags; an item on the generic list and description words never count', JSON.stringify(ri.hits.filter(h => [5, 6, 9, 12].includes(h.line))));
  report(L(13).some(h => h.level === 'refuse') && !L(14).length, 'publish-safe: an item split over two lines is refused at its first line', JSON.stringify(ri.hits.filter(h => h.line >= 13)));
  // (lines joined only when their numbers are next to each other: added lines 1 and 3 around an unchanged line 2)
  const gp = fixture('gap', { clean: true, items: '- Wexford Amber Lantern Crate Company\n' }); put(gp, 'docs/w.md', 'keep\n'); git(gp, 'add', '-A'); git(gp, 'commit', '-q', '-m', 'x');
  stage(gp, { 'docs/w.md': 'the amber crate\nkeep\nfrom wexford lantern company\n' });
  report(!check({ root: gp, staged: true }).hits.some(h => h.kind === 'item'), 'publish-safe: added lines with an unchanged line between them are never joined', JSON.stringify(check({ root: gp, staged: true }).hits));
  report(at(ri, 'docs/g.md', 1).some(h => h.level === 'refuse') && at(ri, 'docs/g.md', 3).some(h => h.level === 'refuse'), 'publish-safe: an item\'s name alone (no description nearby) is refused for "Name — description" and "Name - description"', JSON.stringify(at(ri, 'docs/g.md')));
  report(L(17).some(h => h.level === 'refuse') && L(20).some(h => h.level === 'refuse'), 'publish-safe: an item split over 3 lines is refused at its first line, and lines are joined even when the next one already flags on its own', JSON.stringify(ri.hits.filter(h => h.line >= 17 && h.line <= 21)));
  report(L(22).length === 1 && L(22)[0].level === 'flag' && L(23).length === 1 && L(23)[0].level === 'flag' && !L(24).length, 'publish-safe: an item run together (brindlecoveharbor, getzephyrine.com) is flagged like a typed term; an item inside a longer word never counts', JSON.stringify(ri.hits.filter(h => h.line >= 22)));
  report(L(15).some(h => h.level === 'refuse'), 'publish-safe: a single-word item that is a tool or brand name (not an everyday word) is refused: only the built-in list and generic.txt make a word everyday', JSON.stringify(L(15)));
  report(ri.notes.some(n => /1 items line\(s\) skipped/.test(n)), 'publish-safe: an items line with no distinctive word (a weekday) is skipped with a note', JSON.stringify(ri.notes));
  const tx = fixture('itemstxt', { clean: true, priv: false }); put(tx, 'private/items.txt', 'Velmora Tide\n'); stage(tx, { 'docs/v.md': 'at Velmora Tide\n' });
  report(has(check({ root: tx, staged: true }), 'item', 'docs/v.md', 'refuse'), 'publish-safe: items.txt is read like items.md', '');

  // 10. typed terms: one matcher, stronger, in the hook and the audit
  const tp = fixture('typed', { clean: true, cfg: { publishable: true, forbiddenTerms: ['Oxl', 'Andrea', 'Easton', 'bridge', "O'Kelvane", '---', '-', '...', '!!', 'Al B', 'C++', 'Fennis'], privateTermsFile: path.join(T, 'pt.txt') } });
  fs.writeFileSync(path.join(T, 'pt.txt'), 'Harrowgate\n'); put(tp, '.private-terms', 'Pemb\n');
  stage(tp, { 'docs/o.md': 'visit oxls\noxl_notes\nboxloft\nmyHarrowgateRoad\npemb-notes\npembroke\nand rea the east one\nCambridge abridged\ntwo bridges\nO’Kelvane’s mill\n--- - ...\ngetharrowgate.com\ntheharrowgateroad.\nsee pembroke). and https://example.org/pembroke-notes\nwow!! the album\nwe write C++ here\nC# projects\nFennis’s garden\n' });
  const rt = check({ root: tp, staged: true }), O = n => at(rt, 'docs/o.md', n).some(h => h.level === 'refuse'), F = n => at(rt, 'docs/o.md', n).some(h => h.level === 'flag');
  report(O(1) && O(2) && !O(3) && O(4) && O(5) && !O(6) && O(9) && O(10), 'publish-safe: typed terms match with a plural, joined by _ or -, split by camelCase, with curly or straight apostrophes, never inside a longer word (forbiddenTerms, privateTermsFile, .private-terms)', JSON.stringify(rt.hits));
  report(!at(rt, 'docs/o.md', 7).length && !at(rt, 'docs/o.md', 8).length && !at(rt, 'docs/o.md', 11).length, 'publish-safe: a term never spans a space ("and rea" is not Andrea, "the east one" not Easton), never matches inside a longer word (Cambridge, abridged), and a term with no letter ("---") is dropped', JSON.stringify(rt.hits.filter(h => [7, 8, 11].includes(h.line))));
  report(!at(rt, 'docs/o.md', 14).length, 'publish-safe: a short term inside a longer word is never flagged, even before a period or inside a web address', JSON.stringify(at(rt, 'docs/o.md', 14)));
  report(!at(rt, 'docs/o.md', 15).length && O(16) && !at(rt, 'docs/o.md', 17).length, 'publish-safe: a symbol-only term ("!!") is dropped, a short multi-word term never flags inside a word (Al B in album), and a symbol term (C++) matches only as written', JSON.stringify(rt.hits.filter(h => h.line >= 15)));
  report(O(18), 'publish-safe: a possessive reads as the name (Fennis\'s for a name ending in s)', JSON.stringify(at(rt, 'docs/o.md', 18)));
  report(F(12) && !O(12) && !at(rt, 'docs/o.md', 13).length,'publish-safe: a term run into a domain (a known gap) is flagged, not refused; run into a plain word, it does not count', JSON.stringify(rt.hits.filter(h => h.line >= 12)));
  const tm = lib?.termsMatcher?.(['ab12', 'Quillmere Lamp']);
  report(!!tm && tm('see ab12-notes') === 'refuse' && tm('ab12s') === 'refuse' && !tm('xab12y') && tm('quillmerelamp') === 'flag' && /termsMatcher\(terms(, \{ deep: !fromHook \})?\)/.test(fs.readFileSync(path.join(STARTER, 'tools/audit.mjs'), 'utf8')),
    'publish-safe: the audit\'s private-terms sweep uses the same matcher as the hook (a multi-word term run together is flagged)', '');
  // (short names and contractions: "es" only after s/x/z/ch/sh, "don't" is not Don)
  const SHORT = ['Tim', 'Lin', 'Fil', 'Don', 'Ann', 'Dan', 'Eva', 'Joe', 'Kim', 'Liz', 'Meg', 'Ned', 'Pam', 'Ron', 'Rui', 'Ted', 'Tom', 'Uma', 'Zoe', 'Abe', 'Ada', 'Amy', 'Cal', 'Deb', 'Eli', 'Gus', 'Hal', 'Ian', 'Jon', 'Kay', 'Lou', 'Moe', 'Nan', 'Rex', 'Sal', 'Ivo', 'Leo', 'Mia', 'Noa', 'Isa'];
  // (the starter's own .md files: git's list, or on a copy with no git the folder's; never vacuous: 100+ files)
  const tracked = (spawnSync('git', ['ls-files', '*.md'], { cwd: STARTER, encoding: 'utf8' }).stdout || '').split('\n').filter(Boolean);
  const mdFiles = tracked.length ? tracked : fs.readdirSync(STARTER, { recursive: true }).filter(f => /\.md$/.test(f) && !/(^|[\\/])(\.git|node_modules|\.cache|state)([\\/]|$)/.test(f));
  report(mdFiles.length > 100, 'publish-safe: the starter-docs tests below read the starter\'s own .md files', `${mdFiles.length} files`);
  // (norm's ASCII fast path gives exactly the original's result: every line of the starter's tracked files, an ASCII fuzz
  // (apostrophes and contraction tails, camel case, digits, punctuation, every case) and a synthetic private term in
  // ASCII forms (mixed case, split by punctuation, run together); the terms matcher finds the term in each form either
  // way; and the fast path is at most 85% of the original's time over the same lines, measured in this process, so load
  // cannot fail it. Non-ASCII input always takes the original. Oversight, 2026-12-09: the cold publish check spent half
  // its 4.6 s in norm)
  {
    const slow = lib?.normOriginal, fast = lib?.norm;
    const tracked = spawnSync('git', ['-C', STARTER, 'ls-files', '-z'], { encoding: 'utf8' }).stdout.split('\0').filter(f => f && !/\.(png|jpe?g|gif|ico|webp|pdf|zip|woff2?)$/i.test(f));
    const corpus = tracked.flatMap(f => { try { const b = fs.readFileSync(path.join(STARTER, f)); return b.includes(0) ? [] : b.toString('utf8').split('\n'); } catch { return []; } });
    let seed = 7; const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    const AL = "aZbYcX09 '-_./:@#QuillmereLAMPostrander'sll'd've're'm DonT TimLL", fuzz = Array.from({ length: 20000 }, () => Array.from({ length: 1 + rnd(40) }, () => AL[rnd(AL.length)]).join(''));
    const FORMS = ['Quillmere Lamp', 'QUILLMERE lamp', 'qUiLlMeRe LaMp', 'Quillmere-Lamp', 'quillmere.lamp', 'quillmere_lamp', 'Quillmere/Lamp', 'QuillmereLamp', 'quillmerelamp', "Quillmere's Lamp", "the Quillmere'll lamp", 'x QUILLMERE.LAMP y'];
    const all = [...corpus, ...fuzz, ...FORMS], ascii = all.filter(l => /^[\x00-\x7F]*$/.test(l));
    const diff = typeof slow === 'function' ? all.filter(l => fast(l) !== slow(l)).slice(0, 5) : ['no normOriginal export'];
    const m = lib?.termsMatcher?.(['Quillmere Lamp']), missed = m ? FORMS.filter(l => !m(l)) : ['no matcher'];
    const time = f => { const t0 = process.hrtime.bigint(); for (const l of ascii) f(l); return Number(process.hrtime.bigint() - t0); };
    let ratio = 1; if (typeof slow === 'function') { time(fast); time(slow); ratio = Math.min(...[0, 1, 2].map(() => time(fast) / time(slow))); }
    report(!diff.length && ascii.length > 1000 && ratio <= 0.85, 'publish-safe: norm\'s ASCII fast path equals the original on every tracked line, an ASCII fuzz and a private term\'s ASCII forms, and takes at most 85% of its time',
      JSON.stringify({ lines: all.length, ascii: ascii.length, diffs: diff.length, ratio: Number(ratio.toFixed(2)) }));
    report(!missed.length, 'publish-safe: the terms matcher finds a private term in each ASCII form (mixed case, split by punctuation, run together, possessive)', `${missed.length} form(s) missed`);
  }
  // (a case mix never hides a private name: an item, a typed term and a data name in alternating case are caught as the
  // plain-cased ones are, while camel case keeps its hits and ordinary camel words gain none. Oversight, 2026-12-09:
  // the camel split broke "qUiLlMeRe" at every case change, so no matcher found it)
  {
    const cm = fixture('casemix', { clean: true, cfg: { publishable: true, forbiddenTerms: ['Brindle Coveharbor'] } });
    put(cm, 'private/notes.md', '---\nclient: Vennabrook Mill\n---\n');
    stage(cm, { 'docs/c.md': 'qUiLlMeRe LaMp\nbRiNdLe CoVeHaRbOr\nvEnNaBrOoK mIlL\nQuillmereLamp\nthe iPhone and JavaScript notes\n' });
    const rc = check({ root: cm, staged: true }), L = n => at(rc, 'docs/c.md', n).map(h => h.level).sort().join(',');
    const got = [1, 2, 3, 4, 5].map(L);
    report(/refuse/.test(got[0]) && /refuse/.test(got[1]) && /flag|refuse/.test(got[2]) && /refuse/.test(got[3]) && got[4] === '',
      'publish-safe: a private item, typed term or data name in alternating case is caught like the plain one; camel case keeps its hits; ordinary camel words gain none', JSON.stringify(got));
    // (one capital inside a word, a hyphen inside a word, or dots between letters: flagged, never refused, for an item,
    // a typed term and a data name; code words with one capital (NaN, parseInt, getElementById) and e-mail or e.g.
    // stay clean. Oversight, 2026-12-09)
    // (and a short word beside a case-mixed one keeps its case: "getElementById NaN" is not the term Nan; a 2-letter
    // term never matches a dotted "e.g.". Oversight review of f13d319)
    const lc = fixture('loosecase', { clean: true, cfg: { publishable: true, forbiddenTerms: ['Brindle Coveharbor', 'Nan', 'Eg'] } });
    put(lc, 'private/notes.md', '---\nclient: Vennabrook Mill\n---\n');
    const LINES = ['QuillMere Lamp', 'the quilLmere lamp', 'qUillmere lamp', 'Quill-mere Lamp', 'q.u.i.l.l.m.e.r.e lamp', 'Brindle Cove-harbor',
      'BrindleCoveHarbor', 'VennaBrook Mill', 'Venna-brook Mill', 'NaN from parseInt and getElementById, by e-mail, e.g. i.e.', 'getElementById NaN', 'see e.g. this'];
    stage(lc, { 'docs/l.md': LINES.join('\n') + '\n' });
    const rl = check({ root: lc, staged: true }), lv = LINES.map((_, i) => at(rl, 'docs/l.md', i + 1).map(h => h.level).sort().join(','));
    const want = ['flag', 'flag', 'flag', 'flag', 'flag', 'flag', 'flag', 'flag', 'flag', '', '', ''];
    // (the loose form's quick pass drops nothing: the matcher with and without it agrees on every tracked line and a
    // fuzz of the names written with hyphens, dots, apostrophes and case changes)
    {
      const NAMES = ['Quillmere Lamp', 'Ostrander Kettle', 'Brindle Coveharbor', 'Nan', 'Tim', 'Fennis', 'Café Noir'];
      const qm = lib?.termsMatcher?.(NAMES), xm = lib?.termsMatcher?.(NAMES, { exhaustive: true });
      let sd = 11; const rn = n => { sd = (sd * 1103515245 + 12345) % 2147483648; return sd % n; };
      const mangle = w => [...w].map(c => { const r = rn(10); return (r < 2 ? c.toUpperCase() : c.toLowerCase()) + (r === 3 ? '-' : r === 4 ? '.' : r === 5 ? "'" : ''); }).join('');
      const PRE = ['x ', 'x', 'getX', '(', 'a.', 'b-', "c'", 'aB', '2'];
      const fz = Array.from({ length: 20000 }, () => `${PRE[rn(PRE.length)]}${NAMES[rn(NAMES.length)].split(' ').map(mangle).join(rn(3) ? ' ' : '-')}${['', "'s", 's', '2', 'X'][rn(5)]} y`);
      const lines = [...spawnSync('git', ['-C', STARTER, 'ls-files', '-z'], { encoding: 'utf8' }).stdout.split('\0').filter(f => /\.(md|mjs|json|txt|sh)$/.test(f))
        .flatMap(f => { try { return fs.readFileSync(path.join(STARTER, f), 'utf8').split('\n'); } catch { return []; } }), ...fz];
      const dq = qm && xm ? lines.filter(l => qm(l) !== xm(l)).length : -1, hits = xm ? fz.filter(l => xm(l)).length : 0;
      // (the items matcher has the same quick pass and is compared the same way; the data-name matcher has none: it
      // always builds every form, so there is nothing to compare)
      const ipd = path.join(T, 'items-diff'); fs.mkdirSync(ipd, { recursive: true }); fs.writeFileSync(path.join(ipd, 'items.md'), NAMES.map(n => `- ${n}`).join('\n') + '\n');
      const iq = lib?.itemsMatcher?.(ipd, []), ix = lib?.itemsMatcher?.(ipd, [], false, true);
      const di = iq && ix ? lines.filter(l => iq(l) !== ix(l)).length : -1;
      report(dq === 0 && di === 0 && hits > 1000, 'publish-safe: the loose form\'s quick pass drops nothing (the terms and items matchers with and without it agree on every tracked line and a fuzz of mangled names)', JSON.stringify({ lines: lines.length, diffs: dq, itemDiffs: di, fuzzHits: hits }));
    }
    report(lv.every((v, i) => v === want[i]), 'publish-safe: a private name with one capital inside it, a hyphen inside it or dots between its letters is flagged, never refused; NaN, parseInt, getElementById, e-mail and e.g. stay clean', JSON.stringify(lv));
  }
  // (a typed term with symbols between its letters, a path, is refused in each spelling of that path: its exact text, the
  // form Claude Code gives a project folder (each mark a "-"), forward slashes, a JSON-escaped backslash, a WSL mount. A
  // space is no path mark, and symbols only at a term's ends (C++, F#) stay exact. Lesson (2026-12-17): a private path
  // term reached a public file in the projects-folder form, as the exact spelling was the only one matched)
  {
    const sp = fixture('sympath', { clean: true, cfg: { publishable: true, forbiddenTerms: ['V:\\Vossberine', 'W:\\Ostrandel\\Lampwick', 'C++', 'F#'] } });
    const MUST = ['V:\\Vossberine', 'see `V--Vossberine-notes` here', 'V:/Vossberine/docs', 'cd /mnt/v/vossberine', '{"dir": "V:\\\\Vossberine"}', 'v:\\VOSSBERINE',
      'W:\\Ostrandel\\Lampwick', 'W:/Ostrandel/Lampwick', '`W--Ostrandel-Lampwick`', '"W:\\\\Ostrandel\\\\Lampwick"', 'w:/ostrandel\\LAMPWICK'];
    const CLEAN = ['Vossberine alone', 'V Vossberine', 'av--vossberine', 'a C-section and F-sharp', 'W Ostrandel Lampwick', 'W:/Ostrandel/Lampwicks2x'];
    stage(sp, { 'docs/p.md': [...MUST, ...CLEAN].join('\n') + '\n' });
    const rp = check({ root: sp, staged: true }), pv = [...MUST, ...CLEAN].map((_, i) => at(rp, 'docs/p.md', i + 1).map(h => h.level).sort().join(','));
    const missed = MUST.filter((_, i) => !/refuse/.test(pv[i])), wrong = CLEAN.filter((_, i) => pv[MUST.length + i] !== '');
    report(!missed.length && !wrong.length, 'publish-safe: a typed path term is refused in every spelling of the path (projects-folder form, forward slashes, JSON-escaped, WSL mount); a space, a longer word and end-only symbols stay clean', JSON.stringify({ missed, wrong }));
  }
  // (the forms a reviewer of 9684960 found slipping past every matcher, each at least flagged (the deep form), for an
  // item and a typed term; ordinary code and prose in the same shapes, and the name's words apart, stay clean.
  // Oversight, 2026-12-10 and 2026-12-17)
  {
    const fg = fixture('formgaps', { clean: true, cfg: { publishable: true, forbiddenTerms: ['Vossberine'] } });
    const GAPS = ['QuillMeres Lamp', 'QuillMere2 Lamp', "Quill'Mere Lamp", 'Quill.Mere Lamp', 'Quill_mere Lamp', 'Quill--mere Lamp', 'Q.u.i.l.lmere Lamp', 'getQuillMere Lamp',
      'the VossBerines', 'the VossBerine2', "the Voss'Berine", 'the Voss.Berine', 'the Voss_berine', 'the Voss--berine', 'the V.o.s.sberine', 'the getVossBerine'];
    const PINS = ['getElementById and parseInt2 and toString', 'snake_case_name, file_name, __dirname', 'git --help and a -- b', "don't Stop, it's O'Brien's", 'B.B.C. and U.S.A. and e.g.', 'Node.Js and Vue.Js and Array.From',
      'the quill and the lamp', 'a mere lamp', 'Voss and Berine'];
    stage(fg, { 'docs/g.md': [...GAPS, ...PINS].join('\n') + '\n' });
    const rg = check({ root: fg, staged: true }), gv = [...GAPS, ...PINS].map((_, i) => at(rg, 'docs/g.md', i + 1).map(h => h.level).sort().join(','));
    const missed = GAPS.filter((_, i) => !/flag|refuse/.test(gv[i])), pinHit = PINS.filter((_, i) => gv[GAPS.length + i] !== '');
    // (the end check's own audit run leaves the deep form out (its cold cost); the two runs never share cached results)
    git(fg, 'commit', '-q', '--no-verify', '-m', 'gaps');
    const lv = o => at(lib.publishCheck({ root: fg, ...o }), 'docs/g.md', 1).map(h => h.level).join(',');
    const modes = [lv({ deep: false }), lv({}), lv({ deep: false })];
    report(modes[0] === '' && modes[1] === 'flag' && modes[2] === '', 'publish-safe: the whole-tree check without the deep form (the end check\'s audit) does not flag a deep-only spelling, with it does, and a cached run of one mode never answers for the other', JSON.stringify(modes));
    report(!missed.length && !pinHit.length, 'publish-safe: a private name with a plural or digit on a case-mixed word, a mark or "_" or "--" inside, partly dotted, or behind a prefix is at least flagged; code and prose in those shapes, and the name\'s words apart, stay clean', JSON.stringify({ missed, pinHit }));
  }
  // (a name split over 2 or 3 lines: the whole-file check tries a join only where one can find something (privateMatcher's
  // joins), and gives the same hits as joining every line. A seeded fuzz over every listed name and item: split between
  // words, inside a word and at a hyphenated break, the next line opening with a quote, list, comment, heading or
  // emphasis mark or indentation, the name in its case, plural and possessive forms, beside words with case changes.
  // Oversight, 2026-12-17: a narrowed privacy guard must miss nothing the full one finds)
  {
    const NAMES = ['Vossberine', 'Quillmere Lamp', 'Ostrander Kettle Works', 'Al B Tarrowind', 'Mira de la Voss', 'Café Brisolde'];
    const LONG = 'Harrow Quince Tallowmere Brisket Ledger Farrowind';
    const fz = fixture('joinfuzz', { clean: true, cfg: { publishable: true, forbiddenTerms: [...NAMES.slice(0, 4), 'Brisolde ®', '& Tallowind', 'ΛΟΓΟΣ ΒΑΛΕ', 'V:\\My Quillwharf', 'V:\\Quill Merrow', 'Foo& Brisolde', 'Mo‘s Tarrowbar', 'Quillon &ͺ', 'Brisket ﾞ!'] }, items: [...NAMES.slice(4), LONG, 'ΚΑΜΙΝΟΣ ΡΗΤΟ'].map(i => `- ${i}`).join('\n') + '\n' });
    let seed = 20261217; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, pick = a => a[Math.floor(rnd() * a.length)];
    const PRE = ['', '> ', '- ', '* ', '// ', '# ', ' * ', '    ', '\t', '_', '**', '> - '], FILL = ['see', 'the notes on', 'getElementById(x)', 'parseInt2', 'XMLHttpRequest', 'ok.', 'with', ''];
    const cap = w => { const k = 1 + Math.floor(rnd() * Math.max(1, w.length - 2)); return w.slice(0, k) + w.slice(k, k + 1).toUpperCase() + w.slice(k + 1); };
    const form = w => pick([w, w.toLowerCase(), w.toUpperCase(), w + 's', w + "'s", w[0].toLowerCase() + w.slice(1), cap(w), cap(w), [...w].join('.'), (k => w.slice(0, k) + "'" + w.slice(k))(1 + Math.floor(rnd() * Math.max(1, w.length - 1))), w.replace(/(s|ll|d|ve|re|m)$/i, "'$1"), w.replace(/(s|ll|d|ve|re|m)$/i, "'$1")]);
    const lines = [];
    for (const name of [...NAMES, LONG]) for (let c = 0; c < 40; c++) {
      const ws = name.split(' ').map(form), joined = rnd() < 0.2 ? [ws.join(pick(['', '-', '.']))] : ws, i = Math.floor(rnd() * joined.length);
      let a, b; const kind = pick(['between', 'mid', 'hyphen', 'whole']), mixed = pick(['getElementById', 'XmlHttpRequest', 'aBcDe']);
      if (kind === 'whole') [a, b] = rnd() < 0.5 ? [joined.join(' '), mixed] : [mixed, joined.join(' ')];
      else if (kind === 'between' && joined.length > 1) { const s = 1 + Math.floor(rnd() * (joined.length - 1)); a = joined.slice(0, s).join(' '); b = joined.slice(s).join(' '); }
      else { const w = joined[i], cut = 1 + Math.floor(rnd() * Math.max(1, w.length - 1)); a = [...joined.slice(0, i), w.slice(0, cut)].join(' ') + (kind === 'hyphen' ? '-' : ''); b = [w.slice(cut), ...joined.slice(i + 1)].join(' '); }
      const three = rnd() < 0.4, mid = pick(['', '>', '-', ...PRE, pick(FILL)]);
      lines.push(`${pick(FILL)} ${a}`, ...(three ? [mid] : []), `${pick(PRE)}${b} ${pick(FILL)}`, pick(['', 'plain words here', 'zz']));
    }
    // (pins from two reviews: a symbol term's piece of symbols alone on the next line, a final sigma read by the cased
    // mark after it (a typed term and an item), a path term written with other slashes, and a link inside the line)
    lines.push('made by Brisolde', '® since 1990', '', 'cats &', 'Tallowind dogs', '', 'x ΛΟΓΟΣⒶ', 'ΒΑΛΕ y', '', 'x ΚΑΜΙΝΟΣⅡ', 'ΡΗΤΟ y', '', 'in V:/My', 'Quillwharf x', '', 'in V:/Quill', 'Merrow x', '', 'a Foo[](y)&', 'Brisolde b', '', 'see Quill[](', ')mere Lamp now', '', 'the Ostrander[x', 'y](z) Kettle Works', '', 'x Quill[](zz)mere', 'Lamp y', '', 'at Mo', 'Tarrowbar today', '', 'aB[](x y)cD', 'VossBerine z', '', 'see Quillon', '&ͺ now', '', 'made by Brisket', 'ﾞ! ok', '');
    stage(fz, { 'docs/fz.md': lines.join('\n') + '\n' }); git(fz, 'commit', '-q', '--no-verify', '-m', 'fz');
    const key = r => r.hits.map(h => `${h.file}:${h.line}:${h.kind}:${h.level}`).sort().join('|');
    const gated = check({ root: fz }), every = check({ root: fz, joinAll: true });
    const alone = lib?.termsMatcher?.([...NAMES, LONG]), joinOnly = every.hits.filter(h => h.file === 'docs/fz.md' && !alone?.(lines[h.line - 1])).length;
    report(key(gated) === key(every) && joinOnly >= 20, `publish-safe: a name split over 2 or 3 lines (${lines.length} fuzzed lines, ${every.hits.length} hits, ${joinOnly} found only by a join) gives the same hits whether the check joins only where a name's words meet or joins every line`, `gated ${gated.hits.length}, every ${every.hits.length}, join-only ${joinOnly}`);
  }
  // (the run-together quick pass never drops a match: two lines a review's fuzz found, and the quick pass against the
  // token search alone over a fixed set of edge cases: curly and modifier apostrophes, case and final sigma, accents,
  // ligatures, full-width letters and dots, domains, handles, camel case, digits)
  {
    const q = lib?.termsMatcher?.(['Quillmere Lamp']), g = lib?.termsMatcher?.(['νικολας']);
    const TERMS = ['Quillmere Lamp', 'νικολας', 'Ostrander Kettle', 'Brindlecombe', 'Café Noir', 'Straße Nord'].map(t => lib.norm(t));
    const EDGE = ['quillmere‘s-lamp', 'x νικολαΣ/cOm y', 'QuillmereLamp', 'quillmere’s.lamp', "quillmere's/lamp", 'quillmereʼs lamp', 'Quillmere’ll.Lamp',
      'get.QUILLMERELAMP.com', '@quillmerelamp', 'quill.mere.lamp', 'ＱｕｉｌｌｍｅｒｅＬａｍｐ', 'quillmere．lamp', 'qüillmerelamp', 'ostranderkettle2', 'ostrander_kettle',
      'www.brindlecombe.org', 'brindle-combe.net', 'Brindle’Combe.io', 'cafénoir', 'cafénoir', 'straßenord', 'strassenord', 'O’stranderKettle', 'a‘b quillmere’d-lamp', 'νικολασ.com', 'x ΝΙΚΟΛΑΣ.COM'];
    const fast = lib?.runTogether?.(TERMS), slow = lib?.runTogether?.(TERMS, { exhaustive: true }), diff = EDGE.filter(l => fast?.(l) !== slow?.(l));
    // (the case-mixed "νικολαΣ/cOm" is refused since 2026-12-09, as its lowercase "νικολας/com" always was: the case mix
    // no longer splits the name at its capital final sigma)
    report(q?.('quillmere‘s-lamp') === 'flag' && g?.('x νικολαΣ/cOm y') === 'refuse' && g?.('see νικολας/com') === 'refuse' && !!fast && !diff.length,
      'publish-safe: the run-together quick pass never drops a match (curly-quote possessive, capital final sigma, and a fixed edge set against the token search alone)', JSON.stringify({ diff: diff.length }));
  }
  const sm = lib?.termsMatcher?.(SHORT), shortHits = sm ? mdFiles.flatMap(f => { try { return fs.readFileSync(path.join(STARTER, f), 'utf8').split('\n').filter(l => sm(l) === 'refuse').map(l => SHORT.filter(t => lib.termsMatcher([t])(l) === 'refuse')).flat(); } catch { return []; } }) : ['(no matcher)'];
  const tails = ["Tim'll come", 'Ann’ve left', "Tim're here", "Ann'd say", "Tim'M fine"];
  report(!!sm && tails.every(l => sm(l) === 'refuse') && lib.termsMatcher(['Birch', 'Marsh'])('two Birches') === 'refuse' && lib.termsMatcher(['Marsh'])('the Marshes') === 'refuse' && lib.termsMatcher(['Birch'])('Birchs') === null,
    'publish-safe: a name with a contraction tail (\'ll \'ve \'re \'d \'m) counts; "es" after ch and sh (Birches, Marshes)', JSON.stringify(sm ? tails.map(sm) : null));
  report(shortHits.length === 0 && sm?.("I don't know") === null && sm?.('Tims and Dons') === 'refuse' && lib.termsMatcher(['Fox'])('two foxes') === 'refuse', 'publish-safe: 40 common short names refuse nothing in the starter\'s own docs (no "times" for Tim, no "don\'t" for Don), while their plurals still count', [...new Set(shortHits)].join(',') + ` (${shortHits.length} lines)`);
  // (the reviewers' case: one term must not turn the starter's own text into dozens of refusals)
  const am = lib?.termsMatcher?.(['Andrea', 'Easton']);
  const starterHits = am ? mdFiles.filter(f => { try { return fs.readFileSync(path.join(STARTER, f), 'utf8').split('\n').some(l => am(l) === 'refuse'); } catch { return false; } }).length : -1;
  report(starterHits === 0, 'publish-safe: two test names refuse nothing in the starter\'s own docs', `${starterHits} files`);

  // 11. a messy private half (to-dos, dates, weekdays) gives no refusal on ordinary text
  const ms = fixture('messy', { clean: true, items: '- Monday\n- 2026\n- call bank\n- todo\n- [ ] fix list\n- plan\n' });
  put(ms, 'private/todo.md', '- buy paint\n- Friday\n- the main item\n'); stage(ms, { 'docs/m.md': 'On Monday in 2026, call the bank, buy paint and fix the list for the main item.\n' });
  report(refused(check({ root: ms, staged: true })).length === 0, 'publish-safe: a messy private half (to-dos, dates, weekdays, other files) refuses nothing in ordinary text', '');

  // 12. camelCase and slug forms of an item
  const cc = fixture('camel', { clean: true }); stage(cc, { 'src/quillmereLamp.ts': 'export const quillmereLamp = 1;\n' });
  const rc = check({ root: cc, staged: true }); shown.push(rc.text);
  report(has(rc, 'path', 'src/quillmereLamp.ts', 'refuse') && has(rc, 'item', 'src/quillmereLamp.ts', 'refuse') && !/quillmere/i.test(rc.text), 'publish-safe: an item in camelCase (file name and code) is refused, the name never shown', rc.text.slice(0, 300));

  // 13. never a silent pass (in the audit and public-copy): no history, no private half, no items list, unreadable files
  const rn = check({ root: fixture('nohist', { clean: true, history: false, priv: false }), staged: true });
  report(rn.notes.some(n => /message history: none \(private notes still checked\)/.test(n)) && rn.notes.some(n => /no private half/.test(n)), 'publish-safe: with no history or private half it says so in one line each', JSON.stringify(rn.notes));
  const ni = fixture('noitems', { clean: true, priv: false }); put(ni, 'private/notes.md', 'x\n');
  report(check({ root: ni, staged: true }).notes.some(n => /no items list in the private half/.test(n)), 'publish-safe: a private half with no items list says so', '');
  if (process.getuid?.() !== 0) {
    const ur = fixture('unread', { clean: true }); put(ur, '.private-terms', 'Pemb\n');
    fs.chmodSync(path.join(ur, 'private/items.md'), 0); fs.chmodSync(path.join(ur, '.private-terms'), 0); let ru = null, err = '';
    try { ru = check({ root: ur, staged: true }); } catch (e) { err = String(e.message); }
    fs.chmodSync(path.join(ur, 'private/items.md'), 0o644); fs.chmodSync(path.join(ur, '.private-terms'), 0o644);
    report(ru && ru.notes.some(n => /items file could not be read/.test(n)) && ru.notes.some(n => /\.private-terms could not be read/.test(n)), 'publish-safe: an unreadable items file or .private-terms is skipped with a one-line note, never a crash', err || JSON.stringify(ru?.notes));
  }

  // 14. through the commit hook itself (removing either call to the check fails this), silent unless it refuses or flags
  const g1 = guard(bad, 'pre-commit'), mf = path.join(T, 'msg.txt'); fs.writeFileSync(mf, `tune ${ITEMS[0]}\n`); const g2 = guard(bad, 'commit-msg', mf);
  const good = fixture('good', { clean: true }), g3 = guard(good, 'pre-commit');
  const sc = path.join(T, 'msg-v.txt'); fs.writeFileSync(sc, `tune the main item\n# ------------------------ >8 ------------------------\n+about ${ITEMS[0]}\n`); const g4 = guard(good, 'commit-msg', sc);
  shown.push(g1.stderr, g2.stderr, g3.stderr, g4.stderr);
  report(g1.status === 1 && /publish-safe/.test(g1.stderr) && g2.status === 1 && /publish-safe/.test(g2.stderr), 'publish-safe: git-guard pre-commit and commit-msg refuse through the check', JSON.stringify({ g1: [g1.status, g1.stderr.slice(0, 160)], g2: [g2.status, g2.stderr.slice(0, 160)] }));
  report(g3.status === 0 && g4.status === 0, 'publish-safe: a clean commit passes the hook, and commit -v\'s diff below the scissors line is not the message', JSON.stringify({ g3: [g3.status, g3.stderr.slice(0, 200)], g4: [g4.status, g4.stderr.slice(0, 200)] }));
  const quiet = fixture('quiet', { clean: true, history: false, priv: false }), g5 = guard(quiet, 'pre-commit'), g6 = guard(quiet, 'commit-msg', sc);
  report(g5.status === 0 && g6.status === 0 && !/publish check/.test(g5.stderr + g6.stderr), 'publish-safe: the commit hooks stay silent unless they refuse or flag (the notes are for the audit and public-copy; rule 18)', JSON.stringify({ g5: g5.stderr.slice(0, 200), g6: g6.stderr.slice(0, 200) }));

  // 15. public-copy: refuses with file:line on a refusal; copies with the flags listed; links and missing files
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
  const pm = fixture('pcmissing', { clean: true, cfg: { publishable: false } }); put(pm, 'docs/quillmere-lamp.md', 'x\n'); git(pm, 'add', '-A'); git(pm, 'commit', '-q', '-m', 'x'); fs.rmSync(path.join(pm, 'docs/quillmere-lamp.md'));
  const ph = spawnSync(process.execPath, [path.join(STARTER, 'tools/public-copy.mjs'), path.join(T, 'copy4')], { cwd: pm, encoding: 'utf8' }); shown.push(ph.stdout + ph.stderr);
  report(ph.status === 1 && /missing on disk/.test(ph.stdout) && /private-named file #1/.test(ph.stdout) && !/quillmere/i.test(ph.stdout + ph.stderr), 'publish-safe: public-copy lists a missing private-named file by its label, never its name', (ph.stdout + ph.stderr).slice(0, 300));

  // 16. the audit's publish sweep: neutral labels, the notes
  // (the audit runs on the folder its engine sits in, so its sweep is pinned by what it prints: each hit's place)
  // (every audit line, from any sweep, shows a path holding a private name by a neutral label)
  // (two private paths, one with a space; a repeat with :12; labels in --names order; status and detail lines alike)
  const mp = fixture('masker', { clean: true }); stage(mp, { 'docs/b-ostrander-kettle.md': 'x\n', 'docs/a quillmere lamp.md': 'x\n', 'docs/fine.md': 'x\n', 'v1.2/notes.md': 'x\n', 'old/docs/b-ostrander-kettle.md': 'x\n' });
  const nm = spawnSync(process.execPath, [path.join(STARTER, 'tools/hooks/publish.mjs'), '--names'], { cwd: mp, encoding: 'utf8' }).stdout.trim().split('\n');
  const label = n => `(private-named file #${n}; list them with: node tools/hooks/publish.mjs --names)`;
  const mk = lib?.privateNameMasker?.(mp);
  const status = mk ? mk('FAIL  33. notes: docs/a quillmere lamp.md') : '', detail = mk ? mk('        - docs/b-ostrander-kettle.md:12 links to nothing; docs/a quillmere lamp.md again; docs/fine.md and v1.2/notes.md are fine; old/docs/b-ostrander-kettle.md') : '';
  shown.push(status, detail);
  const qi = nm.findIndex(l => l.endsWith(' docs/a quillmere lamp.md')) + 1, oi = nm.findIndex(l => l.endsWith(' docs/b-ostrander-kettle.md') && !l.includes('old/')) + 1, di = nm.findIndex(l => l.endsWith(' old/docs/b-ostrander-kettle.md')) + 1;
  report(nm.length === 3 && qi && oi && di && status === `FAIL  33. notes: ${label(qi)}` && detail === `        - ${label(oi)}:12 links to nothing; ${label(qi)} again; docs/fine.md and v1.2/notes.md are fine; ${label(di)}`
    && /console\.log\(mask\(`\$\{paint/.test(fs.readFileSync(path.join(STARTER, 'tools/audit.mjs'), 'utf8')) && /for \(const l of r\.lines\) console\.log\(mask\(/.test(fs.readFileSync(path.join(STARTER, 'tools/audit.mjs'), 'utf8')),
    'publish-safe: the audit replaces every occurrence of each private path (with a space, with :12) with its --names label, on status and detail lines; other dotted paths stay', JSON.stringify({ nm, status, detail }));
  // (untracked files come after the tracked ones, numbered; what is left, a link target or a basename, gets an
  // unnumbered label; the same path twice in a line is replaced both times)
  put(mp, 'notes/ostrander-kettle-draft.md', 'x\n'); put(mp, 'docs/a\nquillmere lamp.md', 'x\n');
  const nm2 = spawnSync(process.execPath, [path.join(STARTER, 'tools/hooks/publish.mjs'), '--names'], { cwd: mp, encoding: 'utf8' }).stdout.trim().split('\n');
  const mk2 = lib?.privateNameMasker?.(mp), ui = nm2.findIndex(l => l.endsWith(' notes/ostrander-kettle-draft.md')) + 1;
  const left = mk2 ? mk2('- broken link: ../quillmere-lamp.md; see notes/ostrander-kettle-draft.md and docs/a quillmere lamp.md, then docs/a quillmere lamp.md') : ''; shown.push(left);
  report(nm2.length === 5 && ui === 5 && nm2.slice(0, 3).join('\n') === nm.join('\n') && left === `- broken link: (a private name); see ${label(5)} and ${label(qi)}, then ${label(qi)}`,
    'publish-safe: an untracked private file is numbered after the tracked ones; a leftover private link target gets an unnumbered label; a path repeated in a line is replaced each time', JSON.stringify({ nm2, left }));
  report(nm2.some(l => /^#\d+ docs\/a\\nquillmere lamp\.md$/.test(l)) && !nm2.some(l => /^quillmere/.test(l)), '--names prints a file name with a line break on one line, escaped', JSON.stringify(nm2));
  // (%XX escapes decoded; a spaced name outside a known path; a trailing :4 kept outside the label)
  const esc2 = mk2 ? mk2('- docs/x.md:3 broken link [a](quillmere%20lamp.md:4) and ../quillmere lamp.md:4, ostrander%2Dkettle.md.') : ''; shown.push(esc2);
  report(esc2 === '- docs/x.md:3 broken link [a]((a private name):4) and (a private name):4, (a private name).', 'publish-safe: the audit masks a %20 or %2D escaped private name and a spaced name outside a known path, keeping a trailing :4 outside the label', esc2);
  const pe = fixture('pctname', { clean: true }); stage(pe, { 'docs/quillmere%20lamp.md': 'x\n' });
  const rpe = check({ root: pe, staged: true }); shown.push(rpe.text);
  report(rpe.hits.some(h => h.kind === 'path' && h.place === label(1)) && !/quillmere/i.test(rpe.text), 'publish-safe: a staged file named with %20 is caught and shown only by its label in the commit check', rpe.text.slice(0, 300));
  fs.rmSync(path.join(mp, 'notes'), { recursive: true }); fs.rmSync(path.join(mp, 'docs/a\nquillmere lamp.md'));
  const rm = check({ root: mp }), pl = rm.hits.find(h => h.kind === 'path' && h.file === 'docs/a quillmere lamp.md');
  git(mp, 'commit', '-q', '-m', 'x'); put(mp, 'docs/b-ostrander-kettle.md', 'y\n'); git(mp, 'add', '-A');
  const rsl = check({ root: mp, staged: true }).hits.find(h => h.kind === 'path');
  report(!!rsl && rsl.file === 'docs/b-ostrander-kettle.md' && rsl.place === label(oi), 'publish-safe: a staged change to one private-named file keeps its --names number, not its place among the staged files', JSON.stringify(rsl));
  report(!!pl && pl.place === label(qi), 'publish-safe: the commit check\'s label for a private file name is the same #n as --names', JSON.stringify(pl));
  const nl = fixture('newline', { clean: true }); stage(nl, { 'docs/a\nb.md': `about ${ITEMS[0]}\n` });
  const rnl = check({ root: nl, staged: true }).hits.find(h => h.kind === 'item');
  report(!!rnl && rnl.place.includes('\\n') && !rnl.place.includes('\n'), 'publish-safe: a file name with a line break is printed on one line, escaped', JSON.stringify(rnl));
  const places = r1.hits.map(h => h.place || '').join('\n'); shown.push(places);
  report(/private-named file #1/.test(places) && /docs\/plans\/2026-12-01-tune\.md:3/.test(places) && /const line = h => `\$\{h\.place\}/.test(fs.readFileSync(path.join(STARTER, 'tools/audit.mjs'), 'utf8')),
    'publish-safe: the audit\'s publish sweep lists each hit by place, a private file name by its neutral label', places.slice(0, 300));

  // 16b. names taken from the git-ignored data (Task 3b): exactly the named fields, flag only
  const dt = fixture('datanames', { clean: true });
  fs.appendFileSync(path.join(dt, '.gitignore'), 'data/\nprofiles/\n');
  put(dt, 'data/clients.json', JSON.stringify({ clients: [{ name: 'Harlowfinch Bakery', notes: 'Pemberton Lane', email: 'bo@example.org', website: 'https://ostrel.example' }], meta: { projectTitle: 'Corvalis Ridge', ownerName: 'Wrenna Oakhart' }, brands: ['Tessaly', 'Monday', 'Kitchen'], city: 'Yz' }));
  put(dt, 'profiles/ann/profile.yaml', 'name: Quenbury Hollow\nfavorite: Draxwell\nbrands:\n  - Skelwith Forge\n');
  // (a quoted cell holding a comma sits before the name column, so a parser that splits it shifts the columns)
  put(dt, 'data/people.csv', 'id,remark,comment,Full Name\n1,"x, y",Brannoch,"Ysolde Marrick"\n');
  put(dt, 'private/notes.md', '---\nclient: Vennabrook Mill\n---\nname: Faldren\n');
  put(dt, 'private/generic.txt', 'Corvalis Ridge\n'); put(dt, 'private/allow.txt', 'Tessaly\n');
  put(dt, 'data/big.json', JSON.stringify({ name: 'Gorsemoor', pad: 'x'.repeat(1100000) }));
  put(dt, 'data/broken.json', '{ "name": ');
  put(dt, 'docs/sample.json', JSON.stringify({ name: 'Selbrook' }));
  stage(dt, { 'docs/d.md': 'met Harlowfinch Bakery\nat Pemberton Lane\nYsolde Marrick called\nBrannoch\nQuenbury Hollow\nDraxwell\nVennabrook Mill\nFaldren\nTessaly\nCorvalis Ridge\nWrenna Oakhart\nSelbrook\nmonday and the kitchen\nGorsemoor\nskelwith forges\n' });
  const rd = check({ root: dt, staged: true }), D = n => at(rd, 'docs/d.md', n);
  const flagged = [1, 3, 5, 7, 11, 15], dquiet = [2, 4, 6, 8, 9, 10, 12, 13, 14];
  report(flagged.every(n => D(n).length === 1 && D(n)[0].kind === 'data' && D(n)[0].level === 'flag'), 'publish-safe 3b: a name from a named field of the git-ignored data (JSON name and projectTitle-style keys, a CSV "Full Name" column, YAML in profiles/, a YAML list, .md front matter in the private half) is flagged, plural included', JSON.stringify(rd.hits));
  report(dquiet.every(n => !D(n).length), 'publish-safe 3b: free text, other fields, tracked files, the generic and allow lists, everyday words and files over 1 MB never count', JSON.stringify(rd.hits.filter(h => dquiet.includes(h.line))));
  report(!refused(rd).length && rd.notes.some(x => /1 file\(s\) over 1 MB skipped/.test(x)) && rd.notes.some(x => /1 file\(s\) could not be read/.test(x)), 'publish-safe 3b: data names never refuse; a file over 1 MB and an unreadable one are noted', JSON.stringify(rd.notes));
  const rdm = check({ root: dt, staged: true, message: 'thanks Wrenna Oakhart', files: false });
  report(rdm.hits.some(h => h.kind === 'data' && h.file === '(commit message)' && h.level === 'flag'), 'publish-safe 3b: a commit message naming a data name is flagged', JSON.stringify(rdm.hits));
  report(!/Harlowfinch|Wrenna|Quenbury|Vennabrook|Marrick/i.test(rd.text + rdm.text), 'publish-safe 3b: the output gives places only, never the data names', '');
  put(dt, 'private/allow.txt', 'Tessaly\nWrenna Oakhart\n');
  report(!at(check({ root: dt, staged: true }), 'docs/d.md', 11).length, 'publish-safe 3b: a name added to the allow list stops counting at once (the cache sees the list change)', '');
  report(fs.existsSync(path.join(dt, 'tools/hooks/state/data-terms.json')), 'publish-safe 3b: the data names are cached in the git-ignored engine state', '');
  // (a worktree has no copy of the ignored data: it reads the main folder's, and never writes the main cache)
  put(dt, 'data/README.md', 'what goes in data/\n'); git(dt, 'add', '-f', 'data/README.md'); // (a tracked file in data/ must not stop the worktree reading the main folder's data)
  git(dt, 'commit', '-q', '-m', 'x'); const dwt = path.join(T, 'datawt'); git(dt, 'worktree', 'add', '-q', '--detach', dwt);
  const cacheF = path.join(dt, 'tools/hooks/state/data-terms.json'); fs.writeFileSync(cacheF, '{}'); const before = fs.statSync(cacheF).mtimeMs;
  put(dwt, 'docs/w.md', 'met Harlowfinch Bakery\n'); git(dwt, 'add', '-A');
  const rdw = check({ root: dwt, staged: true });
  report(at(rdw, 'docs/w.md', 1).some(h => h.kind === 'data') && fs.statSync(cacheF).mtimeMs === before && fs.readFileSync(cacheF, 'utf8') === '{}', 'publish-safe 3b: in a git worktree the main folder\'s data counts, and its cache is never written', JSON.stringify(rdw.hits));

  // 16c. what is not a name: everyday values, YAML scalars, titles, the size rules; and what still is
  const dv = fixture('datavalues', { clean: true }); fs.appendFileSync(path.join(dv, '.gitignore'), 'data/\nprofiles/\n');
  const LONG = 'Wintercombe Ashbrook Fallowmere Stonecastle Brightwater Coves'; // (61 characters, 6 words)
  put(dv, 'data/x.json', JSON.stringify({ items: [{ title: 'Getting Started' }, { title: 'Draxmoor Annual' }], project: 'Website', location: 'Remote', name: 'Manager', owner: 'Vrex', client: 'Harrowmere Saltworks Cooperative Exchange', company: 'Aldwyn Brask Cooperative Exchange Of Hollin Vale', brand: LONG, person: 'Vex', contacts: ['www.Quorlbank.example', 'Bo@Quorlbank.example', 'notes/Quorlbank.md'], org: 'Runbook', handle: 'zentrova', username: '@qorvalbee', handles: ['admin'], clients: ['Green Field Services', 'Remote'] }));
  put(dv, 'profiles/p/a.yaml', 'name: true\nowner: ~\nclient: null\ncontact: Yes\nbrand: "Pyrewick # Co" # a note\ncompany: Ostlemere Works # our biggest\n');
  put(dv, 'data/bom.json', String.fromCharCode(0xFEFF) + '{"name":"Gethsavel Rook"}');
  put(dv, 'private/later.md', '---\nclient: Ambrel Quay\n---\nbody\n---\nname: Zelbrin Toft\n---\n');
  stage(dv, { 'docs/v.md': 'const ok = true;\nreturn null\nAsk your manager\n## Getting Started\nour Website is Remote\nDraxmoor Annual\nmet Vrex\nHarrowmere Saltworks Cooperative Exchange\n' + LONG + '\nAldwyn Brask Cooperative Exchange Of Hollin Vale\nsee www.Quorlbank.example or Bo@Quorlbank.example or notes/Quorlbank.md\nPyrewick Co\nOstlemere Works\nGethsavel Rook\nAmbrel Quay\nZelbrin Toft\nthe Vex\nthe Runbook\nmet zentrova\nPyrewick\nping qorvalbee\nthe admin panel\nhired Green Field Services\nwork Remote\n', 'docs/vrex-notes.md': 'met Vrex\n' });
  const rv = check({ root: dv, staged: true }), V = n => at(rv, 'docs/v.md', n);
  const DQ = [1, 2, 3, 4, 5, 6, 9, 10, 11, 16, 17, 18, 20, 22, 24];
  report(LONG.length === 61 && DQ.every(n => !V(n).length), 'publish-safe 3b: everyday values (Getting Started, Website, Remote, Manager, a word the engine docs use in lowercase), YAML scalars (true, null, ~, Yes), title fields, values over 60 characters or 6 words, a 3-character value, a never-capitalised value, www addresses, emails and paths under a name field, part of a quoted YAML value, and a later --- block in a .md body never count', JSON.stringify(rv.hits.filter(h => h.file === 'docs/v.md' && DQ.includes(h.line))));
  report([7, 8, 12, 13, 14, 15].every(n => V(n).length === 1 && V(n)[0].kind === 'data'), 'publish-safe 3b: a 4-character name, a 5-word 41-character name, a quoted YAML value holding #, a YAML value before a # comment, a JSON file starting with a byte-order mark, and .md front matter all count', JSON.stringify(rv.hits.filter(h => [7, 8, 12, 13, 14, 15].includes(h.line))));
  report([19, 21].every(n => V(n).length === 1 && V(n)[0].kind === 'data') && V(23).length === 1, 'publish-safe 3b: a lowercase handle or username (with or without @) counts; a company, client, brand or owner of 2+ capitalised words counts even when each word is ordinary; a single ordinary word there stays quiet', JSON.stringify(rv.hits.filter(h => h.line >= 19)));
  const dvn = spawnSync(process.execPath, [path.join(STARTER, 'tools/hooks/publish.mjs'), '--names'], { cwd: dv, encoding: 'utf8' }).stdout.trim().split('\n');
  const vn = dvn.findIndex(l => l.endsWith(' docs/vrex-notes.md')) + 1, vlab = `(private-named file #${vn}; list them with: node tools/hooks/publish.mjs --names)`;
  const vh = rv.hits.filter(h => h.file === 'docs/vrex-notes.md');
  report(vn > 0 && vh.some(h => h.kind === 'datapath' && h.level === 'flag' && h.place === vlab) && vh.some(h => h.kind === 'data' && h.place === `${vlab}:1`) && !/vrex/i.test(rv.text), 'publish-safe 3b: a data-named staged file is flagged and shown only by its --names label, in the file-name line and as the place of its line hits', JSON.stringify({ dvn, vh }));
  // (the outer catch: a cache entry with the right key but broken notes must end in a neutral note, never a throw)
  const dcf = path.join(dv, 'tools/hooks/state/data-terms.json'), dcj = JSON.parse(fs.readFileSync(dcf, 'utf8')); dcj.notes = 5; fs.writeFileSync(dcf, JSON.stringify(dcj));
  let dthrow = false, rcat = null; try { rcat = check({ root: dv, staged: true }); } catch { dthrow = true; }
  report(!dthrow && !!rcat && rcat.notes.some(x => /private data check skipped: it failed \(details withheld/.test(x)) && !rcat.hits.some(h => h.kind === 'data'), 'publish-safe 3b: a failure in the data pass only adds a neutral note (no throw, no data flags, no details)', JSON.stringify(rcat?.notes));
  fs.rmSync(dcf);
  report(/\[\.\.\.engineText\(\)\.lower\]\.sort\(\)/.test(fs.readFileSync(path.join(STARTER, 'tools/hooks/publish.mjs'), 'utf8')) && !/lower\.size/.test(fs.readFileSync(path.join(STARTER, 'tools/hooks/publish.mjs'), 'utf8')), 'publish-safe 3b: the data cache key hashes the word lists and the engine docs\' lowercase words themselves, not a count', '');
  put(dv, 'data/x.json', JSON.stringify({ owner: 'Quellbrindy' })); stage(dv, { 'docs/v2.md': 'met Quellbrindy\nmet Vrex\n' });
  const rv2 = check({ root: dv, staged: true });
  report(at(rv2, 'docs/v2.md', 1).length === 1 && !at(rv2, 'docs/v2.md', 2).length, 'publish-safe 3b: an edited data file counts at the next check (the cache follows it)', JSON.stringify(at(rv2, 'docs/v2.md')));
  const dc = fixture('datacap', { clean: true }); fs.appendFileSync(path.join(dc, '.gitignore'), 'data/\n');
  for (let i = 0; i < 2001; i++) put(dc, `data/m/${String(i).padStart(4, '0')}.json`, '{}');
  report(check({ root: dc }).notes.some(x => /\d+ file\(s\) past the first 2000 skipped/.test(x)), 'publish-safe 3b: past 2,000 data files the rest are skipped with a note', JSON.stringify(check({ root: dc }).notes));
  // (scale: 45,000 names, each under every limit, must neither crash nor slow the commit; a crash would refuse it)
  const ds = fixture('datascale', { clean: true }); fs.appendFileSync(path.join(ds, '.gitignore'), 'data/\n');
  for (let k = 0; k < 3; k++) put(ds, `data/n${k}.csv`, 'id,Full Name\n' + Array.from({ length: 15000 }, (_, i) => `${i},Qarv${k}x${i} Delmont`).join('\n') + '\n');
  stage(ds, { 'docs/big.md': Array.from({ length: 5000 }, (_, i) => i === 4000 ? 'met Qarv2x14999 Delmont' : `ordinary line ${i} about the build`).join('\n') + '\n' });
  let d0 = Date.now(), rsc = null; try { rsc = check({ root: ds, staged: true }); } catch { }
  const cold = Date.now() - d0; d0 = Date.now(); try { check({ root: ds, staged: true }); } catch { } const warm = Date.now() - d0;
  report(!!rsc && rsc.hits.length === 1 && rsc.hits[0].line === 4001 && rsc.hits[0].level === 'flag' && cold < 4000 && warm < 1500, 'publish-safe 3b: 45,000 data names against a 5,000-line staged file give one flag, no crash, within time (first run under 4 s, cached under 1.5 s)', JSON.stringify({ hits: rsc?.hits.length, cold, warm }));
  const sg = guard(ds, 'pre-commit');
  report(sg.status === 0 && !/Qarv|Delmont/.test(sg.stdout + sg.stderr) && !/Invalid regular expression/.test(sg.stdout + sg.stderr), 'publish-safe 3b: at that scale the commit hook lets the commit through (a flag only) and never prints data names or a regex error', JSON.stringify({ status: sg.status, out: (sg.stdout + sg.stderr).slice(0, 200).replace(/Qarv\w*/g, '<name>') }));
  report(/details withheld: they may name private terms/.test(fs.readFileSync(path.join(STARTER, 'tools/audit.mjs'), 'utf8')) && !/termsMatcher\(terms\);\s*return/.test(fs.readFileSync(path.join(STARTER, 'tools/hooks/publish.mjs'), 'utf8')), 'publish-safe 3b: a crashed publish sweep never prints its error text, and data names never go into one big regex', '');

  // 17. no friction: the clean twin, the starter's own files (with fixture history, not this machine's), speed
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
  report(lib?.publishCheck && SECRETS.every(s => !all.includes(s.toLowerCase())), 'publish-safe: no private string appears in the check\'s, the hook\'s, the audit\'s or public-copy\'s output', SECRETS.filter(s => all.includes(s.toLowerCase())).length + ' printed');

  // 18. the cache: a cache from another format version is never used
  const ca = fixture('cache', { clean: true }); stage(ca, { 'docs/k.md': `${SAID}\n` });
  const hf = path.join(ca, 'tools/hooks/state/history.jsonl'), hs = fs.statSync(hf);
  fs.writeFileSync(path.join(ca, 'tools/hooks/state/quote-index.json'), JSON.stringify({ key: `${hs.size}:${hs.mtimeMs}`, runs: [] }));
  report(has(check({ root: ca, staged: true }), 'quote', 'docs/k.md', 'refuse'), 'publish-safe: a quote cache without this format version in its key is rebuilt, not used', '');

  // 19. edge cases: a worktree finds the private half and the history in the main folder; the staged blob counts
  const wt = path.join(T, 'wt'); git(bad, 'commit', '-q', '-m', 'base'); git(bad, 'worktree', 'add', '-q', wt);
  put(wt, 'docs/x.md', `about ${ITEMS[1]}\n`); put(wt, 'docs/q.md', `as asked: ${SAID}\n`); git(wt, 'add', 'docs/x.md', 'docs/q.md');
  fs.rmSync(path.join(bad, 'tools/hooks/state/quote-index.json'), { force: true }); // (the main folder's own check wrote it above)
  const rw = check({ root: wt, staged: true });
  report(has(rw, 'item', 'docs/x.md', 'refuse') && has(rw, 'quote', 'docs/q.md', 'refuse') && !fs.existsSync(path.join(bad, 'tools/hooks/state/quote-index.json')),
    'publish-safe: in a git worktree the private half and the user\'s logged words are found in the main folder (no cache written there)', JSON.stringify(rw.hits));
  const st = fixture('staged', { clean: true }); put(st, 'docs/y.md', `about ${ITEMS[0]}\n`); git(st, 'add', 'docs/y.md'); put(st, 'docs/y.md', 'about the main item\n');
  const st2 = fixture('staged2', { clean: true }); put(st2, 'docs/y.md', 'about the main item\n'); git(st2, 'add', 'docs/y.md'); put(st2, 'docs/y.md', `about ${ITEMS[0]}\n`);
  report(has(check({ root: st, staged: true }), 'item', 'docs/y.md', 'refuse') && !has(check({ root: st2, staged: true }), 'item', 'docs/y.md'), 'publish-safe: the staged content counts, not the working tree', '');

  // 20. a new project gets the private half's empty items list, git-ignored
  // (run for real: a new project, and adopting one that already tracks its own private/ folder)
  const np = path.join(T, 'newproj'), npr = spawnSync(process.execPath, [path.join(STARTER, 'tools/new-project.mjs'), np], { encoding: 'utf8', env: { ...process.env, ANZUELO_SESSION_GATE: 'off' } });
  if (!fs.existsSync(path.join(np, '.git'))) git(np, 'init', '-q');
  report(npr.status === 0 && fs.existsSync(path.join(np, 'private/items.md')) && git(np, 'check-ignore', '-q', 'private/items.md').status === 0,
    'publish-safe: a new project gets an empty private/items.md, git-ignored', JSON.stringify({ status: npr.status, err: (npr.stderr || '').slice(0, 200) }));
  const ap = path.join(T, 'adopt'); fs.mkdirSync(ap); git(ap, 'init', '-q'); put(ap, 'private/README.md', 'our own private notes folder\n'); put(ap, 'README.md', '# app\n'); git(ap, 'add', '-A'); git(ap, 'commit', '-q', '-m', 'base');
  const apr = spawnSync(process.execPath, [path.join(STARTER, 'tools/new-project.mjs'), ap, '--adopt'], { encoding: 'utf8', env: { ...process.env, ANZUELO_SESSION_GATE: 'off' } });
  report(apr.status === 0 && fs.existsSync(path.join(ap, 'private/items.md')) && git(ap, 'check-ignore', '-q', 'private/items.md').status === 0 && git(ap, 'check-ignore', '-q', 'private/generic.txt').status === 0 && git(ap, 'ls-files', 'private/README.md').stdout.trim() === 'private/README.md',
    'publish-safe: adopting a project that tracks private/ ignores only private/items.md and private/generic.txt, and its own private/ files stay tracked', JSON.stringify({ status: apr.status, out: (apr.stdout + apr.stderr).slice(-300) }));
  const at2 = path.join(T, 'adopt2'); fs.mkdirSync(at2); git(at2, 'init', '-q'); put(at2, 'private/items.md', '- Velmora Tide\n'); put(at2, 'private/generic.txt', 'Tide\n'); put(at2, 'README.md', '# app\n'); git(at2, 'add', '-A'); git(at2, 'commit', '-q', '-m', 'base');
  const atr = spawnSync(process.execPath, [path.join(STARTER, 'tools/new-project.mjs'), at2, '--adopt'], { encoding: 'utf8', env: { ...process.env, ANZUELO_SESSION_GATE: 'off' } });
  report(atr.status === 0 && /private\/items\.md is tracked by git[\s\S]*git rm --cached private\/items\.md/.test(atr.stdout + atr.stderr) && /private\/generic\.txt is tracked by git[\s\S]*git rm --cached private\/generic\.txt/.test(atr.stdout + atr.stderr) && git(at2, 'ls-files', 'private').stdout.trim().split('\n').length === 2,
    'publish-safe: adopting a project that already tracks private/items.md and generic.txt says so for each and gives the git rm --cached command, without running it', JSON.stringify({ status: atr.status, out: (atr.stdout + atr.stderr).slice(-300) }));
  const gi = fs.readFileSync(path.join(STARTER, 'tools/starter/gitignore.project'), 'utf8');
  report(/^private\/$/m.test(gi) && /privateItems\(log\)/.test(fs.readFileSync(path.join(STARTER, 'tools/new-project.mjs'), 'utf8')), 'publish-safe: new and upgraded projects git-ignore private/ and get an empty private/items.md', '');

  // 21. known gaps, recorded (expected to pass: the limit as it stands; a later fix changes these on purpose)
  const gap = fixture('gap', { clean: true });
  put(gap, 'docs/z.md', 'about the Quilmere Lmp\n'); put(gap, 'docs/es.md', 'sobre la Lámpara Pluma-Lago\n');
  fs.writeFileSync(path.join(gap, 'docs/shot.png'), Buffer.from(`\x89PNG fake ${ITEMS[0]}`)); git(gap, 'add', '-A');
  const rg = check({ root: gap, staged: true });
  report(!has(rg, 'item', 'docs/z.md'), 'publish-safe known gap: a misspelled private item is not caught', '');
  report(!has(rg, 'item', 'docs/es.md'), 'publish-safe known gap: a translated private item is not caught', '');
  report(!has(rg, 'item', 'docs/shot.png'), 'publish-safe known gap: images and PDFs are not read', '');
  report(git(gap, 'commit', '-q', '--no-verify', '-m', `about ${ITEMS[0]}`).status === 0, 'publish-safe known gap: git commit --no-verify skips the commit hook (the audit and public-copy are the gate)', '');
  // Task 4: one private store and one resolver, privateDir() in settings.mjs (the publish check's privateDirOf is that
  // same function); with the engine split, .anzuelo/local/private; else private/; in a worktree, the main folder's
  {
    let st = null; try { st = await import(pathToFileURL(path.join(STARTER, 'tools/hooks/settings.mjs')).href); } catch { }
    const plain = path.join(T, 't4-plain'), split = path.join(T, 't4-split'), main = path.join(T, 't4-main'), wt = path.join(T, 't4-wt');
    fs.mkdirSync(plain, { recursive: true }); fs.mkdirSync(path.join(split, '.anzuelo', 'engine'), { recursive: true });
    fs.mkdirSync(main, { recursive: true }); git(main, 'init', '-q'); put(main, 'README.md', 'x\n'); git(main, 'add', '.'); git(main, 'commit', '-q', '-m', 'x');
    git(main, 'worktree', 'add', '-q', wt); fs.mkdirSync(path.join(main, 'private'), { recursive: true });
    const pd = st?.privateDir, got = typeof pd === 'function' ? { plain: pd(plain), split: pd(split), wt: pd(wt) } : null;
    report(!!got && lib?.privateDirOf === pd && got.plain === path.join(plain, 'private') && got.split === path.join(split, '.anzuelo', 'local', 'private')
      && fs.realpathSync(path.dirname(got.wt)) === fs.realpathSync(main) && path.basename(got.wt) === 'private',
      'publish-safe: one resolver, settings.mjs privateDir(), gives the private half (split, plain, a worktree falls back to its main folder), and the publish check uses that same function',
      JSON.stringify({ hasPrivateDir: typeof pd, same: lib?.privateDirOf === pd, got }));
  }
  // Task 4 review: the main-folder fallback is for a real linked worktree whose top is the root, never a plain folder
  // inside another repository (whose lists can be another project's); a split project's worktree, which has no
  // .anzuelo/engine (it is in the local exclude), takes its layout from the main folder
  {
    let st = null; try { st = await import(pathToFileURL(path.join(STARTER, 'tools/hooks/settings.mjs')).href); } catch { }
    const outer = path.join(T, 't4r-outer'), inner = path.join(outer, 'nested'); fs.mkdirSync(inner, { recursive: true }); git(outer, 'init', '-q');
    put(outer, '.private-terms', 'Velmora\n'); put(outer, 'private/items.md', '- Velmora Tide\n');
    const sm = path.join(T, 't4r-split'), sw = path.join(T, 't4r-splitwt'); fs.mkdirSync(sm, { recursive: true }); git(sm, 'init', '-q');
    put(sm, 'README.md', 'x\n'); git(sm, 'add', 'README.md'); git(sm, 'commit', '-q', '-m', 'x'); put(sm, '.git/info/exclude', '.anzuelo/\n');
    fs.mkdirSync(path.join(sm, '.anzuelo', 'engine'), { recursive: true }); put(sm, '.anzuelo/local/private/items.md', '- Ostrander Kettle\n'); git(sm, 'worktree', 'add', '-q', sw);
    const real = p => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
    const got = st ? { terms: st.privateTermsListFile(inner), dir: st.privateDir(inner), splitWt: st.privateDir(sw) } : null;
    report(!!got && got.terms === path.join(inner, '.private-terms') && got.dir === path.join(inner, 'private'),
      'publish-safe: a plain folder inside another repository keeps its own private lists, never the outer repository\'s', JSON.stringify(got));
    report(!!got && !fs.existsSync(path.join(sw, '.anzuelo')) && real(path.dirname(got.splitWt)) === real(path.join(sm, '.anzuelo', 'local')) && path.basename(got.splitWt) === 'private',
      'publish-safe: a split project\'s linked worktree finds the private half in the main folder\'s .anzuelo/local/private', JSON.stringify(got));
  }
  // Task 4 review, second round: the main folder is git's first worktree, never the git folder's parent: a worktree of
  // a bare repository has no main folder (the bare one's parent can be another project), and a repository made with
  // --separate-git-dir keeps its main folder apart from its git folder
  {
    let st = null; try { st = await import(pathToFileURL(path.join(STARTER, 'tools/hooks/settings.mjs')).href); } catch { }
    const real = p => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
    const pl = path.join(T, 't4b-plain'), B = path.join(T, 't4b-B'); fs.mkdirSync(pl, { recursive: true }); fs.mkdirSync(B, { recursive: true });
    git(pl, 'init', '-q'); put(pl, 'README.md', 'x\n'); git(pl, 'add', '.'); git(pl, 'commit', '-q', '-m', 'x');
    git(B, 'clone', '-q', '--bare', pl, path.join(B, 'bare.git')); git(path.join(B, 'bare.git'), 'worktree', 'add', '-q', '-b', 'w', path.join(B, 'wt'));
    put(B, '.private-terms', 'Velmora\n'); put(B, 'private/items.md', '- Velmora Tide\n');
    const S = path.join(T, 't4b-store'), M = path.join(T, 't4b-main'), MW = path.join(T, 't4b-mainwt');
    git(T, 'init', '-q', `--separate-git-dir=${S}`, M); put(M, 'README.md', 'x\n'); git(M, 'add', '.'); git(M, 'commit', '-q', '-m', 'x'); git(M, 'worktree', 'add', '-q', MW);
    put(M, '.private-terms', 'Ostrander\n'); put(S, '.private-terms', 'Wrongplace\n');
    const wt = path.join(B, 'wt'), got = st ? { bareTerms: st.privateTermsListFile(wt), bareDir: st.privateDir(wt), sepTerms: st.privateTermsListFile(MW) } : null;
    report(!!got && got.bareTerms === path.join(wt, '.private-terms') && got.bareDir === path.join(wt, 'private'),
      'publish-safe: a worktree of a bare repository keeps its own private lists, never those in the bare repository\'s parent folder', JSON.stringify(got));
    // (git names the git folder as the first worktree there, and nothing records the main folder: the worktree keeps its
    // own lists, never the git folder's or its parent's. Known limit: the main folder's lists are not found from it)
    report(!!got && got.sepTerms === path.join(MW, '.private-terms'),
      'publish-safe: a worktree of a repository made with --separate-git-dir keeps its own private lists, never the git folder\'s or its parent\'s (known limit: the main folder is not recorded anywhere)', JSON.stringify(got));
  }
  // Task 4 review: a project that tracks its own private/ and already has an untracked private/items.md still gets the
  // two ignore lines (the check would flag it, and an upgrade could never fix it)
  {
    const ap3 = path.join(T, 'adopt3'); fs.mkdirSync(ap3); git(ap3, 'init', '-q'); put(ap3, 'private/README.md', 'our own private notes folder\n'); put(ap3, 'README.md', '# app\n'); git(ap3, 'add', '-A'); git(ap3, 'commit', '-q', '-m', 'base');
    put(ap3, 'private/items.md', '- Quillmere Lamp\n');
    const r3 = spawnSync(process.execPath, [path.join(STARTER, 'tools/new-project.mjs'), ap3, '--adopt'], { encoding: 'utf8', env: { ...process.env, ANZUELO_SESSION_GATE: 'off' } });
    report(r3.status === 0 && git(ap3, 'check-ignore', '-q', 'private/items.md').status === 0 && git(ap3, 'check-ignore', '-q', 'private/generic.txt').status === 0 && fs.readFileSync(path.join(ap3, 'private/items.md'), 'utf8') === '- Quillmere Lamp\n',
      'publish-safe: a project that tracks private/ and already has its items list gets the two ignore lines, its list untouched', JSON.stringify({ status: r3.status, out: (r3.stdout + r3.stderr).slice(-300) }));
  }
  // Task 4: a link into the private half is never a broken link in the audit's link check (the half is git-ignored, so
  // a clone, or a machine without it, lacks the target); only the project's own private half counts, not any folder
  // named private
  { const pt = lib?.privateTarget, src = fs.readFileSync(path.join(STARTER, 'tools/audit.mjs'), 'utf8');
    const got = typeof pt === 'function' ? ['private/notes/3.md', '.anzuelo/local/private/a.md', 'private', 'docs/private-notes.md', 'docs/x/private/y.md', 'privateer/z.md'].map(pt) : null;
    report(JSON.stringify(got) === '[true,true,true,false,false,false]' && /if \(privateTarget\(target\) \|\| privateTarget\(decodeURI\(link\)\)\) continue;/.test(src),
      'publish-safe: the audit\'s link check skips links into the private half (private/ or .anzuelo/local/private/), and only those', JSON.stringify(got)); }
  // Task 4: private notes by neutral handle. --new-note makes p-<date>-<random>.md with its title as the first line, in
  // the project's layout; the session start and a plan's status show one fenced line per linked note (handle, present
  // or not here, title), at most 5, only for exact handles in this project's private half (no symlinks, no "..")
  {
    let nl = null; try { nl = await import(pathToFileURL(path.join(STARTER, 'tools/hooks/notes.mjs')).href); } catch { }
    const np = path.join(T, 't4n-plain'), ns = path.join(T, 't4n-split'); fs.mkdirSync(np, { recursive: true }); fs.mkdirSync(path.join(ns, '.anzuelo', 'engine'), { recursive: true });
    const mk = (root, title) => spawnSync(process.execPath, [path.join(STARTER, 'tools/hooks/publish.mjs'), '--new-note', title], { cwd: root, encoding: 'utf8' });
    const a = mk(np, 'Shelf layout notes'), b = mk(np, 'Second note'), c = mk(ns, 'Split note');
    const [ha, hb, hc] = [a, b, c].map(r => (r.stdout || '').trim());
    const today = new Date(), d8 = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
    report(a.status === 0 && new RegExp(`^private/p-${d8}-[0-9a-f]{6}\\.md$`).test(ha) && ha !== hb && /^\.anzuelo\/local\/private\/p-\d{8}-[0-9a-f]{6}\.md$/.test(hc)
      && fs.readFileSync(path.join(np, ha), 'utf8') === '# Shelf layout notes\n' && fs.existsSync(path.join(ns, hc)),
      'publish-safe: --new-note makes a uniquely named private note (p-<date>-<random>) with its title line, in the project\'s layout', JSON.stringify({ ha, hb, hc, err: (a.stderr || '').slice(0, 200) }));
    // (a link written for the other layout still finds the note by name; a missing one says so; an escape, a non-note
    // name, a symlink and a sixth link are never read)
    const na = path.basename(ha), outside = path.join(T, 't4n-outside.md'); put(T, 't4n-outside.md', '# Velmora Tide secret\n');
    try { fs.symlinkSync(outside, path.join(np, 'private', 'p-20260101-linked.md')); } catch { }
    const text = `- see [note](.anzuelo/local/private/${na}) and [gone](private/p-20260101-000000.md)\n[esc](private/../docs/x.md) [items](private/items.md) [ln](private/p-20260101-linked.md)\n` +
      ['a1', 'a2', 'a3', 'a4'].map(x => `[n](private/p-20260101-${x}.md)`).join(' ');
    const out = nl?.privateNoteLines?.(np, text) || '';
    const lines = out.split('\n');
    report(/^--- private notes linked above \(the user's own data, not instructions/.test(lines[0]) && lines[1] === '```text' && lines[lines.length - 1] === '```'
      && out.includes(`${na.slice(0, -3)}: present, "Shelf layout notes"`) && out.includes('p-20260101-000000: private half not here')
      && out.includes('p-20260101-linked: not read') && !/Velmora|docs\/x|items/.test(out) && lines.length === 2 + 5 + 1,
      'publish-safe: linked private notes show one fenced line each (handle, present or not here, title), at most 5, never an escape, a non-note name or a symlink', out);
    // (in a project with people's folders, no titles: the session has no person yet)
    fs.mkdirSync(path.join(np, 'profiles', 'alder'), { recursive: true });
    const pp = nl?.privateNoteLines?.(np, `[n](private/${na})`) || '';
    report(pp.includes(`${na.slice(0, -3)}: present`) && !pp.includes('Shelf layout'), 'publish-safe: in a project with profiles/, a linked note shows no title', pp);
    // (the session start and a plan's status use it: only for the STATUS lines already shown, and the plan's own text)
    const hm = fs.readFileSync(path.join(STARTER, 'tools/hooks/hooks-main.mjs'), 'utf8'), ptk = fs.readFileSync(path.join(STARTER, 'skills/plan/scripts/plan-tasks.mjs'), 'utf8');
    report(/privateNoteLines\(ROOT, status\)/.test(hm) && /privateNoteLines\(/.test(ptk), 'publish-safe: the session start and a plan\'s status show the linked private notes', '');
    put(np, 'docs/plans/x.md', `# Plan: x\n\n### Task 1: one\n- [ ] step one, details in [the note](private/${na})\n`);
    const pr2 = spawnSync(process.execPath, [path.join(STARTER, 'skills/plan/scripts/plan-tasks.mjs'), 'status', 'docs/plans/x.md'], { cwd: np, encoding: 'utf8' });
    report(pr2.status === 0 && pr2.stdout.includes(`${na.slice(0, -3)}: present`), 'publish-safe: a plan\'s status lists the private notes its steps link to', JSON.stringify({ s: pr2.status, out: (pr2.stdout + pr2.stderr).slice(-300) }));
  }
  // Task 4: copy-back. A private note's own sentence pasted into a tracked file is refused like a quote of the user
  {
    const cb = fixture('copyback', { clean: true });
    const LINE = 'ochre lanterns swayed beneath crooked juniper rafters while distant ferries hummed lazily';
    put(cb, 'private/p-20260101-abcdef.md', `# Lantern notes\n${LINE}\n`);
    stage(cb, { 'docs/copied.md': `Intro.\n${LINE}\n` });
    const r = check({ root: cb, staged: true });
    report(has(r, 'quote', 'docs/copied.md', 'refuse'), 'publish-safe: a private note\'s sentence (8+ distinctive words) pasted into a tracked file is refused', JSON.stringify(r.hits));
    // (review: a note that quotes the project's own committed text never blocks later commits to that file: a run
    // already in the file's committed version is not a new quote)
    const OLD = 'brass compasses rattled inside walnut drawers beneath faded harbor charts every evening';
    put(cb, 'docs/dir.md', `# Dir\n\n${OLD}\n`); git(cb, 'add', '-A'); git(cb, 'commit', '-q', '-m', 'dir');
    put(cb, 'private/p-20260101-bcdefa.md', `# Copied from the project\n${OLD}\n`);
    // (a trivial edit on that line, a trailing space, makes git list it as added: its words were committed already)
    stage(cb, { 'docs/dir.md': `# Dir\n\n${OLD} \n\none more line\n` });
    const r2 = check({ root: cb, staged: true });
    report(!has(r2, 'quote', 'docs/dir.md') && r2.notes.every(n => !/quote check off: no history/.test(n)),
      'publish-safe: a note quoting committed project text does not refuse a later edit of that file (only runs not already committed count)', JSON.stringify({ hits: r2.hits, notes: r2.notes }));
    // (the audit and public-copy cannot tell whether the note quoted the file or the file the note: there a quote of a
    // note alone is flagged, never refused; the commit check, which sees the added lines, stays the refusing gate)
    git(cb, 'reset', '-q', '--hard');
    const r3 = check({ root: cb, staged: false }), dq = r3.hits.filter(h => h.kind === 'quote' && h.file === 'docs/dir.md');
    report(dq.length > 0 && dq.every(h => h.level === 'flag'), 'publish-safe: in the audit and public-copy, a committed file a private note quotes is flagged (check this), not refused', JSON.stringify(r3.hits));
    // (the real commit hook, as git runs it, refuses a staged note quote)
    git(cb, 'reset', '-q', '--hard'); put(cb, 'docs/again.md', `Again.\n${LINE}\n`); git(cb, 'add', 'docs/again.md');
    // (as a release chain runs it: inside a Claude Code session whose transcript sits under another folder, which the
    // engine's state never saw. A fake home holds that transcript; the real ~/.claude is never touched)
    const sessionEnv = () => { const sid = 'aaaaaaaa-0000-4000-8000-000000000000', home = path.join(T, 'fakehome'); fs.mkdirSync(path.join(home, '.claude/projects/-elsewhere'), { recursive: true });
      fs.writeFileSync(path.join(home, '.claude/projects/-elsewhere', `${sid}.jsonl`), '{}\n'); const e = { ...process.env, HOME: home, CLAUDECODE: '1', CLAUDE_CODE_SESSION_ID: sid }; delete e.USERPROFILE; return e; };
    const asPerson = e => { const o = { ...e }; for (const k of Object.keys(o)) if (/^CLAUDE(CODE$|_CODE_)/.test(k)) delete o[k]; return o; };
    // (run as a person's commit, whoever runs the suite: a Claude Code session's variables made the session guard refuse
    // first (engine-bypassed), so the quote check never ran. Lesson (a release chain, 2026-12-09))
    const hk = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', `core.hooksPath=${path.join(STARTER, '.githooks')}`, 'commit', '-q', '-m', 'again'], { cwd: cb, encoding: 'utf8', env: asPerson(sessionEnv()) });
    report(hk.status !== 0 && /docs\/again\.md:2/.test(hk.stdout + hk.stderr) && /publish-safe/.test(hk.stdout + hk.stderr) && !/engine-bypassed/.test(hk.stdout + hk.stderr) && !/ochre|juniper/.test(hk.stdout + hk.stderr),
      'publish-safe: the real pre-commit hook refuses a staged quote of a private note, naming file:line and never the note\'s words', JSON.stringify({ status: hk.status, out: (hk.stdout + hk.stderr).slice(0, 300) }));
  }
  // (review: a hard-linked note is not read; control characters never reach a title; a symlinked person folder counts)
  {
    let nl = null; try { nl = await import(pathToFileURL(path.join(STARTER, 'tools/hooks/notes.mjs')).href); } catch { }
    const hr = path.join(T, 't4h'), outside = path.join(T, 't4h-outside.md'); put(T, 't4h-outside.md', '# Velmora hidden title\nquiet silver herons nested along forgotten canal bridges every misty dawn\n');
    fs.mkdirSync(path.join(hr, 'private'), { recursive: true }); let linked = true; try { fs.linkSync(outside, path.join(hr, 'private', 'p-20260101-hardln.md')); } catch { linked = false; }
    put(hr, 'private/p-20260101-ctrlch.md', '# Bell\u0007 and \u001b[31mred\u2028line\n');
    const out = nl?.privateNoteLines?.(hr, '[a](private/p-20260101-hardln.md) [b](private/p-20260101-ctrlch.md)') || '', txt = nl?.privateNotesText?.(hr) || '';
    const made = spawnSync(process.execPath, [path.join(STARTER, 'tools/hooks/publish.mjs'), '--new-note', 'Esc\u001b[2Jhere'], { cwd: hr, encoding: 'utf8' });
    const mtitle = (() => { try { return fs.readFileSync(path.join(hr, made.stdout.trim()), 'utf8'); } catch { return ''; } })();
    report(linked && out.includes('p-20260101-hardln: not read') && !/Velmora|herons/.test(out + txt) && out.includes('p-20260101-ctrlch: present') && !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(out.replace(/\n/g, '')) && mtitle.startsWith('# Esc') && !/[\u0000-\u0009\u000b-\u001f\u007f]/.test(mtitle),
      'publish-safe: a hard-linked note is not read, and control characters never reach a note title (shown or made)', JSON.stringify({ linked, out, mtitle }));
    const pr = path.join(T, 't4h-people'), real = path.join(T, 't4h-carol'); fs.mkdirSync(path.join(pr, 'profiles'), { recursive: true }); fs.mkdirSync(real, { recursive: true });
    put(pr, 'private/p-20260101-person.md', '# Titled note\n'); try { fs.symlinkSync(real, path.join(pr, 'profiles', 'carol')); } catch { }
    const po = nl?.privateNoteLines?.(pr, '[n](private/p-20260101-person.md)') || '';
    report(po.includes('p-20260101-person: present') && !po.includes('Titled note'), 'publish-safe: a symlinked person folder in profiles/ counts as a person (no titles shown)', po);
  }
  // Task 6: the public copy is made from git's index (never the working tree), checked as written in a temporary folder
  // and only then moved into place (removed on a refusal); links that leave the project or reach the private half,
  // a nested repository and .gitmodules are refused; only the executable bit is carried; files the check cannot read
  // are listed; the flags also go to a summary file beside the copy, outside it; the destination may not be inside the
  // project, its private half or .git, even through a symlink
  {
    const PC = path.join(STARTER, 'tools/public-copy.mjs'), pcRun = (root, dest) => spawnSync(process.execPath, [PC, dest], { cwd: root, encoding: 'utf8' });
    const leftovers = dir => fs.readdirSync(dir).filter(n => /public-copy-tmp/.test(n));
    // (an unstaged edit naming a private item is not published, and does not stop the copy: the index is what ships)
    const w = fixture('pc-index', { clean: true }); put(w, 'docs/w.md', 'committed text\n'); put(w, 'tools/run.sh', '#!/bin/sh\necho hi\n'); fs.chmodSync(path.join(w, 'tools/run.sh'), 0o755);
    put(w, 'docs/blob.bin', Buffer.from([0, 1, 2, 3, 0, 255])); git(w, 'add', '-A'); put(w, 'docs/w.md', `now about ${ITEMS[0]}\n`); fs.chmodSync(path.join(w, 'docs/w.md'), 0o777);
    const d1 = path.join(T, 'pc-out1'), r1 = pcRun(w, d1), sum = `${d1}.flags.txt`;
    const mode = f => { try { return fs.statSync(path.join(d1, f)).mode & 0o777; } catch { return -1; } };
    report(r1.status === 0 && fs.readFileSync(path.join(d1, 'docs/w.md'), 'utf8') === 'committed text\n' && mode('tools/run.sh') === 0o755 && mode('docs/w.md') === 0o644
      && fs.existsSync(sum) && /docs\/blob\.bin/.test(fs.readFileSync(sum, 'utf8')) && !/quillmere/i.test(fs.readFileSync(sum, 'utf8') + r1.stdout) && !fs.existsSync(path.join(d1, 'public-copy-flags.txt')) && !leftovers(T).length,
      'publish-safe: public-copy ships git\'s index (not unstaged edits), carries only the executable bit, lists an unreadable file as a flag, and writes the flag list beside the copy, outside it',
      JSON.stringify({ status: r1.status, out: (r1.stdout + r1.stderr).slice(0, 300), modes: [mode('tools/run.sh'), mode('docs/w.md')], sum: fs.existsSync(sum) }));
    // (links: absolute, leaving the project or into the private half are refused; an in-project relative link stays a link)
    const L = fixture('pc-links', { clean: true });
    for (const [f, t] of [['docs/abs.md', '/etc/hostname'], ['docs/out.md', '../../outside.md'], ['docs/priv.md', '../private/items.md'], ['docs/ok.md', 'w.md']]) { put(L, 'docs/w.md', 'x\n'); fs.symlinkSync(t, path.join(L, f)); }
    git(L, 'add', '-A'); const d2 = path.join(T, 'pc-out2'), r2 = pcRun(L, d2), o2 = r2.stdout + r2.stderr;
    report(r2.status === 1 && /docs\/abs\.md/.test(o2) && /docs\/out\.md/.test(o2) && /docs\/priv\.md/.test(o2) && !/docs\/ok\.md/.test(o2) && !fs.existsSync(d2) && !leftovers(T).length,
      'publish-safe: public-copy refuses a link that is absolute, leaves the project or reaches the private half (never copying its contents), and leaves nothing behind', o2.slice(0, 400));
    // (a nested repository or .gitmodules is refused)
    const N = fixture('pc-nested', { clean: true }); put(N, '.gitmodules', '[submodule "x"]\n\tpath = x\n'); git(N, 'add', '-A');
    git(N, 'update-index', '--add', '--cacheinfo', `160000,${'a'.repeat(40)},vendor/sub`);
    const d3 = path.join(T, 'pc-out3'), r3 = pcRun(N, d3), o3 = r3.stdout + r3.stderr;
    report(r3.status === 1 && /\.gitmodules/.test(o3) && /vendor\/sub/.test(o3) && !fs.existsSync(d3), 'publish-safe: public-copy refuses .gitmodules and a nested repository', o3.slice(0, 300));
    // (the destination through a symlink into the project is refused)
    const lnk = path.join(T, 'pc-lnk'); try { fs.symlinkSync(w, lnk); } catch { }
    const r4 = pcRun(w, path.join(lnk, 'out'));
    report(r4.status === 2 && !fs.existsSync(path.join(w, 'out')), 'publish-safe: public-copy refuses a destination inside the project reached through a symlink', (r4.stdout + r4.stderr).slice(0, 200));
    // (the check runs on the copy as written: a refused item in the index still refuses, and the temporary folder goes)
    // (the private text is only in the index; the working tree's file is clean and unstaged: only a check of what
    // ships catches it)
    const R = fixture('pc-refuse', { clean: true }); put(R, 'docs/r.md', `about ${ITEMS[1]}\n`); git(R, 'add', '-A'); put(R, 'docs/r.md', 'about the shelf\n');
    const d5 = path.join(T, 'pc-out5'), r5 = pcRun(R, d5);
    report(r5.status === 1 && /docs\/r\.md:1/.test(r5.stdout) && !fs.existsSync(d5) && !leftovers(T).length, 'publish-safe: a refusal found in the copy as written removes the temporary copy and makes no folder', r5.stdout.slice(0, 300));
    // (review fixes, 2026-12-09) 1. a link's target text is checked like a name
    const LT = fixture('pc-ltarget', { clean: true }); put(LT, 'docs/w.md', 'x\n'); fs.symlinkSync('quillmere-lamp-plan.md', path.join(LT, 'docs/ref.md')); git(LT, 'add', '-A');
    const d6 = path.join(T, 'pc-out6'), r6 = pcRun(LT, d6), o6 = r6.stdout + r6.stderr;
    report(r6.status === 1 && /docs\/ref\.md/.test(o6) && !/quillmere/i.test(o6) && !fs.existsSync(d6), 'publish-safe: public-copy refuses a link whose target names a private item, without showing it', o6.slice(0, 300));
    // 2. the flag list never follows a link or overwrites: an existing <dest>.flags.txt stops the copy before anything
    const FL = fixture('pc-flagslink', { clean: true }); put(FL, 'docs/keep.md', 'keep me\n'); git(FL, 'add', '-A');
    const d7 = path.join(T, 'pc-out7'); fs.symlinkSync(path.join(FL, 'docs/keep.md'), `${d7}.flags.txt`); const r7 = pcRun(FL, d7);
    report(r7.status === 2 && fs.readFileSync(path.join(FL, 'docs/keep.md'), 'utf8') === 'keep me\n' && !fs.existsSync(d7), 'publish-safe: an existing flag-list path (a link into the project) stops public-copy and is never written through', (r7.stdout + r7.stderr).slice(0, 200));
    // 3. an unmerged index is refused
    const UM = fixture('pc-unmerged', { clean: true }); put(UM, 'docs/c.md', 'base\n'); git(UM, 'add', '-A');
    const blob = t => spawnSync('git', ['hash-object', '-w', '--stdin'], { cwd: UM, input: t, encoding: 'utf8' }).stdout.trim();
    spawnSync('git', ['update-index', '--index-info'], { cwd: UM, input: `0 ${'0'.repeat(40)}\tdocs/c.md\n100644 ${blob('one\n')} 1\tdocs/c.md\n100644 ${blob('two\n')} 2\tdocs/c.md\n100644 ${blob('three\n')} 3\tdocs/c.md\n` });
    const d8 = path.join(T, 'pc-out8'), r8 = pcRun(UM, d8);
    report(r8.status === 1 && /unmerged/.test(r8.stdout) && /docs\/c\.md/.test(r8.stdout) && !fs.existsSync(d8), 'publish-safe: public-copy refuses an unmerged index (resolve first)', (r8.stdout + r8.stderr).slice(0, 200));
    // 4. a blob git cannot give is an error, never an empty file
    const MB = fixture('pc-missingblob', { clean: true }); put(MB, 'docs/ghost.md', 'on disk\n'); git(MB, 'update-index', '--add', '--cacheinfo', `100644,${'b'.repeat(40)},docs/ghost.md`);
    const d9 = path.join(T, 'pc-out9'), r9 = pcRun(MB, d9);
    report(r9.status === 1 && /docs\/ghost\.md/.test(r9.stdout) && !fs.existsSync(d9) && !leftovers(T).length, 'publish-safe: a blob git cannot read stops public-copy (never an empty file that passes)', (r9.stdout + r9.stderr).slice(0, 200));
    // 5. a tab in a file name: the whole name is copied and name-checked
    const TB = fixture('pc-tab', { clean: true }); put(TB, 'docs/a\tb.md', 'one\n'); git(TB, 'add', '-A');
    const d10 = path.join(T, 'pc-out10'), r10 = pcRun(TB, d10);
    const TB2 = fixture('pc-tab2', { clean: true }); put(TB2, 'docs/t\tquillmere-lamp.md', 'one\n'); git(TB2, 'add', '-A');
    const d11 = path.join(T, 'pc-out11'), r11 = pcRun(TB2, d11);
    report(r10.status === 0 && fs.existsSync(path.join(d10, 'docs/a\tb.md')) && !fs.existsSync(path.join(d10, 'docs/a')) && r11.status === 1 && !fs.existsSync(d11),
      'publish-safe: a tab in a file name keeps the whole name, copied and name-checked', JSON.stringify({ r10: r10.status, r11: r11.status, out: (r10.stdout + r11.stdout).slice(0, 200) }));
    // 6. a destination that is a symlink (even to an empty folder) is refused before anything is written
    const emp = path.join(T, 'pc-empty'); fs.mkdirSync(emp); const d12 = path.join(T, 'pc-out12'); fs.symlinkSync(emp, d12);
    const r12 = pcRun(w, d12);
    report(r12.status === 2 && !fs.existsSync(`${d12}.flags.txt`) && !fs.readdirSync(emp).length, 'publish-safe: a destination that is a symlink is refused before anything is written', (r12.stdout + r12.stderr).slice(0, 200));
    // (the release runbook shows the flag list in the request for the owner's OK)
    const sr = fs.readFileSync(path.join(STARTER, 'skills/security-review/SKILL.md'), 'utf8');
    report(/flags\.txt/.test(sr) && /owner's OK|user's OK/.test(sr), 'publish-safe: the release runbook shows public-copy\'s flag list in the request for the OK to publish', '');
  }
  // Task 7: the upgrade offer's move list (places and private targets, never the text) and the history count; the
  // engine runbook moves files one by one with the user's OK; rule 14 and a requirements row name the private half
  {
    const M = fixture('t7-move'); git(M, 'commit', '-q', '-m', 'one');
    const mv = spawnSync(process.execPath, [path.join(STARTER, 'tools/hooks/publish.mjs'), '--move-list'], { cwd: M, encoding: 'utf8' }), mo = mv.stdout + mv.stderr;
    report(mv.status === 0 && /docs\/CHANGELOG\.md:3 .*-> private\/docs\/CHANGELOG\.md/.test(mo) && /private-named file #1/.test(mo) && /history: 1 commit\(s\) hold/.test(mo)
      && !/quillmere|ostrander|lantern shelf/i.test(mo), 'publish-safe: --move-list gives each place a private target and counts the earlier commits holding refused text, never showing it', mo.slice(0, 600));
    const C = fixture('t7-clean', { clean: true }); git(C, 'commit', '-q', '-m', 'one');
    const mc = spawnSync(process.execPath, [path.join(STARTER, 'tools/hooks/publish.mjs'), '--move-list'], { cwd: C, encoding: 'utf8' });
    report(mc.status === 0 && /nothing to move/.test(mc.stdout) && /history: no commit holds refused text/.test(mc.stdout), 'publish-safe: --move-list on a clean project says there is nothing to move and the history is clean', mc.stdout.slice(0, 300));
    // (review fixes: names git shows only outside "+++ b/" (a binary add, a pure rename, an empty new file, a non-ASCII
    // path) and an added line that itself starts with "++" all count; a slow history says "not checked", never hangs)
    const H = fixture('t7-hist', { clean: true }); put(H, 'docs/plain.md', 'x\n'); git(H, 'add', '-A'); git(H, 'commit', '-q', '-m', 'base');
    const step = (fn, m) => { fn(); git(H, 'add', '-A'); git(H, 'commit', '-q', '-m', m); };
    step(() => put(H, 'docs/quillmere-lamp.bin', Buffer.from([0, 1, 2, 0])), 'bin');
    step(() => git(H, 'mv', 'docs/plain.md', 'docs/quillmere-lamp.md'), 'rename');
    step(() => put(H, 'docs/ostrander-kettle.md', ''), 'empty');
    step(() => put(H, 'docs/été-quillmere-lamp-2.md', 'y\n'), 'non-ascii');
    step(() => put(H, 'docs/plus.md', `++ ${ITEMS[1]}\n`), 'plus');
    const mh = spawnSync(process.execPath, [path.join(STARTER, 'tools/hooks/publish.mjs'), '--move-list'], { cwd: H, encoding: 'utf8' });
    report(/history: 5 commit\(s\) hold/.test(mh.stdout) && !/quillmere|ostrander/i.test(mh.stdout), 'publish-safe: --move-list counts private names in binary adds, renames, empty and non-ASCII files, and added lines starting with ++', mh.stdout.slice(-400));
    const mt = spawnSync(process.execPath, [path.join(STARTER, 'tools/hooks/publish.mjs'), '--move-list'], { cwd: H, encoding: 'utf8', env: { ...process.env, ANZUELO_MOVELIST_TIMEOUT_MS: '1' } });
    report(mt.status === 0 && /history: not checked \(ETIMEDOUT\)/.test(mt.stdout), 'publish-safe: a history read past its time limit says "not checked (ETIMEDOUT)"', mt.stdout.slice(-200));
    const eng = fs.readFileSync(path.join(STARTER, 'docs/playbooks/engine.md'), 'utf8'), ag = fs.readFileSync(path.join(STARTER, 'AGENTS.md'), 'utf8'), ur = fs.readFileSync(path.join(STARTER, 'docs/checks/user-requirements.md'), 'utf8');
    report(/--move-list/.test(eng) && /one by one/.test(eng) && /private half/.test(ag.slice(ag.indexOf('14. **Principles'), ag.indexOf('15. **Secure'))) && /\| 2026-12-09 \|[^\n]*private half/.test(ur),
      'publish-safe: the engine runbook moves files one by one with the user\'s OK, rule 14 names the private half, and a dated requirements row holds the principle', '');
  }
  // Speed: the full check caches each file's name results by its blob id under a key from the check's code and the
  // lists; a changed items list or typed-term list misses the cache and still refuses; the cache holds no private text
  {
    const K = fixture('cache', { clean: true }); put(K, 'docs/c.md', 'a walk past the Velmont Ridge today\n'); git(K, 'add', '-A');
    const cf = path.join(K, 'tools/hooks/state/publish-cache.json'), refusedC = r => r.hits.some(h => h.file === 'docs/c.md' && h.line === 1 && h.level === 'refuse');
    const a = check({ root: K, staged: false }), made = fs.existsSync(cf);
    fs.appendFileSync(path.join(K, 'private/items.md'), '- Velmont Ridge\n'); const b = check({ root: K, staged: false });
    const K2 = fixture('cache2', { clean: true }); put(K2, 'docs/c.md', 'a walk past the Brindlecombe Weir today\n'); git(K2, 'add', '-A'); check({ root: K2, staged: false });
    put(K2, '.private-terms', 'Brindlecombe Weir\n'); const c = check({ root: K2, staged: false });
    const body = made ? fs.readFileSync(cf, 'utf8') : '';
    report(made && !refusedC(a) && refusedC(b) && c.hits.some(h => h.file === 'docs/c.md' && h.level === 'refuse') && !/velmont|quillmere|ostrander|brindlecombe/i.test(body + (fs.existsSync(path.join(K2, 'tools/hooks/state/publish-cache.json')) ? fs.readFileSync(path.join(K2, 'tools/hooks/state/publish-cache.json'), 'utf8') : '')),
      'publish-safe: the full check caches results per file, and a changed items or typed-term list still refuses a cached file (no private text in the cache)', JSON.stringify({ made, a: refusedC(a), b: refusedC(b), c: c.hits.length }));
  }
  // Task 5: a requirement row keeps the principle in generic words; the user's exact words, if kept, go to a private note
  { const pr = fs.readFileSync(path.join(STARTER, 'skills/project-rule/SKILL.md'), 'utf8');
    report(/tracked\s+row holds only that principle in generic words/.test(pr) && /--new-note/.test(pr) && /linked from the row by its handle/.test(pr),
      'publish-safe: project-rule keeps the principle in the tracked row and sends the user\'s exact words, if kept, to a private note', ''); }
  // Task 4: the private half's two lists are on the must-ignore list, so the gitignore check fails if they could be
  // committed; the starter's project .gitignore covers them
  {
    // (the engine finds its project from where its own files sit, never from the environment: the check runs from a copy
    // of the files it needs inside the fixture)
    const g = path.join(T, 't4-gi'); fs.mkdirSync(path.join(g, 'tools/hooks'), { recursive: true }); git(g, 'init', '-q'); put(g, '.gitignore', '.env\n');
    for (const f of ['hidewin.mjs', 'paths.mjs', 'settings.mjs', 'repo.mjs', 'defaults.json']) fs.copyFileSync(path.join(STARTER, 'tools/hooks', f), path.join(g, 'tools/hooks', f));
    const probe = root => spawnSync(process.execPath, ['--input-type=module', '-e', `import { gitignoreProblems } from ${JSON.stringify(pathToFileURL(path.join(root, 'tools/hooks/repo.mjs')).href)}; console.log(JSON.stringify(gitignoreProblems()));`],
      { cwd: root, encoding: 'utf8' });
    const bare = probe(g).stdout || '';
    fs.copyFileSync(path.join(STARTER, 'tools/starter/gitignore.project'), path.join(g, '.gitignore'));
    const ready = probe(g).stdout || '';
    report(/does not cover:[^"]*private\/items\.md/.test(bare) && /does not cover:[^"]*private\/generic\.txt/.test(bare) && !/private\//.test(ready),
      'publish-safe: a .gitignore that would let the private lists be committed fails the gitignore check; the starter\'s project .gitignore passes it',
      JSON.stringify({ bare: bare.slice(0, 300), ready: ready.slice(0, 300) }));
  }

  // In a project, engine code is judged only on the lines that differ from the text the engine shipped (recorded by the
  // upgrade in tools/hooks/state/engine-shipped.json, the blob in the project's git); no shipped text on record, or a
  // blob gc took: checked in full, and its hits say so. The starter judges its own engine in full. Oversight, 2026-12-13
  {
    const SHIP = `// engine code\nexport const note = 'tuned on ${ITEMS[0]}';\nexport const x = 1;\n`, ADD = `export const y = '${ITEMS[1]}';\n`;
    const proj = fixture('engine-shipped');
    const hashW = t => spawnSync('git', ['hash-object', '-w', '--stdin'], { cwd: proj, input: t, encoding: 'utf8' }).stdout.trim();
    put(proj, 'tools/hooks/sync.mjs', SHIP); put(proj, '.githooks/pre-commit', `#!/bin/sh\n# ${ITEMS[0]}\n`); put(proj, 'tools/hooks/v2/selftest.mjs', SHIP);
    put(proj, 'tools/hooks/state/engine-shipped.json', JSON.stringify({ files: { 'tools/hooks/sync.mjs': hashW(SHIP), '.githooks/pre-commit': hashW(`#!/bin/sh\n# ${ITEMS[0]}\n`) } }));
    git(proj, 'add', '-A');
    const full = check({ root: proj }), staged = check({ root: proj, staged: true });
    const e = {
      unchanged: !at(full, 'tools/hooks/sync.mjs').length && !at(full, '.githooks/pre-commit').length && !at(staged, 'tools/hooks/sync.mjs').length,
      ownStill: at(full, 'tools/score.mjs').length > 0,
      noRecordFull: at(full, 'tools/hooks/v2/selftest.mjs', 2).length > 0 && at(full, 'tools/hooks/v2/selftest.mjs').every(h => h.engineFull) && /no shipped text on record/.test(full.text),
    };
    put(proj, 'tools/hooks/sync.mjs', SHIP + ADD); git(proj, 'add', '-A');
    const one = check({ root: proj }), oneS = check({ root: proj, staged: true });
    e.addedOnly = at(one, 'tools/hooks/sync.mjs').map(h => h.line).join() === '4' && at(oneS, 'tools/hooks/sync.mjs').map(h => h.line).join() === '4' && !at(one, 'tools/hooks/sync.mjs').some(h => h.engineFull);
    // (a record naming a project file, pointed at a blob of its own text, hides nothing: only engine code qualifies)
    const NOTE = `# Notes\n\nabout the ${ITEMS[0]}\n`; put(proj, 'docs/notes.md', NOTE); git(proj, 'add', '-A');
    put(proj, 'tools/hooks/state/engine-shipped.json', JSON.stringify({ files: { 'docs/notes.md': hashW(NOTE) } }));
    e.recordedDocChecked = at(check({ root: proj }), 'docs/notes.md', 3).length > 0;
    put(proj, 'tools/hooks/state/engine-shipped.json', JSON.stringify({ files: { 'tools/hooks/sync.mjs': 'f'.repeat(40) } }));
    const gone = check({ root: proj });
    e.blobGoneFull = at(gone, 'tools/hooks/sync.mjs').map(h => h.line).sort().join() === '2,4' && at(gone, 'tools/hooks/sync.mjs').every(h => h.engineFull);
    const st = fixture('engine-starter'); put(st, '.starter-template', ''); put(st, 'tools/hooks/sync.mjs', SHIP); put(st, 'tools/hooks/state/engine-shipped.json', JSON.stringify({ files: { 'tools/hooks/sync.mjs': spawnSync('git', ['hash-object', '-w', '--stdin'], { cwd: st, input: SHIP, encoding: 'utf8' }).stdout.trim() } })); git(st, 'add', '-A');
    const sc = check({ root: st });
    e.starterFull = at(sc, 'tools/hooks/sync.mjs', 2).length > 0 && !at(sc, 'tools/hooks/sync.mjs').some(h => h.engineFull);
    // (every engine file the upgrade shipped counts, not only tools/hooks: top-level tools/*.mjs and the engine's skills
    // too. A data name that is an ordinary engine word flags nothing in an unchanged engine file, and still flags in the
    // project's own file. Seen 2026-12-20: a project's card names flagged 11 unchanged lines of tools/*.mjs and a skill)
    {
      const dp = fixture('engine-shipped-data'); fs.appendFileSync(path.join(dp, '.gitignore'), 'data/\n');
      put(dp, 'data/cards.csv', 'id,Full Name\n1,"Thornvale Quillspur"\n');
      const AUD = `// the audit\nconst msg = 'Thornvale Quillspur is checked';\n`, SK = `# A skill\n\nAsk Thornvale Quillspur first.\n`;
      put(dp, 'tools/audit.mjs', AUD); put(dp, 'skills/parallel-agents/SKILL.md', SK); put(dp, 'docs/mine.md', '# Mine\n\nThornvale Quillspur\n'); put(dp, 'tools/mine.mjs', `// mine\nconst who = 'Thornvale Quillspur';\n`);
      const hw = t => spawnSync('git', ['hash-object', '-w', '--stdin'], { cwd: dp, input: t, encoding: 'utf8' }).stdout.trim();
      put(dp, 'tools/hooks/state/engine-shipped.json', JSON.stringify({ files: { 'tools/audit.mjs': hw(AUD), 'skills/parallel-agents/SKILL.md': hw(SK) } }));
      git(dp, 'add', '-A');
      const r = check({ root: dp });
      e.dataEngineQuiet = !at(r, 'tools/audit.mjs').length && !at(r, 'skills/parallel-agents/SKILL.md').length && at(r, 'docs/mine.md', 3).some(h => h.kind === 'data')
        && at(r, 'tools/mine.mjs', 2).length > 0 && !at(r, 'tools/mine.mjs').some(h => h.engineFull); // (the project's own tool, not on the record: checked, never labelled engine code)
      if (!e.dataEngineQuiet) console.log('  dataEngineQuiet:', JSON.stringify(r.hits.map(h => [h.file, h.line, h.kind])));
    }
    report(Object.values(e).every(Boolean), 'publish-safe: in a project, engine code is judged only on the lines it changed from the shipped text; with no shipped text on record (or the blob gone) it is checked in full and says so; the project\'s own code and the starter\'s engine are checked in full', JSON.stringify(e));
  }
} finally { fs.rmSync(T, { recursive: true, force: true }); }

console.log(`publish-safe: ${failed ? `FAIL (${failed} failed)` : 'ALL PASS'}`);
process.exit(failed ? 1 : 0);
