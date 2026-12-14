// What an upgrade's audit runs say, and what changed between the one before and the one after (new-project.mjs --upgrade).
// Lesson (2026-12-14, an upgrade round): an upgrade said "0 failing after" and a separate audit then failed a sweep the
// release had changed. Two blind spots, closed here: an audit that did not finish (stopped at its time limit, crashed, or
// never printed its result line) swept only part of the project, so its missing sweeps are unknown, never passed; and a
// sweep that failed before can fail on more after, so each new finding is named, never hidden as "failed before too".
const ROW = /^(PASS|WARN|FAIL)\s+\d+\.\s+(.+?)(?:\s{2}\(.*)?$/;

// a = spawnSync's result for tools/audit.mjs
export function parseAudit(a) {
  const out = String(a?.stdout || ''), rows = [], details = {}; let cur = null;
  for (const l of out.split(/\r?\n/)) {
    const m = ROW.exec(l);
    if (m) { rows.push([m[1], m[2].trim()]); cur = m[1] === 'FAIL' ? m[2].trim() : null; }
    else if (cur && /^\s+- /.test(l)) (details[cur] ||= []).push(l.trim());
  }
  // (ended by itself: exit 0, or exit 1 with its result line or a FAIL row. An older engine's audit may print no result
  // line; a crash exits 1 with neither)
  const finished = !a?.error && !a?.signal && (a?.status === 0 || (a?.status === 1 && (/^audit: (PASS|FAIL)\b/m.test(out) || rows.some(r => r[0] === 'FAIL'))));
  const how = [a?.status != null && `exit ${a.status}`, a?.signal, a?.error?.code, a?.ms != null && `after ${Math.round(a.ms / 1000)} s`].filter(Boolean).join(', ');
  const why = finished ? '' : `${a?.error?.code === 'ETIMEDOUT' ? 'it was stopped at its time limit' : 'it ended without its result'} (${how})`;
  return { failed: rows.filter(r => r[0] === 'FAIL').map(r => r[1]), swept: rows.map(r => r[1]), details, finished, why };
}

// sweeps that failed before and fail on new findings after: [[sweep, [new finding lines]]]
export const newFindings = (before, after, onlyNew = () => false) => after.failed
  .filter(s => before.failed.includes(s) && !onlyNew(s))
  .map(s => [s, (after.details?.[s] || []).filter(l => !(before.details?.[s] || []).includes(l))])
  .filter(([, n]) => n.length);

// the audits that did not finish: [['before' | 'after', parsed]]
export const unfinished = (before, after) => [['before', before], ['after', after]].filter(([, p]) => p.finished === false);
