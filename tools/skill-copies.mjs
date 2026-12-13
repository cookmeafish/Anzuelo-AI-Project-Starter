// Copies of one skill that differ: a folder of the same name in the skills folder and an agent's skill folder
// (.claude/skills, .agents/skills), where at least one copy is not the engine's marked mirror. Sync refreshes only marked
// mirrors and never overwrites an unmarked folder (it may be the project's own), so a hand-made or restored copy can go
// stale unseen. Named by the audit, never changed. When the browser-safety rule flags one copy and not another, the
// flagged one is named as the stale, unsafe copy. Lesson (2026-12-13): an agent folder's old copy of a project skill
// still launched the installed browser while the tracked copy had long moved to the bundled one.
import fs from 'node:fs';
import path from 'node:path';
import { drivesInstalledBrowser } from './browser-safety.mjs';

const files = (dir, rel = '') => { let out = []; for (const e of (() => { try { return fs.readdirSync(path.join(dir, rel), { withFileTypes: true }); } catch { return []; } })()) {
  const p = rel ? `${rel}/${e.name}` : e.name; if (e.isDirectory()) out = out.concat(files(dir, p)); else if (e.name !== '.mirror') out.push(p); } return out.sort(); };

export function differingCopies(root, dirs) {
  const out = [], names = new Set(dirs.flatMap(d => { try { return fs.readdirSync(path.join(root, d), { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name); } catch { return []; } }));
  for (const n of [...names].sort()) {
    const copies = dirs.map(d => `${d}/${n}`).filter(c => fs.existsSync(path.join(root, c, 'SKILL.md')));
    if (copies.length < 2 || copies.every(c => c === `${dirs[0]}/${n}` || fs.existsSync(path.join(root, c, '.mirror')))) continue;
    const text = c => Object.fromEntries(files(path.join(root, c)).map(f => [f, fs.readFileSync(path.join(root, c, f), 'utf8')]));
    const all = copies.map(c => [c, text(c)]), key = t => JSON.stringify(t);
    // (a marked mirror's SKILL.md has its links re-pointed: compared against unmarked copies only by its other files)
    const cmp = ([c, t]) => fs.existsSync(path.join(root, c, '.mirror')) ? key(Object.fromEntries(Object.entries(t).filter(([f]) => f !== 'SKILL.md'))) : key(t);
    const unmarked = all.filter(([c]) => !fs.existsSync(path.join(root, c, '.mirror')));
    if (unmarked.every(u => all.every(o => o === u || (fs.existsSync(path.join(root, o[0], '.mirror')) ? cmp(o) === key(Object.fromEntries(Object.entries(u[1]).filter(([f]) => f !== 'SKILL.md'))) : key(o[1]) === key(u[1]))))) continue;
    const unsafe = all.filter(([, t]) => Object.entries(t).some(([f, s]) => drivesInstalledBrowser(f, s))).map(([c]) => c);
    out.push({ name: n, copies, unsafe: unsafe.length && unsafe.length < all.length ? unsafe : [] });
  }
  return out;
}

export const copiesLine = d => d.unsafe.length
  ? `${d.unsafe.join(', ')} is a stale copy of the skill "${d.name}" that launches the installed browser, while ${d.copies.filter(c => !d.unsafe.includes(c)).join(', ')} does not: replace it with the safe copy, or delete it`
  : `the skill "${d.name}" has copies that differ (${d.copies.join(', ')}), one not made by sync: keep one source and copy it over the others, or delete the stale one`;
