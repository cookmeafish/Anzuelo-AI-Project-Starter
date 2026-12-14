#!/usr/bin/env node
// Starts, reopens, lists and stops the overseer's Claude Code sessions, one tmux window each, from the coordinator
// folder's sessions.conf (the overseer pack; the starter's plan 2026-12-14-overseer-setup, Tasks 2 and 4).
//   node tools/overseer/sessions.mjs start|reopen|list|peek|stop|checkin [window ...] [--dir FOLDER] [--dry-run]
//   (peek: the last lines a session shows, read-only; stop and checkin never type into a session waiting on a prompt)
//   node tools/overseer/sessions.mjs add NAME FOLDER [PROMPT] [--dry-run]   |   retire NAME
// sessions.conf: one row per session, "window | folder | prompt file (in prompts/) | extra folders", "#" comments, and
// an optional "claude-args: ..." line added to every launch.
// Rules this keeps (each learned the hard way):
// - Everything runs in its own tmux server (tmux -L anzuelo-overseer), and reopen, stop and checkin act only on the
//   panes this script started, recorded by pane id in .sessions/ids.env: a window the user opened is never touched,
//   whatever its name.
// - A session launched from inside another Claude session inherits its CLAUDE_* variables and starts as a child (no
//   transcript of its own, no messaging), so every launch clears them.
// - Permission prompts stay on: no permission flag by default, and a claude-args line that turns them off is refused.
// - Each project session is told where the coordinator folder is and may read it (--add-dir), so "the shared facts"
//   and "approvals/" mean the same files to every session.
// - Two sessions in one folder overwrite each other's work, so a folder named twice is refused; so is a missing one.
// - A running session is never restarted. retire deletes nothing: the row becomes a "# retired" comment.
// - --dry-run prints each tmux command as "RUN ..." and writes nothing at all, so a later real reopen never resumes a
//   conversation that only a dry run made up.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const argv = process.argv.slice(2);
const flag = n => { const i = argv.indexOf(n); if (i < 0) return null; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const DRY = argv.includes('--dry-run'); if (DRY) argv.splice(argv.indexOf('--dry-run'), 1);
const DIR = path.resolve(flag('--dir') || process.cwd());
const [cmd, ...names] = argv;
const SOCK = 'anzuelo-overseer', SESSION = 'overseer';
const STATE = path.join(DIR, '.sessions'), IDS = path.join(STATE, 'ids.env'), LOCK = path.join(STATE, 'ids.lock');
const CONF = path.join(DIR, 'sessions.conf');
const RESUME = 'Resumed after a restart. Continue where you left off: read the shared facts, the queue and your status first, then keep working.';
const STOP = 'Stop request from the overseer: finish your current step, write your next step to your status file, then stop and wait.';
const UNSAFE = /--dangerously-skip-permissions|--permission-mode[\s=]+bypassPermissions|--allow-dangerously-skip-permissions/;

const say = s => console.log(s);
const q = s => /^[\w./:=@%+-]+$/.test(s) ? s : `'${String(s).replace(/'/g, `'\\''`)}'`;
const tmux = (args, opts = {}) => spawnSync('tmux', ['-L', SOCK, ...args], { encoding: 'utf8', windowsHide: true, ...opts });
const run = (args, capture = false) => {
  if (DRY) { say(`RUN tmux -L ${SOCK} ${args.map(q).join(' ')}`); return ''; }
  const r = tmux(args, capture ? {} : { stdio: 'inherit' });
  if (r.status !== 0) say(`tmux ${args[0]} failed (exit ${r.status})`);
  return capture ? String(r.stdout || '').trim() : '';
};
// live panes: id -> the command running in it
const panes = () => new Map(String(tmux(['list-panes', '-a', '-F', '#{pane_id}:#{pane_current_command}']).stdout || '').split('\n')
  .map(s => s.trim()).filter(Boolean).map(s => { const i = s.indexOf(':'); return [s.slice(0, i), s.slice(i + 1)]; }));
const isClaude = c => /claude|node/i.test(c || '');
// what a pane shows now (its last lines); a session waiting on a permission or choice prompt must never get typed text
// plus Enter, which would pick the highlighted answer (usually "Yes") in the user's name
const screen = pane => String(tmux(['capture-pane', '-p', '-t', pane]).stdout || '');
const PROMPT = /Do you want to|Would you like to|\b1\.\s*Yes\b|\(y\/n\)|\[y\/N\]|Esc to cancel|Esc to exit|Press Enter to|Enter to confirm|Enter to select/i;
const waitsOnPrompt = pane => PROMPT.test(screen(pane).trimEnd().split('\n').slice(-15).join('\n'));

function readConf() {
  if (!fs.existsSync(CONF)) { say(`No sessions.conf in ${DIR}. Run this from the coordinator folder, or pass --dir FOLDER.`); process.exit(1); }
  const rows = [], extra = [];
  for (const raw of fs.readFileSync(CONF, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^claude-args:\s*(.*)$/); if (m) { extra.push(...m[1].split(/\s+/).filter(Boolean)); continue; }
    const [win, folder, prompt = '', dirs = ''] = line.split('|').map(s => s.trim());
    if (win && folder) rows.push({ win, folder: path.resolve(DIR, folder), prompt, dirs: dirs.split(/\s+/).filter(Boolean) });
  }
  return { rows, extra };
}

// .sessions/ids.env: "window session-id pane-id" per line; written whole (temp file, then rename) under a lock file,
// so two runs at once never lose each other's lines
const readIds = () => { const m = new Map(); try { for (const l of fs.readFileSync(IDS, 'utf8').split('\n')) { const [w, id, pane = '-'] = l.trim().split(/\s+/); if (w && id) m.set(w, { id, pane }); } } catch { } return m; };
function updateIds(change) {
  fs.mkdirSync(STATE, { recursive: true });
  if (!fs.existsSync(path.join(STATE, '.gitignore'))) fs.writeFileSync(path.join(STATE, '.gitignore'), '*\n');
  for (let i = 0; ; i++) {
    try { fs.writeFileSync(LOCK, String(process.pid), { flag: 'wx' }); break; } catch {
      try { if (Date.now() - fs.statSync(LOCK).mtimeMs > 10_000) { fs.rmSync(LOCK, { force: true }); continue; } } catch { }
      if (i > 200) { say('ids.env is locked by another run; try again.'); process.exit(1); }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
  try {
    const m = readIds(); change(m);
    const tmp = `${IDS}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, [...m].map(([w, v]) => `${w} ${v.id} ${v.pane}`).join('\n') + '\n');
    fs.renameSync(tmp, IDS);
  } finally { fs.rmSync(LOCK, { force: true }); }
}

