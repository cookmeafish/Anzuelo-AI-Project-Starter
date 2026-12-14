import './hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import { abs, read, readJSON } from './settings.mjs';
import { STATE, SID, DRY_STATE, envOf } from './state.mjs';
import { userWords as userText } from './near.mjs';
import { WORD_KINDS, wordsRe } from './praise.mjs';
// The trigger log (tools/hooks/state/triggers.jsonl, which git ignores): each message a word hook fired on, and what the
// agent decided at the end of the turn ("yes": upset and fixed, rule saved, praise kept; "no": nothing wrong, didn't
// hold, not lasting). A word that keeps showing up in "no" rows is one to whitelist or trim. Lesson (the user): "analyze
// solely the messages that trigger it and then compare the other ones that triggered it. like a log of those triggers".
const TRIGGERS = 'triggers.jsonl', TRIGGERS_MAX = 500;
const triggerRows = () => read(path.join(STATE, TRIGGERS)).split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
export function logTrigger(kinds, prompt) {
  if (!kinds.length || envOf('BENCH') || DRY_STATE) return;
  const rows = triggerRows();
  rows.push({ at: new Date().toISOString(), kinds, text: userText(prompt).replace(/\s+/g, ' ').slice(0, 500), ...(SID ? { sid: SID } : {}) });
  try { fs.mkdirSync(STATE, { recursive: true }); fs.writeFileSync(path.join(STATE, TRIGGERS), rows.slice(-TRIGGERS_MAX).map(e => JSON.stringify(e)).join('\n') + '\n'); } catch { }
}
// An earlier upset message in this session (or, without a session id, in the last two hours), before this turn: the
// user is upset again, so patching one complaint at a time has failed.
export const upsetBefore = since => triggerRows().some(e => (e.kinds || []).includes('upset') && Date.parse(e.at) < since - 15000
  && (SID ? e.sid === SID : Date.parse(e.at) > since - 2 * 3600_000));
export function decideTrigger(x, decisions) {
  if (!x.since || !Object.keys(decisions).length || envOf('BENCH') || DRY_STATE) return;
  const rows = triggerRows(), r = [...rows].reverse().find(e => Math.abs(Date.parse(e.at) - x.since) < 15000);
  if (!r) return;
  r.decided = { ...(r.decided || {}), ...decisions };
  try { fs.writeFileSync(path.join(STATE, TRIGGERS), rows.map(e => JSON.stringify(e)).join('\n') + '\n'); } catch { }
}
// Whitelist a word for one kind ('add'), or take it off ('remove'). Returns { ok, msg }.
export function ignoreWord(kind, word, mode = 'add') {
  word = String(word || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!WORD_KINDS.includes(kind)) return { ok: false, msg: `kind must be one of ${WORD_KINDS.join(', ')}` };
  if (!word) return { ok: false, msg: 'no word given' };
  const file = abs('tools/hooks/config.json'), raw = readJSON(file, {}), list = [].concat((raw.ignoreWords ||= {})[kind] || []).map(String);
  const there = list.some(w => w.toLowerCase() === word);
  if (mode === 'remove') {
    if (!there) return { ok: false, msg: `"${word}" is not on the ${kind} whitelist` };
    raw.ignoreWords[kind] = list.filter(w => w.toLowerCase() !== word);
  } else {
    if (there) return { ok: false, msg: `"${word}" is already on the ${kind} whitelist` };
    raw.ignoreWords[kind] = [...list, word];
  }
  fs.writeFileSync(file, JSON.stringify(raw, null, 2) + '\n');
  logWordChange(kind, word, mode);
  if (mode === 'remove') return { ok: true, msg: `removed: "${word}" counts as ${kind} again` };
  const fired = triggerRows().filter(e => (e.kinds || []).includes(kind) && wordsRe([word]).test(e.text)).length;
  return { ok: true, msg: `whitelisted: "${word}" no longer counts as ${kind} by itself (capitals and other words still do)${fired ? `; it was in ${fired} logged trigger${fired > 1 ? 's' : ''}` : ''}` };
}
// (each change shows the user a line at the end of the turn: decidedLines)
function logWordChange(kind, word, mode) {
  if (DRY_STATE) return;
  const f = path.join(STATE, 'words-changed.jsonl'), lines = read(f).split('\n').filter(Boolean);
  lines.push(JSON.stringify({ at: new Date().toISOString(), kind, word, mode }));
  try { fs.mkdirSync(STATE, { recursive: true }); fs.writeFileSync(f, lines.slice(-200).join('\n') + '\n'); } catch { }
}
export const wordChangesSince = since => read(path.join(STATE, 'words-changed.jsonl')).split('\n').filter(Boolean)
  .map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(e => e && Date.parse(e.at) >= (since || 0) - 1000);
