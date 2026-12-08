// Publish safety by design (plan publish-safe-by-design, Task 3): finds what must not leave the machine in a project's
// tracked or staged files, file names and commit message. It prints places and counts only, never the private text.
//   refuse: a term from the typed private lists (forbiddenTerms, the private-terms list) or from the private half's
//           item lists; a quote of the user's own logged words of 8+ distinctive words
//   flag:   a 6-7 word quote; transcript-shaped text (timestamped speaker lines), "check this"
// With "publishable": false a refusal becomes a warning. Known gaps (the audit and public-copy are the real gate):
// paraphrase, translation, misspellings, images and PDFs, and a commit made with --no-verify.
import './hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DEFAULTS, privateTermsListFile, homeDir } from './settings.mjs';

const ENGINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const git = (root, args, input) => spawnSync('git', args, { cwd: root, encoding: 'utf8', input, maxBuffer: 1 << 30 });
// The main folder of a git worktree ('' in the main folder itself): git-ignored files live only there
const mainFolder = root => { const c = git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']); const m = c.status === 0 && c.stdout.trim() ? path.dirname(c.stdout.trim()) : ''; return m && path.resolve(m) !== path.resolve(root) ? m : ''; };
// The project's private half: .anzuelo/local/private when the engine is split, else private/ (git-ignored); in a
// worktree, the main folder's
export function privateDirOf(root) {
  const own = fs.existsSync(path.join(root, '.anzuelo', 'engine')) ? path.join(root, '.anzuelo', 'local', 'private') : path.join(root, 'private');
  if (fs.existsSync(own)) return own;
  const m = mainFolder(root); return m ? path.join(m, path.relative(root, own)) : own;
}
const BINARY = /\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|woff2?|ttf|mp[34]|mov|wasm|sqlite|db)$/i;
const RUN = 6, REFUSE_AT = 8; // (words in a quote run: flagged from 6, refused from 8 distinctive words)
const COMMON = new Set('a an the and or but if of to in on at by for with from as is are was were be been it its this that these those i me my we our you your he she they them his her their not no do does did so than then there here what which who when where how all any each both some such can will would should could just only also very about into over after before up down out off again'.split(' '));

const readJSON = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
const norm = s => String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const words = s => norm(s).split(' ').filter(Boolean);
const listLines = f => { try { return fs.readFileSync(f, 'utf8').split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#')); } catch { return []; } };

// Refused terms: the typed lists, plus the private half's item lists (a bullet of 1 to 4 words, at least 4 letters,
// not all common words: names, not sentences)
// (the typed lists match as the audit matches them: forbiddenTerms as whole words not joined by a hyphen, .private-terms
// as plain text; the private half's names after normalizing, so a file name's slug matches too)
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function refusedMatchers(root, cfg) {
  const typed = [].concat(cfg.forbiddenTerms || []), sub = listLines(privateTermsListFile(root)).map(s => s.toLowerCase());
  if (cfg.privateTermsFile) typed.push(...listLines(String(cfg.privateTermsFile).replace(/^~(?=[\\/])/, homeDir())));
  else if (fs.existsSync(path.join(root, '.starter-template')) && homeDir()) typed.push(...listLines(path.join(homeDir(), '.anzuelo', 'private-terms.txt')));
  const store = [], pd = privateDirOf(root);
  const walk = d => { let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { } for (const e of es) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(md|txt)$/i.test(e.name)) for (const l of fs.readFileSync(p, 'utf8').split(/\r?\n/)) { const m = /^\s*[-*]\s+(?:\[.\]\s+)?(.+?)\s*$/.exec(l); if (m) store.push(m[1]); } } };
  walk(pd);
  const ok = t => { const w = words(t); return w.length >= 1 && w.length <= 4 && w.join('').length >= 4 && w.some(x => !COMMON.has(x)); };
  const t = [...new Set(typed.map(String).filter(Boolean))], s = [...new Set(store.filter(ok).map(norm).filter(Boolean))];
  const word = t.length ? new RegExp(`(?<![\\p{L}\\p{N}_-])(?:${t.map(esc).join('|')})(?![\\p{L}\\p{N}_-])`, 'iu') : null;
  const named = s.length ? new RegExp(`(?:^| )(?:${s.map(esc).join('|')})(?: |$)`) : null;
  if (!word && !named && !sub.length) return null;
  return l => (word && word.test(l)) || sub.some(x => l.toLowerCase().includes(x)) || (named && named.test(norm(l)));
}

