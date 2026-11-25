#!/usr/bin/env node
// No leaks that slow the computer: what a test run or a release chain leaves behind, counted before and after.
//   node tools/starter/leaks.mjs --save <file>      write a snapshot
//   node tools/starter/leaks.mjs --compare <file>   compare now with it; exit 1 when a count rose past its budget
// Counts: entries in the temp folder and under <temp>/anzuelo-tests, files in the hooks' compile cache, whether Node's
// default compile cache grew, the test transcript folders in ~/.claude/projects, frozen copies, test processes still
// running, and the kernel pool (Windows). User rule, 2026-11-12: the engine and every project using it leave nothing
// that slows the computer; a compile cache had grown to about 2.65 million files without anyone seeing it.
import '../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const T = os.tmpdir(), HOME = os.homedir();
const ls = d => { try { return fs.readdirSync(d); } catch { return []; } };
const mtime = d => { try { return fs.statSync(d).mtimeMs; } catch { return 0; } };
// (a rise of up to this much is not a leak: other programs use the temp folder too; a chain keeps its own frozen copy)
export const BUDGET = { temp: 25, tests: 2, cache: 600, nodeCache: 0, transcripts: 0, frozen: 1, anzuelo: 0, processes: 0, pagedMB: 300 };

export function snapshot() {
  const cc = path.join(T, 'anzuelo-compile-cache'), nc = path.join(T, 'node-compile-cache');
  const s = {
    temp: ls(T).length,
    tests: ls(path.join(T, 'anzuelo-tests')).filter(n => n !== 'STOP').length + ls(path.join(T, 'anzuelo-tests', 'projects')).reduce((n, p) => n + ls(path.join(T, 'anzuelo-tests', 'projects', p)).length, 0),
    cache: ls(cc).reduce((n, v) => n + ls(path.join(cc, v)).length, 0),
    // (Node's default cache is only stat'ed: listing millions of files would itself take minutes)
    nodeCacheAt: Object.fromEntries(ls(nc).map(v => [v, mtime(path.join(nc, v))])),
    // (a release runs with its own TEMP under ~/.anzuelo-frozen/tmp-<key>: its test transcripts are named after that path too)
    transcripts: ls(path.join(HOME, '.claude', 'projects')).filter(n => /AppData-Local-Temp|anzuelo-frozen-tmp-/i.test(n)).length,
    frozen: ls(path.join(HOME, '.anzuelo-frozen')).length,
    anzuelo: ls(path.join(HOME, '.anzuelo')).length, // (the real ~/.anzuelo (private-term lists): a test that writes there leaks into every project's guard, 2026-11-25)
    // (the machine's own temp folder, when a release redirected TEMP: reported only, never judged, since other programs
    // and other projects' sessions write there too. Oversight, 2026-11-15)
    systemTemp: process.env.ANZUELO_SYSTEM_TEMP ? ls(process.env.ANZUELO_SYSTEM_TEMP).length : null,
    processes: 0, pagedMB: null, nonpagedMB: null,
  };
  if (process.platform === 'win32') {
    const ps = spawnSync('powershell.exe', ['-NoProfile', '-Command', "$m = Get-CimInstance Win32_PerfRawData_PerfOS_Memory; $p = @(Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -match 'anzuelo-tests|anzuelo-frozen' -and $_.ProcessId -ne " + process.pid + " }).Count; '{0} {1} {2}' -f [math]::Round($m.PoolPagedBytes/1MB), [math]::Round($m.PoolNonpagedBytes/1MB), $p"], { encoding: 'utf8', timeout: 60000, windowsHide: true });
    const [pg, np, pr] = (ps.stdout || '').trim().split(/\s+/).map(Number);
    if (Number.isFinite(pg)) Object.assign(s, { pagedMB: pg, nonpagedMB: np, processes: pr });
    // (the kernel's live File objects, from the pool-tag reader: each start of a program outside System32 leaves about one
    // for good, about 5,900 per v2 self-test run (2026-11-15). Reported and recorded; judged once releases give a budget)
    const pt = path.join(path.dirname(fileURLToPath(import.meta.url)), 'pooltags.ps1'), csv = path.join(T, `leaks-pool-${process.pid}.csv`);
    try { spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', pt, '-Csv', csv], { timeout: 60000, windowsHide: true });
      const row = fs.readFileSync(csv, 'utf8').split(/\r?\n/).map(l => l.replace(/"/g, '').split(',')).find(c => c[0] === 'File'); if (row) s.fileLive = Number(row[4]); } catch { } finally { fs.rmSync(csv, { force: true }); }
  } else if (process.platform === 'linux') {
    // (Linux has no paged pool: the kernel's unreclaimable slab (SUnreclaim) stands for kernel memory a leak would hold, and
    // the leftover test processes are read from /proc, as the Windows probe counts them. The move to Linux, 2026-11-23)
    try { const kb = Number(/^SUnreclaim:\s+(\d+)/m.exec(fs.readFileSync('/proc/meminfo', 'utf8'))?.[1]); if (Number.isFinite(kb)) s.pagedMB = Math.round(kb / 1024); } catch { }
    s.processes = ls('/proc').filter(p => /^\d+$/.test(p) && Number(p) !== process.pid).filter(p => { try { const c = fs.readFileSync(`/proc/${p}/cmdline`, 'utf8').split('\0'); return /(^|\/)node$/.test(c[0]) && /anzuelo-tests|anzuelo-frozen/.test(c.join(' ')); } catch { return false; } }).length;
  }
  return s;
}

// The rises past their budget, one plain line each ([] when nothing leaked)
export function compare(before, after, budget = BUDGET) {
  const out = [];
  for (const k of ['temp', 'tests', 'cache', 'transcripts', 'frozen', 'anzuelo']) if ((after[k] ?? 0) - (before[k] ?? 0) > budget[k]) out.push(`${k}: ${before[k]} -> ${after[k]} (budget +${budget[k]})`);
  const grew = Object.entries(after.nodeCacheAt || {}).filter(([v, t]) => t > (before.nodeCacheAt?.[v] || 0)).map(([v]) => v);
  if (grew.length > budget.nodeCache) out.push(`Node's default compile cache grew: ${grew.join(', ')}`);
  if (after.processes > budget.processes) out.push(`processes: ${after.processes} test processes still running`);
  if (before.pagedMB != null && after.pagedMB != null && after.pagedMB - before.pagedMB > budget.pagedMB) out.push(`kernel pool (paged): ${before.pagedMB} -> ${after.pagedMB} MB (budget +${budget.pagedMB})`);
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--save'), j = process.argv.indexOf('--compare');
  if (i > 0 && process.argv[i + 1]) { const s = snapshot(); fs.writeFileSync(process.argv[i + 1], JSON.stringify(s)); console.log(`leaks: snapshot saved (${JSON.stringify({ ...s, nodeCacheAt: undefined })})`); }
  else if (j > 0 && process.argv[j + 1]) {
    // (--skip-paged: while a release's copies still exist the kernel pool holds their files' cache, so the paged budget is
    // judged after cleanup (two-chains.sh) and only reported here; --record <proof> <label> keeps both readings in the
    // proof, so growth that survives cleanup stays visible. Oversight, 2026-11-15: a fresh boot's file cache failed a chain)
    const skip = process.argv.includes('--skip-paged'), r = process.argv.indexOf('--record');
    const before = JSON.parse(fs.readFileSync(process.argv[j + 1], 'utf8')), after = snapshot(), bad = compare(before, after, skip ? { ...BUDGET, pagedMB: Infinity } : BUDGET);
    if (before.pagedMB != null && after.pagedMB != null) console.log(`paged: ${before.pagedMB} -> ${after.pagedMB} MB${skip ? ' (judged after cleanup)' : ''}`);
    if (before.fileLive != null && after.fileLive != null) console.log(`kernel File objects: ${before.fileLive} -> ${after.fileLive} (${after.fileLive - before.fileLive >= 0 ? '+' : ''}${after.fileLive - before.fileLive}; reported, no budget yet)`);
    if (before.systemTemp != null && after.systemTemp != null) console.log(`machine temp folder: ${before.systemTemp} -> ${after.systemTemp} entries (reported only: other programs write there too)`);
    if (r > 0 && process.argv[r + 2]) { const f = process.argv[r + 1]; let p = {}; try { p = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { } p.leaks = { ...(p.leaks || {}), [process.argv[r + 2]]: { pagedMB: [before.pagedMB, after.pagedMB], nonpagedMB: [before.nonpagedMB, after.nonpagedMB], ...(before.systemTemp != null ? { machineTemp: [before.systemTemp, after.systemTemp] } : {}), ...(before.fileLive != null ? { fileLive: [before.fileLive, after.fileLive] } : {}) } }; fs.writeFileSync(f, JSON.stringify(p, null, 2) + '\n'); }
    console.log(bad.length ? `LEAKS:\n${bad.map(l => `- ${l}`).join('\n')}` : 'leaks: none past the budget');
    process.exit(bad.length ? 1 : 0);
  } else { console.error('usage: node tools/starter/leaks.mjs --save <file> | --compare <file>'); process.exit(2); }
}
