# One engine, the agent picks the runbook: plan

status: open

Related: [[2026-11-07-only-the-simple-engine]], [[2026-11-05-engine-v2]], [[2026-11-07-engine-outside-the-project]],
[[2026-11-07-questions-follow-runbooks]]

**Goal:** the old engine is retired for good; everything lives in the new engine's own small modules, each rule lives
in one place, the agent chooses its runbook from a short menu, the engine stops growing, and tests are fast.
**Done when:**
- `git grep -n "STARTER_ENGINE\|hooks/hooks.mjs"` finds nothing outside the changelog, and both real projects pass
  their own tests after the upgrade.
- Every user requirement has at least one test on the one engine (an audit check enforces it).
- A replay over real sessions shows the agent-picked runbook share and a false-ask rate no higher than the keyword
  router's on the same turns.
- A fast test set runs in under 1 minute; the engine code stays under its line budget (a test).
**Approach:** inventory what the old file still does, move each kept part into a v2 module and point every importer at
it, port the tests off the old-engine pin, then delete the old file and the switch. Then one source per rule, the
runbook menu, the line budget and the fast test set.
**Built with:** Node, tools/hooks/v2.
**Spec:** the user's requests of 2026-11-07, drafted with the oversight terminal and approved as a whole: "full engine
migration, no old engine, only an expanded new engine"; "the AI agent decides what runbook to use rather than being
forced by a keyword". Folds in the old plan's Task 4 (retire v1) from docs/plans/2026-11-05-engine-v2.md.
**Assumptions:** the CLI keeps the same command names (begin, check, sync, why, ...) under one new entry file, so the
29 docs that name `tools/hooks/hooks.mjs` change only the path. Cost if wrong: one more doc sweep.
**Confidence:** 5/10. Main risk: hooks.mjs is 9,779 lines and the old suite pins the old engine; a behavior only the
old tests covered could be lost. The requirement-to-test audit check is the net.
**How to resume:** any session or agent: run `node skills/plan/scripts/plan-tasks.mjs next <this file>`, or find the
first unticked box by hand. Read the dated notes first. Ticked boxes are done; never redo them. When every box is
ticked and the checks pass, change the status line to `status: done`; to stop for good, `status: dropped - <why>`.
A run that is stuck sets `status: blocked - <reason>` with `Tried:` and `Options:` notes; read those first.

Order: starts after the current release (push and project upgrades), the engine-outside-the-project move and the
questions-follow-runbooks batch, and goes ahead of any new feature or trial round. Task 1, then 2 and 3 together (both
change the start and end hooks), then 4 and 5. Each ships with pre-flight, frozen chain, replay (totals only, no
project names), proof and a batched upgrade; the user sees one line per finished task.

## Context
Measured 2026-11-07 on HEAD (corrections to the draft are marked):
- `tools/hooks/hooks.mjs`: 9,779 lines, 753 "Lesson" comments. Under v2 it still runs the session, pretool and
  posttool hooks, the guards (`v2/guard.mjs` is a 4-line re-export), the user's lines (visibleLines, runningLine,
  acknowledgedLine), the CLI (begin, check, ignore-word, notices, prove, setting, sync, waive, why, ...) and the
  upgrade probe.
- Importers of hooks.mjs (corrected: 14 tools, not 12): tools/audit.mjs, dedupe.mjs, fit.mjs, integrity-check.mjs,
  new-project.mjs, packs.mjs, recall.mjs, skills.mjs, starter.mjs, survey.mjs, trial.mjs, writing-check.mjs,
  hooks/git-guard.mjs, hooks/v2/guard.mjs; plus the tests selfcheck.mjs and v2/selftest.mjs, and the starter-only
  tools/starter/trials/secjudge.mjs.
- `tools/hooks/selfcheck.mjs`: 9,119 lines; line 14 pins `STARTER_ENGINE ||= 'v1'`. v2 code (corrected): start 112,
  end 123, lib 673, guard 4, shadow 23 = 935 lines; v2 selftest 1,134 lines.
- 29 markdown files name `tools/hooks/hooks.mjs` 72 times (AGENTS.md, runbooks, skills); `.claude/settings.json` and
  `.codex/hooks.json` name it 11 times.
- A rule can live in up to 7 places (AGENTS.md, CLAUDE.md, user-requirements.md, requirements.json, a runbook's Done
  when, a skill, memory); they drifted at least once this week.
- Keyword routing misfired on ordinary words and on scheduled or relayed prompts.

## Checks for this project
- Fast: `node tools/hooks/v2/selftest.mjs`; all: `node tools/hooks/selfcheck.mjs`, `node tools/trial.mjs`,
  `node tools/audit.mjs` on a frozen copy.

## Watch for
- Safety guards must keep working through every step (secrets, AI credit, protected files, outward actions).
- The projects' own hooks (`externalHooks`) read the engine's output contract: keep it, or bump the contract version.
- Projects lose deleted engine files only through the upgrade, after a backup.

## Constraints for every task
- Nothing during work but safety refusals; the end check asks at most 3 times a turn.
- No v1 file, wrapper or compatibility layer survives; nothing can switch the old engine back on.
- Starter files stay neutral: no real project names.

---

### Task 1: retire the old engine, permanently
**Files:** `tools/hooks/hooks.mjs` (deleted), `tools/hooks/v2/*.mjs` (new modules), the 14 importers, `.claude/settings.json`, `.codex/hooks.json`, `tools/hooks/selfcheck.mjs`
**Uses / provides:** provides the v2 modules Tasks 2 to 5 build on
- [x] 1a Inventory: every function in hooks.mjs that runs under v2 or that a tool imports, each marked keep (move),
      replace or delete, written into this plan. Nothing left unmarked. (2026-11-08: all 740 top-level names marked,
      in "Inventory for step 1a" below)
