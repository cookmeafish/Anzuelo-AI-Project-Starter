// Publish safety by design (plan publish-safe-by-design, Task 3): finds what must not leave the machine in a project's
// tracked files, or in a commit's added lines, file names and message. It prints places and counts only, never the
// private text.
//   refuse: a term from the typed private lists (forbiddenTerms, the private-terms list) or from the private half's
//           items list (items.md / items.txt at its top); a quote of the user's logged words of 8+ distinctive words
//   flag:   a 6-7 word quote, a quote of the current request (text the user asked to have written), and
//           transcript-shaped text (timestamped speaker lines): "check this"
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
const VERSION = 2; // (in the quote cache's key: a cache from an older way of cutting runs is rebuilt)
const RUN = 6, REFUSE_AT = 8; // (words in a quote run: flagged from 6, refused from 8 distinctive words)
const COMMON = new Set(('a an the and or but if of to in on at by for with from as is are was were be been it its this that these those i me my we our you your he she they them his her their not no do does did so than then there here what which who when where how all any each both some such can will would should could just only also very about into over after before up down out off again ' +
  'monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december today tomorrow yesterday todo done call note notes list item items plan task tasks').split(' '));
const LICENSES = /^(LICENSE|LICENSE\.md|LICENSE\.txt|COPYING)$/;
const BINARY = /\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|woff2?|ttf|mp[34]|mov|wasm|sqlite|db|xlsx?|docx?|bin)$/i; // (not read: a known gap) // (only the project's own license names its copyright holder on purpose)

