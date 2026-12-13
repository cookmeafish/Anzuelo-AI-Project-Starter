// One list of the engine's code files, followed through imports,
// so no hand-kept list misses a new module.
import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

// Matches relative .mjs imports: from './x.mjs', import('./x.mjs'),
// bare side-effect imports, export ... from, export * from.
const IMPORT_RE = /(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.{1,2}\/[^'"]+\.mjs)['"]/g;
// Also a dynamic import written with backticks, when the path has no ${...}.
const TEMPLATE_IMPORT_RE = /\bimport\s*\(\s*`(\.{1,2}\/[^`$]+\.mjs)`/g;

const toPosix = (p) => p.split('\\').join('/');

// One canonical form: posix, normalized, no leading './'.
const normalize = (p) => {
  let rel = posix.normalize(toPosix(p));
  if (rel.startsWith('./')) rel = rel.slice(2);
  return rel;
};

// A path that climbs above root is never listed or followed.
const aboveRoot = (rel) => rel === '..' || rel.startsWith('../');

export function importClosure(root, entries, { keep = () => true } = {}) {
  const out = new Set();
  const visited = new Set();
  const exists = (rel) => existsSync(join(root, rel));

  const queue = [];
  for (const entry of entries) {
    const rel = normalize(entry);
    if (aboveRoot(rel) || visited.has(rel) || !exists(rel)) continue;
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
    for (const re of [IMPORT_RE, TEMPLATE_IMPORT_RE]) {
      re.lastIndex = 0;
      let match;
      while ((match = re.exec(source)) !== null) {
        const rel = normalize(posix.join(posix.dirname(current), match[1]));
        if (aboveRoot(rel) || visited.has(rel) || !exists(rel)) continue;
        visited.add(rel);
        if (!keep(rel)) continue;
        out.add(rel);
        queue.push(rel);
      }
    }
  }

  return [...out].sort();
}