// REQ: skill-harden and REQ: skill-prune read these counts. The runbooks and skills a passing work turn used are
// counted in tools/hooks/state/runbook-usage.json: uses (up to promoteAfterUses), the day of last use, the last 5
// sessions. hardenDue and curateDue (upkeep.mjs) read them. Moved from the old engine's stop (recordUsage), their only
// writer: v2 wrote none from 2026-11-05 until 2026-12-16, so the harden notice never came and runbooks in use were
// listed as unused. Kept apart from upkeep.mjs so v2's end check loads only this, not upkeep's own imports.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { config, readJSON, today } from './settings.mjs';
import { STATE, DRY_STATE } from './state.mjs';

export function usage(dir = STATE) { return readJSON(path.join(dir, 'runbook-usage.json'), {}); }

// runbook-usage.json is committed: the key (session + turn time) is kept only as a hash, and the turn already counted
// sits beside it in usage-seen.json, which git ignores, so the committed file changes only when what its readers use
// changes (a field report: it changed every turn, and one project made 15 commits of it alone). dir: the caller's state
// folder (v2 passes its own, read at call time, so a test run pointed at another folder never writes here).
export function recordRunbookUse(names, key, dir = STATE) {
  if (!names.length || DRY_STATE) return;
  const put = (n, o) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, n), JSON.stringify(o, null, 2)); };
  const u = usage(dir), k = createHash('sha1').update(String(key)).digest('hex').slice(0, 16);
  if (u._last === key || u._last === k || readJSON(path.join(dir, 'usage-seen.json'), {}).k === k) return;
  put('usage-seen.json', { k });
  const ses = createHash('sha1').update(String(key).split('|')[0]).digest('hex').slice(0, 8), cap = Math.max(config().promoteAfterUses || 3, 1);
  let changed = false;
  for (const n of new Set(names)) {
    const e = u[n] || { uses: 0 }, sessions = [...new Set([...(e.sessions || []), ses])].slice(-5);
    if (e.uses < cap) { e.uses++; changed = true; }
    if (e.last !== today()) { e.last = today(); changed = true; }
    if (sessions.length !== (e.sessions || []).length) { e.sessions = sessions; changed = true; }
    u[n] = e;
  }
  if (!changed) return;
  delete u._last;
  put('runbook-usage.json', u);
}
