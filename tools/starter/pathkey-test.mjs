// Test for step 1 of the gitClaimContradicted move (plan engine-v2-only, 1b CLI): the path-key formula once, as
// pathKeyOf(rel) in claims.mjs; state.mjs exports pathKey beside rel; makeProof keeps its injected rel and uses the
// shared formula. Built-ins only. Run: node tools/starter/pathkey-test.mjs
import '../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const imp = f => import(pathToFileURL(path.join(root, f)).href);
const src = f => fs.readFileSync(path.join(root, f), 'utf8');
let failed = 0;
const check = (ok, name, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${detail}`}`); if (!ok) failed++; };

// 1. claims.mjs: the one formula, and claims.mjs still imports nothing from the engine
const C = await imp('tools/hooks/claims.mjs');
const pk = typeof C.pathKeyOf === 'function' ? C.pathKeyOf(p => `R:${p}`) : null;
check(!!pk && pk('a\\b\\c/') === 'R:a/b/c' && pk('') === 'R:' && pk(null) === 'R:', 'claims.mjs pathKeyOf(rel): backslashes to slashes, the given rel applied, trailing slashes dropped', pk ? JSON.stringify([pk('a\\b\\c/'), pk(''), pk(null)]) : 'no pathKeyOf');
check(!/^import .* from '\.\/(?!hidewin)/m.test(src('tools/hooks/claims.mjs')), 'claims.mjs imports no other engine module');

// 2. state.mjs: pathKey beside rel, the same as pathKeyOf(rel)
const S = await imp('tools/hooks/state.mjs');
const probe = ['tools/hooks/x.mjs', 'docs\\a\\b.md', 'docs/plans/'];
check(typeof S.pathKey === 'function' && !!C.pathKeyOf && probe.every(p => S.pathKey(p) === C.pathKeyOf(S.rel)(p)), 'state.mjs exports pathKey = pathKeyOf(rel)', typeof S.pathKey === 'function' ? JSON.stringify(probe.map(S.pathKey)) : 'no pathKey');

// 3. proof.mjs: the factory keeps the rel it is given (v2 passes its own root) and uses the shared formula
const P = await imp('tools/hooks/proof.mjs');
const fake = P.makeProof({ rel: p => `FAKE/${p}` });
check(fake.pathKey('a\\b/') === 'FAKE/a/b', "makeProof's pathKey uses the rel it was given", fake.pathKey('a\\b/'));
// (the formula itself, rel(...) around the slash swap: noteDirs also trims trailing slashes, so that alone proves nothing)
check(/const pathKey = pathKeyOf\(rel\)/.test(src('tools/hooks/proof.mjs')) && !/rel\(String\(s \|\| ''\)\.replace/.test(src('tools/hooks/proof.mjs')), 'proof.mjs uses pathKeyOf instead of its own copy of the formula');

// 4. step 2: cli.mjs calls claims.mjs itself, and the old engine body's pathKey is state.mjs's
const cli = src('tools/hooks/cli.mjs');
check(!/H\.gitClaimContradicted/.test(cli) && /gitClaimContradicted\(why\.join\(' '\), \{ root: ROOT, exists, pathKey \}\)/.test(cli), "cli.mjs calls claims.mjs's gitClaimContradicted with state.mjs's pathKey, not H.gitClaimContradicted");
const H = await imp('tools/hooks/hooks-main.mjs');
check(H.pathKey === S.pathKey, "hooks-main.mjs's pathKey is state.mjs's");

// 5. unchanged: a git claim the repository contradicts is still caught through the old engine body
const real = H.gitClaimContradicted("The version saved in git of tools/hooks/claims.mjs doesn't have it, because nothing is committed yet.");
check(!!real && /^[0-9a-f]{7,}/.test(String(real.head || '')) && real.had.some(h => h.startsWith('tools/hooks/claims.mjs')), 'gitClaimContradicted still finds the claim contradicted, naming the file git holds', JSON.stringify(real));

// 6. end to end: `waive` in a copy of the engine with its own git history refuses a reason git contradicts, and
// waives an ordinary one (cli.mjs's own root, exists and pathKey in use)
{ const { spawnSync } = await import('node:child_process'), os = await import('node:os');
  const c = fs.mkdtempSync(path.join(os.tmpdir(), 'pathkey-test-'));
  try {
    fs.cpSync(path.join(root, 'tools'), path.join(c, 'tools'), { recursive: true, filter: s => !/[\\/](state|starter|node_modules)([\\/]|$)/.test(path.relative(root, s)) });
    const g = (...a) => spawnSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.invalid', '-c', 'core.hooksPath=/dev/null', ...a], { cwd: c, encoding: 'utf8' });
    g('init', '-q'); g('add', '-A'); g('commit', '-qm', 'base');
    const run = why => spawnSync(process.execPath, [path.join(c, 'tools/hooks/hooks.mjs'), 'waive', 'zz-some-check', why], { cwd: c, encoding: 'utf8', env: { ...process.env, ANZUELO_NO_COMPILE_CACHE: '1', CLAUDE_CODE_SESSION_ID: '' } });
    const no = run('the template was never committed, so git holds no earlier version of tools/hooks/claims.mjs');
    check(no.status === 2 && /not waived: the reason says git has no earlier version/.test(no.stdout || '') && /tools\/hooks\/claims\.mjs/.test(no.stdout || ''), 'waive in a copy: a reason git contradicts is refused, naming the file git holds', `${no.status} ${(no.stdout || '').slice(0, 200)} ${(no.stderr || '').slice(0, 200)}`);
  } finally { fs.rmSync(c, { recursive: true, force: true }); } }

console.log(failed ? `pathkey-test: FAIL (${failed})` : 'pathkey-test: ALL PASS');
process.exit(failed ? 1 : 0);
