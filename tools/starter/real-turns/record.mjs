#!/usr/bin/env node
// Starter-only. Records one real hook call from a session transcript as a fixture the real-turn suite replays
// (docs/plans/2026-11-13-real-turn-suite.md, Task 1).
//   node tools/starter/real-turns/record.mjs <transcript.jsonl> <behavior> --at <timestamp> [--out <dir>]
//   node tools/starter/real-turns/record.mjs --self-test
// The fixture: the hook event, its JSON input, the transcript rows it reads and the output the user saw (the
// transcript's hook attachment at that time), all scrubbed.
// Scrubbing keeps the shape that broke before (quotes, backslashes, punctuation, emoji, line breaks, length) and drops
// private words: a word the engine's own published sources use is kept (the hooks match on those words, and they are
// public); every other run of letters or digits becomes a same-length placeholder of the same kind (x/X for ASCII
// letters, ñ/Ñ for other letters, 0 for digits). Names never appear in the engine's sources (rule 14), so they go.
// Lesson (the user, 2026-11-13): a break on an Issue line that quotes something passed every test, because every test
// used plain sample text; real shapes were never replayed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readRows } from '../../hooks/jsonl.mjs';

const STARTER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const WORD = /[\p{L}\p{N}]+/gu;

// The public vocabulary: the engine's own markers and shell command names, nothing else. Never a name: the values in
// docs/names.json and the words of the project folders on this machine are always scrubbed. Ordinary words are
// scrubbed too, even the routing triggers: taken together and in order, with lengths kept, they sketch what a private
// project is about, and the starter is published (oversight's privacy call, 2026-12-08; a first recording kept a
// project's domain words). Where a hook needs a trigger word to fire, the fixture gets a synthetic sentence in that
// slot instead, and is marked "synthetic trigger" (synthesize()).
const MARKERS = 'issue runbook fixed when learned rule lesson one off check skill engine none still open missing not done yet question for you finished root cause acknowledged caught blocked paused waits wait promise your log add note from now on always never remember'.split(' ');
export function engineVocab(root = STARTER, extraNames = []) {
  const words = new Set(MARKERS), add = t => { for (const w of String(t).match(WORD) || []) words.add(w.toLowerCase()); };
  // (shell words the guard matches; not the hooks' code words, which kept a project's own words, such as what it tracks)
  add('cd cat echo printf python python3 node npm npx git sed awk perl tee rm mv cp mkdir touch chmod EOF bash sh hooks mjs tools');
  // (file extensions are structure, not words: the guard tells a code file by its extension; a scrubbed ".ts" made none)
  add('js mjs cjs ts tsx jsx py sh ps1 json md txt html css yml yaml toml');
  const names = [...extraNames]; try { names.push(...Object.values(JSON.parse(fs.readFileSync(path.join(root, 'docs/names.json'), 'utf8')))); } catch { }
  for (const d of ['/data/projects', path.join(process.env.HOME || '', '.claude/projects')]) { try { names.push(...fs.readdirSync(d)); } catch { } }
  for (const n of names) for (const w of String(n).match(WORD) || []) words.delete(w.toLowerCase());
  return words;
}

const shape = w => [...w].map(ch => /\p{N}/u.test(ch) ? '0' : /[A-Za-z]/.test(ch) ? (ch === ch.toUpperCase() ? 'X' : 'x') : (ch === ch.toUpperCase() && ch !== ch.toLowerCase() ? 'Ñ' : 'ñ')).join('');
// (a character outside the basic plane, such as a letter from another script written as a pair, keeps its length too)
const keepLen = (w, s) => [...w].map((ch, i) => ch.length === 2 ? s[i] + s[i] : s[i]).join('');
// A synthetic sentence in one slot of a fixture (a dotted path into it, such as "input.prompt"), for a hook that needs
// a trigger word the scrubber removed; the fixture says so, so nobody takes the sentence for the user's.
export function synthesize(fx, slot, sentence) {
  const keys = slot.split('.'), last = keys.pop(), parent = keys.reduce((o, k) => o?.[k], fx);
  if (!parent || !(last in parent)) throw new Error(`no slot ${slot} in the fixture`);
  parent[last] = sentence; fx.synthetic = [...new Set([...(fx.synthetic || []), slot])]; fx.note = 'synthetic trigger: the named slots hold invented sentences, not the user\'s';
  return fx;
}
export const scrub = (text, vocab) => String(text).replace(WORD, w => vocab.has(w.toLowerCase()) ? w : keepLen(w, shape(w)));

