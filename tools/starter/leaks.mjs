#!/usr/bin/env node
// No leaks that slow the computer: what a test run or a release chain leaves behind, counted before and after.
//   node tools/starter/leaks.mjs --save <file>      write a snapshot
//   node tools/starter/leaks.mjs --compare <file>   compare now with it; exit 1 when a count rose past its budget
//   node tools/starter/leaks.mjs --prune-logs <dir> remove old release runs' logs (pruneChainLogs)
//   node tools/starter/leaks.mjs --suites           run each suite alone and print its counts (runSuites)
// Counts: entries in the temp folder and under <temp>/anzuelo-tests, files in the hooks' compile cache, whether Node's
// default compile cache grew, the test transcript folders in ~/.claude/projects, frozen copies, the starter's worktrees,
// test processes still running, and the kernel pool; the projects' .cache/ files are reported only. User rule, 2026-11-12: the engine and every project using it leave nothing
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
export const BUDGET = { temp: 25, tests: 2, cache: 600, nodeCache: 0, transcripts: 0, frozen: 1, worktrees: 1, anzuelo: 0, processes: 0, pagedMB: 300 };
// (the starter's own worktrees: a stopped or failed chain that kept its copy shows here even when its folder is gone)
const HERE = path.dirname(fileURLToPath(import.meta.url));
const worktrees = () => { const r = spawnSync('git', ['-C', HERE, 'worktree', 'list', '--porcelain'], { encoding: 'utf8' }); return r.status === 0 ? (r.stdout.match(/^worktree /gm) || []).length : null; };
// (the projects whose .cache/ is counted: ANZUELO_LEAK_PROJECTS (a path list), else the folders next to the starter's
// main checkout that carry the engine. Files counted up to a cap, so a huge cache does not slow the check)
const projectDirs = () => {
  if (process.env.ANZUELO_LEAK_PROJECTS) return process.env.ANZUELO_LEAK_PROJECTS.split(path.delimiter).filter(Boolean);
  const r = spawnSync('git', ['-C', HERE, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' }), main = r.status === 0 ? path.dirname(r.stdout.trim()) : null;
  return main ? ls(path.dirname(main)).map(n => path.join(path.dirname(main), n)).filter(d => d !== main && (fs.existsSync(path.join(d, 'tools', 'hooks', 'hooks.mjs')) || fs.existsSync(path.join(d, '.anzuelo', 'engine')))) : [];
};
const cacheSum = s => ({ count: Object.keys(s.projectCache || {}).length, files: Object.values(s.projectCache || {}).reduce((a, b) => a + b, 0) });
const countFiles = (d, cap = 200000) => { let n = 0; const walk = p => { for (const e of (() => { try { return fs.readdirSync(p, { withFileTypes: true }); } catch { return []; } })()) { if (n >= cap) return; e.isDirectory() ? walk(path.join(p, e.name)) : n++; } }; walk(d); return n; };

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
    worktrees: worktrees(),
    // (reported only, never judged: the projects' own sessions write their .cache/ while a chain runs)
    projectCache: Object.fromEntries(projectDirs().map(d => [d, countFiles(path.join(d, '.cache'))])),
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
    s.processList = chainProcesses(); s.processes = s.processList.length;
  }
  return s;
}

