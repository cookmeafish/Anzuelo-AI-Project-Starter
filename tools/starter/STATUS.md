# Starter status

Where work on the starter itself stands, for the next session. Projects never get this file (their own is
docs/STATUS.md, which here is the template new projects start from).

## Queue (oversight, for the user, 2026-11-12; in order, tick as done)
- [x] 1. The work log (released in c2f1528, 2026-11-12; follow-up fixes from its first live day in the next release).
- [ ] Order from 2026-11-14 (oversight): (1b paused 2026-11-24, for the owner to confirm: its leak is Windows-only, the
  Linux slab stayed flat across the chains, and the Stop hook's median on real turns is 128 ms of a 1000 ms budget) 1b's release (docs/plans/2026-11-14-fewer-process-starts.md) and its 3-chain
  soak, then quiet-screen Tasks 2-5 with 3b and the Task 4 boxes (docs/plans/2026-11-13-quiet-screen.md), built from
  the real holds in the projects' stop logs and proven by replaying them, ahead of the boundary tasks. Why: false
  holds hit every project every day (that day 14/10/9, 9/8/7 and 5/4/2 items).
- [x] After the quiet-screen boxes (oversight, 2026-11-14, from an audit the user asked for: do standing asks become
  enforced rules?): (1) a requirement row whose tag checks only part of it: project-rule's Done when maps each clause to
  the line or test that checks it, or marks it "judgment" with a Done when line; the audit fails a row of several
  clauses with one tag ("split or map each clause"); test: a 3-clause row with one tag fails. (2) Standing asks phrased
  as "every/each/all <thing> ... (in|across) the app / on every page / everywhere" count as standing requirements like
  always/never/must, and the end check keeps them until the row exists (3 of the last 6 had no row after an hour);
  test from the phrasing pattern in general terms.
  (2026-12-08: part (2)'s gap found: "every X has/should" already routes as a standing rule, but an instruction by place
  ("use the brand font on every page", "... across the whole app", "... everywhere") routes nowhere. Drafted for the
  local AI: a two-way task on app-port, tools/hooks/v2/lib.mjs only, no new lines, with a 10-case node test that fails
  today (6 by-place rules, 4 non-rules). The hand-off was held by this session's outward guard (the old engine; fixed
  in 94f54c7), so oversight had it done here: part (2) DONE 2026-12-08 (STANDING_WHERE in v2 lib.mjs; test fails on
  the old code; v2 493/493; old suite rule-request and route-precision under v2: the same 4 known failures before and
  after; sweep of 794 real typed messages: none newly routed as a rule). Part (1) DONE 2026-12-08: tools/hooks/reqrows.mjs,
  read by the audit; rows dated after 2026-12-08 only, so no existing row or project breaks (1 of the starter's 53
  would have); project-rule's Done when asks for the mapping; a planted bad row failed the audit.)
- [ ] 1b. (2026-11-14, nonpaged: one release chain leaves +40 MB nonpaged, nearly all tag File (about 100k objects),
  paired one for one with paged tag D2d (a tag in ntoskrnl.exe). Probes, 1,000 starts each: every start of a program
  outside System32 (node.exe, git.exe, even a copy of whoami.exe in a temp folder) leaves one D2d and about one File
  for good; whoami.exe and powershell.exe from System32 leave none; creating, reading, copying or deleting files
  leaves none. Since boot (2026-11-12): 6.2M File objects (2.37 GB nonpaged) and 6.0M D2d (184 MB paged), freed only
  by a restart. Smart App Control is off; the kernel components left are the anti-cheat driver (vgk, boot start)
  and Defender's real-time scan, which the user decides about. Our side: fewer process starts per chain (hooks run
  in one process per test file, not one per call). Measured with scratch leak-steps.sh, per step: v2 +4k, old suite
  +26k, v2-sweep +53k, trial +18k, audit 0.)
  (2026-11-13: measured with tools/starter/pooltags.ps1. The Key growth was three orphaned whole-disk searches,
  stopped and now refused by the no-disk-scan guard. What stays per old-suite shard is NTFS blocks of deleted test
  files (Ntff, NtfF, about 250 MB at +10 min). Next: fewer files per test copy (no-leaks plan, Task 5), then the soak.)
  No-leaks Task 3, right after the three upgrades: the paged pool stayed +507 MB after the two chains of
  4680b8a (2573 -> 3080 MB); top tag Key (registry key blocks, 317 MB, 1.22M live), then MmSt, FMfn, Ntff, Toke. Find
  what opens a registry path per test copy or process by a tag diff around one shard; save a tag baseline
  (pooltags.ps1, into tools/starter/) right before the next chain. Fixed only after the multi-chain soak.
