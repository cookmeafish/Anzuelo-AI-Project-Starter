#!/usr/bin/env node
// Packs: optional sets of runbooks, checks, config and menu codes on top of the core. A project installs only the
// packs that fit what it is about, so it never carries machinery it doesn't use. REQ: pack-purity.
//   node tools/packs.mjs list                               every available pack, what it is for, installed or not
//   node tools/packs.mjs install knowledge [app ...]        install packs (never overwrites an existing file)
//   node tools/packs.mjs configure app --test "npm test" --build "npm run build" [--code "src/**,lib/**"] [--version-file package.json] (a monorepo: "packages/*/package.json")
//                                       [--test-pass "<regex>"] [--build-pass "<regex>"]
//                                                           wire the app pack's gates to this project's real commands. A
//                                                           gate passes on its own pass line (--<gate>-pass) or, without
//                                                           one, on its exit code when it runs as its own command
//   node tools/packs.mjs prune                              after setup: delete the payloads of packs NOT installed
//   node tools/packs.mjs status                             installed packs and whether the project still matches them
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { starterSources, findLibrary } from './hooks/fit.mjs';
import { setupCompleteness } from './hooks/setupinfo.mjs';
import { usageOf } from './hooks/settings.mjs';
import { flushEngineWrites } from './hooks/enginewrites.mjs';
import { TEST_GLOBS } from './hooks/upgrade.mjs';
import { onPath } from './hooks/gates.mjs';
import { PROJECT, where, whereWrite, split } from './hooks/paths.mjs';

// (pack sources come from the engine; what a pack installs, and the settings it changes, go to the project's own
// copies: paths.mjs says where each one is)
const ROOT = PROJECT;
const PACKS = where('packs');
const REGISTRY = 'tools/packs-registry.json', CONFIG = 'tools/hooks/config.json', REQS = 'tools/hooks/requirements.json';
const rd = (p, d = '') => { try { return fs.readFileSync(where(p), 'utf8'); } catch { return d; } };
const rj = (p, d) => { try { return JSON.parse(rd(p)); } catch { return d; } };
const wj = (p, o) => { fs.mkdirSync(path.dirname(whereWrite(p)), { recursive: true }); fs.writeFileSync(whereWrite(p), JSON.stringify(o, null, 2) + '\n'); };
const rel = p => path.relative(ROOT, p).split(path.sep).join('/');

function filesOf(dir) {
  const out = [];
  const walk = d => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) walk(p); else out.push(path.relative(dir, p).split(path.sep).join('/')); } };
  if (fs.existsSync(dir)) walk(dir);
  return out;
}
// Pack payloads from every source (this project during setup, a kept copy in .starter/, the linked starter folder);
// the first source that has a pack wins. "src" is where its payload lives, "from" says which source that is.
export function available() {
  const out = [];
  for (const s of starterSources()) {
    const dir = path.join(s.dir, 'packs');
    if (!fs.existsSync(dir)) continue;
    for (const n of fs.readdirSync(dir).filter(n => fs.existsSync(path.join(dir, n, 'pack.json')))) {
      if (out.some(p => p.name === n)) continue;
      out.push({ ...rj(path.join(dir, n, 'pack.json'), {}), name: n, src: path.join(dir, n), from: s.kind, files: filesOf(path.join(dir, n, 'files')) });
    }
  }
  return out;
}
// What every pack owns, kept after prune so the audit can still prove a project holds nothing from other packs.
export function registry() {
  const reg = rj(REGISTRY, { packs: {} });
  // (and its guard globs, so the audit can tell a pack's guard from one the project added: REQ: check-sampled)
  for (const p of available()) reg.packs[p.name] = { title: p.title, for: p.for, files: p.files, tags: (p.requirements || []).map(r => r.tag), menu: (p.menu || []).map(r => (/^\|\s*([A-Z]\d+)/.exec(r) || [])[1]).filter(Boolean), noOverwrite: p.config?.noOverwrite || [] };
  // the library's skill names, so docs may name a skill the project could still enable
  const lib = findLibrary();
  if (lib) reg.library = [...new Set([...(reg.library || []), ...fs.readdirSync(path.join(lib.dir, 'skills'))])].sort();
  return reg;
}
export const installed = () => rj(CONFIG, {}).packs || [];

function mergeArrays(a = [], b = []) { const out = [...a]; for (const x of b) if (!out.some(y => JSON.stringify(y) === JSON.stringify(x))) out.push(x); return out; }

