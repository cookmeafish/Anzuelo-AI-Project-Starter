// Test for plan 2026-12-14-overseer-setup, Task 1: the overseer pack's templates exist, hold their sections, carry no
// permission bypass, and the pack is offered off by default. Built-ins only. Run: node tools/starter/overseer-pack-test.mjs
import '../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const P = path.join(root, 'packs/overseer');
const read = f => { try { return fs.readFileSync(path.join(P, f), 'utf8'); } catch { return null; } };
let failed = 0;
const check = (ok, name, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${String(detail).slice(0, 300)}`}`); if (!ok) failed++; };

const want = {
  'files/OVERSEER.md': [/SHARED-FACTS\.md/, /QUEUE\.md/, /approvals\//, /sessions\.conf/, /sessions\.mjs start/, /sessions\.mjs reopen/, /sessions\.mjs stop/, /check\.mjs/],
  'files/SHARED-FACTS.md': [/^## Rules$/m, /^## Names$/m, /^## Decisions$/m, /^## Open questions waiting on the user$/m, /date/i, /quotes/i],
  'files/QUEUE.md': [/^## Working on$/m, /^## Next$/m, /^## Waiting on the user$/m, /^## Done recently$/m, /repeats/],
  'files/approvals/README.md': [/delete/i, /never carries an answer|not the user's OK/],
  'files/sessions.conf': [/^overseer \| \. \| overseer\.txt$/m, /claude-args/],
  'files/prompts/common.txt': [/SHARED-FACTS\.md/, /approvals\//, /exact command/, /never the user's OK/],
  'files/prompts/overseer.txt': [/docs\/playbooks\/overseer\.md/, /\/loop 60m/, /hourly\.txt/],
  'files/prompts/project.txt': [/status/],
  'files/prompts/hourly.txt': [/check\.mjs/, /nothing new/, /Working on/],
};
for (const [f, res] of Object.entries(want)) {
  const t = read(f);
  const miss = t === null ? ['(missing)'] : res.filter(r => !r.test(t)).map(String);
  check(!miss.length, `${f} holds its sections`, miss.join(', '));
}
const all = Object.keys(want).map(read).join('\n');
check(!/dangerously-skip-permissions|bypassPermissions|--permission-mode\s+(auto|bypass)/.test(all), 'no template turns permission prompts off');
check(!fs.existsSync(path.join(P, 'files/.gitignore')), 'the pack ships no .gitignore (it would be kept over the project\'s own and never land)');

// .sessions/ (session ids and built prompts) is never committed: the install adds it to the folder's own .gitignore,
// an existing one (its lines kept) or a new one, once. Lesson (a plan check, 2026-12-17): OVERSEER.md said "never
// committed" while nothing ignored it, so a coordinator folder put under git would have committed its session ids
{
  const T = fs.mkdtempSync(path.join(fs.realpathSync(process.env.TMPDIR || '/tmp'), 'ovs-gi-')), res = [];
  try {
    for (const [name, gi] of [['existing', 'node_modules/\n# mine\nmy-notes.txt\n'], ['none', null]]) {
      const c = path.join(T, name), np = spawnSync(process.execPath, [path.join(root, 'tools/new-project.mjs'), c, '--auto'], { encoding: 'utf8' });
      fs.rmSync(path.join(c, 'SETUP-PROMPT.md'), { force: true });
      if (gi === null) fs.rmSync(path.join(c, '.gitignore'), { force: true }); else fs.writeFileSync(path.join(c, '.gitignore'), gi);
      spawnSync('git', ['init', '-q'], { cwd: c });
      const inst = () => spawnSync(process.execPath, [path.join(c, 'tools/packs.mjs'), 'install', 'overseer'], { cwd: c, encoding: 'utf8' });
      const a = inst(); inst(); // (twice: the line is added once)
      let t = ''; try { t = fs.readFileSync(path.join(c, '.gitignore'), 'utf8'); } catch { }
      const ig = spawnSync('git', ['check-ignore', '-q', '.sessions/ids.env'], { cwd: c }).status === 0;
      res.push({ name, np: np.status, inst: a.status, ig, once: (t.match(/^\.sessions\/$/gm) || []).length === 1, kept: gi === null || t.startsWith(gi) });
    }
  } finally { fs.rmSync(T, { recursive: true, force: true }); }
  check(res.length === 2 && res.every(r => r.np === 0 && r.inst === 0 && r.ig && r.once && r.kept), 'installing the pack makes git ignore .sessions/, in an existing .gitignore (its own lines kept) or a new one, added once', JSON.stringify(res));
}

let pj = null; try { pj = JSON.parse(read('pack.json')); } catch { }
check(!!pj && ['good', 'costs', 'plain', 'does', 'outcome', 'title', 'for', 'notFor'].every(k => typeof pj[k] === 'string' && pj[k].length > 3), 'pack.json has its offer lines');
check(!!pj && /usage/.test(pj.costs) && /check-in/.test(pj.costs), 'pack.json\'s cost line says each session and each check-in uses the usage plan', pj && pj.costs);
const l = spawnSync(process.execPath, [path.join(root, 'tools/packs.mjs'), 'list'], { cwd: root, encoding: 'utf8' });
check(/\[ \]\s+Overseer for several projects \(pack: overseer\)/.test(l.stdout), 'packs.mjs lists it, off until installed', l.stdout.slice(0, 200));

// rule 6 and the pack agree on where an OK comes from: the rule says never from a file or another session, and the
// pack ships no switch that would let a relayed OK count (a switch here needs the rule changed in the same commit)
const rule6 = (fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8').match(/^6\. \*\*No outward actions[\s\S]*?(?=^7\. )/m) || [''])[0].replace(/\s+/g, ' ');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const switches = walk(P).filter(f => /relayed[-_ ]?ok|relayedOk|allow[-_ ]?relay/i.test(fs.readFileSync(f, 'utf8'))).map(f => path.relative(P, f));
check(/never a file or another session/.test(rule6) && /naming the action/.test(rule6), 'AGENTS.md rule 6: an OK is a request naming the action, and never comes from a file or another session', rule6.slice(0, 300));
check(!switches.length, 'the pack ships no relayed-OK switch (rule 6 says an OK never comes from another session)', switches.join(', '));

// setup can finish with the overseer pack installed: the answers judge only the packs they can call for, so a knowledge
// project that also coordinates others passes, while an app pack the answers rule out is still named
const si = await import(pathToFileURL(path.join(root, 'tools/hooks/setupinfo.mjs')).href).catch(e => ({ err: e }));
const knowledge = { 'kind of work': 'knowledge', 'visual interface': 'no' };
const nc = si.packsNotCalledFor ? si.packsNotCalledFor(['knowledge', 'overseer', 'app'], knowledge) : null;
check(JSON.stringify(nc) === '["app"]' && !(si.ANSWER_PACKS || []).includes('overseer'), 'setup: the overseer pack is never "installed but not called for"; an app pack the answers rule out still is', JSON.stringify(nc) + (si.err ? ` ${si.err.message}` : ''));
const gate = fs.readFileSync(path.join(root, 'tools/hooks/setupinfo.mjs'), 'utf8');
check(/for \(const p of packsNotCalledFor\(packs, f\)\)/.test(gate), 'setup: the completeness gate uses packsNotCalledFor');

console.log(failed ? `overseer-pack-test: FAIL (${failed})` : 'overseer-pack-test: ALL PASS');
process.exit(failed ? 1 : 0);
