---
status: open
---
# Plan: GUI checks prove that every control works and that a new user can find their way

**Goal:** the gui pack proves three things about a screen: it looks right, every control on it works, and a first-time
user can do the main tasks without help.

**Approach:** keep what works (the screenshot review loop and the visual checklist), and add three missing pieces
to the screenshot tool and the gui runbook:
- a crawl of every control;
- assertions in saved flows;
- a fresh-eyes task test.

Add an automated accessibility scan and a before/after picture comparison. Make native desktop windows drivable, not
only viewable.

**Spec (user, 2026-11-12):** the engine must have the tools, runbooks and checks to test GUI apps, so that they look
great, are intuitive, and everything in them works as expected.

**Confidence:** 7/10. Main risk: crawling every control can trigger destructive actions (delete, send, pay), so the
crawl must stay in a safe mode and never click those.

**How to resume:** run `node skills/plan/scripts/plan-tasks.mjs next docs/plans/2026-11-12-gui-testing-gaps.md`, or find
the first unticked box.

## Context
What the gui pack has today (packs/gui/files):
- `tools/screenshot.mjs`: screenshots at phone and desktop sizes in light and dark mode, through bundled Chromium only.
  It warns on sideways scroll, console errors, broken images and blank pages. It drives steps (click, type, wait, eval,
  shot) and reruns saved flows. Native windows: screenshot only, on Windows.
- `docs/checks/visual-review.md`: a good checklist for breakage, clarity, craft and data.
- `docs/playbooks/gui.md` and the `gui-review-loop` skill: the loop runs until a round finds nothing.
- Hooks: the screenshots are fresh and looked at, the verdict line, warnings, saved flows rerun.

The gaps:
1. **"Everything works" is not checked.** Only "the main flow" is driven, and whether it works is a judgment item. No
   step lists every button, link, menu and input and confirms each one does something without an error.
2. **Flows can't fail on a wrong result.** `eval` prints a value, but nothing compares it with an expected one. A flow
   fails only on a missing element or a console error.
3. **"Intuitive" is judged by the agent that built the screen.** No one tries the tasks fresh.
4. **Accessibility is eyeballed.** Contrast, labels and keyboard order have no automated scan.
5. **Untouched screens can change unseen.** No comparison with the last approved pictures.
6. **Native desktop apps can be photographed but not driven.**

## Constraints for every task
- Destructive controls (delete, remove, send, pay, buy, sign out, submit to outside services) are never clicked by the
  crawl; they are listed and skipped.
