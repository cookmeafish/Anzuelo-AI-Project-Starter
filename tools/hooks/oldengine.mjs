// The old engine's leftovers in a project (plan engine-v2-only 1e-3, data safety). OFF until the owner says yes: with
// RETIRE_OLD_ENGINE false an upgrade removes nothing. When on (one line here, with the 3 files deleted from the starter
// in the same commit): each file below still as some release shipped it is backed up, then removed; a copy the project
// edited is kept and named; the config's "engine": "v1" and "v2shadow" keys go, the rest of the file byte for byte.
// Loaded only by the two upgrade paths (tools/new-project.mjs, tools/starter.mjs), never by a hook.
import fs from 'node:fs';
import path from 'node:path';

export const RETIRE_OLD_ENGINE = false;
export const OLD_ENGINE_FILES = ['tools/hooks/v2/shadow.mjs', 'tools/hooks/trigger-cases.mjs', 'docs/checks/session-checklist.md'];
const lf = t => String(t).replace(/\r\n/g, '\n');

// The top-level members of a JSON object's text, by position: { open, close, list: [{ key, start, end }] } (start: the
// key's opening quote; end: just past the value). Null for anything but one object. Strings are skipped whole, so a
// key named inside a string or a nested object is never taken for a top-level one.
function topMembers(text) {
  let i = 0; const n = text.length, list = [];
  const ws = () => { while (i < n && /\s/.test(text[i])) i++; };
  const str = () => { const s = i++; while (i < n && text[i] !== '"') i += text[i] === '\\' ? 2 : 1; i++; return text.slice(s, i); };
  const value = () => {
    if (text[i] === '"') return str();
    if (text[i] === '{' || text[i] === '[') { let d = 0; do { if (text[i] === '"') { str(); continue; } if ('{['.includes(text[i])) d++; else if ('}]'.includes(text[i])) d--; i++; } while (i < n && d > 0); return; }
    while (i < n && !/[,}\]\s]/.test(text[i])) i++;
  };
  ws(); if (text[i] !== '{') return null; const open = i++;
  for (;;) {
    ws(); if (text[i] === '}' && !list.length) return { open, close: i, list };
    if (text[i] !== '"') return null;
    const start = i, key = JSON.parse(str()); ws(); if (text[i++] !== ':') return null; ws(); value(); list.push({ key, start, end: i }); ws();
    if (text[i] === ',') { i++; continue; }
    return text[i] === '}' ? { open, close: i, list } : null;
  }
}

// The config text without the old engine's keys, every other byte kept (one span cut per key: the member with the comma
// and space after it, or, as the last member, the comma and space before it); null when there is nothing to drop or
// when it can't be cut safely (a byte-order mark is kept; a key given twice, or a result that doesn't parse to exactly
// the old object minus those keys, gives null, and the caller asks for it by hand).
export function withoutOldKeys(text) {
  const bom = text.startsWith('﻿') ? '﻿' : '', body = text.slice(bom.length);
  let j; try { j = JSON.parse(body); } catch { return null; }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
  const drop = [...(j.engine === 'v1' ? ['engine'] : []), ...(Object.hasOwn(j, 'v2shadow') ? ['v2shadow'] : [])];
  if (!drop.length) return null;
  const want = { ...j }; for (const k of drop) delete want[k];
  let out = body;
  for (const k of drop) {
    const t = topMembers(out); if (!t) return null;
    const at = t.list.map((m, x) => [m, x]).filter(([m]) => m.key === k); if (at.length !== 1) return null;
    const [m, x] = at[0], next = t.list[x + 1], prev = t.list[x - 1];
    out = next ? out.slice(0, m.start) + out.slice(next.start) : prev ? out.slice(0, prev.end) + out.slice(m.end) : out.slice(0, t.open + 1) + out.slice(t.close);
  }
  try { return JSON.stringify(JSON.parse(out)) === JSON.stringify(want) ? bom + out : null; } catch { return null; }
}

