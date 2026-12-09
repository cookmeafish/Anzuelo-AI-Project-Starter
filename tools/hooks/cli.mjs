// The engine's commands for people and agents without hooks (node tools/hooks/hooks.mjs <command>), moved out of
// hooks-main.mjs group by group (plan engine-v2-only, 1c-CLI). cli(cmd, H) runs one and exits; H is hooks-main's own
// namespace, for the names that have not left it yet (1d). Each command keeps its exit and output: v2 selftest "cli:".
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, DEFAULTS, abs, today, config, read } from './settings.mjs';
import { STATE } from './state.mjs';
import { whereWrite } from './paths.mjs';

export const COMMANDS = new Set(['log', 'note', 'waive', 'ignore-word', 'own-checks', 'setting', 'self-allow', 'notices', 'checks', 'why']);

export async function cli(cmd, H) {
  // (the work log, by hand: add an item, or close or park the open one the words name. v2/worklog.mjs)
  if (cmd === 'log') { const [verb, ...w] = process.argv.slice(3), sid = String(process.env.CLAUDE_CODE_SESSION_ID || '').replace(/[^\w-]/g, '');
    if (!/^(add|done|wait)$/.test(verb || '') || !w.join(' ').trim() || !sid) { console.log('usage: node tools/hooks/hooks.mjs log add|done|wait "<item>" (in a session)'); process.exit(1); }
    process.env.ANZUELO_ROOT ||= ROOT; console.log((await import('./v2/worklog.mjs')).logCommand(sid, verb, w.join(' ').trim())); process.exit(0); }
  if (cmd === 'note') { const line = process.argv.slice(3).join(' ').trim(); if (!line) { console.log('usage: node tools/hooks/hooks.mjs note "<line>"'); process.exit(1); } // (a line for the turn's notes (an Issue line, N/A, Learned), appended where the layout keeps them, with one short output line: no shell redirect, no file shown again. Plan quiet-screen, Task 2)
    const f = whereWrite(H.NOTES_FILE); fs.mkdirSync(path.dirname(f), { recursive: true }); const t = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''; fs.appendFileSync(f, `${t && !t.endsWith('\n') ? '\n' : ''}${line.replace(/\r?\n/g, ' ')}\n`); console.log('noted'); process.exit(0); }
  // the guards that deny a tool call and are never a Stop step (a waiver can't lift them)
  const GUARD_TAGS = /^(approval-gate|browser-guard|commit-gate|forbidden-command|git-safety|no-overwrite|outward-gate|protect-originals|publish-gate|setup-gate|write-only-via|no-ai-attribution|headless-no-wakeup)$/;
  // waive a step that truly does not apply, out of the user's answer: the Stop hook reads it from this turn's commands
  // (recorded in the run log too, so "check" sees it for an agent whose tool calls the hooks can't read)
  if (cmd === 'waive') { const [tag, ...why] = process.argv.slice(3); if (!tag || why.join(' ').trim().split(/\s+/).length < 3) { console.log('usage: node tools/hooks/hooks.mjs waive <name> "<the specific reason, a few words>"'); process.exit(2); }
    // A reason that says git has no earlier version is checked against git. Lesson: check-proven was waived with "the
    // template was never committed, so git holds no earlier version", while the last commit had the template.
    const gitClaim = H.gitClaimContradicted(why.join(' '));
    if (gitClaim) { console.log(`not waived: the reason says git has no earlier version, but git has commits (last: ${gitClaim.head})${gitClaim.had.length ? `, including ${gitClaim.had.join(', ')}` : ''}. Check with git log -- <file> and git show HEAD:<file>, then give the true reason (or name the file git never had).`); process.exit(2); }
    // (a guard that denies a tool call is not a Stop step: a waiver can't lift it, so say so instead of "waived". Lesson
    // (a field report): "waive no-overwrite" printed "waived", and the same rm was denied again, then retried)
    if (GUARD_TAGS.test(tag)) { console.log(`not waived: ${tag} is a guard on tool calls, not a step at the end of the answer, so a waiver can't lift it. ${tag === 'no-overwrite' || tag === 'protect-originals' ? 'A delete goes ahead when the user\'s request asks for it ("delete the old drafts") or when the file matches "deleteOk" in tools/hooks/config.json (drafts the user never saw); otherwise write a new version, or ask the user in one line.' : 'Do what its message says, or ask the user in one line.'}`); process.exit(2); }
    { const S = await import('./setup.mjs'), known = S.knownTags(); if (!known.has(tag)) { const near = S.closestTags(tag, known); console.log(`not waived: no check is named "${tag}"${near.length ? `. The closest: ${near.join(', ')}` : ''}. Each held item's name is in the details file (node tools/hooks/hooks.mjs why).`); process.exit(2); } }
    const msg = `waived for this turn: ${tag} (${why.join(' ').trim()})`; H.logRun(`node tools/hooks/hooks.mjs waive ${tag} "${why.join(' ').trim().replace(/"/g, "'")}"`, msg, false); console.log(msg); process.exit(0); }
  // the user's whitelist (REQ: trigger-words): node tools/hooks/hooks.mjs ignore-word <upset|praise|rule> "<word>" [--remove]
  if (cmd === 'ignore-word') {
    const a = process.argv.slice(3), remove = a.includes('--remove'), [kind, ...w] = a.filter(s => s !== '--remove');
    if (!kind || !w.length) { console.log(`usage: node tools/hooks/hooks.mjs ignore-word <${H.WORD_KINDS.join('|')}> "<word or phrase>" [--remove]`); process.exit(2); }
    const r = H.ignoreWord(kind, w.join(' '), remove ? 'remove' : 'add'); console.log(r.msg); process.exit(r.ok ? 0 : 2);
  }
  // the checks the project wrote itself, for an upgrade to turn into "Done when" lines (docs/playbooks/engine.md §3)
  if (cmd === 'own-checks') {
    const own = H.projectChecks();
    console.log(own.length ? `${own.length} check(s) this project wrote in tools/hooks/requirements.json (each becomes a "Done when" line or a test):\n${own.map(r => `- ${r.tag}${r.disabled ? ' (switched off)' : ''}: ${String(r.message || '').replace(/\s+/g, ' ').slice(0, 160)}`).join('\n')}` : 'No checks of the project\'s own in tools/hooks/requirements.json.');
    process.exit(0);
  }
  if (cmd === 'setting') {
    const [key, ...v] = process.argv.slice(3);
    if (!key) { console.log(`usage: node tools/hooks/hooks.mjs setting <key> [<value>] (settings: ${Object.keys(DEFAULTS).join(', ')})`); process.exit(2); }
    const r = H.setting(key, v.length ? v.join(' ') : undefined); console.log(r.msg); process.exit(r.ok ? 0 : 2);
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
    for (const q of H.loadRequirements().reqs.filter(Boolean)) console.log(`${q.tag}: ${String(q.message || q.rule || '').replace(/\s+/g, ' ').slice(0, 140)}`);
    process.exit(0);
  }
  // (each session keeps its own details file: the newest is shown, or the one for a session named: why <session id>)
  if (cmd === 'why') { const want = process.argv[3]; let files = []; try { files = fs.readdirSync(STATE).filter(n => /^stop-details(\.[\w-]+)?\.md$/.test(n)).map(n => ({ n, t: fs.statSync(path.join(STATE, n)).mtimeMs })).sort((a, b) => b.t - a.t); } catch { }
    const pick = want ? files.find(f => f.n === H.detailsFile(want)) : files[0];
    let d = pick ? read(path.join(STATE, pick.n)).trim() : '';
    // (the saved list, without the work-log items closed since, and when it was saved: items closed with log done
    // showed as open. Plan quiet-screen, Task 3)
    if (d) try { const pre = (/^stop-details\.([\w-]+)\.md$/.exec(pick.n) || [])[1] || '', lf = pre && fs.readdirSync(STATE).find(n => n.startsWith(`v2-log.${pre}`)), W = await import('./v2/worklog.mjs');
      const items = lf ? (JSON.parse(read(path.join(STATE, lf)) || '{}').items || []) : [], kept = W.stillOpen(d, items), gone = d.split('\n').length - kept.split('\n').length;
      d = `${kept}\n\n(the list from the last check, ${new Date(pick.t).toISOString().slice(11, 16)} UTC${gone ? `; ${gone} item${gone > 1 ? 's' : ''} closed since left out` : ''})`; } catch { }
    console.log(d || 'nothing pending: the last answer passed every check.'); process.exit(0); }
}
