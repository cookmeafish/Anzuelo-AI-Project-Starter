---
status: proposed
---
# Plan: an upgrade with the engine in .anzuelo/engine is never worse

**Goal.** An upgrade of a project whose engine sits in `.anzuelo/engine` never leaves the project worse than before. If
a check that passed before would fail after, the project is not changed at all. The plain layout has done this since
2026-11 (new-project.mjs: audit before, audit after, roll back). This layout never did.

**Why now (2026-12-20).** A scratch upgrade of a real project's copy merged the project's own `requirements.json` as
text. Both sides had added an entry at the same spot, the merge glued them together, and the file no longer parsed.
The audit then failed, and the upgrade finished anyway. The merge itself is fixed: tools/merge3.mjs merges JSON by
structure and keeps the project's copy on any doubt. This plan covers the missing safety net.

## Rejected design: back up, write, then restore
Tried and reviewed on 2026-12-20, then dropped (oversight's ruling). The code is not in the engine. The guard backed up
the areas an upgrade writes (`.anzuelo/local`, `.claude`, `.agents`, `.codex`, `.gemini`, the project config, the
records, every root file), let the upgrade write, audited, and restored the backup when a check broke. A data-safety
review proved 7 problems by experiment. The root one: the project's own sessions write in those same areas, so no
fingerprint can tell their writes from the upgrade's, and a restore can undo theirs.

## Design: stage in a copy, audit the copy, swap only on pass
1. After the pull, nothing is written into the project. The upgrade makes a staging copy of what it would write:
   `.anzuelo/local` and the wiring targets, built from the project's current files.
2. Every write goes to the staging copy: the merges, the old-engine retirement, carryRunEach, wire.mjs, the records.
   wire.mjs and the records need a target folder parameter for this.
3. The audit runs against the project as it would be: the project with the staged files laid over it, read through a
   path map or a throwaway worktree. It is compared with the audit before.
4. On pass, the staged files are moved in, each one only if the project's file is still byte-identical to what the
   staging read. A file someone changed meanwhile is not overwritten: it is listed, and its staged version is left
   beside it as `<file>.anzuelo-new`.
5. On fail, the staging copy is deleted, the engine goes back to its old commit, and the project was never touched.
6. The staging copy lives in `.anzuelo/local/.cache/upgrade-stage/`, is deleted at the end either way, and is capped
   at one.

## Tests: the review's 7 findings, each a fail-first case
- [ ] A root file another writer creates during the upgrade survives a failed upgrade, and so does a
      `.claude/settings.local.json` change.
- [ ] A symlinked CLAUDE.md (or any symlink in the write set) is never deleted or replaced by a file.
- [ ] A restore or move error on one file (EACCES) leaves the project unchanged, or names exactly what was not moved.
      The upgrade never crashes silently with the engine reset.
- [ ] A failed engine reset is reported as failed, never as "the engine is back".
- [ ] The old-engine retirement's writes outside the usual areas are part of the staged set, so they never read as
      someone else's work.
- [ ] An after-audit that times out or crashes (parseAudit `finished` false) counts as not passed: nothing is
      swapped in.
- [ ] `--accept-findings` writes each accepted finding into the upgrade review. A FIFO or special file in the project
      is skipped, never read, and nothing hangs.
- [ ] End to end: a real install, a release whose merge breaks a check (the old text JSON merge), and an upgrade that
      leaves every project file byte-identical. Then the fixed release upgrades and both entries are kept.

## Until this ships (oversight, 2026-12-20)
Every real project upgrade runs first on a scratch copy of that project. The real upgrade goes ahead only when the
audit passes on the copy. This is written as a step in tools/starter/runbooks/project-watch.md.

Reviews: two independent Opus reviewers on the diff (data safety), then a release pair.
