// The user lines a turn shows as it goes ("acknowledged", "running the X runbook", "improving the X skill") and the
// "Issue:" line they read, moved whole out of hooks-main.mjs so a v2 entry can show them without the old engine (plan
// engine-v2-only, step 1b). v2's turn record comes in as an argument (loadTurn), never imported from v2: base modules
// do not reach into v2.
import fs from 'node:fs';
import { ROOT, abs, read, readJSON, exists } from './settings.mjs';
import { SID, stateFile, writeState, engineOf } from './state.mjs';
import { transcriptRows, promptOf } from './transcript.mjs';
import { isSpanish } from './labels.mjs';
import { ledgerItems } from './donewhen.mjs';
import { clip } from './writing.mjs';
import { namesIn } from './names.mjs';

// The agent's notes for the turn (Issue, learned, Proven lines), read with the answer.
export const NOTES_FILE = '.cache/turn-notes.md';
// The lines' mark: the anchor and the starter's name from docs/names.json, as the Stop banner has it (REQ: name-var)
export const brand = () => `⚓ ${namesIn(ROOT).STARTER_NAME || 'Project checks'}`;

export function turnNotes(since) {
  try {
    const st = fs.statSync(abs(NOTES_FILE));
    if (since && st.mtimeMs < since - 1000) return ''; // an earlier turn's notes
    return read(abs(NOTES_FILE));
  } catch { return ''; }
}

export function sessionUserLine(notes) {
  return notes.some(x => x.startsWith('INTERRUPTED WORK IS BROKEN')) ? `${brand()} ❗ files from before the interruption need fixing first` : '';
}

