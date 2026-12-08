// Files the engine itself wrote, so change detection does not count them as the agent's edits. Moved from hooks-main.mjs
// so the tools take it without loading the old hook entry (plan engine-v2-only, step 1b).
import fs from 'node:fs';
import path from 'node:path';
import { readJSON, abs } from './settings.mjs';
import { STATE, envOf, writeState } from './state.mjs';

// Files the hooks regenerated in this process: they are consequences of the agent's edits, not edits by the agent,
// so change detection skips them (a pure question must not look like it changed DIRECTORY.md).
export const GENERATED_WRITES = new Set();
// Files the engine itself wrote in other hook runs (a sync after an edit, a suspended check in config.json), by mtime:
// consequences of the engine, not edits by the agent. Lesson: the prompt hook's own config write demanded the self-tests.
const ENGINE_WRITES = 'engine-writes.json';
export const engineWrites = () => readJSON(path.join(STATE, ENGINE_WRITES), {});
export function flushEngineWrites(extra = []) {
  const ps = [...GENERATED_WRITES, ...extra];
  if (!ps.length || envOf('BENCH')) return;
  const old = engineWrites(), now = Date.now(), out = {};
  for (const [p, t] of Object.entries(old)) if (now - t < 2 * 86400_000) out[p] = t;
  for (const p of ps) { try { out[p] = fs.statSync(abs(p)).mtimeMs; } catch { } }
  writeState(ENGINE_WRITES, out);
}
