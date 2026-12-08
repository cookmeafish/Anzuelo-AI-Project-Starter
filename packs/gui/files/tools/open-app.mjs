#!/usr/bin/env node
// Open the app for the user so it keeps running after the agent's command ends. No dependencies.
//   node tools/open-app.mjs "<start command>" [--port 8000] [--wait 20000]
// A process started from the agent's shell belongs to that call and can die with it (on Windows, the call's job
// object). So: on Windows the command goes into a launcher in .cache/open-app/ that Explorer starts, outside the
// agent's process tree; elsewhere it starts in a session of its own. Output goes to .cache/open-app/<time>.log.
// With --port it waits until the app answers there, then prints "OPEN: running ... at http://127.0.0.1:<port>/".
// Servers that tests start and stop themselves keep their own start (tools/screenshot.mjs --launch): this is only for
// what the user is handed. (Plan gui-testing-gaps, Task 7; oversight, 2026-11-12: a helper server started for the
// user stopped answering partway through a later run)
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : d; };
const cmd = args.find((a, i) => !a.startsWith('--') && !['--port', '--wait'].includes(args[i - 1]));
if (!cmd) { console.log('usage: node tools/open-app.mjs "<start command>" [--port N] [--wait ms]'); process.exit(1); }
const port = Number(opt('--port', 0)), wait = Number(opt('--wait', 20000)), dir = path.join(process.cwd(), '.cache', 'open-app');
fs.mkdirSync(dir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19), log = path.join(dir, `${stamp}.log`);

let pid = 0;
if (process.platform === 'win32') {
  const launcher = path.join(dir, `${stamp}.cmd`);
  fs.writeFileSync(launcher, `@echo off\r\ncd /d "${process.cwd()}"\r\n${cmd} >> "${log}" 2>&1\r\n`);
  spawn('explorer.exe', [launcher], { detached: true, stdio: 'ignore', windowsHide: true }).unref(); // (hides only Explorer's own start; the app shows its window)
} else {
  const out = fs.openSync(log, 'a'), child = spawn('/bin/sh', ['-c', cmd], { cwd: process.cwd(), detached: true, stdio: ['ignore', out, out], windowsHide: true });
  pid = child.pid; child.unref();
}

const answers = () => new Promise(res => { const s = net.connect(port, '127.0.0.1'); s.once('connect', () => { s.destroy(); res(true); }); s.once('error', () => res(false)); });
const where = port ? ` at http://127.0.0.1:${port}/` : '', who = pid ? ` (pid ${pid}; stop it with: kill -- -${pid})` : ' (started through Explorer)';
if (port) {
  const until = Date.now() + wait; let up = false;
  while (!(up = await answers()) && Date.now() < until) await new Promise(r => setTimeout(r, 250));
  if (!up) { console.log(`FAIL: nothing answers on port ${port} after ${wait} ms; its output: ${path.relative(process.cwd(), log)}`); process.exit(1); }
}
console.log(`OPEN: running${where}${who}; output in ${path.relative(process.cwd(), log).split(path.sep).join('/')}`);
process.exit(0);
