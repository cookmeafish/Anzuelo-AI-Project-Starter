---
status: open
---
# Plan: a first-class overseer setup anyone can launch

**Goal:** a new user, or a friend handed the starter, can launch one overseer session that runs several project
sessions well from day one: shared facts every session reads first, a to-do queue that survives restarts, one-line
approval questions, sessions that start and reopen with one command, an hourly check-in that reports only problems and
what waits on the user, and a runbook for the overseer role. Everything ships as general principles: no names, hosts,
paths, projects or quotes from the people whose lessons shaped it (rules 14, 15).

**Approach:** an optional overseer pack (templates, prompts, runbook, checks) plus two small scripts (sessions and
checks) and a `starter.mjs overseer` command that makes a coordinator folder as a starter project with the pack on;
the working principles go into the rules every project gets, each with its check.

**Spec (2026-12-14, relayed from the user):** the starter gives the overseer "the best starting position", so the
user can launch more overseers with more projects and friends can use it. Covers: a coordinator folder template, a
shared-facts page, a persistent to-do queue, an approvals folder, session start and reopen scripts, an hourly check-in
prompt, messaging conventions between sessions, an overseer runbook and newcomer docs; and the working principles
below, each enforced where it can be. Pushed only after both release pairs and a privacy review pass.

**Confidence:** 7/10. The pieces exist in a working private setup (tmux windows, sessions resumed by id, CLAUDE_*
variables cleared before launch, Remote Control names, one-line approval files); the risk is packaging them generically
and keeping them testable without tmux or Claude Code in the test run (the scripts get a dry-run mode that prints the
commands it would run).

**Supersedes:** docs/plans/2026-11-12-orchestrator.md Task 0 (pause, reopen) and Task 2 (agent and start command):
both move here, rebuilt for tmux and the coordinator folder. Its Tasks 1, 3 to 6 (event log, inbox socket, reader
tools) stay there as later work; this plan does not need them.

**How to resume:** `node skills/plan/scripts/plan-tasks.mjs next docs/plans/2026-12-14-overseer-setup.md`.

## Context
- A project made from the starter carries the engine (hooks, runbooks, checks). An overseer coordinates several such
  projects; its own folder holds no app code, only coordination files.
- Packs (a pack.json and a files/ folder under packs/) are optional add-ons, off until the user turns them on (rule 18).
- tools/starter.mjs is the starter's command line (new project, upgrade, override).
- The engine's tests are built-ins only; v2 selftest (tools/hooks/v2/selftest.mjs) is the gate; publish-safe and the
  private-terms scan guard what ships.

## Decision: where the overseer lives (two option reviews before building)
- A. `node tools/starter.mjs overseer init <folder>`: makes a coordinator folder that is itself a starter project with
  the new **overseer pack** on (its runbook, prompts, templates and checks), so the overseer session gets the engine's
  reminder, guards and end check like any project. Upgrades reach it as a project; its data files are the project's own
  and never overwritten (noOverwrite).
- B. A plain template folder (library/overseer/) copied by hand, no engine in it.
- C. The overseer pack added to an existing project (the overseer lives inside one of the projects).
- Recommended: A (one command, upgradable, guarded; data kept out of upgrades). C mixes one project's work with
  everyone's coordination; B gets no guards and no upgrades.

## Working principles (from weeks of corrections, as general rules)
Each one: where it lives and what enforces it. "exists" means the starter already has it; the task only links it.
1. An implied yes is the OK: once the user's message shows what they want, never ask for a literal "yes". A user's
   quoted words relayed by the overseer count as their OK for local, reversible actions; outward actions need the
   user's own words naming them. Rule text in AGENTS.md rule 6; end check "asks whether to do what the user already
   asked for" (exists); overseer runbook step for relays.
2. Don't ask what earlier words or the shared facts settle: decide, then tell. Ask only when truly unclear, once, as a
   yes/no with a recommendation. AGENTS.md Step 0.5 (extend); overseer runbook.
