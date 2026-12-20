// Publish safety by design (plan publish-safe-by-design, Task 3): finds what must not leave the machine in a project's
// tracked files, or in a commit's added lines, file names and message. It prints places and counts only, never the
// private text.
//   refuse: a term from the typed private lists (forbiddenTerms, privateTermsFile, .private-terms), a multi-word item
//           or a rare single-word item from the private half's items list; a quote of the user's logged words of 8+
//           distinctive words
//   flag:   a single-word item that is a common word; a 6-7 word quote; a quote of this session's requests since the
//           last commit (text the user asked to have written); transcript-shaped text: "check this"
// With "publishable": false a refusal becomes a warning. Known gaps (the audit and public-copy are the real gate):
// paraphrase, translation, misspellings, images and PDFs, a commit made with --no-verify, and the hosts' own logs.
import './hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { DEFAULTS, privateTermsListFile, homeDir, FORBID_EXEMPT, privateDir as privateDirOf } from './settings.mjs';
import { resolver } from './paths.mjs';
import { newNote, privateNotesText } from './notes.mjs';

const ENGINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const VERSION = 3; // (in the quote cache's key: a cache from an older way of cutting runs is rebuilt)
export const RUN = 6, REFUSE_AT = 8; // (words in a quote run: flagged from 6, refused from 8 distinctive words)
export const TRANSCRIPT_LINES = 3; // (timestamped speaker lines in a row that read as a pasted transcript)
const FUNCTION_WORDS = 'a an the and or but if of to in on at by for with from as is are was were be been it its this that these those i me my we our you your he she they them his her their not no do does did so than then there here what which who when where how all any each both some such can will would should could just only also very about into over after before up down out off again now';
const DATES = 'monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december today tomorrow yesterday week month year';
// (a short list of everyday words a private item can share; a single-word item that is one only flags. No dictionary
// dependency; the user's own generic.txt adds more)
const EVERYDAY = 'todo done call note notes list item items plan task tasks home house kitchen garden office room door table chair bed car bank shop store market target grace hope joy faith rose lily daisy apple orange lemon bread milk water coffee tea dinner lunch breakfast school work team family friend mother father sister brother baby dog cat bird fish book books paper letter phone email money price sale gift party game games music song movie film photo picture story news report doctor nurse church park beach river lake road street city town country world state north south east west spring summer autumn fall winter morning evening night light dark red blue green black white gold silver star sun moon fire stone wood iron glass paint color design project code test data file files user users people name names'.split(' ');
const COMMON = new Set(`${FUNCTION_WORDS} ${DATES}`.split(' '));
const LICENSES = /^(LICENSE|LICENSE\.md|LICENSE\.txt|COPYING)$/; // (only the project's own license names its copyright holder on purpose)
const BINARY = /\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|woff2?|ttf|mp[34]|mov|wasm|sqlite|db|xlsx?|docx?|bin)$/i; // (not read: a known gap)

