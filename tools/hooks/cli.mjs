// The engine's commands for people and agents without hooks (node tools/hooks/hooks.mjs <command>), moved out of
// hooks-main.mjs group by group (plan engine-v2-only, 1c-CLI). cli(cmd, H) runs one and exits; H is hooks-main's own
// namespace, for the names that have not left it yet (1d). Each command keeps its exit and output: v2 selftest "cli:".
import './hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, DEFAULTS, abs, today, config, read, readJSON, CONFIG, exists, list, privateTermsPath, forbiddenTerms, esc, localDate } from './settings.mjs';
import { STATE, setSession, stateName, writeState, pruneState, STATE_KEEP_DAYS, engineOf, envOf, absw, rel, pathKey } from './state.mjs';
import { gitClaimContradicted } from './claims.mjs';
import { syncAll, loadRequirements, syncTwin, isEngineCheck, writeIfChanged } from './sync.mjs';
import { flushEngineWrites } from './enginewrites.mjs';
import { v2Cli } from './v2cli.mjs';
import { codexRows, backgroundRunning } from './transcript.mjs';
import { ignoreWord } from './triggers.mjs';
import { whereWrite } from './paths.mjs';
import { RUN_LOG } from './runs.mjs';
import { bench } from './bench.mjs';
import { CHECK_FILE, TEST_FILE, wordsOf } from './proof.mjs';
import { WORD_KINDS } from './praise.mjs';
import { cmdCost } from './cost.mjs';

// (moved from hooks-main.mjs, which imports and re-exports them: plan engine-v2-only, Phase B step 1b, 2026-12-09)
export const STOP_LOG = 'stop-log.jsonl'; // (the writer, with its limits, stays in hooks-main.mjs)
// (the run log, RUN_LOG in runs.mjs: a command and its result, written for agents whose tool history can't be read)
export function logRun(cmd, out, error) {
  try {
    fs.mkdirSync(STATE, { recursive: true });
    const f = path.join(STATE, RUN_LOG), line = JSON.stringify({ at: new Date().toISOString(), cmd: String(cmd), out: String(out || '').slice(-4000), error: !!error }) + '\n';
    let old = ''; try { old = fs.readFileSync(f, 'utf8'); } catch { }
    fs.writeFileSync(f, (old.length > 256 * 1024 ? old.split('\n').slice(-200).join('\n') : old) + line);
  } catch { }
}
// Checks the engine has retired, with what covers them now. A project's checklists and runbooks may still name one (it
// came with an earlier version): sync takes it out of their hook lists, and the audit never fails on it. Lesson (a field
// report): retiring playbook-named rolled an upgrade back, because the project's copy of rule-enforcement.md named it.
export const RETIRED_TAGS = { 'playbook-named': 'runbook-read' };
export function syncRetiredTags() {
  const files = ['docs/checks/rule-enforcement.md', 'docs/checks/finish-checklist.md', ...list('docs/playbooks').filter(n => n.endsWith('.md')).map(n => `docs/playbooks/${n}`)];
  for (const f of files) {
    const t = read(abs(f)); if (!t) continue;
    let s = t;
    for (const tag of Object.keys(RETIRED_TAGS)) {
      const e = esc(tag);
      s = s.replace(new RegExp(`\\s*\\(hook:\\s*${e}\\)`, 'g'), '').replace(new RegExp(`,\\s*${e}\\b`, 'g'), '').replace(new RegExp(`\\b${e}\\s*,\\s*`, 'g'), '');
    }
    if (s !== t) writeIfChanged(f, s);
  }
}
// One hook setting, read or written by the user: node tools/hooks/hooks.mjs setting <key> [<value>]. The agent edits
// tools/hooks/config.json itself; when the host refuses it that edit, the agent hands the user this one line (engine
// runbook) and never runs the write itself (REQ: permission-respected). Lesson (a field report): the agent could only
// tell the user to open config.json and add a line by hand, and the user had to take it to the starter's session.
// The checks in tools/hooks/requirements.json the project wrote itself: every tag the starter does not ship
// (tools/hooks/engine-checks.json). Under v2 the end check runs none of them, so an upgrade turns each into a "Done
// when" line or a test. Lesson (2026-11-07): projects held 35 and 59 such checks, and no rule of theirs was checked.
export function projectChecks(root = ROOT) {
  const shipped = new Set((readJSON(path.join(root, 'tools/hooks/engine-checks.json'), {}).requirements || []).map(r => r.tag));
  return (readJSON(path.join(root, 'tools/hooks/requirements.json'), {}).requirements || []).filter(r => r?.tag && !shipped.has(r.tag) && !isEngineCheck(r));
}
export function setting(key, value) {
  if (!Object.hasOwn(DEFAULTS, key)) return { ok: false, msg: `"${key}" is not a setting. Settings: ${Object.keys(DEFAULTS).join(', ')}` };
  const file = abs('tools/hooks/config.json'), raw = readJSON(file, {}), now = raw[key] ?? DEFAULTS[key], show = v => JSON.stringify(v);
  if (value === undefined) return { ok: true, msg: `${key}: ${show(now)}${Object.hasOwn(raw, key) ? '' : ' (the default)'}` };
  let v; try { v = JSON.parse(value); } catch { v = value; }
  const kind = x => Array.isArray(x) ? 'array' : x === null ? 'null' : typeof x;
  // (userLines takes true/false or {"hide": [...]})
  if (kind(v) !== kind(DEFAULTS[key]) && !(key === 'userLines' && kind(v) === 'object')) return { ok: false, msg: `${key} takes a ${kind(DEFAULTS[key])} (now ${show(now)}), not ${show(v)}` };
  raw[key] = v;
  fs.writeFileSync(file, JSON.stringify(raw, null, 2) + '\n');
  return { ok: true, msg: `${key}: ${show(now)} -> ${show(v)}` };
}
export const stopLog = (n = 10) => read(path.join(STATE, STOP_LOG)).split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean).slice(-Math.max(1, n));
import { NOTES_FILE } from './turnlines.mjs'; // (one name for the notes file: turnlines.mjs, plan step 1b)
export { NOTES_FILE };
// A check's pattern: case-insensitive, unless it starts with "(?c)", for patterns about a status word written in capitals
// ("FAIL", "PASS"). Lesson (trial round 12): security-report's "no open FAIL" read "the rollback fails" as a FAIL, and the
// agent reworded a correct sentence to get past it.
export const checkRe = (s, flags = 'im') => String(s).startsWith('(?c)') ? new RegExp(String(s).slice(4), flags.replace('i', '')) : new RegExp(s, flags);
const clock = iso => { const d = new Date(iso); return Number.isNaN(+d) ? '?' : `${localDate(d)} ${d.toTimeString().slice(0, 8)}`; };
export const stopLogLine = e => `${clock(e.at)}  request ${e.request ? clock(e.request).slice(11) : '?'}  round ${e.round ?? '?'}  ${e.result}` +
  `${(e.steps || []).length ? `: ${e.steps.join(', ')}` : ''}${(e.waived || []).length ? `  (waived: ${e.waived.join(', ')})` : ''}${e.pending ? `  (${e.pending} background job(s) running)` : ''}${e.session ? `  [${e.session.slice(0, 8)}]` : ''}`;
