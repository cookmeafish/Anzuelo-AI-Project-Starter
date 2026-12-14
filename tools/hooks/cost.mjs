import './hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { readJSON } from './settings.mjs';
import { STATE, setSession, stateFile, textOf } from './state.mjs';
import { promptOf, relayedTurn } from './transcript.mjs';

// The session whose prompt hook recorded the newest request, when that is newer than a manual "begin" ('' if none).
export function hookedSession() {
  const mt = f => { try { return fs.statSync(path.join(STATE, f)).mtimeMs; } catch { return 0; } };
  let names = []; try { names = fs.readdirSync(STATE); } catch { }
  const best = names.map(f => /^turn\.([A-Za-z0-9_-]+)\.json$/.exec(f)).filter(Boolean)
    .map(m => ({ sid: m[1], at: mt(m[0]) })).sort((a, b) => b.at - a.at)[0];
  // (a day-old record is another session's past turn, not this one)
  return best && best.at > mt('turn.json') && Date.now() - best.at < 24 * 3600_000 ? best.sid : '';
}

// node tools/hooks/hooks.mjs cost [--last N] [--session <id>] [--transcript <file>]
// What each recent request cost: wall time, tool calls, tokens (fresh input, cache read, cache write, output) and the
// helper agents' tokens. Read from the session's transcript and its helpers' transcripts, line by line (a transcript can
// be larger than one string). Lesson, field report: the user asked how many tokens and how long a job took, and the
// agent had to parse the transcript by hand.
export function eachLine(file, fn) {
  let fd; try { fd = fs.openSync(file, 'r'); } catch { return; }
  const buf = Buffer.alloc(8 << 20); let rest = '', n;
  try {
    while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      const lines = (rest + buf.toString('utf8', 0, n)).split('\n'); rest = lines.pop();
      for (const l of lines) fn(l);
    }
    if (rest) fn(rest);
  } finally { fs.closeSync(fd); }
}
export function costOf(transcript, last = 5) {
  const reqs = [], seen = new Set();
  const add = (r, u) => { for (const k of ['in', 'read', 'write', 'out']) r[k] += u[k]; };
  const usage = m => ({ in: m.usage.input_tokens || 0, read: m.usage.cache_read_input_tokens || 0, write: m.usage.cache_creation_input_tokens || 0, out: m.usage.output_tokens || 0 });
  eachLine(transcript, l => {
    if (!/"type":"(user|assistant)"/.test(l)) return;
    let r; try { r = JSON.parse(l); } catch { return; }
    // (a compaction summary continues the request it summarizes)
    if (r.isSidechain || r.isCompactSummary) return;
    const at = Date.parse(r.timestamp || '') || 0;
    const p = promptOf(r);
    const relay = p === null && relayedTurn(r) ? `relayed from ${(/from-name="([^"]*)"/.exec(textOf(r.message?.content)) || [, 'another session'])[1]}` : null;
    if (p !== null || relay) { reqs.push({ at, end: at, prompt: (p ?? relay).replace(/\s+/g, ' ').trim(), tools: 0, in: 0, read: 0, write: 0, out: 0, helpers: 0, helperTokens: 0, helperRead: 0 }); return; }
    const cur = reqs[reqs.length - 1]; if (!cur) return;
    if (at) cur.end = Math.max(cur.end, at);
    const m = r.message;
    if (r.type !== 'assistant' || !m) return;
    if (Array.isArray(m.content)) cur.tools += m.content.filter(c => c.type === 'tool_use').length;
    // a streamed message repeats its usage on each of its rows: counted once per message id
    if (m.usage && !(m.id && seen.has(m.id))) { if (m.id) seen.add(m.id); add(cur, usage(m)); }
  });
  // helper agents: one transcript each beside the session's, counted in the request they started in
  const dir = path.join(transcript.replace(/\.jsonl$/, ''), 'subagents');
  let files = []; try { files = fs.readdirSync(dir).filter(f => f.endsWith('.jsonl')); } catch { }
  for (const f of files) {
    let start = 0, tokens = 0, read = 0, end = 0; const ids = new Set();
    eachLine(path.join(dir, f), l => {
      if (!/"usage"/.test(l)) return;
      let r; try { r = JSON.parse(l); } catch { return; }
      const at = Date.parse(r.timestamp || '') || 0; if (at && !start) start = at; if (at) end = Math.max(end, at);
      const m = r.message; if (!m?.usage || (m.id && ids.has(m.id))) return; if (m.id) ids.add(m.id);
      // (cache reads apart: each call re-reads the helper's whole context, so their sum is no measure of its work.
      // Lesson, a field report: one helper that reported 186k tokens showed as 7.8M)
      const u = usage(m); tokens += u.in + u.write + u.out; read += u.read;
    });
    const owner = [...reqs].reverse().find(q => q.at <= start);
    if (owner) { owner.helpers++; owner.helperTokens += tokens; owner.helperRead += read; owner.end = Math.max(owner.end, end); }
  }
  return reqs.slice(-last);
}
export function cmdCost() {
  const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] || '' : ''; };
  const last = Math.max(1, +arg('--last') || 5);
  let tp = arg('--transcript');
  if (!tp) {
    const sid = String(arg('--session') || process.env.CLAUDE_CODE_SESSION_ID || hookedSession()).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
    if (sid) { setSession({ sid }); const root = path.join(os.homedir(), '.claude', 'projects'); try { for (const d of fs.readdirSync(root)) { const f = path.join(root, d, `${sid}.jsonl`); if (fs.existsSync(f)) { tp = f; break; } } } catch { } }
    if (!tp) tp = readJSON(stateFile('turn.json'), {}).transcript || '';
  }
  if (!tp || !fs.existsSync(tp)) { console.log('cost: no transcript found. Pass --session <id> or --transcript <file>.'); process.exit(1); }
  const k = n => n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n);
  const rows = costOf(tp, last);
  if (!rows.length) { console.log('cost: no requests in this transcript.'); process.exit(0); }
  console.log('| Started | Minutes | Tool calls | Fresh in | Cache read | Cache write | Out | Helpers (new tokens, cache read) | Request |\n|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) console.log(`| ${new Date(r.at).toISOString().slice(0, 16).replace('T', ' ')} | ${((r.end - r.at) / 60000).toFixed(1)} | ${r.tools} | ${k(r.in)} | ${k(r.read)} | ${k(r.write)} | ${k(r.out)} | ${r.helpers ? `${r.helpers} (${k(r.helperTokens)}, ${k(r.helperRead)} read)` : '0'} | ${r.prompt.slice(0, 60).replace(/\|/g, '/')} |`);
  process.exit(0);
}