// The release logs (~/.anzuelo-frozen/logs, written by two-chains.sh per run key): the newest 3 runs stay, an older failed
// run stays 14 days to see why, a run with no .done stays its first 2 days (still going); older passed, stopped or
// crashed runs go with all their files. Returns how many runs were removed. Plan no-leaks, Task 5: about 5 files a
// run, never pruned
export function pruneChainLogs(dir, now = Date.now()) {
  const runs = ls(dir).map(f => /^two-chains-(.+)\.txt$/.exec(f)?.[1]).filter(Boolean).map(k => ({ k, t: mtime(path.join(dir, `two-chains-${k}.txt`)) })).sort((a, b) => b.t - a.t);
  // (a finished stopped run goes at once and takes no newest slot. Lesson (2026-12-08): three stopped test runs kept their
  // slots and a passed pair's proof logs were removed)
  const read = k => { try { return fs.readFileSync(path.join(dir, `two-chains-${k}.txt`), 'utf8'); } catch { return ''; } }, isDone = k => fs.existsSync(path.join(dir, `two-chains-${k}.done`));
  const stopped = runs.filter(r => isDone(r.k) && /^chain A stopped/m.test(read(r.k))), rest = runs.filter(r => !stopped.includes(r));
  let n = 0;
  const lastPass = rest.find(r => /^BOTH PASS/m.test(read(r.k)))?.k; // (the release evidence: never pruned, whatever came after. Oversight, 2026-12-08)
  for (const { k, t } of [...stopped, ...rest.slice(3)].filter(r => r.k !== lastPass)) {
    const text = read(k), age = now - t, done = isDone(k);
    const failed = !/^BOTH PASS/m.test(text) && !/^chain A stopped/m.test(text);
    if ((!done && age < 2 * 864e5) || (failed && age < 14 * 864e5)) continue;
    // (and chain B's step logs and kept evidence, chainB-<key>-<step>.txt and chainB-<key>-cache/, never another run's
    // whose key goes on from this one (<key>-r2). Review, 2026-12-09: they were never pruned)
    const own = n => n.startsWith(`chainB-${k}-`) && !/^r\d+-/.test(n.slice(`chainB-${k}-`.length));
    for (const f of [`two-chains-${k}.txt`, `two-chains-${k}.done`, `chain-${k}.log`, `chainB-${k}.log`, `scripts-${k}`, ...fs.readdirSync(dir).filter(own)]) fs.rmSync(path.join(dir, f), { recursive: true, force: true });
    n++;
  }
  return n;
}

// A release's temp folders (~/.anzuelo-frozen/tmp-<key>): one goes when no live chain holds it, its .chain-pid process
// gone or none written, whatever its age (a killed chain's exit trap never runs). Safe at a chain's start: one release
// runs at a time, and the new one wrote its own pid first. Oversight, 2026-12-08: a crashed run's folder stayed
export function pruneChainTemps(frozen) {
  // (with the start time written beside the pid (Linux /proc stat field 22), a pid a later process reuses is no chain)
  const started = pid => { try { return fs.readFileSync(`/proc/${pid}/stat`, 'utf8').split(')').pop().trim().split(/\s+/)[19] || ''; } catch { return ''; } };
  const alive = (pid, st) => { try { process.kill(pid, 0); } catch (e) { if (e.code !== 'EPERM') return false; } return !st || !started(pid) || started(pid) === st; };
  let n = 0;
  for (const d of ls(frozen).filter(f => /^tmp-/.test(f))) {
    const [p, st] = (() => { try { return fs.readFileSync(path.join(frozen, d, '.chain-pid'), 'utf8'); } catch { return ''; } })().trim().split(/\s+/), pid = Number(p);
    if (pid > 0 && alive(pid, st)) continue;
    fs.rmSync(path.join(frozen, d), { recursive: true, force: true }); n++;
  }
  return n;
}

