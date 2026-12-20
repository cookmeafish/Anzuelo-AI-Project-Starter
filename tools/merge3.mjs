// Three-way merges of a project's copy (ours) with a default's change (base -> theirs), used by the upgrade with the
// engine in .anzuelo/engine (tools/starter.mjs). Text goes through git merge-file; a .json file is merged by structure,
// never as text. Lesson (2026-12-20, a scratch upgrade): the text merge's "both added at one spot" union glued two new
// requirements.json entries together without the "}, {" between them, and the project's checks file no longer parsed.
import './hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';

// A three-way merge as text: { ok, text }. Line endings are matched first and the copy's own come back after. Where
// both sides only added lines at one spot (the project's rows and the default's new rows at the end of a table), both
// are kept. Field report, 2026-11-14: a copy saved with CRLF differed on every line and became one whole-file clash,
// and a table both extended was left for the user, so the project ran its old rules from then on.
export function mergeText(ours, base, theirs) {
  const lf = s => String(s).replace(/\r\n/g, '\n'), crlf = /\r\n/.test(ours), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anzuelo-merge-'));
  try {
    const f = n => path.join(dir, n); fs.writeFileSync(f('ours'), lf(ours)); fs.writeFileSync(f('base'), lf(base)); fs.writeFileSync(f('theirs'), lf(theirs));
    const run = (...o) => spawnSync('git', ['merge-file', '-p', ...o, '-L', 'this project', '-L', 'old default', '-L', 'new default', f('ours'), f('base'), f('theirs')], { encoding: 'utf8' });
    let m = run();
    if (m.status !== 0) { const d = run('--diff3').stdout || '', all = (d.match(/^<<<<<<< /gm) || []).length, added = (d.match(/^\|\|\|\|\|\|\| .*\n=======$/gm) || []).length;
      if (all && all === added) { m = run('--union');
        // (a numbered table both extended: the default's rows keep their numbers, a project row with one of them moves to
        // the next free number, so a row cited by number means one row. Oversight, 2026-11-14)
        const num = l => /^\| *(\d+) *\|/.exec(l)?.[1], th = new Set(lf(theirs).split('\n')), taken = new Set(lf(theirs).split('\n').map(num).filter(Boolean));
        let next = Math.max(0, ...(m.stdout || '').split('\n').map(l => +num(l) || 0));
        m.stdout = (m.stdout || '').split('\n').map(l => { const n = num(l); return n && !th.has(l) && taken.has(n) ? l.replace(/^\| *\d+ *\|/, `| ${++next} |`) : l; }).join('\n'); } }
    const text = crlf ? (m.stdout || '').replace(/\n/g, '\r\n') : m.stdout || '';
    return { ok: m.status === 0, text };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

const CONFLICT = Symbol('conflict'), GONE = undefined;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
// (the key that names an entry in an array of objects: the first of these every entry on all three sides has, unique on each)
const ID_KEYS = ['tag', 'id', 'name', 'key'];
const idKey = (...arrs) => ID_KEYS.find(k => arrs.every(a => a.every(e => isObj(e) && typeof e[k] === 'string') && new Set(a.map(e => e[k])).size === a.length));

// The order of a merged keyed array: the side that reordered the entries both kept wins (both reordering differently is
// a conflict, null), and the other side's new entries go in after the entry they follow on their own side. Review,
// 2026-12-20: the default's reordering was lost and its new first entry landed last.
function orderOf(O, B, T) {
  const shared = (a, other) => a.filter(id => other.includes(id) && B.includes(id));
  const oMoved = shared(O, T).join('\0') !== shared(B, T.filter(id => O.includes(id))).join('\0');
  const tMoved = shared(T, O).join('\0') !== shared(B, O.filter(id => T.includes(id))).join('\0');
  if (oMoved && tMoved && shared(O, T).join('\0') !== shared(T, O).join('\0')) return null;
  const [main, other] = tMoved ? [T, O] : [O, T], out = [...main];
  for (let i = 0; i < other.length; i++) {
    const id = other[i]; if (out.includes(id)) continue;
    let at = -1; for (let j = i - 1; j >= 0; j--) { const p = out.indexOf(other[j]); if (p >= 0) { at = p; break; } }
    out.splice(at + 1, 0, id);
  }
  return out;
}

// One value merged three ways; CONFLICT where both sides changed it differently. GONE (undefined) is "not there".
function mergeValue(o, b, t) {
  if (same(o, t)) return o;
  if (same(o, b)) return t;
  if (same(t, b)) return o;
  // (both sides made the same thing anew, differently: never blended. Review, 2026-12-20: two entries both sides added
  // under one tag became one entry with both sides' keys)
  if (b === GONE) return CONFLICT;
  if (isObj(o) && isObj(t) && isObj(b)) {
    const out = [];
    for (const k of [...Object.keys(o), ...Object.keys(t).filter(k => !Object.hasOwn(o, k))]) {
      const v = mergeValue(Object.hasOwn(o, k) ? o[k] : GONE, Object.hasOwn(b, k) ? b[k] : GONE, Object.hasOwn(t, k) ? t[k] : GONE);
      if (v === CONFLICT) return CONFLICT; if (v !== GONE) out.push([k, v]);
    }
    return Object.fromEntries(out); // (own data properties, so a key named "__proto__" stays a key. Review, 2026-12-20)
  }
  if (Array.isArray(o) && Array.isArray(t) && Array.isArray(b)) {
    const k = idKey(o, b, t);
    if (!k) return CONFLICT;
    const by = a => new Map(a.map(e => [e[k], e])), O = by(o), B = by(b), T = by(t);
    const order = orderOf([...O.keys()], [...B.keys()], [...T.keys()]);
    if (!order) return CONFLICT;
    const out = [];
    for (const id of order) {
      const v = mergeValue(O.has(id) ? O.get(id) : GONE, B.has(id) ? B.get(id) : GONE, T.has(id) ? T.get(id) : GONE); if (v === CONFLICT) return CONFLICT; if (v !== GONE) out.push(v);
    }
    return out;
  }
  return CONFLICT;
}

// A three-way merge of JSON text by structure: { ok, text }. Objects merge key by key; arrays of objects merge entry by
// entry by their naming key (tag, id, name or key), both sides' new entries kept. Anything both sides changed
// differently, an array with no naming key, or a side that doesn't parse is a conflict: ok false, text the text
// merge's view of it for the user, and the caller keeps the project's copy. The result is written with the copy's own
// indent, line endings and final newline, and always parses.
export function mergeJSON(ours, base, theirs) {
  const parse = s => { try { return { v: JSON.parse(String(s).replace(/^﻿/, '')) }; } catch { return null; } };
  const o = parse(ours), b = base === '' ? { v: GONE } : parse(base), t = parse(theirs);
  const clash = () => ({ ok: false, text: mergeText(ours, base, theirs).text });
  if (!o || !b || !t) return clash();
  const lfOurs = String(ours).replace(/\r\n/g, '\n'), ind = (/^\{\n([ \t]+)"/.exec(lfOurs.replace(/^﻿/, '')) || /\n([ \t]+)\S/.exec(lfOurs) || [, '  '])[1];
  const write = v => JSON.stringify(v, null, ind) + (/\n$/.test(lfOurs) ? '\n' : '');
  // (the project's copy is merged by structure only when writing it back as JSON gives its own text again: otherwise a
  // number past what JSON keeps exactly, a "1.0", a key written twice or its own layout would change in parts nobody
  // touched. Review, 2026-12-20)
  if (write(o.v) !== lfOurs.replace(/^﻿/, '')) return clash();
  const v = mergeValue(o.v, b.v, t.v);
  if (v === CONFLICT || v === GONE) return clash();
  let text = write(v);
  if (/^﻿/.test(ours)) text = '﻿' + text;
  if (/\r\n/.test(ours)) text = text.replace(/\n/g, '\r\n');
  try { JSON.parse(text.replace(/^﻿/, '')); } catch { return clash(); }
  return { ok: true, text };
}

// The merge for a file: by structure for .json, as text for the rest.
export const merge3 = (ours, base, theirs, file = '') => /\.json$/i.test(file) ? mergeJSON(ours, base, theirs) : mergeText(ours, base, theirs);
