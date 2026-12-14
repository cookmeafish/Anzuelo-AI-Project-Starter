import './hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import { PROJECT } from './paths.mjs';
import { abs, config, list } from './settings.mjs';
import { STATE } from './state.mjs';
import { syncAll, names } from './sync.mjs';
import { detailsFile } from './cli.mjs';

// syncAll only when a source of the generated files (a runbook, check doc, the menu, requirements.json, a skill) is newer
// than the last sync: a few file times instead of a full sync at every Stop. Returns whether it synced.
// (newer than the last sync and than the turn's start: a source changed by this turn, never one older than the turn.
// With neither known, nothing is synced. Lesson (the release sweep of dd35f04): with no sync record yet, every Stop
// regenerated the files, and the end check counted them as the turn's own changes: five scenarios were held)
export function syncIfStale(cfg = config(), turnAt = 0) {
  const stamp = path.join(STATE, 'synced-at.json'), since = Math.max((() => { try { return fs.statSync(stamp).mtimeMs; } catch { return 0; } })(), Number(turnAt) || 0);
  if (!since) return false;
  const mt = p => { try { return fs.statSync(abs(p)).mtimeMs; } catch { return 0; } };
  const sd = cfg.skillsDir || 'skills';
  const srcs = [...list('docs/playbooks').map(n => `docs/playbooks/${n}`), ...list('docs/checks').map(n => `docs/checks/${n}`), 'docs/MENU.md', 'tools/hooks/requirements.json',
    ...list(sd).map(n => `${sd}/${n}/SKILL.md`)];
  if (since && !srcs.some(p => mt(p) > since)) return false;
  const ok = syncAll(cfg);
  try { fs.mkdirSync(STATE, { recursive: true }); fs.writeFileSync(stamp, JSON.stringify({ at: new Date().toISOString() })); } catch { }
  return ok;
}

// The host, from what its hooks documentation says it sends (checked 2026-10-18; anything else is unknown):
// - Codex (developers.openai.com/codex/hooks): turn-scoped hook input carries "turn_id", a Codex-specific field.
//   Its Stop hook has no non-error form: {"decision":"block","reason"} continues the turn with the reason as a new
//   prompt, and "systemMessage" is surfaced to the user as a warning. Whether the reason is also shown is not documented.
// - Claude Code (code.claude.com/docs/en/hooks): sets CLAUDE_PROJECT_DIR for every hook command. A Stop hook's
//   hookSpecificOutput.additionalContext is non-error feedback that continues the turn (same loop protection), and
//   additionalContext from SessionStart and UserPromptSubmit reaches the agent without appearing as a chat message.
// - Any other host gets the classic forms every hook host understands: plain text, and {"decision":"block","reason"}.
export function hookHost(data = {}, env = process.env) { return data.turn_id ? 'codex' : env.CLAUDE_PROJECT_DIR ? 'claude-code' : 'other'; }

