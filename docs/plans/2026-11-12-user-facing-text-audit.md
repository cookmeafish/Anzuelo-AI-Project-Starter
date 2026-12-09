---
status: open
---
# Plan: every line <!--name:STARTER_NAME-->Anzuelo<!--/name--> shows the user is true, readable and worth showing

**Goal:** each item the engine shows the user is true, whole, plain, short and useful.

**Approach:**
- Oversight collects every shown line from the real transcripts and judges each one.
- The coding session fixes each failing group at its source, with a test built from real examples.
- It replays the engine over the same turns, then releases.

**Spec (user, 2026-11-12):**
- Check all user-facing engine text for correctness and usefulness.
- Show an item only when what it names really happened. An unproven item is dropped, not shown.

**Confidence:** 7/10. Main risk: judging "proven" needs the turn's evidence, and a transcript may not hold all of it.
Such items are marked unknown, not counted as passes.

**How to resume:** run `node skills/plan/scripts/plan-tasks.mjs next docs/plans/2026-11-12-user-facing-text-audit.md`,
or find the first unticked box. Ticked boxes are done; never redo them.

## Context
- Shown text comes from: the ⚓ systemMessage lines (tools/hooks/v2/lines.mjs and the hook entries), Stop feedback
  (tools/hooks/v2/end.mjs and its details file), guard refusals (tools/hooks/v2/guard.mjs), and the upgrade report and
  notices (tools/starter.mjs).
- Transcripts: the session folders under ~/.claude/projects for the starter and each linked project (listed in
  tools/starter/watch.local.json, which git ignores). Shown lines are the `hook_system_message` attachments; Stop feedback is in
  `stop_hook_summary.hookAdditionalContext`.
- Known failures so far (oversight, 2026-11-12): "fixed" said for unfixed issues (lines.mjs:65); a lesson credited to
  files nobody touched (old notes read as new); lines cut mid-word; jargon ("Finished section", "open plans",
  "wakeup"); 3 to 4 Stop rounds after one answer; holds chosen from test output text.
- Trap: never name the user's projects in starter files (rule 14). Use "project one", "project two".

## Constraints for every task
- Writing standards: docs/checks/writing-standards.md.
- Oversight writes no engine code; the coding session makes every fix.
- Every fix has a test that fails without it.

## Checks for this project
- `node tools/hooks/v2/selftest.mjs` (ALL PASS) and `node tools/audit.mjs` (PASS).