// (one details file per session: two sessions in one project wrote the same file, and the host showed each the other's
// change, which the agent took as its own steps. Lesson (a project's report, 2026-11-10): a work turn was held to an
// efficiency review another session of the project had run)
export const detailsFile = sid => `stop-details${String(sid || '').replace(/[^\w-]/g, '').slice(0, 12) ? `.${String(sid).replace(/[^\w-]/g, '').slice(0, 12)}` : ''}.md`;
// ---------- the hook output contract ----------
// What each hook event prints, for a project's own hooks and scripts that read it (config "externalHooks"). The version
// goes up whenever a shape or a marker below changes, with a "**Breaking for project hooks:**" line in the starter's
// changelog. "node tools/hooks/hooks.mjs contract" prints it; "node tools/hooks/selfcheck.mjs --contract" checks the
// project's files against it. Lesson: twice an upgrade changed what the engine prints (the Stop "reason" moved to
// hookSpecificOutput.additionalContext) and a project's own script broke on it with no warning.
export const CONTRACT = {
  version: 4,
  events: {
    session: 'SessionStart. Claude Code: {"hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":<text>}}; other hosts: <text>. ' +
      'The text: the session checklist, "--- docs/STATUS.md (where things stand) ---" with its first 40 lines, then "--- notices ---" and one "- <NOTICE>: ..." line each. At most 9,000 characters. ' +
      'Claude Code: a "systemMessage" with "⚓ <starter name> ..." lines for the user comes with it.',
    prompt: 'UserPromptSubmit. Same shape as session, hookEventName "UserPromptSubmit". The text: an optional "[rules] ..." line, then "[project hooks: obey these]" and one ' +
      '"- <HINT>: ..." line each (ROUTE, SKILL, NO RUNBOOK, CLOSEST RUNBOOK, RULE REQUEST, SCOPE, MENU CODE, ...). No output when there is nothing to say. ' +
      'A message relayed from another session or agent that asks for work gets its hints too, after a first "- RELAYED: ..." line. ' +
      'Claude Code: when the message sets off something (a runbook, a skill, upset handling, a rule, a question first, ...), a "systemMessage" with "⚓ <starter name> ..." lines for the user comes with it.',
    pretool: 'PreToolUse. Allowed: no output. Denied: {"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":<text>}}, ' +
      'and under Claude Code a "systemMessage" ("⚓ <starter name> 🛡️ stopped an action: ...") for the user.',
    stop: 'Stop. Passed: no output. Steps left, with stopStyle "feedback" (or "auto", the default, under Claude Code): {"hookSpecificOutput":{"hookEventName":"Stop","additionalContext":<steps>},"systemMessage":<short lines for the user>}; ' +
      'otherwise Codex gets {"decision":"block","reason":<steps>,"systemMessage":<short lines>} and other hosts {"decision":"block","reason":<steps>}. ' +
      'The steps end with "Names: <tag>, <tag>.". A crashed hook: {"decision":"block","reason":"tools/hooks/hooks.mjs stop CRASHED ..."} on every host. ' +
      'Read the decision from "hooks.mjs last --json" rather than parsing this text.',
    commands: 'For project hooks: "jobs <transcript>" prints {"running":N,"ids":[...]}; "shown <key> --session <id>" exits 0 when <key> was already shown in that session, ' +
      'else records it and exits 1; "last [N] --json" prints the last N Stop decisions [{"at","session","request","round","result","steps","waived"}]; "contract --json" prints this.'
  },
  history: [
    { version: 1, date: 'before 2026-10-18', change: 'Stop prints {"decision":"block","reason"} on every host; session and prompt notices are plain text.' },
    { version: 2, date: '2026-10-18', change: 'Claude Code: Stop prints hookSpecificOutput.additionalContext and systemMessage instead of decision and reason; session and prompt notices are hookSpecificOutput.additionalContext.',
      removed: [{ event: 'stop', field: 'reason', host: 'claude-code', read: /\[\s*['"]reason['"]\s*\]|\.get\(\s*['"]reason['"]|\.reason\b/, unless: /additionalContext/ }] },
    { version: 3, date: '2026-10-20', change: 'systemMessage is several lines (a heading, then one line per step); the resume notice starts "RESUMED:" instead of "INTERRUPTED WORK:"; the unresolved notice names the earlier request.',
      removed: [{ event: 'session', text: 'INTERRUPTED WORK: RESULT', read: /INTERRUPTED WORK:\s*RESULT/ }] },
    { version: 4, date: '2026-10-27', change: 'Claude Code: session, prompt and a denied pretool add a "systemMessage" ("⚓ <starter name> ..." lines for the user), and a Stop that passes a work turn prints {"systemMessage"} alone. Nothing was removed.' }
  ]
};

export const COMMANDS = new Set(['log', 'note', 'waive', 'ignore-word', 'own-checks', 'setting', 'self-allow', 'notices', 'checks', 'why', 'run', 'sync', 'contract', 'shown', 'last', 'prune', 'begin', 'check', 'cost', 'restore', 'bench', 'jobs', 'rule', 'prove']);

export async function cli(cmd, H) {
  // (the work log, by hand: add an item, or close or park the open one the words name. v2/worklog.mjs)
  if (cmd === 'log') { const [verb, ...w] = process.argv.slice(3), sid = String(process.env.CLAUDE_CODE_SESSION_ID || '').replace(/[^\w-]/g, '');
    if (!/^(add|done|wait)$/.test(verb || '') || !w.join(' ').trim() || !sid) { console.log('usage: node tools/hooks/hooks.mjs log add|done|wait "<item>" (in a session)'); process.exit(1); }
    process.env.ANZUELO_ROOT ||= ROOT; console.log((await import('./v2/worklog.mjs')).logCommand(sid, verb, w.join(' ').trim())); process.exit(0); }
  if (cmd === 'note') { const line = process.argv.slice(3).join(' ').trim(); if (!line) { console.log('usage: node tools/hooks/hooks.mjs note "<line>"'); process.exit(1); } // (a line for the turn's notes (an Issue line, N/A, Learned), appended where the layout keeps them, with one short output line: no shell redirect, no file shown again. Plan quiet-screen, Task 2)
    const f = whereWrite(NOTES_FILE); fs.mkdirSync(path.dirname(f), { recursive: true }); const t = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''; fs.appendFileSync(f, `${t && !t.endsWith('\n') ? '\n' : ''}${line.replace(/\r?\n/g, ' ')}\n`); console.log('noted'); process.exit(0); }
  // the guards that deny a tool call and are never a Stop step (a waiver can't lift them)
  const GUARD_TAGS = /^(approval-gate|browser-guard|commit-gate|forbidden-command|git-safety|no-overwrite|outward-gate|protect-originals|publish-gate|setup-gate|write-only-via|no-ai-attribution|headless-no-wakeup)$/;
  // waive a step that truly does not apply, out of the user's answer: the Stop hook reads it from this turn's commands
  // (recorded in the run log too, so "check" sees it for an agent whose tool calls the hooks can't read)
  if (cmd === 'waive') { const [tag, ...why] = process.argv.slice(3); if (!tag || why.join(' ').trim().split(/\s+/).length < 3) { console.log('usage: node tools/hooks/hooks.mjs waive <name> "<the specific reason, a few words>"'); process.exit(2); }
    // A reason that says git has no earlier version is checked against git. Lesson: check-proven was waived with "the
    // template was never committed, so git holds no earlier version", while the last commit had the template.
    const gitClaim = gitClaimContradicted(why.join(' '), { root: ROOT, exists, pathKey });
    if (gitClaim) { console.log(`not waived: the reason says git has no earlier version, but git has commits (last: ${gitClaim.head})${gitClaim.had.length ? `, including ${gitClaim.had.join(', ')}` : ''}. Check with git log -- <file> and git show HEAD:<file>, then give the true reason (or name the file git never had).`); process.exit(2); }
    // (a guard that denies a tool call is not a Stop step: a waiver can't lift it, so say so instead of "waived". Lesson
    // (a field report): "waive no-overwrite" printed "waived", and the same rm was denied again, then retried)
    if (GUARD_TAGS.test(tag)) { console.log(`not waived: ${tag} is a guard on tool calls, not a step at the end of the answer, so a waiver can't lift it. ${tag === 'no-overwrite' || tag === 'protect-originals' ? 'A delete goes ahead when the user\'s request asks for it ("delete the old drafts") or when the file matches "deleteOk" in tools/hooks/config.json (drafts the user never saw); otherwise write a new version, or ask the user in one line.' : 'Do what its message says, or ask the user in one line.'}`); process.exit(2); }
    { const S = await import('./setup.mjs'), known = S.knownTags(); if (!known.has(tag)) { const near = S.closestTags(tag, known); console.log(`not waived: no check is named "${tag}"${near.length ? `. The closest: ${near.join(', ')}` : ''}. Each held item's name is in the details file (node tools/hooks/hooks.mjs why).`); process.exit(2); } }
    const msg = `waived for this turn: ${tag} (${why.join(' ').trim()})`; logRun(`node tools/hooks/hooks.mjs waive ${tag} "${why.join(' ').trim().replace(/"/g, "'")}"`, msg, false); console.log(msg); process.exit(0); }
  // the user's whitelist (REQ: trigger-words): node tools/hooks/hooks.mjs ignore-word <upset|praise|rule> "<word>" [--remove]
  if (cmd === 'ignore-word') {
    const a = process.argv.slice(3), remove = a.includes('--remove'), [kind, ...w] = a.filter(s => s !== '--remove');
    if (!kind || !w.length) { console.log(`usage: node tools/hooks/hooks.mjs ignore-word <${WORD_KINDS.join('|')}> "<word or phrase>" [--remove]`); process.exit(2); }
    const r = ignoreWord(kind, w.join(' '), remove ? 'remove' : 'add'); console.log(r.msg); process.exit(r.ok ? 0 : 2);
  }
  // the checks the project wrote itself, for an upgrade to turn into "Done when" lines (docs/playbooks/engine.md §3)
  if (cmd === 'own-checks') {
    const own = projectChecks();
    console.log(own.length ? `${own.length} check(s) this project wrote in tools/hooks/requirements.json (each becomes a "Done when" line or a test):\n${own.map(r => `- ${r.tag}${r.disabled ? ' (switched off)' : ''}: ${String(r.message || '').replace(/\s+/g, ' ').slice(0, 160)}`).join('\n')}` : 'No checks of the project\'s own in tools/hooks/requirements.json.');
    process.exit(0);
  }
  if (cmd === 'setting') {
    const [key, ...v] = process.argv.slice(3);
    if (!key) { console.log(`usage: node tools/hooks/hooks.mjs setting <key> [<value>] (settings: ${Object.keys(DEFAULTS).join(', ')})`); process.exit(2); }
    const r = setting(key, v.length ? v.join(' ') : undefined); console.log(r.msg); process.exit(r.ok ? 0 : 2);
  }
  // REQ: self-commands. The user's own command: approve one exact command for the end check to run itself, recorded in
  // the decisions file. The guard refuses it to the agent.
  if (cmd === 'self-allow') {
    const { allowSelf } = await import('./selfcmds.mjs'), c = process.argv.slice(3).join(' '), r = allowSelf(ROOT, c);
    if (r.added) try { fs.appendFileSync(abs('docs/DECISIONS.md'), `\n- ${today()}: approved for the end check to run itself (self-allow): \`${c.trim()}\`\n`); } catch { }
    console.log(r.msg); process.exit(r.ok ? 0 : 2);
  }
  if (cmd === 'notices') { console.log(H.notices(config()).join('\n') || 'no notices.'); process.exit(0); }
  // one line per check of the project (requirements.json and enabled packs): its tag and what it asks, so an agent
  // learns them without reading the whole file. Lesson, efficiency trials: setups read the ~60,000-character file whole.
  if (cmd === 'checks') {
    for (const q of loadRequirements().reqs.filter(Boolean)) console.log(`${q.tag}: ${String(q.message || q.rule || '').replace(/\s+/g, ' ').slice(0, 140)}`);
    process.exit(0);
  }
  // (each session keeps its own details file: the newest is shown, or the one for a session named: why <session id>)
  if (cmd === 'why') { const want = process.argv[3]; let files = []; try { files = fs.readdirSync(STATE).filter(n => /^stop-details(\.[\w-]+)?\.md$/.test(n)).map(n => ({ n, t: fs.statSync(path.join(STATE, n)).mtimeMs })).sort((a, b) => b.t - a.t); } catch { }
    const pick = want ? files.find(f => f.n === detailsFile(want)) : files[0];
    let d = pick ? read(path.join(STATE, pick.n)).trim() : '';
    // (the saved list, without the work-log items closed since, and when it was saved: items closed with log done
    // showed as open. Plan quiet-screen, Task 3)
    if (d) try { const pre = (/^stop-details\.([\w-]+)\.md$/.exec(pick.n) || [])[1] || '', lf = pre && fs.readdirSync(STATE).find(n => n.startsWith(`v2-log.${pre}`)), W = await import('./v2/worklog.mjs');
      const items = lf ? (JSON.parse(read(path.join(STATE, lf)) || '{}').items || []) : [], kept = W.stillOpen(d, items), gone = d.split('\n').length - kept.split('\n').length;
      d = `${kept}\n\n(the list from the last check, ${new Date(pick.t).toISOString().slice(11, 16)} UTC${gone ? `; ${gone} item${gone > 1 ? 's' : ''} closed since left out` : ''})`; } catch { }
    console.log(d || 'nothing pending: the last answer passed every check.'); process.exit(0); }
  // run a command and record its result in the run log, for agents whose tool history the hooks can't read
  if (cmd === 'run') {
    const line = process.argv.slice(3).join(' ');
    if (!line) { console.log('usage: node tools/hooks/hooks.mjs run "<command>"'); process.exit(1); }
    const r = spawnSync(line, { shell: true, cwd: process.cwd(), encoding: 'utf8', maxBuffer: 64 << 20 });
    process.stdout.write(r.stdout || ''); process.stderr.write(r.stderr || '');
    logRun(line, `${r.stdout || ''}${r.stderr || ''}`, r.status !== 0);
    process.exit(r.status ?? 1);
  }
  // (retired checks are cleaned here, by the sync an upgrade runs, not on every Stop: it reads every runbook)
  if (cmd === 'sync') { const ok = syncAll(); try { syncRetiredTags(); } catch { } console.log(ok ? 'sync: skills, mirrors, DIRECTORY.md and the CLAUDE.md/AGENTS.md twin are current' : 'sync: FAILED'); process.exit(ok ? 0 : 1); }
  // the hook output contract: its version and what each event prints (--json for scripts)
  if (cmd === 'contract') {
    if (process.argv.includes('--json')) { console.log(JSON.stringify(CONTRACT, (k, v) => v instanceof RegExp ? String(v) : v, 2)); process.exit(0); }
    console.log(`hook output contract ${CONTRACT.version}\n` + Object.entries(CONTRACT.events).map(([k, v]) => `- ${k}: ${v}`).join('\n') +
      '\nHistory:\n' + CONTRACT.history.map(h => `- ${h.version} (${h.date}): ${h.change}`).join('\n') + '\nCheck a project\'s own hooks against it: node tools/hooks/selfcheck.mjs --contract');
    process.exit(0);
  }
  // for a project's own hooks: print something once per session. Exit 0 = already shown (print only what changed),
  // exit 1 = not shown yet, recorded now (print it in full). A compaction clears it, since the agent lost what it saw.
  if (cmd === 'shown') {
    const key = process.argv[3] || '', i = process.argv.indexOf('--session'), sid = String(i > 0 ? process.argv[i + 1] || '' : '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
    if (!key || key.startsWith('--') || !sid) { console.log('usage: node tools/hooks/hooks.mjs shown <key> --session <session id>   (exit 0: already shown in that session; exit 1: not yet, recorded now)'); process.exit(2); }
    setSession({ sid });
    const seen = readJSON(path.join(STATE, stateName('ext-shown.json')), {});
    if (seen[key]) { console.log(`shown: ${key} (${seen[key]})`); process.exit(0); }
    writeState('ext-shown.json', { ...seen, [key]: new Date().toISOString() });
    console.log(`not shown yet: ${key} (recorded now)`); process.exit(1);
  }
  // the last N Stop decisions (default 10): time, request start, round, result, steps, waivers
  if (cmd === 'last') {
    const n = Number(process.argv.slice(3).find(a => /^\d+$/.test(a)) || 10), rows = stopLog(n);
    if (process.argv.includes('--json')) { console.log(JSON.stringify(rows, null, 2)); process.exit(0); }
    console.log(rows.length ? rows.map(stopLogLine).join('\n') : 'no Stop decisions logged yet (tools/hooks/state/stop-log.jsonl)'); process.exit(0);
  }
  // state hygiene: per-session state files older than 7 days go (--dry only lists them)
  if (cmd === 'prune') {
    const dry = process.argv.includes('--dry') || process.argv.includes('--dry-run'), gone = pruneState({ dry });
    const kb = Math.round(gone.reduce((a, g) => a + g.bytes, 0) / 1024);
    console.log(gone.length ? `${dry ? 'would remove' : 'removed'} ${gone.length} state file(s) older than ${STATE_KEEP_DAYS} days (${kb} KB):\n` + gone.map(g => `  ${g.name} (${g.days} days, ${Math.round(g.bytes / 1024)} KB)`).join('\n')
      : `nothing to prune: no per-session state file is older than ${STATE_KEEP_DAYS} days`);
    process.exit(0);
  }
  // (engine v2, for agents without hooks: begin prints the same reminder, check runs the same one end check)
  if ((cmd === 'begin' || cmd === 'check') && engineOf() === 'v2' && !envOf('BENCH')) process.exit(await v2Cli(cmd));
  if (cmd === 'begin') { H.cmdBegin(); process.exit(0); }
  if (cmd === 'check') H.cmdCheck();
  if (cmd === 'cost') cmdCost();
  if (cmd === 'restore') {
    const item = process.argv[3] || '', own = readJSON(CONFIG(), {});
    if (!(own.suspended || []).some(s => s.item === item)) { console.log(`not suspended: ${item || '(none given)'}. Suspended: ${(own.suspended || []).map(s => s.item).join(', ') || 'nothing'}`); process.exit(1); }
    own.suspended = own.suspended.filter(s => s.item !== item);
    fs.writeFileSync(CONFIG(), JSON.stringify(own, null, 2) + '\n');
    flushEngineWrites(['tools/hooks/config.json']);
    const hist = readJSON(path.join(STATE, 'friction.json'), {}); delete hist[item]; writeState('friction.json', hist);
    console.log(`restored ${item}: it routes and checks again, with a fresh friction count.`); process.exit(0);
  }
  if (cmd === 'bench') { const b = bench(), budget = config().hookBudgetMs, slow = Object.entries(b).filter(([, v]) => v > budget); console.log(Object.entries(b).map(([k, v]) => `${k} ${v} ms`).join(', ') + ` (budget ${budget} ms)` + (slow.length ? `: TOO SLOW ${slow.map(([k]) => k).join(', ')}` : '')); process.exit(slow.length ? 1 : 0); }
  // the full text of the steps the Stop hook asked for (its message to the user stays short)
  // for a project's own hooks: how many background helpers or commands of this session are still running, so they can
  // hold their own work checks the same way. Prints {"running": N, "ids": [...]}; exit 0.
  // Usage: node tools/hooks/hooks.mjs jobs <transcript.jsonl>   (the hook input's transcript_path)
  if (cmd === 'jobs') {
    const f = process.argv[3] || '';
    const rows = codexRows(read(f).split(/\r?\n/).filter(l => l.trim()).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean));
    const ids = rows.length ? backgroundRunning(rows) : [];
    console.log(JSON.stringify({ running: ids.length, ids })); process.exit(0);
  }
  // the session and prompt notices in full, when a host cut a long hook output down (fitOutput)
  // node tools/hooks/hooks.mjs rule "<principle>" --why "<why>" [--enforced "<how>"] [--check '<json>' | --check-file <f>]
  // A standing rule written everywhere it belongs in one step, without reading those files: the AGENTS.md line (CLAUDE.md
  // synced), the dated user-requirements row, and with a check its requirements.json entry (validated as the audit does)
  // and its rule-enforcement row. Lesson (efficiency trials): rule turns read requirements.json (49k characters),
  // rule-enforcement.md (23k), user-requirements.md and AGENTS.md only to add a line to each, and carried all of it on
  // every later request of the turn.
  if (cmd === 'rule') {
    const a = process.argv.slice(3), OPTS = ['--why', '--enforced', '--check', '--check-file', '--forbid'];
    const opt = n => { const i = a.indexOf(n); return i >= 0 ? String(a[i + 1] || '') : ''; };
    const principle = String(a.find((v, i) => !v.startsWith('--') && !OPTS.includes(a[i - 1])) || '').replace(/\s+/g, ' ').trim();
    const why = opt('--why').replace(/\s+/g, ' ').trim().replace(/\.$/, '');
    if (principle.split(' ').length < 4 || !why) { console.log('usage: node tools/hooks/hooks.mjs rule "<the rule as a principle, in your own words>" --why "<why it matters>" [--enforced "<hook: tag, a test file, or N/A and why>"] [--check \'<requirements.json entry>\' | --check-file <file.json>] [--forbid "<name>, <name>" [--private]]'); process.exit(2); }
    // (in the starter itself, AGENTS.md's standing preferences are the template every new project starts from: a rule
    // written there would ship one session's preference to all of them. Oversight, 2026-12-08)
    if (exists('.starter-template')) { console.log('not written: this is the starter, where the "standing preferences" section of AGENTS.md is the template every new project starts from. Put an engine rule into its hard rules by hand, with a dated docs/checks/user-requirements.md row.'); process.exit(2); }
    // --forbid: names that must never appear in the project become enforced terms (REQ: forbidden-terms). --private keeps
    // them out of the repository too: a list in ~/.anzuelo/, which config.json points to. The rule's own wording never
    // names them (the AGENTS.md line is shared).
    const forbid = opt('--forbid').split(',').map(s => s.trim()).filter(Boolean);
    if (forbid.length) {
      const named = forbid.filter(t => new RegExp(`(?<![\\p{L}\\p{N}_-])${esc(t)}(?![\\p{L}\\p{N}_-])`, 'iu').test(`${principle} ${why}`));
      if (named.length) { console.log(`not written: the rule's own words name ${named.join(', ')}; say the principle without the name ("never name the former client")`); process.exit(2); }
      const C = abs('tools/hooks/config.json'), c = readJSON(C, {});
      if (a.includes('--private')) {
        if (!c.privateTermsFile) { c.privateTermsFile = `~/.anzuelo/private-terms-${path.basename(ROOT).toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`; fs.writeFileSync(C, JSON.stringify(c, null, 2) + '\n'); }
        const f = privateTermsPath(readJSON(C, {}));
        fs.mkdirSync(path.dirname(f), { recursive: true });
        const have = new Set(forbiddenTerms(readJSON(C, {})).map(t => t.toLowerCase()));
        const add = forbid.filter(t => !have.has(t.toLowerCase()));
        if (add.length) fs.appendFileSync(f, `${fs.existsSync(f) && !/\n$/.test(fs.readFileSync(f, 'utf8')) ? '\n' : ''}${add.join('\n')}\n`);
        console.log(`forbidden (private, outside the repository): ${forbid.length} name(s) in ${f}`);
      } else {
        c.forbiddenTerms = [...new Set([...(c.forbiddenTerms || []), ...forbid])];
        fs.writeFileSync(C, JSON.stringify(c, null, 2) + '\n');
        console.log(`forbidden: ${forbid.join(', ')} (tools/hooks/config.json "forbiddenTerms")`);
      }
    }
    const raw = opt('--check') || (opt('--check-file') ? read(abs(opt('--check-file'))) : '');
    let check = null;
    if (raw) {
      try { check = JSON.parse(raw); } catch (e) { console.log(`not written: the check is not JSON (${e.message})`); process.exit(2); }
      const bad = [];
      if (!/^[a-z][a-z0-9-]+$/.test(String(check.tag || ''))) bad.push('"tag": lowercase words joined by hyphens');
      else if (loadRequirements().reqs.some(r => r?.tag === check.tag)) bad.push(`"tag": ${check.tag} exists already`);
      if (!check.message) bad.push('"message": what to do to satisfy it');
      if (!check.when || typeof check.when !== 'object' || !Object.keys(check.when).length) bad.push('"when": the turns it applies to, kept specific');
      if (!check.require || typeof check.require !== 'object' || !Object.keys(check.require).length) bad.push('"require": what must have happened');
      for (const part of [check.when || {}, check.require || {}]) for (const k of ['promptMatches', 'promptNotMatches', 'answerMatches', 'answerNotMatches', 'toolRan', 'toolUsed', 'resultMatches'])
        if (part[k]) { try { checkRe(part[k]); } catch (e) { bad.push(`"${k}": bad regex (${e.message})`); } }
      if (bad.length) { console.log(`not written: ${bad.join('; ')}`); process.exit(2); }
    }
    const d = today(), how = check ? `hook: ${check.tag}` : forbid.length ? 'hook: forbidden-terms' : (opt('--enforced').trim() || 'not checked yet');
    // AGENTS.md: a line under the standing preferences (the section is made when missing)
    const PREFS = "## The user's standing preferences", ag = read(abs('AGENTS.md')) || ''; // (not H: that is hooks-main's namespace here)
    const line = `- ${principle.replace(/[.!]?$/, '.')} Why: ${why}. Enforced by ${how}. (${d})`;
    let out;
    if (!ag.includes(PREFS)) out = `${ag.replace(/\s*$/, '')}\n\n${PREFS}\n${line}\n`;
    else {
      const at = ag.indexOf(PREFS), next = ag.indexOf('\n## ', at + PREFS.length), end = next < 0 ? ag.length : next;
      const sec = ag.slice(at, end).replace(/\n- \(none yet\)[^\n]*/, '').replace(/\s*$/, '');
      out = ag.slice(0, at) + `${sec}\n${line}\n` + (next < 0 ? '' : ag.slice(next));
    }
    fs.writeFileSync(absw('AGENTS.md'), out);
    syncTwin();
    const wrote = ['AGENTS.md (standing preferences; CLAUDE.md synced)'];
    // docs/checks/user-requirements.md: the next numbered row, after the last one
    const UR = 'docs/checks/user-requirements.md', ur = read(abs(UR)) || '| # | Date | What was asked (the principle) | Rule / doc | REQ tag |\n|---|---|---|---|---|\n';
    const rows = [...ur.matchAll(/^\|\s*(\d+)\s*\|[^\n]*$/gm)], n = rows.reduce((m, r) => Math.max(m, +r[1]), 0) + 1;
    const cell = s => String(s).replace(/\|/g, '/');
    const row = `| ${n} | ${d} | ${cell(principle)} | standing preferences | ${cell(check ? check.tag : how)} |`;
    const last = rows[rows.length - 1];
    fs.mkdirSync(path.dirname(absw(UR)), { recursive: true });
    fs.writeFileSync(absw(UR), last ? ur.slice(0, last.index + last[0].length) + '\n' + row + ur.slice(last.index + last[0].length) : `${ur.replace(/\s*$/, '')}\n${row}\n`);
    wrote.push(`${UR} row ${n}`);
    if (check) {
      const RF = 'tools/hooks/requirements.json', reqs = readJSON(abs(RF), { requirements: [] });
      (reqs.requirements ||= []).push(check);
      fs.writeFileSync(absw(RF), JSON.stringify(reqs, null, 2) + '\n');
      const RE = 'docs/checks/rule-enforcement.md';
      fs.appendFileSync(absw(RE), `${/\n$/.test(read(abs(RE)) || '\n') ? '' : '\n'}| Project | ${cell(principle)} (standing preference, ${d}) | \`${RF}\` | stop, when ${cell(Object.keys(check.when).join(' + '))}: ${cell(Object.keys(check.require).join(' + '))} | ${check.tag} |\n`);
      wrote.push(`${RF} check ${check.tag}`, `${RE} row`);
    }
    console.log(`rule written: ${wrote.join(', ')}.`);
    if (check) console.log(`Next: a blocked and a passing scenario for ${check.tag} in tools/hooks/project-scenarios.mjs, then node tools/hooks/selfcheck.mjs --tags ${check.tag}; prove it on the complained-about state with node tools/hooks/hooks.mjs prove "<the command it runs>".`);
    process.exit(0);
  }
  // node tools/hooks/hooks.mjs prove "<the check's command>" [--edge "<the edge case it passes>"]
  // The proof a new check owes (REQ: check-proven) in one step: the files this turn's fix changed are put back as git's
  // last commit has them (the state the user complained about), the check runs and should FAIL; the fixed files come
  // back (always, even when the run errors) and it runs again and should PASS. Lesson (efficiency trials): agents built
  // this by hand in 4 to 12 steps: copies in .cache/proof, git show redirects, broken samples.
  if (cmd === 'prove') {
    const a = process.argv.slice(3), check = String(a.find((v, i) => !v.startsWith('--') && a[i - 1] !== '--edge') || '').trim();
    const edge = (() => { const i = a.indexOf('--edge'); return i >= 0 ? String(a[i + 1] || '').trim() : ''; })();
    if (!check) { console.log('usage: node tools/hooks/hooks.mjs prove "<the command that runs the new check or test>" [--edge "<an edge case from this project\'s own words that it passes>"]'); process.exit(2); }
    const git = (...g) => spawnSync('git', g, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    // the fix: tracked files changed since the last commit, apart from the check itself (files the command names, test
    // and check files) and the project's records
    const named = new Set(wordsOf(check).map(w => rel(w.replace(/^["']|["']$/g, ''))));
    const fixed = (git('diff', '--name-only', 'HEAD').stdout || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean)
      .filter(p => !named.has(p) && !TEST_FILE.test(p) && !CHECK_FILE.test(p) && !/^(docs\/|tools\/hooks\/|\.cache\/|memory\/)|(^|\/)(AGENTS|CLAUDE|README|SKILL)\.md$/.test(p) && exists(p));
    if (!fixed.length) { console.log('nothing to put back: this turn changed no tracked file the check governs (a new file, or a problem not in the project). Prove it on a sample of the problem instead: write one to .cache/, run the check on it (it fails), and on the real files (it passes).'); process.exit(2); }
    // (a passing run may say "0 FAIL" or name a test "fails on zero": only a failure count above 0, a line that starts
    // with FAIL or "not ok", or a RESULT: FAIL fails it. Lesson (trial v46): a passing run's "0 FAIL" took 3 prove runs)
    const run = () => { const r = spawnSync(check, { shell: true, cwd: ROOT, encoding: 'utf8', timeout: 600000, maxBuffer: 64 * 1024 * 1024 }); const out = `${r.stdout || ''}${r.stderr || ''}`; return { out, ok: r.status === 0 && !/\b[1-9]\d* (tests? )?(FAIL(ED|S|URES?|ING)?)\b|^\s*(FAIL(ED)?|not ok)\b|\bRESULT:\s*FAIL\b|✖/im.test(out) }; };
    const tail = s => s.trim().split(/\r?\n/).slice(-6).map(l => `  ${l.slice(0, 200)}`).join('\n');
    // (each file goes back with its own modification time too: the put-back is no change. Lesson (trial): the end check
    // took the put-back for code changed after the tests had passed, and asked for them again)
    const keep = new Map(fixed.map(p => [p, [fs.readFileSync(abs(p)), fs.statSync(abs(p))]]));
    let before;
    try {
      for (const p of fixed) { const old = spawnSync('git', ['show', `HEAD:${p}`], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 }); if (old.status === 0) fs.writeFileSync(absw(p), old.stdout); }
      before = run();
    } finally { for (const [p, [b, st]] of keep) { fs.writeFileSync(absw(p), b); try { fs.utimesSync(absw(p), st.atime, st.mtime); } catch { } } }
    const after = run();
    const list = fixed.slice(0, 4).join(', ') + (fixed.length > 4 ? ` +${fixed.length - 4} more` : '');
    console.log(`BEFORE THE FIX (git HEAD version of ${list}): ${before.ok ? 'PASS' : 'FAIL'}\n${tail(before.out)}`);
    console.log(`AFTER THE FIX: ${after.ok ? 'PASS' : 'FAIL'}\n${tail(after.out)}`);
    // (when the fix is the check itself, putting back the other files proves nothing: the check's old version is what
    // missed it. Lesson (trial v38): a fixed letter check got NOT PROVEN, because a wording file was put back instead)
    const own = (git('diff', '--name-only', 'HEAD').stdout || '').split(/\r?\n/).map(s => s.trim()).filter(p => p && (named.has(p) || CHECK_FILE.test(p)) && exists(p));
    if (before.ok && own.length) { console.log(`NOT THIS WAY: the fix changed the check itself (${own.slice(0, 3).join(', ')}), so putting back the other files proves nothing. Prove it on a sample: save the output the user complained about in .cache/, run the check's old version (git show HEAD:${own[0]}) and the new one on it: the old passes it, the new fails it.`); process.exit(2); }
    if (before.ok) { console.log('NOT PROVEN: the check passes on the state before the fix, so it would not have caught the problem. Make it test what went wrong.'); process.exit(1); }
    if (!after.ok) { console.log('NOT PROVEN: the check fails on the fixed files. Fix the code or the check.'); process.exit(1); }
    const proven = `Proven: fails on the version before the fix (git HEAD: ${list}); passes on all ${fixed.length} fixed file(s) and the files it covers, ${edge ? `and an edge case: ${edge}` : 'and an edge case: <one from this project\'s own words>'}`;
    if (edge) { fs.mkdirSync(path.dirname(absw(NOTES_FILE)), { recursive: true }); fs.appendFileSync(absw(NOTES_FILE), `${proven}\n`); console.log(`PROVEN. Written to ${NOTES_FILE}: ${proven}`); }
    else console.log(`PROVEN on the earlier state. Add the edge case and write this line to ${NOTES_FILE}: ${proven}`);
    process.exit(0);
  }
}
