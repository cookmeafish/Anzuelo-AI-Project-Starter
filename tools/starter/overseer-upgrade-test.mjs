// Test for plan 2026-12-14-overseer-setup, Task 4: a coordinator folder is made the documented way (a starter project,
// then the overseer pack), and neither upgrade path can touch the user's coordination data. Path 1 (new-project.mjs
// --upgrade) replaces only the engine list; path 2 (an engine in .anzuelo/engine, updated in place) replaces only the
// engine folder, so the data must route to the project folder. A full upgrade of a scratch coordinator, done by hand on
// 2026-12-14, left all five data files byte-identical (98 s, too slow for every run). Built-ins only.
// Run: node tools/starter/overseer-upgrade-test.mjs
import '../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let failed = 0;
const check = (ok, name, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${String(detail).slice(0, 400)}`}`); if (!ok) failed++; };
const DATA = ['SHARED-FACTS.md', 'QUEUE.md', 'approvals/README.md', 'approvals/garden-app.md', 'sessions.conf', '.sessions/ids.env', 'prompts/common.txt', 'prompts/hourly.txt'];

// path 1: the upgrade's engine list holds none of the user's files
const eng = JSON.parse(spawnSync(process.execPath, [path.join(root, 'tools/new-project.mjs'), '--engine-files'], { encoding: 'utf8' }).stdout || '[]');
const onList = DATA.filter(f => eng.includes(f) || eng.some(e => e.endsWith('/**') && f.startsWith(e.slice(0, -2))));
check(eng.length > 50 && !onList.length, 'path 1: no coordination file is on the engine list an upgrade replaces', onList.join(', '));
// the newcomer guide stays the starter's: it names pack files a project has only once the pack is installed, so shipped
// it failed the references check in projects (an upgrade from the last release rolled back on it)
const { starterOnly } = await import(pathToFileURL(path.join(root, 'tools/template-files.mjs')).href);
check(starterOnly('docs/overseer.md') && !eng.includes('docs/overseer.md'), 'docs/overseer.md is the starter\'s only: not copied to projects, not on the engine list');

// path 2: in the .anzuelo layout every coordination file is written to and read from the project, never the engine
const { resolver } = await import(pathToFileURL(path.join(root, 'tools/hooks/paths.mjs')).href);
const r = resolver({ ENGINE: '/engine', PROJECT: '/project', LOCAL: '/local', keep: [], records: {} });
const wrong = DATA.filter(f => !r.whereWrite(f).startsWith('/project/') || !r.where(f).startsWith('/project/'));
check(!wrong.length, 'path 2: every coordination file lives in the project folder, outside the engine folder', wrong.map(f => `${f} -> ${r.whereWrite(f)}`).join(', '));

// the documented init: a starter project, setup done, then the pack
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'overseer-upgrade-test-')), c = path.join(dir, 'coord');
try {
  const np = spawnSync(process.execPath, [path.join(root, 'tools/new-project.mjs'), c, '--auto', '--name', 'Coord', '--desc', 'coordinates projects'], { encoding: 'utf8' });
  fs.rmSync(path.join(c, 'SETUP-PROMPT.md'), { force: true }); // (setup finished: the interview's answers are the agent's part)
  // a role pack is never a fit row in an ordinary project; once installed (a coordinator folder) its row is there
  const fitRows = () => spawnSync(process.execPath, ['--input-type=module', '-e', "const m = await import('./tools/hooks/fit.mjs'); console.log(m.fitCandidates().candidates.filter(x => x.kind === 'pack').map(x => x.item).join(','))"], { cwd: c, encoding: 'utf8' });
  const before = fitRows();
  const pi =spawnSync(process.execPath, [path.join(c, 'tools/packs.mjs'), 'install', 'overseer'], { cwd: c, encoding: 'utf8' });
  const have = ['OVERSEER.md', 'SHARED-FACTS.md', 'QUEUE.md', 'approvals/README.md', 'sessions.conf', 'prompts/hourly.txt', 'tools/overseer/sessions.mjs', 'tools/overseer/check.mjs'].filter(f => !fs.existsSync(path.join(c, f)));
  check(np.status === 0 && pi.status === 0 && !have.length, 'init: new-project --auto, then packs.mjs install overseer, gives the coordinator folder', `${np.status} ${pi.status} missing: ${have.join(', ')} ${pi.stderr.slice(0, 200)}`);
  const after = fitRows(), b = before.stdout.trim().split(','), a = after.stdout.trim().split(',');
  check(before.status === 0 && b.includes('knowledge') && !b.includes('overseer') && a.includes('overseer'), 'fit list: the overseer pack (a role pack) is no row in an ordinary project, and is one where it is installed', `${before.stdout.trim()} | ${after.stdout.trim()} ${before.stderr.slice(0, 200)}`);
  const ck = spawnSync(process.execPath, [path.join(c, 'tools/overseer/check.mjs'), '--dir', c], { encoding: 'utf8' });
  check(ck.status === 0 && !ck.stdout.trim(), 'init: the fresh coordinator folder passes its own check', ck.stdout);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(failed ? `overseer-upgrade-test: FAIL (${failed})` : 'overseer-upgrade-test: ALL PASS');
process.exit(failed ? 1 : 0);
