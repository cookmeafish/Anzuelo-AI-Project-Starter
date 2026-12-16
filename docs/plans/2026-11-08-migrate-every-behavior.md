---
status: active
---
# Plan: every behavior of the old engine moves into v2, none is just removed

Goal: everything the old engine (v1) did that the user could see or rely on works under v2, rewritten small. A
behavior leaves only with the user's OK, recorded with why. Each one is proven by a test that runs under v2.

Related: [engine v2 only](2026-11-07-engine-v2-only.md) (its step 1d said "delete v1-only scenarios"; this plan
replaces that with "port each one, or ask"), [clean exit](2026-11-08-clean-exit.md).

## Everything wrong this session (the checklist)
1. The end-of-turn line ("🚨 fixed", "✅ checks passed") was gone under v2 for three days; the engine looked off.
   Root cause: v2 was built as a new, smaller engine and v1's user lines were not on its list. Done: v2/lines.mjs.
2. A message typed while the agent worked waited minutes for an answer. Root cause: v1's "a question is answered
   first" was dropped with v1's in-work notices. Done: v2/midturn.mjs.
3. Pictures pasted into a busy helper's chat were lost to it. Root cause: the host passes text only; nothing told the
   agent where the pictures are saved. Done: v2/midturn.mjs.
4. A project did not know its engine had been upgraded. Done: the dated DECISIONS line (f6fe881).
5. An agent ran a 10-minute sweep as one foreground command, so it could not answer the user until it ended: the
   "answer first" note only arrives at the next tool call. To do: a long run (a full sweep, a whole test suite) goes in
   the background, so the agent stays reachable; and the starter's own test runs never pile up on the user's machine
   (three full runs at once slowed a project's work).
6. The status bar said "working" for good after a helper's "finished" notice that no turn picked up. Done (status
   bar: no model call after it, and idle or a minute old, is not work).
7. A project's helper reported two more costs (to confirm against its log): a written answer was held until it wrote
   six "skip" lines for a runbook checklist that did not fit a text answer; and it writes record lines into a notes file
   every turn. Both are retired kinds (forced checklists, record lines): find what still asks for them under v2 and
   remove that.
7b. A regression that reached users (2026-11-08): REQ queued-messages (row 3, 2026-10-17) lost its end-of-turn
   enforcement under v2; only a one-time hint at the next tool call was rebuilt, and a question typed mid-task waited
   behind a long run. Root cause: the parity list covered only lines the user sees, not what the end check held, and
   it was never cross-checked against user-requirements.md; the audit also counted REQ tags only in v2's guard. Done:
   the v2 end check holds it, the hint repeats once, the audit reads every v2 module (REQ: late-answered). Task 2 now
   cross-checks every REQ id.
8. The cause behind all of these: "v2 only" was planned as keep, replace or delete per code name, and no step compared
   what the user gets under each engine. Rule 16 now says an upgrade never quietly takes away what the user saw
   working (REQ: engine-parity).

## Task 1: the complete list of what v2 lacks (the sweep)
- [x] Run v1's own self-test (1,700 checks, each a behavior) with `STARTER_ENGINE=v2` on a copy of the last commit.
      Every failing check is a behavior v2 lacks or does differently. Save the list in `docs/reviews/`.
      (2026-11-08, e67fa96: 750 passed, 630 failed, 9 skipped. The starter keeps its own reviews in
      `tools/starter/reviews/`: [the list](../../tools/starter/reviews/2026-11-08-v2-sweep.md).)
- [x] Group the failures by behavior (one behavior often has several checks) and count them.
      (261 groups by hook and tag: stop 426, prompt 141, other 57, pretool 3, session 3. The biggest: claim-checked
      16, check-preview 15 + 7, own-question 14, answer-traced 13, answer-resent 12, upset-learned 11, app-test-pass
      11, route 10, route-precision 10, praise 9. Many fall in the retired categories, which Task 2 marks first.)

## Task 2: each behavior gets a decision
- [x] For each group: port it (the v2 module it goes in, rewritten small), "v2 does it another way" (the v2 test that
      shows it), "retired by the user, <date>" (with the source line), or "ask the user" (what it did, why it might
      go). Nothing is marked delete without a user decision. (2026-11-08: every group in the triage, below)
- [x] Already retired by the user, never ported or asked again (each with its source line in the list):
      notices and refusals during work that are not hard-to-undo safety (2026-11-05, 2026-11-07); record lines the
      agent had to write; more than one block per request beyond the 3-round re-check; runbooks, skills and upset or
      rule handling forced by keywords (2026-11-07: the agent picks). One exception the user asked for on 2026-11-08:
      a message the user types while the agent works is handed to it once, to answer first (v2/midturn.mjs).
