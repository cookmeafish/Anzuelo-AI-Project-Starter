#!/usr/bin/env node
// Keeps the always-loaded rules small: moves each big "## " section of CLAUDE.md (or the file named) into its own
// docs/rules/<name>.md, read when the work needs it, and leaves its heading and one line saying when to read it.
// Claude Code loads CLAUDE.md (and what it imports) at every session and every helper's start, so each kilobyte there
// is paid again and again (owner, 2026-12-20: 300 KB of project notes took most of a week's usage). The engine's own
// rule sections stay; nothing is rewritten, only moved, word for word; an existing rules file is never overwritten.
// Usage: node tools/rules-split.mjs [file] [--max-kb 0.5] [--apply | --check]   (a dry run unless --apply; --check
// fails when a requirements row's line would leave the loaded part)
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2), apply = args.includes('--apply');
const maxAt = args.indexOf('--max-kb'), maxBytes = (maxAt >= 0 ? Number(args[maxAt + 1]) : 0.5) * 1024;
const fileArg = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--max-kb');
const cwd = process.cwd();
const file = path.resolve(cwd, fileArg || 'CLAUDE.md');
if (!fs.existsSync(file)) { console.log(`rules-split: no ${path.relative(cwd, file) || file}`); process.exit(2); }
const text = fs.readFileSync(file, 'utf8'), eol = text.includes('\r\n') ? '\r\n' : '\n';
// (the engine's own sections, by the start of their heading: the rules every project shares, kept in place)
const ENGINE = ['## How the engine works', '## Step 0', '## Hard rules', '## Enforcement', "## The user's standing preferences"];
const engineHead = h => ENGINE.some(e => h.trim().startsWith(e));
// (sections cut at "## " headings outside code fences; the part before the first heading stays)
const lines = text.split(/\r?\n/), parts = [{ head: null, body: [] }]; let fence = false;
for (const l of lines) {
  if (/^\s*(```|~~~)/.test(l)) fence = !fence;
  if (!fence && /^## /.test(l)) parts.push({ head: l, body: [] }); else parts.at(-1).body.push(l);
}
const bytes = s => Buffer.byteLength(s);
const slug = h => h.replace(/^##\s+/, '').toLowerCase().replace(/<!--.*?-->/g, '').replace(/[`*_()[\]{}:,."'!?/\\]+/g, ' ').trim().replace(/\s+/g, '-').replace(/[^\p{L}\p{N}-]/gu, '').slice(0, 60) || 'section';
const rulesDir = path.join(path.dirname(file), 'docs', 'rules'), taken = new Set();
const target = h => { let s = slug(h), n = 1, f; do { f = `${s}${n > 1 ? `-${n}` : ''}.md`; n++; } while (taken.has(f) || fs.existsSync(path.join(rulesDir, f))); taken.add(f); return f; };
const moves = [];
for (const p of parts) {
  if (!p.head || engineHead(p.head)) continue;
  const size = bytes(p.body.join(eol));
  if (size > maxBytes) moves.push({ p, size, to: target(p.head) });
}
// (the owner's rules stay loaded: a moved section keeps, word for word, each line that states a rule (dated, or NEVER,
// ALWAYS or MUST in capitals) and each line a requirements row points at; only the detail moves. Oversight,
// 2026-12-20: a rule moved out of the loaded file must still reach the agent when it matters)
const reqFile = ['docs/checks/user-requirements.md', '.anzuelo/local/docs/checks/user-requirements.md'].map(f => path.join(path.dirname(file), f)).find(f => fs.existsSync(f));
const rows = (reqFile ? fs.readFileSync(reqFile, 'utf8') : '').split(/\r?\n/).filter(l => /^\|\s*\d+\s*\|/.test(l)).map(l => { const c = l.split('|').map(x => x.trim()); return { n: c[1], cell: c[4] || '' }; });
// (a row's place, unless it is a hard rule's number (the engine's sections never move) or another file: its text, as
// written in the cell, with a "CLAUDE.md:" or "AGENTS.md" prefix and quote marks taken off)
const refOf = r => { const t = r.cell.replace(/`/g, '').replace(/^(CLAUDE|AGENTS)\.md\s*[:,-]?\s*/i, '').replace(/^["“]|["”]$/g, '').trim();
  return !t || /^(rule\s*)?\d+([\s,;/]+(and\s+)?(rule\s*)?\d+)*$/i.test(t) || /^[\w./-]+\.(md|json|mjs|js|txt)\b/.test(t) && !/^(CLAUDE|AGENTS)\.md$/i.test(t) ? null : t.toLowerCase(); };
const refs = rows.map(refOf).filter(Boolean);
const ruleLine = l => /\b20\d\d-\d\d-\d\d\b/.test(l) || /\b(NEVER|ALWAYS|MUST)\b/.test(l) || refs.some(r => l.toLowerCase().includes(r));
const keptOf = p => { let f = false; return p.body.filter(l => { if (/^\s*(```|~~~)/.test(l)) { f = !f; return false; } return !f && l.trim() && ruleLine(l); }); };
const before = bytes(text);
const out = parts.map(p => { const m = moves.find(x => x.p === p);
  if (!m) return [...(p.head ? [p.head] : []), ...p.body].join(eol);
  return [p.head, ...keptOf(p), `Read docs/rules/${m.to} before working on this${keptOf(p).length ? ' (the rules above in full, and their detail)' : ''}.`, ''].join(eol);
}).join(eol);
// (--check: every requirements row that points into this file still finds its line, or the heading it names, loaded)
if (args.includes('--check')) {
  const low = out.toLowerCase(), lost = rows.filter(r => { const t = refOf(r); return t && text.toLowerCase().includes(t) && !low.includes(t); });
  console.log(`rules-split --check: ${rows.length} requirement row(s), ${lost.length} would lose their line: ${lost.map(r => `row ${r.n}`).join(', ') || 'none'}`);
  process.exit(lost.length ? 1 : 0);
}
for (const m of moves) console.log(`${apply ? 'moved' : 'would move'}  ${(m.size / 1024).toFixed(1)} KB  ${m.p.head.trim()}  ->  docs/rules/${m.to}`);
console.log(`rules-split: ${path.basename(file)} ${(before / 1024).toFixed(1)} KB -> ${(bytes(out) / 1024).toFixed(1)} KB, ${moves.length} section(s)${apply ? '' : ' (dry run: add --apply to move them)'}`);
if (!apply || !moves.length) process.exit(0);
fs.mkdirSync(rulesDir, { recursive: true });
for (const m of moves) fs.writeFileSync(path.join(rulesDir, m.to), [`# ${m.p.head.replace(/^##\s+/, '')}`, '', `(Moved from ${path.basename(file)}, where one line points here.)`, ...m.p.body].join(eol).replace(/\s*$/, eol), { flag: 'wx' });
fs.writeFileSync(file, out);
// (a twin AGENTS.md, kept identical to CLAUDE.md by the hooks, gets the same text)
const twin = path.join(path.dirname(file), 'AGENTS.md');
if (path.basename(file) === 'CLAUDE.md' && fs.existsSync(twin) && fs.readFileSync(twin, 'utf8') === text) { fs.writeFileSync(twin, out); console.log('rules-split: AGENTS.md (its twin) updated the same way'); }
