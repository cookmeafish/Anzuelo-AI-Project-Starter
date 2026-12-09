// Every child process the engine starts is hidden on Windows: this module makes windowsHide: true the default for each
// child_process function (spawn, spawnSync, exec, execSync, execFile, execFileSync, fork) and syncs the module's named
// exports, so every module that imports them gets it. A call that sets windowsHide itself keeps its own value. Each
// engine file that starts processes imports this first; importing it twice changes nothing. Lesson (the user, through
// oversight, 2026-11-11): console windows flashed up while the hooks and tests ran.
import cp from 'node:child_process';
import module from 'node:module';

const HIDDEN = Symbol.for('anzuelo.windowsHide');
// (the options object: the first plain object after the command; with none, one is put where the function reads it:
// after the arguments list (spawn, execFile, fork), or right after the command (exec, execSync))
export function withHidden(args, kind) {
  const a = [...args];
  const i = a.findIndex((x, k) => k > 0 && x && typeof x === 'object' && !Array.isArray(x));
  if (i >= 0) { if (!('windowsHide' in a[i])) a[i] = { ...a[i], windowsHide: true }; return a; }
  const pos = kind === 'exec' ? 1 : Array.isArray(a[1]) ? 2 : 1;
  while (a.length < pos) a.push(undefined);
  if (a.length > pos && a[pos] === undefined) a[pos] = { windowsHide: true };
  else a.splice(pos, 0, { windowsHide: true });
  return a;
}
if (!cp[HIDDEN]) {
  for (const [name, kind] of [['spawn', 'file'], ['spawnSync', 'file'], ['execFile', 'file'], ['execFileSync', 'file'], ['fork', 'file'], ['exec', 'exec'], ['execSync', 'exec']]) {
    const orig = cp[name];
    if (typeof orig !== 'function') continue;
    const hidden = function (...args) { return orig.apply(this, withHidden(args, kind)); };
    // (keeps what callers read off the function, such as util.promisify's custom form of exec and execFile)
    for (const k of Reflect.ownKeys(orig)) if (!['length', 'name', 'prototype'].includes(k)) try { Object.defineProperty(hidden, k, Object.getOwnPropertyDescriptor(orig, k)); } catch { }
    cp[name] = hidden;
  }
  cp[HIDDEN] = true;
  try { module.syncBuiltinESMExports(); } catch { }
}

// For an entry script that prints a lot and ends with process.exit(): its stdout and stderr made blocking, so the
// exit never cuts the tail. Off Windows, pipe writes are asynchronous, and process.exit() drops what the reader has
// not drained (the move to Linux, 2026-11-23: an upgrade's output was cut at 64 KB, its summary lost; 2026-12-09: a
// release chain's self-check lost its summary and failing-tests line under load, 2 runs in 30 in a repro, none once
// blocking, because only three entry scripts had the fix). Only entry scripts call it: every parent of these reads as it runs or into a file.
// (pipes only, and never a throw: a terminal or a file is left alone, and a stream with no handle or no setBlocking
// (Windows, a closed stream) is skipped. Returns how many it made blocking)
export const blockingStdio = (streams = [process.stdout, process.stderr]) => { let n = 0; for (const s of streams) try { if (s && !s.isTTY && s._type === 'pipe' && typeof s._handle?.setBlocking === 'function') { s._handle.setBlocking(true); n++; } } catch { } return n; };
