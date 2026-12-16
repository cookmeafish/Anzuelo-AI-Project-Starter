// Where the engine's files are, and the turn record, small enough for every hook: lib.mjs re-exports it, and hooks-main
// reads the turn here without loading lib.mjs (about 4 ms of every pretool; one definition. Oversight, 2026-12-16)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { roots, resolver } from '../paths.mjs';

export const ROOT = process.env.ANZUELO_ROOT || process.cwd();
// (where each file is: in a project with the engine in .anzuelo/engine, runbooks and skills come from the local copy
// and the engine's, the records from .anzuelo/local; anywhere else (a plain ROOT, a test fixture: no .anzuelo/) every
// path is under ROOT. Plan: docs/plans/2026-11-07-engine-outside-the-project.md; sweep, 2026-11-13)
const HERE = roots(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), {});
export const LAYOUT = HERE.split && fs.existsSync(path.join(ROOT, '.anzuelo')) ? { ENGINE: HERE.ENGINE, PROJECT: ROOT, LOCAL: path.join(ROOT, '.anzuelo', 'local'), split: true } : { ENGINE: ROOT, PROJECT: ROOT, LOCAL: ROOT, split: false }, { where: at, relOf, listAll } = resolver(LAYOUT);
export const STATE = () => at('tools/hooks/state'), stateFile = sid => path.join(STATE(), `v2-turn.${String(sid || 'x').replace(/[^\w-]/g, '').slice(0, 64)}.json`);
export const loadTurn = sid => { if (!sid) return {}; try { return JSON.parse(fs.readFileSync(stateFile(sid), 'utf8')); } catch { return {}; } };
