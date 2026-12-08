---
status: open
---
# Plan: the user sees only what matters from the engine

**Goal:** what the engine shows the user is only real and useful: the upset acknowledgement every time, no old notes, at
most one hold per answer with only proven items, and no venting turned into tasks.

**Approach:** fix each cause at its source in the v2 engine, prove each with a test built from the real hour of
2026-11-13 (session 76462ec3, 10:49 to 11:10), then replay that hour and release.

**Spec (user, 2026-11-13):** the user must be bothered as little as possible; the "acknowledged" line must show; what
the engine shows must be meaningful, not clutter.

**Confidence:** 7/10. Main risk: one hold round at most could hide a real miss, so the rounds that stay are the ones
for safety and for real work not done.

**How to resume:** run `node skills/plan/scripts/plan-tasks.mjs next docs/plans/2026-11-13-quiet-screen.md`, or find
the first unticked box.

## Context
What the user saw in that hour, and why:
- **No "acknowledged" line.** Issue lines were written with the Edit tool. The last releases changed the rule for
  which writes count as this session's own, and nothing showed.
- **Old notes shown again and again.** `.cache/turn-notes.md` never empties. Each Edit makes Claude Code show a diff
  full of earlier Issue lines, 3 times in an hour.
- **3 holds per answer** (8, 5, then 2 items; 2, 5, then 3), each forcing a new answer fragment. Most items were
  false: another session's repeat problem, another session's open plans, a status or changelog ask on a turn that
  changed no starter file.
- **Venting split into tasks:** "IM A BUSY GUY." and similar sentences became work-log items.
- **What works:** the short progress lines, and Claude Code's own safety blocks.

## Constraints for every task
- The user's rules: show only what's proven; fix at the source; bother the user as little as possible.
- No new interruption during work.
- Each fix has a test from the real hour that fails without it.

## Checks for this project
- `node tools/hooks/v2/selftest.mjs` (ALL PASS) and `node tools/audit.mjs` (PASS).

## Watch for
- Safety guards and the acknowledgement stay immediate; this plan never quiets them.

## Task 1: the acknowledgement always shows (release first, on its own)
**Files:** tools/hooks/v2/lines.mjs, tools/hooks/v2/lib.mjs
**Uses / provides:** none.
- [x] An Issue line written by Edit, Write, a shell append or the note command shows "🚨 acknowledged" at that tool
      call, once. Root cause: the own-line check looked for the text in the call's JSON, where a quote is escaped, so
      any Issue line quoting something showed nothing in every form (the fix is in tools/hooks/hooks-main.mjs). The
      note command comes with Task 2.
- [x] Run `node tools/hooks/v2/selftest.mjs`. Expected: one test per write form, failing on the old code; ALL PASS.
      (412/412; the forms test fails on the old code with Edit, Write and Bash all false)
      Sweep: every real Issue line in the notes of 14 project folders (106 lines, 318 write-form checks): the old
      comparison missed 3, the new one 0. The misses are lines whose first 40 characters hold a quote.

## Task 2: notes never shown again
**Files:** tools/hooks/hooks.mjs (a `note` command), the rules text, skills/learn-from-upset/SKILL.md
**Uses / provides:** none.
- [x] `node tools/hooks/hooks.mjs note "<line>"` appends quietly, with one short output line. The rules and
      learn-from-upset point to it. (c054a7a; selftest: appends, says "noted", usage without a line; 459/459)
- [x] Notes rotate per turn into an archive, so the live file holds only this turn's lines (v2/start.mjs rotateNotes,
      at a new turn: earlier lines to .cache/turn-notes-archive.md under a dated heading, kept to 512 KB; skipped while
      a peer session's turn is open). The repeat check keeps its own record (state/issues.json), so nothing that reads
      earlier turns loses them. Test: 3 turns, then the live file holds only turn 3 and the archive turns 1 and 2;
      with a peer turn open nothing moves (failed on the old code; 416/416).
- [x] Run `node tools/hooks/v2/selftest.mjs`. Expected: after 3 turns the live notes file holds only the last turn's
      lines, and acknowledgement and fix checks still read the archive; ALL PASS. (2026-11-24: ALL PASS 459/459, the
      rotation case among them)

## Task 3: one hold round, only proven items
**Files:** tools/hooks/v2/end.mjs
**Uses / provides:** uses the evidence record.
- [x] Rounds 2 and 3 are only for a safety item or for real work not done. (Decided 2026-11-24 after two independent
      reviews and the sweep: items are marked by source (H(...) in end.mjs: security, health, claims, tests, declared
      checks, open asks, failed self-runs, watchers, a lost, empty or mismatched answer, the upset acknowledgement).
      Round 2 still holds round 1's items, since 9 field lessons need it (a re-sent answer still missing what round 1
      asked, an owed lesson); round 3 holds only the marked ones. Test: a runbook item alone holds rounds 1-2, not 3;
      an unbacked claim holds round 3; v2 selftest 460/460, v2-sweep PASS.)
