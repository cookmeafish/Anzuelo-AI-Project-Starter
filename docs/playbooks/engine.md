---
name: engine
summary: Install, upgrade or remove the <!--name:STARTER_NAME-->Anzuelo<!--/name--> engine, and change its hook settings, including when the agent host refuses the change
triggers: upgrade the engine, upgrade the starter, update the starter, newest starter, new starter release, starter update, install the engine, install the starter, add the starter to, remove the engine, uninstall the engine, take the engine out, uninstall the starter, remove the starter from, hook setting, hook settings, engine setting, engine settings, change a hook setting, turn off a hook setting
menu: E6
checks: core: upgrade-review, permission-respected
reuse: none - project-specific: the engine's own install, upgrade and removal tools
---
# Playbook: install, upgrade or remove the engine

**Use when:** the engine goes into a folder, gets a newer version, comes out, or one of its settings
(`tools/hooks/config.json`) changes. **Not when:** a first-session setup interview (project-bootstrap skill), a pack or
library skill (`project.md` §8 and §10).

Words used here: the **starter** is the folder the engine comes from; the **linked copy** is the starter folder this
project upgrades from (`node tools/starter.mjs status` prints it); a **development copy** is a starter folder with a
`.starter-dev` file, which projects never upgrade from.

## Steps
### 1. Before any of them
- Commit the project's own work first (`git status` shows nothing to commit), so the engine change is its own commit
  and can be undone alone. Not a git repository: say so in the answer and go on; upgrade and removal back up every file
  they replace or remove under `.cache/`.
- An upgrade notice is acted on, never parked on the user: committing the project's own work locally (no push) and the
  upgrade (dry run, upgrade, self-test, its own commit) are local and reversible, so they need no extra OK. Pushing,
  publishing, deleting the user's data and anything outward still do. A tool call the host's permission settings
  refuse stays the user's to run: say so in one line, never work around it. Lesson (2026-11-15): a session answered an
  upgrade notice with "needs the user's OK first" over its own uncommitted files, and the upgrade waited.
- For install, upgrade and removal, run the command with `--dry-run` first (`new-project.mjs`, `starter.mjs update`,
  `starter.mjs upgrade`, `starter.mjs uninstall`). Stop and ask the user if the list names a file the project wrote
  itself (anything outside `tools/`, `skills/`, `docs/checks/`, `docs/playbooks/` and the agent folders).

### 2. Install
From the starter's folder (a project without the engine has no tools for this):
`node "<starter>/tools/new-project.mjs" "<folder>"`. An empty folder becomes a new project; a folder with files is
adopted (no file of it is overwritten); a folder that has the engine is upgraded (§3). Then follow
`skills/project-bootstrap/SKILL.md` in that folder.

**Moving an established project's engine into `.anzuelo/`** (`starter.mjs install "<folder>"`): first find what the
project's own code reads by path (its hooks, scripts, app: runbooks, checklists, status, menus). List those paths in
`.anzuelo/local/config.json` as `"keepInProject": ["docs/playbooks", "docs/STATUS.md", ...]` (a file or a folder)
before the install. Kept paths stay where they are, are read from there, and are written there, so the project's
readers keep working. Without the list they move to `.anzuelo/local/` and every such reader breaks.

### 3. Upgrade
**With the engine in `.anzuelo/engine/`:** `node .anzuelo/engine/tools/starter.mjs upgrade` is a git pull there, then
the wiring is made again. It never writes the project's files or `.anzuelo/local/`, except to merge a default's new
change into this project's copy of it. A copy whose lines meet the default's is listed for the user (the merge view
is in `.anzuelo/local/.cache/merge/`), and the copy stays in use until it is decided. A failed pull is merged by hand
in `.anzuelo/engine/`, then the upgrade runs again. To change a default runbook, skill, checklist or the rules for this
project, run `node .anzuelo/engine/tools/starter.mjs override <path>` and edit the copy in `.anzuelo/local/`; the
engine's own files are never edited (REQ: engine-readonly). The upgrade review below still applies.

