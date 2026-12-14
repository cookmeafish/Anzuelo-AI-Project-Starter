import './hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT } from './settings.mjs';

// node tools/hooks/hooks.mjs bench   times each hook event (median of 3 runs, without writing any hook state).
export function bench(runs = 3) {
  // a one-turn transcript, as every real host sends: without one the Stop hook re-runs validators itself (the path for
  // agents without hooks), and the bench timed that instead. Lesson: a project with every skill read 780 ms at Stop.
  const tp = path.join(os.tmpdir(), `starter-bench-${process.pid}.jsonl`);
  fs.writeFileSync(tp, JSON.stringify({ type: 'user', timestamp: new Date().toISOString(), message: { role: 'user', content: 'what does the brief say' } }) + '\n');
  const sample = JSON.stringify({ prompt: 'what does the brief say', tool_name: 'Read', tool_input: { file_path: 'README.md' }, transcript_path: tp, last_assistant_message: 'It says what the project is for.' });
  const out = {};
  for (const ev of ['prompt', 'pretool', 'stop']) {
    const ms = [];
    for (let i = 0; i < runs; i++) { const t = Date.now(); spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'hooks.mjs'), ev], { cwd: ROOT, input: sample, stdio: ['pipe', 'ignore', 'ignore'], timeout: 30000, env: { ...process.env, STARTER_BENCH: '1' } }); ms.push(Date.now() - t); }
    out[ev] = ms.sort((a, b) => a - b)[Math.floor(runs / 2)];
  }
  try { fs.unlinkSync(tp); } catch { }
  return out;
}
