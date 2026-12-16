# Engine outside the project: plan

status: open

Related: [[2026-11-07-only-the-simple-engine]]

**Goal:** the engine lives in one git-ignored folder inside a project, so the project's pushes carry only the project,
an AI agent upgrades the engine with a git pull, and nothing made for the project is ever touched by an upgrade.
**Done when:**
- In a test project, `git status` after install, setup and a work turn shows only project files plus the one
  `.gitignore` line; every hook, reminder, check and skill still works (selfcheck, trial and audit pass against it).
- An engine upgrade (git pull in `.anzuelo/engine/`) changes no file in `.anzuelo/local/` and no project file (a test
  hashes both before and after).
- Install and setup ask once whether `.anzuelo/local/` gets its own private git repository; both answers work.
- Both existing projects run on the new layout, moved by hand from their own sessions (no migration command).
**Approach:** first separate "where the engine is" from "where the project is" in code, behind one paths module, with
the starter itself as the case where both are the same folder. Then move the files, wire Claude Code and Codex
through their local (git-ignored) settings, and move the two projects.
**Built with:** Node (the engine's existing code), Claude Code local settings (`.claude/settings.local.json`,
`CLAUDE.local.md`, `.claude/skills/`), Codex hooks, git.
**Spec:** the user's requests of 2026-11-07 (separation design, "nothing the user made gets broken by an upgrade",
local/ optional with the question asked at install, no migration command, the records split below).
**Assumptions:**
- Records split (user approved the idea): `docs/CHANGELOG.md`, `docs/BRIEF.md` and `docs/DECISIONS.md` stay in the
  project's git, since they describe the project. The engine's working notes (`docs/STATUS.md`, plans, glossary,
  reviews, user-requirements rows, turn notes, runbooks, skills and rules made for the project) go to `.anzuelo/local/`.
  Cost if wrong: moving a file back is one `git mv` plus a path entry.
- When the user says no to the private repository, `local/` is a plain git-ignored folder and setup says plainly it
  has no history or backup. Cost if wrong: one question at setup.
**Confidence:** 5/10. Main risk: about 550 places build file paths and about 290 files move; a missed path fails
only in the layout it was not tested in, so every test runs in both layouts.
**How to resume:** any session or agent: run `node skills/plan/scripts/plan-tasks.mjs next <this file>`, or find the
first unticked box by hand. Read the dated notes first. Ticked boxes are done; never redo them. When every box is
ticked and the checks pass, change the status line to `status: done`; to stop for good, `status: dropped - <why>`.
A run that is stuck sets `status: blocked - <reason>` with `Tried:` and `Options:` notes; read those first.

## Context
- Layout in a project:
  - `.anzuelo/engine/`: a clone of the starter repository (hooks, tools, core runbooks and skills, packs, library).
  - `.anzuelo/local/`: everything made for this project; optionally its own private git repository.
  - Wiring, all git-ignored: `.claude/settings.local.json` (hooks), `CLAUDE.local.md` (imports the engine's rules
    and the local ones), `.claude/skills/` (generated mirror of engine plus local skills), `.codex/hooks.json`.
  - The project's `.gitignore` gets one block: `.anzuelo/`, `CLAUDE.local.md`, `.claude/settings.local.json`,
    `.claude/skills/`.
- Claude Code facts (checked 2026-11-07 against its docs): `CLAUDE.local.md` is supported and meant to be
  git-ignored; `@imports` work (a path outside the project asks for approval once, so everything stays inside it);
  `settings.local.json` takes hooks; skills load only from `.claude/skills`, `~/.claude/skills`, plugins or
  `--add-dir`. Not documented: hook scripts outside the project, so they stay inside it.
- Where paths are built today: `tools/hooks/hooks.mjs` (`abs()`, `stateFile()`), `tools/hooks/v2/lib.mjs`,
  `tools/audit.mjs`, `tools/starter.mjs`, `tools/packs.mjs`, `tools/skills.mjs`, `tools/hooks/wire.mjs`.
  Find them all with `grep -rn "path.join\|resolve(\|ROOT\|abs(" tools skills library packs`.
- Upgrades today: `starter.mjs upgrade` copies engine files over the project. After this plan an upgrade is a
  git pull inside `.anzuelo/engine/`, followed by regenerating the wiring.
- The starter repository itself stays a working project: engine root and project root are the same folder there.
- Trap: never edit the projects' files from the starter's session; their own sessions move them (rule from the
  watch job).
