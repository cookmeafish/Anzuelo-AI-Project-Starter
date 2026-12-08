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
import { DEFAULTS, privateTermsListFile, homeDir, FORBID_EXEMPT } from './settings.mjs';
import { resolver } from './paths.mjs';

const ENGINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const VERSION = 3; // (in the quote cache's key: a cache from an older way of cutting runs is rebuilt)
export const RUN = 6, REFUSE_AT = 8; // (words in a quote run: flagged from 6, refused from 8 distinctive words)
export const TRANSCRIPT_LINES = 3; // (timestamped speaker lines in a row that read as a pasted transcript)
const FUNCTION_WORDS = 'a an the and or but if of to in on at by for with from as is are was were be been it its this that these those i me my we our you your he she they them his her their not no do does did so than then there here what which who when where how all any each both some such can will would should could just only also very about into over after before up down out off again now';
const DATES = 'monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december today tomorrow yesterday week month year';
// (a short list of everyday words a private item can share; a single-word item that is one only flags. With the
// engine's own vocabulary below, no dictionary dependency is needed)
const EVERYDAY = 'todo done call note notes list item items plan task tasks home house kitchen garden office room door table chair bed car bank shop store market target grace hope joy faith rose lily daisy apple orange lemon bread milk water coffee tea dinner lunch breakfast school work team family friend mother father sister brother baby dog cat bird fish book books paper letter phone email money price sale gift party game games music song movie film photo picture story news report doctor nurse church park beach river lake road street city town country world state north south east west spring summer autumn fall winter morning evening night light dark red blue green black white gold silver star sun moon fire stone wood iron glass paint color design project code test data file files user users people name names'.split(' ');
const COMMON = new Set(`${FUNCTION_WORDS} ${DATES}`.split(' '));
const LICENSES = /^(LICENSE|LICENSE\.md|LICENSE\.txt|COPYING)$/; // (only the project's own license names its copyright holder on purpose)
const BINARY = /\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|woff2?|ttf|mp[34]|mov|wasm|sqlite|db|xlsx?|docx?|bin)$/i; // (not read: a known gap)

