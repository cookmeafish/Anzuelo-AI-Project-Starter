// Test for the upgrade's three-way merge of a project's copy (tools/merge3.mjs): a .json file merges by structure and
// always parses. Lesson (2026-12-20, a scratch upgrade): the text merge glued two new requirements.json entries
// together and the project's checks file no longer parsed. Built-ins only. Run: node tools/starter/merge3-test.mjs
import '../hooks/hidewin.mjs'; // child processes start hidden (no console windows)
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { merge3 } = await import(pathToFileURL(path.join(root, 'tools/merge3.mjs')).href);
let failed = 0;
const check = (ok, name, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${detail}`}`); if (!ok) failed++; };
const parses = s => { try { JSON.parse(String(s).replace(/^﻿/, '')); return true; } catch { return false; } };
const j = v => JSON.stringify(v, null, 2) + '\n';
const R = (tag, extra = {}) => ({ tag, rule: '4', message: `check ${tag}`, ...extra });

// 1. both sides added an entry at the end of requirements.json: both kept, in order, and it parses
{ const base = j({ requirements: [R('a'), R('b')] }), ours = j({ requirements: [R('a'), R('b'), R('mine')] }), theirs = j({ requirements: [R('a'), R('b'), R('new', { engine: true })] });
  const m = merge3(ours, base, theirs, 'tools/hooks/requirements.json'), v = parses(m.text) ? JSON.parse(m.text) : null;
  check(m.ok && !!v && v.requirements.map(r => r.tag).join() === 'a,b,new,mine' && v.requirements[2].engine === true,
    'json: both sides added an entry at one spot: both kept (each after the entry it follows on its own side), and the result parses', JSON.stringify({ ok: m.ok, parses: parses(m.text), text: m.text.slice(-300) })); }

// 2. the default changed an entry the project left alone, the project changed another, one entry removed by the default
{ const base = j({ v: 1, requirements: [R('a'), R('b'), R('c')] }), ours = j({ v: 1, requirements: [R('a', { message: 'mine' }), R('b'), R('c')], own: true });
  const theirs = j({ v: 2, requirements: [R('a'), R('b', { message: 'newer' })] });
  const m = merge3(ours, base, theirs, 'x.json'), v = parses(m.text) ? JSON.parse(m.text) : null;
  check(m.ok && !!v && v.v === 2 && v.own === true && v.requirements.length === 2 && v.requirements[0].message === 'mine' && v.requirements[1].message === 'newer',
    'json: each side\'s changes to different entries and keys are kept, and an entry the default removed (unchanged here) goes', m.text.slice(0, 400)); }

// 3. a conflict that can't merge by structure: the same key changed both ways; and an array with no naming key
{ const m = merge3(j({ a: 2 }), j({ a: 1 }), j({ a: 3 }), 'c.json');
  check(!m.ok, 'json: the same value changed both ways is a conflict (the caller keeps the project\'s copy)', JSON.stringify(m));
  const n = merge3(j({ list: [1, 2, 3] }), j({ list: [1, 2] }), j({ list: [1, 2, 4] }), 'c.json');
  check(!n.ok, 'json: an array with no naming key both sides changed is a conflict, never a guess', JSON.stringify(n));
  const e = merge3(j({ requirements: [R('a', { message: 'mine' })] }), j({ requirements: [R('a')] }), j({ requirements: [R('a', { message: 'theirs' })] }), 'r.json');
  check(!e.ok, 'json: one entry both sides changed differently is a conflict', JSON.stringify(e).slice(0, 200)); }

// 4. a side that doesn't parse is a conflict, never a write
{ const m = merge3('{"a": 1,', j({ a: 1 }), j({ a: 2 }), 'c.json');
  check(!m.ok, 'json: a project copy that doesn\'t parse is a conflict', JSON.stringify(m).slice(0, 200)); }