// The user's own words: the prompts in the engine's history (every host's hook writes it), pasted material and quoted
// or fenced lines left out, cut into 6-word runs. Cached beside the history, keyed by its size and time.
// (in a git worktree, which has no state of its own, the main folder's history is read, and no cache is written there)
function userRuns(root) {
  const rel = path.join('tools', 'hooks', 'state', 'history.jsonl'), mine = path.join(root, rel);
  let h = mine;
  if (!fs.existsSync(h)) { const m = mainFolder(root); if (m) h = path.join(m, rel); }
  let st; try { st = fs.statSync(h); } catch { return new Set(); }
  const own = h === mine, cache = path.join(path.dirname(h), 'quote-index.json'), key = `${st.size}:${st.mtimeMs}`, c = own ? readJSON(cache) : {};
  if (c.key === key && Array.isArray(c.runs)) return new Set(c.runs);
  const runs = new Set();
  for (const line of fs.readFileSync(h, 'utf8').split(/\r?\n/)) {
    let p = ''; try { p = String(JSON.parse(line).prompt || ''); } catch { continue; }
    p = p.replace(/<pasted_content[\s\S]*?<\/pasted_content>/g, ' ').replace(/```[\s\S]*?```/g, ' ').split(/\r?\n/).filter(l => !/^\s*>/.test(l)).join('\n');
    const w = words(p); for (let i = 0; i + RUN <= w.length; i++) runs.add(w.slice(i, i + RUN).join(' '));
  }
  if (own) try { fs.writeFileSync(cache, JSON.stringify({ key, runs: [...runs] })); } catch { }
  return runs;
}

// The engine's own text (its rules, runbooks and skills): a run that is also there is the engine's, not the user's
let engineRunsMemo = null;
function engineRuns() {
  if (engineRunsMemo) return engineRunsMemo;
  const runs = new Set(), files = ['AGENTS.md', 'HOW-TO-USE.md'];
  for (const d of ['docs/playbooks', 'docs/checks', 'skills']) { try { for (const f of fs.readdirSync(path.join(ENGINE, d), { recursive: true })) if (/\.md$/.test(f) && !/user-requirements/.test(f)) files.push(path.join(d, f)); } catch { } }
  for (const f of files) { let t = ''; try { t = fs.readFileSync(path.join(ENGINE, f), 'utf8'); } catch { continue; } const w = words(t); for (let i = 0; i + RUN <= w.length; i++) runs.add(w.slice(i, i + RUN).join(' ')); }
  return (engineRunsMemo = runs);
}

// Quote runs in a text: [{ line, words }] for each stretch of the user's words, counted in distinctive words
function quotes(text, user) {
  if (!user.size) return [];
  const toks = []; text.split(/\r?\n/).forEach((l, i) => { for (const w of words(l)) toks.push({ w, line: i + 1 }); });
  const eng = engineRuns(), out = [];
  for (let i = 0; i + RUN <= toks.length;) {
    const at = j => { const r = toks.slice(j, j + RUN).map(t => t.w).join(' '); return user.has(r) && !eng.has(r); };
    if (!at(i)) { i++; continue; }
    let j = i; while (j + RUN <= toks.length && at(j + 1)) j++;
    const span = toks.slice(i, j + RUN), n = span.filter(t => !COMMON.has(t.w)).length;
    if (n >= RUN) out.push({ line: span[0].line, words: n });
    i = j + RUN;
  }
  return out;
}

