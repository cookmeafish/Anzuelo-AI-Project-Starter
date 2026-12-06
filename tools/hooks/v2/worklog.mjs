// Engine v2: the work log per session: the user's asks and the agent's promises, closed on evidence (a later text naming
// it, or `hooks.mjs log done|wait`). User rule, 2026-11-12: nothing asked or promised is dropped.
import fs from 'node:fs';
import path from 'node:path';
import { at, engineSince, ROOT } from './lib.mjs';
import { keys } from './late.mjs';

const file = sid => at(`tools/hooks/state/v2-log.${String(sid || 'x').replace(/[^\w-]/g, '').slice(0, 64)}.json`);
export const loadLog = sid => { try { return (JSON.parse(fs.readFileSync(file(sid), 'utf8')).items || []).filter(i => !HOST_ITEM.test(String(i.text || ''))); } catch { return []; } }, stillOpen = (reason, items) => String(reason || '').split('\n').filter(l => { const m = /^- Still open: "(.+?)"\./.exec(l); return !m || !items.some(i => i.text === m[1] && i.status !== 'open'); }).join('\n'); // (a saved list read again (hooks.mjs why) without the items closed since: they showed as open after log done)
const saveLog = (sid, items) => { if (!sid || process.env.V2_NO_STATE || process.env.STARTER_BENCH) return;
  try { fs.mkdirSync(path.dirname(file(sid)), { recursive: true }); fs.writeFileSync(file(sid), JSON.stringify({ items: items.slice(-100) })); } catch { } };