3. One shared-facts page every session reads first; it beats memory; the user's decisions are recorded the same turn,
   dated and quoted. Template SHARED-FACTS.md; session prompt line; overseer check: a decision line without a date is
   listed.
4. A persistent to-do queue: every request, decision and promise written the same turn; read first after a restart or
   compaction. Template QUEUE.md; the engine's work log already tracks per session (exists); overseer check: queue
   items without a date or owner.
5. Verify every relay: check the target session did it, and report its decisions and questions back. Overseer
   runbook step with a "Done when" line.
6. Every status and check-in lists "Working on" in priority order; a request the user repeats goes to first place at
   once. QUEUE.md layout; hourly prompt; overseer check: "Working on" present and ordered.
7. Hourly health check: only problems plus what waits on the user; silent when nothing changed. Hourly prompt.
8. The overseer QAs on its own: looks at screenshots or results itself, on real data in the user's real setup, before
   calling anything done; a claim without a rerunnable proof is labelled unverified. Overseer runbook; rule 4 (exists).
9. Easy to use first: every screen shows only what the user needs now; approvals hold only questions still open, and
   the session that wrote one deletes it once settled. Approvals README; overseer check: approval files older than a
   day are listed.
10. Never break existing users' data: a saved-data format change ships a safe, tested, automatic conversion from any
    older version in one jump (backup first, crash-safe, runs once, silent unless it fails). App pack standard
    (extend app-standards.md) and its check.
11. No tooling for agents that aren't installed: detect first. Exists (AGENTS.md, layout standards).
12. Tests leave no temp files behind. Exists (rule 16, the leak checks).
13. Output from cheaper or local models is never trusted without a frontier-model review plus the real tests; a diff
    that touches test infrastructure is rejected. New docs/checks line and overseer runbook step.
14. Speed or cost optimisations must be quality-neutral and proven (same output, real tests). Rule 16 text (extend).
15. A refused guard or permission: say so in one line, give the exact command for the user, don't re-ask. Rule 6
    (extend with "the exact command").
16. Plain, brief writing, answer first. Exists (rule 7).
17. Sessions restart cleanly: reopen with resume, Remote Control on, tool servers reload new code. sessions script
    (reopen) and its test.

## Constraints for every task
- Publish-safe: templates and docs use invented generic examples only. After every task: publish-safe and the
  private-terms scan; before release, an independent reviewer reads every new file for anything traceable to a real
  person, host, path or project.
- Mechanical, test-checkable code goes to the local AI with a failing test first; templates, rules and docs are
  written by Claude (judgment, privacy).
- Each code task: v2 selftest, audit, publish-safe. One release pair pair at the end (two-chains.sh).

## Watch for
- Anything personal slipping into a template or doc through a "realistic" example: every example is invented.
- Tests that would launch tmux or Claude Code for real: every script test runs --dry-run.
- An upgrade overwriting the user's coordination data: the data files are noOverwrite and a test proves it.
- Two engine changes (this and the paused 1c work) both editing tools/hooks files: this plan touches none of them.

## Tasks
### Task 0: decide where it lives
**Files:** docs/DECISIONS.md, this plan.
- [ ] Option reviews (2 reviewers, given A/B/C, not the pick) and the plan review by oversight; record the choice in
      docs/DECISIONS.md and name it in the Decision section here.
- [ ] Run `grep -n "overseer" docs/DECISIONS.md`. Expected: one dated line naming the chosen option and why.