- [ ] 1b Modules: config and names, paths and host, the guards (code, not a re-export), user lines (status-lines
      toggle), the CLI. Point the 14 importers and secjudge.mjs at them; no module imports hooks.mjs.
      (2026-11-08: user lines started in `tools/hooks/v2/lines.mjs`: the toggle and the end-of-turn line, which v2 had
      dropped. Still in hooks.mjs: acknowledgedLine, runningLine, sessionUserLine. `V2_SHOWS` there lists each kind;
      the "open" ones, not shown under v2 yet, are rule, praise, pause, scope, left-open, new-task, asking and not-fit:
      each is brought over or dropped with the user's OK. "question" came back the same day as v2/midturn.mjs: a
      message typed while the agent works is answered first.)
      (2026-11-08, slice 1, ed00941: config, the file helpers, secrets and forbidden terms moved to
      `tools/hooks/settings.mjs`, the git checks and the test-inputs hash to `tools/hooks/repo.mjs`, base modules beside
      paths.mjs and outside v2/, so a v2 that cannot load is still reported. git-guard.mjs no longer imports hooks.mjs;
      hooks.mjs re-exports the moved names for the other importers until their slices. Engine count with them: 1,958 of
      2,000 lines; hooks.mjs 8,965 to 8,825.)
      (2026-11-09, still open: more of hooks.mjs moved whole into shared modules both engines run, while the old suite
      moves to v2: base-checks, labels, knowledge, claims, repo, then proof.mjs, trace.mjs and launchers.mjs in this
      change, gates.mjs next. Size: base modules about 1,606 of 1,700, the whole engine within 4,800, both raised for
      the move by the 2026-11-09 oversight decision and to come down to the measured size when it ends.)
      (2026-11-12, oversight: finish 1b module by module, each committed with its test. Done: the fit checklist
      (fit.mjs, fitstale.mjs); paths, session state and globs (state.mjs, 480275f: STATE, stateFile, writeState,
      pruneState, setSession for SID, DRY_STATE and NO_TRANSCRIPT, globRe, match, textOf, engineOf), which the guard's
      helpers now import directly. Then the guard rules: shell.mjs (command readers), runs.mjs (tool calls and runs),
      transcript.mjs (the turn), setupinfo.mjs (the interview, setupCompleteness) and setup.mjs (setupProblems, its
      typical requests routed through v2, loaded only by the setup gate and audit --setup; router diff list sent to
      oversight), the gates built in the guard; the guard takes nothing through use() (ratchet test at 0), except
      upsetUnacknowledged for v1 only, which goes in 1e. Next: the user lines, then the CLI.)
      (2026-12-13, user lines slice 1: acknowledgedLine, runningLine, sessionUserLine, the Issue-line readers
      (lastIssue, issueCount, issueParts), turnNotes, brand and NOTES_FILE moved whole into the base module
      tools/hooks/turnlines.mjs, which imports neither v2 nor the old engine (v2's turn loader comes in as an
      argument); hooks-main.mjs and cli.mjs import and re-export them. Left for slice 2: passLine and decidedLines,
      which need the trigger-word readers (isUpset, isPraise, isRuleRequest), the ledger and learnedLines.)
      (2026-12-14, CLI slices: cost.mjs merged; bench.mjs, v2cli.mjs (v2's begin/check) and triggers.mjs (trigger log,
      whitelist) queued as delegated tasks. The old cmdBegin/cmdCheck are not moved: 1e deletes them. notices needs a split
      first (11 helpers in hooks-main). gitClaimContradicted, decided with 2 option reviews: the formula once, as
      pathKeyOf(rel) in claims.mjs (which stays free of engine imports); state.mjs exports pathKey = pathKeyOf(rel)
      beside rel; makeProof keeps its injected rel (v2/lib.mjs passes its own root), using pathKeyOf(io.rel); cli.mjs
      calls claims.mjs's gitClaimContradicted with { root: ROOT, exists, pathKey }. Not pathKey at proof.mjs's top
      level: v2's proof object would silently switch roots. Done after the queued tasks, which edit cli.mjs too.)
      (2026-12-14: pathKey done (49184a742). notices split, decided with 2 option reviews: two modules by consumer.
      upkeep.mjs first (usage, CORE_RUNBOOKS exported, curateDue, hardenDue, staleKnowledge, upgradeReview,
      upgradeProblems, openPlans: what audit.mjs also uses), then notices.mjs (notices, fitLaterNotice, DAYS,
      dueRoutines, ENGINE_CHANGE, ENGINE_SEEN, lastEngineChange, and WIRING, a let the dispatcher reassigns, so it moves
      behind a setWiring setter). Each module imports nothing from hooks-main (cycle).)
- [ ] 1c One entry: hook settings and the no-hooks CLI call one v2 entry for session, prompt, pretool, posttool and
      stop. A test pipes every event through it as the claude-code host and checks the agent output and user line.
      Design (2026-12-14, two option reviews, both the same pick): a thin entry now, the old handlers moved after.
      Hook settings stay `hooks.mjs <event>` (wire.mjs finds the engine's own hooks by that name; rewriting every
      project's settings buys nothing). tools/hooks/entry.mjs takes the event dispatch: stdin, host, session, prune,
      and under v2 prompt and stop straight to v2/start.mjs and v2/end.mjs with their crash-visible handling, never
      loading hooks-main.mjs; every other event, and all of v1 (the old suite sets STARTER_ENGINE=v1), goes to an
      exported runEvent(cmd, data) in hooks-main, which sets its own module state (HOST, V2_PRETOOL, V2_TURN,
      MIDTURN, WIRING, pretoolDecision). Traps: hooks-main's isMain block would run a second time once entry.mjs loads
      it; the .anzuelo/engine stdout rewrite in hooks.mjs runs before entry.mjs; the compile-cache test stubs
      hooks-main.mjs and must stub entry.mjs too; a crash in entry.mjs itself needs its own visible handling.
  - [x] 1c-1 (done 2026-12-14 in 931db0cd4) hookHost, syncIfStale, v2StopForm (its default host becomes 'other': every caller passes one)
        and shortStop to tools/hooks/stopform.mjs; hooks-main keeps `let HOST`, imports and re-exports them. Check:
        tools/starter/stopform-module-test.mjs, including a fresh-process probe that loading stopform.mjs never loads
        hooks-main.mjs. Queued after the notices step (both edit hooks-main).
  - [x] 1c-2 (done 2026-12-14) hooks-main's event dispatch becomes `export async function runEvent(cmd, data)`; its
        isMain block runs only when hooks-main itself is the entry and `globalThis.ANZUELO_DISPATCH` is not set. The
        event start (session, host, prune) and the v2 prompt/stop path moved to tools/hooks/events.mjs (startEvent,
        isV2Event, v2Event), which runEvent uses, so the entry shares the code instead of copying it. Check: the old
        suite and v2 unchanged.
  - [x] 1c-3 (done 2026-12-14: local ticket T1214-113706-4c1c, first attempt, then three fixes in review: hooks.mjs
        imports each file by a literal path so the engine list finds entry.mjs; a crash in the entry exits 1 as an
        unhandled one did before; the audit's command check follows the script's imports) tools/hooks/entry.mjs reads stdin; under v2, prompt and stop run
        `v2Event(cmd, data, startEvent(cmd, data))` from events.mjs; every other event sets
        `globalThis.ANZUELO_DISPATCH = true`, imports hooks-main.mjs and awaits `runEvent(cmd, data)`; a crash in the
        entry itself goes to stderr and blocks a stop once; it exits 0. hooks.mjs imports entry.mjs for the six events
        and hooks-main.mjs otherwise. The compile-cache test runs hooks.mjs with no event, so its stub needs no change.
        Check: tools/starter/entry-test.mjs (each event's output equals the old path's, runs once, prompt and stop never
        load hooks-main.mjs, pretool does), proved passable against a reference version on 2026-12-14.
  - [x] 1c-4 `hooks.mjs bench` before and after: prompt and stop faster, the rest unchanged; the release-relative
        speed gate passes. (2026-12-14, Linux, two throwaway clones, three alternating rounds, load about 2: prompt
        74-76 to 69-70 ms, stop 91-93 to 86-91 ms, pretool 42-44 to 43-45 ms (unchanged); v2's speed gate passed.
        The gain is smaller than the 4,400 lines suggested, as the compile cache already saved most of the compile time.)
  - [ ] 1c-5 (paused 2026-12-14: 1c-4 measured about 5 ms per event, the compile cache took the gain; resume when
        pretool's timing or a module split needs it) (later, one at a time) cmdSession, cmdPretool, cmdPosttool and cmdSubagentstop out of hooks-main
        (guard.mjs's use(SELF) last).
        Pretool done 2026-12-16 (oversight): guard.mjs's use(SELF) went in 92fe3bdf1 (it carried nothing); cmdPretool,
        its helpers and the guard's loading moved unchanged to tools/hooks/pretool.mjs, which the entry calls without
        hooks-main: 41 to 28 ms over bare. Proof: every pretool call of both suites recorded before and after, 933 each
        (140 deny, 0 ask), identical, and identical again with the projects set to "engine": "v1"; two reviewers given
        the code. cmdSession, cmdPosttool and cmdSubagentstop stay in hooks-main until their timing needs it.
  - [x] 1c-CLI (oversight, 2026-12-09; done 2026-12-09 in 42cc9a7 (the golden test), c0e75fc, bb90db3, 9e3fcba and
        72e92fc: all 24 commands in tools/hooks/cli.mjs, 277 lines; hooks-main.mjs 5,316 to 5,059. Left for 1d: the
        bodies of cmdBegin, cmdCheck, cmdCost and v2Cli, and the names cli.mjs still takes through H).
        (2026-12-09, Phase B 1b's CLI part: 2a0f451, f893a74, c8e419a and the next commit moved or rewired 15 of the
        names; a v2 test holds each moved one to one object. H now gives cli.mjs only: the four command bodies above and
        bench (for 1d), ignoreWord (it needs the old engine's trigger log), notices (the session-start notices, which go
        with the event dispatch, 1c's second half) and gitClaimContradicted (it needs makeProof's pathKey, io-bound).) The CLI commands (hooks-main.mjs begin ... prune) move group by group into
        tools/hooks/cli.mjs, pure moves with the same names and output; hooks-main hands it every non-event command.
        First a v2 test pins each command's exit and output (normalized: times, temp paths, session ids, moving
        counts) against a golden from the head before the move, proven to catch a deliberately broken command.
        cli.mjs goes on every engine list in its first commit. Each commit: v2, touched tags, audit, trial; one
        pair at the end. The event dispatch is 1c's second half.
- [ ] 1d Tests: port each scenario for behavior v2 keeps, unpinned; delete v1-only ones. Every user-requirements row
      keeps a v2 test (audit check). The `engine` key and STARTER_ENGINE are gone; the suite runs under 5 minutes.
      Notes (2026-12-14): the release chain's v2-sweep already runs the old suite under v2: 1682 pass, 68 fail, and all
      68 already have a recorded decision in tools/starter/reviews/v2-retired.txt (48 retired by a dated user decision,
      20 proven by a named v2 test). So nothing is left to port, and the delete calls are made. No project sets
      "engine": "v1". Deleting the 68 by hand in a 10,600-line file is fiddly (a bracket-matching reference script broke
      it; tools/starter/1d check idea: deleted names gone, 1,362 other names kept, file loads), so the deletion waits
      for 1e, which removes the old engine's code anyway.
  - [x] 1d-1 (done 2026-12-15: 1683 passed, 68 retired; STARTER_ENGINE=v1 still 1752; a whole run fails when a name
        on the retired list is no test that ran, which replaces v2-sweep's "only shrinks" check) The old suite runs under v2 by default (selfcheck.mjs: `STARTER_ENGINE ||= 'v2'`); the names in
        v2-retired.txt are skipped by name (a report() of a retired name counts as neither pass nor fail and is
        counted as retired; the scenarios still run until 1e deletes them). Check: `node tools/hooks/selfcheck.mjs`
        ALL PASS with 68 retired; the v2 suite unchanged.
  - [x] 1d-2 (done 2026-12-15: the pair on 64d77d9b3 passed with one old-suite run less; v2-sweep.mjs, v2-failing.txt,
        their tests and every reference retired; the push gate's "reads only the pushed proof" assertion kept as its own
        test; the engine-cache capture test keeps its v2 case, a label only) The release chain drops its v2-sweep step (frozen-chain.sh, two-chains.sh), since the old suite is that
        sweep now; v2-sweep.mjs, v2-failing.txt and the v2 tests of them (selftest.mjs about lines 1550-1614, the
        engine-cache capture's v2 case at 124-135, the log-pruning names at 6212-6222) are retired or adjusted together.
        Check: a release pair passes and takes one old-suite run less.
  - [x] 1d-3 Every user-requirements row keeps a v2 test: the audit check (tools/starter/reviews/v2-untested.txt is the
        start). Check: the audit fails on a row with no test.
        (2026-12-15: the audit check exists, a ratchet, 95 tags left. Batches agreed with oversight: A, 6 guard rows
        in the v2 guard table; B1 to B3, 40 engine check rows in tools/hooks/v2/rows-test.mjs, each test taking the row
        as shipped so it fails when the row is taken out (rows-batch-check); C, 27 old-engine tags: 1 retired
        (unresolved-carryover, user-requirements row 42), requirements-valid ported, the rest tested in D; D, 22 module
        tags plus C's in 2 batches, each with a bite proof. Local AI tickets, Claude spot-checks samples.)
        (2026-12-16: B1 to B3 done, 37 rows, written directly after the B1 ticket's context overflowed on the check's
        output; each test fails with its row removed and with its "require" emptied. incident-trigger retired (prompt
        only, tools/audit.mjs PROMPT_ONLY_RETIRED, this plan's Spec line); vault-backlinks moves to D (its runEach needs
        a real note). Left: A, the unresolved-carryover entry, D.)
        (2026-12-16: A done, 6 guard tests, each failing with its refusal taken out. unresolved-carryover ported, not
        retired: user-requirements row 3 names it; the steps a capped turn left come back once at the next working turn,
        inside its 3 blocks (oversight's design). Left: D.)
        (2026-12-16, D split by area, 48 tags. Each tag first gets a verdict: v2 already does it (name the test that
        bites), port it, or retire it with a recorded decision. Then tests, both bites, one commit per batch:
        D1 turns and events: agent-neutral, compaction-summary, crash-visible, twin-sync, notification-not-prompt,
        final-answer-source, interrupted-work, event-hint.
        D2 runbooks and skills: runbook-read, runbook-complete, skill-read, skill-complete, skill-valid, skill-harden,
        skill-reuse, skill-prune, playbook-format, directory-current, pack-purity, check-proven, check-sampled.
        D3 setup and autonomy: autonomy-decide, autonomy-hint, autonomy-recorded, grant-decided, setup-complete,
        setup-gate, setup-interview, fit-checklist, self-install, engine-change, instructions-run, friction-suspend,
        rule-memory, and pack-purity (moved from D2: its enforcement is setup-complete's "installed but the answers
        don't call for it", setupinfo.mjs). friction-suspend is retired in the audit (oversight 2026-12-16: v2-retired.txt
        row 33, and user-requirements row 46, "one that is on runs every time without exception", contradicts automatic
        suspension; v2's friction-reported reports and offers instead; rows 23 and 32 unchanged).
        D4 end check and the rest: answer-resent, count-honored, plan-open, research-verified, review-excuse, root-tidy,
        status-handoff, subagent-brief, watcher-left, gitignore-ready, gui-flows, gui-review-report, gui-warnings,
        vault-backlinks.)
        (2026-12-16, D4 done, all 14 ported as tests, none retired. count-honored, research-verified, plan-open,
        review-excuse, root-tidy and watcher-left are held or passed by the real end check (onStop), miss case and met
        case; subagent-brief and gitignore-ready by a real `hooks.mjs pretool` in a copy of the tracked files; the three
        gui checks share one reviewed-round fixture, each with its own case and bite; vault-backlinks runs the shipped
        notes-vault script on real notes. Untested: 0.)
  - [x] 1d-4 The old suite under 5 minutes (measure first: which scenarios cost the most). Met without code
        (2026-12-16, fresh clone of 2582263ec, 1683 passed): 74 s on all 28 cores (load 2.9 at the start), 171 s
        pinned to 4 cores with `taskset -c 0-3` (load 7.3 at the start, 13.9 at the end). Nothing built.
- [ ] 1e Delete hooks.mjs, the shadow, the switch, v1 docs and trial paths; update the 29 docs' paths. The upgrade
      removes files the starter no longer ships, after a backup.
- [ ] Run `node tools/hooks/v2/selftest.mjs` and the full chain. Expected: 0 failed, and the grep in "Done when" empty.

#### Inventory for step 1a (2026-11-08, hooks.mjs at 6e96b72, 9,833 lines)
How it was made: V8 coverage (NODE_V8_COVERAGE) over the v2 selftest, the audit and the trial forced onto v2
(`STARTER_ENGINE=v2`; the trial pins v1 by default). A function counts as run when V8 counted at least one call; a
constant counts when a function that ran names it. Static reach alone was no use: 721 of 740 names are reachable from
v2's entry points, because the shared handlers choose the engine at run time. Rules applied in order:
1. v1's prompt, stop, begin and check handlers, and the big functions only they call (callers checked by hand): delete.
2. The v1/v2 switch: replace (one engine needs none).
3. Ran under v2, or imported by another tool (the importer is named): keep.
4. Never ran, but a safety guard calls it directly or it names an IN_WORK_GUARDS rule: keep; 1d tests it or deletes it.
5. Anything else that never ran: delete. Then, to a fixed point, whatever kept code names moves to keep.
Limits: rule 4 and the fixed point lean to keep, so some v1 end-check helpers stay listed as keep until 1d. Under v2,
`pretoolHits` still computes three v1 rules (plain-writing, no-repeat, no-polling) and throws them away; 1b drops those
lines with the move. Rule 5 is proven in 1d by the full chain after the deletion.

Totals: keep 549 (6,355 lines), replace 5 (36 lines), delete 186 (3,427 lines); 740 names.

- **keep** (runs under v2): 339 names, 3,795 lines.
  ROOT (audit.mjs, dedupe.mjs, fit.mjs, recall.mjs, skills.mjs, starter.mjs, survey.mjs), STATE, CONFIG, read (audit.mjs, fit.mjs, recall.mjs), readJSON, abs (audit.mjs, fit.mjs), absw, rel, exists (audit.mjs), rulesText (audit.mjs), list, walkStat, DEP_DIRS, BUILD_FILES, bulkDir (audit.mjs, dedupe.mjs, skills.mjs), esc, localDate, today (audit.mjs, new-project.mjs, skills.mjs), envOf, SID, DRY_STATE, NO_TRANSCRIPT, transcriptState, PER_SESSION, stateName, stateFile, BENCH_CACHES, writeState, STATE_KEEP_DAYS, SESSION_STATE, pruneState, TIMING, globRe, match (audit.mjs), gitignoreTest (audit.mjs), frontmatter (audit.mjs), splitList, triggersOf, DEFAULTS, EXTENDS, foundMirrors, config (audit.mjs, dedupe.mjs, fit.mjs, git-guard.mjs, skills.mjs, writing-check.mjs), re, secretHit (audit.mjs, git-guard.mjs), RESERVED_IP, PERSONAL, personalDetails (audit.mjs), folderKey, memo, playbooks (audit.mjs), playbooksRead, fold, STARTER_LINK (starter.mjs), starterLink (starter.mjs), sourcesWarned, starterSources (packs.mjs, starter.mjs), findPack, findLibrary (audit.mjs, packs.mjs, skills.mjs), routableSkills (audit.mjs), routableSkillsRead, markerChecked, skillHasCheck (audit.mjs), STOP, stem, keyWords (recall.mjs), GENERIC, OPINION, STARTER_UPGRADE, starterName, toPeer, WEAK, MAKE_REQUEST, HOOK_MARK, HOOK_LINE, HOOK_BLOCK, RELAYED, relayedOut, askedPushEarlier, userText, deadTriggers (audit.mjs), unquoted, keySpan, QUESTION_LED, keyOrdered, FILE_CAPS, fileCapsOut, EDIT_VERB, editsFileOf, POINTER, route (audit.mjs), menu (audit.mjs), SKIP, COMPACT, textOf, isToolResult, skipped, promptOf, CODEX_SKIP, codexRows, TAIL_START, transcriptRows, turn, WATCHER_TOOL, WATCH_END, watchersArmed, WAKE_KNOWN, WAKE_TOOL, WAKE_CANCEL, isWakeTool, WAKE_ASK, wakeupsPending, selfSent, MOVED_BG, backgroundRunning, fallbackTurn, TURN_END, WAKE_STATE, noticeKey, gitRun, runText, GIT_PUSH, gitPush, wordsOf, ENGINE_WRITES, engineWrites, flushEngineWrites (fit.mjs, packs.mjs, skills.mjs), SNAPSHOT, testInputsHash (audit.mjs, git-guard.mjs), RUN_LOG, logRun (audit.mjs), cmdHead, runPart, RUNS_INSIDE, heldSidestep, inlineCodeOut, gateText, NOTES_FILE, turnNotes, syncTwin, usage (audit.mjs), CORE_SKILLS (new-project.mjs, skills.mjs), CORE_RUNBOOKS, curateDue (audit.mjs), hardenDue (audit.mjs), GEN_START, GENERATED_WRITES, ENGINE_MTIME, stamps, mirrorFresh, stampMirror, saveStamps, writeIfChanged, firstHeading, doneWhen, generatedSkill (audit.mjs), mirrorText (audit.mjs), syncSkills, starterOnlyChars (audit.mjs), directoryBlock (audit.mjs), runbookHasCheck (audit.mjs), syncDirectory, NAMES_FILE, NAME_MARK, names, subjects, checkable, stampNames, nameProblems (audit.mjs), CODE_IDS, codeIdentifiers, NAME_DOCS, NAME_FILES, nameFiles (audit.mjs), syncNames, syncAll (skills.mjs, starter.mjs), RETIRED_TAGS (audit.mjs), syncRetiredTags, ENGINE_CHECKS, isEngineCheck (new-project.mjs), checkKey (new-project.mjs), ENGINE_CHECKS_HISTORY (new-project.mjs), syncEngineChecks, skillProblems (audit.mjs), playbookProblems (audit.mjs), checkText, knownCheck, aiAttributedCommits (audit.mjs, git-guard.mjs), VERBATIM_ENGINE (audit.mjs), homeDir, privateTermsPath (audit.mjs), privateTermsListFile (audit.mjs), forbiddenTerms, forbiddenRe (audit.mjs, git-guard.mjs), previewOf, FORBID_EXEMPT, countRe, BROWSER_CODE, LETTER_DIR, GREETING, SIGN_OFF, letterLines, writingProblems (audit.mjs, writing-check.mjs), memoryDir, ES_LABELS, labelsEsHint, people, personOf, pathsPeople, staleKnowledge (audit.mjs), section, INTERVIEW, INTERVIEW_AFTER, INTERVIEW_APP, setupInterview, unanswered, packsFor, setupPrompts, setupCompleteness (packs.mjs, starter.mjs), fitGaps, upgradeReview, upgradeProblems (audit.mjs), SURVEY_SKIP, SURVEY_STARTER, SURVEY_KINDS (survey.mjs), projectSurvey (fit.mjs, survey.mjs), FIT_FILE (audit.mjs, fit.mjs), gitHooksOn, FIT_FEATURES, FIT_SIGNALS, briefText, fitBrief, fitKey, fitSignals (fit.mjs), FIT_CODE_SECTIONS, fitCandidates (fit.mjs), fitToolListed, fitRows (audit.mjs, fit.mjs), fitDecision (audit.mjs, fit.mjs), FIT_KINDS, FIT_EXTS, FIT_NOT_NOUN, fitWhen, fitWhenOf (audit.mjs, fit.mjs), FIT_HELPER_DIRS, FIT_CODE_EXT, fitMetric, FIT_FILLER, FIT_BOILER, userVault, fitReasonProblem, FIT_WHEN_TAIL (fit.mjs), fitProblems (audit.mjs, fit.mjs), FIT_GENERATED, fitBoilerplate (fit.mjs), fitLaterNotice, openPlans, gitignoreProblems (audit.mjs, git-guard.mjs), suspendedItems, isSuspended, projectChecks, bench (audit.mjs), fastestBench (new-project.mjs), DAYS, dueRoutines, notices, DEV_EDIT_LINE, cmdSession, AUTONOMY_WORDS, LINE_KINDS, brand, visibleLines, sessionUserLine, deny, briefFileNamesRules, deletesOnlyNewFiles, sessionOwnFiles, madeThisTurn, removedPaths, SECRET_FILE, SECRET_IN_CMD, SECRET_ASKED, OUTWARD_MCP, outwardCommand, outwardWhat, PRETOOL_MAX, IN_WORK_GUARDS (guard.mjs), pretoolDecision (guard.mjs), inProjectParts, pretoolHits, sedInPlaceFiles, markAlive, cmdPretool, cdDropped, CHECK_RUN, probeEngine (new-project.mjs), overlapNotice, scopeNotice, BRIEF_LINE, briefLine, cmdPosttool, ACKED, lastIssue, issueParts, RUNNING, runningLine, UPSET_PENDING, READ_PART, cmdSubagentstop, upsetUnacknowledged, acknowledgedLine, doneWhenItems (audit.mjs), DONE_LABEL (audit.mjs), ledgerItems, CHECKLIST_SHOWN, checkRe (audit.mjs), BASE_REQUIREMENTS (audit.mjs), loadRequirements (audit.mjs), knowledgeRe, withKnowledgeDirs, REPEAT_CHECK, READ_ONLY, LAST_WRITE, repeatRun, duplicateWork, WAIT_CMD, pollWait, TEST_GLOBS (packs.mjs), hookHost, HOST, HOOK_OUTPUT_MAX (audit.mjs), fitOutput, contextOut, CONTRACT, SELF_ONLY_REVIEW, withReviewBlock (new-project.mjs), changelogSince (new-project.mjs), breakingItems (new-project.mjs), contractProblems, externalHookSizes (audit.mjs)
- **keep** (kept code uses it, never ran: 1d gives it a test or deletes both): 120 names, 891 lines.
  NOTE_META, noteMeta, RESERVED_MAIL, CODE_END, PUBLIC_TEST_IP, starterRunbooks, routablePlaybooks, STOP_STEMS, coreRunbook, ES_EN, closestRunbook, RELAY, PEER_NOUN, PEER, makesFile, CHOICE_Q, OWN_THING, OWNED, routeSkills, expandMenu, ROUTE_ES, UB, ROUTE_ES_U, routeEnglish, RELAYED_TURN, HANDBACK, wakeFamily, bornThisTurn, committedBefore, NOT_IN_GIT, ABOUT_SAVED, gitHolds, namedPaths, pathKey, DESTRUCTIVE, ACTOR, USER_DECIDED, NO_PAGE, openedText, toolResultsList, turnText, textAfterLastChange, finalText, changedFiles, sha, ROUTED_DOC, bodySha, sameAsTurnStart, ownChanges, shellWindows, readsOf, NEVER_RAN, FORM_REFUSED, NO_PROGRAM, INSTALL_CMD, NOT_RUN_SAID, APPROVAL_REASON, NOT_INSTALLED_SAID, carriedRuns, SRC_EXT, COMMON_NAMES, vocabSet, LOCAL_MEMORY, LABELS_ES, EM, LABEL_LINE, plainLabel, EN_COPIES, inEnglish, ES_WORDS, EN_WORDS, writtenWords, isSpanish, FIT_GENERIC, fitStems, fitReasonNamesItem, isUpset, TROUBLE, ignoredWords, withoutIgnored, TRIGGERS, wordChangesSince, ACRONYM, CAPS_UPSET, capsWeight, RELAY_PART, ownWords, isRuleRequest, isWhQuestion, isRequirement, isPraise, RELAY_START, PASTE_LONG, ALWAYS_ON, LOOP_PART, READ_SCRIPT, ledgerLines, turnRecords, ledgerRunbook, WAITS_FOR_AGENTS, waitsForAgents, PROBLEM_WORDS, NOT_A_SOURCE, FIG, figNum, HISTORY_KEYS, HISTORY, RECALL_WEAK, recallClose, unresolvedAnnounced, STOP_LOG, clock, SHORT, UPSET_SHORT, shortStep, STEP_ICON, userLine, hookedSession, eachLine, costOf
- **keep** (a guard calls it, but it never ran: 1d gives it a test or deletes it): 83 names, 1,235 lines.
  timed, secretRes, relayedTurn, helperRows, deniedIds, gitClaimContradicted, CHECK_FILE, TEST_FILE, removedLines, grantProblems, toolUses, toolResults, otherSessionActive, loggedRuns, neverRan, refusedOutright, INTERPRETER, programOf, cantRun, saysNotRun, cantRunStep, missingProgram, blamesApproval, engineNote, backgroundLaunches, runsOf, shellParts, redirectedRun, gateResult, inTimeOrder, context, ownChecks, knowledgeFromFiles, words, projectVocab, userNames, exampleNameHits, peopleIn, settingUp, setupTurn, FOLLOW_BACK, peopleFor, lostRules, ONE_LEAD, ME_LEAD, SEVERAL_LEAD, NOT_SEPARATE, peopleAnswer, localRepoAnswer, WORD_KINDS, wordsRe, triggerRows, ignoreWord, setting, logWordChange, decidedLines, secretReadMsg, patchFiles, issueCount, readOnlyChain, helperTranscript, ROOT_TOOLCHAINS, ledgerSteps, reportsProblem, FAILED_RUN, MISSING_TOOL, ADDED_MAX_FILES, addedContentHit, CHANGE_ASK, NEW_COPY, FOLDER_NOUN, asksToChange, citesOpened, citeWhy, figureProblems, routingOnlyEdits, holds, overlappingCalls, needsHistory, waived, stopLog, stopLogLine, cmdCost
- **keep** (imported by another tool): 6 names, 134 lines.
  usageOf (dedupe.mjs, fit.mjs, new-project.mjs, packs.mjs, recall.mjs, skills.mjs, starter.mjs, survey.mjs), onPath (packs.mjs), shippedChecks (new-project.mjs), knowledgeProblems (audit.mjs), setupProblems (audit.mjs), recallMatches (recall.mjs)
- **keep** (the CLI and hook dispatch; 1c makes it one v2 entry): 1 name, 300 lines.
  isMain
- **replace** (the v1/v2 switch: one engine needs none): 5 names, 36 lines.
  V2_SESSION, V2_PRETOOL, V2_TURN, engineOf, v2Cli
- **delete** (never ran under v2: selftest, audit, v2 trial): 178 names, 1,775 lines.
  HOOKS, lapper, isRelay, recordTurn, sizeOf, handoffNotice, transcriptMidTurn, selfSentPrompt, turnNotices, shippedByStarter, CLAIMED, NOT_DONE, claimClauses, ACTION_FAILED, actionAttempts, NEVER_AGAIN, IMPROVE_CLAIM, REPORTED, RUN_WORDS, LAUNCHER, EXECUTOR, runSaid, instructedLaunchers, runsLauncher, LAUNCH_FAILED, NOT_RUN_LINE, launcherGaps, ENFORCED, claimSentences, enforcedClaim, GROUP_VERDICT, TEST_RUN, JUDGED_BY, groupVerdictClaim, BY_HAND, UI_TEST, byHandClaim, autoScopes, noteDirs, enforcementGaps, NOT_PROJECT_CHECK, SCRIPT_PATH, requirementScripts, newProjectChecks, savedCopies, headFiles, argPaths, runCovers, governedFiles, NOT_FOUND, checkProof, EDGE_CASE, COMPLAINT_DOESNT_HOLD, NOT_WRONG, complaintDisproved, outsideReads, snapshotBase, takeSnapshot, runsScript, toolsKnownRuns, PROVEN_HINT, verbatimHits, WORTH_IT, assumedHint, LABELS_ES_HINT, BRIEF_SIGNALS, FRICTION_WINDOW, SAFEGUARDS, noteFriction, logTrigger, upsetBefore, decideTrigger, projectOwnCheck, noteEngineFeedback, scoreFriction, fitDueByRequest, relayedBody, CMD_LINE, asRoute, DONE_REPORT, relayRouteText, relayRequestText, typedRouteText, STATUS_ASK, hostSeesTools, TASK_ES, isTaskEs, PROMPT_GATED, checkPreview, PREVIEW_MAX, groupTags, globSummary, MAKE_VERB, namedEdits, promptNotices, DIGEST, promptUserLine, STOP_PASS, passLine, SHARED_HINT, multiPart, ASK_OPENER, isQuestion, YES_NO_Q, YES_NO_A, unansweredQuestions, askingOnly, HELPER_ASK, helperAsk, helperState, helperRoute, helperGate, issueChecklist, staleIssue, generatedNotice, PS7_ONLY, ps51Notice, SETUP_OWN, planNotice, publishNotice, eventHintAfterEdit, REVIEW_EXCUSE, rootToolchainFile, skillLearnCheck, MISROUTE_WORDS, MISROUTED, RUNBOOK_SLOT, FIX_FILES, sampleOf, filesOfCond, EXAMPLE_CLASS, LEARNED_NONE, learnedLines, fixFilesOf, fileTriggered, followOnSteps, CONFIG_TAGS, touchedChecks, ledgerHint, checklistShown, checklistNotice, usesCites, CITE_STOP, CITE_OWN, stemOf, citedFile, citedClaimGaps, ENGINE_FILES, SELF_WRITTEN, DEV_REQUIREMENTS, passedDrafts, declarativeChecks, BUMP_CMD, bumpedThisSession, recordHistory, USAGE_SEEN, recordUsage, FOLLOW_UP, relatedRequest, MUST_CARRY, owedTags, WAIT_SKIP, waitTags, logStop, PAUSE_ASK, paused0, externalStopSteps, SMALL_SKIP, smallChange, correctionsOf, additionOf, isUnchangedNote, CORE_FILE_FIX, carriesAnswer, answerWords, fileFixable, writeDetails, stopOutput
- **delete** (v1's prompt, stop, begin and check handlers, or only they call it): 8 names, 1,652 lines.
  promptHints, cmdPrompt, coreChecks, carryoverChecks, stopDecision, cmdStop, cmdBegin, cmdCheck

Done ahead of 1b (2026-11-08): the three v1 rules `pretoolHits` worked out on every tool call and threw away
(plain-writing, no-repeat, no-polling) are gone, with repeatRun, duplicateWork, pollWait and the after-edit write
record: hooks.mjs 9,833 to 9,678 lines. v2 selftest test "rules no engine refuses during the work ... are not computed"
fails on the old code.

#### Budget decision (2026-11-08, replaces the 2,000-line total below)
The user asked for the best solution: efficient, effective and fully featured. The sweep
([list](../../tools/starter/reviews/2026-11-08-v2-sweep.md)) showed the 2,000-line total cannot hold every behavior the
user saw working (estimate: 3,500 to 4,500 lines ported compactly, 5,000 to 6,500 as is). Decided:
Settled with the oversight session the same day (the user asked both sessions to work out the best solution together):
- Budget by what runs and when, not one total, as ceilings during the migration: the safety guard and mid-task notes
  (every tool call) at most 600 lines; the reminder (every message) at most 400; the end check (once per turn, loaded
  only at Stop) at most 2,000; the shared base modules (settings, paths, repo, git-guard) at most 700; the whole
  engine at most 4,000 lines without tests. The size test checks each part. After the migration each ceiling becomes
  a ratchet at the measured size: anything that adds lines removes some first. If parity truly needs more than a
  ceiling after compacting, the overrun is reported to the user with the parts that cause it; behavior is never cut
  to fit.
- Parity first: every sweep group the user has not retired is ported with a v2 test, or shown to be done another way
  by a v2 test. Only the retired kinds (each with its date) stay out.
- Port by kind, not line for line: end checks that are a pattern, a condition and an item text become rows of one data
  table walked by one evaluator; only what a row can't say gets code. One shared transcript reader, lesson comments
  one line each.
- Speed bars are hard: prompt, pretool and stop stay within 10% of today on the replay set, measured after each big
  slice; a port that slows a hook is reworked, not accepted.
- Effectiveness: each non-retired group is replayed on the real sessions (totals only): hits, real misses caught,
  false asks. A group that never fired, or is mostly false asks, is not cut: it goes on one short list for the user
  with its numbers (keep, simplify or retire). Everything else is ported without asking.
- Order: Task 2 decisions (retired first, then table row or code), the replay numbers, then the porting slices.

#### Budget for step 1b (2026-11-08)
"keep" means "still needed", not "port as is": 6,355 kept lines against a 2,000-line budget (Task 4) cannot move
unchanged. Counted with the same inventory; line counts include comments (about 30% of hooks.mjs is comment-only lines).
- Budget: 2,000 lines of engine code without tests, counted over tools/hooks/ (hooks entry, v2/, paths.mjs,
  git-guard.mjs). Code only another tool uses moves into that tool and counts there, not here: 59 names, 690 lines
  (audit, fit, survey, recall and new-project helpers).
- Already spent: v2 lib 744, start 117, end 185, paths 87, git-guard 90 = 1,223 (shadow.mjs and the guard re-export go
  in 1e). Room left for what comes out of hooks.mjs: 777 lines, unless v2's own files shrink.
- The 5,665 kept lines on the hook path, by job, with the target each is rewritten to:

| Part | Kind | Now (lines) | Target | How |
|---|---|---|---|---|
| Safety guards (pretoolHits and its helpers) | (a) must keep | 1,034 | 420 | one table of guard rules, one lesson line each; special cases only with a test |
| Paths, config, state, transcript reading | (a) must keep | 575 | 150 | DEFAULTS (218 lines) becomes a JSON file; transcript readers shared with v2 lib, not copied |
| CLI commands projects or tools call | (a) must keep | 425 | 110 | a dispatch table in place of the 300-line main block; v1-only commands go |
| The user's lines (acknowledged, running, session) | (a) must keep | 183 | 70 | one line builder with the status-lines toggle |
| Session start (notices, status, setup questions) | (b) simplify | 517 | 80 | the reminder text and STATUS head; setup and upgrade checks stay in audit |
| Generated files (skill mirrors, DIRECTORY, names) | (b) simplify | 530 | 0 here | moves to tools/skills.mjs, run by the session hook as a command |
| Everything else the hook path reaches (v1 end-check, routing and claim helpers kept by the safe-side rules) | (c) used only by (b) or by leftovers | 2,401 | 0 | deleted with the code that uses it; any piece a v2 test needs moves into v2 lib inside the targets above |
| Total from hooks.mjs | | 5,665 | 830 | |

- 1,223 + 830 = 2,053: 53 over. v2's own files give it back: shadow.mjs (23) and lib.mjs's long lesson comments
  become one line each (Task 4), at least 60 lines. If a target can't be met without losing a guard, the guard wins and
  the overrun is reported, not hidden.
- Order: (a) moves first, each part rewritten small with its tests ported; (b) next; (c) is deleted last, after the
  full chain shows nothing still calls it.
- Conditions (confirmed 2026-11-08): the scope is tools/hooks/, what runs on hook events. Code moved into another
  tool must not grow there: each commit that moves some reports every receiving tool's line count before and after,
  and the moved total stays at or under 690. Tests are not counted, but a selfcheck or selftest scenario for deleted
  code goes in the same commit as the code.
- Progress (2026-11-08), guards: the guard code is now `tools/hooks/v2/guard.mjs` (476 lines), taking hooks.mjs's
  helpers through `use(hooks)` because a static import back would be a cycle; hooks.mjs 9,678 to 9,137. No guard was
  dropped; upset-acknowledged no longer runs in the tool hook because only v1 ever sets it. v2 lib 744 to 709 and end
  185 to 163 (lesson comments one line each). Still over the 420 target: the guard helpers left in hooks.mjs (secrets,
  gitignore, push, held runs, browser, people's folders) move or shrink with the table rewrite.
- Guards, decision (2026-11-08): 569 lines (guard.mjs 477 + 92 of helpers in hooks.mjs) against 420. Every remaining
  line is a refusal or a special case with its own scenario; a table form would save under 50 lines and lose none of
  them only by moving text into data. Overrun of about 150 reported; the guard wins.
- Paths/config (2026-11-08): DEFAULTS became tools/hooks/defaults.json (86 settings, checked equal to the old object),
  with one line per setting in tools/hooks/SETTINGS.md: hooks.mjs 9,137 to 8,922.

#### syncAll and the last 4 importers (1b; written 2026-12-09 for oversight's review, before any code)
Goal: no tool imports hooks-main.mjs (the v2 selftest's LEFT list, now new-project, packs, skills and starter, ends
empty), with the generated files byte-identical to today.

Inventory: a static walk over hooks-main.mjs at e864c9c, with strings and comments stripped. A plain walk
over-counted: the word "route" in a text string pulled in the router.
- syncAll's closure: 41 names, about 383 lines.
  - syncSkills, with the mirror helpers (generatedSkill, mirrorText, mirrorFresh, stamps, excludeCopies,
    gitExcludeFile);
  - syncDirectory (directoryBlock, ownChecks, playbooks, routableSkills, noteMeta, triggersOf, menu,
    loadRequirements, withKnowledgeDirs);
  - syncNames, syncEngineChecks (ENGINE_CHECKS, isEngineCheck, shippedChecks, checkKey, ENGINE_CHECKS_HISTORY) and
    syncTwin;
  - plus CORE_SKILLS, writeIfChanged, firstHeading and doneWhen.
  - Every import it needs is already a shared module: settings, enginewrites, paths, state, names, setupinfo, fit,
    near and menu.
- What else the four take:
  - Already in shared modules, only re-exported by hooks-main: usageOf, today, config, ROOT and bulkDir (settings);
    starterSources, findLibrary, starterLink and STARTER_LINK (fit); setupCompleteness and setupInterview
    (setupinfo); flushEngineWrites (enginewrites).
  - Owned by hooks-main, all small: TEST_GLOBS (3 lines), noteEngineChange (6), changelogSince (12), breakingItems
    (7), upgradeReport (13), withReviewBlock (14), fastestBench (11), probeEngine (16) and fitGaps (13).
  - onPath comes out of makeGates(io) but uses no io.
- Shared with the hook itself: playbooks, routableSkills, noteMeta, triggersOf and loadRequirements also serve
  hooks-main's router and end check. The new module owns them, and hooks-main imports them back (one copy).

A fifth importer (oversight's review, 2026-12-09): audit.mjs imports about 50 names from hooks-main in one
multi-line import, among them playbooks, routableSkills, loadRequirements, menu, generatedSkill, mirrorText,
directoryBlock, route and writingProblems. The LEFT test's regex can't cross line breaks, so it missed it. audit.mjs is
out of this section on purpose: it needs the router and the end-check readers, which 1d moves or deletes. It stays on
LEFT by name, and the re-exports it uses stay in hooks-main on purpose until 1d.

Rules for every step:
- One commit each; the LEFT list loses one name per importer commit. Before each: the v2 selftest, the touched
  selfcheck tags and the audit.
- A new engine file goes on every list in the commit that creates it: new-project.mjs's engine file list (line 42),
  the v2 selftest copy lists, PROOF_PATHS (selftest-cache.mjs) and the size budget. Otherwise a project made or
  upgraded after that commit gets a hooks-main that can't load.
- Re-exports: hooks-main re-exports each moved name until its last caller outside audit.mjs has moved (S6). The rest,
  for audit.mjs and the selftest (selftest.mjs reads H.playbooks() at about line 1588), go in 1d with the router move.

- [x] S1 (done 2026-12-09: 361 lines and 48 names moved, REQS and knowledgeRe with them; golden diff empty on all three
  inputs, each control caught; the size budget follows imports from v2, which reaches no sync.mjs yet, so it has no
  list entry) tools/hooks/sync.mjs, on all the lists above in the same commit: the 41 names move whole (only imports
  change), and hooks-main imports and re-exports them. In the same commit, the LEFT regex learns multi-line imports
  (`import {` ... `} from` across lines), and audit.mjs joins LEFT by name. Tests:
  - v2: sync.mjs imports neither hooks-main.mjs nor hooks.mjs, and a multi-line import fixture is caught by the LEFT
    regex.
  - A golden run, "old" being the commit before S1. The old and the new syncAll, each on its own scratch copy, must
    give no diff (DIRECTORY.md, skill mirrors, names, engine checks, the twin, the git exclude lines). Inputs: the
    starter; one split-layout project (.anzuelo/engine); one project with packs and library skills enabled.
- [x] S2 (done 2026-12-09: 95 lines, 10 names with SELF_ONLY_REVIEW; fitGaps reads the setup interview, so it went to
  upgrade.mjs, not fit.mjs; settings.mjs exports its CONFIG for it; the import pattern also catches re-exports and
  multi-line destructured dynamic imports) Small moves, upgrade.mjs on all the lists in the same commit:
  - onPath becomes a module-level export of gates.mjs; makeGates returns the same function.
  - The upgrade helpers (TEST_GLOBS, noteEngineChange, changelogSince, breakingItems, upgradeReport, withReviewBlock,
    fastestBench, probeEngine) move to tools/hooks/upgrade.mjs, and fitGaps moves to fit.mjs if its closure is
    fit-only.
- [x] S3 (done 2026-12-09) skills.mjs imports settings, fit, sync and enginewrites. LEFT -1.
- [x] S4 (done 2026-12-09) packs.mjs, including its dynamic import of syncAll after install or prune. That import is covered by the
  v2 selftest's `packs.mjs install knowledge` in a split layout (selftest.mjs about line 2996) and by selfcheck's setup
  (selfcheck.mjs line 226). LEFT -1.
- [x] S5 (done 2026-12-09) starter.mjs. LEFT -1.
- [x] S6 (done 2026-12-09. Found on the way: the upgrade printed its log before these children ran, so their
  "skipped" lines never showed, the fit check's old one included; they now print at once. The split layout never
  reaches the children: new-project --upgrade refuses a project with no tools/hooks/hooks.mjs at its root, and a split
  project upgrades by moving its engine clone, so the split half of the test moves a release-made split install's
  engine to this commit and runs sync, the audit and the hooks. The test passes on the old code too, since hooks-main
  still re-exports the names; each child pointed at a missing module fails it (3 mutants killed)) new-project.mjs: the
  static import, plus the child probes, which point at the new modules in the destination.
  - The probes are flushEngineWrites at about :812 and fitGaps at about :855. The one at about :881 reads
    setupInterview, INTERVIEW, INTERVIEW_AFTER, INTERVIEW_APP and config through `import * as h`, and becomes named
    imports from setupinfo.mjs and settings.mjs.
  - Today their spawnSync results (about :809-812, 855, 881) are never checked. This step checks each: a failing child
    is reported, not ignored.
  - LEFT then holds audit.mjs alone.
  - Test: upgrade a project made from the last release tag, whose engine has no sync.mjs, in both layouts (plain, and
    split with .anzuelo/engine, where the children build dest/tools/hooks paths). It asserts each child exits 0 with
    its expected output.
- [x] S7 (done 2026-12-09: the v2 size test passes; it counts the modules v2 reaches, and v2 reaches neither sync.mjs
  nor upgrade.mjs, so the move leaves the counted size as it was) The size budget is measured again for the whole move.
- For 1d (found in S6): new-project's baseCommit, which finds the starter commit a project's engine came from, walks
  only commits that touched hooks-main.mjs or hooks.mjs. A commit that changed only sync.mjs or upgrade.mjs is matched
  to an older one, as any change outside those two files already was.
Done when: LEFT holds audit.mjs alone (named, for 1d); the golden sync diff is empty on all three inputs; v2 and the
selfcheck tags dev-new-project, upgrade-review and layout-split pass, plus the skills and packs tags; then one chain
pair.
Not in this section: deleting the old engine's code (1d), audit.mjs's imports and the remaining re-exports (1d), and
the CLI (1c).

#### 1e: retiring the old engine (written 2026-12-16 for oversight's review, before any code)
Inventory at c39ade1 (a read-only import graph over the 192 shipped files, each claim with file:line, key ones
re-checked by hand). What it changes about 1e as written above:
- `tools/hooks/hooks.mjs` is no longer the old engine: it is a 30-line entry that every hook setting runs
  (`.claude/settings.json`, `.codex/hooks.json`, wire.mjs's local settings), handing the six events to `entry.mjs`.
  `entry.mjs` sends prompt and stop to v2 and the other four events to `hooks-main.mjs` under both engines. So
  hooks-main.mjs is shared too. Only 3 shipped files belong to the old engine alone: tools/hooks/v2/shadow.mjs,
  tools/hooks/trigger-cases.mjs, and docs/checks/session-checklist.md (all 3 removed in the flip, 2026-12-20) (its only runtime reader is the v1 branch at
  hooks-main.mjs:1385; v2 uses V2_SESSION). The rest of the old engine is code inside shared files.
- The switch is read in one place, `state.mjs:76` `engineOf` (config `"engine"`, or env `STARTER_ENGINE`).
- No project under /data/projects sets `"engine": "v1"` (read-only search of their config files, 2026-12-16).
- Today's upgrade removes only a hand-kept list (`RETIRED_FILES`, new-project.mjs:76), each backed up first to
  `.cache/upgrade-backup/<stamp>/<path>.orig` (new-project.mjs:738-758). In the `.anzuelo/engine` layout the engine is
  a git clone fast-forwarded, so upstream deletions vanish with git history as the only copy.

Decisions for oversight (two places where the plan above contradicts later decisions):
- D1, keep the name `hooks.mjs` as the one entry (recommended). Renaming it would rewrite every project's hook
  settings and the 514 references, and wire.mjs finds the engine's hooks by that name (the 1c decision). The Done-when
  grep becomes `git grep -nE "STARTER_ENGINE|engineOf|cmdPrompt|cmdStop|v2shadow|shadow\.mjs|session-checklist"`
  outside plans, changelogs and reviews: empty. The "29 docs' paths" item is dropped: the path stays.
- D2, keep `selfcheck.mjs` as the one engine's second suite (recommended). It holds 1683 tests that pass under v2;
  the upgrade passes only when it and the v2 self-test both pass (new-project.mjs:953-956); it alone writes
  `engine-proof.json`, which the push gate reads. 1e deletes only its 68 retired scenarios and its v1-only parts (the
  trigger-cases block). Merging it into the v2 self-test stays with Task 5.

Steps, each its own commit, each with v2, the old suite, the audit and the trial; one release pair at the end:
- [ ] 1e-1 One engine in code, no file removed (medium, about 300 to 500 lines deleted). `engineOf` returns v2
      always, and the env override goes. Deleted: hooks-main.mjs `cmdPrompt`, `cmdStop`, `cmdBegin`, `cmdCheck`, the
      shadow call and the non-v2 branches (1385, 1402, 2101); cli.mjs's old begin and check (also run under BENCH
      today); v2/guard.mjs's `upsetUnacknowledged` (TODO(1e)); turnlines.mjs:86's branch; selftest-cache.mjs's engine
      label; the 68 retired scenarios. trial.mjs and entry-test.mjs stop pinning v1. A project whose config still says
      `"engine": "v1"` gets one plain line at its next upgrade review: "The old engine option is gone; this project
      now runs the one engine." (oversight, 2026-12-16: projects outside /data/projects can't be searched, so this
      line is how they learn it). Test: such a project (and one with `STARTER_ENGINE=v1`) runs prompt and stop on v2
      with no error and no old-engine output, and its upgrade review has that line. Fail first: on today's code the
      test sees the old engine and no line.
      D1 and D2 approved by oversight (2026-12-16). 1e-3's removal waits for the owner's own OK, relayed; its tests
      and backup machinery may be built behind a switch that stays off.
      Found while building (2026-12-16): the 3 files stay in the starter until 1e-3. Deleting one from the starter is
      already a removal from users' projects in the `.anzuelo/engine` layout (the upgrade fast-forwards the clone), so
      it waits for the same OK. After the old prompt and stop went, 63 more functions and constants in hooks-main.mjs had
      no user left anywhere in the repo (checked by name, dotted use and string mention, round by round) and went too:
      1,650 lines. Split in two commits:
- [ ] 1e-1a The runtime: the switch, the old prompt, stop, begin and check, the shadow call, the v1 branches, the dead
      helpers, the `"engine"` default; the upgrade line; the entry and trial tests stop pinning v1; the fail-first tests.
      Two reviewers given the code (2026-12-16) found, all fixed before the commit: 9 check tags whose only "REQ:"
      markers were in the old code, so the audit failed and every project's upgrade would have been refused (each is
      still enforced by v2, the triage's "another way": markers added there); the upgrade line held ": ", so the
      review parser could never mark it decided (reworded, and the test now parses it); a heading edit made every
      project's untouched session-checklist.md read as its own (reverted); the `.anzuelo` layout line repeated on every
      upgrade and had no test (now once, noted in the engine log, tested); two functions with no caller still named
      deleted helpers, and 19 names left unused (removed; ESLint no-unused-vars and no-undef clean but for two older
      ones); the parity test read the current file as "the old engine" (it reads the last commit that had it).
      Lesson for name-based dead-code sweeps: a comment or a same-named function in another file hides a dead one, so
      finish with a linter's unused-name pass.
      Two more lessons, from the review of 1e-1a (2026-12-16):
      - A declaration behind a `//` comment, inside a try that returns '' on error, failed silently for every turn with
        a peer session open (fixed in its own commit). The test only proved the peer's line was left out, which an
        empty result also passes. A test that proves something is left out also proves something is kept.
      - A function left with no caller is not dead until its readers are checked. The old stop's recordUsage was the
        only writer of runbook-usage.json, so the harden notice and the 60-day cleanup list had read stale counts
        since v2 became the default. That is a port (parity), not a deletion.
      - Checking each commit of a reorder: a scratch clone checked out detached fails 7 of the old suite's `.anzuelo`
        upgrade tests (they pull from a branch); the released e910e197a fails the same way. Check out on a branch
        (now a step in tools/starter/runbooks/improvement-loop.md).
      - A test that copies the starter into a project (the upgrade's "edited file not asked about again") fails in a
        worktree with uncommitted engine edits: the copy's engine matches no starter commit, so it reads as unknown
        origin. Judge it on the committed state (a scratch clone with the diff committed), not the dirty worktree
        (1e-1b, 2026-12-16).
      Removed with the old engine (oversight, 2026-12-16): hooks-main.mjs's overlapNotice and scopeNotice, with
      READ_ONLY, READ_PART and CHECK_RUN where nothing else uses them. They are the old engine's two notices during
      work (a test run still going; a new user message while helpers run). Nothing reaches them since 1e-1a set
      V2_PRETOOL on every pretool, and pretool.mjs (plan 1c-5) no longer calls them. They go with the old engine's
      retirement, which the owner is deciding, not before.
- [x] 1e-1b The test suites: the old suite's v1 branches (about 50 sites) and its 68 retired scenarios with
      tools/starter/reviews/v2-retired.txt; the v2 self-test's remaining pins. No behavior changes.
      Done 2026-12-16: the 68 retired tests are gone (no name from the list is left in selfcheck.mjs), with the code
      that skipped them and the list file. Its other readers changed with it: push-release.sh (a git add of the missing
      file would stop a release), its check, the starter-tested allowance in selftest-cache.mjs, the audit's citation.
      The old stop's recordUsage (no caller) is removed; its usage-quiet test runs on usage.mjs. The publish-safe
      "request stored in full" check reads v2/end.mjs. The v2 self-test's two remaining pins test that an old setting
      is ignored, so they stay; its timing check now looks for the stop call, not the env pin. Old suite: 1683 counted
      (1684 before; the one gone is the retired-list check). A test that copies the starter fails in a worktree with
      uncommitted engine edits (its engine matches no commit), and passes once committed (proven in a scratch clone).
- [x] 1e-2 Words (small). AGENTS.md rule text stops advertising `"engine": "v1"` (and `CLAUDE.md` with it);
      docs/playbooks/engine.md and the docs that link session-checklist.md drop those mentions. The D1 grep is empty.
      Done 2026-12-16, smaller than planned: 1e-1a already took the `"engine": "v1"` sentence out of AGENTS.md (the
      CLAUDE.md twin follows at sync), and engine.md names the old engine nowhere (only the v2 self-test's path). The
      one misleading text left: DIRECTORY.md's row, generated from session-checklist.md's heading, said the file is
      "injected at session start and after compaction"; nothing has read it since 1e-1a (v2 shows V2_SESSION). Its
      heading now says it is reference only. Parity (rule 16): nothing removed; the file's items stay word for word
      until 1e-3. The D1 grep is not empty yet and can't be before 1e-3: what it still finds is session-checklist.md,
      shadow.mjs and v2shadow (the 3 files that wait on the owner's OK), the v2 self-test's two pins that prove an old
      setting is ignored, one comment in hooks-main.mjs, and STATUS history.
- [x] (DONE 2026-12-20: the flip on the owner's yes, b811b8769, released in 9775ad639 after a clean data-safety review
  and a passing release pair.)
  1e-3 The upgrade removes what the starter no longer ships (data safety; oversight puts it to the owner before
      it runs; rule 16, user-visible).
      Removed from a user's project, each after a backup, nothing else:
        1. tools/hooks/v2/shadow.mjs
        2. tools/hooks/trigger-cases.mjs
        3. docs/checks/session-checklist.md
        4. the `"engine"` key in `tools/hooks/config.json` (or `.anzuelo/local` config), only when it says `"v1"`,
           and `"v2shadow"` if set; the rest of the file is kept byte for byte.
      Classic layout: the three files join `RETIRED_FILES`, backed up to `.cache/upgrade-backup/<stamp>/<path>.orig`
      and then removed, as today. A project's own edited copy of a file (it differs from every shipped version) is
      kept and listed in the upgrade review instead of removed. The config key is backed up the same way.
      `.anzuelo/engine` layout: the fast-forward removes the files; the rollback (checkout of the previous engine
      commit) restores them; the config key lives in the project's own `.anzuelo/local` and is handled as above.
      The upgrade review lists each removal in one plain line ("Removed: the old engine's test file
      tools/hooks/trigger-cases.mjs, backed up in .cache/upgrade-backup/...").
      A guard against silent leftovers: a test that every file dropped from `--engine-files` since the last release
      is in `RETIRED_FILES` or listed as kept on purpose.
      Tests (in a scratch project made by the last release, never a real project):
        - backup and restore: after the upgrade the 3 files are gone, each `.orig` is byte-identical to the file
          before, and copying the backups back restores the project byte for byte (files and config);
        - a project's own edited copy of session-checklist.md is kept and named in the review;
        - a config with other keys keeps them unchanged, only `"engine": "v1"` and `"v2shadow"` go;
        - `.anzuelo` layout: upgrade, then rollback, brings the 3 files back;
        - an upgrade run twice removes nothing more and makes no second backup of the same file.
      Reviews: two independent reviewers given the code (deletes files in users' projects).
      Machinery built 2026-12-16, switched off (oversight's go: the machinery first, the flip on the owner's OK):
      tools/hooks/oldengine.mjs (`RETIRE_OLD_ENGINE = false`), called from both upgrades; with it off an upgrade
      removes nothing (tested). Differences from the text above, each from the two reviews:
        - the backups also go to `.cache/old-engine-backup/<stamp>/`, which no upgrade prunes, and the review line
          names that copy: `.cache/upgrade-backup/` keeps only the newest 3 upgrades, so its copy would vanish;
        - `.anzuelo` layout: the line says `git -C .anzuelo/engine show <old>:<file>` to get a file back; a checkout of
          the old commit would leave the engine off its branch, and the next upgrade's pull would fail;
        - a file is kept and named (never removed) when it can't be compared with a shipped version (no git history),
          is not a plain file, isn't UTF-8, or its backup slot already holds something else; an error on one file keeps
          it and goes on, so no half-done step stops the upgrade;
        - the config is cut by its top-level members, as raw bytes, and written whole (temp file, then rename); a file
          that isn't UTF-8, gives a key twice or doesn't parse is left as it is and the review asks for it by hand.
      The flip (on the owner's OK, one commit): `RETIRE_OLD_ENGINE = true` and `git rm` of the 3 files, plus their
      readers, found by the review: selfcheck.mjs (reads trigger-cases.mjs and session-checklist.md), settings.mjs
      VERBATIM_ENGINE, audit.mjs TEST_FILES, selftest-cache.mjs PROOF_PATHS, new-project.mjs's ENGINE list (2 entries),
      v2/selftest.mjs (imports shadow.mjs), v2cli.mjs (shadow mode), DIRECTORY.md's row. Then grep the 3 names again.
      Lesson (2026-12-16): a test run that crashes leaves the previous run's results file in place; reading that file
      after a deliberate break showed all PASS. Judge a run by its own exit code and last line.
Done when: the D1 grep is empty; v2, the old suite, the audit and the trial pass; the backup and restore tests pass in
both layouts; a release pair passes on the last 1e commit.
Not in 1e: merging selfcheck.mjs into the v2 self-test (Task 5); renaming hooks.mjs (D1).

### Task 2: one place for each rule
**Files:** `AGENTS.md`, `docs/checks/user-requirements.md` (generated), `tools/hooks/requirements.json` (retired), `skills/project-rule/SKILL.md`, `tools/audit.mjs`
**Uses / provides:** uses Task 1
- [x] A rule's text lives in AGENTS.md only (CLAUDE.md stays generated); its check is a Done when marker or a test.
      Done 2026-12-16 as text (a2): the project-rule skill says the rule's text lives in AGENTS.md only, the row is
      the index, and runbooks, skills and memory notes point at "AGENTS.md rule N" instead of restating it.
- [x] Memory notes point to the rule instead of restating it (a3, the same skill step and a Pitfalls line).
- Dropped 2026-12-16 (oversight's ruling, on this session's proposal; the owner can reverse it): "user-requirements.md
  becomes a generated index" and "requirements.json is retired, its safety items move into the v2 guard config".
  Why: the rows of user-requirements.md are the user's own dated principles and each project owns its rows, so
  generating the file means migrating every project's own file; requirements.json already is the one place for check
  definitions (v2's end check and every pack read it, about 30 readers), so retiring it is a big data migration for
  no gain. Instead the audit proves each row is real (below). To reverse: a data-safety migration plan of its own,
  with two reviewers.
- [x] The checks the starter ships for packs and library skills (app 21, knowledge 9, library 36) already run under
      v2: engineChecks() keeps each requirements.json entry whose tag is in the shipped engine-checks.json, which holds
      all 66 (reproduced 2026-12-13: 65 of 66 returned, version-bump ships off; 1 of 66 without engine-checks.json).
      Done, each failing first: (a) a v2 self-test pinning that pack and skill entries run, and v2 names the root when
      the file is missing (2f8db5d5); (b) the audit warns, and both upgrades re-check after the copy, when a pack or
      skill tag is missing from the engine-checks.json in use (tools/checks-gap.mjs; never at hook time; the
      project-watch runbook's step 1 names the warning). Not done, on purpose: incident-trigger
      on the skill opened (it requires that skill, so as a check it could never fail; the start reminder already
      suggests incident-response from the words, as a hint, and nothing about it changes).
      tools/starter/reviews/2026-12-13-shipped-checks-mapping.md.
- [x] Audit fails on a rule with no check, or a check whose rule text says otherwise; project-rule writes two sources.
      Done 2026-12-16 (a1, the audit's last sweep, test tag requirement-rows; oversight's ruling): a requirements row with an empty tag cell, and a check whose "rule" names a
      hard rule AGENTS.md doesn't have. The starter FAILs; a project WARNs in one line with the count and the row
      numbers, so it never refuses an upgrade (shipped rows are covered by the starter's FAIL). "A check whose rule
      text says otherwise" was dropped as noise: its mechanical form (the tag listed in its rule's enforcement row)
      named 13 in the starter itself. Measured read-only on the 6 watched projects: one would see 11 rows and 2 rule
      numbers named; the rest 0.
- [x] Run `node tools/audit.mjs`. Expected: PASS. (2026-12-16 on a11ba097a: PASS, the new sweep 36 PASS.)

### Task 3: the agent picks the runbook
**Files:** `tools/hooks/v2/start.mjs`, `tools/hooks/v2/end.mjs`, runbook front matter
**Uses / provides:** uses Task 1; merges with the questions-follow-runbooks end check
- [x] Start: no keyword-forced runbook; a menu of the 3 closest by description with one-line purposes and "pick the
      one that fits, or none". Upset and question hints stay; safety reminders unchanged.
- [x] End: held to the runbook(s) opened; a work turn, or a knowledge question, that opened none is asked once to
      open the closest (listed) or say in one line why none fits. Triggers shrink to a few phrases that rank the menu.
- [x] Ease off trigger words (user, 2026-11-07). Principle: a word match may force (refuse or require) something only
      where skipping it could cause harm that is hard to undo: safety, privacy, other people, or an irreversible or
      outward action. Everything else is a hint the agent may ignore (runbooks, skills, upset and rule handling).
      Guards that pass today: protected and versioned files, generated mirrors, mixing people's data, risky git,
      outward actions, forbidden commands, the installed browser, the setup file, secrets, AI credit, private terms,
      the user's own words kept out of shared files.
- [x] Inventory every word match in the engine into this plan: keep each that passes, with its reason; turn the rest
      into hints.
      Inventory done 2026-12-16 (step a): tools/starter/reviews/2026-12-16-word-match-inventory.md, 71 sites:
      15 refuse a tool call (all in the guard; the user's words allow the call; 12 guard harm hard to undo), 22 hold
      the turn (answer quality and records; 2 guard harm hard to undo), 11 route a runbook the end check then holds
      (the trigger lists, menu codes, engine upgrade, runbook edit, standing-rule words), 19 hints, 4 other. The
      decision per row is step (c). Found on the way, for a decision: a "good pausing point / stop here" message
      (pause.mjs PAUSE_ASK, end.mjs pausedTurn) lifts every end hold of that turn, the security ones included.
      Fixed 2026-12-16 as its own commit before (b) (oversight's go): a pause turn still holds once for unreviewed
      security work ("Before you restart"), and nothing else; the engine has no end hold for secrets (the guard
      refuses them during the work). v2 test "pause-stops keeps one hold" failed before (nothing held), passes after.
      Cases to cover: a message that only mentions "trigger words" was routed to that runbook twice; an
      upgrade message naming only the version ("upgrade to <hash>") went to the project runbook on words in its list
      of fixes, and the end check held it to that runbook's items (patched with a pattern on 2026-11-08; the menu
      should make that pattern unneeded).
- [ ] Replay over real sessions (totals): picked-and-opened share, "why none" asks, false asks, against the keyword
      router on the same turns.
      Tool built 2026-12-16 (step a): `node tools/starter/routing-replay.mjs --watch <watch.local.json>` reads the
      session transcripts read-only and prints counts and runbook names only (its test proves no request text gets
      into them). Before, on the 6 watched projects (122 turns typed by the user, 30 opened a runbook, 59 were work):
        - opened-share, the runbook routed today was one the turn opened: 30% (9 of 30); the menu of 3 (name, summary
          and triggers ranking, none forcing) listed one it opened: 47% (14). On the older history.jsonl of the 2
          classic projects (95 turns that opened one): today 53%, menu 55%; a menu by name and summary only: 29%,
          so triggers stay as ranking phrases.
        - forced routes: 22; the turn opened another runbook in 4; 9 are not in the menu (menu codes among them).
        - the planned "open one or say why none" ask: 21 of 59 work turns (36%) unfiltered, judged 14 false (resume
          messages, status questions without "?", upset messages, follow-ups); with the filters (resume or continue,
          a question in any form, upset, a follow-up in a session that already opened a runbook): 7 (12%), judged 1
          false (2% of work turns). The filters go into step (b) with the self-test cases.
      Oversight's gates for (b), 2026-12-16: opened-share at least today's, false asks under about 10% of work turns;
      exact routes (menu codes, engine upgrade, runbook edit) keep their "Done when" list at the start; the ask is
      once a turn, never on a question or a short reply; one quick reviewer and the replay before and after.
      As built 2026-12-16 (step b): start.mjs `menuFor` is the measured ranking (the replay now calls it: 47% recent,
      55% older history); the menu replaces the "Closest runbook" line and is saved with the turn (`menu`), so the end
      check holds a menu pick to the runbook it opened (chosen) and asks from the saved menu without ranking again
      (end size unchanged, 3231). The ask is skipped on a question, a reply of 3 words or less, an upset turn, and a
      short follow-up once a runbook is open. Trigger phrases still force their route until step (c) decides each
      row. Step (c), 2026-12-16 (oversight's go; tools/starter/reviews/2026-12-16-word-match-decisions.md): row 14
      (the wakeup guard) is a note now; a trigger forces only with `force: true` (else it leads the menu), and the
      rules runbook still forces on rule words; the plan runbook has `force: true` (oversight's ruling: "make a plan"
      asks for it by name), the project runbook does not; replayed 47% (30% before) and 60% older (53% before). The replay after: only once a release with (b) reaches projects (STATUS Next, revert if below today's).
- [x] Run `node tools/hooks/v2/selftest.mjs`. Expected: ALL PASS, menu and ask cases included (test "runbook-menu").

### Task 4: stop the pile-up
**Files:** `tools/hooks/v2/selftest.mjs`, `tools/starter/runbooks/improvement-loop.md`
**Uses / provides:** uses Task 1
- [x] One lesson line per fix (runbook Pitfalls or the commit), not a paragraph in code; a fix tries delete or
      simplify first; a new special case gives a one-line reason in the commit. Done 2026-12-16: a Done-when line in
      tools/starter/runbooks/improvement-loop.md, and each v2 file's comment-only lines are a ratchet (below).
- [x] A line-budget test, as reworded by oversight 2026-12-16 (measured: v2's own 4,332 lines, 3,042 of them code, 1,220
      comment-only): v2's code lines (no blank or comment-only line) frozen at 3,042, the base modules' at 3,198, each
      file's comment lines at today's count, all in tools/hooks/v2/budget.json; they only go down (over fails; under
      fails naming the number to write), no more dated raises. The guard's 800 and the reminder's 400 stay raw lines.
      Existing comments stay beside their code (moving them is judgment, not bulk work). 2,000 stays the target for
      v2's code, as its own later task decided item by item.
- [x] Run `node tools/hooks/v2/selftest.mjs`. Expected: the budget test passes (700/700, "v2 code 3042/3042").

### Task 5: faster tests
**Files:** `tools/hooks/v2/selftest.mjs`, `tools/starter/runbooks/release.md` or the improvement-loop runbook
**Uses / provides:** uses Tasks 1 and 4
- [x] A fast set (v2 selftest, guard and routing scenarios) under 1 minute on every commit; the full chain before a
      release only; trial rounds only when the user starts them. Done 2026-12-16 (oversight's go after measuring:
      v2 full 174 s / 169 s on 28 / 4 cores, serial; 15 of 700 tests took 134 s): `selftest.mjs --fast` skips 7
      slow groups (installs, upgrades, temp, publish-safe, CLI golden, the starter's own tests) and names them; it
      keeps the size and both speed tests; a release run refuses it. The release chain runs the full sets.
- [x] Both commands and their times written in the runbook the release uses (improvement-loop, step 1 and the
      release scripts: a fail-first or bite proof whose test is in a skipped group uses the full set).
- [x] Run `node tools/hooks/v2/selftest.mjs` (the fast set) and time it. Expected: under 60 seconds. 43 s, 661 passed.
- [ ] The chain's warm-up on `--fast` (about 2 min less per chain), proven by one chain pair with both speed tests
      judged and no closer to their limits than 92ad29aff's pair; otherwise the full warm-up stays.
- [x] The trial's 4 samples in parallel, capped at the core count, timing checks serial (local AI ticket after the
      shared-files check), with a test that parallel and serial give the same results. 173/173 in 139 s in parallel,
      392 s with TRIAL_SERIAL=1, 199 s on 2 cores.
      Lesson (2026-12-16): a local AI ticket whose test takes about 4 minutes makes the coder rerun it until its time
      runs out (this one escalated on the coder's exit with its tests passing). A ticket's test stays under about 30 s;
      the slow end-to-end run belongs to the review. And a pool test needs fewer lanes than jobs: 2 samples on 2 lanes
      hid lanes that ran one job and stopped.
