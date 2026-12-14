// Test for plan 2026-12-14-overseer-setup, Tasks 2 and 4: the overseer pack's tools/overseer/sessions.mjs. Every case
// runs --dry-run (prints the tmux commands, starts nothing) with the machine's state given through environment
// variables. Built-ins only. Run: node tools/starter/overseer-sessions-test.mjs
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
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'overseer-sessions-test-'));
const ENV = { OVERSEER_TMUX: 'present', OVERSEER_CLAUDE: 'rc', OVERSEER_PLATFORM: 'linux', OVERSEER_PANES: '' };
const run = (args, env = {}) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args, '--dir', dir, '--dry-run'], { encoding: 'utf8', env: { ...process.env, ...ENV, ...env } });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
};
const runs = out => out.split('\n').filter(l => l.startsWith('RUN '));
const opens = out => runs(out).filter(l => / new-window /.test(l));
const ids = () => { try { return Object.fromEntries(fs.readFileSync(path.join(dir, '.sessions', 'ids.env'), 'utf8').trim().split('\n').map(l => { const [w, id, pane] = l.split(' '); return [w, { id, pane }]; })); } catch { return {}; } };
const conf = rows => fs.writeFileSync(path.join(dir, 'sessions.conf'), ['# window | folder | prompt | extra', ...rows].join('\n') + '\n');