// The chain's own test processes on Linux, each { pid, cmd } (home shown as ~): node processes descended from the chain's
// shell (ANZUELO_CHAIN_PID), or whose temp folder or command line lies under the chain's TEMP (a child that escaped to
// init keeps its TEMP). Outside a chain, every engine test process counts, as before. Oversight, 2026-12-08: a suite
// run beside the chain was counted as the chain's leak.
export function chainProcesses({ root = Number(process.env.ANZUELO_CHAIN_PID) || 0, temp = process.env.ANZUELO_CHAIN_PID ? process.env.TMPDIR || '' : '', self = process.pid } = {}) {
  if (process.platform !== 'linux') return [];
  const rd = (p, f) => { try { return fs.readFileSync(`/proc/${p}/${f}`, 'utf8'); } catch { return ''; } };
  const ppid = p => { const s = rd(p, 'stat'); return Number(s.slice(s.lastIndexOf(')') + 2).split(' ')[1]) || 0; };
  const t = temp.replace(/\/+$/, ''), under = d => !!t && (d === t || d.startsWith(t + '/'));
  const descends = p => { for (let q = ppid(p), n = 0; q > 1 && n < 200; q = ppid(q), n++) if (q === root) return true; return false; };
  const out = [];
  for (const p of ls('/proc')) {
    if (!/^\d+$/.test(p) || Number(p) === self) continue;
    const c = rd(p, 'cmdline').split('\0').filter(Boolean); if (!/(^|\/)node$/.test(c[0] || '')) continue;
    const cmd = c.join(' ');
    const mine = !root && !t ? /anzuelo-tests|anzuelo-frozen/.test(cmd)
      : (root > 1 && descends(Number(p))) || (!!t && cmd.includes(t)) || rd(p, 'environ').split('\0').some(e => { const m = /^(?:TMPDIR|TEMP|TMP)=(.*)$/.exec(e); return !!m && under(m[1]); });
    if (mine) out.push({ pid: Number(p), cmd: (HOME ? cmd.split(HOME).join('~') : cmd).slice(0, 160) });
  }
  return out;
}

// The rises past their budget, one plain line each ([] when nothing leaked)
export function compare(before, after, budget = BUDGET) {
  const out = [];
  for (const k of ['temp', 'tests', 'cache', 'transcripts', 'frozen', 'worktrees', 'anzuelo']) if ((after[k] ?? 0) - (before[k] ?? 0) > budget[k]) out.push(`${k}: ${before[k]} -> ${after[k]} (budget +${budget[k]})`);
  const grew = Object.entries(after.nodeCacheAt || {}).filter(([v, t]) => t > (before.nodeCacheAt?.[v] || 0)).map(([v]) => v);
  if (grew.length > budget.nodeCache) out.push(`Node's default compile cache grew: ${grew.join(', ')}`);
  if (after.processes > budget.processes) out.push(`processes: ${after.processes} test processes still running${after.processList?.length ? ` (${after.processList.map(x => `${x.pid} ${x.cmd}`).join('; ')})` : ''}`);
  if (before.pagedMB != null && after.pagedMB != null && after.pagedMB - before.pagedMB > budget.pagedMB) out.push(`kernel pool (paged): ${before.pagedMB} -> ${after.pagedMB} MB (budget +${budget.pagedMB})`);
  return out;
}

