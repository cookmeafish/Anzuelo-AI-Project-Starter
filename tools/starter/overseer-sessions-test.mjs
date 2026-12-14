// Test for plan 2026-12-14-overseer-setup, Tasks 2 and 4: the overseer pack's tools/overseer/sessions.mjs. Real runs go
// against a fake tmux and a fake claude on PATH (they log their arguments and answer like the real ones), so nothing
// launches; --dry-run is checked to write nothing. Built-ins only. Run: node tools/starter/overseer-sessions-test.mjs
import '../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = path.join(root, 'packs/overseer/files/tools/overseer/sessions.mjs');
let failed = 0;
const check = (ok, name, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${String(detail).slice(0, 400)}`}`); if (!ok) failed++; };
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'overseer-sessions-test-'));
const dir = path.join(base, 'coord'), bin = path.join(base, 'bin'), tmuxOnly = path.join(base, 'tmux-only'), claudeOnly = path.join(base, 'claude-only');
const LOG = path.join(base, 'tmux.log'), COUNT = path.join(base, 'panes.count');
const fake = (d, name, body) => { fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, name), `#!${process.execPath}\n${body}\n`, { mode: 0o755 }); };
const TMUX = `const fs = require('fs'); const a = process.argv.slice(2);
if (a[0] === '-V') process.exit(0);
const b = a[0] === '-L' ? a.slice(2) : a;
fs.appendFileSync(${JSON.stringify(LOG)}, JSON.stringify(a) + '\\n');
if (b[0] === 'capture-pane') { const t = b[b.indexOf('-t') + 1], m = JSON.parse(process.env.FAKE_SCREENS || '{}'); process.stdout.write(m[t] || 'working...\\n> '); process.exit(0); }
if (b[0] === 'list-panes') { process.stdout.write((process.env.FAKE_PANES || '').split(',').filter(Boolean).join('\\n') + '\\n'); process.exit(0); }
if (b[0] === 'new-window') { let n = 0; try { n = +fs.readFileSync(${JSON.stringify(COUNT)}, 'utf8'); } catch {} n++; fs.writeFileSync(${JSON.stringify(COUNT)}, String(n)); process.stdout.write('%' + n + '\\n'); }
process.exit(0);`;
const CLAUDE = `process.stdout.write(process.env.FAKE_CLAUDE_PLAIN ? 'Usage: claude [options]\\n' : 'Usage: claude [options]\\n  --remote-control <name>\\n');`;
for (const d of [bin, tmuxOnly]) fake(d, 'tmux', TMUX);
for (const d of [bin, claudeOnly]) fake(d, 'claude', CLAUDE);
const log = () => { try { return fs.readFileSync(LOG, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)); } catch { return []; } };
const clearLog = () => fs.rmSync(LOG, { force: true });
const run = (args, env = {}) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args, '--dir', dir], { encoding: 'utf8', env: { ...process.env, PATH: bin, OVERSEER_PLATFORM: 'linux', FAKE_PANES: '', ...env } });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
};
const ids = () => { try { return Object.fromEntries(fs.readFileSync(path.join(dir, '.sessions', 'ids.env'), 'utf8').trim().split('\n').map(l => { const [w, id, pane] = l.split(' '); return [w, { id, pane }]; })); } catch { return {}; } };
const conf = rows => fs.writeFileSync(path.join(dir, 'sessions.conf'), ['# window | folder | prompt | extra', ...rows].join('\n') + '\n');
const opens = L => L.filter(a => a.includes('new-window'));
const garden = path.join(base, 'garden app'), work = path.join(base, 'work');

