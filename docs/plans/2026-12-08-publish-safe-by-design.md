# Plan: every project is publish-safe by design, from day one

status: approved with changes by oversight (2 independent reviews, 2026-12-08); revised; Task 1 next

## Why
The owner's feedback (2026-12-08): a real project needed a separate scrubbed copy before it could go on a public host. Its
data files were git-ignored, yet about 40 tracked files still held the owner's private matters: plans, reviews, research
and status or changelog lines about the owner's own items; a requirements file storing the owner's messages word for
word (rule 14 says shared files state principles, never the user's words); lessons and tool comments naming the
owner's items; and pasted third-party transcripts. The starter should have prevented this, and the engine should have
flagged it.

## What exists today (the base to build on)
- A publish-safety sweep in `tools/audit.mjs`, fed by `forbiddenTerms` (config.json) and a private terms list kept
  outside the repository (`privateTermsPath` and `privateTermsListFile` in `tools/hooks/settings.mjs`; the latter
  falls back to the main folder in a git worktree through `--git-common-dir`).
- The split engine's private store `.anzuelo/local/` (optionally its own local git repository, chosen at install).
- The gap: the lists hold only terms someone typed in. Nothing finds the user's own items, word-for-word quotes of
  the user, or pasted third-party text, and nothing runs at commit time.

## Decisions (oversight's review, 2026-12-08)
- One private store, one resolver: `privateDir()` in `tools/hooks/settings.mjs` gives `.anzuelo/local/private` when the
  engine is split, else `private/` (git-ignored). In a worktree it falls back to the main folder via
  `--git-common-dir`, as `privateTermsListFile()` does. Every tool finds the private half only through it. It is backed
  up through the existing `.anzuelo/local` repository choice. No second private folder beside the existing stores.
- Tracked docs keep the generic half and point at the private half with a neutral handle (no names in the handle).
  Resume reads both; when the private half is missing it says "private half not here" and never rebuilds it from
  memory. The audit's link check skips private targets.
- `"publishable"` in config.json, default `true` (the commit hook refuses). No day-one bootstrap question; it can be
  switched later. Switching false to true, and the upgrade offer, run the check over every tracked file plus
  `git log -p` and list the hits.
- What the hook refuses vs. warns:
  - Refuses: terms from the typed private lists and from the private store's files.
  - Warns only: terms derived from the git-ignored data, with a git-ignored allow-list and a "reviewed, generic"
    mark. Which data fields count is defined exactly in Task 4, with a minimum length.
  - Quotes of the user: refused at 8+ distinctive words, flagged at 6 or 7.
  - Third-party text: flagged "check this", never refused (no test can prove copyright).
- Upgrade for an existing project: the check gives a move list (file:line to its private target); files move one by
  one with the user's OK, then the check reruns.

## Known gaps (the real gate is the audit plus public-copy, not the commit hook)
- Paraphrase, translation and misspellings of private items or quotes are not caught.
- Images and PDFs are not read.
- `git commit --no-verify`, or a clone with `core.hooksPath` unset, skips the commit hook.
- The user's words are read from one log, the engine's own `tools/hooks/state/history.jsonl` (every host's hook writes
  it); messages typed while the hooks were off, and the hosts' own transcript logs, are not read (oversight, 2026-12-08).
- Names from the git-ignored data are flagged, never refused, and only from the named fields (Task 3b): free text in
  the data, a name written in another order ("Marrick, Ysolde" vs "Ysolde Marrick") and other formats are not read.
  The audit's output masker does not hide data names (they are flagged, not private by declaration).
  A name under a non-field key of a field-named object (`contact: {label: X}`) is not read: JSON counts by the last
  key only. A name made only of ordinary words (lowercase in the engine's docs, or on the built-in role, place and web
  list: "Remote Office", "Main Street") is not counted, nor is one never capitalised in the data (oversight,
  2026-12-09).
- With no session id (Codex, a plain terminal) no request counts as "asked for": a commit message the user dictated
  word for word is refused; they reword it or commit with the hook off (oversight, 2026-12-08).
- A private name run together into a handle or domain (quillmerelamp, getquillmere.com) is flagged, never refused:
  matching inside a longer word refused ordinary words (oversight, 2026-12-08).
- A short name that is a camelCase or _-joined part of an ordinary identifier is refused by design ("Hub" in GitHub,
  "Max" in maxParagraphWords, "val" in cross_val_score): word parts count (oversight, 2026-12-08).
Each gap gets a test that records the limit (expected to pass, so a later fix shows up as a change).

## Tasks (numbered in oversight's order: fixtures, config key, check, private store, requirements, public copy, rule)
### Task 1: the fixtures and the failing tests (first, before any code)
- [ ] A synthetic sample project, invented names only (never the real project's), plus a clean twin with generic
  names and principle-only rows. The publish-safety and private-terms scans run on both before they are committed.
- [ ] Leaks caught, failing on today's code: the 4 kinds (own items in a plan, a changelog line and a code comment;
  a verbatim quote of a logged user message in user-requirements; a transcript block), plus a private item in a
  file name and in a commit message.
- [ ] Public-copy refuses on the fixture and lists each hit as file:line (one outcome).
- [ ] No friction: 0 refusals on the starter's own files and on the clean twin; a large staged set stays within the
  hook's speed budget; no private string ever appears in hook output (counts and places only).
- [ ] Edge cases: a git worktree (the private store found in the main folder); staged content differs from the
  working tree (the staged blob is what counts).
- [ ] One test per known gap, expected to pass, recording the limit.

### Task 2 (after the config key): `"publishable": true` in config.json
- [ ] The key, its default, and the switch from false to true running the full check over tracked files and
  `git log -p`, listing the hits.

### Task 3: the check (audit sweep plus commit time)
- [ ] The commit hook scans the staged blob (`git show :<path>`), the staged file paths, and the commit message
  (`commit-msg`).
- [ ] Data-derived terms: exactly which fields count (named in this task before code), a minimum length, common words
  skipped, whole-word matching; a git-ignored allow-list and a "reviewed, generic" mark.
  Definition (Task 3b, proposed 2026-12-09, for oversight's review before code):
  - Sources: files git ignores (`git ls-files --others --ignored --exclude-standard`) under the private half (except
    its own lists: items, generic, allow), `profiles/*/` and `data/`. Only .json, .csv, .tsv, .yaml/.yml and the
    front matter of .md. At most 2,000 files and 1 MB each; anything over is skipped with an audit note.
  - Fields: values under a key or column header whose words (camelCase and _ split, any case) are one of: name,
    (title dropped 2026-12-09: titles are mostly headings) client, customer, company, organization, org, brand, product, project, person, contact, author, owner, place,
    location, city, venue, handle, username. Nested JSON counts by its last key. Lists of strings under such a key
    count item by item. Nothing else (no free text, notes or descriptions).
  - A value counts when it is 4 to 60 characters, at most 6 words, is not a URL, an email address, a path or a YAML
    scalar (true, null, ~, yes), and has a word capitalised in the data that is not common, everyday, a date, a
    number, on the built-in ordinary list or used in lowercase by the engine's docs (2026-12-09).
  - Matching: the typed terms' word rules (whole word parts, plurals, no cross-word matches), looked up as word runs in
    a Set, never one regex (tens of thousands of names, 2026-12-09). Any failure only adds a neutral note; no error
    text is printed. Data names in staged file names are flagged too.
  - Level: flag only ("names something from the private data, check this"), never refuse, in the commit check, the
    audit and public-copy.
  - "Reviewed, generic" mark: `<private>/generic.txt`, as for items. Allow-list: `<private>/allow.txt`, names the
    user publishes on purpose (their own public brand): never flagged from the data. Both git-ignored with the
    private half.
  - Speed: terms cached under the engine state, keyed by each source file's size and mtime; worktrees read the main
    folder's cache and never write it.
- [ ] Quotes: the exact user-message log per host (Claude Code's transcripts, Codex's, the engine's own history),
  with pasted third-party text stripped out of "the user's words"; text normalized first (case, spacing,
  punctuation); runs that also appear in the engine's own tracked text or code are ignored. Refuse at 8+
  distinctive words, flag at 6 or 7. An index cache keeps the hook within its speed budget.
- [ ] Third-party text: transcript-shaped blocks and long quoted passages with no source line, flagged "check this".
- [ ] The same check runs in `tools/audit.mjs` over every tracked file.

### Task 4: the private store
- [x] `privateDir()` as decided above, with its worktree fallback; new-project git-ignores `private/` and `repo.mjs`
  adds it to the must-ignore list, so the audit fails if it ever becomes tracked.
  (Done 2026-12-09: `privateDir` in settings.mjs and `privateTermsListFile` share one worktree lookup; publish.mjs's
  `privateDirOf` is that same function. The must-ignore list names the two lists, `private/items.md` and
  `private/generic.txt`, not the folder, because a project that tracks its own `private/` ignores only those two. The
  starter's own .gitignore now ignores `private/` too. Tests: two in publish-safe-test.mjs, both failing first.
  Review rounds (e4ab0cb, 4b4c9c8): the main folder is git's first worktree when it is a working tree, only from a
  real linked worktree whose top is the root; a plain folder inside another repository and a bare repository's
  worktree keep their own lists; a split project's worktree takes its layout from the main folder.
  Known limit: with `--separate-git-dir` nothing records the main folder, so its worktrees keep their own lists and
  do not see the main folder's (fails safe: never another folder's lists).)
- [x] Neutral handles from tracked files to the private half; resume reads both and says "private half not here";
  the audit link check skips private targets.
  (Done 2026-12-09, design by oversight's review: a handle is `p-<yyyymmdd>-<6 hex>.md`, made by
  `publish.mjs --new-note "<title>"` with its short title as the first line, and linked from the project's root
  (`private/...` or `.anzuelo/local/private/...`), found by name in either layout. tools/hooks/notes.mjs: the session
  start (for the STATUS lines it shows) and `plan-tasks.mjs status` (for the plan's text) print one fenced line per
  linked note, at most 5: handle, present or "private half not here", and its title; never its content, nothing when
  nothing is linked, no title in a project with profiles/. Only an exact handle that is a plain file directly in this
  project's private half is read (no symlinks, no subfolders, no ".."). Copy-back: every private note's sentences count
  as the user's words, so 8+ distinctive words pasted into a tracked file are refused. The audit's link check skips a
  link into the private half. `.anzuelo/local/private` is per project: `.anzuelo/local` sits in each project's own
  folder, a git repository of its own with no remote when the user says yes at install (adding a remote later would
  send the private half there).)
- [x] The plan, research, review and session-handoff runbooks say: the generic part is tracked, the user's own items
  and people go to the private half.
  (Done 2026-12-09: a "Private half" section in docs/playbooks/plan.md and the plan, research, session-handoff and
  security-review skills: every link sits in a sentence saying generically what the note is for, and the private half
  does not sync between machines.)

### Task 5: requirements keep the principle; quotes stay private
- [x] project-rule writes the principle (generic words) into the tracked row; the user's exact words, if kept at all,
  go to the private half.
  (Done 2026-12-09: project-rule's capture step says so and names `--new-note`; a test pins the wording. The commit
  check already refuses 8+ of the user's words in a tracked file.)
- [x] The starter's own `docs/checks/user-requirements.md` passes the quote check.
  (Checked 2026-12-09: 0 quote hits against this machine's message history, the newest the main checkout holds, last
  written 2026-11-15. The audit's publish sweep runs the same check over every tracked file on every audit, so it stays
  checked.)

### Task 6: the public copy
- [x] `node tools/public-copy.mjs <dest>` copies the tracked files from git's index (never the working tree's unstaged
  edits) without the private half, into a temporary folder beside the destination; runs the check on that copy as
  written; refuses with the file:line list on any refused part (removing the temporary copy); and lists what is only
  flagged, also writing that list to `<dest>.flags.txt` outside the copy. The gate for flags is the owner's OK at the
  outward step (rule 6): the security-review skill shows the list in that request (a "Done when" line). It says the
  copy carries no git history, writes outside the project, its private half and the repository folder only (checked
  through symlinks), and never pushes.
  (Done 2026-12-09, oversight's decision: flags are listed, not refused, since a switch an agent can pass proves no
  human review. Also refused: links that are absolute, leave the project or reach the private half or the repository
  (chains resolved), a nested repository, .gitmodules and .git paths. Only the executable bit is carried. A file the
  check cannot read (binary, over 2 MiB, not UTF-8) is flagged. Fail-first tests in publish-safe-test.mjs.)

### Task 7: the rule, the upgrade and the records
- [ ] Rule 14 gains the private-store wording; a dated `docs/checks/user-requirements.md` row (principle only); the
  starter changelog line; the upgrade offer gives the move list and moves files one by one with the user's OK.
- [ ] Quick runs (v2 selftest, the touched selfcheck tags, audit), then the next chain pair.

## Done when
- The Task 1 fixture fails on today's code and passes after the tasks, and the clean twin passes throughout.
- A new project from the starter refuses a commit that names a typed private term, and its audit lists the rest.
- Public-copy refuses on the fixture with file:line, and passes on the clean twin.
- No starter file names the project this lesson came from.
