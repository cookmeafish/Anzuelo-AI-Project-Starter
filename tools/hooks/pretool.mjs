// The PreToolUse hook: the safety guard (v2/guard.mjs) and the few lines beside an allowed call, without the old engine
// body (hooks-main.mjs, which calls runPretool for the same event and re-exports the helpers below). Lesson
// (2026-12-16): loading hooks-main was about 13 ms of every tool call, near the pretool's speed limit. Plan
// engine-v2-only, step 1c-5; moved unchanged.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { STATE, envOf, SID, stateName, stateFile, writeState, briefFileNamesRules } from './state.mjs';
import { ROOT, readJSON, config } from './settings.mjs';
import { NOTES_FILE, brand, runningLine, acknowledgedLine } from './turnlines.mjs';
import { visibleWith } from './userlines.mjs';
import { startEvent } from './events.mjs';

let HOST = 'other', pretoolDecision = null, guardNotes = () => [], V2_TURN = null, MIDTURN = null; // (the guard's notes: lines beside an allowed call, v2/guard.mjs NOTE_ONLY; V2_TURN: v2/turn.mjs loadTurn; MIDTURN: v2/midturn.mjs)
export const visibleLines = (text, cfg = config()) => visibleWith(text, cfg.userLines ?? true, brand());

// One PreToolUse event with its stdin JSON already read; the caller exits after.
export async function runPretool(data) {
  // (the session and the host: tools/hooks/events.mjs, shared with the entry)
  HOST = startEvent('pretool', data);
  // REQ: crash-visible, for the guard: one that cannot load blocks the first call of the session with the error (AGENTS.md:
  // a crashing hook blocks once, so it gets fixed), and later calls go on. Lesson (oversight, 2026-12-16): it was only
  // told to the agent beside a call that went through, so a broken guard could go unnoticed
  try { const G = await import('./v2/guard.mjs'); await G.prepare(data); pretoolDecision = G.pretoolDecision; guardNotes = () => G.lastNotes; } catch (e) {
    process.stderr.write(`[hooks guard] error: ${e && e.stack || e}\n`);
    const seen = path.join(STATE, `guard-crash.${String(SID || 'x').replace(/[^\w-]/g, '').slice(0, 64)}.json`);
    if (!fs.existsSync(seen)) {
      try { fs.mkdirSync(path.dirname(seen), { recursive: true }); fs.writeFileSync(seen, JSON.stringify({ at: new Date().toISOString() })); } catch { }
      deny(`tools/hooks/v2/guard.mjs CRASHED (${String(e && e.message || e).split('\n')[0].slice(0, 200)}): no safety guard runs. Tell the user, fix the engine (node tools/starter.mjs upgrade, or the starter session), then run node tools/hooks/selfcheck.mjs. Only this call is refused; the next ones go on.`);
    }
    return;
  }
  try { V2_TURN = (await import('./v2/turn.mjs')).loadTurn; } catch { }
  try { MIDTURN = await import('./v2/midturn.mjs'); } catch { }
  try { cmdPretool(data); } catch (e) { process.stderr.write(`[hooks pretool] error: ${e && e.stack || e}\n`); }
}

function deny(reason) {
  // (the user sees what was stopped and why, in one line: REQ prompt-visible)
  // (the pattern a guard matched is for the agent, not the user. Lesson (probe): the ❗ line showed a raw regex)
  const first = String(reason).replace(/^REQ: [\w-]+\.\s*/, '').replace(/\s*\(pattern .*?\)(?= into | in |[.,]|$)/, '').split(/(?<=[.!?])\s/)[0].slice(0, 160);
  // (❗ for the guards that protect what can't be undone or must never leave: Lesson (the user): "critical things maybe a
  // exclamation?")
  const critical = /^REQ: (no-ai-attribution|no-secrets|protect-originals|no-overwrite|outward-gate|publish-gate|git-safety|browser-guard|approval-gate|scope-separate|injection-guard)\b/.test(String(reason));
  const line = HOST === 'claude-code' ? visibleLines(`${brand()} ${critical ? '❗' : '🛡️'} stopped an action: ${first}`) : '';
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason },
    ...(line ? { systemMessage: line } : {}) }));
}

