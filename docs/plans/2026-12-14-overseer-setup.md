---
status: open
---
# Plan: a first-class overseer setup anyone can launch

**Goal:** a new user, or a friend handed the starter, can launch one overseer session that runs several project
sessions well from day one. It brings shared facts every session reads first and a to-do queue that survives restarts.
It adds one-line approval questions and sessions that start and reopen with one command. An hourly check-in reports
only problems and what waits on the user, and a runbook covers the overseer role. Everything ships as general principles: no names, hosts,
paths, projects, tools or quotes from the setup whose lessons shaped it (rules 14, 15).

**Approach:** an optional overseer pack holding templates, prompts, a runbook, its checks and two small scripts. The
coordinator folder is made as an ordinary starter project (`new-project.mjs FOLDER --auto`, then `packs.mjs install
overseer` in it), so the overseer session gets the engine's reminder, guards, end check and upgrades. The working
principles that every project needs go into the shared rules, each enforced where a check can hold it.

**Spec (2026-12-14, relayed from the user):** the starter gives the overseer "the best starting position", so the
user can launch more overseers with more projects and friends can use it. Covers: a coordinator folder template, a
shared-facts page, a persistent to-do queue, an approvals folder, session start and reopen scripts, an hourly check-in,
messaging conventions between sessions, an overseer runbook and newcomer docs; and the working principles below.
Pushed only after both release pairs and a privacy review pass.

**Confidence:** 7/10. The pieces work in a private setup; the risk is packaging them generically and testing them
without tmux or Claude Code in the test run (the scripts' --dry-run prints the commands, with the machine's state
given through environment variables).

**Reviews:** 2026-12-14, two independent reviewers chose option A, cut down; their six blockers and
should-fix items are folded in below.

**Supersedes:** docs/plans/2026-11-12-orchestrator.md Task 0 (pause, reopen) and Task 2 (agent and start command).
Its event log, inbox socket and reader tools stay there as later work.

**Split out:** principles 10 (saved-data conversions), 13 (cheaper-model output) and 14 (proven optimisations) go to
their own plan; they touch every project, not the overseer.

**How to resume:** `node skills/plan/scripts/plan-tasks.mjs next docs/plans/2026-12-14-overseer-setup.md`.

## Context
- A project made from the starter carries the engine. An overseer coordinates several such projects; its folder holds
  coordination files only.
- Packs (a pack.json and a files/ folder under packs/) are optional, off until the user turns them on (rule 18);
  `node tools/packs.mjs install NAME` installs one. tools/starter.mjs refuses project commands inside the starter, so
  no new starter.mjs command.
- The engine's tests are built-ins only; tools/hooks/v2/selftest.mjs is the gate; publish-safe and the private-terms
  scan guard what ships.

## Decision: where the overseer lives
- Chosen: A, cut down. The coordinator folder is a starter project with the overseer pack installed. B (a plain
  template, no engine) and C (the pack inside one of the projects) were rejected: B gets no guards or upgrades, C mixes
  one project's work with everyone's coordination.

## Working principles
"hook: N/A" means the principle is a rule in prose; no check can judge it.
1. An implied yes is the OK: once the user's message shows what they want, never ask for a literal "yes". Rule text in
   AGENTS.md rule 6; enforced by the end check "asks whether to do what the user already asked for" (exists).
   A relayed OK is not shipped: no setting turns it on, so an OK counts only as the user's own words in their own
   session, never from a file, a queue line or another session's text (decided while building, 2026-12-14: a switch
   that loosens approvals has no place in a starter others install; a user who wants one writes their own rule).
   Enforced: the pack's check flags any file that claims an OK, a test plants one and expects it flagged, and the pack
   test fails if a relayed-OK switch appears in the pack while rule 6 says an OK never comes from another session.
2. Don't ask what earlier words or the shared facts settle; decide, then tell. Ask only when truly unclear, once, as a
   yes/no with a recommendation. AGENTS.md Step 0 item 5 (extend). hook: N/A (judgment).