// Per suite: each runs alone between two snapshots; its line gives the slab rise, temp entries and test folders left, and
// the whole fixture copies it made (SELFCHECK_COPIES_FILE). Counts only, no paths. (Plan no-leaks, Task 5 (a), 2026-12-09)
export const SUITES = [['v2', ['tools/hooks/v2/selftest.mjs']], ['old', ['tools/hooks/selfcheck.mjs']], ['trial', ['tools/trial.mjs']], ['audit', ['tools/audit.mjs']]];
export function runSuites({ suites = SUITES, snap = snapshot, run, root = path.resolve(HERE, '..', '..') } = {}) {
  run ||= (args, env) => spawnSync(process.execPath, args, { cwd: root, env, stdio: 'ignore', timeout: 3 * 3600e3 });
  return suites.map(([name, args]) => {
    const cf = path.join(T, `leaks-copies-${process.pid}-${name}.txt`); fs.rmSync(cf, { force: true });
    const b = snap(), r = run(args, { ...process.env, SELFCHECK_COPIES_FILE: cf }), a = snap();
    let copies = 0; try { for (const l of fs.readFileSync(cf, 'utf8').split('\n')) copies += Number(l.split('\t')[4]) || 0; } catch { } fs.rmSync(cf, { force: true });
    const d = k => (a[k] ?? 0) - (b[k] ?? 0), sg = n => (n >= 0 ? '+' : '') + n;
    return `suite ${name}: exit ${r.status ?? 'none'}, slab ${b.pagedMB != null && a.pagedMB != null ? `${sg(a.pagedMB - b.pagedMB)} MB` : 'n/a'}, temp ${sg(d('temp'))}, test folders ${sg(d('tests'))}, whole copies ${copies}`;
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--suites')) { for (const l of runSuites()) console.log(l); process.exit(0); }
  const pl = process.argv.indexOf('--prune-logs'); if (pl > 0 && process.argv[pl + 1]) console.log(`leaks: ${pruneChainLogs(process.argv[pl + 1])} old release run(s) removed from the logs, ${pruneChainTemps(path.dirname(path.resolve(process.argv[pl + 1])))} temp folder(s) no chain holds`);
  const i = process.argv.indexOf('--save'), j = process.argv.indexOf('--compare');
  if (i > 0 && process.argv[i + 1]) { const s = snapshot(); fs.writeFileSync(process.argv[i + 1], JSON.stringify(s)); console.log(`leaks: snapshot saved (${JSON.stringify({ ...s, nodeCacheAt: undefined, projectCache: undefined, projects: cacheSum(s) })})`); } // (project paths stay in the file, out of logs)
  else if (j > 0 && process.argv[j + 1]) {
    // (--skip-paged: while a release's copies still exist the kernel pool holds their files' cache, so the paged budget is
    // judged after cleanup (two-chains.sh) and only reported here; --record <proof> <label> keeps both readings in the
    // proof, so growth that survives cleanup stays visible. Oversight, 2026-11-15: a fresh boot's file cache failed a chain)
    const skip = process.argv.includes('--skip-paged'), r = process.argv.indexOf('--record');
    const before = JSON.parse(fs.readFileSync(process.argv[j + 1], 'utf8')), after = snapshot(), bad = compare(before, after, skip ? { ...BUDGET, pagedMB: Infinity } : BUDGET);
    if (before.pagedMB != null && after.pagedMB != null) console.log(`paged: ${before.pagedMB} -> ${after.pagedMB} MB${skip ? ' (judged after cleanup)' : ''}`);
    if (before.fileLive != null && after.fileLive != null) console.log(`kernel File objects: ${before.fileLive} -> ${after.fileLive} (${after.fileLive - before.fileLive >= 0 ? '+' : ''}${after.fileLive - before.fileLive}; reported, no budget yet)`);
    if (after.projectCache) console.log(`projects' .cache/ files: ${cacheSum(before).files} -> ${cacheSum(after).files} in ${cacheSum(after).count} projects (reported only: their own sessions write there too)`);
    if (before.systemTemp != null && after.systemTemp != null) console.log(`machine temp folder: ${before.systemTemp} -> ${after.systemTemp} entries (reported only: other programs write there too)`);
    if (r > 0 && process.argv[r + 2]) { const f = process.argv[r + 1]; let p = {}; try { p = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { } p.leaks = { ...(p.leaks || {}), [process.argv[r + 2]]: { pagedMB: [before.pagedMB, after.pagedMB], nonpagedMB: [before.nonpagedMB, after.nonpagedMB], ...(before.systemTemp != null ? { machineTemp: [before.systemTemp, after.systemTemp] } : {}), ...(before.fileLive != null ? { fileLive: [before.fileLive, after.fileLive] } : {}) } }; fs.writeFileSync(f, JSON.stringify(p, null, 2) + '\n'); }
    console.log(bad.length ? `LEAKS:\n${bad.map(l => `- ${l}`).join('\n')}` : 'leaks: none past the budget');
    process.exit(bad.length ? 1 : 0);
  } else if (pl < 0) { console.error('usage: node tools/starter/leaks.mjs --save <file> | --compare <file> | --prune-logs <dir>'); process.exit(2); }
}