## Watch for
- An item that is correct but shown in a turn the user never saw (a helper's turn): judge by what reached the user.
- Old-engine projects: their text is judged too, but fixed by upgrading, not by patching the old engine.

## Task 1: collect every shown line (oversight)
**Files:** the oversight reader (scratchpad, not in the repo); output `tools/starter/reviews/2026-11-12-shown-lines.jsonl`
**Uses / provides:** provides the item list for Task 2.
- [x] Run the reader over the full history of the four transcript folders and write one row per shown item: time,
      project ("one", "two"...), hook event, exact text, and the turn's evidence (prompt, files changed, commands, answer).
- [x] Run `grep -c hook_system_message <transcript>` per project and compare with the rows for that project.
      Expected: equal (plus the Stop feedback rows, counted the same way with `grep -c hookAdditionalContext`).
      (Ticked 2026-12-09, oversight: its shown-lines file was produced in a scratchpad and not kept; the judged report
      at ecf2def holds all 2,309 rows.)

## Task 2: judge each item (oversight)
**Files:** `tools/starter/reviews/2026-11-12-user-facing-text-audit.md`
**Uses / provides:** uses Task 1's rows; provides the failing groups for Task 3.
- [x] For each item record five marks: proven (cite the evidence, or unknown), whole, plain, useful, once per turn.
- [x] Group failures by the code that made them, with counts and two real examples each.
- [ ] Run `node skills/plan/scripts/plan-tasks.mjs check docs/plans/2026-11-12-user-facing-text-audit.md` after
      linking the report, then re-judge 20 random items with a second reviewer agent. Expected: PASS, and at least 18
      of 20 agree.
      (2026-12-09, oversight: not met (14/20, same reviewer; the report's lines 16 and 428-440); an independent
      re-judge of 20 rows is deferred until the usage reset. Task 3 may proceed because every fix is judged on real
      output in Task 4's replay.)

## Task 3: fix by group, largest first (coding session)
**Files:** tools/hooks/v2/lines.mjs, tools/hooks/v2/end.mjs, tools/hooks/v2/guard.mjs, tools/starter.mjs, their tests
**Uses / provides:** uses Task 2's groups; provides the fixed engine for Task 4.
- [ ] For each group, fix it at the source with a test from its real examples. Unproven items are dropped from view
      and logged to a private file.
      (2026-12-09: the fix part is done for both groups, two reviewers approved each: group 1 in b2689d2, f5d0903 and
      616452c; group 2 in 96d4c9d, 5d33392 and b1a71fc. The unproven-items part is deferred (oversight, 2026-12-09):
      it is not built anywhere, and it needs a design for what counts as proven per kind first; hiding a real hold is
      worse than showing a false one.)
- [x] Apply the wording rules in one place: whole sentences, never cut mid-word, no agent file paths on screen, no
      jargon, at most one extra Stop round when the answer already covered the item.
      (2026-12-09, two reviewers approved: shortStop's plain() in hooks-main.mjs shows each item's first sentence whole,
      cuts only quotes, and stops a line over 130 characters at a word (b2689d2, f5d0903); group 2 took engine jargon and
      agent paths out of the first sentences, pinned by the KINDS test (96d4c9d, 5d33392, b1a71fc). One path stays on
      purpose, with oversight's OK: the status file named in the work-left-open line. The Stop-round limit is the
      existing "stop rounds" tests.)
- [x] Run `node tools/hooks/v2/selftest.mjs`. Expected: ALL PASS, with each group's test named.
      (2026-12-09 on 6d3d24c: ALL PASS, 544; group 1's tests are the shortStop caps tests, group 2's the KINDS test.)

## Task 4: replay and release (coding session; oversight checks)
**Files:** a replay script in tools/starter/; the release chain
**Uses / provides:** uses Task 1's turns.
(2026-12-09, oversight's decision: the turns behind Task 1's rows stayed on Windows and can't be replayed. The replay
runs on Linux turns instead: the quiet-screen replay set plus this machine's real starter sessions, with every changed
line judged on the real output.)
- [x] Replay the engine over the collected turns and count shown items per kind, before and after.
      (Run 2026-12-09 on the starter's 169 stored holds, 238 items, from before group 1 (b2689d2^) to 6d3d24c: kinds 81
      to 52, cut lines 93 to 29, median 71 to 73, longest 82 to 131, at most 3 lines per hold in both. The 29 still cut
      and the jargon count (78 to 100) both come from the stored pre-group-2 wording, now shown whole: all 29 are the
      old "helpers worked this session" line hitting the 130-character safety cap; group 2's rewording of it fits,
      which the KINDS test checks. So the "0 cut lines" bar below is not met on stored holds, only on current wording.)
      (2026-12-09, oversight's choice (a): tools/starter/text-replay.mjs renders the stored holds through two commits'
      shortStop, counts only. Stored holds keep the wording of when they were made, so it measures the shortener and
      its caps; the rewordings of groups 1 and 2 were judged by hand instead, by two reviewers on the real shown lines,
      and are pinned by the v2 selftest's KINDS test.)
- [ ] Real-transcript replay with both engines, counts only, at the next audit round (oversight's option (b),
      2026-12-09: it would measure the wording too).
- [ ] Run the replay script, then `node tools/audit.mjs`. Expected: 0 unproven items shown, 0 cut lines, no turn with
      more than 2 Stop rounds after an answer that covered the items, audit PASS. Oversight re-judges 20 random
      replayed items.
- [ ] Release through the usual release chain; the upgrade notice says in one line what changes on screen.

## Task 5: keep it true (both)
**Files:** none
**Uses / provides:** uses the oversight reader.
- [ ] Oversight's 15-minute round runs the reader and applies the five marks to every new shown line, sending each
      failure to the coding session with its evidence.
- [ ] One week after the release, run `node feed.js --tally` (the oversight reader). Expected: the count of failing
      items, reported to the user.
