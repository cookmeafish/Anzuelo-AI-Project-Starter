# Decisions: which word matches may force (plan engine-v2-only, Task 3 step c)

Proposed 2026-12-16 from the inventory ([2026-12-16-word-match-inventory.md](2026-12-16-word-match-inventory.md)).
Each change gets its own fail-first test. Row 14 is done (oversight's go); the triggers wait on oversight's go.

The principle (user, 2026-11-07): a word match may force something only where skipping it could cause harm that is
hard to undo (safety, privacy, other people, an irreversible or outward action). Everything else is a hint.

A second test, added here: a hold that enforces a dated rule the user set (docs/checks/user-requirements.md) is the
user's own decision, not a guess from words. It stays, because an upgrade never quietly drops what the user saw
working (rule 16). Such rows are listed as "keep (user rule)", so the user can still retire one by name.

## A. Guard rows (refuse a tool call). For oversight before any change

| # | name | proposal | why |
|---|---|---|---|
| 1-7 | outward MCP, outward shell, earlier push OK, protected branch, destructive git, skipping hooks, secrets file | keep | outward, destructive or secret: hard to undo |
| 8 | approval-gate | keep | off unless the project sets approvalPaths: the project chose it |
| 9-11 | overwrite, delete originals, typed OK for a listed delete | keep | originals lost are hard to get back |
| 12-13 | scope-separate and its rule exemption | keep | other people's data |
| 14 | wakeup-left | hint | a pending wakeup only makes a headless run wait; the end check (row 61) already asks to cancel it |
| 15 | setup gate, "you decide" | keep | the word match only loosens the gate; the gate itself is a listed guard (the setup file) |

So the only refuse row proposed to change is 14.

## B. Reminder rows

All hints today (16, 18-35); they stay hints. Row 36 (relay wrappers) decides which text is the user's: keep.

## C. Routes (the end check then holds the runbook's Done-when list)

| # | name | proposal | why |
|---|---|---|---|
| 37-40 | menu code, engine upgrade, runbook edit, starter named | keep as exact routes | oversight 2026-12-16 |
| 41, 45 | relay only, one-word trigger in a question | keep | they stop a route, never force one |
| 42-44, 47-49 | trigger phrases (and Spanish mapping) | rank the menu, stop forcing | needs its own replay first: forced 22 in the sample, 9 of them not on the menu |
| 46 | standing-rule words route to the project runbook | keep (user rule) | rule 3: "always / never / from now on" goes through project-rule |

## D. End holds

| # | name | proposal | why |
|---|---|---|---|
| 17 | upset asks one fresh reviewer | keep (user rule) | rule 3, the "upset" requirements of 2026-10-28/29 |
| 51 | open plan resumed | keep (user rule) | plan-open |
| 52, 56, 60, 71 | question detectors | keep | they keep a question from being held to work; 60 is rule 8 (a question typed mid-turn is answered) |
| 53 | default or startup state proof | keep (user rule) | 2026-11-15 |
| 54, 55 | exemptions only | keep | they lift a hold |
| 57 | pause | done (fixed 2026-12-16) | keeps the security hold |
| 58, 59 | rule asks | keep (user rule) | rule 3 |
| 61 | wakeup in a headless run | keep | the hint for row 14 depends on it |
| 62 | work log | keep (user rule) | rule 8, nothing forgotten, 2026-11-12 |
| 63-66 | prompt conditions in checks | keep | they narrow checks with another key beside them; promptOnly ones are inert |
| 67 | failing run named by problem words | keep (user rule) | rule 4, debug, 2026-12-08 |
| 68, 69 | user's example, counts | keep (user rule) | rule 8 ("give me 5" means 5), fix-source |
| 70, 73 | grant quote, another person's data | keep | security, other people |
| 72 | the user's words in shared files | keep | rule 14, privacy |
| 74 | "or something else" scope line | keep (user rule) | rule 3, principles not examples |

## Trigger replay (rows 42-44, 47-49), 2026-12-16

With triggers ranking only, routing is the menu alone: opened-share 47% (14 of 30) against 30% today on recent
sessions, 55% against 53% on the older history; asks unchanged (7 after the filters, 1 false, 2% of work turns).
The 12 forced routes not on the menu, read one by one:
- forcing helped (2): new-files twice, a file upload matched by a trigger_regex; the menu ranks words, not attachments.
- the forced runbook plausibly fit, but the turn opened none (5): upgrade, ingest, app-foundation, advise (2).
- forcing was wrong (1): project, where the turn opened a runbook the menu had.
- no runbook was needed (4): two questions, a question about the engine, an upset message.
Proposal: trigger phrases only rank; a trigger_regex match puts its runbook first on the menu instead of forcing it.
Decided 2026-12-16 (oversight): a runbook forces only with `force: true` (project-rule sets it for a user's "always
use X"; the upgrade lists each project's candidates, never set unasked). The starter's plan runbook has it; the project
runbook does not (its rule parts force through the standing-rule route). Gate after: 47% recent, 60% older history.

## Proposed changes, in order

1. Row 14: the wakeup guard becomes a reminder line; the end check (row 61) stays. Oversight's go 2026-12-16; done
   (the call goes through with the line beside it; the old-suite pretool test expects that, and the end scenarios stay).
2. Rows 42-44, 47-49: trigger phrases rank the menu and stop forcing a route, only after a replay shows the
   opened-share does not fall (the same gate as step b) and the 9 forced routes not on the menu are looked at one by one.
3. Nothing else changes: every other force is either harm hard to undo or a dated user rule.