const git = (root, args, opts = {}) => spawnSync('git', args, { cwd: root, maxBuffer: 1 << 30, ...opts });
const gitText = (root, args) => String(git(root, args, { encoding: 'utf8' }).stdout || '');
const readJSON = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
// (a possessive 's and a contraction tail after a name, 'll 'd 've 're 'm, go: "Tim'll" reads Tim; any other
// apostrophe inside a word joins it: "don't" reads "dont", never the name Don)
// (plain ASCII takes a fast path, the same steps with ASCII classes: NFKD and the mark strip change nothing there. Any
// other input takes the original, untouched. publish-safe-test proves both give the same result on every tracked line
// and a fuzz. Oversight, 2026-12-09: the cold check spent about half its 4.6 s here)
const ASCII_ONLY = /^[\x00-\x7F]*$/;
const normAscii = s => s
  .replace(/([A-Za-z])'(?:s|ll|d|ve|re|m)(?![A-Za-z])/gi, '$1')
  .replace(/([A-Za-z])'(?=[A-Za-z])/g, '$1')
  .replace(/([a-z])([A-Z])/g, '$1 $2')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();
export const norm = s => { const t = String(s); return ASCII_ONLY.test(t) ? normAscii(t) : normOriginal(t); };
export const normOriginal = s => String(s).replace(/(\p{L})['’](?:s|ll|d|ve|re|m)(?![\p{L}])/giu, '$1').replace(/(\p{L})['’](?=\p{L})/gu, '$1').replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const words = s => norm(s).split(' ').filter(Boolean);
const distinctive = w => !COMMON.has(w) && !/^\d+$/.test(w) && w.length >= 3;
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// (a plural or a number after the name still counts. "es" only after s, x, z, ch or sh: otherwise short names become
// stems of ordinary words, Tim in "times", Lin in "lines")
const word = t => `${esc(t)}(?:${/(?:s|x|z|ch|sh)$/.test(t) ? 'es' : 's'}|\\d+)?`;
const phrase = ts => new RegExp(`(?:^| )(?:${ts.map(word).join('|')})(?= |$)`);
// The main folder of a git worktree ('' in the main folder itself): git-ignored files live only there
const mainFolder = root => { const m = gitText(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']).trim(); const d = m ? path.dirname(m) : ''; return d && path.resolve(d) !== path.resolve(root) ? d : ''; };
// The project's engine files as the engine finds them (split layout: .anzuelo/local, or state kept outside the project)
const where = root => { const r = path.resolve(root), split = fs.existsSync(path.join(r, '.anzuelo', 'engine')); return resolver({ ENGINE: split ? path.join(r, '.anzuelo', 'engine') : r, PROJECT: r, LOCAL: split ? path.join(r, '.anzuelo', 'local') : r }).where; };
// The project's private half: settings.mjs privateDir(), the one resolver every tool uses (kept under this name for
// public-copy and the tests)
export { privateDirOf };
// A project-relative link target inside the private half (git-ignored, so a clone lacks it): never a broken link
export const privateTarget = rel => /^(\.anzuelo\/local\/)?private(\/|$)/.test(String(rel).replace(/\\/g, '/').replace(/^\.\//, ''));
const listFile = (f, notes, what) => { try { return fs.readFileSync(f, 'utf8').split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#')); } catch (e) { if (e.code !== 'ENOENT') notes.push(`${what} could not be read: skipped`); return []; } };

// One matcher for typed terms, in the commit check and the audit's sweeps alike: 'refuse', 'flag' or null.
// Refused: the term's words as whole word parts, the text split at spaces, camelCase, -, _, . and other marks (never
// flattened across a space or a line: "and rea" is not Andrea), with a plural or a number after the last word. A term
// with a symbol (C++, F#) matches only as written. Flagged (a known gap, never refused): a token holding the term run
// together, for a multi-word term (quillmerelamp) or in a handle or domain (getquillmere.com). A bare substring of a
// longer word never counts ("Cambridge" for bridge). A term with no letter or digit ("---") is dropped.
const SYM = /[^\p{L}\p{N}\s._'’‘-]/u;
// (the forms a line is matched in: its normal form, which splits camelCase, and, when it has a lower-to-upper change,
// its plain lowercase form too, so a case mix ("qUiLlMeRe") never hides a name the split would break apart. Every
// matcher below uses both. Oversight, 2026-12-09)
// Lowercased: each case-mixed word, and a word of 4+ letters with a case change right beside one ("qUiLlMeRe LaMp"),
// never the whole line or a shorter word: "NaN" beside "getElementById" stays NaN, not the name Nan. (4 letters, the
// loose form's minimum too: 5 would lose LaMp. Oversight review, 2026-12-09)
const MIXED = /\p{Ll}\p{Lu}\S*\p{Ll}\p{Lu}/u, CHANGE = /\p{Ll}\p{Lu}/u, MIN_LETTERS = 4;
const letters = w => (w.match(/\p{L}/gu) || []).length;
// (kre, the names' quick pass below, when given: the second form differs only in tokens with a lower-to-upper change
// inside, so an ASCII line needs it only if a name word matched there holds one. Most code lines skip it)
const caseForms = (s, kre) => {
  if (!MIXED.test(s)) return [norm(s)];
  if (kre && ASCII_ONLY.test(s) && ![...s.matchAll(kre)].some(m => /[a-z][A-Z]/.test(m[0]))) return [norm(s)];
  const ws = s.split(/(\s+)/), mixed = i => i >= 0 && i < ws.length && MIXED.test(ws[i]); // (words at even places)
  const near = (w, i) => CHANGE.test(w) && letters(w) >= MIN_LETTERS && (mixed(i - 2) || mixed(i + 2));
  const low = ws.map((w, i) => i % 2 === 0 && (mixed(i) || near(w, i)) ? w.toLowerCase() : w);
  return [norm(s), norm(low.join(''))];
};
// (a flag-only form: the line in plain lowercase, with a hyphen inside a word and the dots of a dotted spelling
// dropped, so a name with one capital inside it (QuillMere), split by a hyphen (Quill-mere) or spelled with dots
// (q.u.i.l.l) is shown for checking. Never refused: one capital inside a word is ordinary in code (NaN, parseInt).
// Only a word of 4+ letters loses its case split (lowercased, "NaN" would read as the name Nan), and only a dotted
// spelling of 4+ letters is joined (so "e.g." never reads as a 2-letter term). null when the line has none of the
// three. Oversight, 2026-12-09)
const LOOSE = /\p{Ll}\p{Lu}|\p{L}-\p{L}|\p{L}\.\p{L}/u;
// (a quick pass before the loose form, which cost the cold check 2 s when built for nearly every line of code: an
// ASCII line can match in its loose form only if it holds a word of a name in any case, with - . or ' allowed between
// its letters, since the loose form keeps the line's letters in order and drops only those marks. And it starts after
// a non-letter: the loose form is only asked once the normal forms found nothing, so a new match uses a word the loose
// form changed (a hyphen inside, a dotted spelling, a 4+-letter run lowercased), each a whole run of letters and marks.
// It is a whole word (a plural allowed), and the word itself holds a mark or a lower-to-upper change: a name word with
// neither is the same in the normal form, which found nothing. (Longest names first: a shorter unchanged one at the
// same place never hides a changed longer one; a match skipped inside another holds a mark, so that one passes.)
// Without these, everyday name words sent 60% of lines through. One regex on the raw line (the check makes about
// 900,000 calls). Other lines always get the form. Tests compare with the exhaustive matcher)
const nameWords = names => names.flatMap(n => n.split(' ')).filter(w => /^[a-z0-9]+$/.test(w));
const keysRe = keys => keys.length ? new RegExp(`(?<![a-z])(?:${[...new Set(keys)].sort((a, b) => b.length - a.length).map(k => [...k].join("[-.']?")).join('|')})(?:[-.']?e)?(?:[-.']?s)?(?![a-z])`, 'gi') : null;
const looseMay = (s, kre) => !ASCII_ONLY.test(s) || (!!kre && [...s.matchAll(kre)].some(m => /[-.']|[a-z][A-Z]/.test(m[0])));
const looseForm = s => LOOSE.test(s) ? norm(s
  .replace(/(?<=\p{L})-(?=\p{L})/gu, '')
  .replace(/(?<![\p{L}\p{N}])\p{L}(?:\.\p{L}){3,}(?![\p{L}\p{N}])/gu, m => m.replace(/\./g, ''))
  .replace(/\p{L}{4,}/gu, w => CHANGE.test(w) ? w.toLowerCase() : w)) : null;
const unlink = s => String(s).replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'); // (a markdown link reads as its text)
const straight = s => s.replace(/[’‘]/g, "'");
// (a matcher's fingerprint: what it matches, hashed, so a cache of its results misses when a list changes)
const sig = (fn, ...parts) => { if (fn) fn.sig = createHash('sha1').update(JSON.stringify(parts)).digest('hex').slice(0, 16); return fn; };
export function termsMatcher(terms, { refuseOnly = false, exhaustive = false, deep: withDeep = true } = {}) { // (exhaustive: no quick pass; tests compare)
  const all = [...new Set(terms.map(s => straight(String(s).trim())).filter(s => /[\p{L}\p{N}]/u.test(s)))]; if (!all.length) return null;
  const sym = all.filter(x => SYM.test(x)).map(x => x.toLowerCase()), t = [...new Set(all.filter(x => !SYM.test(x)).map(norm).filter(Boolean))];
  const re = t.length ? phrase(t) : null, together = runTogether(t), keys = keysRe(nameWords(t)), deep = withDeep ? deepForm(t.map(x => x.split(' '))) : () => false;
  // (a symbol term with marks between its letters, a path, in every spelling of it: each run of marks inside it as any
  // run of non-space marks ("x:\name" as x--name, x:/name, x:\\name, /mnt/x/name), whole at both ends. A space is no
  // path mark; symbols only at the ends (C++, F#) stay exact. Lesson (2026-12-17): a private path reached a public file
  // in a project folder's name, as only the exact spelling was matched)
  const pathRe = (() => { const ps = sym.filter(x => /[\p{L}\p{N}][^\p{L}\p{N}\s]+[\p{L}\p{N}]/u.test(x)).map(x => x.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').split(/([^\p{L}\p{N}\s]+)/u).map((p, i) => i % 2 ? '[^\\p{L}\\p{N}\\s]+' : esc(p)).join(''));
    return ps.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${ps.join('|')})(?![\\p{L}\\p{N}])`, 'u') : null; })();
  return sig(l => {
    const s = unlink(l), low = straight(s.toLowerCase());
    if (sym.some(x => low.includes(x)) || pathRe?.test(low) || (re && caseForms(s, exhaustive ? null : keys).some(n => re.test(n)))) return 'refuse';
    if (refuseOnly) return null;
    const lf = re && (exhaustive || looseMay(s, keys)) && looseForm(s);
    return (lf && re.test(lf)) || together(s) || deep(s) ? 'flag' : null;
  }, 'terms', sym, t, refuseOnly);
}
// A name run together (flag only, a known gap): a multi-word name written as one token (quillmerelamp), or a
// single-word name of 6+ letters inside a domain or handle (getquillmere.com). A domain or handle has a separator
// between letters; a word ending in a period does not. Shorter run-together forms (under 4 letters) are left out:
// they turn up inside ordinary words.
export function runTogether(normed, { exhaustive = false } = {}) { // (exhaustive: no quick pass; the tests compare both)
  const joined = normed.map(x => ({ flat: x.replace(/ /g, ''), multi: x.includes(' ') })).filter(x => x.flat.length >= 4);
  return l => {
    if (!joined.length) return false;
    // (a quick pass first, built from the same text the tokens come from (lowercased, quotes straightened): each token
    // part's normal form is then a piece of this one without spaces, so a line that holds no joined name here cannot
    // match below. Most of the check's time went here. Lesson (a review's differential test): reusing the caller's
    // normal form of the raw line missed a curly-quote possessive and a capital final sigma)
    const low = straight(String(l).toLowerCase());
    if (!exhaustive) { const whole = norm(low).replace(/ /g, ''); if (!joined.some(j => whole.includes(j.flat))) return false; }
    for (const tok of low.split(/\s+/)) {
      const site = /[\p{L}\p{N}][.@/][\p{L}\p{N}]/u.test(tok), parts = tok.split(/[.@/:]+/).map(p => norm(p).replace(/ /g, ''));
      if (joined.some(j => (j.multi || (site && j.flat.length >= 6)) && parts.some(p => p.includes(j.flat)))) return true;
    }
    return false;
  };
}
// The deep form (flag only, the last tier, asked only when every other form found nothing): marks between letters
// dropped (' . _ - and runs of them, so a partly dotted spelling joins too), then each word of a name as a whole token,
// in order, with an optional s, es or digits; the first word also at the end of a token after a lower-to-upper change
// (getName), for a word of 4+ letters. Names of 5+ letters joined. A name glued on in lowercase (getname) is left out:
// it reads as an ordinary word. The names are indexed by their first word and its plural, so a line costs one lookup a
// token (and one a case change inside it), whatever the lists hold: a loop over every name for every token took the
// cold check from 5 s to 29 s on the starter (the check calls a matcher about 900,000 times).
// Lesson (a review of 9684960; oversight, 2026-12-17): QuillMeres, Quill'Mere, Quill_mere, Quill--mere, Q.u.i.l.lmere
// and getQuillMere passed every form; on the starter's files the form adds no flag
// (a line's tokens, marks between letters dropped. Plain ASCII takes simple classes, no lookbehind: the Unicode form on
// every line cost the cold check about 2 s)
const deepTokens = s => ASCII_ONLY.test(s) ? s.replace(/([A-Za-z])[-._']+(?=[A-Za-z])/g, '$1').match(/[A-Za-z]+\d*/g) || [] : [...s.replace(/(?<=\p{L})[-._'’]+(?=\p{L})/gu, '').matchAll(/\p{L}+\d*/gu)].map(m => m[0]);
export function deepForm(wordLists) {
  const pl = w => w + (/(?:s|x|z|ch|sh)$/.test(w) ? 'es' : 's'); // (the plural as the normal form reads it: "es" only after s, x, z, ch, sh)
  const first = new Map(), add = (k, w) => { if (!first.has(k)) first.set(k, []); first.get(k).push(w); };
  for (const w of wordLists.map(w => w.filter(Boolean))) if (w.length && w.every(x => /^\p{L}+$/u.test(x)) && w.join('').length >= 5) { add(w[0], w); add(pl(w[0]), w); }
  if (!first.size) return () => false;
  const bare = raw => { let e = raw.length; while (e > 0 && raw.charCodeAt(e - 1) >= 48 && raw.charCodeAt(e - 1) <= 57) e--; return e < raw.length ? raw.slice(0, e) : raw; }; // (digits off the end)
  const word = (raw, x) => { const t = bare(raw).toLowerCase(); return t === x || t === pl(x); };
  // (a token's readings as a first word: itself, and, only when it has a case change inside, the part after each
  // lower-to-upper change, 4+ letters)
  const CASE = /\p{Ll}\p{Lu}/u, reads = raw => { const r = bare(raw), t = r.toLowerCase(); if (!CASE.test(r)) return [t]; const out = [t]; for (let k = 1; k < r.length - 3; k++) if (r[k - 1] !== r[k - 1].toUpperCase() && r[k] !== r[k].toLowerCase()) out.push(t.slice(k)); return out; };
  return l => { const toks = deepTokens(String(l));
    for (let i = 0; i < toks.length; i++) { const rs = reads(toks[i]); for (const c of rs) for (const w of first.get(c) || []) {
      if (c !== rs[0] && w[0].length < 4) continue; // (getName: a first word of 4+ letters only)
      if (i + w.length <= toks.length && w.slice(1).every((x, j) => word(toks[i + 1 + j], x))) return true; } }
    return false; };
}
const worst = (...ls) => ls.includes('refuse') ? 'refuse' : ls.includes('flag') ? 'flag' : null;
const RANK = { refuse: 2, flag: 1, null: 0 };

// The private half's items: items.md or items.txt at its top. A line is a bullet, a numbered line, a table row or a
// plain line; "Name: description" and "Name | ..." give the name. An item needs a distinctive word (not a common word,
// a weekday, a month or a number). Up to 4 words it matches as a phrase; longer, when all its distinctive words appear.
// A single-word item that is an everyday word only flags. Items listed in generic.txt (reviewed, generic) never count.
export function itemsMatcher(pd, notes, refuseOnly = false, exhaustive = false, withDeep = true) { // (exhaustive: no quick pass; tests compare)
  if (!fs.existsSync(pd)) { notes.push('no private half: only the typed private lists were checked'); return null; }
  const files = ['items.md', 'items.txt'].map(n => path.join(pd, n)).filter(f => fs.existsSync(f));
  if (!files.length) { notes.push('no items list in the private half (items.md): only the typed private lists were checked'); return null; }
  const generic = new Set(listFile(path.join(pd, 'generic.txt'), notes, 'the generic list').map(norm)), items = [], short = []; let skipped = 0;
  for (const f of files) for (const raw of listFile(f, notes, 'a private items file')) {
    if (/^\|?\s*:?-{3,}/.test(raw)) continue; // (a table's separator row)
    const cell = raw.startsWith('|') ? raw.split('|').map(c => c.trim()).find(Boolean) || '' : raw;
    const name = cell.replace(/^(?:[-*+]|\d+[.)])\s+(?:\[.\]\s+)?/, '').split(/\s[:|\-–—]\s|:\s|\|/)[0].trim();
    const w = words(name), d = w.filter(distinctive);
    if (!d.length || generic.has(norm(name))) { if (!generic.has(norm(name))) skipped++; continue; }
    const everyday = w.length === 1 && EVERYDAY.includes(w[0]); // (the built-in list and generic.txt only: oversight, 2026-12-08)
    if (w.length <= 4) short.push(w.join(' '));
    items.push(w.length <= 4 ? { re: phrase([w.join(' ')]), level: everyday ? 'flag' : 'refuse', words: w }
      : { all: d.map(x => phrase([x])), level: 'refuse', words: d });
  }
  if (skipped) notes.push(`${skipped} items line(s) skipped: no distinctive word (a common word, a date or a number)`);
  if (!items.length) return null;
  const together = runTogether(short), keys = keysRe(nameWords(items.flatMap(it => it.words))), deep = withDeep ? deepForm(short.map(x => x.split(' '))) : () => false; // (run together and the deep form, like typed terms: flagged)
  return Object.assign(sig(l => { const s = unlink(l), ns = caseForms(s, exhaustive ? null : keys); let got = null; for (const it of items) if (ns.some(n => it.re ? it.re.test(n) : it.all.every(r => r.test(n)))) { if (it.level === 'refuse') return 'refuse'; got = 'flag'; } if (got || refuseOnly) return got;
    const lf = (exhaustive || looseMay(s, keys)) && looseForm(s), loose = lf && items.some(it => it.re ? it.re.test(lf) : it.all.every(r => r.test(lf)));
    return loose || together(s) || deep(s) ? 'flag' : null; }, 'items', items.map(it => [it.re ? String(it.re) : it.all.map(String), it.level]), short, refuseOnly), { names: items.map(it => it.words.join(' ')) });
}

// The user's own words, in full ("said"; older lines only have the short "prompt"), with pasted material, fenced and
// inline code, quoted ("> ") lines left out, and lines that look like code or error output (a stack line, "Error:",
// an indented or ;-ended line with code punctuation); ordinary sentences stay
const CODEISH = /^\s*at \S+ \(?\S+:\d+(:\d+)?\)?\s*$|^\s*\w*(Error|Exception):\s|^\s*(Traceback \(|npm ERR!)|^\s*File ".*", line \d+|^(\s{4,}|\t).*[=(){};]|[=(){}].*[;{}]\s*$|^\s*\$ \S/;
export function userText(s) {
  return unlink(String(s || '')).replace(/<pasted_content[\s\S]*?<\/pasted_content>/g, '\n').replace(/```[\s\S]*?(```|$)/g, '\n').replace(/`[^`\n]*`/g, ' ')
    .split(/\r?\n/).filter(l => !/^\s*>/.test(l) && !CODEISH.test(l)).join('\n');
}
const runsOf = s => { const w = words(s), out = []; for (let i = 0; i + RUN <= w.length; i++) out.push(w.slice(i, i + RUN).join(' ')); return out; };

// The user's logged words as 6-word runs, cached beside the history (key: format version, size, time). In a worktree
// the main folder's history and cache are read, and nothing is written there.
function userRuns(root, notes, log) {
  const mine = log || where(root)('tools/hooks/state/history.jsonl');
  let h = mine; if (!log && !fs.existsSync(h)) { const m = mainFolder(root); if (m) h = where(m)('tools/hooks/state/history.jsonl'); }
  let st; try { st = fs.statSync(h); } catch { notes.push('message history: none (private notes still checked)'); return new Set(); }
  const own = h === mine && !log, cache = path.join(path.dirname(h), 'quote-index.json'), key = `${VERSION}:${st.size}:${st.mtimeMs}`, c = log ? {} : readJSON(cache);
  if (c.key === key && Array.isArray(c.runs)) return new Set(c.runs);
  const runs = new Set();
  for (const line of fs.readFileSync(h, 'utf8').split(/\r?\n/)) { let e; try { e = JSON.parse(line); } catch { continue; } for (const r of runsOf(userText(e.said ?? e.prompt))) runs.add(r); }
  if (own) try { fs.writeFileSync(cache, JSON.stringify({ key, runs: [...runs] })); } catch { }
  return runs;
}
// What this session's user asked for since the last commit (text the user asked to have written, a dictated
// message): the user messages in this session's transcript (CLAUDE_CODE_SESSION_ID; never another session's) newer
// than the last commit. A quote of them is flagged, never refused.
function askedRuns(root, sid = String(process.env.CLAUDE_CODE_SESSION_ID || '').replace(/[^A-Za-z0-9_-]/g, '')) {
  if (!sid) return new Set();
  const tr = readJSON(path.join(path.dirname(where(root)('tools/hooks/state/history.jsonl')), `v2-turn.${sid}.json`)).transcript; if (!tr) return new Set();
  const out = new Set(); // (every request of this session, however many commits came after it: oversight, 2026-12-08)
  let rows = []; try { rows = fs.readFileSync(tr, 'utf8').trim().split('\n'); } catch { }
  for (const l of rows) {
    let j; try { j = JSON.parse(l); } catch { continue; }
    if (j.type !== 'user' || (j.sessionId && j.sessionId !== sid)) continue;
    const c = j.message?.content, text = typeof c === 'string' ? c : Array.isArray(c) ? c.filter(x => x.type === 'text').map(x => x.text).join('\n') : '';
    for (const r of runsOf(userText(text))) out.add(r);
  }
  return out;
}

// The engine's own text (its rules, runbooks and skills): a run that is also there is the engine's, not the user's,
let engineMemo = null;
function engineText() {
  if (engineMemo) return engineMemo;
  const runs = new Set(), lower = new Set(), files = ['AGENTS.md', 'HOW-TO-USE.md'];
  for (const d of ['docs/playbooks', 'docs/checks', 'skills']) { try { for (const f of fs.readdirSync(path.join(ENGINE, d), { recursive: true })) if (/\.md$/.test(f) && !/user-requirements/.test(f)) files.push(path.join(d, f)); } catch { } }
  // (lower: words the engine's docs use in lowercase, ordinary words. Only the data-name guesses use it: a data value
  // made only of such words is a heading or a role, not a name)
  for (const f of files) { let t = ''; try { t = fs.readFileSync(path.join(ENGINE, f), 'utf8'); } catch { continue; } for (const r of runsOf(t)) runs.add(r); for (const m of t.matchAll(/(?<![\p{L}\p{N}])\p{Ll}+(?![\p{L}\p{N}])/gu)) lower.add(m[0]); }
  return (engineMemo = { runs, lower });
}

// Quote runs in numbered lines [{ n, l }]: [{ line, words, asked }] for each stretch of the user's words
function quotes(rows, user, asked, old = null, note = new Set()) {
  if (!user.size && !asked.size && !note.size) return [];
  const toks = []; for (const { n, l } of rows) for (const w of words(unlink(straight(l)))) toks.push({ w, n });
  const eng = engineText().runs, out = [], key = j => toks.slice(j, j + RUN).map(t => t.w).join(' ');
  const at = j => { const r = key(j); return (user.has(r) || asked.has(r) || note.has(r)) && !eng.has(r) && !old?.has(r); };
  for (let i = 0; i + RUN <= toks.length;) {
    if (!at(i)) { i++; continue; }
    let j = i; while (j + RUN <= toks.length && at(j + 1)) j++;
    const span = toks.slice(i, j + RUN), n = span.filter(t => distinctive(t.w)).length;
    let all = true; for (let k = i; k <= j; k++) if (!asked.has(key(k))) { all = false; break; }
    // (a span from a private note's words alone: outside a commit, which way the copy went is unknown)
    let fromNote = true; for (let k = i; k <= j; k++) { const r = key(k); if (user.has(r) || asked.has(r)) { fromNote = false; break; } }
    if (n >= RUN) out.push({ line: span[0].n, words: n, asked: all, note: fromNote });
    i = j + RUN;
  }
  return out;
}

const TRANSCRIPT = /^\s*\[?\(?\d{1,2}:\d{2}(?::\d{2})?\)?\]?\s*[\p{Lu}][\p{L} .'-]{0,30}:/u;
function transcriptLine(rows) {
  let run = 0, prev = -1;
  for (const { n, l } of rows) { if (TRANSCRIPT.test(l)) { run = n === prev + 1 || !run ? run + 1 : 1; prev = n; if (run === TRANSCRIPT_LINES) return n - TRANSCRIPT_LINES + 1; } else if (l.trim()) run = 0; }
  return 0;
}

// What to check: [file, rows] with rows [{ n, l }]. Staged: only the lines a commit adds. One diff of the whole index
// with fixed prefixes, as text (no textconv, so -diff, NUL bytes and filters change nothing), read as bytes and cut at
// each header that starts a line; the names come from git's NUL-separated list in the same order (a quoted or odd name
// never confuses it). If the two ever disagree, each file is diffed on its own. Else every tracked file.
const DIFF = ['-c', 'core.quotepath=off', 'diff', '--cached', '--no-renames', '--diff-filter=ACMR'];
const DIFF_TEXT = ['-U0', '--no-color', '--no-ext-diff', '--text', '--no-textconv', '--src-prefix=a/', '--dst-prefix=b/'];
function added(buf) {
  const rows = []; let n = 0, hunk = false;
  for (const raw of buf.toString('utf8').split('\n')) { if (raw.startsWith('@@')) { n = Number(/\+(\d+)/.exec(raw)?.[1] || 0); hunk = true; continue; } if (hunk && raw.startsWith('+')) rows.push({ n: n++, l: raw.slice(1).replace(/\r$/, '') }); }
  return rows;
}
// (git's own id for these bytes: the name results of a file are cached under it)
const blobId = b => createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex');
// The full check's name results per file (item, data, path-in-text hits; never quotes, which follow the message
// history), cached beside the history under one key: the check's own code, VERSION, the refuse level and the
// matchers' fingerprints. A changed list, a newer engine or another level misses; only line numbers, kinds and levels
// are stored, never text. Lesson (a review, 2026-12-09): the audit's publish sweep re-read every file every time
let codeMemo = null;
function nameCache(root, term, dm, refuse) {
  if (!term?.sig || (dm && !dm.sig)) return null;
  codeMemo ||= createHash('sha1').update(fs.readFileSync(fileURLToPath(import.meta.url))).digest('hex').slice(0, 16);
  const file = where(root)('tools/hooks/state/publish-cache.json'), key = [VERSION, codeMemo, refuse, term.sig, dm?.sig ?? null].join(':');
  const old = readJSON(file), had = old.key === key && old.files && typeof old.files === 'object' ? old.files : {}, now = {}; let dirty = old.key !== key;
  return {
    get: id => { const v = id && had[id]; if (Array.isArray(v)) { now[id] = v; return v; } return null; },
    set: (id, v) => { if (id) { now[id] = v; dirty = true; } },
    save: () => { if (dirty || Object.keys(now).length !== Object.keys(had).length) try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify({ key, files: now })); } catch { } },
  };
}
function contents(root, staged) {
  const names = gitText(root, staged ? [...DIFF, '--name-only', '-z'] : ['ls-files', '-z']).split('\0').filter(Boolean);
  if (!staged) return { names, files: names.filter(f => !BINARY.test(f)).map(f => { let b; try { b = fs.readFileSync(path.join(root, f)); } catch { return [f, []]; } if (b.includes(0)) return [f, []]; return [f, b.toString('utf8').split(/\r?\n/).map((l, i) => ({ n: i + 1, l })), blobId(b)]; }) };
  const out = git(root, [...DIFF, ...DIFF_TEXT]).stdout || Buffer.alloc(0), HEAD = Buffer.from('diff --git '), starts = [];
  if (out.subarray(0, HEAD.length).equals(HEAD)) starts.push(0);
  for (let i = out.indexOf(Buffer.from('\ndiff --git ')); i >= 0; i = out.indexOf(Buffer.from('\ndiff --git '), i + 1)) starts.push(i + 1);
  const pick = names.filter(f => !BINARY.test(f));
  if (starts.length === names.length) return { names, files: names.map((f, k) => [f, added(out.subarray(starts[k], starts[k + 1] ?? out.length))]).filter(([f]) => !BINARY.test(f)) };
  return { names, files: pick.map(f => [f, added(git(root, [...DIFF, ...DIFF_TEXT, '--', f]).stdout || Buffer.alloc(0))]) };
}

// Names taken from the project's git-ignored data (Task 3b; the plan names the sources and fields exactly). Flag only.
// Sources: ignored files under the private half, profiles/ and data/; .json, .csv, .tsv, .yaml, .yml and .md front
// matter; up to 2,000 files of 1 MB. Fields: a value under a key or column whose words include one of FIELDS (a plural
// too); nested JSON by its last key; a list under such a key item by item. A value counts at 4 to 60 characters, up to
// 6 words, not a URL, an email, a path or a YAML scalar (true, null, ~), and only with a strong sign of a name: a word
// capitalised in the data that is not an everyday word and not one the engine's docs use in lowercase. So "Getting
// Started", "Website", "Manager" or "Remote" never count. ("title" is not a field: titles are mostly headings.)
const FIELDS = new Set('name client customer company organization org brand product project person contact author owner place location city venue handle username'.split(' '));
const DATA_EXT = /\.(json|csv|tsv|ya?ml|md)$/i, DATA_MAX = 2000, DATA_BYTES = 1 << 20;
const SCALAR = /^(null|true|false|none|yes|no|on|off|~)$/i;
// (ordinary words data fields often hold: roles, work places, web and business words. With the engine docs' lowercase
// words, a value made only of these is not a name)
const ORDINARY = new Set(('website web site app apps blog shop store online offline remote onsite hybrid office headquarters hq ' +
  'manager director lead head chief officer engineer developer designer admin administrator staff team member members owner ' +
  'founder partner partners assistant intern consultant contractor freelancer customer client clients user users guest ' +
  'sales marketing support finance legal operations product products service services project projects company business ' +
  'department division group unit branch region international national local global main default sample example test demo ' +
  'new old other unknown misc general internal external public private personal work school university college hospital ' +
  'city town street road avenue north south east west central downtown center centre home studio lab').split(' '));
const fieldKey = k => words(k).some(w => FIELDS.has(w) || (w.endsWith('s') && FIELDS.has(w.slice(0, -1))));
// (by key: a handle or username is one token, lowercase as often as not; a company, client, brand or owner of 2+ words
// all capitalised is a name even when each word is ordinary, "Green Field Services")
const keyIs = (k, set) => words(k).some(w => set.has(w) || (w.endsWith('s') && set.has(w.slice(0, -1))));
const HANDLE_KEYS = new Set(['handle', 'username']), BUSINESS_KEYS = new Set(['company', 'client', 'brand', 'owner']);
function dataValue(v, key = '') {
  const s = String(v ?? '').trim().replace(/^["']|["']$/g, ''); // (an @ before a handle drops out with the other marks)
  if (s.length < 4 || s.length > 60 || SCALAR.test(s) || /^www\.|\S@\S+\.\S|[\\/]/i.test(s)) return null; // (a URL has a slash: the path rule covers it)
  const w = words(s), lower = engineText().lower, plain = x => distinctive(x) && !EVERYDAY.includes(x) && !ORDINARY.has(x) && !lower.has(x);
  const toks = s.match(/[\p{L}\p{N}]+/gu) || [];
  if (keyIs(key, HANDLE_KEYS)) return toks.length === 1 && w.length === 1 && plain(w[0]) ? s : null;
  if (keyIs(key, BUSINESS_KEYS) && toks.length >= 2 && toks.length <= 6 && toks.every(t => /^\p{Lu}/u.test(t)) && w.some(distinctive)) return s;
  const strong = toks.some(t => /^\p{Lu}/u.test(t) && words(t).every(plain));
  return w.length && w.length <= 6 && strong ? s : null;
}
// (a YAML value: quoted, up to its closing quote; plain, without a trailing " # comment")
const yamlScalar = v => { v = v.trim(); const q = v[0]; if (q === '"' || q === "'") { const e = v.indexOf(q, 1); return e > 0 ? v.slice(1, e) : v.slice(1); } return v.replace(/\s+#.*$/, ''); };
function yamlValues(text, out) {
  let listKey = null;
  for (const l of text.split(/\r?\n/)) {
    const kv = l.match(/^\s*(?:-\s+)?([^:#\s][^:#]*?)\s*:\s*(.*)$/), li = l.match(/^\s*-\s+(.+)$/);
    if (kv && !/^\s*-\s+[^:]*$/.test(l)) { listKey = kv[2].trim() ? null : (fieldKey(kv[1]) ? kv[1] : null); if (kv[2].trim() && fieldKey(kv[1])) out.push([kv[1], yamlScalar(kv[2])]); }
    else if (li && listKey) out.push([listKey, yamlScalar(li[1])]);
  }
}
function csvRows(text, sep) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true; else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
function dataValues(f, text) {
  const out = []; if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1); // (a UTF-8 byte-order mark first breaks JSON.parse)
  if (/\.json$/i.test(f)) {
    const walk = (v, key) => { if (Array.isArray(v)) v.forEach(x => walk(x, key)); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k); else if (typeof v === 'string' && key && fieldKey(key)) out.push([key, v]); };
    walk(JSON.parse(text), null);
  } else if (/\.[ct]sv$/i.test(f)) {
    const [head = [], ...rows] = csvRows(text, /\.tsv$/i.test(f) ? '\t' : ','), cols = head.map((h, i) => fieldKey(h) ? i : -1).filter(i => i >= 0);
    for (const r of rows) for (const i of cols) out.push([head[i], r[i]]);
  } else if (/\.md$/i.test(f)) { const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/); if (m) yamlValues(m[1], out); }
  else yamlValues(text, out);
  return out;
}
// (the rules' own fingerprint: a change to the fields or the value rules refreshes the cache)
// (everything a name decision reads: the word lists, the engine docs' lowercase words and the functions' source)
let rulesMemo = null;
const dataRules = () => rulesMemo ||= createHash('sha1').update([[...FIELDS].join(' '), [...ORDINARY].join(' '), [...HANDLE_KEYS, ...BUSINESS_KEYS].join(' '),
  EVERYDAY, [...COMMON].sort().join(' '), [...engineText().lower].sort().join(' '), DATA_EXT, SCALAR, dataValue, keyIs, yamlScalar, yamlValues, csvRows, dataValues,
  distinctive, words, norm].map(String).join('\n')).digest('hex').slice(0, 12);
// (a Set of word runs, never one regex of every name: tens of thousands of names stay fast and can't overflow. The
// same words as the typed-terms matcher: whole word parts, a plural or a number after the last word)
function nameSet(terms) {
  const by = new Map(); for (const t of terms) { const p = norm(t); if (p) { const n = p.split(' ').length; if (!by.has(n)) by.set(n, new Set()); by.get(n).add(p); } }
  if (!by.size) return null;
  const stems = w => { const out = [w], d = w.match(/^(.*\D)\d+$/); if (d) out.push(d[1]);
    if (/es$/.test(w) && /(?:s|x|z|ch|sh)$/.test(w.slice(0, -2))) out.push(w.slice(0, -2)); else if (/s$/.test(w) && !/(?:s|x|z|ch|sh)$/.test(w.slice(0, -1))) out.push(w.slice(0, -1)); return out; };
  return l => {
    const s = unlink(l), lf = looseForm(s); // (data names are flags only, so the loose form joins them)
    for (const form of lf ? [...caseForms(s), lf] : caseForms(s)) {
      const toks = form.split(' ').filter(Boolean);
      for (const [n, set] of by) for (let i = 0; i + n <= toks.length; i++) {
        const head = toks.slice(i, i + n - 1).join(' ');
        if (stems(toks[i + n - 1]).some(w => set.has(head ? `${head} ${w}` : w))) return true;
      }
    }
    return false;
  };
}
// (any failure in the data pass only adds a neutral note: an error message can hold the names themselves)
function dataMatcher(root, notes) {
  try {
    const m = dataNames(root, notes);
    return m ? sig(l => { try { return m(l); } catch { return false; } }, 'data', m.sig) : null;
  } catch { notes.push('private data check skipped: it failed (details withheld, they may name private data)'); return null; }
}
function dataNames(root, notes) {
  const ignored = r => gitText(r, ['-c', 'core.quotepath=off', 'ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--', 'data', 'profiles']).split('\0').filter(Boolean);
  // (a worktree has no copy of the ignored data: the main folder's counts, even when a tracked data/README.md is here)
  let base = root, listed = ignored(root); const main = listed.length ? null : mainFolder(root);
  if (main) { base = main; listed = ignored(main); }
  const pd = privateDirOf(root), files = listed.map(f => path.join(base, f));
  // (its own lists are .txt, or items.md with no front matter, so they never give data names)
  try { for (const f of fs.readdirSync(pd, { recursive: true })) files.push(path.join(pd, String(f))); } catch { }
  const src = files.filter(f => DATA_EXT.test(f)); let skipped = 0, bad = 0;
  if (src.length > DATA_MAX) { notes.push(`private data: ${src.length - DATA_MAX} file(s) past the first ${DATA_MAX} skipped`); src.length = DATA_MAX; }
  const stats = src.map(f => { try { const s = fs.statSync(f); return s.isFile() ? [f, s] : null; } catch { return null; } }).filter(Boolean);
  const lists = ['generic.txt', 'allow.txt'].map(n => { try { const s = fs.statSync(path.join(pd, n)); return `${n}|${s.size}|${s.mtimeMs}`; } catch { return n; } });
  const key = `${dataRules()}:${[...lists, ...stats.map(([f, s]) => `${f}|${s.size}|${s.mtimeMs}`)].join(';')}`;
  const state = where(base)('tools/hooks/state/data-terms.json'), c = readJSON(state);
  let terms;
  if (c.key === key && Array.isArray(c.terms)) { terms = c.terms; if (c.notes) notes.push(...c.notes); }
  else {
    const found = new Set(), own = [];
    for (const [f, s] of stats) {
      if (s.size > DATA_BYTES) { skipped++; continue; }
      try { for (const v of dataValues(f, fs.readFileSync(f, 'utf8'))) { const d = dataValue(v[1], v[0]); if (d) found.add(d); } } catch { bad++; }
    }
    if (skipped) own.push(`private data: ${skipped} file(s) over 1 MB skipped`);
    if (bad) own.push(`private data: ${bad} file(s) could not be read: skipped`);
    const drop = new Set([...listFile(path.join(pd, 'generic.txt'), notes, 'the generic list'), ...listFile(path.join(pd, 'allow.txt'), notes, 'the allow list')].map(norm));
    terms = [...found].filter(t => !drop.has(norm(t))); notes.push(...own);
    if (base === root) try { fs.mkdirSync(path.dirname(state), { recursive: true }); fs.writeFileSync(state, JSON.stringify({ key, terms, notes: own })); } catch { }
  }
  return sig(nameSet(terms), 'names', [...terms].sort());
}

// The project's private names as one matcher ('refuse', 'flag' or null): the typed lists and the items list
// (refuseOnly: the history count needs only refusals, and the run-together search (flags only) was most of its time)
function privateMatcher(root, cfg, notes, refuseOnly = false, deep = true) {
  const typed = [].concat(cfg.forbiddenTerms || [], listFile(privateTermsListFile(root), notes, '.private-terms'));
  if (cfg.privateTermsFile) typed.push(...listFile(String(cfg.privateTermsFile).replace(/^~(?=[\\/])/, homeDir()), notes, 'the private terms file'));
  else if (fs.existsSync(path.join(root, '.starter-template')) && homeDir()) typed.push(...listFile(path.join(homeDir(), '.anzuelo', 'private-terms.txt'), notes, 'the private terms file'));
  const tm = termsMatcher(typed, { refuseOnly, deep }), im = itemsMatcher(privateDirOf(root), notes, refuseOnly, false, deep);
  // (deep is in the signature, so the name cache never hands a run without the deep form's results to one with it)
  // (joins: whether joining line a with the lines after it (b) can find what the lines alone don't. Each line is read
  // with every separator, space and case change taken out, so each spelling the matchers know (camel, dotted, hyphened,
  // plural, possessive) still holds a name's words. A join can only find a name whose words are all there, split
  // between a and b, or whole on one side when a word with two case changes sits on either (a neighbor's case changes
  // how a word is read). Oversight, 2026-12-17: joins were 4.8 s of the 6.9 s cold check; publish-safe-test compares
  // this with joining every line)
  // (a symbol term's words: its letters and digits, as words() reads them (found under any marks, a path written with
  // other slashes, a link cut out), plus each piece of symbols only, found raw. Lesson (two reviews): its raw pieces
  // missed "V:/My" for "V:\My" and a link inside the line; words() alone dropped a piece of symbols)
  const symWords = x => [...words(x), ...straight(x.trim().toLowerCase()).split(/\s+/).filter(p => p && !words(p).length)]; // (a piece words() reads as nothing, symbols or letters norm drops ("ͺ", "ﾞ"), is found raw. Lesson (a review))
  // (a typed term's words as termsMatcher reads it: curly quotes straightened first, so "Mo‘s" is "mo". Lesson (a review))
  const all = [...typed.map(x => straight(String(x).trim())).map(x => SYM.test(x) ? symWords(x) : words(x)), ...(im?.names || []).map(words)], names = all.filter(w => w.length && w.length < 31), long = all.length > names.length + all.filter(w => !w.length).length;
  // (the line's letters four ways, so no reading drops one: norm's (it cuts an apostrophe tail: "Qui'll" as "qui"), raw
  // lowercase, each letter run lowercased alone (a final sigma), and compatibility-folded (full-width letters,
  // ligatures); then the raw text with only spaces out, for a symbol term's pieces. Lesson (two reviews): a word cut by
  // norm, a sigma read by its neighbor and a piece of symbols each lost a join)
  // (each reading of the line as written and with its links cut out, as the matchers read it. Lesson (a review): a link
  // inside a word, "Quill[](zz)mere", and a case-mixed word behind a link were read only as written)
  // (for an ASCII line the run-by-run and compatibility readings equal plain lowercase, and a line with no link has one
  // form, so those readings are skipped: they are the gate's own cost)
  const reads = v => { const lo = v.toLowerCase(), r = [norm(v), lo]; if (!ASCII_ONLY.test(v)) r.push(v.replace(/\p{L}+/gu, w => w.toLowerCase()), v.normalize('NFKC').toLowerCase());
    return [...r.map(x => x.replace(/[^\p{L}\p{N}]/gu, '')), straight(lo).replace(/\s+/g, '')]; };
  const has = l => { const u = unlink(l), f = (u === l ? reads(l) : [...reads(l), ...reads(u)]).join(' '); return { m: MIXED.test(l) || MIXED.test(u), o: /\[[^\]]*$|\]\([^)]*$/.test(l), w: names.map(ws => ws.reduce((b, w, i) => f.includes(w) ? b | 1 << i : b, 0)) }; };
  // (o: a line that ends inside a markdown link ("[" or "](" not closed): the link may run over into the next line, and cutting it out of the
  // joined text can bring a name's halves together, so such a join is always tried. Lesson (a review): "Quill[](" then
  // ")mere Lamp")
  const joins = (a, b) => long || a.o || b.some(r => r.o) || names.some((ws, i) => { const full = (1 << ws.length) - 1, x = a.w[i], y = b.reduce((o, r) => o | r.w[i], 0);
    return (x | y) === full && (x && y || (x === full || y === full) && (a.m || b.some(r => r.m))); });
  const can = Object.assign(l => has(l), { joins });
  return Object.assign(sig(l => worst(tm ? tm(l) : null, im ? im(l) : null), 'private', tm?.sig ?? null, im?.sig ?? null, deep), { can });
}
const config = root => ({ ...DEFAULTS, ...readJSON(where(root)('tools/hooks/config.json')) });
// (a path's words, with %XX escapes decoded first: "quillmere%20lamp.md" names the same thing as "quillmere lamp.md")
const pathWords = f => { let s = String(f); try { s = decodeURIComponent(s); } catch { } return s.replace(/[-_./\\]+/g, ' '); };
const shownName = f => f.replace(/\n/g, '\\n').replace(/\r/g, '\\r'); // (a file name with a line break stays one line)

// The project's files whose own path names a private item, in git's order (git ls-files): the one list behind every
// #n label, in the commit check, the audit and --names alike
// (tracked files first, then untracked ones git doesn't ignore: the audit's sweeps list those too)
function privatePaths(root, term) {
  const ls = extra => gitText(root, ['-c', 'core.quotepath=off', 'ls-files', '-z', ...extra]).split('\0').filter(f => f && term(pathWords(f)));
  return [...ls([]), ...ls(['--others', '--exclude-standard'])];
}
const label = n => `(private-named file #${n}; list them with: node tools/hooks/publish.mjs --names)`;
// (a path is private-named by a typed term or item, or by a name from the private data: one numbering for both)
const namedPath = (root, term) => { const dm = dataMatcher(root, []); return l => term(l) || (dm ? dm(l) : false); };
const UNNUMBERED = '(a private name)';

// For the audit and public-copy: each printed line with every occurrence of a private path (exact string, spaces
// included, with or without :line) replaced by its --names label, longest first so one path inside another never
// splits it. Then whatever is left that holds a private name (a broken-link target, a basename, a relative form) is
// replaced word by word with an unnumbered label.
export function privateNameMasker(root) {
  root = path.resolve(root);
  const term = privateMatcher(root, config(root), []), list = privatePaths(root, namedPath(root, term));
  const byLength = list.map((p, i) => [p, label(i + 1)]).sort((a, b) => b[0].length - a[0].length);
  // (a trailing ":4" or end punctuation stays outside the label)
  const core = tok => tok.replace(/(?::\d+)*[:.,]*$/, '');
  return line => {
    let s = byLength.reduce((x, [p, lb]) => x.split(p).join(lb), String(line))
      .replace(/[^\s'"`()<>,;]+/g, tok => { const p = core(tok); return p && term(pathWords(p)) ? `${UNNUMBERED}${tok.slice(p.length)}` : tok; });
    // (a name spread over spaced words outside a known path, "../quillmere lamp.md": the shortest run of 2 to 5 words
    // that holds it is replaced, until the line is clean)
    for (let guard = 0; guard < 20 && term(pathWords(s)); guard++) {
      const toks = [...s.matchAll(/[^\s'"`()<>,;]+/g)]; let hit = null;
      for (let n = 2; n <= 5 && !hit; n++) for (let i = 0; i + n <= toks.length && !hit; i++) {
        const a = toks[i].index, last = toks[i + n - 1], b = last.index + core(last[0]).length, span = s.slice(a, b);
        if (!span.includes(UNNUMBERED) && term(pathWords(span))) hit = [a, b];
      }
      if (!hit) break; s = `${s.slice(0, hit[0])}${UNNUMBERED}${s.slice(hit[1])}`;
    }
    return s;
  };
}

// (public-copy checks the copy as written, with the project's lists: a file it cannot read as text (binary, over the
// size limit, not UTF-8) is listed to check, never passed in silence; a link is checked by public-copy, not read)
const COPY_MAX = 2 << 20, utf8 = new TextDecoder('utf-8', { fatal: true });
function copyContents({ dir, names, links = new Set() }) {
  const files = [], unread = [];
  for (const f of names) {
    if (links.has(f)) continue;
    let b = null; try { const st = fs.lstatSync(path.join(dir, f)); if (st.isFile() && st.size <= COPY_MAX && !BINARY.test(f)) b = fs.readFileSync(path.join(dir, f)); } catch { }
    let s = null; try { if (b && !b.includes(0)) s = utf8.decode(b); } catch { }
    if (s === null) { unread.push(f); continue; }
    files.push([f, s.split(/\r?\n/).map((l, i) => ({ n: i + 1, l }))]);
  }
  return { names, files, unread };
}

// The engine code an upgrade shipped into a project (tools/hooks/state/engine-shipped.json, by blob id in its git):
// f -> its lines, null for engine code with no shipped text on record (or a blob gc took), undefined for anything else
// and in the starter itself, which judges its own engine in full.
export const ENGINE_SHIPPED = /^(tools\/[^/]+\.mjs|tools\/hooks\/.+\.mjs|\.githooks\/[^/]+|skills\/[^/]+\/[^/]+\.md)$/;
function shippedLines(root) {
  if (fs.existsSync(path.join(root, '.starter-template'))) return () => undefined;
  let rec = {}; try { rec = JSON.parse(fs.readFileSync(path.join(root, 'tools/hooks/state/engine-shipped.json'), 'utf8')).files || {}; } catch { }
  const seen = new Map();
  return f => {
    // (only engine ground qualifies, whatever the record names: a record naming a project doc never hides it. Review,
    // 2026-12-13. The engine's tools and skills count too: 2026-12-20, a project's data names flagged unchanged lines of
    // its tools/*.mjs and an engine skill, text that is already public)
    // (outside the hooks, a file is engine code only when the record names it: a project's own tools/x.mjs is not
    // labelled "engine code with no shipped text". Review, 2026-12-20)
    if (!ENGINE_SHIPPED.test(f) || (!/^(tools\/hooks\/.+\.mjs|\.githooks\/[^/]+)$/.test(f) && !Object.hasOwn(rec, f))) return undefined;
    if (!seen.has(f)) { const r = /^[0-9a-f]{40,64}$/.test(rec[f] || '') ? git(root, ['cat-file', 'blob', rec[f]], { encoding: 'utf8' }) : null; seen.set(f, r?.status === 0 ? new Set(r.stdout.split(/\r?\n/)) : null); }
    return seen.get(f);
  };
}

// (deep: false only for the end check's own audit run, a whole-tree sweep where the deep form's cold cost (about 1 s on
// the starter) would land on a hook; the commit check, the release gate and an audit run by hand keep it. Oversight,
// 2026-12-17)
export function publishCheck({ root, staged = false, message = '', files: withFiles = true, log = '', sid, copy = null, deep = true, joinAll = false } = {}) {
  root = path.resolve(root);
  const cfg = config(root), notes = [];
  const refuse = cfg.publishable === false ? 'warn' : 'refuse', lvl = l => l === 'refuse' ? refuse : l;
  const term = privateMatcher(root, cfg, notes, false, deep), dm = dataMatcher(root, notes); // (data-derived names flag only: Task 3b)
  // (a private note's own sentences count as the user's words: pasted into a tracked file, they are a quote of it)
  const user = userRuns(root, notes, log), noteRuns = new Set(runsOf(privateNotesText(root))), asked = staged || message ? askedRuns(root, sid) : new Set(), hits = [];
  const { names, files, unread = [] } = copy ? copyContents(copy) : withFiles ? contents(root, staged) : { names: [], files: [] };
  for (const f of unread) hits.push({ file: f, line: null, kind: 'unread', level: 'flag' });
  // (a link ships its target's text: checked like a file name. Lesson (a review): a link to a private-named file shipped)
  for (const [f, t] of copy?.links instanceof Map ? copy.links : []) { const x = term(pathWords(t)) || term(t); if (x) hits.push({ file: f, line: null, kind: 'linkname', level: lvl(x) }); else if (dm?.(pathWords(t))) hits.push({ file: f, line: null, kind: 'linkname', level: 'flag' }); }
  const named = new Map(); for (const f of names) { const t = term(pathWords(f)); if (t) named.set(f, t); }
  for (const [f, t] of named) hits.push({ file: f, line: null, kind: 'path', level: lvl(t) });
  const dataNamed = new Set(names.filter(f => !named.has(f) && dm?.(pathWords(f))));
  for (const f of dataNamed) hits.push({ file: f, line: null, kind: 'datapath', level: 'flag' });
  const nc = !staged && !copy && withFiles && !joinAll ? nameCache(root, term, dm, refuse) : null, shipped = shippedLines(root);
  for (let [f, rows, id] of files) {
    if (/^\.private-terms$/.test(f) || FORBID_EXEMPT.test(f)) continue;
    // (an engine file in a project is judged only on the lines that differ from the text the engine shipped; with no
    // shipped text on record it is checked in full and its hits say so. Lesson (a project, 2026-12-13): the engine's
    // own code and test fixtures were listed as the project's private data and quotes)
    const sh = shipped(f), at1 = hits.length; if (sh) { rows = rows.filter(r => !sh.has(r.l.replace(/\r$/, ''))); id = null; }
    const got = LICENSES.test(f) || !id ? null : nc?.get(id);
    if (got) for (const [n, kind, level] of got) hits.push({ file: f, line: n, kind, level });
    else if (!LICENSES.test(f)) { const at0 = hits.length;
      // (a name split over up to 3 lines, as the quote check joins them, is reported at its first line when the join
      // finds more than its lines do alone; joined even when a line already flags on its own)
      const own = rows.map(r => term(r.l)), can = joinAll ? null : rows.map(r => term.can(r.l));
      rows.forEach(({ n, l }, k) => {
        // (a join counts only when it needs this line: a name wholly on the next lines is theirs)
        let t = own[k], text = l, rest = '';
        for (let j = 1; j <= 2 && rows[k + j]?.n === n + j; j++) {
          text += ` ${rows[k + j].l}`; rest += ` ${rows[k + j].l}`; if (can && !term.can.joins(can[k], can.slice(k + 1, k + j + 1))) continue;
          const got = term(text);
          if (RANK[got] > RANK[worst(...own.slice(k, k + j + 1), j > 1 ? term(rest) : null)]) t = worst(t, got);
        }
        if (t) hits.push({ file: f, line: n, kind: 'item', level: lvl(t) });
        else if (dm?.(l)) hits.push({ file: f, line: n, kind: 'data', level: 'flag' });
      });
      if (id) nc?.set(id, hits.slice(at0).map(h => [h.line, h.kind, h.level]));
    }
    // (at commit time a run the file's committed version already holds is no new quote: git can list an unchanged or
    // barely touched line as added. Lesson (a review): a note quoting committed text refused every later edit there)
    let qs = quotes(rows, user, asked, null, noteRuns);
    if (qs.length && staged) qs = quotes(rows, user, asked, new Set(runsOf(gitText(root, ['show', `HEAD:${f}`]).split(/\r?\n/).map(l => unlink(straight(l))).join('\n'))), noteRuns);
    // (only the commit check sees which way a note's words went (its added lines): the audit and public-copy flag them.
    // Oversight, 2026-12-09)
    for (const q of qs) hits.push({ file: f, line: q.line, kind: 'quote', level: q.words >= REFUSE_AT && !q.asked && (staged || !q.note) ? refuse : 'flag' });
    const tl = transcriptLine(rows); if (tl) hits.push({ file: f, line: tl, kind: 'transcript', level: 'flag' });
    if (sh === null) for (const h of hits.slice(at1)) h.engineFull = true;
  }
  nc?.save();
  if (message) {
    const rows = message.split(/\r?\n/).map((l, i) => ({ n: i + 1, l }));
    for (const { n, l } of rows) { const t = term(l); if (t) hits.push({ file: '(commit message)', line: n, kind: 'message', level: lvl(t) }); else if (dm?.(l)) hits.push({ file: '(commit message)', line: n, kind: 'data', level: 'flag' }); }
    for (const q of quotes(rows, user, asked, null, noteRuns)) hits.push({ file: '(commit message)', line: q.line, kind: 'message', level: q.words >= REFUSE_AT && !q.asked ? refuse : 'flag' });
  }
  // (a file whose own name is private is shown by its place in that list, never by its name: here and in the audit)
  // (numbered as --names lists them; a staged name git doesn't list yet comes after)
  const order = privatePaths(root, l => term(l) || dm?.(l)); for (const f of [...named.keys(), ...dataNamed]) if (!order.includes(f)) order.push(f);
  for (const h of hits) h.place = `${named.has(h.file) || dataNamed.has(h.file) ? label(order.indexOf(h.file) + 1) : shownName(h.file)}${h.line ? `:${h.line}` : ''}`;
  const KIND = { data: 'names something from the private data (check this)', datapath: 'file name names something from the private data (check this)',item: 'names a private item',path: 'private item in the file name', message: 'private item or quote in the commit message', quote: "quotes the user's own words (their messages or a private note)", transcript: 'looks like pasted third-party text (check this)', unread: 'not checked: binary, too large or not text (check this by hand)', linkname: 'link target names a private item' };
  const n = l => hits.filter(h => h.level === l).length;
  const text = [...(hits.length ? [`publish check: ${n('refuse')} refused, ${n('flag')} to check, ${n('warn')} warning(s) (places only; the private text is not shown)`, ...hits.map(h => `- ${h.place} ${KIND[h.kind]}${h.engineFull ? ' (engine code with no shipped text on record: checked in full)' : ''}${h.level === 'refuse' || h.level === 'warn' ? ` [${h.level}]` : ''}`)] : []), ...notes.map(x => `publish check: ${x}`)].join('\n');
  return { hits, notes, text, secretNames: order };
}

// REQ: publish-safe. At commit time (git-guard.mjs): places are shown, never the private text; a refusal stops the commit
export function commitGate(opts) {
  const root = gitText(process.cwd(), ['rev-parse', '--show-toplevel']).trim() || process.cwd();
  const r = publishCheck({ root, ...opts });
  // (silent unless it refuses or flags: the notes on a missing history or private half are for the audit and
  // public-copy, never a notice during work. Rule 18; oversight, 2026-12-08)
  if (r.hits.length) console.error(r.text.split('\n').filter(l => !r.notes.some(x => l.endsWith(x))).join('\n'));
  if (r.hits.some(h => h.level === 'refuse')) { console.error('commit rejected (publish-safe): move each refused part to the private half (or write it in generic words), then commit again.'); process.exit(1); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = gitText(process.cwd(), ['rev-parse', '--show-toplevel']).trim() || process.cwd();
  // (a new private note: its link path for the tracked file, named by date and random letters, never by its subject)
  const ni = process.argv.indexOf('--new-note');
  if (ni > 0) { console.log(newNote(root, process.argv.slice(ni + 1).join(' '))); process.exit(0); }
  if (process.argv.includes('--names')) { privatePaths(root, namedPath(root, privateMatcher(root, config(root), []))).forEach((f, i) => console.log(`#${i + 1} ${shownName(f)}`)); process.exit(0); } // (asked for by the user, on their own screen)
  // (the upgrade offer: each place to move with its private target, and how many earlier commits hold refused text;
  // places and counts only, never the text. The files move one by one with the user's OK: docs/playbooks/engine.md)
  if (process.argv.includes('--move-list')) {
    const r = publishCheck({ root }), pr = path.relative(root, privateDirOf(root)).split(path.sep).join('/') || 'private';
    const named = new Set(r.secretNames), out = r.hits.map(h => `- ${h.place} [${h.level}] -> ${named.has(h.file) ? `${pr}/ (same path, by its --names label)` : `${pr}/${shownName(h.file)}`}`);
    console.log(out.length ? `move list: ${out.length} place(s); move each only with the user's OK (the whole file, or its private part into a private note), then run this again:\n${out.join('\n')}` : 'move list: nothing to move.');
    // (bounded: a time limit and a 256 MiB cap end in "not checked (<why>)", never a hang or a crash; names come
    // unquoted, renames and new files listed, so a name outside "+++ b/" counts too. Lessons (a review))
    const term = privateMatcher(root, config(root), [], true), log = git(root, ['-c', 'core.quotePath=false', 'log', '-p', '-U0', '-M', '--summary', '--no-color', '--no-ext-diff', '--format=%x00%H'], { encoding: 'utf8', maxBuffer: 256 << 20, timeout: Number(process.env.ANZUELO_MOVELIST_TIMEOUT_MS) || 60000 });
    if (log.error || log.status !== 0) console.log(`history: not checked (${log.error?.code || `git exit ${log.status}`}).`);
    else {
      // (ids only: the owner needs them to decide about history; the text is never shown)
      // (term() once per distinct line: most history lines repeat. Inside a hunk every "+" line is content, even "+++")
      const seen = new Map(), t = s => { if (!seen.has(s)) seen.set(s, term(s)); return seen.get(s); };
      const NAME = /^(?:diff --git |rename to |copy to |\+\+\+ b\/| (?:create|delete) mode \d+ )(.*)$/;
      const hit = c => { let hunk = false; for (const l of c.split('\n')) {
        if (l.startsWith('diff --git ')) hunk = false; else if (l.startsWith('@@')) { hunk = true; continue; }
        if (hunk && l.startsWith('+')) { if (t(l.slice(1)) === 'refuse') return true; continue; }
        const m = hunk ? null : NAME.exec(l); if (m && t(pathWords(m[1])) === 'refuse') return true;
      } return false; };
      const ids = String(log.stdout).split('\0').filter(Boolean).filter(hit).map(c => c.slice(0, 12));
      console.log(ids.length ? `history: ${ids.length} commit(s) hold refused text (${ids.slice(0, 20).join(' ')}${ids.length > 20 ? ' ...' : ''}). Moving files does not remove it from history; rewriting history is the owner's decision.` : 'history: no commit holds refused text.');
    }
    process.exit(0);
  }
  const r = publishCheck({ root, staged: process.argv.includes('--staged') });
  if (r.text) console.log(r.text);
  // (--flags-too: a flag fails it as well, for the release push: a "check this" line nobody reads before a public push
  // is how a private path got out. A false flag is waived in the private lists, never by leaving this off. 2026-12-17)
  process.exit(r.hits.some(h => h.level === 'refuse' || (process.argv.includes('--flags-too') && h.level === 'flag')) ? 1 : 0);
}
