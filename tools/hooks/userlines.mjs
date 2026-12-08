// The lines the user sees ("⚓ <name> ..."), for both engines (plan step 1b, no imports): each kind's icon, and the one
// filter. Config "userLines": true (all), false (none) or {"hide": ["praise", ...]} (the status-lines runbook).
export const LINE_KINDS = { daily: '📊', upset: '🚨', question: '💬', rule: '📜', runbook: '📖', skill: '⚡', checklist: '✅', passed: '✅', praise: '🌟',
  pause: '⏸️', scope: '🔒', 'left-open': '📌', 'new-task': '🌱', session: '🟢', resumed: '🔁',
  critical: '❗', blocked: '🛡️', upgrade: '🔄', plan: '🗺️', routine: '⏰', inbox: '📥', feedback: '📨', harden: '🔧', stale: '🕰️',
  lesson: '🧠', asking: '❓', 'not-fit': '🚫' };
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The text without the hidden kinds: a whole line that starts with one, else its " · " part. brand: "⚓ <name>".
export function visibleWith(text, set, brand) {
  if (set === false || !text) return '';
  const hide = new Set([].concat(set?.hide || []).map(String));
  const icons = Object.entries(LINE_KINDS).filter(([k]) => hide.has(k)).map(([, i]) => i);
  // ("passed" hides the "checks passed" part; the checklist count beside it is the runbook's)
  const off = seg => /checks passed/.test(seg) ? hide.has('passed') : icons.some(i => seg.replace(new RegExp(`^${esc(brand)}\\s*`), '').startsWith(i));
  return String(text).split('\n').map(line => { const segs = line.split(' · '); return off(segs[0]) ? '' : segs.filter((s, i) => !i || !off(s)).join(' · '); })
    .filter(Boolean).join('\n');
}
