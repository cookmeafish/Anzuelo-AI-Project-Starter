// After the engine's public history was rewritten, a clone made before it shares no commit with its remote. The commit a
// rewrite made of the clone's own (same author time and subject) is named, with the exact recovery: a backup branch
// first, then the reset (the caller has checked the clone is clean). Never run on its own: a reset of someone's clone is
// theirs to run. Oversight, 2026-12-13, after two projects' upgrades stopped on it.
import './hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import { spawnSync } from 'node:child_process';

export function splitRecovery(where, old, up, day = new Date().toISOString().slice(0, 10)) {
  const git = (...a) => spawnSync('git', a, { cwd: where, encoding: 'utf8', timeout: 120000, maxBuffer: 1 << 26 });
  const me = (git('log', '-1', '--format=%at%x09%s', old).stdout || '').trim();
  const twin = me ? (git('log', '--format=%H%x09%at%x09%s', up).stdout || '').split('\n').find(l => l && l.slice(l.indexOf('\t') + 1) === me) : '';
  const id = twin ? twin.split('\t')[0] : '', q = JSON.stringify(where);
  return `the engine's history and its remote's have split (its public history was rewritten after ${old.slice(0, 7)}). `
    + `${id ? `${old.slice(0, 7)} is ${id.slice(0, 7)} in the rewritten history.` : 'No rewritten twin of it was found.'} To recover, keeping a backup:\n`
    + `  git -C ${q} branch backup/engine-${old.slice(0, 7)}-${day} ${old}\n  git -C ${q} reset --hard ${id || up}\nthen run the upgrade again`;
}
