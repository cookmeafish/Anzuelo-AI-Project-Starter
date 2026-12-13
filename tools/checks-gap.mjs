// The pack and library-skill checks a project holds (requirements.json entries marked "pack" or "skill", switched on)
// that the engine-checks.json it uses does not list. v2 runs only the listed tags, so these do not run. One comparison
// for the audit and both upgrades, never at hook time. Lesson (2026-12-13): without that file, 65 of 66 shipped checks
// went quiet with no sign.
import fs from 'node:fs';

const json = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

export function lostChecks(requirementsFile, engineChecksFile) {
  const req = json(requirementsFile) || {}, off = new Set((req.disabled || []).map(d => d && d.tag));
  // (an app gate, appGate, runs the project's own command from config.json commitGate, so no shipped list can name it.
  // Lesson (2026-12-13): counted as lost, and projects removed gates that ran)
  const own = (req.requirements || []).filter(r => r && r.tag && (r.pack || r.skill) && !r.appGate && r.enabled !== false && !off.has(r.tag));
  const shipped = json(engineChecksFile), tags = new Set(((shipped || {}).requirements || []).map(r => r && r.tag));
  return { missingFile: !shipped && own.length > 0, lost: own.filter(r => !tags.has(r.tag)).map(r => r.tag) };
}

// One plain line, or '' when nothing is lost. "fix" is what the reader should do.
export const lostLine = (g, fix) => !g.lost.length ? '' : `${g.lost.length} pack or library-skill check${g.lost.length > 1 ? 's do' : ' does'} not run here: ${g.missingFile
  ? 'tools/hooks/engine-checks.json is missing' : `tools/hooks/engine-checks.json does not list ${g.lost.slice(0, 5).join(', ')}${g.lost.length > 5 ? ` and ${g.lost.length - 5} more` : ''}`}; ${fix}`;
