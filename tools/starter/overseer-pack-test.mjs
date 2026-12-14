// Test for plan 2026-12-14-overseer-setup, Task 1: the overseer pack's templates exist, hold their sections, carry no
// permission bypass, and the pack is offered off by default. Built-ins only. Run: node tools/starter/overseer-pack-test.mjs
import '../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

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

console.log(failed ? `overseer-pack-test: FAIL (${failed})` : 'overseer-pack-test: ALL PASS');
process.exit(failed ? 1 : 0);