// The user sees "acknowledged" the moment the agent writes its "Issue:" line (learn-from-upset), not only when the turn
// ends; the end-of-turn line then says it was fixed. Lesson (the user): the line should show as soon as the agent has
// decided it is a real issue to fix.
export const ACKED = 'acknowledged.json';
// the newest "Issue:" line: the notes file keeps earlier turns' lines above this turn's. (Lesson (the user): only the
// first complaint of a session was acknowledged; the first Issue line was read every time, already acknowledged)
export const lastIssue = notes => [...String(notes || '').matchAll(/^[\s>*_-]*issue\s*:\s*(.+)$/gim)].pop()?.[1];
export const issueCount = notes => [...String(notes || '').matchAll(/^[\s>*_-]*issue\s*:\s*\S/gim)].length;
// "Issue: <problem> | runbook: <name> | fixed when: <outcome>": what is wrong, the runbook or skill that finds its root
// cause and fixes it, and the checkable outcome that means it is truly fixed. (Lesson (the user): "acknowledged" alone,
// with no runbook followed, is not enough; it must say the runbook and lead to an actionable outcome)
export function issueParts(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  const rb = /\|\s*runbook\s*:\s*([^|]+)/i.exec(t)?.[1] || '', when = (/\|\s*fixed when\s*:\s*([^|]+)/i.exec(t)?.[1] || '').trim();
  const name = rb.replace(/\\/g, '/').replace(/[`'"]/g, '').replace(/^.*?(docs\/playbooks\/|tools\/starter\/runbooks\/|skills\/)/, '').replace(/\/SKILL\.md$|\.md$/i, '').replace(/\s+(runbook|skill)$/i, '').trim();
  const file = [`docs/playbooks/${name}.md`, `skills/${name}/SKILL.md`, `tools/starter/runbooks/${name}.md`].find(f => /^[\w.-]+$/.test(name) && exists(f)) || '';
  return { problem: t.split('|')[0].trim(), none: /^none\b/i.test(t), runbook: name, file, when, ok: /^none\b/i.test(t) || (!!file && when.split(' ').length >= 3) };
}
// The user sees each runbook or skill the agent actually opens, once per turn: "running the X runbook". (Lesson (the
// user): "any runbook that anzuelo helps the ai agent run will need the anzuelo is running x runbook")
export const RUNNING = 'running-shown.json';
// (and each one it changes: "improving the X runbook". Lesson (the user): "i want anzuelo to tell me that its upgrading x
// run book")
export function runningLine(d, loadTurn = null) {
  const name = d.tool_name || '', inp = d.tool_input || {};
  if (/^(Edit|Write|MultiEdit)$/.test(name)) {
    const m = /(?:^|\/)(?:docs\/playbooks\/([\w-]+)\.md|skills\/([\w-]+)\/SKILL\.md|tools\/starter\/runbooks\/([\w-]+)\.md)$/.exec(String(inp.file_path || '').replace(/\\/g, '/'));
    const n = m && (m[1] || m[2] || m[3]), f = n && [`docs/playbooks/${n}.md`, `tools/starter/runbooks/${n}.md`, `skills/${n}/SKILL.md`].find(exists);
    const turnAt = readJSON(stateFile('turn.json'), {}).at || '', st = readJSON(stateFile(RUNNING), {}), seen = st.turn === turnAt ? st.names || [] : [];
    if (!f || n.startsWith('_') || seen.includes(`edit:${n}`)) return '';
    writeState(RUNNING, { turn: turnAt, names: [...seen, `edit:${n}`] });
    return `${brand()} 🔧 improving the ${n} ${f.startsWith('skills/') ? 'skill' : 'runbook'}`;
  }
  const text = name === 'Read' ? String(inp.file_path || '') : /^(Bash|PowerShell)$/.test(name) ? String(inp.command || '') : '';
  const names = name === 'Skill' ? [String(inp.skill || inp.name || '').replace(/^.*:/, '')]
    : [...text.replace(/\\/g, '/').matchAll(/(?:docs\/playbooks\/([\w-]+)\.md|skills\/([\w-]+)\/SKILL\.md|tools\/starter\/runbooks\/([\w-]+)\.md)/g)].map(m => m[1] || m[2] || m[3]);
  const turnAt = readJSON(stateFile('turn.json'), {}).at || '', st = readJSON(stateFile(RUNNING), {}), seen = st.turn === turnAt ? st.names || [] : [];
  // (a skill run, or the runbook routed from the user's prompt: one read for reference or named in a command is not run.
  // Lesson (2026-11-12): runbooks only probed by routing tests showed as "running")
  const routed = String((loadTurn && SID ? loadTurn(SID)?.runbook : '') || '').replace(/^.*\//, '').replace(/\.md$/, '');
  const fresh = [...new Set(names)].filter(n => n && (name === 'Skill' || n === routed) && !seen.includes(n) && (exists(`docs/playbooks/${n}.md`) || exists(`skills/${n}/SKILL.md`) || exists(`tools/starter/runbooks/${n}.md`)));
  if (!fresh.length) return '';
  writeState(RUNNING, { turn: turnAt, names: [...seen, ...fresh] });
  const file = n => [`docs/playbooks/${n}.md`, `tools/starter/runbooks/${n}.md`, `skills/${n}/SKILL.md`].find(exists);
  // (in the user's language, as the old engine's prompt-time line was. Oversight's parity review, 2026-12-13: English only)
  const es = (() => { try { return isSpanish([...transcriptRows(d.transcript_path || '')].reverse().map(promptOf).find(p => p) || ''); } catch { return false; } })();
  const count = n => { const k = ledgerItems(read(abs(file(n)))).length; return !k ? '' : es ? ` (✅ ${k} punto${k > 1 ? 's' : ''} que marcar)` : ` (✅ ${k} item${k > 1 ? 's' : ''} to check off)`; };
  return fresh.map(n => (file(n).startsWith('skills/') ? `${brand()} ⚡ ${es ? `usando la skill ${n}` : `running the ${n} skill`}` : `${brand()} 📖 ${es ? `siguiendo el runbook ${n}` : `running the ${n} runbook`}`) + count(n)).join('\n');
}

export function acknowledgedLine(p, data = {}, loadTurn = null) {
  if (p !== '.cache/turn-notes.md') return '';
  // (under v2 the turn's start is in v2's own record, and with none no note is this turn's. Lesson (the user, in the
  // desktop app): v2 writes no turn.json, so a new session read the whole shared notes file and showed another
  // session's old "acknowledged" line at its first tool call)
  const v2at = engineOf() === 'v2' ? (loadTurn && SID ? loadTurn(SID)?.at : '') || '' : null;
  if (v2at === '') return '';
  const turn = v2at || readJSON(stateFile('turn.json'), {}).at || '', was = readJSON(stateFile(ACKED), {});
  // (this turn's notes only, and an issue no earlier turn acknowledged: the notes file carries over between turns.
  // Lesson (probe): a later, unrelated turn showed the earlier turn's "acknowledged" at its first tool call)
  // (the problem, the runbook that will fix it, and what fixed means; shown only once all three are there)
  // (the line must be this session's own: its call wrote it (this one, or one in its transcript), not a peer's in the
  // shared notes file; the summary its first clause, whole. Lesson (2026-11-12): a peer's Issue line showed, cut mid-word)
  const it = issueParts(lastIssue(turnNotes(Date.parse(turn) || 0))), issue = clip(it.problem);
  // (compared without quotes and backslashes: in a call's JSON, or a shell echo, a quote is escaped. Lesson (2026-11-13):
  // every Issue line that quoted something showed nothing, in every write form)
  const bare = x => String(x).replace(/["'`\\]/g, ''), has = (o, s) => bare(JSON.stringify(o || {})).includes(bare(s));
  const own = s => !!s && (has(data.tool_input, s) || (() => { try { return transcriptRows(data.transcript_path || '').some(r => r.type === 'assistant' && (r.message?.content || []).some(b => b?.type === 'tool_use' && /turn-notes|hooks\.mjs["']?\s+note\b/.test(JSON.stringify(b.input || {})) && has(b.input, s))); } catch { return false;} })());
  if (!issue || it.none || !it.ok || (v2at !== null && !own(it.problem.slice(0, 40))) || was.issue === issue || (was.past || []).includes(issue)) return '';
  writeState(ACKED, { turn, issue, past: [...(was.past || []), ...(was.issue && was.turn !== turn ? [was.issue] : [])].slice(-20) });
  return `${brand()} 🚨 acknowledged: ${issue}`;
}