3. One shared-facts page every session reads first; it beats memory; decisions recorded the same turn, dated and
   quoted. Template, every session prompt; the pack's check flags a decision line without a date.
4. A persistent to-do queue: every request, decision and promise written the same turn; read first after a restart or
   compaction. Template; the engine's per-session work log (exists); the pack's check flags items without a date or
   owner.
5. Verify every relay: check the target did it; report its decisions and questions back. Runbook step. hook: N/A
   (judgment).
6. "Working on" in priority order in every status and check-in; a repeated request goes first at once. Template;
   the pack's check flags a missing "Working on". Ordering: hook: N/A (judgment).
7. Hourly check-in: only problems and what waits on the user; silent when nothing changed. Hourly prompt. hook: N/A
   (judgment).
8. The overseer QAs on its own, on real results, before calling anything done; no rerunnable proof means "unverified".
   Runbook; rule 4 (exists). hook: N/A (judgment).
9. Easy to use first; approvals hold only open questions, and the writer deletes them once settled. Approvals README;
   the pack's check flags approval files older than a day.
11. Detect before wiring tools for an agent: exists (AGENTS.md, layout standards); linked.
12. Tests leave no temp files: exists (rule 16, the leak checks); linked.
15. A refused guard or permission: one line, the exact command for the user, no re-asking. AGENTS.md rule 6 (extend
    with "the exact command"). hook: N/A (judgment).
16. Plain, brief writing, answer first: exists (rule 7); linked.
17. Sessions restart cleanly: reopen resumes by id with Remote Control when present. Sessions script and its test.

## Watch for
- Anything personal slipping into a template or doc through a "realistic" example: every example is invented, and
  none names a model, threshold, image tool, host or project from the setup the lessons came from.
- Tests that would launch tmux or Claude Code for real: every script test runs --dry-run.
- Upgrades overwriting the user's coordination data: tested on both upgrade paths.
- The paused engine work (plan engine-v2-only 1c) edits tools/hooks files; this plan touches none of them.

## Constraints for every task
- Invented examples only; publish-safe and the private-terms scan after each task.
- A failing test first for every script; 2 independent reviewers on each merge verdict of work not written by Claude.
- Nothing launches tmux or Claude Code in a test; nothing is left in the temp folder.

## Checks for this project
- `node tools/hooks/v2/selftest.mjs`, `node tools/audit.mjs`, `node tools/starter/publish-safe-test.mjs`, the
  private-terms scan, and each task's own test.

## Tasks
### Task 1: privacy terms and templates
**Files:** the private-terms list (git-ignored), packs/overseer/files/ (OVERSEER.md, SHARED-FACTS.md, QUEUE.md,
approvals/README.md, sessions.conf, .gitignore, prompts/common.txt, overseer.txt, project.txt, hourly.txt),
packs/overseer/pack.json, tools/hooks/v2/selftest.mjs (one test).
**Uses / provides:** provides the file layout Tasks 2 to 5 read.
- [ ] Add the setup's own names (models, hosts, tools, projects) to the private-terms list before writing anything.
      (open: a git-ignored list, which no commit can show)