// Backs up, then removes, in a project folder. shipped(rel) gives every version a release shipped (any line endings).
// Returns { removed, kept, config: 'removed' | 'by-hand' | null, items } where items are the upgrade review's lines
// ("old-engine: ...", no ": " after the tag). Nothing is written when dry or when the switch is off. Each file and the
// config are tried on their own: an error keeps that one, names it, and the rest goes on (no half-done step stops the
// upgrade).
// (keepDir: a second copy in a folder the upgrade never prunes, which the review line names, so the backup outlives the
// newest-3 pruning of .cache/upgrade-backup/; backupDir's copy is the one the upgrade's own rollback restores from)
export function retireOldEngine(dest, backupDir, shipped, { dry = false, on = RETIRE_OLD_ENGINE, files = OLD_ENGINE_FILES, configs = ['tools/hooks/config.json'], root = dest, keepDir = null } = {}) {
  const r = { removed: [], kept: [], config: null, items: [] };
  if (!on) return r;
  const backTo = (rel, d = backupDir) => path.join(d, rel + '.orig'), shown = rel => path.relative(root, backTo(rel, keepDir || backupDir)).split(path.sep).join('/');
  // (a backup already there counts only when it holds these very bytes; for the config, the upgrade's own snapshot of
  // the file from before the upgrade counts too (acceptOther): it is the project's original)
  const put = (b, buf, acceptOther) => { if (fs.existsSync(b)) return acceptOther || fs.readFileSync(b).equals(buf);
    fs.mkdirSync(path.dirname(b), { recursive: true }); fs.writeFileSync(b, buf); return fs.readFileSync(b).equals(buf); };
  const save = (rel, buf, acceptOther = false) => put(backTo(rel), buf, acceptOther) && (!keepDir || put(backTo(rel, keepDir), buf, false));
  for (const rel of files) {
    const at = path.join(dest, rel);
    try {
      if (!fs.existsSync(at)) continue;
      if (!fs.lstatSync(at).isFile()) { r.kept.push(rel); r.items.push(`old-engine: ${rel} is kept, as it is not a plain file; delete it by hand if nothing of yours needs it`); continue; }
      const buf = fs.readFileSync(at), mine = lf(buf.toString('utf8')), versions = shipped(rel);
      if (!versions.length) { r.kept.push(rel); r.items.push(`old-engine: ${rel} is kept, as no shipped version could be read to compare it with; delete it by hand if you never changed it`); continue; }
      if (!Buffer.from(buf.toString('utf8'), 'utf8').equals(buf) || !versions.some(t => lf(t) === mine)) {
        r.kept.push(rel); r.items.push(`old-engine: ${rel} was edited in this project, so it is kept; the engine no longer uses it (delete it when nothing of yours needs it)`); continue;
      }
      if (dry) { r.removed.push(rel); r.items.push(`old-engine: removed the old engine's file ${rel}, backed up in ${shown(rel)}`); continue; }
      // (removed only once its backup reads back byte for byte)
      if (!save(rel, buf)) { r.kept.push(rel); r.items.push(`old-engine: ${rel} is kept, as its backup could not be written; delete it by hand`); continue; }
      fs.rmSync(at, { force: true });
      r.removed.push(rel); r.items.push(`old-engine: removed the old engine's file ${rel}, backed up in ${shown(rel)}`);
    } catch (e) { if (!r.removed.includes(rel) && !r.kept.includes(rel)) { r.kept.push(rel); r.items.push(`old-engine: ${rel} is kept, as it could not be removed safely (${e.code || 'error'}); delete it by hand`); } }
  }
  for (const rel of configs) {
    const at = path.join(dest, rel), byHand = () => { r.config = 'by-hand'; r.items.push(`old-engine: ${rel} still holds the old engine's setting (engine v1 or v2shadow), which nothing reads; remove it by hand`); };
    try {
      if (!fs.existsSync(at) || !fs.lstatSync(at).isFile()) continue;
      const buf = fs.readFileSync(at), text = buf.toString('utf8');
      if (!/"(engine|v2shadow)"/.test(text)) continue;
      let j; try { j = JSON.parse(text.replace(/^﻿/, '')); } catch { byHand(); continue; }
      if (!(j && (j.engine === 'v1' || Object.hasOwn(j, 'v2shadow')))) continue;
      const next = Buffer.from(text, 'utf8').equals(buf) ? withoutOldKeys(text) : null;
      if (next === null) { byHand(); continue; }
      if (!dry) {
        if (!save(rel, buf, true)) { byHand(); continue; }
        const tmp = `${at}.${process.pid}.tmp`; fs.writeFileSync(tmp, next); fs.renameSync(tmp, at); // (whole or not at all)
      }
      r.config = 'removed';
      r.items.push(`old-engine: the old engine option is gone and this project runs the one engine; its setting (engine v1 or v2shadow) is removed from ${rel}, backed up in ${shown(rel)}`);
    } catch (e) { if (r.config !== 'removed') byHand(); }
  }
  return r;
}

// A guard against silent leftovers: each file the last release shipped (its engine list) that this one neither ships
// nor has on disk must be retired on purpose (RETIRED_FILES, OLD_ENGINE_FILES) or listed as kept. Returns the strays.
export const unlistedDrops = (oldList, newList, existsNow, retired) => oldList.filter(f => !newList.includes(f) && !existsNow(f) && !retired.includes(f));