- [x] Ask the user once, in one list, about every "ask" item. (none: the user, 2026-11-08, "everything works in the new
      engine", so no item went to an "ask" bucket)

- 2026-11-08 progress: every group triaged, split where one group mixed behaviors:
  [the triage](../../tools/starter/reviews/2026-11-08-v2-triage.md).
  - Behaviors: 313. Port 211, another way 60 (each names its v2 test), retired 32 (each with its date), open 10.
  - Ports by harm: 1 safety and privacy 19, 2 messages and upset 31, 3 accuracy 34, 4 tests and GUI 40, rest 87.
  - The user, 2026-11-08: everything works in the new engine. No "ask" bucket, no v1 fallback. The open 10 are
    conflicts with a deliberate v2 choice, listed at the top of the triage, and get settled one by one, not dropped.
  - Done when: the old suite run under v2 fails only the dated-retired tests, and every REQ id has a passing v2 test.
  - Before calling the list complete, rerun the 6 old-suite shards that crashed under v2 (their tests were never
    counted).

## Task 3: port, by harm first (the user, 2026-11-08: harm order, not smallest first)
- Each port, in its own commit: the v2 code, a v2 test that fails with the port switched off (mutation), the
  ratchet lowered, and each old test of that behavior settled: kept, rewritten (its exact scenario and verdict, only
  v1's wording gone) or "another way" (the v2 test that proves it). Every rewritten or "another way" test must fail
  with the port switched off too. One line per old test in the triage's "Ported" table. Progress is the old suite
  under v2: 734 failing (2026-11-08 re-sweep, a floor until the last crashed share runs) → N.
- 2026-11-09 progress: the list of old tests v2 still fails (tools/starter/reviews/v2-failing.txt) went 503 → 434
  committed on main (harm 1 and 2 done, harm 3 under way) → 403 in this change. Done in harm 3 so far: claim-checked
  (git, reported, improve, by hand, helpers' verdicts), check-proven and the never-again and enforced claims (shared
  proof.mjs), answer-traced (shared trace.mjs), instructions-run (shared launchers.mjs). Next: app-test-pass (the gate
  judgment moving to a shared gates.mjs), stop-follow-on, hooks-tested, done-when-labeled.
  2026-11-10: app-test-pass, hooks-tested, done-when-labeled and stop-follow-on ported; the old suite now judges every
  scenario under v2 (repeat rounds get v2's turn record; an unjudged scenario fails). Next: skill-learn, moved whole into
  a shared skilllearn.mjs (its exclusions: waived checks, misrouted runbooks, wording and answer-only checks, disproved
  complaints, setup, "Skill lesson: none"), its earlier-round failures read from v2's Stop log (the steps of this
  request's blocked rounds, mapped to tags by engine-check message and the runbooks' "(hook: ...)" labels).
- [x] Port each group into its v2 module, with its test run under v2. The size budget (2,000 lines) still holds:
      when it does not fit, the overrun is reported, never solved by dropping behavior.
      (Superseded, 2026-12-16 triage: plan engine-v2-only 1e-1a, 7768882ac, made v2 the one engine under the parity
      lists and tests, and 1e-1b, 134d1a84e, kept the old suite's tests of what it does.)
- [x] `V2_SHOWS` in `tools/hooks/v2/lines.mjs` has no "open" kind left.
      (2026-12-08: the 8 open kinds decided, each by two independent reviews given the v1 line and the owner's "show
      only what it does" rule. Kept: 📜 rule saved (passLine; a "learned (rule)" line shows 📜, a lesson stays 🧠),
      ⏸️ paused (onPrompt, a typed pause only), 🌱 new runbook (already in passLine, only the label was open). Dropped,
      each reason in V2_SHOWS and the upgrade notice: 🌟 praise (shown as 📜 or 🧠), 🔒 scope (an every-prompt "on
      duty" line; mixing data still shows 🛡️), 📌 left-open (the agent gets the list; 📊 sums up the day), ❓ asking
      (the answer's "Question for you:"), 🚫 not-fit (the answer says it). The reviewers split on praise and not-fit,
      settled on the code: v2's 🧠 already fires on the lesson a praise saves, and the end check already makes the
      answer name a runbook that did not fit. Tests fail on the old code; v2 502/502.)

## Task 4: prove it on real data
- [x] Replay the real sessions of the linked projects (their transcripts, read-only) through v2's hooks and compare
      with what v1 showed in them: every line kind v1 showed, v2 shows on the same turn.
      (Superseded, 2026-12-16 triage: docs/plans/2026-11-13-real-turn-suite.md builds the replay on scrubbed real hook
      inputs, as the next box says; v1 is retired, so there is no v1 side left to compare.)
- [x] (moved 2026-12-08 to docs/plans/2026-11-13-real-turn-suite.md, which builds exactly this, with scrubbed
      real hook inputs, a behaviour list the audit enforces, and the gate in both chains; one build, not two) Turn the replay into a self-test on saved samples, so the next change cannot drop a behavior again.

## Task 5: release
- [ ] Full self-test, trial and audit pass in the main folder, then on a frozen copy; push; upgrade the linked
      projects; tell each project what changed.
      (2026-12-16 triage: waits on the release push.)