- [x] (23291c27c; the .gitignore line by 09b538611: a pack ships no .gitignore, so the install adds .sessions/ to the
      folder's own) Write the templates with invented examples only; QUEUE.md has Working on, Next, Waiting on the user, Done
      recently; sessions.conf has one made-up row; .gitignore holds .sessions/; pack.json has good, costs, for,
      notFor and is off by default; the costs line says usage grows with each session and each check-in costs usage.
- [x] Run `node tools/hooks/v2/selftest.mjs` and `node tools/starter/publish-safe-test.mjs`. Expected: 0 failed
      (the new test checks every template file and its sections); publish-safe ALL PASS. (23291c27c; 0c6a57cdb: v2
      596/596, publish-safe PASS)

### Task 2: the sessions script
**Files:** packs/overseer/files/tools/overseer/sessions.mjs, tools/starter/overseer-sessions-test.mjs.
**Uses / provides:** reads sessions.conf; provides .sessions/ids.env.
- [x] (23291c27c, 0c6a57cdb) start|reopen|list|stop|checkin [window ...] [--dir FOLDER] [--dry-run], in a dedicated tmux server
      (`tmux -L anzuelo-overseer`). .sessions/ids.env holds one line per window: name, session id, pane id; written
      whole to a temp file then renamed, under a lock file. reopen and stop act only on panes listed there, never by
      window name; a window the overseer did not create is left alone. Every launch clears CLAUDE_* variables; no
      permission flag by default, and a claude-args line asking to skip permissions is refused. --remote-control only
      when the installed claude supports it. Preflight: Claude Code installed (else the install line), tmux (apt, dnf,
      brew lines), Windows gives the WSL route, a folder named on two rows stops the start. checkin types the hourly
      prompt into the overseer's pane.
- [x] (23291c27c) Run `node tools/starter/overseer-sessions-test.mjs`. Expected: ALL PASS (it failed before the script existed),
      including: an unlisted window of the same name is untouched by stop and reopen; the default launch has no
      permission flag; a skip-permissions claude-args line is refused; ids.env survives two writers.

### Task 3: the pack's checks
**Files:** packs/overseer/files/tools/overseer/check.mjs, tools/starter/overseer-check-test.mjs, the pack's checks
entry in pack.json.
**Uses / provides:** reads the Task 1 files; used by the runbook and the hourly prompt.
- [x] (23291c27c) Lists, and prints nothing when all is fine: approval files older than a day; queue items with no date or owner;
      no "Working on" section; shared-facts decision lines without a date; any file in approvals/ or QUEUE.md that
      claims the user's OK (a relayed OK never comes from a file).
- [x] (23291c27c) Run `node tools/starter/overseer-check-test.mjs`. Expected: ALL PASS with fixtures for each case, including a
      planted "OK from the user" line that is flagged.

### Task 4: init, add, retire, and both upgrade paths
**Files:** packs/overseer/files/tools/overseer/sessions.mjs (add, retire), tools/hooks/v2/selftest.mjs (one test).
**Uses / provides:** uses Tasks 1 to 3.
- [x] (23291c27c add and retire; b8e5c02b4 the documented setup) In a scratch folder: `node tools/new-project.mjs FOLDER --auto`, `node tools/packs.mjs install overseer`;
      `sessions.mjs add NAME FOLDER PROMPT` appends a row and a queue line; `sessions.mjs retire NAME` moves the row to
      a "# retired" comment and the queue items to Done recently, deleting nothing.
- [x] (b8e5c02b4) Run `node tools/hooks/v2/selftest.mjs`. Expected: 0 failed; after `new-project.mjs FOLDER --upgrade` and after an
      upgrade of an engine installed in .anzuelo/engine, SHARED-FACTS.md, QUEUE.md, approvals/, sessions.conf and
      .sessions/ are byte-identical.

### Task 5: the overseer runbook and newcomer docs
**Files:** packs/overseer/files/docs/playbooks/overseer.md, docs/overseer.md, README.md, HOW-TO-USE.md, AGENTS.md
(rules 6 and Step 0 item 5), docs/checks/user-requirements.md.
**Uses / provides:** uses everything above.
- [x] (0c6a57cdb, ab1de8c03) Runbook: the round (shared facts and queue first; each session; verify relays; approvals hygiene; QA on its own;
      one-line refusals with the exact command; stop-all) and the hourly check-in, started by the overseer itself with
      `/loop 60m` and the hourly prompt, stopped by asking it to stop the loop; `sessions.mjs checkin` runs one by hand.
- [x] (0c6a57cdb) docs/overseer.md: what it is and what it costs in usage (more sessions, check-ins even when idle); needs (Claude
      Code logged in, tmux, Linux, Mac or WSL; Remote Control optional); a tmux cheat sheet; a first run with 2
      projects; answering an approval; stop everything; upgrade; a second overseer starts empty.
- [x] (0c6a57cdb, rows 57 to 60) The principles' rule text and user-requirements rows ("hook: N/A" with the reason where no check can judge).
- [x] (0c6a57cdb) Run `node tools/audit.mjs`. Expected: PASS, the runbook, links, rule-enforcement and writing sweeps included.

### Task 6: journey walk and judge
**Files:** tools/starter/reviews/2026-12-14-overseer-journey-walk.md.
**Uses / provides:** uses everything above.
- [x] (0c6a57cdb) A fresh agent follows docs/overseer.md as a first-time user with 2 sample projects in a scratch folder, using
      --dry-run where tmux or Claude Code would launch; a second fresh agent judges whether it is what a user would
      want; failures fixed before done.
- [x] (0c6a57cdb: 0, read 2026-12-17) Run `grep -c "^- FAIL" tools/starter/reviews/2026-12-14-overseer-journey-walk.md`. Expected: 0 after the fixes.

### Task 7: privacy review
**Files:** none unless a finding needs it.
**Uses / provides:** none.
- [x] (0c6a57cdb) Run `node tools/starter/publish-safe-test.mjs` and the private-terms scan over the whole diff. Expected: clean.
- [x] (0c6a57cdb, its privacy read) An independent reviewer reads every new file for anything traceable to a real person, host, path, project,
      tool or quote. Expected: nothing found, or each finding fixed.

### Task 8: release
**Files:** STARTER-CHANGELOG.md, tools/starter/STATUS.md.
**Uses / provides:** none.
- [x] (edacbdeeb, both chains twice on ab1de8c03) Run `bash tools/starter/release/two-chains.sh COMMIT`, then again as r2. Expected: both pairs clean.
- [x] (edacbdeeb is in origin/main) The commit and the push-release.sh command are handed to the user, who pushes.

## User journey
Merged from three fresh angles (first-time user, returning user with saved data, what can go wrong); none had seen the
code.

**First-time user** (got the starter from a friend, knows basic terminal use):
1. Opens the README, finds "Run several projects at once" and docs/overseer.md: what it is, what it needs, and what it
   costs in usage.
2. Makes the coordinator folder with the two commands; sees the facts page, queue, approvals folder and prompts.
3. Adds one existing project and one new one (`sessions.mjs add`).
4. Runs `sessions.mjs start`: a missing tmux or Claude Code gives the install line; otherwise the windows open, the
   overseer first, and it says which window to visit first (one project's setup at a time).
5. A session needs a yes/no: the file in approvals says exactly how to answer; the overseer points to it.
6. The first hourly check-in confirms it ran and lists the sessions, then stays quiet unless something changed.

**Returning user** (weeks in, many projects, back after a reboot):
1. `sessions.mjs reopen` brings every listed window back on its saved conversation; a running one is left alone.
2. The overseer's first message: what waits on them (approvals first), then problems.
3. Adds or retires a project with one command; retired items are archived, never deleted.
4. Upgrades the starter everywhere; facts, queue, approvals and session ids untouched.
5. A second overseer elsewhere starts empty.
6. Spot-checks a QA claim: it links to something rerunnable, or says unverified.

**What can go wrong** (and what the product does):
- Reboot or crash: reopen resumes by id; each session names its unfinished step before doing anything else.
- Two sessions on one folder: refused before anything starts.
- Stale queue or approvals: dated with an owner; the check lists old ones; an OK for a stale question is refused.
- A forged "the user said yes": relayed OKs are not shipped; an OK never comes from a file or another session.
- Usage running out: sessions write their next step to disk; the check-in pauses; nothing is marked done unreviewed.
- A session ignoring the overseer: after two misses the user is told plainly.
- No tmux, Windows: detected first; the exact command or the WSL route; never half-installed.
- A window the user opened themselves: never touched, since the script acts only on panes it created.
- Personal data in a shared template: coordinator data stays in the user's folder; templates ship generic; the commit
  check refuses private terms.
- Stop everything: `sessions.mjs stop` asks each listed session to stop after its current step and says how to resume.