**Otherwise:** `node tools/starter.mjs update` pulls the newest starter into the linked copy, then upgrades. It stops when that copy
has local changes: rerun with `--keep-local` to keep them on top, or ask the user. To upgrade from the linked copy as it
is: `node tools/starter.mjs upgrade`. No link: `node tools/starter.mjs link "<starter folder>"` first. Run nothing
else in the project (no sync, no runbook edits) until the upgrade prints its result.
- Only engine files are replaced (hooks, tests, audit, tools, core skills, core runbooks and checklists). The
  project's content is never touched, and an engine skill or runbook keeps the triggers and "## Project lessons" it
  added. Pack and library files are refreshed only where this project never edited them.
- A check that passed before and fails after rolls the whole upgrade back. Fix what the listed checks report and
  upgrade again; use `--accept-findings` only when each listed check is a new, stricter check the project should meet
  (then fix them next).
- It writes `## Upgrade review (date)` into `docs/DECISIONS.md`, one line per item. **You decide; the user only sees a
  summary.** End each line with the decision: `adopted - Worth it: <gain> / <cost>` (then really add it), or
  `declined - <why>`. The `fit:` line: decide each new `?` row in `docs/fit-checklist.md` (add, skip, or `later - when:
  <condition>`, with its reason) until `node tools/fit.mjs check` passes, then end the line with `decided`. The
  self-test line: the upgrade ran it; if it is not `passed`, run `node tools/hooks/v2/selftest.mjs` (and, if a parity
  check matters here, `node tools/hooks/selfcheck.mjs --tags <tag>`) and end it with `passed`. Never the whole
  `selfcheck.mjs` in a project: the starter's release chain ran it, and its file churn slows the machine. Ask the user only about what is truly
  theirs (money, privacy, outward actions), in one question with choices. Tell the user in one line
  (`node tools/fit.mjs summary`).
- An optional check new in this upgrade (a setting in `tools/hooks/config.json`, such as `quoteCheck`) stays off. Name
  it to the user in one line: what it does, your recommendation for this project and why. While on, it runs every time.
- **The project's own checks**, only if `node tools/hooks/hooks.mjs own-checks` lists entries (the entries in
  `tools/hooks/requirements.json` the project wrote, not the ones the starter ships, which the upgrade manages): the
  end check does not run them. First `node tools/always.mjs convert`: it writes each one it can into
  `docs/checks/always.md` (read every turn) and lists the rest, and the audit fails while any is left. Then each
  listed one becomes a checkable "Done when" line on the runbook of the task it guards
  (`(file: ...)`, `(ran: ...)` or `(answer: ...)`, with `(when ...)` if it fits only some turns; project-rule step 5)
  or a test in the project's suite. Count them before and the converted lines after, give each one not converted its
  reason in the upgrade review (a guard in `config.json` already covers it, or it was pure judgment), then remove the
  converted entries. Every rule stays enforced, and nothing runs during work (2026-11-07).
- **Runbooks a user asked to always apply** (new 2026-12-16: a trigger phrase no longer forces its runbook; it puts it
  first on the menu, and the end check holds the runbook once it is opened). List, in one line, the project's own
  runbooks whose triggers a `docs/checks/user-requirements.md` row ties to them with "always", "must use" or "every
  time"; ask the user which keep forcing, and add `force: true` to the front matter of each one they name. Never add it
  unasked: the menu routes the rest.
- **Runbooks that answer questions from sources** (a knowledge base, notes, the web): add `(evidence)` to the item
  about sources in each one that lacks it (runbook-create step 3 says what it checks). Without it, a question routed
  there is not held to the runbook or checked for evidence. Report the count added and the count of answer runbooks
  (totals only). Keep the project's own wording of the item (2026-11-08). A project's own hook that already checks
  answers (outside `requirements.json`) is converted only when its sessions show the engine's marker is faster or uses
  fewer tokens per answer turn and checks no less; otherwise it stays, with its reason in the upgrade review.