// Every string in a value is scrubbed, except the keys and the fields that carry structure, not words. Ids are the
// owner's own identifiers (message, tool-use and row ids): each becomes a fixed placeholder, the same one wherever it
// recurs, so a tool call still meets its result and a row its parent. Thinking signatures are dropped: no hook reads
// them. (Oversight's spot-check, 2026-12-08: the first fixture kept real message and tool-use ids.)
const STRUCT = new Set(['hook_event_name', 'tool_name', 'session_id', 'subagent_type', 'type', 'role', 'hookEvent', 'hookName', 'timestamp', 'name', 'stop_reason', 'userType', 'entrypoint', 'version', 'model']);
const IDS = new Set(['id', 'uuid', 'parentUuid', 'tool_use_id', 'toolUseID', 'requestId', 'message_id']), DROP = new Set(['signature', 'requestId']);
const idOf = (ids, v) => { if (!ids.has(v)) { const n = String(ids.size + 1).padStart(4, '0'), pre = /^(toolu|msg|req)_/.exec(v)?.[1]; ids.set(v, pre ? `${pre}_fx${n}` : `00000000-0000-0000-0000-00000000${n}`); } return ids.get(v); };
export const scrubValue = (v, vocab, key = '', ids = new Map()) => typeof v === 'string' ? (IDS.has(key) ? idOf(ids, v) : STRUCT.has(key) ? v : scrub(v, vocab))
  : Array.isArray(v) ? v.map(x => scrubValue(x, vocab, key, ids))
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !DROP.has(k)).map(([k, x]) => [k, scrubValue(x, vocab, k, ids)])) : v;
// What survives that looks like an identifier: a run of 6+ letters, digits or _ with both cases, not a placeholder,
// not a kept word, outside the structure fields. A fixture with any is not written. (Oversight, 2026-12-08)
export function leftovers(v, vocab, key = '', out = []) {
  if (typeof v === 'string') { if (!STRUCT.has(key) && !IDS.has(key)) for (const w of v.match(/[A-Za-z0-9_]{6,}/g) || []) if (/[a-z]/.test(w) && /[A-Z]/.test(w) && !/^[Xx0_]+$/.test(w) && !vocab.has(w.toLowerCase())) out.push(`${key}: ${w.slice(0, 4)}…`); }
  else if (Array.isArray(v)) v.forEach(x => leftovers(x, vocab, key, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) leftovers(x, vocab, k, out);
  return out;
}

const ROW_KEYS = new Set(['type', 'message', 'attachment', 'timestamp', 'uuid', 'parentUuid', 'isMeta', 'isSidechain']); // (not toolUseResult: the host's copy of a tool's output; the hooks read it in the message)
const EVENTS = { UserPromptSubmit: 'prompt', PreToolUse: 'pretool', PostToolUse: 'posttool', Stop: 'stop' };

export function record(transcript, behavior, at, vocab = engineVocab()) {
  const rows = readRows(transcript); // (line by line: a transcript can be larger than a string can hold)
  const k = rows.findIndex(r => r.type === 'attachment' && /^hook_/.test(r.attachment?.type || '') && String(r.timestamp) >= at);
  if (k < 0) throw new Error(`no hook output at or after ${at}`);
  const a = rows[k].attachment, event = EVENTS[a.hookEvent];
  if (!event) throw new Error(`hook event ${a.hookEvent} is not replayed`);
  const before = rows.slice(0, k), call = a.toolUseID && before.flatMap(r => [].concat(r.message?.content || [])).find(c => c?.type === 'tool_use' && c.id === a.toolUseID);
  const lastPrompt = [...before].reverse().find(r => r.type === 'user' && typeof r.message?.content === 'string')?.message.content || '';
  const input = { session_id: 'real-turn', hook_event_name: a.hookEvent,
    ...(event === 'prompt' ? { prompt: lastPrompt } : {}), ...(call ? { tool_name: call.name, tool_input: call.input } : {}), ...(event === 'stop' ? { stop_hook_active: false } : {}) };
  // (the rows of this turn only, from the last typed prompt: what the hooks read for one turn; at most 400)
  const ids = new Map(), start = before.map((r, i) => [r, i]).filter(([r]) => r.type === 'user' && typeof r.message?.content === 'string').pop()?.[1] ?? 0;
  const keep = before.slice(Math.max(start, before.length - (/^(pretool|posttool)$/.test(event) ? 40 : 400))).map( /* (the guard and the after-tool hook read the call and a little context: 40 rows) */r => scrubValue(Object.fromEntries(Object.entries(r).filter(([key]) => ROW_KEYS.has(key))), vocab, '', ids)); // (only the fields the hooks read: no host bookkeeping or paths; ids as placeholders)
  return { behavior, event, input: scrubValue(input, vocab, '', ids), rows: keep, expected: { kind: a.type, content: scrub(a.content ?? '', vocab) }, recordedAt: rows[k].timestamp };
}

function selfTest() {
  const vocab = new Set(['issue', 'runbook', 'fixed', 'when', 'the', 'totals']);
  const sample = `Issue: the "Zorbex" totals skip \\refunds\\ 🙂 for Ågnes Müller | runbook: debug | fixed when: 42 rows match\n${'Qwyth '.repeat(333)}é`;
  const out = scrub(sample, vocab), fails = [];
  if (out.length !== sample.length) fails.push(`length ${out.length} != ${sample.length}`);
  for (let i = 0; i < sample.length; i++) if (!/[\p{L}\p{N}]/u.test(sample[i]) && !/[\uD800-\uDFFF]/.test(sample[i]) && out[i] !== sample[i]) { fails.push(`character ${i} (${JSON.stringify(sample[i])}) changed`); break; }
  for (const w of ['Zorbex', 'refunds', 'Ågnes', 'Müller', '42', 'Qwyth', 'debug', 'match', 'rows', 'skip']) if (out.includes(w)) fails.push(`private word left: ${w}`);
  for (const w of ['Issue', 'runbook', 'fixed when', 'totals']) if (!out.includes(w)) fails.push(`engine word lost: ${w}`);
  if (!out.includes('🙂') || !out.includes('"Xxxxxx"') || !out.includes('\\xxxxxxx\\') || !/Ñxxxx Xñxxxx/.test(out)) fails.push(`shape lost: ${out.slice(0, 120)}`);
  const v = scrubValue({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: 'Zorbex' }] }, uuid: 'abc-1' }, vocab);
  if (v.type !== 'user' || v.uuid === 'abc-1' || v.message.content[0].text !== 'Xxxxxx') fails.push(`value scrub: ${JSON.stringify(v)}`);
  // (the real vocabulary keeps the hooks' words and drops names: a name given to it is scrubbed even if a trigger uses it)
  const real = engineVocab(STARTER, ['Zorbex Debug']);
  if (!real.has('issue') || !real.has('runbook') || !real.has('python3') || real.has('debug') || real.has('zorbex')) fails.push('vocabulary: keeps the markers and shell words, drops names');
  // (ordinary words, even routing triggers and default upset words, are scrubbed: oversight's privacy call, 2026-12-08)
  for (const w of ['budget', 'roadmap', 'server', 'ugh', 'proofread']) if (real.has(w)) fails.push(`vocabulary keeps an ordinary word: ${w}`);
  // (ids become fixed placeholders, the same wherever they recur; signatures go; a surviving id-like run is caught)
  const idv = scrubValue({ message: { id: 'msg_011ChQRWZvv1HPLt', content: [{ type: 'tool_use', id: 'toolu_013fVhFLbhe5', signature: 'EqQBCkgIBhABGAIqQK' }, { type: 'tool_result', tool_use_id: 'toolu_013fVhFLbhe5' }] }, uuid: '7050c2db-f885-48e3-9323-4832a0b7c99e' }, vocab);
  const ids = JSON.stringify(idv);
  if (/ChQR|fVhF|EqQB|7050c2db/.test(ids) || 'signature' in idv.message.content[0] || idv.message.content[0].id !== idv.message.content[1].tool_use_id || !/toolu_fx/.test(ids)) fails.push(`ids: ${ids}`);
  if (leftovers(idv, vocab).length || !leftovers({ text: 'see cGYkHshQ here' }, vocab).length) fails.push('leftovers: a placeholder passes, a real id-like run is caught');
  const syn = synthesize({ input: { prompt: 'Xxxx xxx' } }, 'input.prompt', 'from now on, always add a total row');
  if (syn.input.prompt !== 'from now on, always add a total row' || !syn.synthetic.includes('input.prompt') || !/synthetic trigger/.test(syn.note)) fails.push('synthesize: the slot and the mark');
  console.log(fails.length ? `RECORD SELF-TEST: FAIL\n${fails.map(f => `  - ${f}`).join('\n')}` : 'RECORD SELF-TEST: PASS');
  return fails.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : ''; };
  if (args[0] === '--self-test') process.exit(selfTest());
  const [transcript, behavior] = args.filter((a, i) => !a.startsWith('--') && !['--at', '--out'].includes(args[i - 1]));
  if (!transcript || !behavior || !opt('--at')) { console.error('usage: record.mjs <transcript.jsonl> <behavior> --at <timestamp> [--out <dir>] | --self-test'); process.exit(2); }
  const fx = record(transcript, behavior, opt('--at')), dir = opt('--out') || path.join(STARTER, 'tools/starter/real-turns/fixtures');
  const left = leftovers(fx, engineVocab()); if (left.length) { console.error(`not written: ${left.length} identifier-like runs survive the scrub, e.g. ${left.slice(0, 3).join('; ')}`); process.exit(1); }
  fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, `${behavior}.json`); fs.writeFileSync(f, JSON.stringify(fx, null, 1) + '\n');
  console.log(`recorded ${behavior}: ${fx.event}, ${fx.rows.length} rows, expected ${fx.expected.kind} -> ${path.relative(STARTER, f)}`);
}