try {
  for (const d of [dir, garden, work, path.join(dir, 'prompts')]) fs.mkdirSync(d, { recursive: true });
  for (const [f, t] of [['common.txt', 'Common rules.'], ['project.txt', 'You work on this project.'], ['overseer.txt', 'You are the overseer.'], ['hourly.txt', 'Hourly check-in: look around.']]) fs.writeFileSync(path.join(dir, 'prompts', f), `${t}\n`);
  conf([`overseer | . | overseer.txt | ${work}`, `garden-app | ${garden} | project.txt`]);

  // 1. --dry-run writes nothing: no ids, no prompts, no .sessions folder; it says "would start"
  const dr = run(['start', '--dry-run']);
  check(dr.code === 0 && !fs.existsSync(path.join(dir, '.sessions')) && /would start garden-app/.test(dr.out) && /^RUN tmux -L anzuelo-overseer new-window/m.test(dr.out) && !log().some(a => !a.includes('list-panes')), '--dry-run prints the commands, says "would start", and writes nothing', dr.out);

  // 2. start: its own tmux server, one window per row, ids and panes saved, CLAUDE_* cleared, no permission flag
  clearLog(); const s = run(['start']), I = ids(), L = opens(log());
  check(s.code === 0 && L.length === 2 && L.every(a => a[0] === '-L' && a[1] === 'anzuelo-overseer'), 'start: one window per row, in its own tmux server', s.out);
  check(/^[0-9a-f-]{36}$/.test(I.overseer?.id || '') && /^[0-9a-f-]{36}$/.test(I['garden-app']?.id || '') && I.overseer.id !== I['garden-app'].id && I.overseer.pane === '%1' && I['garden-app'].pane === '%2', 'start: each window\'s session id and pane id saved', JSON.stringify(I));
  check(fs.readFileSync(path.join(dir, '.sessions', '.gitignore'), 'utf8').trim() === '*', 'start: .sessions/ ignores itself (ids and prompts never committed)');
  const g = (L.find(a => a.includes('garden-app')) || []).join(' '), o = (L.find(a => a.includes('overseer') && !a.includes('garden-app')) || []).join(' ');
  check(g.includes(garden) && g.includes(`--session-id ${I['garden-app']?.id}`) && /--remote-control garden-app/.test(g) && /unset/.test(g) && /CLAUDE/.test(g), 'start: the folder, --session-id, a Remote Control name, and CLAUDE_* cleared', g);
  check(!/--permission-mode|skip-permissions/.test(JSON.stringify(log())), 'start: no permission flag by default (permission prompts stay on)');
  check(g.includes(`--add-dir ${dir}`) && !o.includes(`--add-dir ${dir}`) && o.includes(`--add-dir ${work}`) && !g.includes(`--add-dir ${work}`), 'start: a project session may read the coordinator folder; extra folders only on their own row', `${g}\n${o}`);
  const pf = fs.readFileSync(path.join(dir, '.sessions', 'prompt-garden-app.txt'), 'utf8');
  check(pf.includes(`The coordinator folder is ${dir}`) && pf.includes(path.join(dir, 'approvals', 'garden-app.md')) && pf.includes('You work on this project.') && pf.includes('Common rules.'), 'start: the first prompt names the coordinator folder, its files and this window\'s approval file, then the row\'s prompt and common.txt', pf);
  clearLog(); run(['start', 'garden-app'], { FAKE_CLAUDE_PLAIN: '1' });
  check(!/--remote-control/.test(JSON.stringify(log())), 'start: no --remote-control when the installed claude lacks it');

  // 3. start again: a row whose saved pane is alive is skipped
  const J = ids(); clearLog();
  const s2 = run(['start'], { FAKE_PANES: `${J.overseer.pane}:claude,${J['garden-app'].pane}:claude` });
  check(/skip overseer/.test(s2.out) && /skip garden-app/.test(s2.out) && !opens(log()).length, 'start: rows whose panes are open are skipped', s2.out);

  // 4. reopen: a running pane is left alone; a stopped one is replaced and resumed by its saved id
  clearLog(); const K = ids();
  const r = run(['reopen'], { FAKE_PANES: `${K.overseer.pane}:claude,${K['garden-app'].pane}:bash` });
  const rg = (opens(log())[0] || []).join(' ');
  check(r.code === 0 && /ok\s+overseer/.test(r.out) && opens(log()).length === 1 && rg.includes(`--resume ${K['garden-app'].id}`) && /Continue where you left off/.test(rg) && log().some(a => a.join(' ').includes(`kill-pane -t ${K['garden-app'].pane}`)), 'reopen: a running session is left alone; a stopped pane is replaced and resumed by its id', `${r.out}\n${JSON.stringify(log())}`);

  // 5. a pane the overseer did not start is never touched
  clearLog(); const M = ids(), stranger = '%77';
  run(['stop'], { FAKE_PANES: `${stranger}:claude` });
  run(['reopen', 'garden-app'], { FAKE_PANES: `${stranger}:claude` });
  check(!log().some(a => a.includes(stranger)) && !log().some(a => a.includes('send-keys')), 'stop and reopen never target a pane the overseer did not start', JSON.stringify(log()));

  // 6. stop and checkin type into listed, running panes only; checkin with no overseer running exits 1
  clearLog(); const N = ids(), both = `${N.overseer.pane}:claude,${N['garden-app'].pane}:claude`;
  const stp = run(['stop'], { FAKE_PANES: both });
  check(log().filter(a => a.includes('send-keys')).length === 2 && /reopen/.test(stp.out), 'stop: a stop request to each running listed session, and how to resume', stp.out);
  clearLog(); const ck = run(['checkin'], { FAKE_PANES: both });
  const sk = log().filter(a => a.includes('send-keys'));
  check(ck.code === 0 && sk.length === 1 && sk[0].includes(N.overseer.pane) && sk[0].some(x => /Hourly check-in/.test(x)), 'checkin: types the hourly prompt into the overseer\'s pane only', JSON.stringify(sk));
  const ck0 = run(['checkin']); check(ck0.code === 1 && /not running/.test(ck0.out), 'checkin: no overseer running says so and exits 1', ck0.out);
  // a session waiting on a permission or choice prompt never gets typed text plus Enter (Enter would pick "Yes")
  const ask = { [N['garden-app'].pane]: 'Bash command\n  rm -rf build\nDo you want to proceed?\n> 1. Yes\n  2. No\nEsc to cancel', [N.overseer.pane]: 'Would you like to continue?\n> 1. Yes\n  2. No' };
  clearLog(); const sp = run(['stop'], { FAKE_PANES: both, FAKE_SCREENS: JSON.stringify(ask) });
  check(!log().some(a => a.includes('send-keys')) && /garden-app is waiting on a prompt/.test(sp.out) && /Asked 0 session/.test(sp.out), 'stop: a session showing a permission prompt gets nothing typed, and the user is told', sp.out);
  clearLog(); const cp = run(['checkin'], { FAKE_PANES: both, FAKE_SCREENS: JSON.stringify(ask) });
  check(cp.code === 1 && !log().some(a => a.includes('send-keys')) && /overseer is waiting on a prompt/.test(cp.out), 'checkin: an overseer waiting on a prompt gets nothing typed, exit 1', cp.out);
  // peek: read-only, shows the screen and marks a waiting prompt
  clearLog(); const pk = run(['peek'], { FAKE_PANES: both, FAKE_SCREENS: JSON.stringify({ [N['garden-app'].pane]: ask[N['garden-app'].pane] }) });
  check(pk.code === 0 && /--- garden-app \(waiting on a prompt\)[\s\S]*rm -rf build/.test(pk.out) && /--- overseer\nworking/.test(pk.out) && !log().some(a => a.includes('send-keys') || a.includes('new-window') || a.includes('kill-pane')), 'peek: shows each session\'s last lines, marks a waiting prompt, changes nothing', pk.out);

  // 7. list
  const l = run(['list'], { FAKE_PANES: `${N.overseer.pane}:claude` });
  check(/garden-app \| .*garden app \| [0-9a-f-]{36} \| not open/.test(l.out) && /overseer \| .* \| running/.test(l.out), 'list: window | folder | id | state', l.out);

  // 8. refusals: nothing started, exit 2
  for (const [why, env, re] of [['no tmux', { PATH: claudeOnly }, /apt install tmux[\s\S]*brew install tmux/], ['no Claude Code', { PATH: tmuxOnly }, /Claude Code is not installed/], ['Windows', { OVERSEER_PLATFORM: 'win32' }, /WSL/]]) {
    clearLog(); const x = run(['start'], env); check(x.code === 2 && !opens(log()).length && re.test(x.out), `${why}: says what to do, starts nothing, exit 2`, x.out);
  }
  const keep = fs.readFileSync(path.join(dir, 'sessions.conf'), 'utf8');
  for (const [why, rows, re] of [['a claude-args line turning permission prompts off', ['claude-args: --dangerously-skip-permissions', `garden-app | ${garden} | project.txt`], /permission prompts/],
    ['a folder on two rows', [`garden-app | ${garden} | project.txt`, `garden-copy | ${garden} | project.txt`], /garden-app and garden-copy/],
    ['a folder that does not exist', [`ghost | ${path.join(base, 'nope')} | project.txt`], /does not exist[\s\S]*mkdir -p/]]) {
    conf(rows); clearLog(); const x = run(['start']); check(x.code === 2 && !opens(log()).length && re.test(x.out), `${why}: refused with what to fix, nothing started`, x.out);
  }
  fs.writeFileSync(path.join(dir, 'sessions.conf'), keep);

  // 9. two runs at once never lose each other's ids
  const one = path.join(base, 'one'), two = path.join(base, 'two'); fs.mkdirSync(one); fs.mkdirSync(two);
  conf([`one | ${one} | project.txt`, `two | ${two} | project.txt`]);
  fs.rmSync(path.join(dir, '.sessions'), { recursive: true, force: true });
  await Promise.all(['one', 'two'].map(w => new Promise(res => spawn(process.execPath, [SCRIPT, 'start', w, '--dir', dir], { env: { ...process.env, PATH: bin, OVERSEER_PLATFORM: 'linux', FAKE_PANES: '' }, stdio: 'ignore' }).on('exit', res))));
  const P = ids();
  check(!!P.one && !!P.two && !fs.existsSync(path.join(dir, '.sessions', 'ids.lock')), 'two runs at once: both ids kept, no lock left behind', JSON.stringify(P));

  // 10. add checks what it is given; retire deletes nothing
  const add = (args, cwd = base) => { const x = spawnSync(process.execPath, [SCRIPT, 'add', ...args, '--dir', dir], { cwd, encoding: 'utf8' }); return { code: x.status, out: x.stdout + x.stderr }; };
  const txt = () => fs.readFileSync(path.join(dir, 'sessions.conf'), 'utf8');
  fs.mkdirSync(path.join(base, 'notes'));
  const ad = add(['notes', 'notes', '--dry-run']);
  check(ad.code === 0 && /would add/.test(ad.out) && !/notes \|/.test(txt()), 'add --dry-run: says what it would add, writes nothing', ad.out);
  const am = add(['ghost', path.join(base, 'nope')]);
  check(am.code === 1 && /does not exist/.test(am.out) && !/ghost/.test(txt()), 'add: a missing folder is refused, with the mkdir command', am.out);
  const au = add(['again', one]);
  check(au.code === 1 && /already the folder of one/.test(au.out), 'add: a folder already listed is refused', au.out);
  const ok = add(['notes', 'notes']);
  check(ok.code === 0 && txt().includes(`notes | ${path.join(base, 'notes')} | project.txt`) && /no starter yet[\s\S]*new-project\.mjs/.test(ok.out), 'add: a relative folder is stored absolute, and a folder without the starter gets the command to add it', ok.out);
  const rt = spawnSync(process.execPath, [SCRIPT, 'retire', 'notes', '--dir', dir], { encoding: 'utf8' });
  check(rt.status === 0 && /^# retired \d{4}-\d{2}-\d{2}: notes \| /m.test(txt()) && !!ids().one, 'retire: the row becomes a dated comment; ids and files untouched', rt.stdout);
} finally {
  fs.rmSync(base, { recursive: true, force: true });
}
console.log(failed ? `overseer-sessions-test: FAIL (${failed})` : 'overseer-sessions-test: ALL PASS');
process.exit(failed ? 1 : 0);