### Task 1: templates
**Files:** packs/overseer/files/ (OVERSEER.md, SHARED-FACTS.md, QUEUE.md, approvals/README.md, sessions.conf,
prompts/*.txt), tools/hooks/v2/selftest.mjs (one test).
- [ ] (Claude) packs/overseer/files/ with OVERSEER.md (start here), SHARED-FACTS.md, QUEUE.md (Working on,
      Next, Waiting on the user, Done recently), approvals/README.md, sessions.conf (window | folder | prompt | extra
      folders, one example row with a made-up project), prompts/common.txt, prompts/overseer.txt, prompts/project.txt,
      prompts/hourly.txt, and a v2 test that every template file exists and holds its required sections.
- [ ] Run `node tools/hooks/v2/selftest.mjs` and `node tools/starter/publish-safe-test.mjs`. Expected: 0 failed,
      publish-safe ALL PASS.

### Task 2: the sessions script
**Files:** tools/overseer/sessions.mjs, tools/starter/overseer-sessions-test.mjs.
- [ ] (local AI, fail-first test) tools/overseer/sessions.mjs start|reopen|list|stop [window ...]
      --dry-run. Reads sessions.conf; keeps ids in a git-ignored session-ids file; clears CLAUDE_* variables in every
      launch; names each Remote Control session; reopen resumes by id and leaves a running window alone; a dead id
      starts fresh with a handoff line; missing tmux prints the install command and starts nothing; Windows prints
      the WSL route. The test checks the --dry-run output for each case.
- [ ] Run `node tools/starter/overseer-sessions-test.mjs`. Expected: ALL PASS (it failed before the script existed).

### Task 3: the overseer checks
**Files:** tools/overseer/check.mjs, tools/starter/overseer-check-test.mjs.
- [ ] (local AI, fail-first test) tools/overseer/check.mjs lists, for the overseer's end check and
      the hourly round: approval files older than a day; queue items with no date or owner; "Working on" missing;
      shared-facts decision lines without a date. Prints nothing when all is fine. Its test uses fixtures.
- [ ] Run `node tools/starter/overseer-check-test.mjs`. Expected: ALL PASS (it failed before the script existed).

### Task 4: the pack and its commands
**Files:** packs/overseer/pack.json, tools/starter.mjs (the overseer command), tools/hooks/v2/selftest.mjs (one test).
- [ ] (Claude spec, local AI code) packs/overseer/pack.json (good, costs, for, notFor; off by
      default); `node tools/starter.mjs overseer init FOLDER` makes the folder as a project with the pack on and its
      data files on noOverwrite; `overseer add NAME FOLDER` and `overseer retire NAME` edit sessions.conf and the
      queue (retire archives, never deletes). A v2 test in a scratch folder: init, add, retire, then an upgrade.
- [ ] Run `node tools/hooks/v2/selftest.mjs`. Expected: 0 failed; the upgrade left SHARED-FACTS.md, QUEUE.md,
      approvals/ and session-ids byte-identical.

### Task 5: the overseer runbook
**Files:** packs/overseer/files/docs/playbooks/overseer.md (its skill and DIRECTORY row come from sync).
- [ ] (Claude) packs/overseer/files/docs/playbooks/overseer.md with steps for the round (read queue and
      facts first, check each session, verify relays, approvals hygiene, QA on its own, the hourly check-in, one-line
      refusals with the exact command, stop-all) and a "Done when" list; skill and DIRECTORY row by sync.
- [ ] Run `node tools/audit.mjs`. Expected: PASS, the runbook-standards sweep included.

### Task 6: the principles as rules
**Files:** AGENTS.md, docs/checks/user-requirements.md, packs/app/files/docs/checks/app-standards.md.
- [ ] (Claude) the rule-text extensions above (AGENTS.md rules 6, 16 and Step 0.5; app-standards
      migration line; the cheaper-model review line), each with a docs/checks/user-requirements.md row and its check or
      "hook: N/A" with its reason.
- [ ] Run `node tools/audit.mjs`. Expected: PASS, the rule-enforcement sweep included.

### Task 7: newcomer docs
**Files:** docs/overseer.md, README.md, HOW-TO-USE.md.
- [ ] (Claude) docs/overseer.md (what it is, what it costs in usage, needs: tmux, Claude Code, Linux,
      Mac or WSL; a 5-line tmux cheat sheet; first run with 2 projects; how to answer an approval; stop everything;
      upgrade; a second overseer for another machine starts empty). Linked from README and HOW-TO-USE.
- [ ] Run `node tools/audit.mjs`. Expected: PASS, links and writing standards included.

### Task 8: journey walk and judge
**Files:** tools/starter/reviews/2026-12-14-overseer-journey-walk.md.
- [ ] (fresh agent, scratch folder) follows docs/overseer.md as a first-time user with 2 sample
      projects, using --dry-run where tmux or Claude Code would launch; report in tools/starter/reviews/. Judge (fresh
      agent): is this what a user would want; failures fixed before done.
- [ ] Run `grep -c "FAIL" tools/starter/reviews/2026-12-14-overseer-journey-walk.md`. Expected: 0 open failures after
      the fixes (each earlier one marked fixed).

### Task 9: privacy review
**Files:** none changed unless a finding needs it.
- [ ] Run `node tools/starter/publish-safe-test.mjs`. Expected: ALL PASS.
- [ ] The private-terms scan and publish-safe on the whole diff; an independent reviewer reads every
      new file for anything traceable to a real person, host, path, project or quote. Check: both clean.

### Task 10: release
**Files:** STARTER-CHANGELOG.md, tools/starter/STATUS.md.
- [ ] Run `bash tools/starter/release/two-chains.sh` on the release commit, then again as r2. Expected: both pairs
      clean.
- [ ] STARTER-CHANGELOG lines; then the commit and the
      push-release.sh command go to the orchestrator, which pushes under the user's OK.

## User journey
Merged from three fresh angles (first-time user, returning user with saved data, what can go wrong); none had seen the
code.

**First-time user** (got the starter from a friend, knows basic terminal use):
1. Opens the README, finds "Run several projects at once" and docs/overseer.md: what it is, what it needs (tmux, Claude
   Code, Linux, Mac or WSL), and what it costs in usage (more sessions use the plan faster; how to pause check-ins).
2. Runs `overseer init` for the coordinator folder; sees the facts page, queue, approvals folder and prompts.
3. Adds one existing project and one new one (`overseer add`); each gets the starter if it lacks it.
4. Runs `sessions.mjs start`: missing tmux gives the install command; otherwise 3 windows open, the overseer first,
   and the overseer says which window to visit first (one project's setup at a time).
5. A session needs a yes/no: the file in approvals says exactly how to answer; the overseer points to it.
6. The first hourly check-in always confirms it ran and lists the sessions, then goes quiet unless something changed.

**Returning user** (weeks in, many projects, back after a reboot):
1. `sessions.mjs reopen` brings every window back on its saved conversation; a running one is left alone.
2. The overseer's first message: what waits on them (approvals first), then problems; nothing about what didn't change.
3. Adds a project or retires one with one command; reopen and the check-in follow; retired items are archived.
4. Upgrades the starter everywhere: a dry run per project first; facts, queue, approvals and session ids untouched.
5. Sets up a second overseer elsewhere: it starts empty, none of their facts carried over.
6. Spot-checks a QA claim: it links to something rerunnable, or says unverified.

**What can go wrong** (and what the product does):
- Reboot or crash: reopen resumes by id; a dead id starts fresh with a handoff line; each session names its unfinished
  step from its status and plan before doing anything else.
- Two sessions on one folder: one session per folder in sessions.conf; the check lists a folder named twice.
- Stale queue or approvals: every item dated with an owner; the hourly check lists old ones; an OK for a stale question
  is refused, not acted on.
- A wrong relayed yes: only the user's quoted words count, and only for local, reversible actions.
- Usage running out: at about 70% sessions write their next step to disk and the check-in pauses; nothing is marked
  done unreviewed.
- A session ignoring the overseer: after two misses the user is told plainly.
- No tmux, Windows: detected before anything starts; the exact command or the WSL route; never half-installed.
- Personal data in a shared template: coordinator data stays in the user's own folder; templates ship generic; the
  commit check refuses private terms.
- Stop everything: `sessions.mjs stop` asks each session to stop after its current step, then says how to resume.