- [x] A repeat-problem or open-plan item holds only the session that owns it. Sending the problem to the owning
      session counts as handled. (Open plans: planOpenGaps holds only the session whose calls touched the plan, from
      2026-11-12. Repeats: a turn that sent the problem on (SendMessage, starter.mjs feedback) is handled. Repeats stay
      shared across sessions on purpose: the same complaint in a new session is still a repeat. Test; 460/460)
- [x] Status and changelog asks only when this turn changed a starter or project file of that kind. (a581589: a
      runbook's record item is met on a turn that changed no project file; the standalone changelog check already
      skipped records and other folders. Test: other-folder edit meets it, a src/ edit does not; 460/460)
- [x] (the "open the runbook" part: a runbook named as followed whose checkable items are all met by evidence is not
      sent back to be opened, and meets "no runbook was opened"; a runbook read in parts (sed, awk, head, tail) counts
      as opened, a grep does not. Tests failed on the old code; 419/419. The verify list for judgment items is kept.)
- [x] (closed 2026-12-08: a record of a finished replay, nothing left to do in it; the round-2/3 gap it names is covered
      by the 2026-12-08 replay note in Task 5) (2026-11-24 Linux replay, read-only, of all 5 projects' transcripts (31 typed requests), shipped b359dfd against
      the candidate (app-port 8fad7d9), round 1 only, as v2-replay.mjs judges: 10 holds each, identical item lists. By
      kind: screenshots after a screen change 3 and "no gui pack" 3 (real), security review 2 (real), "make it plain" 4
      (replay only: the real Stop drops format items), health-check placeholders (the replay does not run it). The
      candidate's changes are to rounds 2-3, scheduled prompts, adopted apps and guards, none of which these turns
      reached; a round-2/3 replay needs the replay to model rounds. Counts only, no transcript text)
