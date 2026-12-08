# Plan: every project is publish-safe by design, from day one

status: draft - for oversight review (2026-12-08)

## Why
The owner's feedback (2026-12-08): a real project needed a separate scrubbed copy before it could go on a public host. Its
data files were git-ignored, yet about 40 tracked files still held the owner's private matters: plans, reviews, research
and status or changelog lines about the owner's own items; a requirements file storing the owner's messages word for
word (rule 14 says shared files state principles, never the user's words); lessons and tool comments naming the
owner's items; and pasted third-party transcripts. The starter should have prevented this, and the engine should have
flagged it.

## What exists today (the base to build on)
- A publish-safety sweep in `tools/audit.mjs`, fed by `forbiddenTerms` (config.json) and a private terms list kept
  outside the repository (`privateTermsPath` and `privateTermsListFile` in `tools/hooks/settings.mjs`).
- `tools/hooks/repo.mjs` keeps the must-ignore list (`.cache`, state, `.private-terms`, ...).
- The gap: the lists hold only terms someone typed in. Nothing finds the user's own items, word-for-word quotes of
  the user, or pasted third-party text, and nothing runs at commit time.

## Assumed (for oversight's review)
- Assumed: the private folder is `private/` at the project root, git-ignored, made by new-project. Why: one obvious
  place, the same in every project. Cost if wrong: a rename in new-project, repo.mjs and the runbooks.
- Assumed: tracked docs stay where they are (`docs/plans/`, `docs/reviews/`, STATUS, CHANGELOG) and hold the generic
  part. Anything about the user's own items, data or people goes to `private/` under the same names
  (`private/plans/...`). Why: moving the engine's own records out of git would break plan resume and the audit.
  Cost if wrong: a project whose plans are all private needs a config switch (Task 6 adds it).
- Assumed: new projects start publish-safe; an existing project is offered it at upgrade, as surgery (rule 16) with
  the user deciding. Cost if wrong: one more upgrade question.
- Assumed: the check flags and the commit hook refuses only what it can prove: a term from the private lists, or a
  quote that matches the user's own logged messages. Third-party text is only flagged as "check this"; it is never
  refused, because no test can prove copyright. Cost if wrong: a pasted transcript gets through after a flag.

## Tasks
### Task 1: the fixture and the failing test (first, before any code)
- [ ] A synthetic sample project, with invented item names only (never the real project's). Its tracked files hold:
  a plan and a changelog line naming the user's own items; a lesson and a code comment naming one; a
  `docs/checks/user-requirements.md` row quoting the user's logged message word for word; a pasted transcript block
  (speaker lines with timestamps). Its git-ignored data (`private/`, a data folder) lists the same item names, and its
  local history holds the quoted message.
- [ ] v2 selftest cases, failing on today's code: (a) the check names each of the 4 kinds by file and line, with
  counts only, never the private text; (b) a clean twin (generic names, principle-only row) passes; (c) the
  public-copy export of the fixture contains none of them, or refuses.
- [ ] The publish-safety and private-terms scans run on the fixture before it is committed.

### Task 2: the private area
- [ ] new-project makes `private/` (with a README saying what goes there) and git-ignores it; `repo.mjs` adds it to
  the must-ignore list, so the audit fails if it ever becomes tracked.
- [ ] The plan, research, review and session-handoff runbooks say: the generic part goes to the tracked file, the
  user's own items and people go to `private/`.

### Task 3: requirements keep the principle; quotes stay private
- [ ] project-rule writes the principle (generic words) into the tracked row, and the user's exact words, if kept at
  all, go to `private/user-requirements-quotes.md`.
- [ ] The starter's own `docs/checks/user-requirements.md` is checked against this (no row quotes a logged message).

### Task 4: the check (audit sweep plus a commit-time run)
- [ ] Private items: terms taken from the git-ignored data (`private/`, folders the project marks as data), plus the
  existing private lists, found in tracked text. Item names are matched as whole words, and common words are skipped.
- [ ] Quotes of the user: word runs (8 or more words) shared between tracked text and the user's logged messages
  (the local history). The history never leaves the machine; the report gives counts and places only.
- [ ] Third-party text: transcript-shaped blocks (timestamped speaker lines) and long quoted passages with no source
  line, flagged as "check this".
- [ ] Runs in `tools/audit.mjs` and in `.githooks/pre-commit` on the staged files, with the speed budget kept
  (staged files only).

### Task 5: the public copy
- [ ] `node tools/public-copy.mjs <dest>` copies the tracked files without `private/`, runs the Task 4 check on the
  copy, and refuses with the list if anything is flagged. It writes outside the project only, never pushes.

### Task 6: the bootstrap question
- [ ] project-bootstrap asks once: "May this project ever be shared or published?" Yes: everything above stays on and
  the commit check refuses. No: the check still runs in the audit, but the commit hook only warns.
  Stored as `"publishable": true|false` in config.json.

### Task 7: the rule and the records
- [ ] Rule 14 gains the private-area wording; a dated `docs/checks/user-requirements.md` row (principle only);
  the starter changelog line; the upgrade notice offers it to existing projects (surgery, the user decides).
- [ ] Quick runs (v2 selftest, the touched selfcheck tags, audit), then the next chain pair.

## Done when
- The Task 1 fixture fails on today's code and passes after Tasks 2 to 5, and its clean twin passes throughout.
- A new project from the starter has `private/` git-ignored, and its first commit runs the check.
- No starter file names the project this lesson came from.