- **Private text already in tracked files** (the publish check is new to the project): run
  `node tools/hooks/publish.mjs --move-list`. It lists each place with its private target and counts the earlier
  commits that hold refused text (places and counts only). Show the list, then move files one by one, each only with
  the user's OK: the whole file into the private half, or its private part into a private note (`--new-note`) with the
  tracked file keeping the generic part and the link. Run it again after the moves. Moving does not clean the history:
  say so, and leave rewriting history to the user.
- **Engine rule wording is part of the upgrade, not a project rule change:** an engine rule still worded as an earlier
  release shipped it gets the new wording. The user made the engine's rules the default for every project (2026-11-15),
  so keep them in the upgrade commit. Say in one line which rules changed; the user may reword or remove any of them
  afterwards like any rule. A rule the project reworded is never overwritten: its newer wording is a review item. Lesson (a project, 2026-11-15): a session restored the refreshed rules and asked again, reading the old
  "adopted by hand" note as current.
- Commit the upgrade (§1) and say in the answer what changed for the user (the starter's changelog lines it printed).

### 4. Remove
Goal: the engine leaves, and everything the project made keeps working: its own hooks, skills, scripts, runbooks,
checks and records.
1. Ask the user first, in one line: removing changes how every later session works. No → stop.
2. Commit the project's work (§1), and note what works today: the project's own test command and its own hooks (the
   entries in `.claude/settings.json` or `.codex/hooks.json` that do not run `hooks.mjs`), and its skills
   (`skills/`, plus `.anzuelo/local/skills/` with the engine in `.anzuelo/`).
3. Dry run, and read every line:
   - Engine in the project: `node tools/starter.mjs uninstall --dry-run` (needs the starter link; without one,
     `node tools/starter.mjs link "<starter folder>"` first).
   - Engine in `.anzuelo/`: `node .anzuelo/engine/tools/starter.mjs uninstall --dry-run` (no link needed).
   `kept` lines are engine files the project's own code or hooks use (they stay, with what they load) and engine
   runbooks or skills the project changed. `restored` lines are the project's files coming back from `.anzuelo/local/`.
   A `check` line names project files that still point at `.anzuelo/`: fix each one after the removal (to the restored
   path), or before if it would break the removal.
4. Run it without `--dry-run`. Only the engine's own hook entries go; the project's hook commands, other settings and
   git hooks of its own stay. Everything removed is backed up in `.cache/engine-removed/<time>/`.
5. The rules: AGENTS.md (and CLAUDE.md, its copy for Claude Code) still describe the engine. Keep the project's own
   part (its brief, standing preferences, project rules), remove the sections about the engine (hooks, runbook routing,
   the engine's hard rules the project does not want), and make CLAUDE.md a copy of the result. Show the user the
   sections to remove before removing them.
6. Verify: run the project's own test command and one of its own hooks by hand; both behave as in step 2. List
   `skills/` and the agent folders (`.claude/skills/`): the project's own skills are all there.
7. Tell the user where the backup is and the command printed to put the engine back.

### 5. A setting
- Read it: `node tools/hooks/hooks.mjs setting <key>`. Each key and what it does are in `tools/hooks/SETTINGS.md`, its
  default in `tools/hooks/defaults.json`. Values are JSON: `true`, `3`, `"text"`, `["a", "b"]`.
- Change it: edit `tools/hooks/config.json` yourself, then add a line to `docs/DECISIONS.md`:
  `<date>: setting <key> = <value> - <why>`.
- **The agent host refuses the edit** (the edit tool returns a denial instead of a change, such as Claude Code's
  safety check on an agent changing its own hooks' settings): don't write it any other way. The `setting` command with
  a value is the user's, never yours. End the answer with what it does in plain words and one line per setting for the
  user to paste: `! node tools/hooks/hooks.mjs setting <key> <value>` (in Claude Code the `!` runs it in this session;
  in another agent, in a terminal). On the next turn, read it back and add the DECISIONS line.

## Done when
- [ ] The project's own work was committed before the engine change, and the change is its own commit, or the answer
      says why not (judgment: whether the project keeps git history is the user's call) (when ran: starter\.mjs upgrade [^-]|starter\.mjs upgrade$|starter\.mjs update [^-]|starter\.mjs update$|starter\.mjs update --keep-local|starter\.mjs uninstall [^-]|starter\.mjs uninstall$) (ran: git commit).
- [ ] A reply to an upgrade notice comes after the upgrade ran, the project's own uncommitted work committed first, not a
      stop to ask (a refused tool call is said plainly instead) (when tool: ^SendMessage\b.*upgrad) (ran: starter\.mjs upgrade [^-]|starter\.mjs upgrade$)
- [ ] Every check the project wrote in `requirements.json` became a "Done when" line or a test, or has its reason in
      the upgrade review (judgment: which runbook a rule belongs to) (when ran: own-checks).
- [ ] An install ended with the project-bootstrap skill started in that folder (judgment: setup is its own interview) (when ran: new-project\.mjs).
- [ ] After an upgrade the v2 self-test ran and passed (ran: v2[\\/]selftest\.mjs|selfcheck\.mjs --tags) (when ran: starter\.mjs upgrade [^-]|starter\.mjs upgrade$|starter\.mjs update [^-]|starter\.mjs update$|starter\.mjs update --keep-local).
- [ ] An upgrade's review lines each end with a decision (hook: upgrade-review) (when ran: starter\.mjs upgrade [^-]|starter\.mjs upgrade$|starter\.mjs update [^-]|starter\.mjs update$|starter\.mjs update --keep-local) (file: docs/DECISIONS.md).
- [ ] A removal was asked first, and the answer says where the backup is and how to put the engine back (judgment:
      plain wording for the user) (when ran: starter\.mjs uninstall).
- [ ] A removal ran its dry run first, and after it the project's own test command ran and passed (ran: uninstall --dry-run) (when ran: starter\.mjs uninstall$|starter\.mjs uninstall [^-]).
- [ ] After a removal, every `check` line it printed is fixed, AGENTS.md and CLAUDE.md keep only the project's own
      rules, and the project's own hooks and skills were shown to still work (judgment: which rules are the project's) (when ran: starter\.mjs uninstall$|starter\.mjs uninstall [^-]).
- [ ] A changed setting has its DECISIONS line; one the host refused went to the user as the line to paste, never
      written another way (hook: permission-respected) (when file: tools/hooks/config.json) (file: docs/DECISIONS.md).
- [ ] The answer ends with a Finished section: what changed, each file's path, what was not verified (hook: finished-summary) (answer: Finished).
- [ ] An upgrade gave every runbook that answers questions from sources an `(evidence)` item, and the answer gives the counts (when ran: starter\.mjs upgrade [^-]|starter\.mjs upgrade$|starter\.mjs update [^-]|starter\.mjs update$|starter\.mjs update --keep-local) (answer: answer runbooks?).

## Pitfalls
- 2026-10-27: an upgrade ran on top of a session's 27 uncommitted files, so the two could only be committed together.
- 2026-10-29: an upgrade run from another folder while a session was working in the project rolled back (its timing
  check ran under that session's load), and 9 of the project's files could not be put back exactly because the session
  was still writing them. Before upgrading a project from outside, check for a session working there (the host's list
  of sessions) and hand the upgrade to it.
- 2026-10-27: the host refused a settings edit, and the agent told the user to open config.json and add a line by
  hand; the user had to take it to another session. The one line to paste (§5) is the whole fix for the user.
