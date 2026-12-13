// Which agent hosts this project is wired for. Codex is wired, asked about and written for only where it is installed
// (its command on PATH or its ~/.codex folder) or the project asks for it ("wireAgents" naming "codex" in
// tools/hooks/config.json). The user, 2026-12-13: every project got Codex wiring and a Codex question on a machine
// without Codex. ANZUELO_CODEX=1 or 0 overrides the detection, for tests.
import fs from 'node:fs';
import path from 'node:path';

export const codexInstalled = (env = process.env) => env.ANZUELO_CODEX ? env.ANZUELO_CODEX === '1'
  : fs.existsSync(path.join(env.HOME || env.USERPROFILE || '', '.codex'))
    || String(env.PATH || '').split(path.delimiter).some(d => d && ['codex', 'codex.cmd', 'codex.exe'].some(n => fs.existsSync(path.join(d, n))));

// The project's list when it set one, else Claude Code and Gemini, plus Codex where it is installed.
export const wiredAgents = (wireAgents, env = process.env) => Array.isArray(wireAgents) ? wireAgents.map(String)
  : ['claude', ...(codexInstalled(env) ? ['codex'] : []), 'gemini'];
