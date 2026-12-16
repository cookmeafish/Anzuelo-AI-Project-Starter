---
status: done
---
# Plan: three working principles every project gets (saved data, cheaper models, proven speed-ups)

**Goal:** three lessons from running several projects at once become general rules with checks, so every project made
from the starter gets them without being told.
- (10) A change to the format of data users have saved ships with a safe, automatic conversion.
- (13) Work done by a cheaper or local model is checked by a stronger one before it is used or told to the user. It
  never checks itself.
- (14) A change made to be faster, cheaper or smaller is kept only on a measured result, before and after, in the
  user's real setup.

**Source:** split out of docs/plans/2026-12-14-overseer-setup.md ("Split out": they touch every project, not the
overseer). The lessons came from a private setup; this plan, its rules and tests use invented examples only and name
no project, model, host or person (rules 14, 15).

**Approach:** extend what exists rather than add machinery (rule 16, rule 18: no new interruption during work).
- 10 extends the app pack's data-change runbook and its two checks (data-change-trigger, data-backup).
- 13 is a rule in AGENTS.md plus one end-check line when the turn handed work to another model and used its result.
- 14 extends rule 4 ("a proof runs in the user's real setup") with a check on answers that claim a speed, size or
  cost gain.

**Confidence:** 7/10. 10 and 14 have clear hooks (files changed, answer claims). 13 depends on recognising a hand-off
to another model from the turn's tool calls; the plan starts with how the engine sees helpers today and stops to
rethink if that sight is too weak.

**Constraints for every task:** a failing test first (v2 self-test); invented examples only; publish-safe and the
private-terms scan after each task; no new prompt-time notice; each new check off or on as the checks-offered rule
says, named at setup and upgrade.

## Tasks
### Task 1: saved-data conversions (principle 10)
**Files:** packs/app/files/docs/playbooks/data-change.md, packs/app/pack.json (the check rows), the generated skill,
tools/hooks/v2/selftest.mjs.
- [x] The runbook gains a "Data users already have" section: a change to a saved format (files, local storage, a
      database, settings) ships an automatic conversion that makes a backup first, is crash-safe (write new, then swap),
      runs once (a version marker), leaves data it cannot convert untouched with a clear message to the user, and has
      a test that converts a copy of old-format data and reads it back.
- [x] Its "Done when" gains: the answer names the conversion's test and what happens to data it cannot convert
      (hook: data-backup, extended), and a release that changes the format names the version marker.
- [x] v2 test: a turn changing a schema file with an answer naming no conversion test is listed; one naming it passes.
      Built as its own row, data-conversion (2026-12-16, oversight's ruling, option B): it fires on any schema or
      migration file changed this turn (generated ones too), a saved format version whose value an edit changes (new
      lib condition versionChanged, mirrored in v1), or an answer saying it converts saved data. A plain added column
      answers with one "Conversion: none needed - <what it does>" line. Destructive-SQL content patterns were tried for
      three rounds and dropped: reviewers kept finding misses (generated migrations, ORM forms, down steps). Two
      independent reviewers given the code, two passes each, reshaped the runbook (one runner and stale locks, marker
      kept with the data, newer marker read-only, set aside not lost, per-store crash safety including IndexedDB and
      SQLite foreign keys, device data only) and found data-backup's pattern slow on long answers (fixed).
- [x] Run the v2 self-test and the pack's tests. Expected: 0 failed. (2026-12-16: v2 692/692, old suite 1683, audit
      PASS; 5 mutations bite: the row removed, the file branch removed, any edit counted as a version change,
      placeholders allowed, no reason needed. 76 scratch cases from both reviewers' inputs: 0 wrong.)

### Task 2: cheaper-model output is checked by a stronger one (principle 13)
**Files:** AGENTS.md (rule 4), docs/checks/user-requirements.md, tools/hooks/v2/lib.mjs or engine-checks.json,
tools/hooks/v2/selftest.mjs.
- [x] Read how v2 sees helpers and delegated work today (checkedAfterAgents, waitsForAgents). Decide: a hand-off is a
      helper call or a tool whose name or input marks another model. Too weak to see: stop and write down why.
      (2026-12-16: decided with oversight. A hand-off is a tool whose name parts mark a local or other-vendor model, or a
      shell command that starts one at command position. Status, queue, list, mark, submit, read and outbox tools are
      not hand-offs: they return no model output, or they are the review itself. A Claude helper with a model set is not
      one either: a read-only replay listed 6 such quick reviewers and 4 submits as false alarms. Replay over 1,901 real
      requests: 5 with a hand-off, 1 listed, a true catch.)
- [x] Rule 4 gains one sentence: output from a cheaper or local model (code, facts, summaries, flags) is checked by the
      strongest model available before it is used or told to the user; the model never checks its own output.
- [x] The end check lists "check the other model's result before using it" only when a turn handed work off and used
      the result with no read or test of it after (extend checkedAfterAgents, no new key if it fits).
      (A string value of checkedAfterAgents; a read, a run or a review helper counts, after the result came: a
      background run from its notification. The row ships with "engine": true, sync.mjs isEngineCheck. No new lines.)
- [x] v2 tests: a turn using a hand-off's result unread is listed; read or tested after, it passes; a turn with no
      hand-off is never listed.

### Task 3: speed-ups are kept only on a measured result (principle 14)
**Files:** AGENTS.md (rule 4), engine-checks.json (one row), tools/hooks/v2/selftest.mjs.
- [x] Rule 4 gains: a change made to be faster, cheaper or smaller is kept only on a measurement before and after, in
      the user's real setup, with the numbers in the answer; a default (a model, a setting, a tool) changes only on a
      measured better result.
- [x] One check row: an answer that claims a gain ("faster", "x% less", "saves") with no before and after figures read
      this turn is listed (answerMatches plus the existing number-source check, no new evaluator). "Read this turn"
      includes figures in a message or report the turn received: a relayed measured result is sourced (review
      2026-12-15).
- [x] v2 tests: a claim with no figures is listed; with before and after figures from a run this turn it passes; with
      figures from a received message it passes; plain uses with no gain claimed are not listed ("saves the file",
      "a smaller font", "the cheaper option", "it is faster to read").
- [x] Before it is on: measure its false-alarm rate on a sample of real past answers (counts only, nothing private
      kept). Noisy: ship it as an optional check, off until the user turns it on (rule 18).
      (2026-12-16: a read-only replay over about 1,900 real requests listed 20 with 8 false alarms; tightened on that
      same sample, 12 listed with 0 false. Shipped off, as the measured-gains library skill with its check
      gain-measured, offered at setup and upgrade; the engine has no switch for an engine check that is off, and the
      end check is at its size cap. Decided with oversight.)

### Task 4: records and release
- [x] user-requirements rows (dated 2026-12-15, generic wording), rule-enforcement rows, the starter changelog line.
      (rows 61 to 63; rule-enforcement rows for handoff-checked, measured-gains and data-conversion; one changelog line
      per task)
- [x] Old suite and v2 self-test in a throwaway clone, audit PASS, then a release pair. (2026-12-16: on c39ade150, the
      last commit of this plan's work: v2 692/692, old suite 1683, audit PASS, trial 173/173; both release chains PASS,
      leaks none past the budget, load 2.86 at the start and 2.39 at the end)