const TRANSCRIPT = /^\s*\[?\(?\d{1,2}:\d{2}(?::\d{2})?\)?\]?\s*[\p{Lu}][\p{L} .'-]{0,30}:/u;
function transcriptLine(text) {
  const ls = text.split(/\r?\n/); let run = 0;
  for (let i = 0; i < ls.length; i++) { if (TRANSCRIPT.test(ls[i])) { if (++run === 3) return i - 1; } else if (ls[i].trim()) run = 0; }
  return 0;
}

// The files to check and their text: the staged blobs (one git call for all), or the tracked files as on disk
function contents(root, staged) {
  const names = (staged ? git(root, ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z']) : git(root, ['ls-files', '-z'])).stdout.split('\0').filter(Boolean);
  const text = names.filter(f => !BINARY.test(f));
  if (!staged) return { names, files: text.map(f => { let t = ''; try { t = fs.readFileSync(path.join(root, f), 'utf8'); } catch { } return [f, t]; }) };
  const out = git(root, ['cat-file', '--batch'], text.map(f => `:${f}\n`).join(''));
  const buf = Buffer.from(out.stdout, 'utf8'), files = []; let at = 0;
  for (const f of text) {
    const nl = buf.indexOf(10, at); if (nl < 0) break;
    const head = buf.subarray(at, nl).toString().split(' '), size = Number(head[2]);
    if (head[1] === 'missing' || !Number.isFinite(size)) { at = nl + 1; continue; }
    files.push([f, buf.subarray(nl + 1, nl + 1 + size).toString('utf8')]); at = nl + 1 + size + 1;
  }
  return { names, files };
}

export function publishCheck({ root, staged = false, message = '', files: withFiles = true } = {}) {
  const cfg = { ...DEFAULTS, ...readJSON(path.join(root, 'tools', 'hooks', 'config.json')) };
  const refuse = cfg.publishable === false ? 'warn' : 'refuse';
  const hitsTerm = refusedMatchers(root, cfg), user = userRuns(root), hits = [];
  const { names, files } = withFiles ? contents(root, staged) : { names: [], files: [] };
  for (const f of names) if (hitsTerm && hitsTerm(f.replace(/[-_./]+/g, ' '))) hits.push({ file: f, line: null, kind: 'path', level: refuse });
  for (const [f, t] of files) {
    if (/^\.private-terms$|^tools\/hooks\/state\//.test(f) || t.includes('\0')) continue;
    // (a license names its copyright holder on purpose, as the audit allows)
    if (hitsTerm && !/(^|\/)LICENSE[^/]*$/.test(f)) t.split(/\r?\n/).forEach((l, i) => { if (hitsTerm(l)) hits.push({ file: f, line: i + 1, kind: 'item', level: refuse }); });
    for (const q of quotes(t, user)) hits.push({ file: f, line: q.line, kind: 'quote', level: q.words >= REFUSE_AT ? refuse : 'flag' });
    const tl = transcriptLine(t); if (tl) hits.push({ file: f, line: tl, kind: 'transcript', level: 'flag' });
  }
  if (message) {
    message.split(/\r?\n/).forEach((l, i) => { if (hitsTerm && hitsTerm(l)) hits.push({ file: '(commit message)', line: i + 1, kind: 'message', level: refuse }); });
    for (const q of quotes(message, user)) hits.push({ file: '(commit message)', line: q.line, kind: 'message', level: q.words >= REFUSE_AT ? refuse : 'flag' });
  }
  const at = h => `${h.file}${h.line ? `:${h.line}` : ''}`;
  const KIND = { item: 'names a private item', path: 'private item in the file name', message: 'private item or quote in the commit message', quote: "quotes the user's own words", transcript: 'looks like pasted third-party text (check this)' };
  const n = l => hits.filter(h => h.level === l).length;
  const text = hits.length ? [`publish check: ${n('refuse')} refused, ${n('flag')} to check, ${n('warn')} warning(s) (places only; the private text is not shown)`, ...hits.map(h => `- ${at(h)} ${KIND[h.kind]}${h.level === 'flag' ? '' : ` [${h.level}]`}`)].join('\n') : '';
  return { hits, text };
}

// REQ: publish-safe. At commit time (git-guard.mjs): places are shown, never the private text; a refusal stops the commit
export function commitGate(opts) {
  const root = git(process.cwd(), ['rev-parse', '--show-toplevel']).stdout.trim() || process.cwd();
  const r = publishCheck({ root, ...opts });
  if (r.text) console.error(r.text);
  if (r.hits.some(h => h.level === 'refuse')) { console.error('commit rejected (publish-safe): move each refused part to the private half (or write it in generic words), then commit again.'); process.exit(1); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = git(process.cwd(), ['rev-parse', '--show-toplevel']).stdout.trim() || process.cwd();
  const mi = process.argv.indexOf('--message-file'), message = mi > 0 ? (() => { try { return fs.readFileSync(process.argv[mi + 1], 'utf8').replace(/^#.*$/gm, ''); } catch { return ''; } })() : '';
  const r = publishCheck({ root, staged: process.argv.includes('--staged'), message });
  if (r.text) console.log(r.text);
  process.exit(r.hits.some(h => h.level === 'refuse') ? 1 : 0);
}