- [x] 1c. (closed 2026-12-08, each with evidence. Fixed, each test failing on the old code: the audit reads a plain
  one-word name in an enforcement cell as a tag only when a check uses it (reqrows.mjs tagsInText); a filler word in a
  link or image target is not flagged (writing.mjs); a file git ignores is data for the security and name checks
  (lib.mjs securityGaps, end.mjs nameVarGaps). Already right, now pinned by a test: "ignore her" is no injection; a
  deferring promise waits; starter reports and STATUS are self-written (SELF_WRITTEN, de58b8a); waive refuses an
  unknown tag (de58b8a); timings are judged by the speed test and each release chain. DROPPED: "a delivered wait
  item closes": a sweep of 14 real sessions showed word matching closed about half wrongly and an all-words rule
  closed none (tense changes the words); a wrong close drops a promise, so waiting items close only by `log done`,
  pinned by a test.) Live false holds from c2f1528 (oversight, 2026-11-12), each a test: an item the final answer delivers closes
  (a "wait" item too); a promise in a sentence that defers it ("once they've upgraded") is waiting; a report, plan or
  STATUS under tools/starter/ is no engine change (no self-test or starter-changelog ask); `hooks.mjs waive <tag>`
  refuses an unknown tag and names the item's real one, a waiver holds in later rounds, and each held item shows its tag
  in the details file (the last two done in de58b8a). From a project: hook timings up 15-20% after c2f1528 (prompt 146
  -> 175 ms), with item 13. The audit's REQ-tag sweep reads plain names in a requirements row's enforcement cell as
  tags (a project's false alarm): only REQ-style tags count. More from a project: the writing sweep read a filler word
  in a markdown link or image target (a file name nobody reads); the injection check read ordinary advice ("ignore
  her", about a game character) as instructions to an AI; downloaded pages under a git-ignored sources folder were
  scanned as project code for security and typed-out names (data, not code).
- [x] 1e. (2026-12-08, from this session's own end check) Work done in a git worktree of the starter (branch app-port
  under ~/.anzuelo-work) is judged by the hooks of the main checkout, which runs main's engine and reads main's files:
  the changelog and dev-changelog items held 3+ times although STARTER-CHANGELOG.md had the line on the worktree's
  branch. Fix: the end check reads the files a turn changed where the turn changed them (the edited file's own repo
  root), or names that root in the item. Test: a turn whose edits are all in a worktree, with the changelog line
  there, gets no changelog item.
  (Checked 2026-12-08 against this session's records: the holds at 07:49 and 07:50 came on a turn that edited engine
  code in the worktree (lib.mjs, selftest.mjs, reqrows.mjs, audit.mjs, a skill, STATUS) and wrote no changelog line
  that turn; the worktree's changelog got its next line at 08:25. So those holds asked for a line that was really
  missing, and no record shows a written worktree line being ignored. Open: how main's engine saw worktree edits at
  all (its changedOf drops paths outside the project, and no main-checkout file changed then).)
  Closed 2026-12-08 by oversight: not a fault, the holds were correct (evidence above); the chase and the test are
  dropped.
- [x] 1d. (released in a611c2e, a076036 and 77cb3dd, 2026-11-13: the dirty-tree stop with --allow-dirty, the light
  post-upgrade check, the runbook naming the v2 self-test, which now runs in a project and is proven there by the trial)
  Upgrades (oversight, 2026-11-12), with no-leaks Task 3: a project's post-upgrade check runs the v2 selftest
  and the parity tags only, never the full old suite or its shards (the release chain proved that commit; a project's
  upgrade ran the full suite and the churn reached the machine); the engine runbook's "self-test ran" item accepts it.
  `starter.mjs upgrade` on a dirty tree stops before changing anything and names what is uncommitted; with
  --allow-dirty it goes ahead and lists the engine's files for a separate commit. Tests for both.
- [x] 2. A release with rewrite part 1 + routing + the log (c2f1528), then the upgrades: two projects upgraded; the
  third waits on the user (its permission settings need the owner's OK to pull the upgrade).
- [x] 2a. (closed 2026-12-08: the records-local steps were built in 0fd5872 and tested in 7868fdb; all four
  .anzuelo-layout projects have a clean git status and their hooks fire; the adoption trial on Linux v2 passed 12 of
  12; "migrate projects one and two" is done, as all four use .anzuelo/, oversight agreed) (oversight, 2026-11-12, for a fourth project, a large established app) The .anzuelo layout from day one: a
  fresh install of an established project puts everything under .anzuelo/ (the engine-outside plan's remaining steps,
  plus the audit check); then migrate projects one and two. Confirm the adoption review (surgery mode) works on v2 with
  the .anzuelo layout by a trial on a copy of a large public repository.
- [ ] 2b. Fix proof (item 3's first part), then the rest as queued. Includes: the health check says "fails after this
  change" for audit failures that were there before the turn (found 2026-11-12 once a test fixture really had a turn):
  hold only what the turn's change broke, or name the rest as already there. (Health part met, checked 2026-12-08:
  v2 lib.mjs holds only failures new since the project's last run before the turn, says "after this change" only when
  a passing run before lacked it; v2 test "a health failure the last run before the turn had is already there".
  Fix proof still open: waiting for data, not work. The replay of real fix turns found 8 on this machine; the plan
  (docs/plans/2026-11-12-fix-proof.md) reruns it at 20+, and builds the check only if the replay shows it would have
  caught real misses without false holds.)
- [ ] 3. The rewrite's remaining parts:
  - [ ] fix proof; (the only open part of item 3; it waits on the same data as 2b: 20+ real fix turns to replay)
  - [x] the subagent guard; (ef7b085: never refuses)
  - [x] format items never hold; (found done 2026-12-08: v2 test "format items never hold: a work turn with no Finished
    section is not held for it")
  - [x] bookkeeping turns; (found done 2026-12-08: a9f48f0, v2 test "an edit only to the status or decisions record
    ... is bookkeeping, not work")
  - [x] drop the 💬 lines; (ef7b085)
  - [x] deleting the turn's own files; (ef7b085)
  - [x] sed -i; (ef7b085)
  - [x] path checks against the own folder; (65b0057: a path the turn's own calls touched is not "missing")
  - [x] the replay of the 2,309 lines; (closed 2026-12-08: the turns behind those rows stayed on Windows, so they can't
    be replayed; v2's line code produces none of the audit's 13 largest groups' phrasings (round r of 3, For the
    agent, running/pulled up the runbook, checklist N/N, steps left, Hooks.py, the details path, stopped an action);
    the quiet-screen replay on Linux (36 requests, 7 holds) stands in)
  - [x] the deleted-code diff. (2026-12-08: moved to docs/plans/2026-11-08-migrate-every-behavior.md. Assumed: it meant
    the rewrite's parity check (each v1 behaviour v2 removed is kept with a test, dropped with a reason, or open), which
    that plan's open steps cover - oversight's reading from context, the original wording is lost - cost if wrong:
    a different diff someone wanted is not done until asked again)
- [x] 4. The root-cause rule in the engine. (2026-12-08: hard rule 4 gained the root-cause sentence, as both
  independent reviewers picked over a new rule 19 or routing alone; debug got narrow trigger phrases (807 real
  messages swept: none newly routed); requirement row 54; no automatic end check until the fix-proof replay has 20+
  real fix turns)
- [ ] 5. GUI testing gaps. (2026-12-08: every box that needs no browser or Windows is done: expect steps e63c747,
  crawl eb5423d, fresh eyes a3a88dd, accessibility scan b7ff283, before and after 5839f8c + 43dbade, keys and the "ui"
  trigger 8931a7e, detached app start 55b5687, the gui-driven end check d1e54e9. Left: the real-browser runs of
  Tasks 1, 2, 4 and 5 (Chromium is blocked by AppArmor here: the owner's decision), Task 6's Windows UI Automation
  and a Windows run of open-app.mjs (no Windows machine here). Plan: docs/plans/2026-11-12-gui-testing-gaps.md)
- [ ] 6. The orchestrator feature (my plan is coming).
- [ ] 7. The .anzuelo migration of every project but the starter, with its audit check.
- [ ] 8. No-leaks 3-6 and the soak. (2026-12-08: Tasks 1-4, 6 and 7 done, plus the release logs and temp folders
  capped; left: Task 5's per-suite pool count, and Task 8's soak, which waits on a fresh restart by the owner.
  docs/plans/2026-11-12-no-leaks.md)
- [ ] 9. Upgrade project three.
- [ ] 10. Phase B.
- [ ] 11. Text audit 3-5.
- [ ] 12. The asyncRewake experiment for Stop feedback. And (oversight, 2026-11-12): the pass line (✅ 📖 🧠 🌱) never
  goes through the Stop hook ("Stop says" reads as a stop): it shows in the status bar from the session's state file,
  on by default where the project uses the starter's status line (chained to a project's own, never replacing it), and
  nowhere else; Stop's systemMessage only for a real problem, "Waiting on you", or the upset acknowledgement.
  (2026-12-09, oversight: the pass-line half is closed, superseded by the owner's 2026-10-29 rule (ec293f3): the bar
  is for watching a turn, a finished turn shows nothing. The pass line stays on Stop as it is; nothing changes for
  users. The asyncRewake half stays open.)
- [x] 12b. The audit checks every "(hook: <name>)" in runbooks and skills names a real check, so the release chain
  catches one: a learn-from-upset item named "fix-proven" (no such check) shipped in a076036, and only the end check
  caught it, after the release (fixed in 25a0be5).
  (Done 2026-12-09: reqrows.mjs hookNames/unknownHooks, checked against setup.mjs knownTags in audit sweep 6, as a
  failure; prose after a comma, "N/A", "audit sweep" and an angle-bracket placeholder are no names. A v2 test fails on
  the old code; today's 76 runbooks and skills pass; a planted unknown name failed the audit in a scratch clone.)
- [x] 13. Hook speed under 300 ms on real-size transcripts. Done 2026-12-09: Stop was 735 ms on a 70 MB synthetic
  session ending in a 2,000-call turn (the agent texts' "after" inputs were built quadratically, worklog.mjs) and
  300 ms on a real 33 MB one (turnRows parsed the whole 32 MB window). Now at 1-minute load 2: Stop 128 to 202 ms
  (1 MB synthetic to 67 MB real), prompt under 90, pretool under 75, posttool under 60. Both pinned by v2 tests.

## Queue to the finish (oversight's plan, 2026-11-10; tick as done)
Phase A, open v2 tests to 0, in batches of about 15 (one chain per batch, released when it passes):
- [x] Batch 1: name-var, note-linked, the "must pass" false hold, stop:a, check-proven (retired: record lines), waive,
  runEach (the user's rule), runbook-exists. Open in it: 2 "15+ calls" tests (rule ported with a v2 self-test; the
  harness turn lacks the prompt's route)
- [x] Batch 2: check-preview, menu, paste-routing (retired), recall, rule hint. Moved to Phase B: fit-checklist (the fit
  code is all in hooks.mjs). Left: the rules digest (2 tests, harness work for v2's session start)
- [x] Batch 3: answer-noise (retired, rows 44/42), begin-keeps-turn, notice-answer and notice replies (another way),
  session-checklist, engine-bypassed done. Left: maintaining (always.md's "runbook read" marker can't tell maintenance
  from use), manual path, agent-neutral. Checked 2026-12-09: all done. The two "maintaining" tests and the manual
  path's "waive command: an agent without hooks" are retired in v2-retired.txt, each to a v2 test that exists and
  passes (selftest 531/531); "agent-neutral: begin routes..." passes under v2 (absent from the 0e89f04 r2 v2-sweep's
  failures).
- Release: chains pass but the speed limits can't be judged under the machine's load (a game); one chain for the newest
  head once the budget passes.
- [x] Batch 4 on: the single-test tail (codex, engine-cache, host-fixtures, own-scenarios-run, overlap...), by file.
  Done 2026-12-09: 0 open (68 listed, all retired with a reason). The last, engine-cache under v2, failed only because
  the retired bench-caches still ran in its nested run (a standalone block, not a scenario, so SELFCHECK_SKIP_RETIRED
  missed it); no v2 test covers the engine-pass reuse, so it is kept, and passes, under v2 (oversight's option C).
  2026-11-12: every open name is ported, fixed or triaged; the last fixes (stop rounds, other session, fit-checklist x3,
  stop-budget x2, engine-cache, own-scenarios-run, host-fixtures) wait for the post-restart sweep to leave the list.
  After the restart: v2 selftest (speed must pass), two chains with the 5-minute pool log, release, notices, prune.
- [ ] 1b stays unreleased (oversight, 2026-12-09): engine-cache failed 2 times in 7 selfcheck runs since 1b and never
  in the kept logs before it. On 98343f9's chain B, the nested reused run printed its own-probe FAIL, then exited 1
  with no summary and empty stderr. Clean pairs alone don't clear it. The release candidate for the owner stays 3c3941f
  plus e864c9c, which passed both chains. Every chain keeps the capture from 6919e90, one file per engine since
  2026-12-09 (.cache/engine-cache-reused.v1.txt, first line naming the engine and step; the detail's last lines); the next failure names its cause, and is fixed with a fail-first test.
  Update (oversight, 2026-12-09): 3439aed, which includes 1b, passed two consecutive clean pairs (two-chains-3439aed
  and -r2), with no v1 engine-cache capture in either release copy (only the v2-sweep's expected v2 one). 1b is in that
  release candidate, which waits on the owner's push; the flake item below stays open, the per-engine capture in place.
  Update (oversight, 2026-12-09): 5f14bbd, a superset of 3439aed (adds the fix-proof work), passed two consecutive
  clean pairs (two-chains-5f14bbd and -r2), no engine-cache capture in either release copy; it replaces 3439aed as the
  release candidate, which waits on the owner's push.
  Update (2026-12-09): the engine-cache cause was found and fixed in 616452c (see "Engine-cache flake" below for the
  evidence and the soak tally). The candidate is now b1a71fc (two clean pairs, b1a71fc and -r2; it adds text-audit
  group 2 to f98881c), a superset of 5f14bbd.
- [ ] For the owner (2026-12-09, item 7): 4 folders on this machine still hold the engine in their own folders (2 git
  repositories, 2 folders without git); 4 others are on .anzuelo/engine. Task 7's two projects are among the moved
  ones, so no move is approved. Each of the 4 moves only on the owner's word, through the dev-only move script (plan
  engine-outside-the-project, Task 7b), run from that project's own session with a backup first.
  Also (2026-12-09): the 4 projects on .anzuelo/engine run older released engines, as expected; they get this work
  when the owner approves the push and each upgrades.
- [ ] Engine-cache flake: the 0e89f04 capture is NOT the flake (corrected 2026-12-09). It was written at 08:51:48 by
  the v2-sweep (old suite ended 08:51:01), which runs the old suite with STARTER_ENGINE=v2 (v2-sweep.mjs:74); its nested
  runs inherit that through nodeIn (selfcheck.mjs:6364). There bench-caches and engine-cache are both known v2 failures
  (tools/starter/reviews/v2-failing.txt; bench-caches is proven under v2 by the v2 selftest's state-hygiene test). The
  real flake is under v1, in the old-suite step (logs/chainB-98343f9-selfcheck.mjs.txt:31), and is still unexplained;
  the leading suspect stays the local model's load. The capture now names the engine and step, one file per engine, so
  the v2-sweep cannot overwrite a v1 one (oversight, 2026-12-09); the next v1 failure names its cause.
  Cause found and fixed in 616452c (2026-12-09), not closed: the kept capture (logs/chainB-f5d0903-cache/) showed the
  reused run's stdout cut mid-list with exit 1. On Linux, pipe writes are asynchronous, and selfcheck's process.exit()
  dropped what its reader had not drained: 2 runs in 30 lost the summary in a repro, 0 in 30 with stdout blocking.
  616452c makes every chain step's stdio blocking (blockingStdio, hidewin.mjs). Close it after 5 more clean pairs with
  no engine-cache miss (oversight). Tally: 8 clean since the fix (616452c, f98881c, f98881c-r2, b1a71fc, b1a71fc-r2, eb28b69, 4837fda, f13d319); of the 5 more: 5.
  Closed (2026-12-10): the 5 more clean pairs ran with no engine-cache miss.
- [x] Split-layout pack runbooks (oversight, 2026-12-09): with the engine in .anzuelo/engine, a pack runbook copied into
  .anzuelo/local kept its old text on every upgrade, edited or not: localCopies (starter.mjs) only counted copies at
  the engine's own path, and pack files live under packs/<pack>/files/. Confirmed with a split-layout upgrade, then
  fixed: srcOf() maps a copy to an installed pack's file, and the dry run and the merge read base and new from it.
  Pinned by a layout-split test. Caveat: a copy never recorded in based-on.json takes the last upgrade's commit as its
  base, so one made from an older default may be listed for the user instead of merged.
- [ ] Later (oversight, 2026-12-09): the old suite makes 174 whole fixture copies a run (no Linux leak: at most +3 MB
  slab per suite). Move its read-only copyProject() blocks onto takeCopy only if its run time ever blocks a release.
- [x] (DONE 2026-12-17 in 253f47430: every form below is a fail-first case in publish-safe-test's form-gaps block,
  16 cases, 2 caught before, all 16 after, at "flag" level; 9 pins of ordinary code and prose stay clean; the whole
  starter tree with `publish.mjs --flags-too` has 0 hits; the release push stops on a flag. Its cold cost is kept off
  every hook path: the end check's audit runs without it, the commit hook reads staged lines only.)
  Later: privacy matcher forms (oversight, 2026-12-10; a reviewer of 9684960 found them, not caused by it). A
  private name still slips past every form when written: with a plural or digit on a case-mixed word (QuillMeres,
  QuillMere2); with a mark plus a capital inside (Quill'Mere, Quill.Mere); with "_" or "--" inside; partly dotted;
  behind a prefix (getQuillMere). Also: a dotted spelling of 3 letters or fewer no longer flags (the 4-letter
  minimum; accepted). Each gets a fail-first case in publish-safe-test and the before/after false-hit count.
  Speed after 9684960: cold 4.6 s against 3.3 s before the case forms (775e46f), from per-call cost over ~355k calls.
- [x] (DONE 2026-12-20, committed with this line: three review rounds found 12 leaks in all, each fixed and pinned; the
  last code review found the precondition sound; cold 3.8 s against 6.4 s joining every line, warm 0.9 s.)
  (2026-12-17, IN PROGRESS, uncommitted on app-port, copy in ~/.anzuelo-work/join-gate-wip.patch; paused at 97%
  weekly usage) The join gate (oversight's option A): publishCheck joins a line with the next 1-2 only where a listed
  name's words meet (privateMatcher's has/joins); joinAll: true joins every line, for the tests. Profile before: cold
  6881 ms, of which joins 4.76 s; a gated cold run took 2.85 s against 6.5 s on the whole tree, identical hits.
  A seeded fuzz in publish-safe-test compares gated and full; mutations of the gate fail it; 10 seeds and the real list
  passed before the last fix. Two reviews found 7 leaks; fixed: a norm-cut apostrophe tail, a final sigma, a piece of
  symbols. STILL LEAKING (review 2, round 2): a symbol term matched by its raw pieces misses (1) a path term written
  with other marks (term V:\My Name, text V:/My / Name: pathRe takes any marks) and (2) a markdown link inside the
  line (unlink changes the text). Next: (a) give a symbol term words(x) (letters and digits) plus its symbol-only pieces,
  matched raw, or always join for a symbol term with a symbol-only piece; pin the 3 cases from the review in the fuzz;
  (b) rerun the fuzz (10 seeds and the real list, counts only), the whole tree with --flags-too, and the mutations;
  (c) one more round from two reviewers given the diff; (d) one profile after; (e) commit, and it rides in the release
  after 76ab449b9. Not committed while a known leak stands.
- [x] (DONE 2026-12-20 in 5f7134e60, by a different fix: the join gate, not memoizing norm(); cold 3.8 s against
  6.4 s joining every line, warm 0.9 s.)
  Low priority (oversight, 2026-12-09): the publish check's first run after a list or engine change takes about
  4.6 s on the starter at normal load (warm runs 0.8 s, which the audits hit). Memoizing norm() per distinct line
  within a run would cut it. Accepted as is for now.
- [ ] Unexplained flake (2026-12-09): the first release chain on c92d6fa (1b head) failed one old-suite test,
  "engine-cache: a project reuses a recorded engine pass ...". The rerun's chain A (c92d6fa-r1) passed it.
  Evidence: it passes alone on c92d6fa and on 3c3941f in the chain's environment (no STARTER_ENGINE; with the
  selftest-speed tag that gates it), and inside the chain's own frozen worktree. From the failure detail, the mode lines,
  the planted own-probe failure, exit 1, tags, --full and a changed engine file all held. The nested run recorded its
  smoke set as passed, which it does only with no engine test failing. The unproven conditions are a PASS line, the
  "reused" note and "failing tests: prompt: own probe" first. The likely one is another project-level test failing
  under the full run's load, ahead of the own probe; the detail's 900-character cut hid that line. Ruled out:
  ENGINE_MTIME and the mirror stamps (with an emptied state folder every mirror is stamped and saved whatever the engine
  time), a shared fixture base (each process builds its own), and DRY_STATE (only the check command sets it). The
  "empty state after bench" seen first came from a local run under STARTER_ENGINE=v2, where bench-caches is a known
  v2 failure, not from the chain. The detail now leads with each condition and the failing-tests line, so a next
  occurrence names its cause. Cause found and fixed in 616452c: the cut stdout ("Engine-cache flake" above holds the
  evidence and the tally). Closed with that entry (2026-12-10).
- [ ] Field note (2026-12-09, no fix yet; oversight asked for it logged): the outward-action guard (REQ outward-gate,
  v2/guard.mjs, OUTWARD_MCP) refused a two-way local-AI hand-off (mcp__local-ai__submit_local_task): the word "submit"
  matched. Cause: the starter's own sessions run the released engine (main, e50aee9), which predates the
  localMcpServers exemption (94f54c7, on the unreleased branch). That works against the owner's local-AI-first rule
  until the release. Later fix with its own test: check, after the release, that the starter's own session lets a
  two-way task through, and whether a project whose config.json leaves localMcpServers out still gets the default.
  (2026-12-09, confirmed by oversight: the fix 94f54c7 is in the candidate b1a71fc, with its v2 test and the default
  localMcpServers ["local-ai"] in defaults.json. The owner's standing choice (two-way local-AI work is a standing go)
  answers the question "do local-AI hand-offs count as outward": they don't. What is left waits on the push: the
  check that the starter's own session lets a two-way task through.)
- [ ] Phase B, plan step 1b (2026-11-12): the guard takes nothing from hooks-main through use() (state, shell, runs,
  transcript, setupinfo, setup modules). Next: the user lines (one visible() filter, v2's), then the CLI.
  (Checked 2026-12-08: the guard's only use() hand-in left is H.upsetUnacknowledged (v2/guard.mjs line 230), which runs
  under the old engine only and goes with it (plan engine-v2-only). Its helpers come from shared modules (makeGates,
  makeProof, makeLaunchers). So 1b is done for v2; the user lines are next.)
  (User lines done 2026-12-09: both engines already filter through one visibleWith (userlines.mjs). The one bypass, the
  Codex Stop block's user line sent unfiltered, now goes through it; v2 test (user lines off: no line, the agent's
  reason unchanged) failed first. Both readers resolve the same config file in a fresh split-layout install, and
  neither has its own userLines default. The CLI is next.)
- [x] Oversight decisions to carry out (2026-11-12): the held message shows the accepted not-fit wording
  ("<runbook> doesn't fit this task: <why>") with a test that it clears the items; the knowledge pack's deliverable.md
  one-word triggers (guide, proposal, checklist) become phrases, after a read-only router diff over the knowledge-pack
  projects' typical requests and recent prompts; one line in the upgrade notice.
  (Done 2026-12-09. The not-fit wording was already in end.mjs with its v2 test ("end: the held message shows the
  not-fit wording ..."). The triggers: the read-only diff over the 2 knowledge-pack projects (112 logged prompts) and
  all projects' prompts (128) routed none to deliverable either way, so it gave no evidence; a written set of 16
  requests and 15 mentions decided it: the lone words misrouted 10 of the 15 mentions, the phrases none, and caught 15
  of the 16 requests (a verbless "checklist for the trip please" routes nowhere, harmless). A v2 test pins it; the old
  suite's knowledge, deliverable-file and route-precision scenarios pass; a starter changelog line.)
- A test that needs a user decision goes on one "for the user" list, sent to oversight; work goes on.
- [x] Field report (a project, 2026-11-10): a turn that changed no project file was held for 7 items because a peer
  (Closed as covered, oversight 2026-12-09: v2 counts only files written while the turn's own commands ran (touchedSince
  with ranAt) and checks for live peers (othersOpen); the v2 test "two sessions in one folder: a turn is not held for
  files another session wrote while none of its own commands ran ..." pins it. One case stays open: a peer writing
  while this turn's own command is running.)
  session edited a project file mid-turn. Likely path: the end check's walk of files changed since the turn began (on a
  turn that ran shell commands) cannot tell another session's edit from this one's. Fix idea: each session's edit hook
  logs the files it wrote; the walk leaves out a file another live session logged in the same window. Not reproduced.
- [ ] Idea (a project, 2026-11-11, low): the "whose folder" reminder line without the engine's scope guard, for a project
  whose own hooks already guard people's data (its people folder is not profiles/). Weigh first (rule 16): one reminder
  line against a new setting; check whether switching off the scope-separate check already leaves the hint on.
Phase B: engine-v2-only 1b to 1e (rest of hooks.mjs into modules, one v2 entry point, tests unpinned, hooks.mjs
deleted). Done when git grep for hooks/hooks.mjs and STARTER_ENGINE finds nothing outside the changelog, and every
project passes after upgrading.
Phase C: clean-exit Tasks 4 and 5. Phase D: hybrid-db-mcp with its ship bars.
Every batch: the pre-chain quick runs; the next batch starts while a chain runs; after each release, one line to
oversight (commit, open count, next batch).

## Now
- 2026-12-15 (Linux, app-port): pair passed on 64d77d9b3 (waits on the owner's own "push it"; it can replace
  5fa4a0ce4). Since then, local and not yet in a pair: f70c22545 (requirements-valid ported to v2), b3c593162 (1d-2
  done: v2-sweep retired; 1d-3 started, row tests in tools/hooks/v2/rows-test.mjs). Open, plan engine-v2-only 1d-3
  (batches agreed with oversight, in the plan): B1 local ticket T1215-233330-94e6 (13 rows), judged with the stricter
  check (rows-batch-check: removed row AND emptied "require" must each fail the test; no direct reads of the rows
  file); then B2, B3 (27 rows), A (6 guard rows) and D (22 module tags plus C's), whose bite needs its own mechanism.
  Then plan docs/plans/2026-12-15-every-project-principles.md (approved). Waiting on the owner: the push; deleting the
  leftover scratch-suites branch.
- 2026-11-26 (Linux): released and pushed: engine eebbb55 (origin/main 036ca52). Ready, waiting for the owner's "push
  main": engine 5ce407a, proof e50aee9 on local main (29 commits ahead). Notice draft: ~/.anzuelo-work/notice-5ce407a.md.
  On app-port after it, checked (v2 480/480, old suite 1744/1744, trial 168/168, audit PASS) but not in a two-chain run:
  the .anzuelo-layout fixes (docs/plans/2026-11-25-anzuelo-layout-gaps.md, Tasks 1-3 done, proven in the trial's real
  .anzuelo sample), the false-alarm tally (tools/hooks/tally.mjs, dfdc772) and the scratch-folder worth-it fix. Checks on
  01ff9ec: v2 482/482, old suite 1744/1744, trial 169/169, audit PASS. Both release chains PASS on fea2eb2 (2026-12-06);
  not ff-merged into local main while e50aee9 waits on the owner's "push main". Then c01ad27 (quiet-screen Task 4:
  narrated promises not logged, a resumed summary is no count asked for), df32c57 (acknowledged shows for Issue lines
  written with the note command; it never showed in projects on the newer engine; a2b90a0 the same for the end check's
  Issue tests. Sweep of every session on this machine: 13 complaints recorded with the note command, none acknowledged) and quiet-screen Task 4c (lessons
  from a project session that went badly). Next: after the owner's push, ff-merge fea2eb2, chain the newer commits and
  upgrade every project so the acknowledgement fix reaches them; open in quiet-screen: "one message, one item" (design choice sent to oversight), the tally in the
  release replay, and the plan.md verify-list decision.
- 2026-11-15 (usage limit): app-port has, unreleased, the reusable-work check, installed-layout command paths, log-done
  matching, paged-after-cleanup, own-TEMP release, hook-text A, C, D. Both chains were started on the newest commit
  (logs ~/.anzuelo-frozen/logs/two-chains-<sha>.txt). Next: if BOTH PASS, push with
  `bash tools/starter/release/push-release.sh <sha> "<proof message>"`; then docs/plans/2026-11-15-proof-before-done.md
  (Task 1 first), then hook-text B-I and the fewer-files plan. The entry below is older.
- PAUSED 2026-11-14 20:20 for a Windows restart: app-port at 425c53f (copy-first release scripts), not released; main is
  8de3c1f (release eabdb68, pushed). Working tree clean, nothing half-edited.
  - Chain on 425c53f: chain A FAILED in the v2 self-test before the stop. Release test case 5 ("a working-checkout edit
    does not reach the running chain") failed in the frozen copy (rel-425c53f) though it passes in the working
    checkout: the dry run's output ended in "}" without the expected result. Not yet diagnosed. Chain B never started.
  - Exact next step: in ~/.anzuelo-frozen/rel-425c53f run `bash tools/starter/release/push-release-check.sh` and print
    `$ran` and `$ctl` from case 5. Suspects: `git show` writes CRLF or fails there and falls back to the working copy;
    the STOP file. Fix with a test that fails first, then `bash tools/starter/release/two-chains.sh <new commit>` on the
    freshly restarted machine (it doubles as the leak soak's clean baseline), then push-release.sh.
  - After that: quiet-screen Task 3's remaining boxes (docs/plans/2026-11-13-quiet-screen.md), then the queued
    requirement gaps in the Queue above.
- 2026-11-12 (afternoon): app-port at 26b902d, not released. Order set by oversight: (1) docs/plans/2026-11-12-no-leaks.md
  (Tasks 2-6, then a 4-chain soak on a freshly restarted machine; nobody says fixed before it), (2) the release,
  (3) docs/plans/2026-11-12-evidence-model.md (plus oversight's queued real-turn cases: per-session notes, a quiet
  acknowledgement, whole short lines, the runbook pick, false Stop rounds, one routing path, the subagent-brief guard),
  (4) the .anzuelo migration of the two old-layout projects, (5) the rest of 1b. Done today: stop-tests, the audit
  reads every module, the compile cache gated and pruned, tools/starter/leaks.mjs in both chain scripts, the audit's
  "engine lives under .anzuelo/" sweep. Left for the user to decide: Node's old compile cache (about 22.6 GB), about
  3,800 old bgmoved-*.output files in TEMP, 714 test transcript folders.
- 2026-11-11 (evening, paused for a restart): main and GitHub at 2c59015 (15 open). app-port ahead (37efbf1): other-
  session security review, session ports, the routing-only Stop speed fix (two projects measured Stop +17 to +20 ms),
  audit-run mapping, the no-hooks follow-on guard; its chain (9ca792b) passed the timed steps and was stopped for the
  restart: run a new chain on the app-port head. First after the restart: docs/plans/2026-11-11-temp-hygiene.md (test
  fixtures under one temp root, removed at exit; child processes hidden). Before it: kernel paged pool 12.95 GB,
  nonpaged 5.58 GB, 15,488 top-level entries in the temp folder (measured before the restart, so compare after one chain).
- 2026-11-11 (later): main and GitHub at ff46f04 (27 open). app-port: hooks.mjs is a small entry with Node's compile
  cache, the body in hooks-main.mjs; prompt ~68 ms and pretool ~53 ms over bare against 75/60, measured. The Phase B
  module split stays planned as the real speedup.
- 2026-11-11: main and GitHub at d02602b (proof for 5021077). v2 list after its sweep: 33 open, 69 retired or
  proven another way (was 118 open on 2026-11-10). Released today: 67acac3, f134ecc, 234cdd3, d02602b; both upgraded
  projects reported 0 regressions each time. app-port ahead: selfcheck --explain under v2. Left: sessions and stop rounds,
  state hygiene with made-up sessions (touches begin and many self-tests: plan it), fit-checklist (Phase B), stop
  budget, own-scenarios/host-fixtures tooling, the upset-learned acknowledged lines. Chains: keep the machine quiet
  through the self-test AND selfcheck steps (both judge time limits).
- 2026-11-10 (night): main and GitHub at 2648dc1 (proof for 63c2888: rule 2's runbook ask, the shortened-id guard,
  read-only turns skip the file scans). Notices sent to all 3 projects. v2 list after its sweep: 118 open, 43 retired.
  app-port ahead: note-linked, name-var (via tools/hooks/names.mjs), the requirement filter. Next: the rest of batch 1.
- 2026-11-10 (late): main and GitHub at 44c6b0c (field fixes: background runs dated by their end, plan check outside
  the project, audit skills in .anzuelo, self-test fixes for that layout). All 3 projects notified; one's upgrade waits
  on the user's permission. app-port ahead, not released: check-preview (9 tests off the list), v2-retired.txt and the
  sweep keeping it in step. v2 list: 161 listed, 122 open, 37 retired, 2 another way. Next: the release of those, then
  the open groups (route, check-proven, upset-acknowledged/learned, fit-checklist, name-var, note-linked, runbook-exists).
  Not verified: agents finishing items past the first 3 of the short Stop text (baseline: 47% of holds with more than 3
  items needed a 2nd round).
- 2026-11-10 (after the restart): all 4 items below done on app-port, each with a failing-first test, plus the short
  held-answer text (a heading and at most 3 items; the full steps in tools/hooks/state/stop-details.md), the wakeup
  check accepting "stays on, every N minutes, next run", runs cut off by a restart not counted as failures (both
  engines), and the commit gate. Chain on 40c87d3 running. Next: release it, the notice from git log a8a0575..<proof>
  to every engine project (rebuild the list first), and tell the two projects whose field reports were fixed which
  commit has them. Then the remaining v2 list in triage order. Not proven: agents finishing every item from the short
  text in live turns (the details file holds items past the first 2-3). Open: answer-traced intermittent; branches
  app-port-head and rel-* (deleting needs the user's OK).
- 2026-11-10 (pause for a restart): main and GitHub at a8a0575 (release of e30446c: Stop as non-error feedback on
  Claude Code, the changelog rule with dataDirs, friction reported, the new end checks). All 3 engine projects notified
  (the list is now rebuilt per notice: scan the projects folder plus ListAgents; tools/starter/watch.local.json). Two upgraded
  with 0 regressions; their full self-tests were cut by the restart and they rerun them. Branch app-port at 7d4dd38,
  not released, its chain stopped for the restart (rerun: frozen-chain.sh 7d4dd38; the script now stops on any
  pre-audit FAIL): the commit gate for REQ tags with no test (req-tested), Stop speed (AI-credit scan skipped by the
  reflog, runbook list parsed once; ANZUELO_V2_TIMING), the false "pushed" claim held while helpers run, the count check
  skipping described numbers. Next, in order:
  1. Field report, high: in the .anzuelo/engine layout `starter.mjs upgrade --dry-run` ignored the flag and upgraded
     for real. Reproduce, fix, failing-first test that a dry run writes nothing in both layouts; then that project runs
     its post-upgrade checks (selfcheck, audit, tests, own checks, fit, upgrade review).
  2. AI-credit skip: use the newest time under the git folder's logs/ (HEAD and refs/heads/*), not logs/HEAD alone, and
     scan all branches (git log --all --since); test a commit to a branch that is not HEAD's (oversight).
  3. Chain on the head, release, notice from git log a8a0575..<sha> to every engine project.
  4. Data-dirs guess: a folder full of per-item CHANGELOG.md files, or one in newVersionOnly/protectedOriginals, is a
     data signal (a project's field note: its main content folder was missed).
  5. Remaining v2 list in triage order. Open: answer-traced intermittent; stray branch app-port-head and the rel-*
     branches (deleting needs the user's OK).
- 2026-11-10 (night): main and GitHub at 1241407 (release of 248cd38: autonomy hint, worth-it, autonomy-decide,
  event-hint with "Likely fits" for word-only checks, AI-credit commits at the end, upset read on a long message's
  ends, scope-general, the gui pack by packs). Both projects upgraded, 0 regressions. Branch app-port at 4cd95e7, its
  chain running: externalStop, review-excuse, watcher-left, shared steps, plain writing, waitsForAgents, word-only
  anyOf branches, moved files as changes, rule 12's changelog in any folder ("dataDirs", setup and upgrade offer it),
  friction reported not suspended (auto-suspend retired), temp cleanup retries. v2 list 192. Next: after the chain,
  release and a notice built from git log of the range; bench Stop on a quiet machine (433a5f7 vs 1241407) for one
  project's timing question; then the remaining single tests in triage order. Guard is at 598 of 600 lines: raise to
  800 once when a port needs it (oversight). Open: answer-traced intermittent; the stray branch app-port-head (deleting
  needs the user's OK).
- 2026-11-10 (evening): main and GitHub at 433a5f7 (answer figures traced on the answer itself, research-verified,
  toolPassed, answer-resent, praise, relay, plan-required, check-preview guard, self-check session fix). Both projects
  sent the upgrade notice. Branch app-port at eae6e3e (plan-open, the v2-test counter as a record the audit lowers
  itself, covers citing v2 tests); its chain is running. v2 list 266. Next, in triage order: covers ports (changelog,
  dev-new-project, agent-neutral), then the largest remaining harm-3 groups. Open: answer-traced intermittent; the
  stray branch app-port-head (deleting needs the user's OK); status-handoff is never named in the reminder (the
  guard's cases are small changes, which skip it). A project's self-test timed hooks with 14 test processes running and
  printed no "shared the machine" note: the trial did not register as a running suite (fixed on app-port, 2026-11-10;
  the sweep's driver needs none, its child self-test registers). Not yet confirmed that this was the whole cause.
- 2026-11-10 (later): main and GitHub at 77e164d (release of 69df17f: check preview line, v2 plan-required, skill
  hint on the user's own words; chain passed with time limits judged). Both projects sent the upgrade notice. Branch
  app-port at 883fb67, not released: the plan rule in the preview line, v2 honoring switched-off checks, praise hint
  (praise.mjs), relayed messages routed on what they ask (relay.mjs). Next: the v2 sweep on 883fb67 to shorten the
  list, then a chain when quiet; then the skill check preview (a routed skill shows no "Done when" list under v2:
  5 note-skill tests), route, answer-resent. The old count-honored switched-off test passes vacuously under v2 (v2 runs
  no count check). Open: answer-traced intermittent; the stray branch app-port-head (deleting needs the user's OK).
- 2026-11-10: main and GitHub at 52f2f42 (no-transcript check, stop-follow-on, honest v2 judging, release speed rule,
  plans as records, hooks-tested). Both projects upgraded, 0 regressions. Branch app-port (~/.anzuelo-work/app) at
  d679a28, not pushed: skill-learn (lesson named in round 1), the shrink-only v2 list rule, and v2 routing as the old
  engine (near.mjs). Its release run waits for a quiet machine (5a7d341's proof was "time limits NOT judged" under my
  own load, so it was not pushed); hold until the larger project's quiet full run reports. Next: check-preview (e)/(f) as approved by
  oversight 2026-11-10 (one "Also checked at the end if files change" line, last, labels from the checks, dropped
  first under the cap; the round-1 test as proposed); take (d) off the list as a deliberate difference (the self-check
  shown in every session, per the rule "run it on your draft first"); run the new check-preview v2 tests (uncommitted
  in selfcheck.mjs). Open: the answer-traced intermittent (now logs v2's decision when it passes wrongly); the larger
  project's quiet old-engine Stop reading (sync is size, about 180 ms at 54 skills; make sync skip unchanged inputs if over
  about 450 ms).
- 2026-11-09 (night): chain on 8369080 (list 390) in trial and audit; push it when it passes, committing the list with
  the proof. Then one chain on a99dc31 (the sweep now shortens the list itself and fails only on a new failure; the
  copied-words false hold fixed, bba3057), push, and one batched upgrade request. Next: hooks-tested, by extending the
  turn-start snapshot (lib.mjs snapshotDirty) to save requirements.json, config.json and always.md as they were, and
  comparing them at Stop (oversight's design).
- 2026-11-09 (evening): branch app-port at bc5acb3, not pushed. It has app-test-pass (gates.mjs, 7 of 9), the
  instructions-run false hold on "engines run", the lazy test-file walk (a question's end check back under 60 ms), the
  lazy trace history (Stop 7-10 ms on long sessions), and done-when-labeled (donewhen.mjs, 3 of 6). List 394. Chain on
  c647cd8 is running; then push it, run the chain on bc5acb3, push, and send one batched upgrade request to both
  projects (their 7f3ed03 timing reports are answered). Next: fix the copied-words false hold (the end check's own
  feedback, arriving as a user message, is read as the user's words, so engine message strings in files are flagged);
  then hooks-tested; stop-follow-on only after checking it against row 42 and the open display question.
- 2026-11-09 (later): pushed 7f3ed03 (chain 5/5 on 69b8201): the old-suite list 434 to 403. proof.mjs (check-proven,
  never-again and enforced claims, complaint turns only, as the old engine), trace.mjs (answer-traced) and
  launchers.mjs (instructions-run) moved whole out of hooks.mjs and run in both engines. Upgrade request sent to both
  projects. Branch app-port (~/.anzuelo-work/app, a8d548c + merges): gates.mjs (the gate judgment) and app-test-pass
  parity, 7 of 9 off the list (to 397); ships after the size ceilings are set (base 2,600, all 6,000, oversight
  2026-11-09) and its chain passes. Next groups: stop-follow-on (7, needs a design: v2 items are messages, not tags
  with fix files), hooks-tested, done-when-labeled. Open: the user's two display questions; whether this session may
  schedule its own wakeups. Known false hold: the old engine's instructions-run read "modules both engines run:
  `x.mjs`" as telling the user to run those files.
- 2026-11-09: on main, not pushed: eb0dac1 (Spanish patterns built on first use), 8b54ab8 (old-suite list 460, four
  "passes that check" tests kept with their BLOCK until skill-reuse, runbook-complete, cold-read are ported), b7289ef
  (touched-only files meet no file marker; converter count by tag), 9277522 (config read once per Stop). Chain
  bi1wtxha3 runs on 8b54ab8; b7289ef and 9277522 need one more chain, then push and one batched upgrade request to
  both projects. Open: the user's two display questions (Stop-block style; start-of-turn runbook line).
- 2026-11-08 (late): release e672379 (4b3be1d + proof + the reworded v2 list) passed the full chain, v2 sweep
  included, in ~/.anzuelo-frozen/rel-4b3be1d; waiting for the user's OK to push it to main (the guard needs it in the
  request). The 8 known items were checked failing by name on b8ca1db. Not in it yet, need their own chain: 6225c6d (a
  clone inside the project folder installs into its .anzuelo), 222c5fb (security check skips skill mirrors), 89001bc
  (security check skips the starter's own tooling). Open: the 8 known v2 regressions on the v2 list (runbook-edit routing
  x3, stop-log, answer-resent draft, app-test-pass npm --prefix x2, upgrade-review "later - when"); the end check
  asking for Finished again after the short "what changed" note, and calling a follow-up a redo; files outside the
  project counted by the copied-words check; the user's question on showing blocks as "Stop hook feedback"; the second
  project's upgrade report; the Stop re-profile.
- 2026-11-07: runbook use measured on real project sessions since 2026-11-05 (totals): 34 work turns. 6 were routed: 2
  opened the runbook that turn, 3 earlier in the session, 1 never. 28 were not routed: 25 opened a runbook that turn,
  3 earlier in the session. Turns that worked with no runbook at all: 1 of 34 (3%), under the 10% bar, so no end ask
  is added. Measure again after the next batch upgrade.
- 2026-11-05: Quiet work shipped (45a94c2, local, not pushed): during work only safety guards refuse, helpers are
  never held, no done/skip lines. Both projects upgraded to 299f45a (all tests pass). Engine v2 is in
  tools/hooks/v2 and off by default. It has the start reminder and end checks 1 (runbook Done-when) and 2 (tests),
  and was replayed on real sessions: 0.05 blocks per turn against v1's 0.68.
  Later (451d669, local): v2 runs in shadow beside v1 and logs to tools/hooks/state/v2-shadow.jsonl. Its tests check
  honors the project's declared commands. Upset messages go to learn-from-upset, and unrouted work picks its runbook.
  The routing sample is done (in the plan). v2 end checks 3 to 7 are built (screens, health check, knowledge sources,
  security review, claims backed; last d415138). Their replay recall is under target, so they wait on the shadow logs.
  Decision 2026-11-08: a check under 50% blocks-found in shadow is dropped. Full self-test at 66de043: all pass; the
  run at d415138 is in ~/.anzuelo-frozen. Next: Done-when items checkable or dropped, size-budget test,
  AGENTS/README draft, then the 2026-11-06 batched upgrade.
  Next (docs/plans/2026-11-05-engine-v2.md):
  - tomorrow's batched upgrade of both projects (they were already upgraded once today), then read their shadow logs
    for live recall and precision;
  - end checks 3 to 7;
  - make the Done-when items checkable;
  - one engine-off round.
  Trial rounds and v1 micro-fixes stay paused until v2 lands. Open question for the user: replace the two scheduled
  prompts with "continue the v2 plan".
- 2026-10-28: Examples, tests and lessons rewritten in neutral subjects (0793661, local, not pushed; trial not run).
  The user must remove the starter hooks from the local Claude settings of the folder that holds the projects (the
  host blocked the edit).
- 2026-10-27: Round v20 (on 4e83937) judged: WORSE, 2 high findings. Both are fixed in this batch: an invented
  permission grant, and a false "made up" flag whose forced rewrite added an error. Also in this batch: the upset hint
  as a pointer, starter-only false alarms, a setup helper that checks its own answer, and no re-tests of checks
  installed as shipped.

## Watched projects
- Standing job from the user (2026-10-29): watch every project that runs the engine, fix the engine here, upgrade them
  (tools/starter/runbooks/project-watch.md; the list is in tools/starter/watch.local.json, local only).
- 2026-10-30: both projects run 9399cdb, committed, with every test passing; upgrade timings now read warm (one
  project: Stop 314 to 328 ms, prompt 295 to 235). Audit sweep 21 still fails on a short private-list entry matching
  3 library skills (the user's list).
- 2026-10-30 evening: 1970c72 and 02c6c3b fix 6 field-report and dogfood items (per-folder helpers, identical page
  rewrites, plain accessibility lines, shell runbook edits, false still-running notices, "by hand" about data).
  Both upgraded and committed. Then 332af2b (rule kept after a mid-turn snapshot; quoted phrases): both on it, full
  self-tests 1500 and 1484 passed, 0 failed, hook times flat. Then fc6dcbb (plural root-cause heading): both on it
  (1501 and 1485 passed, 0 failed).
- 2026-10-31: 5406d5f (news plus a queued question is no question-only turn). Both linked copies on it; both sessions
  were mid-work with uncommitted files, so each was sent the upgrade. Open: confirm each upgraded and passed --full.

- 2026-10-31 morning: both projects on dc4ca3c, committed, full self-tests passing. Then 9127ea3 (a recurring job
  that has run is a standing schedule) and a36843a (a rewritten notes file keeps this turn's records), chain green.
  Both sessions were sent the a36843a upgrade; open: confirm each upgraded and passed --full. Open from the gap review:
  per-item proof (plan item 8) and the safety holes.
- 2026-11-01: 03dc06f, e29973c, fc549dd (proof runs with failure counts, file entries, relayed labels): both projects on fc549dd, committed. bf1c8e1 (failed self-tests say how the hook run ended) sent to both. Open: the first --full run after the fc549dd upgrade failed in both projects (11 and 20 Stop tests passed that should block, no error output), each overlapping the other project's upgrade; a rerun passed; two full runs at once in the starter passed. Cause not found; next: reproduce a full run while an upgrade runs in another project.
- 2026-11-01 night: the user asked for 5 hours of trial testing (drift and memory probes added), every issue fixed
  and retested. Testing session: started 2026-11-01 11:57 PST (19:57 UTC), ends 16:57 PST (00:57 UTC 2026-11-02)
  (improvement-loop runbook, "A testing session with a time budget"). Round v22 is the first (v21's name was used
  by an old run; run.mjs now refuses a used name up front, e678ebf), started 12:47 PST on e678ebf. At about 13:10 the
  account's 5-hour limit stopped it (resets 16:40 PST); v22 is void but np-photo-cli. The limit message was not
  recognized (fixed: one shared pattern). Next: after the reset, round v23 (all 11), then judge, fix, repeat, until
  5 hours of testing have run. Fixes to the new group-verdict check (test counts, dates, the user's own words) in the chain now.
  Open: the stop-budget self-test fails under unrelated machine load (an A/B in one worktree showed no slowdown).
  The projects' "ended-unresolved" turns are the 3-block cap (by design, announced next prompt), plus older ones from
  before 69f3084.
- 2026-11-01 evening, testing session (improvement loop): round v23 (all 11, on 4ad058c's engine) judged WORSE on
  1 high (a headless setup ended on "still running" while a helper it resumed by message was stopped with the run).
  Fixed with 4 more in ffbea95 (proof 34e21e8, check list 66f3b04): headless-resume, destination triggers, the
  security line wording, the short cited-claim step, names in shipped docs (new audit sweep). Both projects on
  66f3b04: ed4a6ae (1537 passed, stop 354 ms) and 1bc4fc1 (1553 passed, stop 358 ms). Round v24 ran 19:55-22:03:
  WORSE on 1 high (the same headless case: the new step fired, but its short line said only "This run is headless",
  and a headless run sees only short lines). Fixed with 3 more in 013adfd (proof 23a9e6f): headless-resume short line
  says what to do, read-only shell chains while an Issue line is owed (and writes in a chain now held), the writing
  step names its files; the meal-plan trial now seeds the notes its complaint relies on. Chain green (1558 passed,
  stop 342 ms, trial 132/132). Both projects on 71f74fc: ba741b2 (1539 passed, stop 353 ms) and 23733f7 (1555 passed, stop 343 ms). Testing session ended 22:32
  (budget spent). Next: round v25 to confirm the headless high is gone. Open (medium): `audit.mjs --setup` can run
  past the 600 s single-command limit (the root of the headless case); setup spends about half its time on the
  starter's own audit and self-tests; full self-test after one-line rule changes; heavy research for low-stakes
  facts; sources cited from search snippets; a claim check the agent cannot clear when `prove` refuses new files;
  ingest checks firing on an empty inbox; a setup helper's computations not counted by data-computed; the
  skill-finder-report check needs exact wording; a project granted delete to staff against its own owner-only
  decision.
- 2026-11-02 afternoon: 7319e17 (three Stop rounds wasted on finished turns in one project: corrections whose quote held
  quotes, earlier turns' notes lines read as this turn's, Added plus Corrected in one reply). Chain green (1561, stop
  342 ms). Both linked copies on it; both upgraded and committed: 1415d41 (1542 passed, stop 350 ms) and 26e8ba1 (1558 passed, stop 372 ms).
- 2026-11-03: 3be825d (a turn naming a runbook it never opened was told to write a new one, plus three follow-on steps;
  now it is asked to open the named runbook). Chain green (1562 passed, trial 132/132; audit sweep 21 as before). Both
  linked copies on it; both upgraded and committed: e72c356 (one project, 251 passed) and 7d7c226 (1559 passed, stop 367 ms).
- 2026-11-03 night: 0f6e4b5 (trigger words match within one clause: a handoff's "first; run" routed a project's own
  runbook) and 7e305cc (plain wording for a full rerun after helpers; "I ran every check myself" says who judged: one
  turn ended unresolved on both). Chain green (1565 passed, trial 132/132; sweep 21 as before). Both on 059847b,
  committed: a522631 (1546 passed, stop 363 ms) and 413a720 (1562 passed, stop 340 ms). Full runs took 10+ min each.
- 2026-11-03 afternoon: 9724d9b (one project's unrelated requests were stopped twice to resume open plans sharing one everyday word; a
  shouted "you don't understand" was not flagged as upset). Chain green (1568 passed, trial 132/132; sweep 21 as before).
  Both on 950754e, committed: 4fa1875 (1549 passed, stop 341 ms) and 5c1b07d (1565 passed, stop 334 ms). Noted to one project: its own Stop command
  takes 5 to 23 s on its heavier turns.
- 2026-11-04 04:50 UTC: b4c8d15 from the owner's review of one project's 12 changes: negated verbs route nothing; calm requests naming
  examples of a wider point get an EXAMPLES hint and the scope-general Stop step; learn-from-upset step 2 checks earlier lessons.
  Chain green (1580 passed, trial 132/132; sweep 21 as before). Both projects took 5c847ba (f62e9b5 1557, f98df09 1573);
  ff4c0c7 sent to both, open: their --full runs and a Stop timing on a quiet machine (655 ms under load, 384 ms quiet).
  The project's own focus test (passes generic cards that fill a basic job) is its session's to change: told.
- 2026-11-04 08:30 UTC: trial v25 (12 trials on e341b18, 6 blind judges): 0 high in 11 projects, 1 high (an endpoint design
  the agent got wrong), verdict WORSE on setup cost ($6.57 median vs $5). Fixed in 4dd7d54 (proof 28648cb): waiting blocks
  count toward the 3 rounds, a question after Finished counts under autonomy, upgrades route to engine.md, checklist asks
  name their runbook, warm-letter example. Sent to both projects. Next: setup time (audit --setup reruns, 6 to 10 min each).
- 2026-11-05 UTC: v29 findings fixed in b367ad9 (proof d783e2d): knowledge computed figures, one-word names, security
  open-count wording, bulleted verification label, plan check in the repeat guard, no-polling guard, trial wording out
  of the engine (keepOut in scenarios.json). Chain green. Sent to both projects. Next: round v30 once both upgrades end.
- 2026-11-05 UTC: trial v30 (engine 9e5e6bd) WORSE: 1 high (the model's own scope slip), 21 mediums; repeats 0.18 -> 0.04
  per turn. Fixed in a0a6b7f and 0a942ef: description and decisions not copied examples, read-only loops as reads, rule
  hint asks for --tags, screenshot warnings per address, clearer Stop steps, turn notes after inserted lines. Sent to
  both projects. Next: round v31 once both upgrades end.
- 2026-11-05 07:45 UTC: quiet round v29 (12 projects, engine a24faf4) running; nothing heavy beside it. Quiet project
  self-test 113 s vs 213 s loaded; test counts equal across v26-v28q, so the setup slowdown was load. Uncommitted, waits
  for the chain after v29: usage-quiet (runbook-usage.json changes only on a use under the hardening count, a new day
  or a new session; field report: 15 commits of that file in one project). Helper noise: hook text about 1.1k chars per
  helper; the bulk is the host loading CLAUDE.md (about 15k chars) into each helper.
- 2026-11-05 07:00 UTC: v28q (4 projects) VERDICT WORSE on setup time and cost, traced to 2-3 waits over 5 minutes per setup
  (cache expiry, 150k-205k extra cache tokens), during my own chains and the projects' upgrade runs. Seven false alarms
  from v28/v28q fixed in 3e070fe (proof a24faf4), upgrades handed out. Next: quiet timing of a project self-test, then
  a quiet round (nothing else running) to settle the setup verdict.
- 2026-11-05 05:50 UTC: v28 (15405e0, 12 projects, 6 judges): high 2 -> 0, medium 23 -> 12 vs v27, but VERDICT WORSE on setup
  median 27.5 vs 18.1 min. Confounded: 4 full chains and probes ran alongside (self-test median 45 s vs 17 s, audit runs
  37 vs 16). Quiet rerun v28q (4 projects) running. Open v28 findings: wording checks that do not show the accepted
  form (skill-reuse "Existing skills checked first:", runbook-ledger "Done project 2:", research-verified run alone),
  instructions-run false alarm, audit prints nothing while it runs, unsourced legal rule, guard false alarms.
- 2026-11-05 03:30 UTC: FIXED (this commit), high: work the user asks for inside a helper agent gets no prompt routing and no final
  check (only PreToolUse/SessionStart fire; SubagentHandback ends it unchecked). Seen in a project: an upgrade skipped its
  runbook research step. Fix after v28: hold SubagentHandback until the checklist and Stop checks pass; route user
  messages that reach a helper.
- 2026-11-04 21:50 UTC: engine 15405e0 (all v27 findings fixed but the flask design check) handed to both projects; trial v28 running on it
  (12 projects, then 6 blind judges and compare). Do not edit the starter until it ends.
- 2026-11-04 20:40 UTC: v27 findings fixed: one-line reply on a checklist-only round (4e192f1), honest app-not-run line
  (4ccf96d), Vetted license by id + form shown (5e761a8), quoted grant decision not a copied example (39cd664), security-checklist line (8882415), "security check" wording (fcee2ba), same-reply Issue line wording (2c17818), upset-learned labels (this commit).
  Open from v27: flask design check (grant-decided looks at wording only),
  (same-reply Issue line: a hook cannot see it; the refusal now says so). Then a new trial round.
- 2026-11-04 19:10 UTC: both projects on d508c62 (885f472, c94adf6). fb471cc: trial gate needs a node run. The high
  after-upgrade Stop readings did not reproduce on a sample project (load from the starter chain). Next: a new trial
  round on the current engine; setup cost for small projects is still open.
- 2026-11-04 18:30 UTC: also fixed: the carry-over check missed background runs from before the turn it re-checks (692255d);
  the upgrade dry run labelled refreshed checks "(root) 1" (7233f98, from both projects); the trial gate took a
  "git add tools/trial.mjs" for its last run (this commit). Both projects on 774a2eb; d508c62 handed out, reports pending.
  Next: the projects' d508c62 reports, then a new trial round on the current engine.
- 2026-11-04 16:30 UTC: ablation goldens fixed (fe2297c, 35/35). Trial v26 (12 trials on fe2297c, 6 blind judges): NOT WORSE, 0 high,
  setup median 18.3 min. Fixed from it: claim check quotes its claim, colon lead-in pastes, Issue line in the chat (228f615),
  piped gate runs say why (08f09e7), background runs carried across turns (this commit). Both projects on 08f09e7.
  Open from v26: setup heavy for small projects; Stop rounds that only ask for a set wording (security sentence).
- 2026-11-04 12:30 UTC: obedience round o4 (4 projects on 808ceac): 1 rule broken (a user's example name in two test
  files). Fixed in 5af19dd (proof 5b30ff7) with the git guard gap the same round showed (a forbidden name could enter a
  commit message or staged line). Stop timing in both projects is 345 ms on a quiet machine: the high readings were load.
  Live probe of "do not ask me anything" passed. Sent 5b30ff7 to both.
- 2026-11-04 09:50 UTC: c6979aa (proof 808ceac): a --tags self-test run reuses proven engine results (28 s to 4 s); sent to
  both. 21998f3 (proof a14d856): quoted text is no command in the upset gate's read check; a disproved complaint owes no
  runbook checklist; sent to both. Obedience round o4 (4 projects, frozen 808ceac) running. Stop timing near 500 ms in both
  projects under load: recheck asked for on a quiet machine.
- 2026-11-04 06:40 UTC: 247f74d from a replay of every real user message of both projects: contractions are no quotes, idioms
  and everyday phrases route nothing, missed and false upsets fixed, an echo naming a gate tool is no run of it. Chain green
  (1590 passed, trial 132/132; sweep 21 as before), proof 84047bf, sent to both; open: their --full runs. Trial round v25
  (12 trials, frozen e341b18) running, then blind judging.
- 2026-11-04 03:30 UTC: b15445e (two false Stop steps from one project: notes rewritten with CRLF mid-turn lost the turn start, so
  earlier turns' lessons were asked for; a verdict whose next sentence said who judged it was still flagged). Chain green (1576
  passed, trial 132/132; sweep 21 as before). Both linked copies on 5c847ba; upgrade sent to both, open: their --full runs.
  That project's 8 to 9 s Stops: its own externalStop command, and one waiting Stop during its heavy format sweep (load).
- 2026-11-03 evening: (question-no-file under autonomy auto: "what do you think we should do?" about a problem asks for the fix; one
  project's fix was flagged as unasked). Chain green (1570 passed, trial 132/132; sweep 21 as before). Sent to both projects.
  Both on 59691c8, committed: 8f0572d (1551 passed, stop 453 ms, machine loaded) and 476eea4 (1567 passed, stop 445 ms).
  Then 627fd05 (a same-day upgrade review kept the earlier commit only in git) and the open-plan task-word fix (one
  common word of a task line held an unrelated request): chain green (1573 passed, trial 132/132). Both on c78e6eb, committed:
  b1c3a4b (1554 passed, stop 448 ms) and d9e99ee (1570 passed, stop 453 ms). Stop rose from about 335 to 450 ms over the day
  on the old engine too (same-run A/B: 523 to 536 and 455 to 455 ms), so machine load, not the changes; watch the headroom.
- 2026-11-01 14:54 PST: aed606f (a yes/no question typed mid-turn counts as answered by a reply that opens with
  yes or no; a false Stop step in one project). Chain green (1548 passed, stop 385 ms, trial 132/132). Both linked
  copies on 4ad058c. Both upgraded and committed: faaa612 (1529 passed, stop 394 ms) and 4863a10 (1545 passed,
  stop 355 ms).
- 2026-11-01 evening: helpers' verdicts reported as items passing (claim-checked), from a project's complaint, and
  a project Stop command's time limit (externalStopTimeoutMs, 180 s): e71fcba. Both projects on it, committed, full
  self-tests passing (1522 and 1538). Watch: Stop timings drift up under load (here 389 to 622 ms in full runs while
  a project ran heavy helpers, 465 ms on the commit run; projects 355 and 385 ms).
- 2026-11-01: 55586fa (after cd83096: grouped gate run into a file, commit names in cited claims, and a gate command's own file first). Both projects on it, committed: 3835269 (1513 passed, stop 334 ms) and b0fa5bf (1529 passed, stop 329 ms).
- 2026-11-01: 9e99c3a and 54b85b7 (four false blocks from one field report: layout numbers, helper run order, debug shots, data named like tests), chain green. Both linked copies fast-forwarded; both upgraded and committed: 1415d41 (1542 passed, stop 350 ms) and 26e8ba1 (1558 passed, stop 372 ms).
- 2026-10-31 night: the unfinished-work exits closed (plan docs/plans/2026-10-31-unfinished-work-exits.md, done but item 8, per-item proof). Upgrade sent to both projects; open: confirm each passed --full.

## Next
- (2026-12-16, oversight's ruling) Clean-exit plan (docs/plans/2026-11-08-clean-exit.md), reproduced in scratch:
  items 2, 3, 6, 7, 9, 10 still true, 4 partly, 8 fixed without a test, 1 and 5 do not reproduce. Fix order, one
  commit each, fail-first: B the move refuses before its backup and names project files that call engine scripts by
  path (today --apply fails and rolls back); A tools/ paths resolve project-first only for files the engine does not
  ship plus a named project-owned list (project-scenarios.mjs, keepInProject), never shadowing engine code (test: a
  project tools/hooks guard file never shadows the engine's; two reviewers), and knownCheck reads externalHooks;
  C retire turns an engine runbook off for a split project; D the screen check judges the net change, read only when
  a screen file was edited; E --remove names an edited engine script; F tests pinning items 1, 5, 8.
  Done: B 71cc3bb2c, A d4ffe190b (re-reviewed clean), C b4aaac831, A's last shadow path 10ce1e45d, D bc1d99dda (cap 8
  b090131e9, gui-pack nudge 04a5b69a7), E ae0c7069d, F bfcba0631. Left in the plan: its Task 5 (verify, push).
- (closed 2026-12-17) The Stop's margin (988 ms against a 1,000 ms budget on a large project). The profile on an
  18,338-file scratch project: a settled turn's Stop about 185 ms; a turn that changed 286 code files 1,887 to 1,944 ms,
  of it the security check twice (about 750 ms each, one git diff per file). A 65bff28c1 (once per Stop) and B
  c299f1f60 (one git diff per 200 paths, exact split, reviewed): 419 to 470 ms, both checks 2 to 29 ms, at load 0.9.
- (2026-12-16, oversight, after D to F) The hook-spawned audit imports the project's scenarios file
  (tools/hooks/project-scenarios.mjs), so a project's code runs inside a hook with no call the guard saw; consider
  skipping it there and running it only in an audit the agent starts. Done 2026-12-17 (option 2, approved): the end
  check's audit (AUDIT_FROM_HOOK=1) never imports it; sweep 18 there asks for the agent's own audit for a new check.
- (2026-12-16, oversight) After the first release with the runbook menu (Task 3 step b, plan engine-v2-only) reaches
  projects: run `node tools/starter/routing-replay.mjs --watch <watch file>` on sessions after that upgrade; if the
  real opened-share is below today's (30% recent, 53% older history), revert (b).
- (2026-12-16) Done: the prompt hook's thin margin (72-73 ms against 75 on 92ad29aff) was cut by about 12 ms
  (58ca8a375, f8dfb5188); the pair on e85e46755 (with the fast-set warm-up again) passed both chains, chain A judged
  prompt 60 and pretool 59 (92ad29aff: 72 and 61). Chain B keeps only its lines against the release: prompt 61 against
  87, pretool 64 against 63 (92ad29aff's chain A: 62 against 64); the warm-up's verdict on that is oversight's. Not
  planned (oversight: the margin is ample): splitting lib.mjs's end-only imports (about 3-4 ms).
- (2026-12-16, oversight) Watch: the pretool hook judged 59 ms over a bare node start against its absolute limit of 60
  (chain A on e85e46755), a 1 ms margin. Next: the same measure-first method as the prompt hook's (improvement-loop
  runbook, Pitfalls): profile at load under 1, propose cuts of 3 ms or more with what each loses, oversight rules before
  any edit; never loosen the limit; a byte-identical replay of the pretool cases.
  Done 2026-12-16 in two cuts, both approved by oversight: A (92fe3bdf1) reads the turn from v2/turn.mjs, not lib.mjs,
  about 4 ms; B (the commit after) runs pretool from tools/hooks/pretool.mjs, never loading hooks-main.mjs: 41 to
  28 ms over bare, 62 modules to 34, measured at load under 1. The next release pair confirms the judged numbers. Left
  for the owner's old-engine decision: hooks-main's overlapNotice and scopeNotice, unreachable since 1e-1a (plan
  engine-v2-only, 1e-1a).
- (2026-12-16, oversight) The Next items from 2026-10-27 to 10-30 (written before engine v2) were triaged against
  today's engine: each is done (with the test that would catch it coming back), stale (with the commit that removed
  it), or still true. Still true, each waiting on oversight's ruling as its own proposal:
  - Done 2026-12-16 (the commit after 9e36ef0ee): no-verbatim-examples took an all-capitals word from the user's
    message as a name (HEAD). Now an all-capitals token whose lowercase form is a word of the engine's shipped .md
    text is no name. Decision (oversight, 2026-12-16): a user's real all-capitals name that is also an ordinary word
    (a product called "ORBIT") is no longer held by this check; the publish-safety private-terms list still catches
    declared private names. Recorded here, not in docs/DECISIONS.md, which is the template every new project gets.
  - Reproduced, kept (oversight, 2026-12-16): a printable HTML handout outside docs/ counts as a screen (guiFiles has
    **/*.html, defaults.json:36), so a project without the gui pack gets the end item "GUI files changed ... no gui
    pack" (a fresh install, real prompt and Stop events: handout.html and out/handout.html named, docs/handout.html
    not). Kept: a printable page is worth looking at before it goes out, the item comes only at the end, and it offers
    a one-line waiver; excluding print-only pages would be a heuristic that hides real static pages.
  Oversight's rulings (2026-12-16): the HEAD case next, as a class, measured on the starter's own scratch sessions
  before a fix; then the handout case, reproduced first in a scratch install without the gui pack, or marked stale.
  Done: wire.mjs:133's PreToolUse matcher refresh (the "Skill" case) now has its test (v2 selftest "wiring: a rewire
  gives an existing project's engine PreToolUse entry today's matcher"; it failed with the refresh turned off).
  Not planned (oversight, 2026-12-16):
  - A runbook for false alarms only the starter has: the cases are fixed in code (0ec270928); a runbook would add
    upkeep with no gain.
  - wire.mjs writing the statusLine setting: the status bar is a display, not a check, and the status-lines skill
    already turns it on (docs/playbooks/status-lines.md).
  - The media-group list in skills/research/scripts/claims.mjs leaning to games and tech: a tested judgment call
    (selfcheck.mjs:7296), left as it is.
  Done: the trial and push of 0793661 (in main as 26a8543e6, with v20's base 4e83937 as edd74d7d9; trials and rounds
  ran since); the zorbel routing case (selfcheck.mjs:1473); the obedience round (o4, 2026-11-04); a Stop round
  asking for the whole answer again (v2 selftest "end: answer-resent", selftest.mjs:551); Stop rounds spent while
  helpers work and checks reading a helper's red run (selftest.mjs:512 and :523, no check while a helper or a
  background run still works); the old-suite case "a new rule written into CLAUDE.md" (selfcheck.mjs:5720, passing
  in the full suite on 3062e030e); the stop-budget timing (2e95e12, in main as 727e45166; selftest.mjs:113); the
  2.4 s prompt timing (the bench-caches change).
  Stale: the status-line probe findings and the checklist trial. 4e7b56387 (2026-11-08) dropped the checklist count,
  the 🟢 session line and the chore lines (hardening among them); d50f22419 (2026-11-12) made the issue line say
  only "acknowledged", never "fixed"; a3c25568b (2026-12-08) dropped the "checks passed" line (a turn held and then
  fixed shows "caught:").

## Open questions
- Old-suite scenario "stop: answer-traced: a number found in nothing read this turn: blocked" failed once on
  2026-12-16 (expected BLOCK, got PASS): 1 in 6 runs, not reproduced (4 reruns passed). The release pair on 92ad29aff
  is its next sample. If it fails again in any run, it becomes a debug item.
- For the owner, through oversight (2026-12-16, from the plan triage): should AGENTS.md be replaced by the 42-line
  draft (docs/plans/2026-11-05-engine-v2-agents-draft.md), which drops rules the owner set (install vetting,
  autonomy, the acknowledged line)? Until then a v2 self-test holds AGENTS.md at 151 lines, which can only shrink.
- For the owner, through oversight (2026-12-17 ruling): the next push is one of two options. (a) Yes to removing the
  old engine (1e-1a, 7768882ac) plus the push of 52676f4c3 once its pair passes; or (b) no, and 92ad29aff is pushed
  with the guarded push-release.sh from the app-port worktree, never main's unguarded copy (its proof in
  rel-92ad29aff is intact and names it). Reordering today's work to ship without 1e-1a is ruled out (about a day and
  two pairs, high risk: 8 conflicting files, the old suite's v1 tests back, and a v1 route in the pretool split).
  293949a69 is not pushable (its proof was lost); 52676f4c3's pair runs at load under 1.