// (thanks, a yes, "go on": no ask. Nor a message from another session, a helper or the host: not the user's)
const CHAT = /^\s*(?:thanks?(?: you)?|thx|ok(?:ay)?|cool|great|nice|perfect|good|yes|yep|yeah|no|nope|sure|lol|got it|sounds good|go ahead|go on|continue|keep going|gracias|vale|s[ií])\b[\s.!]*$/i;
const NOT_USER = /<(cross-session-message|agent-message|task-notification|system-reminder)\b|^\s*(Another Claude session sent a message|This session is being continued|Stop hook feedback|\[SYSTEM NOTIFICATION|Your (claude\.ai )?usage limit has (reset|been reached)|\[(Usage limit reached|Earlier usage-limit notes))/i, HOST_ITEM =/^\s*(Your (claude\.ai )?usage limit has (reset|been reached)|Continue the task you were working on when the limit was reached|\[(Request interrupted by user|Usage limit reached|Earlier usage-limit notes))/i; // (the host's own notes, a usage limit reset or reached, an interruption, are not the user's asks: they were listed as open; items logged before this filter drop out when read, with no hand edits. Oversight, 2026-11-15)
const textOf = c => Array.isArray(c) ? c.filter(b => b?.type === 'text').map(b => b.text).join('\n') : String(c || '');
// The asks in a typed message: each line or sentence with key words (a list item, a question, an order); at most 6.
export function asksIn(msg) {
  const t = textOf(msg).replace(/<pasted_content\b[^>]*>[\s\S]*?<\/pasted_content(?:\s[^>]*)?>|<pasted_content\b[^>]*\/>/gi, ' ').replace(/\[Image[^\]]*\]|\[Request interrupted by user[^\]]*\]/g, ' ').replace(/^\s*>.*$/gm, ' ').trim(); // ("> " lines are quoted, someone else's words: no asks. Resume item 3) // (the user's own words only, without the host's "[Request interrupted by user]" note: a message that began with a pasted block was never logged, and pasted text became an item's text. Oversight's review, 2026-11-15)
  if (!t || NOT_USER.test(t) || t.startsWith('<') || CHAT.test(t) || t.length > 6000) return [];
  const bits = t.split(/\n+|(?<=[.!?])\s+(?=[A-Z¿¡])/).map(s => s.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(s => s.length > 3 && !CHAT.test(s) && keys(s).length);
  return (bits.length > 6 ? [t.replace(/\s+/g, ' ')] : bits).map(s => s.slice(0, 300));
}
// A later text names the item: half its key words (min 1, 2 from four), in a sentence that is no promise (oversight)
const FUTURE = /\b(?:I'll|I will|will|going to|next|later|after (?:this|that)|then I)\b/i;
const named = (item, text) => { const w = keys(item); if (!w.length) return false; const need = Math.max(w.length >= 4 ? 2 : 1, Math.round(w.length / 2));
  return String(text).split(/(?<=[.!?\n])\s+/).filter(s => !FUTURE.test(s)).some(s => { const k = new Set(keys(s)); return w.filter(x => k.has(x)).length >= need; }); };
const PROMISE = /\b(?:I'll|I will|I'm going to|next,? I'll|then I'll)\s+((?:[^.\n]|\.(?=\w)){8,160})/gi; export const narration = (after, p) => !!after && !/\b(next|later|after (that|this|it|the)|afterwards?|once|when|tomorrow|soon)\b/i.test(p) && [...String(p).matchAll(/`([^`]+)`|([\w./\\-]+\.[a-z][a-z0-9]{0,4})\b/gi)].every(m => after.includes((m[1] || m[2]).toLowerCase().replace(/\\/g, '/'))); // (narration, not a promise: tool calls followed it in the same turn, no word puts it off, and every file it names was touched by them. Seen 2026-11-14 and in this session: "I'll do it now" then the work stayed listed as open at the next prompt) // (a dot inside a word, as in a file name, does not end the promise: "update README.md" kept its file)
// The log brought up to date: new asks, the agent's promises, each open item closed by a later text naming it.
export function update(sid, { msgs = [], texts = [] } = {}) {
  const items = loadLog(sid), have = new Set(items.map(i => i.text));
  const since = engineSince(), add = (text, from, when, status = 'open') => { if (since && String(when || '') < since) return; if (!have.has(text)) { items.push({ text, from, at: when, status }); have.add(text); } }; // (nothing asked or promised before the install is tracked)
  for (const m of msgs) for (const a of asksIn(m.text)) add(a, 'user', m.at || new Date().toISOString());
  // (not in quotes or code; one under a condition ("If it fails, I'll ...") waits on it, never held. Oversight, 2026-11-12)
  for (const x of texts) { const s = String(x.t).replace(/```[\s\S]*?```|"[^"\n]*"|“[^”\n]*”/g, ' ').replace(/`([^`\n]*)`/g, '$1'); // (inline code keeps its words: a promise naming `sed` and `grep` was logged without them, unreadable and unmatchable. Oversight, 2026-11-15)
    for (const p of s.matchAll(PROMISE)) if (!/:\s*$/.test(p[1]) && !narration(x.after, p[0]) &&!/^(?:only|never|always|not|no longer)\b|\b(?:won'?t|never|always|from now on|each time|every time|whenever|going forward)\b/i.test(p[1]) && !items.some(it => it.status !== 'done' && named(it.text.replace(/ \(your promise\)$/, ''), p[1]))) add(`${p[1].trim()} (your promise)`, 'promise', x.at, /\b(if|when|once|unless|after|should)\b[^.!?\n]*$/i.test(s.slice(0, p.index).split(/[.!?\n]/).pop() || '') || /\b(as soon as|once|when|if|unless|until|after (?!(that|this|it)\b))/i.test(p[1]) ? 'wait' : 'open'); } // (a way of working, "I'll only ask before ...", "I'll ... and won't ...", is no task: never logged. Oversight's replay, 2026-11-15: two such lines were held as open promises) (a promise that restates an item still open or waiting attaches to it; one waiting by its own words ("as soon as it's pushed") waits. Oversight's session, 2026-11-14)
  for (const it of items) if (it.status === 'open' && texts.some(x => x.at > it.at && named(it.text.replace(/ \(your promise\)$/, ''), x.t))) it.status = 'done';
  saveLog(sid, items);
  return items.filter(i => i.status === 'open');
}
// `hooks.mjs log add|done|wait "<item>"`: the agent adds an item, or closes or parks the open one its words name.
export function logCommand(sid, verb, text) { // (forgiving: the item's text without its " (your promise)" tag, a prefix of it, or half its words, never the "will" filter, which is for answers. Oversight, 2026-11-12: its own exact text found no match)
  const base = i => i.text.replace(/ \(your promise\)$/, '').replace(/\s+/g, ' ').toLowerCase(), t = String(text).replace(/ \(your promise\)$/, '').replace(/\s+/g, ' ').trim().toLowerCase(); // (spacing never blocks a match: items logged with doubled spaces could not be closed)
  const most = i => { const k = keys(t), w = new Set(keys(base(i))); return k.length >= 2 && k.filter(x => w.has(x)).length >= Math.ceil(k.length * 0.7); }; // (a phrase from anywhere in the item, or most of the given words: a long ask closed only by its opening words held a turn. Oversight's session, 2026-11-14)
  const items = loadLog(sid), live = i => i.status === 'open' || (verb === 'done' && i.status === 'wait'), exact = items.filter(i => live(i) && base(i) === t), sub = t.length >= 12 ? items.filter(i => live(i) && base(i).includes(t)) : [], hits = exact.length ? exact : sub.length ? sub : items.filter(i => live(i) && most(i)), hit = hits.length === 1 ? hits[0] : null; if (verb !== 'add' && hits.length > 1) return `log: "${text}" matches ${hits.length} items, closed none; name one:\n${hits.map(i => `- ${i.text.slice(0, 120)}`).join('\n')}`; // (a phrase found in one item closes it; word overlap only when no phrase matches, and then most of the words. Oversight, 2026-11-15: a phrase unique to one item was listed as ambiguous beside one that shared a word)
  if (verb === 'add') items.push({ text: String(text).slice(0, 300), from: 'agent', at: new Date().toISOString(), status: 'open' });
  else if (hit && /^(done|wait)$/.test(verb)) { hit.status = verb === 'done' ? 'done' : 'wait'; if (verb === 'done') hit.byHand = new Date().toISOString(); } // (a close by hand is marked: a bulk close after a hold is confirmed by the answer, not taken on trust. Plan quiet-screen, Task 3b)
  else return `log: no open item matches "${text}"`;
  saveLog(sid, items); return `log: ${verb} "${(verb === 'add' ? text : hit.text).slice(0, 80)}"`;
}
// 3+ items closed by hand since the hold (`since`): those the answer does not name are listed once; an upset turn's ask among them (at >= upsetAt) reopens, partly done. Plan quiet-screen, Task 3b: after a hold of 14, all were closed at once, an upset ask among them only partly done
export function bulkCheck(sid, since, answer, upsetAt = null) { const items = loadLog(sid), bulk = items.filter(i => i.byHand && i.byHand > since && i.status === 'done'), left = bulk.length < 3 ? [] : bulk.filter(i => !named(i.text.replace(/ \(your promise\)$/, ''), String(answer || ''))); for (const i of left) if (upsetAt && i.from === 'user' && i.at >= upsetAt) { i.status = 'open'; i.partly = true; } if (left.some(i => i.partly)) saveLog(sid, items); return left.length ? [`${bulk.length} items were closed with "log done" right after the hold; the answer does not account for ${left.length}: for each, say done (what proves it), partly done (what is left) or declined (why): ${left.map(i => `"${i.text.slice(0, 80)}"${i.partly ? ' (reopened: partly done)' : ''}`).join('; ')}.`] : []; }
// What the user typed in transcript rows: the request, queued messages and ones typed mid-turn (text parts of a message
// with a picture too, never "[object Object]"), each with its time.
export const typedMsgs = rows => rows.flatMap(r => { const c = r.message?.content, w = textOf(c);
  if (r.type === 'attachment' && r.attachment?.type === 'queued_command') return [{ text: textOf(r.attachment.prompt), at: r.timestamp || '' }];
  if (r.type !== 'user' || r.isMeta || r.isCompactSummary) return [];
  const m = /The user sent a new message while you were working:\s*([\s\S]*?)(?:\n\s*This is how Claude Code surfaces|$)/.exec(w);
  return m ? [{ text: m[1], at: r.timestamp || '' }] : Array.isArray(c) && c.some(b => b?.type === 'tool_result') ? [] : [{ text: w, at: r.timestamp || '' }]; });
// The agent's texts in transcript rows, each with its time, for closing items and finding promises.
export const agentTexts = rows => { const out = []; let pend = []; for (const r of rows) { const c = r.message?.content; if (r.type === 'user' && !(Array.isArray(c) && c.some(b => b?.type === 'tool_result'))) pend = []; else if (r.type === 'assistant' && Array.isArray(c)) for (const b of c) if (b?.type === 'tool_use') pend.forEach(x => { x.after = (x.after || '') + JSON.stringify(b.input || {}).toLowerCase().replace(/\\\\/g, '/') + '\n'; }); else if (b?.type === 'text' && b.text.trim()) { const x = { t: b.text, at: r.timestamp || '' }; out.push(x); pend.push(x); } } return out; }; // (each text carries `after`: the inputs of the tool calls that followed it before the next user message, so a promise the same turn then carried out is known as narration. Plan quiet-screen, Task 4)
// The project's queue: the open boxes of the "## Queue" sections in its status file (the starter's own in the starter),
// not one marked as waiting on the user. Keep-working: a turn that ticked a queue box is told the next one, so the work
// goes on without the user asking. The user, 2026-11-12: "the user shouldn't have to slow down for the agent"
export const QUEUE_FILES = ['docs/STATUS.md', 'tools/starter/STATUS.md'];
export function queueOpen(read) { // (the starter's own queue only in the starter: in a project the engine copy's tools/starter/STATUS.md is the starter's work, and two projects were shown it as theirs, 2026-11-24)
  return QUEUE_FILES.filter(f => f !== 'tools/starter/STATUS.md' || fs.existsSync(path.join(ROOT, '.starter-dev'))).flatMap(f => (String(read(f) || '').split(/^## /m).filter(s => /^Queue\b/i.test(s)).join('\n').match(/^- \[ \] .+$/gm) || [])
    .map(l => l.replace(/^- \[ \] /, '').trim()).filter(l => !/waiting on (you|the user)|waits on the user/i.test(l)).map(text => ({ text, file: f })));
}
export const tickedQueue = calls => calls.some(c => /^(Edit|MultiEdit)$/.test(c.name) && /(^|[\\/])STATUS\.md$/.test(String(c.input?.file_path || ''))
  && /- \[ \]/.test(JSON.stringify(c.input?.old_string ?? c.input?.edits ?? '')) && /- \[x\]/i.test(JSON.stringify(c.input?.new_string ?? c.input?.edits ?? '')));
export const openLines = (open, n = 5) => open.slice(0, n).map(i => `- ${i.text}${i.from === 'user' && i.at ? ` (${String(i.at).slice(11, 16)})` : ''}`).join('\n');