// 5. the copy's own layout comes back: CRLF, a byte-order mark, tab indent, no final newline
{ const base = '﻿{\r\n\t"a": 1\r\n}', ours = '﻿{\r\n\t"a": 1,\r\n\t"o": 1\r\n}', theirs = '{\n  "a": 1,\n  "t": 1\n}\n';
  const m = merge3(ours, base, theirs, 'c.json');
  check(m.ok && m.text === '﻿{\r\n\t"a": 1,\r\n\t"o": 1,\r\n\t"t": 1\r\n}', 'json: the copy\'s CRLF, byte-order mark, tab indent and missing final newline are kept', JSON.stringify(m.text)); }

// 7. the review's cases (2026-12-20): a key named __proto__ kept; a copy that doesn't write back to its own text (a big
// number, 1.0, a key twice) is a conflict; one entry both sides added differently is a conflict, never blended; the
// default's reordering and its new first entry kept; both sides reordering differently a conflict
{ const r = (x, y, z) => merge3(x, y, z, 'f.json');
  const proto = r('{\n  "a": 1,\n  "__proto__": {\n    "x": 1\n  }\n}\n', j({ a: 1 }), j({ a: 2 }));
  check(proto.ok && /"__proto__": \{\s*"x": 1/.test(proto.text) && /"a": 2/.test(proto.text), 'json: a key named __proto__ is kept as a key', JSON.stringify(proto));
  const lossy = ['{\n  "n": 12345678901234567890,\n  "a": 1\n}\n', '{\n  "v": 1.0,\n  "a": 1\n}\n', '{\n  "a": 1,\n  "a": 1\n}\n'].map(x => r(x, '{"a": 1}', '{"a": 2}').ok);
  check(lossy.every(ok => !ok), 'json: a copy that would not write back to its own text (a big number, 1.0, a key twice) is a conflict, never rewritten', JSON.stringify(lossy));
  check(!r(j({ r: [{ tag: 'a', x: 1 }] }), j({ r: [] }), j({ r: [{ tag: 'a', y: 2 }] })).ok, 'json: one entry both sides added differently is a conflict, never blended');
  const ro = r(j({ r: [{ tag: 'a', x: 9 }, { tag: 'b' }] }), j({ r: [{ tag: 'a' }, { tag: 'b' }] }), j({ r: [{ tag: 'b' }, { tag: 'a' }] }));
  const fr = r(j({ r: [{ tag: 'a' }, { tag: 'b' }, { tag: 'mine' }] }), j({ r: [{ tag: 'a' }, { tag: 'b' }] }), j({ r: [{ tag: 'first' }, { tag: 'a' }, { tag: 'b' }] }));
  const tags = m => m.ok ? JSON.parse(m.text).r.map(e => e.tag).join() : null;
  check(tags(ro) === 'b,a' && JSON.parse(ro.text).r[1].x === 9 && tags(fr) === 'first,a,b,mine', 'json: the default\'s reordering and its new first entry are kept, with the project\'s edit', JSON.stringify([tags(ro), tags(fr)]));
  check(!r(j({ r: [{ tag: 'b' }, { tag: 'a' }, { tag: 'c' }] }), j({ r: [{ tag: 'a' }, { tag: 'b' }, { tag: 'c' }] }), j({ r: [{ tag: 'a' }, { tag: 'c' }, { tag: 'b' }] })).ok,
    'json: both sides reordering differently is a conflict'); }

// 6. a text file still merges as text (a table both extended keeps both rows)
{ const base = '| 1 | a |\n', ours = '| 1 | a |\n| 2 | mine |\n', theirs = '| 1 | a |\n| 2 | new |\n';
  const m = merge3(ours, base, theirs, 'docs/checks/user-requirements.md');
  check(m.ok && /mine/.test(m.text) && /new/.test(m.text), 'text: a markdown table both sides extended keeps both rows (the text merge, unchanged)', JSON.stringify(m)); }

console.log(failed ? `merge3-test: FAIL (${failed})` : 'merge3-test: ALL PASS');
process.exit(failed ? 1 : 0);
