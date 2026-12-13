// Which of the starter's files a new project does not get: the starter's own development plans and its tools/starter/
// folder (but the two files made into the project's README and .gitignore). One rule for the copy (new-project.mjs) and
// for the starter's audit, which checks that a file projects get links to nothing they lack. Lesson (2026-12-13): a note
// put in docs/ linked to ../plans/, the audit passed in the starter, and every new project's audit failed on it.
export const starterOnly = f => /^docs\/plans\/(?!README\.md$)/.test(f)
  || (f.startsWith('tools/starter/') && !/^tools\/starter\/(README\.project\.md|gitignore\.project)$/.test(f));
// (and the starter's own root files the copy skips or replaces: its README, license, ignore list and CLAUDE.md, made per
// machine like .claude/)
export const notShipped = f => starterOnly(f) || ['README.md', 'LICENSE', '.gitignore', 'CLAUDE.md'].includes(f) || f.startsWith('.claude/');