function preflight(rows, chosen, extra) {
  if ((process.env.OVERSEER_PLATFORM || process.platform) === 'win32') { say('This needs a Linux shell. On Windows: install WSL (run "wsl --install" in an admin PowerShell), open Ubuntu, and run this command there. Nothing was started.'); process.exit(2); }
  const cl = spawnSync('claude', ['--help'], { encoding: 'utf8', windowsHide: true });
  if (cl.error || cl.status === null) { say('Claude Code is not installed (or not on PATH), so no session was started. Install it (https://docs.claude.com/en/docs/claude-code), run "claude" once to log in, then run this again.'); process.exit(2); }
  if (spawnSync('tmux', ['-V'], { windowsHide: true }).status !== 0) { say('tmux is not installed, so no session was started. Install it, then run this again:\n  sudo apt install tmux    (Debian, Ubuntu, WSL)\n  sudo dnf install tmux    (Fedora)\n  brew install tmux        (Mac)'); process.exit(2); }
  if (UNSAFE.test(extra.join(' '))) { say('sessions.conf asks to turn permission prompts off (claude-args). The overseer keeps them on; remove that option. Nothing was started.'); process.exit(2); }
  const seen = new Map(), bad = [];
  for (const r of rows) { if (seen.has(r.folder)) bad.push(`${seen.get(r.folder)} and ${r.win} both use ${r.folder}: give each its own folder`); else seen.set(r.folder, r.win); }
  for (const r of chosen) if (!fs.existsSync(r.folder)) bad.push(`${r.win}: ${r.folder} does not exist (make it: mkdir -p ${q(r.folder)})`);
  if (bad.length) { say(`sessions.conf needs a fix first:\n  ${bad.join('\n  ')}\nNothing was started.`); process.exit(2); }
  if (!DRY && tmux(['has-session', '-t', SESSION]).status !== 0) tmux(['new-session', '-d', '-s', SESSION, '-n', 'shell']);
  return /--remote-control/.test(cl.stdout || '');
}
// the command a window runs: clear CLAUDE_* (POSIX sh, whatever the login shell), then claude; a project session may
// read the coordinator folder
const launch = (row, extra, rc, tail) => `unset $(env | sed -n 's/^\\(CLAUDE[A-Za-z0-9_]*\\)=.*/\\1/p'); exec claude ${[
  ...(rc ? ['--remote-control', row.win] : []), ...extra, ...(row.folder === DIR ? [] : ['--add-dir', DIR]),
  ...row.dirs.flatMap(d => ['--add-dir', d]), ...tail].map(q).join(' ')}`;