const git = (root, args, opts = {}) => spawnSync('git', args, { cwd: root, maxBuffer: 1 << 30, ...opts });
const gitText = (root, args) => String(git(root, args, { encoding: 'utf8' }).stdout || '');
const readJSON = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
export const norm = s => String(s).replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const words = s => norm(s).split(' ').filter(Boolean);
const distinctive = w => !COMMON.has(w) && !/^\d+$/.test(w) && w.length >= 3;
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SUFFIX = '(?:e?s|\\d+)?'; // (a plural or a number after the name still counts)
// The main folder of a git worktree ('' in the main folder itself): git-ignored files live only there
const mainFolder = root => { const m = gitText(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']).trim(); const d = m ? path.dirname(m) : ''; return d && path.resolve(d) !== path.resolve(root) ? d : ''; };
// The project's engine files as the engine finds them (split layout: .anzuelo/local, or state kept outside the project)
const where = root => { const r = path.resolve(root), split = fs.existsSync(path.join(r, '.anzuelo', 'engine')); return resolver({ ENGINE: split ? path.join(r, '.anzuelo', 'engine') : r, PROJECT: r, LOCAL: split ? path.join(r, '.anzuelo', 'local') : r }).where; };
// The project's private half: .anzuelo/local/private when the engine is split, else private/ (git-ignored); in a
// worktree, the main folder's
export function privateDirOf(root) {
  const own = fs.existsSync(path.join(root, '.anzuelo', 'engine')) ? path.join(root, '.anzuelo', 'local', 'private') : path.join(root, 'private');
  if (fs.existsSync(own)) return own;
  const m = mainFolder(root); return m ? path.join(m, path.relative(root, own)) : own;
}
const listFile = (f, notes, what) => { try { return fs.readFileSync(f, 'utf8').split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#')); } catch (e) { if (e.code !== 'ENOENT') notes.push(`${what} could not be read: skipped`); return []; } };

// One matcher for typed terms, in the commit check and the audit's sweeps alike (oversight, 2026-12-08: the stronger
// one). A term of 6+ letters matches anywhere, even inside a longer word or camelCase; a shorter one as a whole word,
// joined by - or _ or split by camelCase, with a plural or a number after it.
// A term with a symbol (C++, F#) matches only as written: normalizing it away matched a different term.
export function termsMatcher(terms) {
  const all = [...new Set(terms.map(s => String(s).trim()).filter(Boolean))]; if (!all.length) return null;
  const sym = all.filter(x => /[^\p{L}\p{N}\s._-]/u.test(x)).map(x => x.toLowerCase()), t = all.filter(x => !/[^\p{L}\p{N}\s._-]/u.test(x));
  if (!t.length) return l => sym.some(x => String(l).toLowerCase().includes(x));
  const longT = t.filter(x => norm(x).replace(/ /g, '').length >= 6), shortT = t.filter(x => !longT.includes(x));
  const raw = longT.map(x => x.toLowerCase()), flat = longT.map(x => norm(x).replace(/ /g, ''));
  const re = shortT.length ? new RegExp(`(?:^| )(?:${shortT.map(x => esc(norm(x))).join('|')})${SUFFIX}(?= |$)`) : null;
  return l => { const s = String(l), low = s.toLowerCase(); if (raw.some(x => low.includes(x)) || sym.some(x => low.includes(x))) return true; const n = norm(s); return flat.some(x => n.replace(/ /g, '').includes(x)) || !!(re && re.test(n)); };
}

// The private half's items: items.md or items.txt at its top. A line is a bullet, a numbered line, a table row or a
// plain line; "Name: description" and "Name | ..." give the name. An item needs a distinctive word (not a common word,
// a weekday, a month or a number). Up to 4 words it matches as a phrase; longer, when all its distinctive words appear.
// A single-word item that is an everyday word only flags. Items listed in generic.txt (reviewed, generic) never count.
function itemsMatcher(pd, notes) {
  if (!fs.existsSync(pd)) { notes.push('no private half: only the typed private lists were checked'); return null; }
  const files = ['items.md', 'items.txt'].map(n => path.join(pd, n)).filter(f => fs.existsSync(f));
  if (!files.length) { notes.push('no items list in the private half (items.md): only the typed private lists were checked'); return null; }
  const generic = new Set(listFile(path.join(pd, 'generic.txt'), notes, 'the generic list').map(norm)), vocab = engineVocab(), items = []; let skipped = 0;
  for (const f of files) for (const raw of listFile(f, notes, 'a private items file')) {
    if (/^\|?\s*:?-{3,}/.test(raw)) continue; // (a table's separator row)
    const cell = raw.startsWith('|') ? raw.split('|').map(c => c.trim()).find(Boolean) || '' : raw;
    const name = cell.replace(/^(?:[-*+]|\d+[.)])\s+(?:\[.\]\s+)?/, '').split(/\s[:|]\s|:\s|\|/)[0].trim();
    const w = words(name), d = w.filter(distinctive);
    if (!d.length || generic.has(norm(name))) { if (!generic.has(norm(name))) skipped++; continue; }
    const everyday = w.length === 1 && (EVERYDAY.includes(w[0]) || vocab.has(w[0]));
    items.push(w.length <= 4 ? { re: new RegExp(`(?:^| )${esc(w.join(' '))}${SUFFIX}(?= |$)`), level: everyday ? 'flag' : 'refuse' }
      : { all: d.map(x => new RegExp(`(?:^| )${esc(x)}${SUFFIX}(?= |$)`)), level: 'refuse' });
  }
  if (skipped) notes.push(`${skipped} items line(s) skipped: no distinctive word (a common word, a date or a number)`);
  if (!items.length) return null;
  return l => { const n = norm(l); let got = null; for (const it of items) if (it.re ? it.re.test(n) : it.all.every(r => r.test(n))) { if (it.level === 'refuse') return 'refuse'; got = 'flag'; } return got; };
}

// The user's own words, in full ("said"; older lines only have the short "prompt"), with pasted material, fenced and
// inline code, quoted ("> ") lines left out, and lines that look like code or error output (a stack line, "Error:",
// an indented or ;-ended line with code punctuation); ordinary sentences stay
const CODEISH = /^\s*at \S+ \(?\S+:\d+(:\d+)?\)?\s*$|^\s*\w*(Error|Exception):\s|^\s*(Traceback \(|npm ERR!)|^\s*File ".*", line \d+|^(\s{4,}|\t).*[=(){};]|[=(){}].*[;{}]\s*$|^\s*\$ \S/;
export function userText(s) {
  return String(s || '').replace(/<pasted_content[\s\S]*?<\/pasted_content>/g, '\n').replace(/```[\s\S]*?(```|$)/g, '\n').replace(/`[^`\n]*`/g, ' ')
    .split(/\r?\n/).filter(l => !/^\s*>/.test(l) && !CODEISH.test(l)).join('\n');
}
const runsOf = s => { const w = words(s), out = []; for (let i = 0; i + RUN <= w.length; i++) out.push(w.slice(i, i + RUN).join(' ')); return out; };

// The user's logged words as 6-word runs, cached beside the history (key: format version, size, time). In a worktree
// the main folder's history and cache are read, and nothing is written there.
function userRuns(root, notes, log) {
  const mine = log || where(root)('tools/hooks/state/history.jsonl');
  let h = mine; if (!log && !fs.existsSync(h)) { const m = mainFolder(root); if (m) h = where(m)('tools/hooks/state/history.jsonl'); }
  let st; try { st = fs.statSync(h); } catch { notes.push('quote check off: no history'); return new Set(); }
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
  const since = Date.parse(gitText(root, ['log', '-1', '--format=%cI']).trim()) || 0, out = new Set();
  let rows = []; try { rows = fs.readFileSync(tr, 'utf8').trim().split('\n'); } catch { }
  for (const l of rows) {
    let j; try { j = JSON.parse(l); } catch { continue; }
    if (j.type !== 'user' || (j.sessionId && j.sessionId !== sid) || (Date.parse(j.timestamp || '') || 0) <= since) continue;
    const c = j.message?.content, text = typeof c === 'string' ? c : Array.isArray(c) ? c.filter(x => x.type === 'text').map(x => x.text).join('\n') : '';
    for (const r of runsOf(userText(text))) out.add(r);
  }
  return out;
}

// The engine's own text (its rules, runbooks and skills): a run that is also there is the engine's, not the user's,
// and a word used there is an everyday word
let engineMemo = null;
function engineText() {
  if (engineMemo) return engineMemo;
  const runs = new Set(), vocab = new Set(), files = ['AGENTS.md', 'HOW-TO-USE.md'];
  for (const d of ['docs/playbooks', 'docs/checks', 'skills']) { try { for (const f of fs.readdirSync(path.join(ENGINE, d), { recursive: true })) if (/\.md$/.test(f) && !/user-requirements/.test(f)) files.push(path.join(d, f)); } catch { } }
  for (const f of files) { let t = ''; try { t = fs.readFileSync(path.join(ENGINE, f), 'utf8'); } catch { continue; } for (const r of runsOf(t)) runs.add(r); for (const w of words(t)) vocab.add(w); }
  return (engineMemo = { runs, vocab });
}
const engineVocab = () => engineText().vocab;

// Quote runs in numbered lines [{ n, l }]: [{ line, words, asked }] for each stretch of the user's words
function quotes(rows, user, asked) {
  if (!user.size && !asked.size) return [];
  const toks = []; for (const { n, l } of rows) for (const w of words(l)) toks.push({ w, n });
  const eng = engineText().runs, out = [], key = j => toks.slice(j, j + RUN).map(t => t.w).join(' ');
  const at = j => { const r = key(j); return (user.has(r) || asked.has(r)) && !eng.has(r); };
  for (let i = 0; i + RUN <= toks.length;) {
    if (!at(i)) { i++; continue; }
    let j = i; while (j + RUN <= toks.length && at(j + 1)) j++;
    const span = toks.slice(i, j + RUN), n = span.filter(t => distinctive(t.w)).length;
    let all = true; for (let k = i; k <= j; k++) if (!asked.has(key(k))) { all = false; break; }
    if (n >= RUN) out.push({ line: span[0].n, words: n, asked: all });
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
function contents(root, staged) {
  const names = gitText(root, staged ? [...DIFF, '--name-only', '-z'] : ['ls-files', '-z']).split('\0').filter(Boolean);
  if (!staged) return { names, files: names.filter(f => !BINARY.test(f)).map(f => { let b; try { b = fs.readFileSync(path.join(root, f)); } catch { return [f, []]; } if (b.includes(0)) return [f, []]; return [f, b.toString('utf8').split(/\r?\n/).map((l, i) => ({ n: i + 1, l }))]; }) };
  const out = git(root, [...DIFF, ...DIFF_TEXT]).stdout || Buffer.alloc(0), HEAD = Buffer.from('diff --git '), starts = [];
  if (out.subarray(0, HEAD.length).equals(HEAD)) starts.push(0);
  for (let i = out.indexOf(Buffer.from('\ndiff --git ')); i >= 0; i = out.indexOf(Buffer.from('\ndiff --git '), i + 1)) starts.push(i + 1);
  const pick = names.filter(f => !BINARY.test(f));
  if (starts.length === names.length) return { names, files: names.map((f, k) => [f, added(out.subarray(starts[k], starts[k + 1] ?? out.length))]).filter(([f]) => !BINARY.test(f)) };
  return { names, files: pick.map(f => [f, added(git(root, [...DIFF, ...DIFF_TEXT, '--', f]).stdout || Buffer.alloc(0))]) };
}

export function publishCheck({ root, staged = false, message = '', files: withFiles = true, log = '', sid } = {}) {
  root = path.resolve(root);
  const cfg = { ...DEFAULTS, ...readJSON(where(root)('tools/hooks/config.json')) }, notes = [];
  const refuse = cfg.publishable === false ? 'warn' : 'refuse', lvl = l => l === 'refuse' ? refuse : l;
  const typed = [].concat(cfg.forbiddenTerms || [], listFile(privateTermsListFile(root), notes, '.private-terms'));
  if (cfg.privateTermsFile) typed.push(...listFile(String(cfg.privateTermsFile).replace(/^~(?=[\\/])/, homeDir()), notes, 'the private terms file'));
  else if (fs.existsSync(path.join(root, '.starter-template')) && homeDir()) typed.push(...listFile(path.join(homeDir(), '.anzuelo', 'private-terms.txt'), notes, 'the private terms file'));
  const tm = termsMatcher(typed), im = itemsMatcher(privateDirOf(root), notes);
  const term = l => (tm && tm(l)) ? 'refuse' : im ? im(l) : null;
  const user = userRuns(root, notes, log), asked = staged || message ? askedRuns(root, sid) : new Set(), hits = [];
  const { names, files } = withFiles ? contents(root, staged) : { names: [], files: [] };
  const named = new Map(); for (const f of names) { const t = term(f.replace(/[-_./]+/g, ' ')); if (t) named.set(f, t); }
  for (const [f, t] of named) hits.push({ file: f, line: null, kind: 'path', level: lvl(t) });
  for (const [f, rows] of files) {
    if (/^\.private-terms$/.test(f) || FORBID_EXEMPT.test(f)) continue;
    if (!LICENSES.test(f)) for (const { n, l } of rows) { const t = term(l); if (t) hits.push({ file: f, line: n, kind: 'item', level: lvl(t) }); }
    for (const q of quotes(rows, user, asked)) hits.push({ file: f, line: q.line, kind: 'quote', level: q.words >= REFUSE_AT && !q.asked ? refuse : 'flag' });
    const tl = transcriptLine(rows); if (tl) hits.push({ file: f, line: tl, kind: 'transcript', level: 'flag' });
  }
  if (message) {
    const rows = message.split(/\r?\n/).map((l, i) => ({ n: i + 1, l }));
    for (const { n, l } of rows) { const t = term(l); if (t) hits.push({ file: '(commit message)', line: n, kind: 'message', level: lvl(t) }); }
    for (const q of quotes(rows, user, asked)) hits.push({ file: '(commit message)', line: q.line, kind: 'message', level: q.words >= REFUSE_AT && !q.asked ? refuse : 'flag' });
  }
  // (a file whose own name is private is shown by its place in that list, never by its name: here and in the audit)
  const order = [...named.keys()];
  for (const h of hits) h.place = `${named.has(h.file) ? `(file name #${order.indexOf(h.file) + 1} of the private-named files; list them with: node tools/hooks/publish.mjs --names)` : h.file}${h.line ? `:${h.line}` : ''}`;
  const KIND = { item: 'names a private item', path: 'private item in the file name', message: 'private item or quote in the commit message', quote: "quotes the user's own words", transcript: 'looks like pasted third-party text (check this)' };
  const n = l => hits.filter(h => h.level === l).length;
  const text = [...(hits.length ? [`publish check: ${n('refuse')} refused, ${n('flag')} to check, ${n('warn')} warning(s) (places only; the private text is not shown)`, ...hits.map(h => `- ${h.place} ${KIND[h.kind]}${h.level === 'refuse' || h.level === 'warn' ? ` [${h.level}]` : ''}`)] : []), ...notes.map(x => `publish check: ${x}`)].join('\n');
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
  const r = publishCheck({ root, staged: process.argv.includes('--staged') });
  if (process.argv.includes('--names')) { r.secretNames.forEach((f, i) => console.log(`#${i + 1} ${f}`)); process.exit(0); } // (asked for by the user, on their own screen)
  if (r.text) console.log(r.text);
  process.exit(r.hits.some(h => h.level === 'refuse') ? 1 : 0);
}