- Bundled Chromium only; never the installed browser (the existing browser guard).
- New dependencies are vetted (rule: install-vetted) and widely used, with licenses that allow commercial use.
- Nothing new interrupts the agent during work; results reach the end check (the user's show-only-proven rule).

## Checks for this project
- `node tools/hooks/v2/selftest.mjs` (ALL PASS) and `node tools/audit.mjs` (PASS).

## Watch for
- Apps that need a login or a running server: the crawl uses the app's own launch command (`--launch`), the same way
  flows do today.

## Task 1: crawl every control (safe mode)
**Files:** packs/gui/files/tools/screenshot.mjs, its tests
**Uses / provides:** provides the control report to Task 6.
- [x] (2026-12-08: tools/gui-crawl.mjs + screenshot.mjs --crawl, exit 5 on a dead, erroring or blanking control.
      Assumed: crawl at the first size and theme only, from a fresh load per control, at most 200 controls - one pass
      proves each control works; cost if wrong: a control broken only on phone is missed) `--crawl`: on each page, list every visible button, link, menu item, tab, checkbox and input. Exercise each safe
      one (click, toggle, type a sample value) and record what happened: navigation, a DOM change, a network request, or
      nothing. Flag dead controls (nothing happens), errors, and controls that land on a broken or blank state.
- [x] (2026-12-08: the judging is tested in v2 (working, dead, erroring, destructive, plus navigating, requesting,
      blanking, input); the in-page listing and clicking parse but are owed a browser run, blocked like Task 2's)
      Run `node tools/hooks/v2/selftest.mjs` with a fixture page that has one working, one dead, one erroring and one
      destructive control. Expected: the report flags the dead and erroring ones, skips the destructive one, and passes
      the working one.

## Task 2: flows that assert
**Files:** packs/gui/files/tools/screenshot.mjs, packs/gui/files/docs/playbooks/gui.md
**Uses / provides:** none.
- [x] (e63c747, 2026-12-08: tools/gui-expect.mjs, loaded on first use; exit 4 on a mismatch) Add an `expect` step: a selector with its expected text, count, value or visibility, or an `eval` with an expected
      value. A mismatch fails the flow with "expected X, got Y".
- [x] (e63c747: ALL PASS 504; judged against a stand-in page, as this machine has no bundled Chromium. Not yet run
      in a real browser. 2026-12-08: the bundled Chromium is on this machine, but it cannot start: AppArmor blocks the
      user namespaces its sandbox needs (the tool says BLOCKED-ON-OWNER). The fix allows only that Chromium and changes
      the system, and --no-sandbox is the owner's open decision, so the run waits on the owner. Ready to run:
      a flow with a wrong expectation must exit 4 naming it, the corrected one exit 0) Run `node tools/hooks/v2/selftest.mjs` with a fixture flow whose expectation is wrong. Expected: the flow fails with
      the mismatch named; with it corrected, it passes.

## Task 3: a fresh-eyes task test for "intuitive"
**Files:** packs/gui/files/skills/gui-review-loop/SKILL.md, packs/gui/files/docs/checks/visual-review.md
**Uses / provides:** none.
- [x] (2026-12-08: gui-review-loop step 6, the gui runbook's step and a "Fresh eyes:" Done-when line for answers
      that name a new screen, page, view or redesign, and a visual-review item) For a new screen or a redesign: a separate helper gets only the user's goal and the running page (no code, no
      explanation). It tries the 3 main tasks from the brief, and reports each task's steps, where it hesitated and
      what it misread. Each confusion point is fixed or explained.
- [x] (2026-12-08: ALL PASS 505, audit PASS) Run `node tools/hooks/v2/selftest.mjs`. Expected: the skill's steps and its Done-when line pass the audit's runbook
      checks; ALL PASS.

## Task 4: automated accessibility scan
**Files:** packs/gui/files/tools/screenshot.mjs
**Uses / provides:** none.
- [x] (2026-12-08: built in, tools/gui-a11y.mjs, on by default at the first size in each theme; --no-a11y skips it.
      Assumed: built in rather than axe-core - no dependency to download and vet for the common measurable failures;
      cost if wrong: rarer rules (ARIA misuse, focus order) are not scanned, and axe-core can still be vetted later)
      Vet a widely used scanner (for example axe-core) and run it in the page on each shot. Contrast, missing labels and
      alt text, and keyboard-trap failures become WARN lines. If vetting fails, write a small built-in contrast and label
      check instead.
- [x] (2026-12-08: the judging is tested (a 2.3:1 label and an unlabeled input reported, large text at 3.8:1 and
      body text passed); the in-page part parses and is owed a browser run, blocked like Tasks 1 and 2) Run `node tools/hooks/v2/selftest.mjs` with a fixture page that has a low-contrast label and an unlabeled input.
      Expected: both are reported.

## Task 5: before-and-after picture comparison
**Files:** packs/gui/files/tools/screenshot.mjs
**Uses / provides:** none.
- [x] (2026-12-08: tools/gui-compare.mjs, a dependency-free PNG reader matching PIL exactly on 4 real screenshots;
      the first shot is the baseline, --approve updates it, --pages names the touched pages. Assumed: without --pages
      a change is only noted, not warned - nothing says which pages were touched; cost if wrong: an accidental change
      is a plain line, not a WARN) Keep the last approved shot per page and size in `.cache/gui-review/approved/`. Compare each new shot with it,
      and report pages that changed although this turn didn't touch them.
- [x] (2026-12-08: generated PNGs: a shifted untouched page warned, a touched one not, an unchanged one quiet; the
      wiring in screenshot.mjs is owed a browser run) Run `node tools/hooks/v2/selftest.mjs` with a fixture where an untouched page shifts. Expected: it's reported; an
      unchanged page isn't.

## Task 6: native windows and the end check
**Files:** packs/gui/files/tools/screenshot.mjs, packs/gui/files/docs/playbooks/gui.md, the gui checks
**Uses / provides:** uses Tasks 1-5.
- [ ] Native Windows apps: drive them through Windows UI Automation (list controls, invoke the safe ones), with the
      same report as the crawl. Electron and web views use the existing browser path.
- [x] (2026-12-08: REQ gui-driven in the shared guiRound; with the browser blocked on the owner, the honest "not
      verified" line meets it, the same line the blocked-screenshot check asks for, so no second ask. Sweep, read-only,
      the other projects' real GUI turns on this machine: before, this item held 0 (judgment only); after, 2 of 4 are
      met by a passing driven run, and the other 2 were blocked turns the blocked-screenshot check already asks for
      that line, so 0 new holds) Replace the gui runbook's judgment-only item ("the main flow works") with evidence: on a changed screen, a crawl
      or an asserting flow ran in this turn and passed. Nothing is shown to the user unless it really failed.
- [ ] Run `node tools/hooks/v2/selftest.mjs`, then `node tools/audit.mjs`. Expected: ALL PASS and audit PASS. Then use
      it on one real project's GUI and report what it found.

## Task 7: an app opened for the user outlives the agent's call (oversight, 2026-11-12)
On Windows a process started from the tool's shell belongs to that call's process tree and can die with it: a
project's local helper server, started for the user, stopped answering partway through a later run.
**Files:** packs/app runbooks, packs/gui/files/docs/playbooks/gui.md, the step that opens an app for the user
- [x] (2026-12-08: tools/open-app.mjs in the gui pack; the gui runbook's answer step and the app feature runbook's
      last step say to use it. Assumed: the tool lives in the gui pack (the app pack has no tools folder; the app
      runbook says how to do it without it); cost if wrong: an app-only project starts it by hand) The app and gui runbooks, and the step that opens an app for the user, launch it detached: through Explorer
      (`Start-Process explorer.exe -ArgumentList '"<launcher>.cmd"'`) or a start fully outside the tool's job, never as
      a child of the agent's shell. Servers that tests start and stop themselves keep their current start.
- [x] (2026-12-08: v2 test, POSIX: the server answers after open-app.mjs has exited. Not proven: the Windows path
      through Explorer (no Windows here), and on Linux a non-detached child would also survive, so the test cannot
      tell the two apart; the Windows run is owed) Test: a server launched this way still answers after the call that started it has ended.
- [x] (2026-12-08: "ui" as a whole word in the gui runbook's trigger_regex (triggers of 2 letters are dropped);
      tested against build, guide, quick and quiet; 1 of 155 typed messages on this machine has it, about screen
      files; the runbook names frontend-design sections B, E and F) From a project's own copy of the gui runbook (2026-11-12): add the trigger "ui" (route-test it does not
      over-match) and point to the frontend-design skill's feedback, accessibility and spec sections for those asks.
- [x] (2026-12-08: keyEvents in tools/gui-expect.mjs, a press step in screenshot.mjs; the events are tested; the
      focus-after-two-Tabs run is owed a browser, blocked like Tasks 1 to 5) A key-press step in tools/screenshot.mjs (from a project's own addition, 2026-11-15): {"press": "<key>", "shift":
      bool, "times": n, "gap": ms} for Tab, Escape, arrows, Home/End, PageUp/PageDown, sent as real key events, so
      keyboard flows can be tested. Test: a fixture page whose focus moves on Tab reports the focused element after
      two presses.
