// The start of every hook event, and the v2 reminder (prompt) and end check (stop), without the old engine body
// (hooks-main.mjs): an entry can run prompt and stop from here alone, and hooks-main's runEvent uses the same code
// (plan engine-v2-only, 1c). Lesson: each prompt and stop loaded and compiled about 4,400 lines it never used.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, config } from './settings.mjs';
import { STATE, SID, NO_TRANSCRIPT, setSession, transcriptState, pruneState, envOf } from './state.mjs';
// (sync.mjs and stopform.mjs load at stop only: a prompt never needs them. Lesson (2026-12-16): with cli.mjs they were
// 14 modules and about 5 ms of every prompt's start. So the two small helpers every event needs live here, and
// stopform.mjs and cli.mjs re-export them: the host the event came from (stopform.mjs says what each host sends), and
// the Stop details file's name)
export function hookHost(data = {}, env = process.env) { return data.turn_id ? 'codex' : env.CLAUDE_PROJECT_DIR ? 'claude-code' : 'other'; }
export const detailsFile = sid => `stop-details${String(sid || '').replace(/[^\w-]/g, '').slice(0, 12) ? `.${String(sid).replace(/[^\w-]/g, '').slice(0, 12)}` : ''}.md`;

export const EVENTS = ['session', 'prompt', 'pretool', 'posttool', 'stop', 'subagentstop'];

// the session and the host from the event's JSON; returns the host
export function startEvent(cmd, data) {
  setSession({ sid: String(data.session_id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) });
  // (see NO_TRANSCRIPT: at session start a path whose file is not written yet still counts as a transcript)
  // (the host's own transcript, named after the session, counts while it is still missing or empty: a headless run's
  // first prompt comes before it is written. Lesson: such a turn kept no turn record or snapshot, so Stop compared with an
  // older snapshot and held a project question to the project's sweeps for runbooks an earlier turn had changed)
  const hostNamed = !!SID && path.basename(String(data.transcript_path || '')).toLowerCase() === `${SID}.jsonl`.toLowerCase();
  if (SID) { const ts = transcriptState(data.transcript_path); setSession({ noTranscript: ts !== 'ok' && !(cmd === 'session' && ts === 'missing') && !(hostNamed && (ts === 'missing' || ts === 'empty')) }); }
  // old sessions' state files go after 7 days (pruneState), the unsuffixed ones too: what agents without hooks and older
  // releases left. Lesson: an 80 KB snapshot.json from before per-session files stayed for good.
  if (cmd === 'session' && !envOf('BENCH')) pruneState();
  return hookHost(data);
}

// Engine v2 (docs/plans/2026-11-05-engine-v2.md): the start reminder and the end check come from tools/hooks/v2/; the
// tool hooks stay v1's, which refuse only for safety. (the one engine since 1e-1: an "engine" setting in config.json
// or STARTER_ENGINE is ignored. The user, 2026-11-05: the whole project lets the agent work freely, reminded before
// and verified after)
export const isV2Event = cmd => cmd === 'prompt' || cmd === 'stop'; // (one engine since 1e-1: any "engine" setting is ignored)

export async function v2Event(cmd, data, host) {
  try {
    process.env.ANZUELO_ROOT ||= ROOT;
    // (a made-up session with no readable transcript (a hand run) keeps no session state under v2 either: no turn
    // record, snapshot or Stop log line. Lesson (the old suite under v2): each hand run left a turn record behind)
    if (NO_TRANSCRIPT) process.env.V2_NO_STATE = '1';
    // (REQ: engine-parity: what the user saw under the old engine is shown, dropped with a reason, or open: v2/lines.mjs)
    // (REQ: twin-sync: AGENTS.md and CLAUDE.md, when both carry the twin note, are synced before the end check, the newer
    // winning, as the old engine's Stop did; an edit made by a command reaches no post-tool hook. Lesson (the old suite
    // under v2): an AGENTS.md edit left CLAUDE.md behind)
    const S = cmd === 'stop' ? await import('./stopform.mjs') : null;
    if (cmd === 'stop') (await import('./sync.mjs')).syncTwin();
    // (and the generated files, a runbook's skill, mirror and DIRECTORY.md row, when a runbook, skill or check file is
    // newer than the last sync, as the old engine's Stop synced: a file a script, an agent without hooks or a test wrote
    // reaches no post-tool hook. Only then, to keep the Stop fast. Lesson (the old suite under v2): a new runbook got no
    // skill or DIRECTORY row)
    if (cmd === 'stop') try { S.syncIfStale(config(), Date.parse((await import('./v2/lib.mjs')).loadTurn(data.session_id).at || '') || 0); } catch { }
    const v2 = cmd === 'prompt' ? (await import('./v2/start.mjs')).onPrompt(data) : (await import('./v2/end.mjs')).onStop(data, { show: host === 'claude-code' });
    if (cmd === 'stop' && !v2) try { fs.rmSync(path.join(STATE, detailsFile(data.session_id)), { force: true }); } catch { }
    if (v2) process.stdout.write(JSON.stringify(cmd === 'stop' ? S.v2StopForm(v2, config(), host, STATE, data.session_id) : v2));
  } catch (e) {
    process.stderr.write(`[hooks v2 ${cmd}] error: ${e && e.stack || e}\n`);
    // REQ: crash-visible, for v2 too: the agent sees the error once per session (prompt: as context; Stop: one
    // block), so a broken engine is never taken for a quiet one. Lesson (two projects): v2 could not load after an
    // upgrade, and for days no reminder or end check ran while everyone believed it was checking.
    const seen = path.join(STATE, `v2-crash.${String(SID || 'x').replace(/[^\w-]/g, '').slice(0, 64)}.json`);
    const what = `tools/hooks/v2 ${cmd} CRASHED (${String(e && e.message || e).split('\n')[0].slice(0, 200)}): the engine's ${cmd === 'prompt' ? 'reminder' : 'end check'} did not run. Tell the user, fix the engine (node tools/starter.mjs upgrade, or the starter session), then run node tools/hooks/selfcheck.mjs.`;
    if (!fs.existsSync(seen) && !(cmd === 'stop' && data.stop_hook_active)) {
      try { fs.mkdirSync(path.dirname(seen), { recursive: true }); fs.writeFileSync(seen, JSON.stringify({ at: new Date().toISOString(), cmd })); } catch { }
      process.stdout.write(JSON.stringify(cmd === 'stop' ? { decision: 'block', reason: what } : { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: what } }));
    }
  }
}