- Trap: Windows paths; every new path goes through the paths module, never string joins with `/`.

## Checks for this project
- Hook self-tests: `node tools/hooks/selfcheck.mjs`; v2 only: `node tools/hooks/v2/selftest.mjs`
- Trial round: `node tools/trial.mjs`
- Audit: `node tools/audit.mjs`
- Always: `node tools/writing-check.mjs <changed .md file>` for documents the user reads

## Watch for
- A path missed in Task 2 fails only in the layout it was not tested in: run every test in both layouts.
- Claude Code may ask the user to approve `CLAUDE.local.md` imports once; say so at install.
- A project's own `.claude/settings.json` hooks run alongside ours; never remove them.
- The projects may have local edits to engine files: their sessions keep those as local overrides before moving.

## Constraints for every task
- Every test runs in both layouts: starter (one root) and project (engine in `.anzuelo/engine/`).
- An upgrade never writes inside `.anzuelo/local/` or outside `.anzuelo/` except the generated wiring files.
- Project files that already exist (their own hooks, runbooks, skills, rules) are kept and win (rule 16, surgery).
- Hooks stay within their speed budget.
- Starter files stay neutral: never name the real projects.

---

### Task 1: one paths module
**Files:** tools/hooks/paths.mjs (new), `tools/hooks/selfcheck.mjs`
**Uses / provides:** provides ENGINE, PROJECT, LOCAL to every later task
- [x] Add a new tools/hooks/paths.mjs exporting `ENGINE` (where the engine code is), `PROJECT` (the project root) and
      `LOCAL` (where project-made engine files live), found from the script's own location and the session's
      working folder. In the starter all three are the repository root, except `LOCAL`, which is the root too.
      (2026-11-08: also `roots(hooksDir, env)` for tests and `split`; `ANZUELO_ROOT` names the project outright.
      Added to the engine file list in tools/new-project.mjs so upgrades copy it.)
- [x] Test first: a self-test builds a temp project with the engine in `.anzuelo/engine/` and asserts the three roots;
      it fails before the module exists. (In tools/hooks/v2/selftest.mjs, which the chain runs first.)