try {
  fs.mkdirSync(path.join(dir, 'prompts'));
  for (const [f, t] of [['common.txt', 'Common rules.'], ['project.txt', 'You work on this project.'], ['overseer.txt', 'You are the overseer.'], ['hourly.txt', 'Hourly check-in: look around.']]) fs.writeFileSync(path.join(dir, 'prompts', f), `${t}\n`);
  conf(['overseer | . | overseer.txt | /work', 'garden-app | /work/garden app | project.txt']);

  // 1. start: its own tmux server, one window per row, ids and panes saved, CLAUDE_* cleared, no permission flag
  const s = run(['start']), I = ids();
  check(s.code === 0 && opens(s.out).length === 2 && opens(s.out).every(l => l.startsWith('RUN tmux -L anzuelo-overseer ')), 'start: one window per row, in its own tmux server (-L anzuelo-overseer)', s.out);
  check(/^[0-9a-f-]{36}$/.test(I.overseer?.id || '') && /^[0-9a-f-]{36}$/.test(I['garden-app']?.id || '') && I.overseer.id !== I['garden-app'].id && I['garden-app'].pane === '%dry-garden-app', 'start: each window\'s session id and pane id saved in .sessions/ids.env', JSON.stringify(I));
  check(fs.readFileSync(path.join(dir, '.sessions', '.gitignore'), 'utf8').trim() === '*', 'start: .sessions/ ignores itself, so ids and prompts are never committed');
  const g = opens(s.out).find(l => / -n garden-app /.test(l)) || '';
  check(g.includes('/work/garden app') && g.includes(`--session-id ${I['garden-app']?.id}`) && /--remote-control garden-app/.test(g), 'start: the folder (with its space), --session-id, and a Remote Control name when claude supports it', g);
  check(/unset/.test(g) && /CLAUDE/.test(g), 'start: every launch clears the CLAUDE_* variables first', g);
  check(!/--permission-mode|skip-permissions/.test(s.out), 'start: no permission flag by default (permission prompts stay on)', g);
  check(/--add-dir \/work\b/.test(opens(s.out).find(l => / -n overseer /.test(l)) || '') && !/--add-dir/.test(g), 'start: extra folders become --add-dir, only on their own row');
  const pf = fs.readFileSync(path.join(dir, '.sessions', 'prompt-garden-app.txt'), 'utf8');
  check(pf.includes('You work on this project.') && pf.includes('Common rules.'), 'start: the first prompt is the row\'s prompt plus prompts/common.txt');
  const plain = run(['start'], { OVERSEER_CLAUDE: 'plain', OVERSEER_PANES: '' });
  check(!/--remote-control/.test(plain.out), 'start: no --remote-control when the installed claude lacks it', plain.out);

  // 2. start again: a row whose saved pane is alive is skipped
  conf(['overseer | . | overseer.txt | /work', 'garden-app | /work/garden app | project.txt']);
  fs.rmSync(path.join(dir, '.sessions'), { recursive: true, force: true }); run(['start']);
  const s2 = run(['start'], { OVERSEER_PANES: '%dry-overseer:claude' });
  check(/skip overseer/.test(s2.out) && opens(s2.out).length === 1, 'start: a row whose pane is open is skipped', s2.out);

  // 3. reopen: a running pane is left alone; a stopped one is replaced and resumed by its saved id
  const J = ids();
  const r = run(['reopen'], { OVERSEER_PANES: `${J.overseer.pane}:claude,${J['garden-app'].pane}:bash` });
  const rg = opens(r.out).find(l => / -n garden-app /.test(l)) || '';
  check(r.code === 0 && /ok\s+overseer/.test(r.out) && !opens(r.out).some(l => / -n overseer /.test(l)), 'reopen: a running session is left alone', r.out);
  check(rg.includes(`--resume ${J['garden-app'].id}`) && runs(r.out).some(l => l.includes(`kill-pane -t ${J['garden-app'].pane}`)) && /Continue where you left off/.test(rg), 'reopen: a stopped pane is replaced and resumed by its id, told to continue', r.out);

  // 4. a window the overseer did not start is never touched, even with the same name
  const stranger = '%77';
  const st = run(['stop'], { OVERSEER_PANES: `${stranger}:claude` });
  check(!runs(st.out).length, 'stop: an unlisted pane (a window the user opened) gets nothing', st.out);
  const r2 = run(['reopen', 'garden-app'], { OVERSEER_PANES: `${stranger}:claude` });
  check(!runs(r2.out).some(l => l.includes(stranger)) && opens(r2.out).length === 1, 'reopen: never targets an unlisted pane; only the named row', r2.out);

  // 5. stop and checkin type into listed, running panes only
  const K = ids(), both = `${K.overseer.pane}:claude,${K['garden-app'].pane}:claude`;
  const stp = run(['stop'], { OVERSEER_PANES: both });
  check(runs(stp.out).filter(l => / send-keys /.test(l)).length === 2 && /reopen/.test(stp.out.split('\n').filter(x => !x.startsWith('RUN ')).join(' ')), 'stop: a stop request to each running listed session, and how to resume', stp.out);
  const ck = run(['checkin'], { OVERSEER_PANES: both });
  check(runs(ck.out).length === 1 && runs(ck.out)[0].includes(`send-keys -t ${K.overseer.pane}`) && /Hourly check-in/.test(runs(ck.out)[0]), 'checkin: types the hourly prompt into the overseer\'s pane only', ck.out);

  // 6. list
  const l = run(['list'], { OVERSEER_PANES: `${K.overseer.pane}:claude` });
  check(/garden-app \| \/work\/garden app \| [0-9a-f-]{36} \| not open/.test(l.out) && /overseer \| .* \| running/.test(l.out), 'list: window | folder | id | state', l.out);

  // 7. refusals: no tmux, no claude, Windows, a permission bypass, a folder named twice; nothing started, exit 2
  for (const [why, env, re] of [['no tmux', { OVERSEER_TMUX: 'missing' }, /apt install tmux[\s\S]*brew install tmux/], ['no Claude Code', { OVERSEER_CLAUDE: 'missing' }, /Claude Code is not installed/], ['Windows', { OVERSEER_PLATFORM: 'win32' }, /WSL/]]) {
    const x = run(['start'], env); check(x.code === 2 && !runs(x.out).length && re.test(x.out), `${why}: says what to do, starts nothing, exit 2`, x.out);
  }
  conf(['claude-args: --dangerously-skip-permissions', 'garden-app | /work/garden app | project.txt']);
  const bp = run(['start']); check(bp.code === 2 && !runs(bp.out).length && /permission prompts/.test(bp.out), 'a claude-args line turning permission prompts off is refused', bp.out);
  conf(['garden-app | /work/garden app | project.txt', 'garden-copy | /work/garden app | project.txt']);
  const d = run(['start']); check(d.code === 2 && !runs(d.out).length && /garden-app and garden-copy/.test(d.out), 'a folder on two rows: both named, nothing started', d.out);

  // 8. two runs at once never lose each other's ids
  conf(['one | /work/one | project.txt', 'two | /work/two | project.txt']);
  fs.rmSync(path.join(dir, '.sessions'), { recursive: true, force: true });
  await Promise.all(['one', 'two'].map(w => new Promise(res => spawn(process.execPath, [SCRIPT, 'start', w, '--dir', dir, '--dry-run'], { env: { ...process.env, ...ENV }, stdio: 'ignore' }).on('exit', res))));
  const L = ids();
  check(!!L.one && !!L.two && !fs.existsSync(path.join(dir, '.sessions', 'ids.lock')), 'two runs at once: both ids kept, no lock left behind', JSON.stringify(L));

  // 9. add and retire edit sessions.conf; retire deletes nothing
  const a = spawnSync(process.execPath, [SCRIPT, 'add', 'notes', '/work/notes', '--dir', dir], { encoding: 'utf8' });
  check(a.status === 0 && /^notes \| \/work\/notes \| project\.txt$/m.test(fs.readFileSync(path.join(dir, 'sessions.conf'), 'utf8')), 'add: appends a row', a.stdout);
  const rt = spawnSync(process.execPath, [SCRIPT, 'retire', 'notes', '--dir', dir], { encoding: 'utf8' });
  check(rt.status === 0 && /^# retired \d{4}-\d{2}-\d{2}: notes \| \/work\/notes \| project\.txt$/m.test(fs.readFileSync(path.join(dir, 'sessions.conf'), 'utf8')) && !!ids().one, 'retire: the row becomes a dated comment; ids and files untouched', rt.stdout);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(failed ? `overseer-sessions-test: FAIL (${failed})` : 'overseer-sessions-test: ALL PASS');
process.exit(failed ? 1 : 0);
