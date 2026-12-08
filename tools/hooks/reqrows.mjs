// A requirement row (docs/checks/user-requirements.md) whose principle has 3+ clauses but one tag checks only part of
// it. Clauses are the parts split by "; " or numbered "(1) (2) (3)". The row passes with a tag per clause, a
// "judgment" mark for what no check can test, fewer than 3 clauses, the doc tag, or a date before the rule began (rows
// written before it are left as they were, in the starter and in every project).
// Lesson (oversight's audit, 2026-11-14): rows of several clauses were checked by one tag that covered only one of them.
export const CLAUSE_RULE_SINCE = '2026-12-08';
// The REQ tags a checks table names in its enforcement (second to last) cell. A hyphenated name is a tag; a plain
// one-word name counts only when a check uses it (isKnown), since rows also name plain things ("judgment", "test").
// Lesson (a project's false alarm, 2026-11-12): plain names in that cell were reported as tags enforced nowhere.
export function tagsInText(text, isKnown = () => false) {
  const out = new Set();
  for (const line of String(text).split(/\r?\n/)) {
    if (!line.startsWith('|') || /^\|\s*-/.test(line)) continue;
    const cells = line.split('|').map(c => c.trim());
    for (const t of (cells[cells.length - 2] || '').split(/[,(]/)) {
      const m = /^\s*([a-z][a-z0-9]*(?:-[a-z0-9]+)+|[a-z]+)\s*$/.exec(t.replace(/[`)]/g, ''));
      if (m && !/^(doc|tag|tags|req|hook|packs?)$/.test(m[1]) && (m[1].includes('-') || isKnown(m[1]))) out.add(m[1]);
    }
  }
  return out;
}
export function clauseRowProblem(line) {
  const c = String(line).split('|').map(x => x.trim());
  if (c.length < 6 || !/^\d+$/.test(c[1] || '')) return '';
  const day = /^\d{4}-\d{2}-\d{2}$/.test(c[2] || '') ? c[2] : '', what = c[3] || '';
  const tags = (c[c.length - 2] || '').split(/[,\s]+/).filter(x => /^[a-z][a-z0-9-]+$/.test(x));
  const clauses = Math.max(what.split(/;\s+/).filter(s => s.trim().length > 8).length, (what.match(/\(\d\)/g) || []).length);
  if (!day || day <= CLAUSE_RULE_SINCE || clauses < 3 || tags.length !== 1 || tags[0] === 'doc' || /\bjudg(e)?ment\b/i.test(what)) return '';
  return `requirement row ${c[1]} (${day}) has ${clauses} clauses and one tag (${tags[0]}): split or map each clause to the line or test that checks it, or mark it "judgment"`;
}