// A session in the middle of a long turn says it is alive (at most once a minute), so another session's Stop knows
// its edits may be this one's (otherSessionActive).
function markAlive() {
  if (!SID || envOf('BENCH')) return;
  const f = path.join(STATE, stateName('alive.json'));
  try { if (Date.now() - fs.statSync(f).mtimeMs < 60000) return; } catch { }
  try { fs.mkdirSync(STATE, { recursive: true }); fs.writeFileSync(f, '{}'); } catch { }
}
function cmdPretool(data) {
  markAlive();
  // REQ: subagent-brief, met in place: the brief line goes in front of the prompt (the host's updatedInput), so the
  // call is not denied and sent again. The user's permission settings still decide the call. Lesson: every helper
  // launched without the line cost a denial and a full extra round that resent its whole prompt (4 in one trial round).
  // (not in auto mode: the host refuses a call whose input a hook changed after its review, so the call goes as written,
  // and a brief without the rules is refused once with the line to add. Lesson (a project's report, 2026-11-10): every
  // helper launch in one batch, and shell calls, were refused and sent again)
  const auto = data.permission_mode === 'auto';
  const brief = auto ? null : briefLine(data), bare = auto ? null : cdDropped(data);
  const d = brief ? { ...data, tool_input: { ...data.tool_input, prompt: brief } } : bare ? { ...data, tool_input: { ...data.tool_input, command: bare } } : data;
  const r = pretoolDecision(d);
  if (r) { deny(r); return; }
  // (an Issue line written from the shell, which the edit hook never sees, is acknowledged at the next tool call.
  // Lesson (the user): an Issue line appended with echo showed the user nothing)
  const acked = HOST === 'claude-code' ? acknowledgedLine(NOTES_FILE, data, V2_TURN) : '';
  // REQ: quiet-work. Under v2, no notice during work but safety refusals (the user, 2026-11-07: a reminder at the start,
  // quiet work, one check at the end, and only that). The old engine's two notices (a test run still going, a new user
  // message while helpers run: hooks-main.mjs overlapNotice and scopeNotice) are not reached since one engine (1e-1a,
  // 7768882ac set V2_PRETOOL on every pretool); they go with the old engine's retirement.
  // (but what the user typed while the agent works is the exception, once per message: it answers first, and pictures
  // that reached a helper as text only are named by their saved files. v2/midturn.mjs)
  // (each message once, by its agent, time and text: the reply in the same step reaches the transcript only after this
  // hook ran. Lessons: a second message brought back the first, already answered (live); two messages with the same
  // time, or none, counted as one, and helpers taking turns re-told each other's pictures (a fresh review))
  const fresh = (name, items, key) => { const told = readJSON(stateFile(name), {}).ats || [], out = items.filter(m => !told.includes(key(m)));
    if (out.length) writeState(name, { ats: [...told, ...out.map(key)].slice(-50) }); return out; };
  // (told again once after 2 more tool calls with no reply; the user's line says only what is true: told, then answered)
  let replied = 0;
  const late = MIDTURN ? (() => { try { const r = MIDTURN.lateDue(readJSON(stateFile('late-told.json'), {}).told || {}, MIDTURN.lateMessages(data), m => `${data.agent_id || ''}|${m.at}|${m.text.slice(0, 80)}`);
    try { writeState('late-told.json', { told: Object.fromEntries(Object.entries(r.told).slice(-50)) }); } catch { } replied = r.answered; // (a record write that fails beside parallel ones never drops the telling: the claim below decides it)
    // (each telling is claimed once, by an exclusive file create: parallel tool calls each read the record before any
    // wrote it, and one message was told three times in a minute. Oversight's review, 2026-11-15)
    const cd = stateFile('late-claims'), claim = m => { try { fs.mkdirSync(cd, { recursive: true }); fs.closeSync(fs.openSync(path.join(cd, createHash('sha1').update(`${data.session_id || ''}|${data.agent_id || ''}|${m.at}|${m.text.slice(0, 80)}|${r.told[`${data.agent_id || ''}|${m.at}|${m.text.slice(0, 80)}`]}`).digest('hex').slice(0, 16)), 'wx')); return true; } catch { return false; } };
    const say = r.say.filter(claim); if (say.length) { try { const fl = fs.readdirSync(cd); if (fl.length > 200) fl.map(f => [f, fs.statSync(path.join(cd, f)).mtimeMs]).sort((a, b) => a[1] - b[1]).slice(0, fl.length - 200).forEach(([f]) => fs.rmSync(path.join(cd, f), { force: true })); } catch { } } // (the newest 200 claims kept: no leftovers)
    return say.length ? MIDTURN.lateNote(say, r.again) : ''; } catch { return ''; } })() : '';
  const img = MIDTURN ? (() => { try { const m = MIDTURN.missingImages(data); return m && fresh('images-told.json', [m], x => `${data.agent_id}|${x.at}|${x.nums.join(',')}`).length ? MIDTURN.imagesNote(m) : ''; } catch { return ''; } })() : '';
  const notes = [...guardNotes(), late, img].filter(Boolean).join('\n');
  // (no 💬 line: the user sees their own message and the answer to it. Lesson (2026-11-12): four such lines in two minutes)
  const ack = HOST === 'claude-code' ? [acked, runningLine(d, V2_TURN)].filter(Boolean).map(l => visibleLines(l)).filter(Boolean).join('\n') : '';
  if (brief || bare || notes || ack) process.stdout.write(JSON.stringify({ ...(brief || bare || notes ? { hookSpecificOutput: { hookEventName: 'PreToolUse', ...(brief || bare ? { updatedInput: d.tool_input } : {}), ...(notes ? { additionalContext: notes } : {}) } } : {}), ...(ack ? { systemMessage: ack } : {}) }));
}
// A command that starts by changing to the folder it already runs in ("cd <project> && ..."): the cd is dropped in
// place, since commands start in the project. The user's permission settings still decide the rest. Lesson, trial
// round 17: about 10 such commands per setup were held for approval as compound commands, and each was sent again.
export function cdDropped(data) {
  const cmd = data.tool_input?.command;
  if (!/^(Bash|PowerShell)$/.test(data.tool_name || '') || typeof cmd !== 'string') return null;
  const m = /^\s*(?:cd|Set-Location|sl)\s+(?:-(?:Path|LiteralPath)\s+)?(?:"([^"]+)"|'([^']+)'|([^\s;&|"']+))\s*(?:&&|;)\s*(?=\S)/i.exec(cmd);
  if (!m) return null;
  const norm = s => path.resolve(String(s).replace(/^\/([a-z])(?=\/|$)/i, '$1:')).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  const to = m[1] ?? m[2] ?? m[3], here = data.cwd || ROOT;
  if (norm(to) !== norm(here) || norm(here) !== norm(ROOT)) return null;
  return cmd.slice(m[0].length);
}
// (the helper already has the project's rules loaded, as CLAUDE.md or AGENTS.md: it follows them and opens only the
// files its brief names. Owner, 2026-12-20: "read AGENTS.md first" had helpers read a second, large copy of the
// project's notes on top of the loaded one)
export const BRIEF_LINE = "Follow the project's rules, already loaded for you (CLAUDE.md / AGENTS.md; don't read them again): plain writing, no invented facts, no AI attribution, and the runbook for this task if one is named below. Open only the files this brief names or the task needs.";
// the prompt with the brief line in front, for a helper launch that lacks it (null when it needs none). With the
// checklist on, a runbook checklist handed over this turn goes along, with one evidence line asked per item: the
// helper's report is a claim the main agent checks, not proof. Lesson (a field report): 25 items done by helpers were
// never compared one by one, since the helpers never saw the runbook's checklist.
export function briefLine(data, cfg = config()) {
  const inp = data.tool_input || {};
  if (!/^(Agent|Task)$/.test(data.tool_name || '') || !cfg.subagentBrief || typeof inp.prompt !== 'string' || inp.subagent_type === 'fork') return null;
  const head = /AGENTS\.md|CLAUDE\.md/.test(inp.prompt) || briefFileNamesRules(inp.prompt) ? '' : BRIEF_LINE;
  // (the simple engine gives helpers no checklist, AGENTS.md rule 18. Lesson: read-only helpers ended every report
  // with a list of "N/A" evidence lines for the parent's runbook, which cost tokens and proved nothing)
  if (!head) return null;
  return [head, inp.prompt].join('\n\n');
}
