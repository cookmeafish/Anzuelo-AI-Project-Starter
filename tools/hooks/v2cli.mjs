import './hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ROOT } from './settings.mjs';
import { writeState } from './state.mjs';

// The draft check's text from the end check's reason: the health line (not run in a preview) left out, and real = an
// item is still missing (a first or a repeat block). Lessons (live): the health line read as a miss; with only that line
// a repeat's heading stood empty; and a repeat's real items exited 0
export function previewOf(reason) {
  const text = String(reason || '').replace(/^- \(the health check would run here\)\n/m, '').replace(/^(Not done yet|Still not done[^\n]*):\n(?=This is the last|Check that|Fix what)/, '')
    .replace(/(^|\n)Fix what isn't done\.[\s\S]*$/, '$1Fix these, then send the answer once.');
  if (!reason || text.replace(/^This is the last check[^\n]*\n/m, '').trim() === 'Fix these, then send the answer once.') return { text: '', real: false };
  return { text, real: /^(Not done yet|Still not done)/.test(text) };
}

// Engine v2's begin and check for agents without hooks. The session is the Claude Code one when the command runs inside
// it, else one fixed id per project. Check reads the session's transcript when there is one; with none, the routed
// runbook's whole "Done when" list is for the agent to verify.
export async function v2Cli(cmd) {
  process.env.ANZUELO_ROOT ||= ROOT; if (cmd === 'begin') writeState('last-session.json', { at: new Date().toISOString(), source: 'begin' }); // (begin runs the hooks as a session would: a project installed mid-session, or set up in a helper, had no session start and its setup check never passed, 2026-11-25)
  const lib = await import('./v2/lib.mjs');
  // (the session: --session <id>, else the host's session id, else for "check" the newest turn the prompt hook recorded
  // in the last day, as the old engine (hookedSession). Lesson (the old suite under v2): in a hook-wired session whose
  // shell did not carry the session id, the self-check the reminder advertises said "no request recorded")
  const si = process.argv.indexOf('--session'), clean = s => String(s || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  const newest = () => { const dirS = path.join(ROOT, 'tools/hooks/state'); let best = null;
    try { for (const f of fs.readdirSync(dirS)) { const m = /^v2-turn\.([\w-]+)\.json$/.exec(f); if (!m) continue; const t = fs.statSync(path.join(dirS, f)).mtimeMs; if (Date.now() - t < 24 * 3600_000 && (!best || t > best.t)) best = { sid: m[1], t }; } } catch { }
    return best?.sid || ''; };
  const envSid = clean(process.env.CLAUDE_CODE_SESSION_ID);
  const sid = clean(si > 0 ? process.argv[si + 1] : '') || (cmd === 'begin' ? envSid : (envSid && lib.loadTurn(envSid).at ? envSid : newest() || envSid)) || 'manual';
  let tp = '';
  try { const root = path.join(os.homedir(), '.claude', 'projects'); for (const d of fs.readdirSync(root)) { const f = path.join(root, d, `${sid}.jsonl`); if (fs.existsSync(f)) { tp = f; break; } } } catch { }
  if (!tp) { const rec = lib.loadTurn(sid).transcript; if (rec && fs.existsSync(rec)) tp = rec; }
  if (cmd === 'begin') {
    const req = process.argv.slice(3).join(' ').trim();
    if (!req) { console.log('usage: node tools/hooks/hooks.mjs begin "<the user\'s request>"'); return 1; }
    // (a begin in a session whose prompt hook already recorded an open request keeps that start, so the work done since
    // still counts, and only shows the routing, as the old engine did. Lesson, trial round 19: a mid-turn begin made a
    // report already written look old, and the end check held it three times)
    const before = lib.loadTurn(sid), open = !!before.at && !before.ended && sid !== 'manual';
    // (with no session (an agent with no hooks), each begin is a new request: the one before it is over, so a question
    // is never read as typed mid-turn. Lesson (the release chain, 2026-11-10): the manual-path test failed whenever the
    // run had no session id, as the second begin joined the turn the first had left open)
    if (sid === 'manual' && before.at && !before.ended) lib.saveTurn(sid, { ...before, ended: true });
    // (an open turn: the routing for this text alone, with no session, so it neither joins the turn (which keeps the
    // turn's own runbook) nor saves anything. Lesson (the v2 sweep): the second begin in a session showed the first
    // request's runbook)
    const r = (await import('./v2/start.mjs')).onPrompt({ prompt: req, session_id: open ? '' : sid });
    if (open) lib.saveTurn(sid, before);
    // (kept for a check with no transcript, which judges the turn from this request, v2/manual.mjs)
    if (!tp && !open) { const t = lib.loadTurn(sid); if (t.at) lib.saveTurn(sid, { ...t, request: req.slice(0, 4000) }); }
    if (open) console.log(`BEGIN: this session's prompt hook recorded the request at ${String(before.at).slice(11, 19)}; the turn keeps that start, so the work done since still counts. Routing for this text:`);
    console.log(r?.hookSpecificOutput?.additionalContext || 'BEGIN: recorded. No runbook named for this request.');
    return 0;
  }
  const turn = lib.loadTurn(sid);
  if (!turn.at) { console.log('CHECK: no request recorded. Run: node tools/hooks/hooks.mjs begin "<the user\'s request>" first.'); return 1; }
  // (a helper's check judges the helper's own transcript, as its own turn, and leaves the session's turn alone)
  // (a preview before the answer: the draft in --answer-file is judged as the final answer, and nothing is recorded, so
  // the real end check still comes fresh. Lesson (the user, 2026-11-07): send the answer once, when it is ready, not
  // again after each block)
  const af = process.argv.indexOf('--answer-file'), draft = af > 0 ? (() => { try { return fs.readFileSync(path.resolve(ROOT, process.argv[af + 1] || ''), 'utf8'); } catch { return ''; } })() : '';
  if (tp) { const who = lib.callerTranscript(tp, sid); const d = (await import('./v2/end.mjs')).onStop({ transcript_path: who.file, session_id: who.id ? `${sid}-${who.id}` : sid, ...(draft ? { last_assistant_message: draft } : {}) }, { shadow: true });
    const { text, real } = previewOf(d?.reason); console.log(text ? `CHECK: ${text}` : 'CHECK: PASS'); return real ? 1 : 0; }
  // (no transcript: the turn as the run log and the changed files show it, judged by the same end check)
  try {
    const mt = (await import('./v2/manual.mjs')).manualTranscript(turn), unread = (await import('./v2/lib.mjs')).filesMatching.unread || [];
    // (a folder that could not be read leaves the check incomplete: say so, never PASS. A release chain, 2026-11-15)
    if (unread.length) { console.log(`CHECK: could not read ${unread.slice(0, 5).join(', ')}, so files changed there were not judged. Run the check again.`); return 1; }
    if (mt) { const d = (await import('./v2/end.mjs')).onStop({ transcript_path: mt, session_id: sid, ...(draft ? { last_assistant_message: draft } : {}) }, { shadow: true });
      const { text, real } = previewOf(d?.reason); if (text) { console.log(`CHECK: ${text}`); return real ? 1 : 0; } }
  } catch (e) { console.log(`CHECK: the no-transcript check failed (${String(e?.message || e).slice(0, 160)}); judge the work against the runbook yourself.`); }
  const book = turn.runbook && lib.runbooks().find(b => b.file === turn.runbook);
  console.log(book?.items.length ? `CHECK: verify that each item of ${book.file} is really done (skip any that don't fit this work), fix what isn't, then answer:\n${book.items.map(it => `${it.n}. ${it.text}`).join('\n')}` : 'CHECK: PASS');
  return 0;
}