- [x] Run `node tools/hooks/selfcheck.mjs`. (Tags v2, engine, upgrade, new-project: all pass; the full run goes with
      the next batch's frozen chain.)

### Task 2: every path through the module
**Files:** `tools/hooks/hooks.mjs`, `tools/hooks/v2/*.mjs`, `tools/audit.mjs`, `tools/packs.mjs`, `tools/skills.mjs`, `tools/starter.mjs`, `tools/hooks/wire.mjs`, `skills/*/scripts/*.mjs`
**Uses / provides:** uses Task 1
- [x] List every path builder (Context grep) into `.cache/paths-inventory.txt`, tagged engine, project or local.
      (2026-11-08: 457 sites; they hang off 14 roots, tagged in `.cache/paths-roots.md`. The bulk is hooks.mjs `abs()`,
      260 sites, used for both engine and project files: each needs its own tag when converted.)
- [x] Convert `hooks.mjs` and `v2/` (state files, runbooks, skills, config, records).
      (2026-11-08: one classifier in paths.mjs, `kind(path)`, instead of 260 hand tags: `abs()` asks it, so each call
      site kept its project-relative name. engine = tools, packs, library, .githooks; project = changelog, brief,
      decisions and anything unknown; local = the rest of docs, state, config, .cache, .starter, DIRECTORY.md,
      SETUP-PROMPT.md, the pack's screenshot tool; both = skills, playbooks, checks, starter runbooks, AGENTS.md,
      requirements.json, packs-registry.json. Writes go through `absw()` (local). `rel()` maps any root back to the
      project-relative name. v2 lib uses the same resolver only in the split layout, so replay tools aimed at another
      folder behave as before. The engine's scripts ignore an inherited ANZUELO_ROOT.)
- [x] Convert `audit.mjs`, `packs.mjs`, `skills.mjs`, `starter.mjs`, `wire.mjs`, skill scripts.
      (audit goes through hooks `abs()`; wire.mjs only finds engine files here, its new wiring is Task 3; the pack
      prune and restore of `packs/` and `library/` do nothing in the split layout, where they are the engine's.)
- [x] Runbook and skill lookups read engine and local both, local winning on a name clash.
      (v2 selftest: a resolver test, and a project with the engine in `.anzuelo/engine/` where the reminder names a
      local runbook and an engine one and the turn record lands in `.anzuelo/local/`. Both fail on the old code.)
- [x] Selfcheck runs its scenarios in both layouts; both pass. Trial and audit pass in the starter.
      (2026-11-08, changed: the 1,681 scenarios write their fixtures under one folder (thousands of literal paths),
      so they run in the starter layout only. The split layout gets its own scenario, `layout-split`: every tracked
      file sorted to its root, then session, reminder, a guard, sync and the full audit run from `.anzuelo/engine/`;
      sync leaves the engine unchanged and state lands in `.anzuelo/local/`. Assumed: one split scenario now, the
      full port when Task 6 really moves the files - cost if wrong: a path missed outside what the scenario touches.
      It found three real bugs, fixed: audit walk, audit links, git hygiene.)
- [x] Run `node tools/hooks/selfcheck.mjs`, `node tools/trial.mjs` and `node tools/audit.mjs`. Expected: 0 failed in each.
      (frozen copy of eae150d: v2 197/197, selfcheck 1681 passed, trial 143/143, audit PASS; pushed with 89ac2a2.)

### Task 3: wiring through local settings
**Files:** `tools/hooks/wire.mjs`, `tools/starter/gitignore.project`, `tools/hooks/selfcheck.mjs`
**Uses / provides:** uses Task 2; provides the wiring Task 4 calls
- [x] `wire.mjs` writes `.claude/settings.local.json` hooks pointing at `.anzuelo/engine/tools/hooks/hooks.mjs`,
      `CLAUDE.local.md` importing `@.anzuelo/engine/AGENTS.md` and the local rules file, the `.claude/skills/` mirror,
      and `.codex/hooks.json`; it adds the `.gitignore` block once. A project's own `.claude/settings.json` hooks are
      left alone.
      (2026-11-08: the local rules file is `.anzuelo/local/AGENTS.md`, imported only when it exists. The block also
      lists `.agents/skills/` (the Codex mirror). git's core.hooksPath points at `.anzuelo/engine/.githooks`. No
      CLAUDE.md copy, no twin sync, no Gemini settings and no new `.obsidian/` in this layout. The block lives in
      wire.mjs (`GITIGNORE_BLOCK`), so `gitignore.project` stays the old layout's template. The audit's twin and
      wiring sweeps read the local files here.)
- [x] Test: in a temp project, `git status --porcelain` after wiring lists only `.gitignore`.
      (selfcheck `layout-split`: a committed project with its own Stop hook; after wiring twice, status is
      `M .gitignore` alone, its settings.json is unchanged, and the hooks and audit pass from the engine.)
- [x] Run `node tools/hooks/selfcheck.mjs`. Expected: 0 failed, the wiring test included.
      (2026-12-08: the full old suite runs in every release chain; chain A passed on 94f54c7, chain B fail=0.)

### Task 4: install, setup and the private-repository question
**Files:** `tools/starter.mjs`, `SETUP-PROMPT.md`, `skills/project-bootstrap/SKILL.md`, `tools/hooks/hooks.mjs` (setup gate)
**Uses / provides:** uses Task 3
- [x] `starter.mjs install` clones the engine into `.anzuelo/engine/` and wires it.
      (2026-11-08: run from the starter: `install "<folder>" [--private yes|no]`. It clones the starter's committed
      HEAD and points origin at the starter's own origin. The templates come from new-project.mjs in a scratch folder,
      sorted by kind(): project records only where missing, the rest into local; AGENTS.md is not copied, so the
      engine's rules keep getting upgrades. Name refills never touch an engine file, which would copy it into local.)
- [x] Setup (SETUP-PROMPT.md, project-bootstrap) and install ask once: keep the files made for this project in a
      private git repository of their own (history and backup, never in the project's pushes)? Yes runs `git init`
      in `.anzuelo/local/`; no leaves a plain folder and says it has no backup. The answer is recorded in
      `.anzuelo/local/config.json`. Creating a remote for it is an outward action and needs its own OK.
      (`starter.mjs local-repo yes|no`; SETUP-PROMPT question 12; the setup gate in setupCompleteness.)
- [x] Test: the setup gate fails until the answer is recorded; both answers pass.
      (selfcheck `layout-split`, install scenario: an existing README is kept, the gate asks, yes makes the repository,
      no records false, and each clears the gate.)
- [x] Run `node tools/hooks/selfcheck.mjs`. Expected: 0 failed, both answers tested.
      (2026-12-08: the same release-chain run, 94f54c7.)

### Task 5: upgrades never touch what the project made
**Files:** `tools/starter.mjs`, `docs/playbooks/engine.md`, `tools/hooks/selfcheck.mjs`
**Uses / provides:** uses Tasks 3 and 4
- [x] The engine runbook and `starter.mjs upgrade` become: git pull in `.anzuelo/engine/` (an AI agent merges any
      conflict), then rewire. The upgrade review stays.
      (2026-11-08: `upgrade` and `update` both do it in this layout; `--ff-only`, and a failed pull is merged by hand
      in the engine folder. An engine folder with changes of its own stops the upgrade and says to move them local.)
- [x] Test: hash `.anzuelo/local/` and the project's files, upgrade, hash again: identical, except the wiring files.
      (DIRECTORY.md counts as generated: it lists the engine's runbooks, so it changes when they do.)
- [x] Changing a default runbook or skill (user-approved 2026-11-07): the engine keeps the defaults. Editing
      one for this project saves a copy in `.anzuelo/local/` with a `based_on: <engine commit>` line; the copy wins
      over the default. A change useful to every project also goes to the starter (`docs/starter-feedback.md`).
      (Changed: `based_on` lives in `.anzuelo/local/based-on.json`, not in the file, so frontmatter, JSON and AGENTS.md
      all work alike. `starter.mjs override <path>` makes the copy; a copy the hooks write themselves is dated by the
      file's `at` (the last install or upgrade). An Edit or Write inside `.anzuelo/engine` is refused, REQ:
      engine-readonly, and the refusal names the override command.)
- [x] After a pull, for each local copy whose default changed since `based_on`, the upgrade shows a three-way diff
      (old default, new default, the project's copy). Small improvements are merged into the copy and listed; a
      clash with the project's own change is the user's call. `based_on` is then moved forward.
      (git merge-file: a clean merge is written and listed; a clash leaves the copy, writes the merge view to
      `.anzuelo/local/.cache/merge/<path>` and keeps the old `based_on` until it is decided.)
- [x] Test: a local copy of a default runbook survives an upgrade that changes the default, the upgrade lists it for
      a merge, and the copy is used until merged. Run `node tools/hooks/selfcheck.mjs`. Expected: 0 failed.
      (selfcheck, engine-readonly scenario: one copy merged, one clash listed and kept, the guard, the hashes.)
- [x] Run `node tools/hooks/selfcheck.mjs`. Expected: 0 failed, the hash test included.
      (2026-12-08: the same release-chain run, 94f54c7.)

### Task 6: records split and docs
**Files:** `AGENTS.md`, `README.md`, `SETUP-PROMPT.md`, `DIRECTORY.md`, `docs/checks/layout-standards.md`, `docs/playbooks/engine.md`
**Uses / provides:** uses Tasks 1 to 5
- [x] Move the engine's working notes to `.anzuelo/local/` per the Assumptions; CHANGELOG, BRIEF and DECISIONS stay.
      (2026-11-08: done by `kind()` in paths.mjs, which install and every hook follow; the starter itself stays one
      folder, and the two projects move their own files in Task 7. Narrowed: only the engine's working notes go
      local (STATUS, plans, glossary, reviews, MENU, names.json, fit checklist, lessons, routines, recommended tools,
      starter feedback); the rest of docs/ (security baseline, knowledge, specs, releases) stays in the project.)
- [x] Update AGENTS.md, README, SETUP-PROMPT.md, DIRECTORY.md (generated), the engine runbook, layout standards.
      (DIRECTORY.md needed no change: it is generated from the runbooks.)
- [x] Full chain on a frozen copy: selfcheck, trial, audit.
      (frozen b66de1f: v2 197/197, selfcheck 1684 passed, trial 143/143, audit PASS; pushed with b727d84.)
- [x] Run `node tools/audit.mjs` and `node tools/writing-check.mjs AGENTS.md`. Expected: 0 failed, writing PASS.

### Task 7: move the two projects (no migration command)
**Files:** none in the starter; each project moves its own files
**Uses / provides:** uses Task 6
- [x] Commit and push the engine (push needs the user's OK at that time).
      (b727d84, under the user's push OK for this session; both linked copies fast-forwarded.)
- [x] Send each project's session the exact move steps; each moves its own files, keeps its own hooks, runbooks and
      skills, runs its checks and reports totals.
      (2026-11-08: sent to both. The steps include a clean-tree check, a backup tag, a one-command rollback, tests and
      audit before and after with counts compared, a transcript probe that the reminder and the end check fire from
      `.anzuelo/engine`, the private-repository question to the user, and no push without the user's OK.)
- [x] Confirm in each: `git status` shows no engine files, and a work turn gets the reminder and the end check.
      (2026-12-08, read-only, all four projects on this layout: `git status --porcelain` lists no engine file and git
      tracks nothing under .anzuelo/; each one's latest session shows the reminder (3 to 31 times) and the end check
      (15 to 64 times).)
- [ ] In each project, run `git status --porcelain` and its own selfcheck. Expected: no engine files listed, 0 failed.
      (2026-12-08: git status part met, as above. The selfcheck part is left to the post-upgrade check, which runs
      each project's v2 self-test at the next upgrade (released in 1d); running it from here would write into
      other sessions' projects.)

### Task 7b: a dev-only move script, for projects the owner approves (oversight, 2026-12-09)
Parked (oversight, 2026-12-09): nothing is built until the owner approves a project to move; a tool with no approved
use costs usage for nothing.
Users still get no migration command: the script lives in tools/starter/ and never ships to projects; each project's
own session runs it. Scope: the two projects this Task 7 names, which are already on .anzuelo/engine (confirmed
2026-12-08), so nothing is approved to move today. The other folders still on the old layout (2 git repositories, 2
folders without git) are listed for the owner in tools/starter/STATUS.md, as counts only, and move only on the owner's
word.
Unparked (2026-12-13): the owner said yes to moving the 4 old-layout folders after the weekly reset (relayed by the PC
orchestrator); the apply still waits on the owner's own sentence in the coding session's window. Design, revised
2026-12-13 after two reviews of 7f076be (one read the code, one ran a plain remove + install on a scratch fixture);
the first draft was wrong on config.json (--remove keeps it) and on folder-level keeps:
- Order: already-moved check, backup, inventory, `new-project.mjs <folder> --remove`, `starter.mjs install <folder>`,
  carry over, tidy, prove. It reuses the two commands and corrects what each assumes about a folder that is neither new
  nor adopted.
- Already moved (`.anzuelo/engine` present, no `tools/hooks/hooks.mjs` at the root): says so, exits 0, changes
  nothing. Neither command handles a second run (install exits 1 when the engine exists, --remove when it doesn't).
- Backup: a tarball of the whole folder, .git included (restores bytes, refs and hooksPath), outside it; a git tag too.
  Rollback, printed before any change and run by itself on any failed step or proof: the folder renamed aside, the
  tarball unpacked into a fresh one, and what the install made outside the folder deleted (its state folder under
  the profile, when stateOutside is on).
- Edited engine files, found by comparing EVERY engine file (new-project.mjs ENGINE: runbooks, checks, skills with
  their references and scripts, .githooks, tools/*.mjs) with the text the starter shipped (shippedTexts), not only a
  "## Project lessons" heading. Each one, before --remove, becomes a local copy through one mechanism:
  `starter.mjs override` semantics into `.anzuelo/local`, its edit kept. No shipped text available (no starter .git):
  the move refuses. An edited engine code file (tools/*.mjs, tools/hooks/*, .githooks: no local-copy mechanism exists
  for code) makes the move refuse and name it; the project decides what to do with that edit first.
- The project's own runbooks, checks and skills (in docs/playbooks, docs/checks, skills, not engine files) stay in
  the project, tracked as before, through `keepInProject` (a skill folder with no engine file in it kept whole), and
  paths.mjs listAll lists kept files inside a shared folder from the project too, so the generator, DIRECTORY.md and
  the routing see them. (Changed 2026-12-13, reviewers' option B: moved into `.anzuelo/local` they left the project's
  clones and pushes.)
- Edited engine data files (tools/hooks/*.json other than config and requirements, such as defaults.json) are named in
  the dry run and the report as dropped; the backup keeps them. Files git tracks under .cache (an app's own) stay;
  files git does not track stay out of the move commit. A merge, rebase or cherry-pick in progress, or a detached
  HEAD, makes the move refuse. Any error after the backup, a thrown one included, rolls back.
- Moved into `.anzuelo/local`, the stale project copies then deleted: `tools/hooks/config.json` and
  `tools/hooks/requirements.json` (--remove keeps them, and the engine would read a fresh template in
  .anzuelo/local, so the project's declared checks would stop applying: paths.mjs resolver), `tools/starter/runbooks/`
  and `tools/packs-registry.json` when the project has them.
- State and work log: `tools/hooks/state/` (from --remove's backup) and the `.cache` work log go to the path the new
  layout reads: `.anzuelo/local`, or the outside state folder when stateOutside is on. stateOutside stays off for a
  moved project (its state was inside before), unless the project's own config says otherwise.
- Tracked notes and records stay in git and stay read: the records through `recordPaths` (BRIEF, CHANGELOG,
  DECISIONS, security, foundation; paths.mjs RECORDS), the other engine notes through `keepInProject` naming exact
  files (STATUS, glossary, menu, names, lessons and the rest the project has) plus `docs/plans` and `docs/reviews`
  as folders (reviewed 2026-12-13: the session notice, the audit and plan-tasks.mjs see a kept folder's plans). One
  engine default sits in docs/plans: its README.md (new-project.mjs ENGINE_IF_MISSING; the plan skill and fit.mjs
  read it, and a kept path has no engine fallback), so the move writes the template README.md into the project when
  it is missing. Plans already in `.anzuelo/local/docs/plans` would go unseen once the folder is kept: the move
  refuses and names them. Never a folder of runbooks, checks or skills: kept as a folder, a deleted default
  (research.md) resolves into the project and its readers break.
- Setup does not restart: everything install adds to an adopted folder is undone when the project was set up already
  (starter.mjs install, the adopted-app block): the `adopted` date, light, records:false, appGates, the suspended
  a11y check, `.starter/original-files.txt` and the SETUP-PROMPT.md copy. pre-install.json gets fresh:false and the
  change log says "moved", not "installed". config.json is compared before and after: only the intended keys change.
- Rules load once: the root CLAUDE.md copy goes, and AGENTS.md loses the old copy of the engine rules (compared with
  the shipped AGENTS.md first: an edit the project made to the rules part is reported and kept, never dropped). The
  root AGENTS.md holds the rules inline in a marked block (`<!-- anzuelo:rules -->`) that each sync rewrites from the
  rules in use (a local copy wins), because Codex reads only the root file and follows no import; the project's own
  text there is never touched. Block only, the file is per machine and kept out of git (an ignore line under the
  engine's mark); with the project's own text it is the project's file. `starter.mjs uninstall` takes the block out
  (a block-only file goes, with its ignore line). Fresh installs get the same block. The old root DIRECTORY.md goes (the
  engine makes it in .anzuelo/local). Codex: `.codex/hooks.json` is rewired to `.anzuelo/engine` (install keeps the
  old file but does not update it); a failed wire or unreadable file rolls back, and the proof checks the project's
  own Codex hooks are all still there.
- Proof: a hash of every project file before and after, leaving out .cache, the lines --remove and install write to
  DECISIONS.md, and the expected deletions (the engine files and the moved files above); identical, or it rolls back.
  The agents' folders are hashed too: only the engine's wiring files (.claude/settings*.json, the skill mirrors,
  .codex/hooks.json, CLAUDE.local.md) and skills generated from the project's runbooks may change, and the report
  names them. Every file moved into .anzuelo/local is checked byte for byte as it lands.
  Then the audit and the v2 self-test after, failures compared with before. The expected tracked deletions are
  committed in the project's git as their own commit, separate from anything else.
- Left for the project's session, listed in the report: any AGENTS.md rules edit kept, and the move commit to review.
- [x] Dry run first, by default: lists the engine files to move, each engine file the project changed (compared with
      the starter commit it was made from), and what it would keep as a local copy; writes nothing. `--apply` moves.
- [x] Refuses `--apply` without a backup: a git tag in a git repository, a tarball outside the project otherwise; it
      prints the one-command rollback before it changes anything.
- [x] Keeps the project's edits: each changed engine file becomes a local copy (`starter.mjs override`) before the
      engine files are removed and the engine is installed in .anzuelo/engine and wired.
- [x] Proves the move: a hash of every non-engine file before and after (identical), the audit and the v2 selftest
      before and after with counts compared; it stops and rolls back on a difference.
- [x] (2026-12-13: the v2 move test runs a plain remove-then-install on the same fixture beside the move and requires
      it to lose the edits; it does: the edited engine runbook and skill script, the hook setting, the project check
      and the records are gone. The test also fails on the move script with its carry-over and proof sections cut.)
      Test: a fixture project with one edited runbook and one edited hook config; after the move both edits survive
      as local copies; the same test fails on a plain move (engine files removed, nothing kept).
- [x] Tests, each failing first (oversight's review, 2026-12-13): an edit outside "## Project lessons" (a skill's
      script) with no starter .git (refused) and with one (kept as a local copy); a requirements.json check still
      applying after the move; no adopted-app default and no setup after the move; a second run exits 0 and changes
      nothing; a failure forced mid-move rolls back to identical bytes, refs, hooksPath and no outside state folder;
      a project without docs/plans/README.md ends with it in place and the plan skill's link resolving; a plan already
      in .anzuelo/local/docs/plans makes the move refuse and name it.
- Done (2026-12-13, release candidate ba6f5c28, two clean release pairs): the boxes ticked above are met by
  tools/starter/move-to-anzuelo.mjs (dry run by default; tarball plus tag before `--apply` with the rollback printed;
  edited engine files kept as local copies; hashes, the audit and the v2 self-test before and after, rolled back on a
  difference) and its four v2 tests (kept edits and own runbooks, plans README, no setup or adopted defaults, a second
  run changes nothing; the dry run's report and one plain commit; forced failures and thrown errors roll back to
  identical files, refs and hooks path; refusals, a plan already in .anzuelo/local and a starter without git
  included). Open: the real moves, which wait on the owner's own sentence.
- [ ] Later, once every project the owner approved has moved: the audit's old-layout warning becomes a failure outside
      the starter (with its test).
      (2026-12-16 triage: not met. Of the 6 watched projects, 4 have the engine in .anzuelo/engine and 2 still in their
      own tools/ (checked by folder only); those 2 are the real moves above, which wait on the owner's own sentence.)

### Task 8: nothing of the starter outside .anzuelo/ (2026-11-12, the user's rule via oversight)
Changes Task 6's choice: the project records the starter makes (docs/BRIEF.md, docs/CHANGELOG.md, docs/DECISIONS.md,
docs/security.md, docs/foundation.md) also go to `.anzuelo/local/`, so an established app's own CHANGELOG or docs never
collide or mix with them. Assumed: a project already installed with them in its own folder keeps reading them there
(no forced move); new installs put them in `.anzuelo/local/`.
**Files:** `tools/hooks/paths.mjs`, `tools/starter.mjs`, `tools/audit.mjs`, `tools/hooks/setup.mjs` (adoption review),
`tools/hooks/selfcheck.mjs`
- [x] (done 2026-11-12 in 0fd5872, tests in 7868fdb; ticked 2026-12-08) paths.mjs: the records are local; read from the project only when the project's own copy is the one in use
      (older installs), and config `recordPaths` maps a record to the project's own equivalent (such as
      `"docs/CHANGELOG.md": "CHANGELOG.md"`). Test: a fresh install has none of them outside `.anzuelo/`.
- [x] (done in 0fd5872, test in 7868fdb) Install: `.anzuelo/` is ignored through `.git/info/exclude`; `.gitignore` is touched only with `--gitignore yes`
      (the user agrees at install). Test: git status after install shows nothing.
- [x] (done in 0fd5872: setup.mjs proposes the project's own CHANGELOG, decision records or SECURITY.md) Adoption review: where the project has its own CHANGELOG, docs/ or decision records, one item proposes using it
      (`recordPaths`) instead of a second one. Test.
- [x] (done in 0fd5872: the audit fails an untracked engine record in the project's folders) Audit: an installed project has no starter-made file outside `.anzuelo/` except the wiring (CLAUDE.local.md,
      git-ignored host settings, skill mirrors) and an agreed `.gitignore` line. Test that it fails on a stray record.
- [x] (2026-12-08 on Linux, app-port: tools/starter/trials/adopt-large.mjs on a copy of a large public app repository,
      a real headless setup session: ADOPT-LARGE PASS 12 of 12, the adoption review written, 3.2 min; the 2026-11-14
      Windows run had failed only that item) Then the adoption trial's agent part on the public-repo copy (v2, `.anzuelo` layout).
