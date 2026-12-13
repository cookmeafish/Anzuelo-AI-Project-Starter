// One list of the engine's code files, followed through imports,
// so no hand-kept list misses a new module.
import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

// Matches relative .mjs imports: from './x.mjs', import('./x.mjs'),
// bare side-effect imports, export ... from, export * from.
const IMPORT_RE = /(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.{1,2}\/[^'"]+\.mjs)['"]/g;

const toPosix = (p) => p.split('\\').join('/');

export function importClosure(root, entries, { keep = () => true } = {}) {
  const out = new Set();
  const visited = new Set();
  const exists = (rel) => existsSync(join(root, rel));

  const queue = [];
  for (const entry of entries) {
    const rel = toPosix(entry);
    if (visited.has(rel) || !exists(rel)) continue;
    visited.add(rel);
    if (!keep(rel)) continue;
    out.add(rel);
    queue.push(rel);
  }

  while (queue.length > 0) {
    const current = queue.shift();
    let source;
    try {
      source = readFileSync(join(root, current), 'utf8');
    } catch {
      continue; // unreadable file: never throw, just stop following it
    }
    IMPORT_RE.lastIndex = 0;
    let match;
    while ((match = IMPORT_RE.exec(source)) !== null) {
      const rel = toPosix(posix.join(posix.dirname(current), match[1]));
      if (visited.has(rel) || !exists(rel)) continue;
      visited.add(rel);
      if (!keep(rel)) continue;
      out.add(rel);
      queue.push(rel);
    }
  }

  return [...out].sort();
}