function insertRows(file, heading, rows) {
  // append rows to the first table (or list) under a "## heading" section
  let text = rd(file);
  const at = text.search(new RegExp(`^##\\s+${heading}`, 'mi'));
  if (at < 0 || !rows.length) return;
  const next = text.slice(at + 3).search(/^##\s/m);
  const end = next < 0 ? text.length : at + 3 + next;
  const section = text.slice(at, end).replace(/\s+$/, '');
  const add = rows.filter(r => !section.includes(r));
  if (!add.length) return;
  text = text.slice(0, at) + section + '\n' + add.join('\n') + '\n' + (next < 0 ? '' : '\n') + text.slice(end).replace(/^\s+/, '');
  fs.writeFileSync(file, text);
}

// REQ: setup-interview. During setup nothing is installed before the user has answered, for agents without hooks too.
export function setupGate() {
  if (!fs.existsSync(where('SETUP-PROMPT.md')) || fs.existsSync(where('.starter-template'))) return;
  const probs = setupCompleteness();
  if (probs.length) { console.error('Not yet: setup asks the user first.\n- ' + probs.join('\n- ')); process.exit(1); }
}

function install(names) {
  setupGate();
  const all = available();
  const cfg = rj(CONFIG, {});
  const reqs = rj(REQS, { requirements: [] }), copied = [];
  for (const n of names) {
    const p = all.find(x => x.name === n);
    if (!p) { console.log(`unknown pack "${n}". Available: ${all.map(x => x.name).join(', ') || '(none: payloads were pruned; reinstall from the starter)'}`); process.exit(1); }
    for (const f of p.files) {
      // (in the .anzuelo layout, an established project adopting the engine, the pack's content folders are made on first
      // use, never empty at install: surgery, not replacement. Decided by oversight 2026-11-26 under the owner's rules)
      if (split && /^(inbox|outputs|sources|docs\/(knowledge|specs|releases))\//.test(f.split(path.sep).join('/'))) { console.log(`later    ${f} (its folder is made on first use)`); continue; }
      const to = whereWrite(f.split(path.sep).join('/'));
      if (fs.existsSync(to)) { console.log(`kept     ${f} (exists)`); continue; }
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(path.join(p.src, 'files', f), to);
      copied.push(f.split(path.sep).join('/'));
      console.log(`added    ${f}`);
    }
    // (a pack's "gitignore" lines go into the folder's own .gitignore, existing or new, each once: a .gitignore the pack
    // shipped would be kept over the project's own and never land. Lesson (2026-12-17): the overseer's .sessions/)
    const gi = path.join(ROOT, '.gitignore'), have = rd(gi), add = (p.gitignore || []).filter(l => !have.split(/\r?\n/).includes(l));
    if (add.length) { fs.writeFileSync(gi, have + (have && !have.endsWith('\n') ? '\n' : '') + add.join('\n') + '\n'); console.log(`ignored  ${add.join(', ')} (.gitignore)`); }
    for (const [k, v] of Object.entries(p.config || {})) cfg[k] = Array.isArray(v) ? mergeArrays(cfg[k], v) : (cfg[k] ?? v);
    for (const q of p.requirements || []) if (!reqs.requirements.some(r => r.tag === q.tag)) { reqs.requirements.push({ ...q, pack: n }); console.log(`check    ${q.tag}`); }
    insertRows(whereWrite('docs/MENU.md'), 'Codes', p.menu || []);
    insertRows(whereWrite('docs/MENU.md'), 'Flags', p.flags || []);
    insertRows(whereWrite('DIRECTORY.md'), 'Precedence', (p.precedence || []).map(l => `- ${l}`));
    insertRows(whereWrite('DIRECTORY.md'), 'Where things live', (p.layout || []).map(r => `| ${r.join(' | ')} |`));
    cfg.packs = mergeArrays(cfg.packs, [n]);
    console.log(`installed pack: ${n}`);
  }
  wj(CONFIG, cfg);
  wj(REQS, reqs);
  wj(REGISTRY, registry());
  // the starter's own files, copied as they are: not the agent's new work (no skill-reuse, note-linked or name-var on
  // them). Lesson: installing the app pack asked to search for existing skills for the runbooks it had just copied.
  try { flushEngineWrites(copied); } catch { }
  // a new pack can make library skills fit (gui → frontend-design): name them, so nothing that fits is missed
  const lib = findLibrary();
  const fits = lib ? rj(path.join(lib.dir, 'catalog.json'), { skills: [] }).skills.filter(e => names.includes(e.for) && !fs.existsSync(where(`skills/${e.name}/SKILL.md`))) : [];
  if (fits.length) console.log(`\nLibrary skills that now fit: ${fits.map(e => e.name).join(', ')}. Enable each one that is worth it: node tools/skills.mjs enable <name>`);
  console.log('\nSkills, mirrors and DIRECTORY.md are regenerated. Next: node tools/audit.mjs' + (names.includes('app') ? '\nThen wire the app gates: node tools/packs.mjs configure app --test "<test command>" --build "<build command>" --code "<source globs>"' : ''));
}

function configureApp(argv) {
  const opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const cfg = rj(CONFIG, {});
  if (!(cfg.packs || []).includes('app')) { console.log('install the app pack first: node tools/packs.mjs install app'); process.exit(1); }
  if (!['--test', '--build', '--lint', '--typecheck', '--run', '--code', '--version-file', '--test-pass', '--build-pass', '--lint-pass', '--typecheck-pass'].some(k => argv.includes(k))) {
    console.log('usage: node tools/packs.mjs configure app --test "<cmd>" --build "<cmd>" [--lint "<cmd>"] [--typecheck "<cmd>"] [--run "<cmd>"] [--code "<globs>"] [--version-file <file>] [--test-pass "<regex>"] [--build-pass "<regex>"] [--lint-pass "<regex>"] [--typecheck-pass "<regex>"]'); process.exit(1);
  }
  // (a file that holds no version can't be bumped: "none" is the way to say the project has no version file. Lesson,
  // trial round 13: a Go service set go.mod, decided on git tags instead, and version-bump still fired every code turn)
  if (/(^|[\\/,])(go\.(mod|sum)|requirements[\w.-]*\.txt|Gemfile|Pipfile|package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/i.test(String(opt('--version-file') || '').trim())) {
    console.log(`${opt('--version-file')} holds no version number to raise. Name the file that does (package.json, pyproject.toml, Cargo.toml, a VERSION file), or --version-file none if releases are named by git tags.`); process.exit(1);
  }
  if (opt('--version-file') && opt('--version-file') !== 'none' && !/[*,]/.test(opt('--version-file')) && !fs.existsSync(where(opt('--version-file')))) console.log(`note: ${opt('--version-file')} does not exist yet; the version-bump check will ask for it once code changes.`);
  const app = cfg.app || {};
  for (const k of ['test', 'build', 'lint', 'typecheck', 'run']) if (opt('--' + k) !== undefined) app[k] = opt('--' + k);
  // A gate's own pass line, so a gate run in one line with other commands is judged by its own result.
  // Lesson: with no pass pattern, a later command's failure in the same line failed the build gate.
  app.pass ||= {};
  for (const k of ['test', 'build', 'lint', 'typecheck']) {
    const v = opt(`--${k}-pass`);
    if (v === undefined) continue;
    try { new RegExp(v); } catch (e) { console.log(`--${k}-pass is not a valid regex (${e.message})`); process.exit(1); }
    app.pass[k] = v;
  }
  if (opt('--code')) app.code = opt('--code').split(',').map(s => s.trim()).filter(Boolean);
  if (opt('--version-file') === 'none') delete app.versionFile; else if (opt('--version-file')) app.versionFile = opt('--version-file');
  app.code ||= ['src/**', 'app/**', 'lib/**', 'server/**', 'packages/**'];
  cfg.app = app;
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // gates: every configured command must have PASSED (exit 0) this turn before code is committed
  cfg.commitGate = (cfg.commitGate || []).filter(g => !g.app);
  for (const k of ['test', 'build', 'lint', 'typecheck']) if (app[k]) cfg.commitGate.push({ app: true, cmd: escRe(app[k]), pass: app.pass[k] || '', when: app.code });
  wj(CONFIG, cfg);
  const reqs = rj(REQS, { requirements: [] });
  reqs.requirements = reqs.requirements.filter(r => !r.appGate);
  // (the test gate also watches test files anywhere: a new test can break the suite without touching the code)
  for (const k of ['test', 'build', 'lint', 'typecheck']) if (app[k]) reqs.requirements.push({
    tag: `app-${k}-pass`, pack: 'app', appGate: true, rule: '4',
    when: { filesChanged: k === 'test' ? [...new Set([...app.code, ...TEST_GLOBS])] : app.code }, require: { toolPassed: { cmd: escRe(app[k]), pass: app.pass[k] || '', selfRun: app[k] } },
    // (a chain counts where its own result shows: "a && b", or "b && echo OK" in a longer line. Lesson: "tests | tail;
    // build && echo BUILD-OK" passed and was asked for again, and the message's "own command" read as the only way)
    // (the reason it couldn't run is checked, not guessed. Lesson: a Go project's answers all said the commands only
    // needed the user's approval, and Go was not installed at all)
    message: `Code changed: run \`${app[k]}\` and get it passing after your last edit (on its own, or joined with && so its own result shows). Fix the code, never the test. If it can't run here (the command is refused, or its tool is not installed), say "NOT VERIFIED: <what> - <why>" in the answer instead of retrying, with the true reason: check first whether the tool is installed (where <tool>, or Get-Command <tool>) and say "not installed" or "needs your approval".`
  });
  if (app.versionFile) reqs.requirements = reqs.requirements.map(r => r.tag === 'version-bump' ? { ...r, enabled: true, when: { ...r.when, filesChanged: app.code }, require: { filesChanged: String(app.versionFile).split(',').map(s => s.trim()).filter(Boolean) } } : r);
  else reqs.requirements = reqs.requirements.map(r => r.tag === 'version-bump' ? { ...r, enabled: false } : r);
  for (const r of reqs.requirements) if (r.pack === 'app' && r.when?.filesChanged && r.codeGlobs) r.when.filesChanged = app.code;
  wj(REQS, reqs);
  // a gate whose program is not on this machine can never pass here: said now, so setup tells the user and no turn
  // blames a permission prompt. Lesson, trial round 15: Go was not installed, and the answers said Go "was blocked by a
  // permission prompt" in every turn
  for (const k of ['test', 'build', 'lint', 'typecheck']) {
    const prog = /^\s*(?:\.\/)?([\w.+-]+)/.exec(app[k] || '')?.[1];
    if (prog && !/^(npm|npx|node|pnpm|yarn)$/.test(prog) && onPath(prog) === false) console.log(`warning: ${prog} (the ${k} gate's program) is not installed on this machine. Tell the user, and until it is installed each turn says "NOT VERIFIED: ${k} - ${prog} is not installed".`);
  }
  console.log(`configured app gates: ${['test', 'build', 'lint', 'typecheck'].filter(k => app[k]).map(k => `${k}="${app[k]}"${app.pass[k] ? ` (passes on /${app.pass[k]}/)` : ' (passes on its exit code)'}`).join(', ') || '(none given)'}; code: ${app.code.join(', ')}`);
  console.log('Next: node tools/hooks/selfcheck.mjs && node tools/audit.mjs');
}

function prune() {
  const keep = installed();
  wj(REGISTRY, registry());
  // only the payloads inside this project; a kept copy and the linked starter are never touched here
  for (const p of available().filter(p => p.from === 'project')) if (!keep.includes(p.name)) { fs.rmSync(path.join(PACKS, p.name), { recursive: true, force: true }); console.log(`removed payload of unused pack: ${p.name}`); }
  for (const n of keep) { fs.rmSync(path.join(PACKS, n), { recursive: true, force: true }); console.log(`removed installed payload (files are in place): ${n}`); }
  try { fs.rmdirSync(PACKS); } catch { }
  console.log(`kept tools/packs-registry.json (what each pack owns) so the audit can check pack purity. Installed: ${keep.join(', ') || '(core only)'}`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'list' || !cmd) {
    const inst = installed();
    for (const p of available()) console.log(`${inst.includes(p.name) ? '[installed]' : '[ ]        '} ${p.plain || p.title} (pack: ${p.name})${p.from === 'project' ? '' : ` (from the ${p.from})`}\n            What it does: ${p.does || p.title}\n            What you'll notice: ${p.outcome || '-'}\n            Good when: ${p.good || '-'}\n            Costs: ${p.costs || '-'}\n            For: ${p.for}\n            Not for: ${p.notFor || '-'}`);
    if (!available().length) console.log(`(no pack payloads: the starter's leftovers were removed and no starter is linked) installed: ${inst.join(', ') || 'core only'}\nTo grow later: node tools/starter.mjs link "<starter folder>"`);
  } else if (cmd === 'install') install(rest.filter(a => !a.startsWith('--')));
  else if (cmd === 'configure' && rest[0] === 'app') configureApp(rest.slice(1));
  else if (cmd === 'prune') prune();
  else if (cmd === 'status') console.log(`installed: ${installed().join(', ') || 'core only'}\navailable payloads: ${available().map(p => p.name).join(', ') || '(pruned)'}`);
  else { console.log(usageOf(import.meta.url)); process.exit(1); }
  // runbooks and skills changed: regenerate their skills, mirrors and DIRECTORY.md right away, not "later"
  if (['install', 'prune'].includes(cmd)) { const { syncAll } = await import('./hooks/sync.mjs'); syncAll(); }
}