// REQ: stop-form, under v2. A held turn reaches the agent in the least visible form the host has: Claude Code's
// non-error Stop feedback (hookSpecificOutput.additionalContext: the turn continues, no hook error is shown, the same loop
// protection as a block), with no line of its own for the user (2026-11-07: the answer goes out once). Codex and unknown
// hosts get the classic block. "stopStyle" ("feedback" or "block") in config.json forces either. Lesson (the user): the
// classic block showed as a "Stop hook blocking error", which the user asked not to see. Oversight 2026-11-10, checked
// against the Claude Code hooks documentation that day.
// The text itself is short and plain, since the host shows it to the user ("Stop hook feedback") and has no way to hide
// it: a heading line and at most 3 short items, the full steps and instructions in tools/hooks/state/stop-details.md
// ("hooks.mjs why" prints them), as the old engine kept them. A Stop that passes clears that file. Lesson (the user,
// 2026-11-10, many times): the block of instructions there read as noise; Claude Code cannot hide it (checked that day).
export function v2StopForm(out, cfg = config(), host = 'other', state = STATE, sid = '') {
  const details = path.join(state, detailsFile(sid));
  if (!out || out.decision !== 'block') { try { fs.rmSync(details, { force: true }); } catch { } return out; }
  try { fs.mkdirSync(state, { recursive: true }); fs.writeFileSync(details, `# What is left before this is done\n\n${out.reason}\n`); } catch { }
  // (and every hold's full list kept, one line each, the newest 500: the details file holds only the last, and a review of
  // 149 real holds could read the first two items of each. Plan quiet-screen, Task 3)
  try { const h = path.join(state, 'stop-holds.jsonl'); fs.appendFileSync(h, JSON.stringify({ at: new Date().toISOString(), session: String(sid || ''), reason: String(out.reason || '') }) + '\n');
    if (fs.statSync(h).size > 2 << 20) fs.writeFileSync(h, fs.readFileSync(h, 'utf8').trim().split('\n').slice(-500).join('\n') + '\n'); } catch { }
  const where = path.relative(PROJECT, details).split(path.sep).join('/');
  const reason = shortStop(out.reason, where);
  const style = cfg.stopStyle === 'feedback' || cfg.stopStyle === 'block' ? cfg.stopStyle : host === 'claude-code' ? 'feedback' : 'block';
  return style === 'feedback' ? { hookSpecificOutput: { hookEventName: 'Stop', additionalContext: reason } } : { decision: 'block', reason };
}
// The short form: one plain line per open item, cut at its first sentence, at most 3 (the rest counted), then where the
// full steps are. The runbook items to verify are one item; the last round says so.
export function shortStop(full, where = 'tools/hooks/state/stop-details.md') {
  const text = String(full || ''), items = [];
  // (the items held, not the ones listed after "Also noted, not held": the user sees what the agent is asked for)
  for (const l of text.split('\n')) { if (/^Also noted, not held\b/.test(l)) break; if (/^- \S/.test(l)) items.push(l.slice(2)); }
  const book = /Check that these items of (\S+) are really done/.exec(text)?.[1];
  if (book) items.push(`check the items of ${book} are really done`);
  // (the item's own words only: "docs/playbooks/x.md item 8: " stays in the details file, for the agent)
  // (the item's first sentence whole, never cut; only a quote, the user's or the answer's own words, is shortened inside
  // its quotes. A check whose first sentence runs long gets shorter wording at its source. Text audit Task 3, 2026-12-09:
  // 92 of 217 shown items ended mid-sentence in "…")
  const plain = s => { let t = s.replace(/^Then, once [^:]+? (?:is|are) written:\s*/i, '').replace(/^Check:\s*/i, '').replace(/^\S+\.md item \d+:\s*/i, '').replace(/\s+/g, ' ').trim();
    // (at most about 40 quoted characters a line, over all its quotes: quoted words are the user's or the answer's, and
    // never shown longer than before. Review of b2689d2: three short quotes showed whole at 119 characters)
    let left = 40; const q = x => { let y = x.length > left ? x.slice(0, Math.max(0, left - 1)).replace(/\s+\S*$/, '') + '…' : x; if (!y.replace('…', '').trim()) y = '…'; left = Math.max(0, left - y.length); return `"${y}"`; };
    // (after a short label ("Still open: ") the quote runs to the line's last quote mark: the user's words may hold quotes)
    const lab = /^([^"]{1,60}?: )"(.*)"([^"]*)$/.exec(t), mask = x => x.replace(/"[^"]*"/g, m => '\0'.repeat(m.length));
    t = lab ? `${lab[1]}${q(lab[2])}${lab[3].replace(/^\.$/, '')}` : t.replace(/"([^"]*)"/g, (_, x) => q(x));
    const end = /^(.{20,}?[.!?])(\s|$)/.exec(mask(t)); if (end) t = t.slice(0, end[1].length).replace(/[.!?]$/, '');
    if (t.length > 110 && t.indexOf(' (') > 30) t = t.slice(0, t.indexOf(' ('));
    // (a safety cap: a first sentence past 130 characters ends at the last word break before it, outside any quote. The
    // check's own wording is the fix; this only keeps a long one off the screen. Review of b2689d2: 179 shown whole)
    if (t.length > 130) { const at = mask(t).lastIndexOf(' ', 127); if (at > 20) t = t.slice(0, at).replace(/[,;:]$/, '') + '…'; }
    return /^(?:[A-Z][a-z]|A )/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t; };
  const n = items.length || 1, last = /This is the last check for this request/.test(text);
  const shown = items.slice(0, items.length > 3 ? 2 : 3).map(s => `- ${plain(s)}`);
  if (items.length > 3) shown.push(`- and ${items.length - 2} more`);
  if (!items.length) shown.push(`- ${plain((text.split('\n')[0] || 'see the details').replace(/\s*\(.*\)\s*:?\s*$|:\s*$/, ''))}`); // (a heading alone: its words without the agent's parenthesis, which ran to 150 characters)
  // (only the plain items: the details file's path is for the agent, which the session context points to `hooks.mjs why`.
  // Text audit, 2026-11-12: agent-only text, paths and commands, showed to the user in 626 rows)
  return `⚓ ${names().STARTER_NAME || 'Project checks'}: ${n} thing${n === 1 ? '' : 's'} left before this is done${last ? ' (last check: say plainly what is not done)' : ''}\n${shown.join('\n')}`;
}