const open = (row, cmdline) => run(['new-window', '-d', '-P', '-F', '#{pane_id}', '-t', SESSION, '-n', row.win, '-c', row.folder, cmdline], true);
const promptOf = r => {
  const rd = f => { try { return fs.readFileSync(path.join(DIR, 'prompts', f), 'utf8'); } catch { return ''; } };
  return [`Your window: ${r.win}. The coordinator folder is ${DIR}: "the shared facts" is ${path.join(DIR, 'SHARED-FACTS.md')}, the queue ${path.join(DIR, 'QUEUE.md')}, and approvals go in ${path.join(DIR, 'approvals', `${r.win}.md`)}.`,
    rd(r.prompt), rd('common.txt')].filter(Boolean).join('\n');
};

const conf = ['add', 'retire'].includes(cmd) || !cmd ? null : readConf();
const chosen = conf ? conf.rows.filter(r => !names.length || names.includes(r.win)) : [];
if (cmd === 'list') {
  const ids = readIds(), live = panes();
  for (const r of conf.rows) { const v = ids.get(r.win); say(`${r.win} | ${r.folder} | ${v ? v.id : '-'} | ${v && live.has(v.pane) ? (isClaude(live.get(v.pane)) ? 'running' : 'stopped') : 'not open'}`); }
} else if (cmd === 'start') {
  const rc = preflight(conf.rows, chosen, conf.extra), ids = readIds(), live = panes();
  for (const r of chosen) {
    const v = ids.get(r.win);
    if (v && live.has(v.pane)) { say(`skip ${r.win}: already open (reopen brings back a stopped one)`); continue; }
    const id = crypto.randomUUID(), pf = path.join(STATE, `prompt-${r.win}.txt`);
    if (!DRY) { fs.mkdirSync(STATE, { recursive: true }); fs.writeFileSync(pf, promptOf(r)); }
    const pane = open(r, `${launch(r, conf.extra, rc, ['--session-id', id])} "$(cat ${q(pf)})"`);
    if (DRY) { say(`would start ${r.win} in ${r.folder}`); continue; }
    updateIds(m => m.set(r.win, { id, pane: pane || '-' }));
    say(`started ${r.win} (${id}) in ${r.folder}`);
  }
} else if (cmd === 'reopen') {
  const rc = preflight(conf.rows, chosen, conf.extra), ids = readIds(), live = panes();
  for (const r of chosen) {
    const v = ids.get(r.win);
    if (!v) { say(`skip ${r.win}: never started here (use start)`); continue; }
    if (live.has(v.pane) && isClaude(live.get(v.pane))) { say(`ok   ${r.win}: running`); continue; }
    if (live.has(v.pane)) run(['kill-pane', '-t', v.pane]);
    const pane = open(r, launch(r, conf.extra, rc, ['--resume', v.id, RESUME]));
    if (DRY) { say(`would reopen ${r.win} (${v.id})`); continue; }
    updateIds(m => m.set(r.win, { id: v.id, pane: pane || '-' }));
    say(`reopened ${r.win} (${v.id})`);
  }
} else if (cmd === 'stop' || cmd === 'checkin') {
  const ids = readIds(), live = panes();
  const text = cmd === 'stop' ? STOP : (() => { try { return fs.readFileSync(path.join(DIR, 'prompts', 'hourly.txt'), 'utf8').replace(/\s+/g, ' ').trim(); } catch { return ''; } })();
  if (!text) { say('No prompts/hourly.txt in the coordinator folder.'); process.exit(1); }
  const targets = cmd === 'stop' ? chosen : conf.rows.filter(r => r.win === 'overseer');
  let n = 0; const held = [];
  for (const r of targets) {
    const v = ids.get(r.win);
    if (!v || !live.has(v.pane) || !isClaude(live.get(v.pane))) continue;
    if (waitsOnPrompt(v.pane)) { held.push(r.win); continue; }
    run(['send-keys', '-t', v.pane, text, 'Enter']); n++;
  }
  for (const w of held) say(`${w} is waiting on a prompt (a permission or a choice): nothing was typed there. Answer it in that window first.`);
  if (cmd === 'stop') say(`Asked ${n} session(s) to stop after their current step. To bring them back later: node tools/overseer/sessions.mjs reopen`);
  else if (n) say('Sent the hourly check-in to the overseer.');
  else if (held.length) process.exit(1);
  else { say('The overseer is not running: start or reopen it first.'); process.exit(1); }
} else if (cmd === 'peek') {
  // read-only: the last lines a listed session shows, to see what it is doing or whether it waits on a prompt
  const ids = readIds(), live = panes();
  for (const r of chosen) {
    const v = ids.get(r.win);
    if (!v || !live.has(v.pane)) { say(`--- ${r.win}: not open`); continue; }
    const lines = screen(v.pane).trimEnd().split('\n').slice(-20);
    say(`--- ${r.win}${waitsOnPrompt(v.pane) ? ' (waiting on a prompt)' : ''}\n${lines.join('\n')}`);
  }
} else if (cmd === 'add') {
  const [name, folderArg, prompt = 'project.txt'] = names;
  if (!name || !folderArg || !/^[\w.-]+$/.test(name)) { say('usage: node tools/overseer/sessions.mjs add NAME FOLDER [PROMPT]   (NAME: letters, digits, - _ .)'); process.exit(1); }
  const folder = path.resolve(process.cwd(), folderArg.replace(/^~(?=\/|$)/, process.env.HOME || '~'));
  const text = fs.existsSync(CONF) ? fs.readFileSync(CONF, 'utf8') : '';
  const rows = text.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#') && !/^claude-args:/.test(l)).map(l => l.split('|').map(s => s.trim()));
  if (rows.some(r => r[0] === name)) { say(`${name} is already in sessions.conf.`); process.exit(1); }
  const dup = rows.find(r => r[1] && path.resolve(DIR, r[1]) === folder);
  if (dup) { say(`${folder} is already the folder of ${dup[0]}: two sessions in one folder would overwrite each other's work.`); process.exit(1); }
  if (!fs.existsSync(folder)) { say(`${folder} does not exist. Make it first (mkdir -p ${q(folder)}), then add it.`); process.exit(1); }
  const line = `${name} | ${folder} | ${prompt}`;
  if (DRY) { say(`would add: ${line}`); process.exit(0); }
  fs.writeFileSync(CONF, `${text}${text.endsWith('\n') || !text ? '' : '\n'}${line}\n`);
  say(`added ${name} (${folder}). Start it with: node tools/overseer/sessions.mjs start ${name}`);
  if (!fs.existsSync(path.join(folder, 'AGENTS.md'))) say(`It has no starter yet. To give it one: node tools/new-project.mjs ${q(folder)} (its session then runs setup).`);
} else if (cmd === 'retire') {
  const [name] = names, day = new Date().toISOString().slice(0, 10);
  const text = fs.existsSync(CONF) ? fs.readFileSync(CONF, 'utf8') : '';
  const re = new RegExp(`^(${(name || '-').replace(/\./g, '\\.')}\\s*\\|.*)$`, 'm');
  if (!name || !re.test(text)) { say(`${name || '(no name)'} is not in sessions.conf.`); process.exit(1); }
  if (DRY) { say(`would retire ${name}`); process.exit(0); }
  fs.writeFileSync(CONF, text.replace(re, `# retired ${day}: $1`));
  say(`retired ${name}: its row is kept as a comment in sessions.conf; its session and files are untouched.`);
} else {
  say('usage: node tools/overseer/sessions.mjs start|reopen|list|peek|stop|checkin [window ...] [--dir FOLDER] [--dry-run]\n       node tools/overseer/sessions.mjs add NAME FOLDER [PROMPT] | retire NAME');
  process.exit(1);
}