const git = (root, args, opts = {}) => spawnSync('git', args, { cwd: root, maxBuffer: 1 << 30, ...opts });
const gitText = (root, args) => String(git(root, args, { encoding: 'utf8' }).stdout || '');
const readJSON = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
const norm = s => String(s).replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const words = s => norm(s).split(' ').filter(Boolean);
const distinctive = w => !COMMON.has(w) && !/^\d+$/.test(w) && w.length >= 3;
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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
// .private-terms entries, here and in the audit's sweep alike: never inside a longer word (a short entry matched inside
// license wording), but joined by - or _ yes (a slug)
export const plainTermsRe = terms => terms.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${terms.map(esc).join('|')})(?![\\p{L}\\p{N}])`, 'iu') : null;
const lines = f => { try { return fs.readFileSync(f, 'utf8').split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#')); } catch { return []; } };

// Refused terms. The typed lists match as the audit matches them (forbiddenTerms as whole words not joined by a hyphen,
// .private-terms as plain text). Items come only from the private half's items list, one per line or bullet: an item
// counts when it has a distinctive word (not a common word, a weekday, a month or a number) and, alone, 5+ letters.
// They match after normalizing, so a slug (quillmere-lamp) and camelCase (quillmereLamp) match too.
function matchers(root, cfg, notes) {
  const typed = [].concat(cfg.forbiddenTerms || []), sub = lines(privateTermsListFile(root)).map(s => s.toLowerCase());
  if (cfg.privateTermsFile) typed.push(...lines(String(cfg.privateTermsFile).replace(/^~(?=[\\/])/, homeDir())));
  else if (fs.existsSync(path.join(root, '.starter-template')) && homeDir()) typed.push(...lines(path.join(homeDir(), '.anzuelo', 'private-terms.txt')));
  const pd = privateDirOf(root), items = [];
  if (!fs.existsSync(pd)) notes.push('no private half: only the typed private lists were checked');
  else for (const n of ['items.md', 'items.txt']) {
    const f = path.join(pd, n); if (!fs.existsSync(f)) continue;
    try { for (const l of fs.readFileSync(f, 'utf8').split(/\r?\n/)) { const m = /^\s*(?:[-*]\s+(?:\[.\]\s+)?)?(.+?)\s*$/.exec(l); if (m && !m[1].startsWith('#')) items.push(m[1]); } }
    catch { notes.push('a private items file could not be read: skipped'); }
  }
  const ok = t => { const w = words(t), d = w.filter(distinctive); return w.length <= 4 && d.length >= 1 && (w.length > 1 || d[0].length >= 5); };
  const t = [...new Set(typed.map(String).filter(Boolean))], s = [...new Set(items.filter(ok).map(norm).filter(Boolean))];
  const word = t.length ? new RegExp(`(?<![\\p{L}\\p{N}_-])(?:${t.map(esc).join('|')})(?![\\p{L}\\p{N}_-])`, 'iu') : null;
  const named = s.length ? new RegExp(`(?:^| )(?:${s.map(esc).join('|')})(?: |$)`) : null;
  const plain = plainTermsRe(sub);
  if (!word && !named && !plain) return null;
  return l => (word && word.test(l)) || (plain && plain.test(l)) || (named && named.test(norm(l)));
}

// The user's own words, in full ("said"; older lines only have the short "prompt"), with pasted material, fenced and
// inline code, quoted ("> ") lines, code-shaped lines and error output left out
export function userText(s) {
  return String(s || '').replace(/<pasted_content[\s\S]*?<\/pasted_content>/g, '\n').replace(/```[\s\S]*?(```|$)/g, '\n').replace(/`[^`\n]*`/g, ' ')
    .split(/\r?\n/).filter(l => !/^\s*>/.test(l) && !/^\s{4,}\S|[;{}]\s*$|^\s*(at |Error|TypeError|Traceback|File "|\$ |npm ERR)/.test(l)).join('\n');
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
// The current request (text the user asked to have written): the newest turn's last user message, read from its
// transcript. A quote of it is flagged, never refused.
function currentRuns(root) {
  const dir = path.dirname(where(root)('tools/hooks/state/history.jsonl')); let best = null;
  try { for (const n of fs.readdirSync(dir).filter(n => /^v2-turn\..+\.json$/.test(n))) { const t = fs.statSync(path.join(dir, n)).mtimeMs; if (!best || t > best.t) best = { n, t }; } } catch { }
  const tr = best && readJSON(path.join(dir, best.n)).transcript; if (!tr) return new Set();
  let text = ''; try { for (const l of fs.readFileSync(tr, 'utf8').trim().split('\n').reverse()) { const j = JSON.parse(l); const c = j.type === 'user' && j.message?.content; text = typeof c === 'string' ? c : Array.isArray(c) ? c.filter(x => x.type === 'text').map(x => x.text).join('\n') : ''; if (text) break; } } catch { }
  return new Set(runsOf(userText(text)));
}

// The engine's own text (its rules, runbooks and skills): a run that is also there is the engine's, not the user's
let engineMemo = null;
function engineRuns() {
  if (engineMemo) return engineMemo;
  const runs = new Set(), files = ['AGENTS.md', 'HOW-TO-USE.md'];
  for (const d of ['docs/playbooks', 'docs/checks', 'skills']) { try { for (const f of fs.readdirSync(path.join(ENGINE, d), { recursive: true })) if (/\.md$/.test(f) && !/user-requirements/.test(f)) files.push(path.join(d, f)); } catch { } }
  for (const f of files) { try { for (const r of runsOf(fs.readFileSync(path.join(ENGINE, f), 'utf8'))) runs.add(r); } catch { } }
  return (engineMemo = runs);
}

// Quote runs in numbered lines [{ n, l }]: [{ line, words, asked }] for each stretch of the user's words
function quotes(rows, user, asked) {
  if (!user.size && !asked.size) return [];
  const toks = []; for (const { n, l } of rows) for (const w of words(l)) toks.push({ w, n });
  const eng = engineRuns(), out = [], key = j => toks.slice(j, j + RUN).map(t => t.w).join(' ');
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
  for (const { n, l } of rows) { if (TRANSCRIPT.test(l)) { run = n === prev + 1 || !run ? run + 1 : 1; prev = n; if (run === 3) return n - 2; } else if (l.trim()) run = 0; }
  return 0;
}

// What to check: [file, rows] with rows [{ n, l }]. Staged: only the lines a commit adds (git diff --cached -U0), read
// as bytes and decoded file by file, so one binary or non-UTF-8 file never shifts another. Else every tracked file.
function contents(root, staged) {
  const names = gitText(root, staged ? ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'] : ['ls-files', '-z']).split('\0').filter(Boolean);
  if (!staged) return { names, files: names.map(f => { let b; try { b = fs.readFileSync(path.join(root, f)); } catch { return [f, []]; } if (b.includes(0)) return [f, []]; return [f, b.toString('utf8').split(/\r?\n/).map((l, i) => ({ n: i + 1, l }))]; }) };
  const out = git(root, ['-c', 'core.quotepath=off', 'diff', '--cached', '-U0', '--no-color', '--no-ext-diff', '--diff-filter=ACMR']).stdout || Buffer.alloc(0);
  const files = []; let cur = null, n = 0, start = 0;
  const flush = end => { if (!cur) return; for (const raw of out.subarray(start, end).toString('utf8').split('\n')) { if (raw.startsWith('@@')) { n = Number(/\+(\d+)/.exec(raw)?.[1] || 0); continue; } if (raw.startsWith('+') && !raw.startsWith('+++')) cur[1].push({ n: n++, l: raw.slice(1).replace(/\r$/, '') }); } };
  for (let i = 0; i <= out.length;) {
    const j = out.indexOf('diff --git ', i); const end = j < 0 ? out.length : j;
    flush(end);
    if (j < 0) break;
    const nl = out.indexOf(10, j), head = out.subarray(j, nl < 0 ? out.length : nl).toString('utf8');
    const m = / b\/(.*)$/.exec(head); cur = m ? [m[1], []] : null; if (cur) files.push(cur);
    start = nl < 0 ? out.length : nl + 1; i = start;
  }
  return { names, files };
}

export function publishCheck({ root, staged = false, message = '', files: withFiles = true, log = '' } = {}) {
  root = path.resolve(root);
  const cfg = { ...DEFAULTS, ...readJSON(where(root)('tools/hooks/config.json')) }, notes = [];
  const refuse = cfg.publishable === false ? 'warn' : 'refuse';
  const term = matchers(root, cfg, notes), user = userRuns(root, notes, log), asked = staged || message ? currentRuns(root) : new Set(), hits = [];
  const { names, files } = withFiles ? contents(root, staged) : { names: [], files: [] };
  const secretName = new Set(names.filter(f => term && term(f.replace(/[-_./]+/g, ' '))));
  for (const f of secretName) hits.push({ file: f, line: null, kind: 'path', level: refuse });
  for (const [f, rows] of files) {
    if (/^\.private-terms$/.test(f) || FORBID_EXEMPT.test(f) || BINARY.test(f)) continue;
    if (term && !LICENSES.test(f)) for (const { n, l } of rows) if (term(l)) hits.push({ file: f, line: n, kind: 'item', level: refuse });
    for (const q of quotes(rows, user, asked)) hits.push({ file: f, line: q.line, kind: 'quote', level: q.words >= REFUSE_AT && !q.asked ? refuse : 'flag' });
    const tl = transcriptLine(rows); if (tl) hits.push({ file: f, line: tl, kind: 'transcript', level: 'flag' });
  }
  if (message) {
    const rows = message.split(/\r?\n/).map((l, i) => ({ n: i + 1, l }));
    for (const { n, l } of rows) if (term && term(l)) hits.push({ file: '(commit message)', line: n, kind: 'message', level: refuse });
    for (const q of quotes(rows, user, asked)) hits.push({ file: '(commit message)', line: q.line, kind: 'message', level: q.words >= REFUSE_AT && !q.asked ? refuse : 'flag' });
  }
  // (a file whose own name is private is shown by its place in git's list, never by its name)
  const order = [...secretName];
  const at = h => `${secretName.has(h.file) ? `(file name #${order.indexOf(h.file) + 1} of the private-named files; list them with: node tools/hooks/publish.mjs --names)` : h.file}${h.line ? `:${h.line}` : ''}`;
  const KIND = { item: 'names a private item', path: 'private item in the file name', message: 'private item or quote in the commit message', quote: "quotes the user's own words", transcript: 'looks like pasted third-party text (check this)' };
  const n = l => hits.filter(h => h.level === l).length;
  const text = [...(hits.length ? [`publish check: ${n('refuse')} refused, ${n('flag')} to check, ${n('warn')} warning(s) (places only; the private text is not shown)`, ...hits.map(h => `- ${at(h)} ${KIND[h.kind]}${h.level === 'refuse' || h.level === 'warn' ? ` [${h.level}]` : ''}`)] : []), ...notes.map(x => `publish check: ${x}`)].join('\n');
  return { hits, notes, text, secretNames: order };
}

// REQ: publish-safe. At commit time (git-guard.mjs): places are shown, never the private text; a refusal stops the commit
export function commitGate(opts) {
  const root = gitText(process.cwd(), ['rev-parse', '--show-toplevel']).trim() || process.cwd();
  const r = publishCheck({ root, ...opts });
  // (silent unless it refuses or flags: the notes on a missing history or private half are for the audit and
  // public-copy, never a notice during work. Rule 18; oversight, 2026-12-08)
  if (r.hits.length) console.error(r.text.split('\n').filter(l => !r.notes.some(n => l.endsWith(n))).join('\n'));
  if (r.hits.some(h => h.level === 'refuse')) { console.error('commit rejected (publish-safe): move each refused part to the private half (or write it in generic words), then commit again.'); process.exit(1); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = gitText(process.cwd(), ['rev-parse', '--show-toplevel']).trim() || process.cwd();
  const r = publishCheck({ root, staged: process.argv.includes('--staged') });
  if (process.argv.includes('--names')) { r.secretNames.forEach((f, i) => console.log(`#${i + 1} ${f}`)); process.exit(0); } // (asked for by the user, on their own screen)
  if (r.text) console.log(r.text);
  process.exit(r.hits.some(h => h.level === 'refuse') ? 1 : 0);
}
