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

const STARTER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const WORD = /[\p{L}\p{N}]+/gu;

// The public vocabulary: only the words the hooks match on: the default settings (upset, rule and routing words), the
// runbooks' and skills' trigger lines, and the engine's own markers. Never a name: the values in docs/names.json and
// the words of the project folders on this machine are always scrubbed (comments' ordinary words let project text
// through: a first recording kept a project's feature and file words).
const MARKERS = 'issue runbook fixed when learned rule lesson one off check skill engine none still open missing not done yet question for you finished root cause acknowledged caught blocked paused waits wait promise your log add note from now on always never remember'.split(' ');
export function engineVocab(root = STARTER, extraNames = []) {
  const words = new Set(MARKERS), add = t => { for (const w of String(t).match(WORD) || []) words.add(w.toLowerCase()); };
  try { add(JSON.stringify(JSON.parse(fs.readFileSync(path.join(root, 'tools/hooks/defaults.json'), 'utf8')))); } catch { }
  // (shell words the guard matches; not the hooks' code words, which kept a project's own words, such as what it tracks)
  add('cd cat echo printf python python3 node npm npx git sed awk perl tee rm mv cp mkdir touch chmod EOF bash sh hooks mjs tools');
  for (const dir of ['docs/playbooks', 'skills']) { const base = path.join(root, dir); if (!fs.existsSync(base)) continue;
    for (const e of fs.readdirSync(base)) { const f = dir === 'skills' ? path.join(base, e, 'SKILL.md') : path.join(base, e);
      try { if (/\.md$/.test(f)) add((/^triggers:\s*(.*)$/m.exec(fs.readFileSync(f, 'utf8')) || [])[1] || ''); } catch { } } }
  const names = [...extraNames]; try { names.push(...Object.values(JSON.parse(fs.readFileSync(path.join(root, 'docs/names.json'), 'utf8')))); } catch { }
  for (const d of ['/data/projects', path.join(process.env.HOME || '', '.claude/projects')]) { try { names.push(...fs.readdirSync(d)); } catch { } }
  for (const n of names) for (const w of String(n).match(WORD) || []) words.delete(w.toLowerCase());
  return words;
}

const shape = w => [...w].map(ch => /\p{N}/u.test(ch) ? '0' : /[A-Za-z]/.test(ch) ? (ch === ch.toUpperCase() ? 'X' : 'x') : (ch === ch.toUpperCase() && ch !== ch.toLowerCase() ? 'Ñ' : 'ñ')).join('');
// (a character outside the basic plane, such as a letter from another script written as a pair, keeps its length too)
const keepLen = (w, s) => [...w].map((ch, i) => ch.length === 2 ? s[i] + s[i] : s[i]).join('');
export const scrub = (text, vocab) => String(text).replace(WORD, w => vocab.has(w.toLowerCase()) ? w : keepLen(w, shape(w)));

// Every string in a value is scrubbed, except the keys and the fields that carry structure, not words.
const STRUCT = new Set(['hook_event_name', 'tool_name', 'session_id', 'subagent_type', 'type', 'role', 'hookEvent', 'hookName', 'uuid', 'parentUuid', 'timestamp', 'id', 'tool_use_id', 'toolUseID', 'name', 'stop_reason', 'userType', 'entrypoint', 'version', 'model']);
export const scrubValue = (v, vocab, key = '') => typeof v === 'string' ? (STRUCT.has(key) ? v : scrub(v, vocab))
  : Array.isArray(v) ? v.map(x => scrubValue(x, vocab, key))
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrubValue(x, vocab, k)])) : v;

const EVENTS = { UserPromptSubmit: 'prompt', PreToolUse: 'pretool', PostToolUse: 'posttool', Stop: 'stop' };

export function record(transcript, behavior, at, vocab = engineVocab()) {
  const rows = fs.readFileSync(transcript, 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  const k = rows.findIndex(r => r.type === 'attachment' && /^hook_/.test(r.attachment?.type || '') && String(r.timestamp) >= at);
  if (k < 0) throw new Error(`no hook output at or after ${at}`);
  const a = rows[k].attachment, event = EVENTS[a.hookEvent];
  if (!event) throw new Error(`hook event ${a.hookEvent} is not replayed`);
  const before = rows.slice(0, k), call = a.toolUseID && before.flatMap(r => [].concat(r.message?.content || [])).find(c => c?.type === 'tool_use' && c.id === a.toolUseID);
  const lastPrompt = [...before].reverse().find(r => r.type === 'user' && typeof r.message?.content === 'string')?.message.content || '';
  const input = { session_id: 'real-turn', hook_event_name: a.hookEvent,
    ...(event === 'prompt' ? { prompt: lastPrompt } : {}), ...(call ? { tool_name: call.name, tool_input: call.input } : {}), ...(event === 'stop' ? { stop_hook_active: false } : {}) };
  // (the rows of this turn only, from the last typed prompt: what the hooks read for one turn; at most 400)
  const start = before.map((r, i) => [r, i]).filter(([r]) => r.type === 'user' && typeof r.message?.content === 'string').pop()?.[1] ?? 0;
  const keep = before.slice(Math.max(start, before.length - 400)).map(r => scrubValue(Object.fromEntries(Object.entries(r).filter(([key]) => !/^(cwd|gitBranch|session_?[iI]d|sessionId)$/.test(key))), vocab));
  return { behavior, event, input: scrubValue(input, vocab), rows: keep, expected: { kind: a.type, content: scrub(a.content ?? '', vocab) }, recordedAt: rows[k].timestamp };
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
  if (v.type !== 'user' || v.uuid !== 'abc-1' || v.message.content[0].text !== 'Xxxxxx') fails.push(`value scrub: ${JSON.stringify(v)}`);
  // (the real vocabulary keeps the hooks' words and drops names: a name given to it is scrubbed even if a trigger uses it)
  const real = engineVocab(STARTER, ['Zorbex Debug']);
  if (!real.has('issue') || !real.has('runbook') || real.has('debug') || real.has('zorbex')) fails.push('vocabulary: keeps the markers and drops names');
  console.log(fails.length ? `RECORD SELF-TEST: FAIL\n${fails.map(f => `  - ${f}`).join('\n')}` : 'RECORD SELF-TEST: PASS');
  return fails.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : ''; };
  if (args[0] === '--self-test') process.exit(selfTest());
  const [transcript, behavior] = args.filter((a, i) => !a.startsWith('--') && !['--at', '--out'].includes(args[i - 1]));
  if (!transcript || !behavior || !opt('--at')) { console.error('usage: record.mjs <transcript.jsonl> <behavior> --at <timestamp> [--out <dir>] | --self-test'); process.exit(2); }
  const fx = record(transcript, behavior, opt('--at')), dir = opt('--out') || path.join(STARTER, 'tools/starter/real-turns/fixtures');
  fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, `${behavior}.json`); fs.writeFileSync(f, JSON.stringify(fx, null, 1) + '\n');
  console.log(`recorded ${behavior}: ${fx.event}, ${fx.rows.length} rows, expected ${fx.expected.kind} -> ${path.relative(STARTER, f)}`);
}