- [x] (closed 2026-12-08, kept as is: an item's "judgment:" part is what no hook can check, so a met hook part does not
      settle it; the verify list shows such items once per turn by design, with its own test ("items no script can
      check are listed once"); the 2026-12-08 replay shows them as 2 of 7 first-round holds over 36 requests, not
      repeated. No change, so no reviews needed.) (2026-11-24 note: the real hour's transcripts did not come over from Windows (~/.oldwin-import holds memory only),
      so this and the two replay boxes are rebuilt from their text. Found: plan.md items 2, 3 and 5 carry a "judgment:"
      part, so they always land in the once-per-turn verify list, a deliberate feature with its own test ("items no
      script can check are listed once"). Next: decide whether an item whose hook part is met still needs its judgment
      part verified; two independent reviews before changing it)
      When every "Done when" item of the routed runbook is met by evidence (a hook, a run, a file), "open the runbook"
      and "check the items are really done" don't hold: reading the file is a means, not an outcome. Test: the plan turn
      of the real hour (plan saved, `plan-tasks.mjs check` passed, plan linked) ends with no hold.
- [x] (done earlier, ticked 2026-11-24: while helpers or background runs are live, end.mjs asks nothing but a false
      push/commit claim, and keeps the full steps on record for the next Stop; old-suite scenarios "waiting end" (block:
      false with a live helper and a changed file) and "helpers still running" pass)
      Work that running background helpers own is waiting, not missing: no hold for their unfinished output (claims
      they haven't returned, a file still being written); it is judged on the turn that merges their results. Test: a
      turn with live background agents and partial files ends with no hold (a project, 2026-11-13: 3 rounds of 6, 5
      and 5 items while 8 helpers ran).
- [x] (done 2026-11-24, 26c6ed6. Root cause: "make a rule to always ..." matched no rule trigger in any layout, so the
      request got no route and nothing was asked; now "make/add/create/set a rule" route to the project runbook with the
      RULE REQUEST note (checked in an adopted app with light and records off). A turn that did work but nothing for the
      rule gets one line asking for it and its enforcement in the project's own way. A turn that changed nothing is still
      never held, by the engine's model: there the reminder is the fix. Tests; 463/463, audit PASS. "add a rule" was
      taken out (3ec37ac) when a plain trigger phrase let "Add a line ... (rules of thumb)" route, and came back in
      c259a29 as a trigger_regex that takes it only as the request's own instruction; tests for both)
      In an adopted app, light mode and records off drop only the record asks (CHANGELOG, STATUS, DECISIONS), never
      rule enforcement: a rule request still needs one held line asking for an enforcement in the app's own way (a test
      in its suite, a check in its own scripts or hooks, or a Done when line in its own process file), never in
      .anzuelo (2026-11-15: a "make a rule to always" request got only a paragraph, no check, and nothing asked). Test:
      an adopted copy with light:true and records:false, plus a rule request, gets one held line asking for the
      enforcement.
- [x] (done 2026-11-24: verbatimGaps leaves out CLAUDE/AGENTS/GEMINI(.local).md in the .anzuelo layout; test in an app
      whose .anzuelo/engine links to the engine: its CLAUDE.md not flagged, its docs still are; fails on the old code)
      In an adopted app, the no-verbatim check never reads the app's own rules files: rule 14 is for text the starter
      shares, and an app may quote its user, dated, on purpose (2026-11-15: a false hold on the app's own CLAUDE.md).
      Test: an adopted copy whose CLAUDE.md gains a quoted line gets no hold.
- [x] A real adopted-app hold of 3 items, all already met (2026-11-15), replays to no items: (1) in package.json only
      new or changed dependencies (dependencies, devDependencies, peer, optional) count as an addition for the
      worth-it check, never the version, scripts or metadata; (2) a review agent whose brief or report covers security
      meets the security item, not only the security-review skill by name; (3) with no gui pack in an adopted app,
      adoption item 12 really turns the screen items off, and screenshots the app's own scripts take count as
      evidence. Test: the replay of that hold gets no items.
      (2026-12-08: still open, none of the three is built (no commit or test found). Test-checkable coding: goes to the
      local AI under the owner's standing choice once the outward-guard fix (94f54c7) is released, since this
      session's engine still holds the hand-off.)
      (2026-12-08, done here as oversight asked for held hand-offs: (1) 52c8d95, worth.mjs, v2 test "in package.json
      only a new dependency is an addition"; (2) 49ba0f8, v2 lib.mjs securityGaps, v2 test "a review agent whose brief or
      report covers security meets the item". Both tests failed on the old code. (3) open: "adoption item 12" does not
      resolve; SETUP-PROMPT.md's item 12 is where the engine sits, not screens, and the original hold's text is not on
      this machine. Needs the hold (or which setting the project used to turn screen checks off) before it can be built.)
      (3) done 2026-12-08. Assumed: it meant the gui-pack item stays quiet when the project turned it off (a suspended
      check) or waived it - oversight searched every transcript on this machine and found no record of the hold - cost
      if wrong: a different screen setting stays unbuilt until the hold turns up. The pinning test found the waiver the
      item's own message offers was ignored on the newer engine; fixed in v2 lib.mjs screenGaps, v2 test "screens
      changed with no gui pack ask for it, but not when the project turned the check off or waived it".
- [x] (done 2026-11-24: route() and the rule note skip quoted text ("> " lines, quotations), and a prompt a schedule of
      the session fires is never a rule request (d9cac50 and this commit); test: quoted "always" gets no rule note, a
      plain "from now on always" does, the scheduled round none; fails on the old start.mjs. The scheduled check stands
      for "identical to one seen earlier": a typed repeat is the user saying it again)
      Rule detection at the prompt skips quoted text and a prompt identical to one seen earlier in the session (a
      scheduled repeat): a repeating scheduled round that quoted the user's past "make sure" and "always" got the
      rule-request reminder and the full checklist (2026-11-15). Test: the same prompt with quoted rule words, sent
      twice, gets no rule request either time; a fresh "from now on, always X" is flagged.
- [x] (done 2026-11-24: shell.mjs actionText = runText (quoted text and heredocs out; bash -c, pwsh -Command, cmd /c, eval
      kept) plus what an inline script hands to exec/spawn/system/Start-Process; git-safety (destructive, hook skips) and
      gitPush (so outward pushes too) read it; forbidden commands read cmdHead (heredoc text out, quoted arguments kept,
      as a project's pattern may name them); the browser guard keeps its own heredoc and read-only filters, since a
      quoted "chrome.exe" is a launch. Test: JSON value and heredoc pass, real/bash -c/execSync refuse; fails on the old
      code; v2 469/469, old-suite guard tags 36/36)
      One shared "action or data" helper for every command-text guard (git-safety, browser, outward actions, forbidden
      commands): a match counts only at a shell command position, inside bash/sh/cmd/pwsh -c arguments, or inside an
      inline script where the text is passed to exec/spawn/system/Start-Process; heredoc text written to a file, a
      quoted data value and a search pattern are data (2026-11-15: three false refusals of one family). Test: a probe
      holding a force-push string as a JSON value passes; a real force-push, one inside bash -c, and one passed to
      execSync still refuse; the browser cases replayed through the same helper.
- [x] (done 2026-11-24: in end.mjs's work-log step, an answer that ends asking (decide.mjs endsAsking, which already
      passes outward, install, money, security and delete questions) about a user ask of this turn or still open, sharing
      2+ key words with it, holds once, naming the ask and its time; a named project rule does not excuse it. Test: own
      ask held, push and never-asked pass; fails on the old code; 467/467. Built without the shared helper below)
      A closing yes/no question about doing something the user already asked for (an open work-log item from the user's
      own words with shared key terms) holds once. It holds even when the answer names a project rule that conflicts,
      as long as the user's own work-log item asks for that very thing (the user overruled the earlier exemption,
      2026-11-15): "the user asked for this (<item, time>): adjust the rule with its safety limits written in, and
      build it". It still passes for an ambiguous ask, and for a step that is outward, irreversible or deletes data.
      Test: a plain "should I build X?" after the user asked for X holds; the real pair (the user's subscription ask,
      the 14:23 question naming the rule) holds; a push question passes; a question about something never asked
      passes. After the helper above.
- [x] (done 2026-11-24, d434cd3: folders the answer names and the starter's pack sources are searched before "does not
      exist"; the roots of sessions that messaged are not known by path, so they are not searched. Test: a path under a
      named other project passes, one that exists nowhere is still named; 464/464)
      A path the answer names is checked against the project roots named in the same sentence or paragraph, the roots of
      sessions that messaged this turn, and the starter's pack sources, before "does not exist" (2026-11-15: an answer
      about another project's tools/screenshot.mjs was held, though the file exists there). Test: that answer passes; a
      made-up path still flags.
- [x] (done 2026-11-24: wakeups.mjs watcherLeft clears a watcher when the answer says it waits on it and names a key
      word of what it watches; scenario fails on the old code; watcher-left 18/18, v2 460/460)
      An armed watcher the answer says it is waiting on is waiting, not missing: no "a watcher you started is still
      armed" hold when the answer names what it waits for (a session held 3 rounds while legitimately waiting on a
      one-minute startup check, 2026-11-15). Test: a turn that arms a watcher and says it waits on it ends with no
      hold; one that arms it and says nothing still gets the line.
- [x] (built 2026-11-29, dfdc772: tools/hooks/tally.mjs; checks are known by the first 48 characters of their line rather than a tag (the saved round-1 items are 60-character keys); resting checks are named in the reminder; the release replay does not print the tally yet, and the outcome recording in end.mjs is covered by the unit test, not end to end. v2 case fails on the old code; 482/482, old suite 1744/1744, trial 169/169) (design 2026-11-24) Steps:
      1. Record: each hold already lands in state/stop-holds.jsonl. Add per item its check tag (stepTags) and, on the
         turn's next Stop, an outcome: "real" when the turn changed a file or ran a command the item names, or the item
         is gone because its evidence now exists; "false" when it was met by evidence present before the hold, waived
         with a reason (the kept() filter), or cleared by "doesn't fit"/"Not a repeat"/"Rule: none".
      2. Tally per tag over its last 20 outcomes, in state/check-tally.json (counts only, no text).
      3. A tag with 15+ false of its last 20 stops holding: its line moves to the start-of-turn reminder (one line), and
         `hooks.mjs why` names it. Safety tags (the H(...) sources in end.mjs and every IN_WORK_GUARDS tag) never move.
      4. The release replay (tools/starter/v2-replay.mjs) prints each tag's real/false tally, so a demoted check is
         fixed at the source, then promoted back.
      Tests: a fake log with 16 false and 4 real outcomes for one tag demotes it; a safety tag with the same tally does
      not; a demoted tag's line shows in the reminder. Risk: "real" is inferred from what the turn did next, which can
      misread a coincidental edit; the 20-stop window and the safety exclusion bound that.
      The agent isn't hounded for false alarms: each check keeps a running count of its holds that turned out real (the
      agent changed work because of them) and false (met already, waived with a reason, or the answer showed it didn't
      apply). A check whose holds are mostly false over its last 20 stops holding: it moves to the start-of-turn
      reminder, and the release replay reports it to be fixed. Safety guards are never demoted.
- [x] (the list part: the first hold records its items in the turn state, firstItems; a later round of the request
      keeps only those still unmet. Test: round 2's reply sets off a new item, which is not listed; failed on the old
      code; 417/417.)
- [x] (done 2026-11-24: the list is cut to round 1's items (firstItems, earlier); opened() now counts a runbook's skill
      printed by a shell read (sed, cat), test fails on the old code; a plan written this turn counts from the turn's own
      write calls, committed or not (the repeat "planned" case). 466/466)
      A hold's list never grows between the rounds of one turn: round N lists only round 1's items still unmet. Opening
      a file by any read counts as opening it (a shell print or `sed` of the skill, not only the Read tool). A plan
      written and committed this turn meets the "upset again: plan and sweep" item. Seen 2026-11-13 19:05 on an upset
      turn: 5, then 4, then 10 items, after the Issue, Scope and Root cause lines, the skill read and a committed plan.
      Test from that turn: at most one hold, and it never grows.
- [x] (done: a phrase of 12+ characters from anywhere in the item, or most of the given words; several matches are
      named and none closed; done also closes a waiting item. Test failed on the old code; 420/420.)
- [x] (done: quoted passages and disclaiming sentences are left out before the never-again and enforced-claim
      patterns run; test from the reported pair failed on the old code; 421/421.)
- [x] (done: see the "(done: quoted passages and disclaiming sentences ...)" line under the list-never-grows box; 421/421)
      A claim inside quotes, or in a sentence that disclaims it (not verified, haven't run, X's report, per X), is no
      claim; on a round after the hold, an answer that names the source or says it is unverified meets the item. Seen
      2026-11-14 20:53: "another session reported a check now enforces it" held, then the correction quoting the phrase
      and saying it was not run held again. Test from that pair.
- [x] (done: see the "(done: a phrase of 12+ characters from anywhere in the item ...)" line under the list-never-grows
      box; 420/420)
      `hooks.mjs log done|wait "<words>"` finds the item by words from anywhere in it (a phrase from its middle, or
      most of the given words in order), not only its opening words; when several items match, it names them instead of
      picking one. Seen 2026-11-14: a long ask could be closed only by its first words, so an answered ask held the turn
      after two tries. Test: a long item closed by a phrase from its middle; an ambiguous phrase lists the candidates.
- [x] (done: tools/hooks/state/stop-holds.jsonl, one line per hold with its time, session and whole reason, the newest
      500 once it passes 2 MB; test failed on the old code; 422/422.)
- [x] (shell-hygiene, a field report: an inline script that only reads a code file goes through; the write test read the
      opening quote of a path starting with "w" as a write mode. Now the mode must be open()'s second argument, and
      write_text, write_bytes, createWriteStream, shutil and os moves and removes count as writes. Tests from the two
      real refusals failed on the old code.)
- [x] (done: requirement kind releaseProven, met when tools/hooks/engine-proof.json names a commit and the turn's
      engine files equal it byte for byte (one git diff, only when the self-test ask applies); the self-test ask accepts
      it beside a passing run. Test on a throwaway repository: proof and same files met; an edit after it, or no proof,
      not; failed on the old code.)
- [x] (and the 21-item hold: follow-on items ("Then, once <file> is written") go under "Also noted, not held"; a
      runbook a later message routed brings its steps only when the turn touched its kind, else one line asks to do it
      or say why not, and only on a work turn. Tests failed on the old code; v2-sweep has no regressions, 1664 passed.)
- [x] (done earlier, ticked 2026-11-24: v2 selftest "a release proof naming a commit whose engine files are the turn's,
      byte for byte, is their test run")
      A release proof written this turn (tools/hooks/engine-proof.json naming the tested commit, or the chain's result
      files) counts as test evidence for that commit's files: after a release whose two chains passed every test, the
      end check held twice for tests not run, since the chain runs them in a frozen copy (2026-11-15). Test: a turn that
      only commits a proof for a passed chain gets no "tests" item.
- [x] (done earlier, ticked 2026-11-24: end.mjs touchedKind holds a routed runbook only when the turn touched its kind,
      follow-on items for unwritten outputs are noted not held, at most 5 items a hold; v2 selftest cases from that hold
      of 21 ("a hold asks for at most 5 items ...") pass)
      A long turn's hold lists only what applies to the work done (a real hold of 21 items, 2026-11-14 21:51): a
      runbook routed by some message of the turn holds only when the turn changed a file or ran a command of its kind;
      an item conditional on an output ("once outputs/x is written") is left out while that output was never written;
      at most 5 items per hold, safety and unfinished work first, the rest in the details file. Test: replay that hold;
      it drops to the few real items (the fresh review, the visual-review line, the audit failure, the security check).
- [x] (done earlier, ticked 2026-11-24: hooks-main v2StopForm appends each hold, with time, session and the whole reason,
      to state/stop-holds.jsonl (newest 500); v2 selftest "every hold's full list is kept in state/stop-holds.jsonl")
      Each hold's full item list is kept in a per-session history (not only the newest stop-details file), so a
      replay reads every item. The review of 149 real holds could read only the first two of each
      (tools/starter/reviews/2026-11-14-real-holds.md).
- [x] (done for `why`: it prints the saved list without the work-log items closed since, and says when the list was
      saved and how many were left out (worklog stillOpen; test failed on the old code; 423/423). The Stop itself always
      read the log as it is.)
- [x] (done: `why` passes the saved list through worklog.mjs stillOpen, which drops items closed since; selftest
      "why leaves out the work-log items closed since the list was saved". Ticked 2026-11-24)
      What is open is read from the work log as it is now, never a saved list: `hooks.mjs why` printed the list saved
      at the last Stop, so items just closed with `log done` still showed as open (2026-11-14). `why` recomputes from
      the current log, or says the time of the list it shows. Test: close 3 items, then Stop and `why`; neither lists
      them.
- [x] Run `node tools/hooks/v2/selftest.mjs`. Expected: the two answers from the real hour pass with at most one hold
      each; ALL PASS. (closed 2026-12-08: the real hour's transcripts are gone; replaced by the Linux bad hour's replay
      in Task 5 (7 first-round holds over 36 requests, at most one per answer); v2 492/492.)

## Task 3b: a bulk close after a hold is confirmed, not taken on trust
**Files:** tools/hooks/v2/worklog.mjs, tools/hooks/v2/end.mjs; test in tools/hooks/v2/selftest.mjs
Seen in a project (2026-11-13): after a hold listing many open items, the agent closed them all at once with
`log done`, among them an upset ask only partly done (its own count left many items without the result asked).
`log done` takes any item with no evidence, so a mass close looks the same as real completion. No new interruption.
- [x] When one turn closes 3 or more items right after a hold, the end check lists them once, asking the answer to
      give each as done (with what proves it), partly done (what is left) or declined (why). (2026-11-24: `log done`
      marks byHand; worklog bulkCheck, called on the Stop after a hold, lists those the answer does not name)
- [x] An upset ask closed that way with no line in the answer stays open, marked partly done. (reopened, partly: true)
- [x] (test with 4 items in a neutral subject, the upset ask left out: it reopens "partly"; all named, or 2 closed,
      pass; the function is new, so the test fails on the old code; 468/468)
      Test, from the real sequence in a neutral subject: a hold with 14 items, a bulk `log done`, an answer that
      leaves out the remaining gap of the upset ask. Expected: that ask stays open, "partly"; the others closed
      with their lines in the answer pass.

## Task 4: one message, one ask
**Files:** tools/hooks/v2/worklog.mjs
**Uses / provides:** none.
- [x] A user message is one item unless it lists separate instructions. Venting and complaints are not tracked
      sentence by sentence; the turn's work closes them. (done 2026-12-08: venting and description fold into one item;
      a list line or a sentence opening with an ask word ("also", "please", "fix", "and rename") starts another; a
      long item closes when an answer sentence names 3 of its key words. Test fails on the old code; v2 483/483. Sweep
      of every saved session: 136 messages, 207 items before, 152 after, none lost all its asks.)
      Assumed: the hybrid both independent reviews chose over plain folding (one "fixed" sentence would close a whole
      message and lose its second ask) and over today's split (one upset message, four items) - two reviews, 2026-12-08
      - cost if wrong: an ask written without an ask word beside another ask is folded into it and closes with it.
- [x] (done as: an "I'll ..." the turn went on to carry out with later tool calls, with no word putting it off (next,
      later, then, after that, once, when), is narration and not held; a deferred one still is. Test from the real
      turn: the two narrated lines are not held, "I'll add it to the changelog right after that" is; failed on the old
      code; 418/418.)
- [x] (done 2026-12-06 in the work log itself: each agent text carries the inputs of the tool calls that followed it in
      the turn; an "I'll ..." with tool calls after it, no word putting it off and every file it names touched is not
      logged, so the next prompt no longer lists it as open (this session listed "do it now" and "write its fix now").
      The narration test now also reads the saved log; failed on the old code; 482/482.)
      A promise is tracked only from what a turn hands on: its final answer ("next turn I'll ..."), never the agent's
      step-by-step narration between tool calls that the same turn then carries out. Seen 2026-11-14: two holds for
      "I'll strip the status letters ..." and "I'll put the comment at the end of the line", both done in the commit a
      few steps later. Test from that turn: two narrated "I'll" lines, then the commit, end with no hold; a final answer
      saying "I'll do X next turn" is tracked.
- [x] (done: a promise naming an item still open or waiting adds nothing; one with its own condition after the verb (as
      soon as, once, when, if, unless, until, after <an event>) waits; "right after that" stays open. Test: a waiting
      item, then "I'll do them as soon as it's pushed" and "I'll upgrade the three projects once the release is out",
      leave only a new promise open; failed on the old code with 3; 419/419.)
- [x] (done by the box above it: a promise naming an item still open or waiting adds nothing, tested with a waiting item
      and "I'll do them as soon as it's pushed".)
      A promise that restates an item already open or waiting attaches to it, never a new item: before adding one,
      match it against the open and waiting items (shared key words). Seen 2026-11-14: an item set to wait ("upgrade
      the projects after the next release"), then the answer said so ("as soon as it's pushed"), and the restatement
      held the turn as a new promise. Test: an item in wait, then an answer restating it: no new item, no hold.
- [x] (done 2026-12-06: peer messages, task notices and quotes were already left out; a resumed session's summary now is
      too, in tools/hooks/near.mjs userWords, so every check reading the user's words skips it. The agent's own text never
      reaches the count check. Test: a summary's "9 rounds" asks for nothing, a typed "5 questions" still does; failed on
      the old code; 482/482.)
      The "deliver exactly N" ask comes only from the user's own request. A number in a peer session's message, a
      resumed-session summary or the agent's own text ("why it allowed 4 rounds", "9 rounds" in a description) is no
      ask. Seen 2026-11-13: two holds for "4 rounds" and "9 rounds" that no one asked for.
- [x] Run `node tools/hooks/v2/selftest.mjs`. Expected: the real upset message makes 1 item, and a 3-instruction
      message makes 3; ALL PASS. (2026-12-08: the one-item test covers both; 485/485.)

## Task 4b: show value, not activity
**Files:** tools/hooks/v2/lines.mjs, tools/hooks/v2/end.mjs
**Uses / provides:** uses Task 3's evidence.
- [x] The routine "✅ checks passed (after N fix rounds) · 📖 …" line is gone. In its place, one line only when the engine
      changed the outcome this turn: "⚓ <brand> caught: <what, in plain words>" (a real miss the agent then fixed), or
      "🛡️ blocked: <unsafe action>". A turn where nothing was caught shows nothing.
      (done 2026-12-08 for the end line: a held-then-fixed turn shows "caught: <the first held item> (+N more)"; a clean
      pass shows nothing; 🌱 and 🧠 stay. Tests fail on the old code; v2 489/489; old suite prompt-visible and
      statusline under v2 fail the same 2 known tests as before. The guard's refusals already tell the agent as they
      happen, so "blocked" is left to the daily summary below.)
- [x] Once a day, at the first prompt of the day, one line sums up the day before: "⚓ <brand> yesterday: caught N
      misses, blocked M unsafe actions". Shown only when N + M > 0, and it can be turned off (status-lines).
      (done 2026-12-08: "⚓ <brand> 📊 yesterday: ...", hidden by the "daily" kind. The guard tallies each refusal and
      the end check each held-then-fixed turn in tools/hooks/state/v2-tally.jsonl, kept to yesterday and today. Test
      fails on the old code: the guard's record, the first prompt's line, none at the next, none when zero; v2 490/490.
      The end check's record of a caught turn got its test the same day (a turn held for a real miss, then passed:
      tallied once; a verify-list-only hold: not); it fails without the record line; v2 492/492.)
- [x] Run `node tools/hooks/v2/selftest.mjs`. Expected: a turn with a real catch shows one "caught" line naming it; a
      clean turn shows nothing; the daily line appears once and only with nonzero counts; ALL PASS.
- [x] After a compaction, the reminder brings back the one-line file-edit rule once with the summary (start.mjs). Oversight's
      replay, 2026-11-15: three refused shell edits in three minutes right after a compaction.
- [x] After a second shell-hygiene refusal in a session, the next prompt's reminder carries the same line once (the guard
      counts its refusals per session in its state; no new interruption during work). (done 2026-12-08: test fails on
      the old code; v2 486/486.) Replay: the post-compaction turns
      of that session get the line once, not on every prompt.

## Task 4c: lessons from a project session that went badly (2026-12-06)
**Files:** tools/hooks/hooks-main.mjs, tools/hooks/near.mjs, tools/hooks/v2/start.mjs, tools/hooks/v2/worklog.mjs
**Uses / provides:** none.
A project session took one improvement request, relayed from the owner by a coordinator session, and the owner was
upset five times in about forty minutes. The engine showed no "acknowledged" once, and "✅ checks passed" after each
answer the owner then rejected.
- [x] (done 2026-12-06, df32c57) "Acknowledged" never showed for an Issue line written with the engine's own note command
      (`hooks.mjs note`, which the rules tell agents to use): under v2 a line counted as this session's only when a
      call naming turn-notes wrote it. The note command now counts. The test fails on the old code under v2; old suite
      1745/1745. Reaches projects with the next release.
- [x] The owner's request relayed by another session in their own words got no runbook named, no "Done when" list and
      no end check: relayed text is rightly not the user's words for authority, but its quoted request is still the
      work to route. Decide (two independent reviews: routing is harmless; authority must stay with the user's own
      words) whether the reminder routes a relayed request's quoted text. Test: a relayed improvement request names
      the improvement runbook; nothing in it counts as the user's approval.
      (done 2026-12-08: quoted text still never routes; a request lead-in before a colon ("Request from the owner,
      relayed by ..., in their own words:") is peeled, never a done-report's label, so the sender's task sentence
      routes. Upset, rule, praise and approval stay off for relayed text. Test fails on the old code; v2 485/485; old
      suite relay-preview 18/18 under both engines. Sweep of every saved session: 121 relayed messages, only the one
      that failed routes differently.)
      Assumed: peel the lead-in, not route the quote - both independent reviews, 2026-12-08: a quote can be a test
      name or old behaviour, and the sender controls the framing - cost if wrong: a relayed request whose only ask is
      inside quotes still routes nothing.
- [x] "Still open" listed an ask from two weeks earlier, and a peer's exit notice, at every prompt of the session. An
      item from an earlier day that no turn has touched since is shown once a day at most, and a host or peer notice
      is never an item. Test: an item from 10 days ago shows at the first prompt of a day, not at the next.
      (done 2026-12-08: the reminder shows earlier days' items at the first prompt of each day that has one; the
      restart script's notices ("Resumed after a restart", "Restarted so ...") are never items, and logged ones drop
      out when read. Test fails on the old code; v2 484/484; the real prompt hook run twice showed the 10-day-old item
      once.)
- [x] (done 2026-12-08, oversight's report) A 12-day-old pause item, shown as "(03:17)", was read as minutes old and
      stopped a session's work. An earlier day's item now shows its date, one over 3 days old its age ("2026-11-26
      03:17, 12 days ago"). A pause or stop-all instruction is never an item (a state, not an ask; the reply and the
      conversation carry it), and one logged before drops out when read; "stop the cron job" and "wait for the build
      then deploy" stay tasks. Tests fail on the old code; v2 488/488. Sweep of every saved session: only the two pause
      messages lose their items.
      Assumed: never log a pause, rather than close it on later work or on "resume" - two independent reviews,
      2026-12-08: later work is not always a resume, and "resume" may never be said - cost if wrong: a live pause is
      not listed, so the agent relies on the conversation to keep it.
- [x] "✅ checks passed" read as approval of answers the owner then rejected. Task 4b already removes the routine line;
      until it ships, the line says what was checked ("process checks passed"), not that the work is right.
      (done 2026-12-08 for v2: the line reads "✅ process checks passed"; the status bar and the old suite's v2 test
      read both wordings. Test fails on the old code; v2 484/484; old suite prompt-visible and statusline groups fail
      the same 1 (old engine) and 2 (v2) tests before and after the change.)

## Task 5: replay and release
**Files:** the replay tool
**Uses / provides:** uses Tasks 1-4.
- [x] Replay the real hour. Expected: the acknowledgement shows each time, no old notes are shown, at most one hold per
      answer, and venting adds no extra items: a message gives at most 1 unless it lists separate asks (reworded
      2026-12-08 by oversight's decision: those messages carry real asks, and losing an ask costs more than one quiet
      item).
      (2026-12-08, partly: the Windows hour is gone, so the Linux bad hour stands in (a project session, 2026-12-06
      18:29-19:20, 5 upset messages). v2-replay.mjs, read-only, every session of that project since 12-06: 36 typed
      requests, 7 holds (0.19 per answer), round 1 only, so "at most one per answer" holds by the replay's design.
      Work log on that hour's 11 typed messages: 1 item each (they had made up to 3 each), as the reworded box asks. The
      acknowledgement and old-notes parts are covered by df32c57, a2b90a0 and 9ebf960 and their tests, not by this
      replay, which does not model them.)
- [ ] Run `node tools/audit.mjs`, then release through both chains and upgrade the projects. Expected: audit PASS and
      every chain step passing.
